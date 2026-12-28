import { BLOCS, FACTIONS } from '../data/factions';
import {
  findNearestProvinceAtWorld,
  PROVINCE_BY_ID,
  WORLD_PROVINCES,
} from '../data/worldMap';
import {
  buildDynamic1935BordersPath,
  computeTerritoryLabelAnchors,
  GRATICULE_SVG_PATH,
  LANDMASS_SVG_PATH,
  MAP_HEIGHT,
  MAP_WIDTH,
  PROVINCE_POLYGON_POINTS,
} from '../data/geoProjection';
import { Language } from '../data/i18n';
import { StrategicState } from '../engine/strategic/types';

export type StrategicMapMode = 'political' | 'bloc' | 'resource';

export interface StrategicRendererCallbacks {
  onSelectProvince: (provinceId: string) => void;
  onSelectArmy: (armyId: string | null) => void;
  onOrderArmyMove: (armyId: string, targetProvinceId: string) => void;
  onHoverProvince?: (provinceId: string | null, clientX: number, clientY: number) => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | number>
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
  }
  return el;
}

/**
 * Pure Vector SVG Strategic World Map Renderer (AAA Swiss Cartography).
 * - Variable-density organic Voronoi provinces (2,000+) clipped to merged Natural Earth 50m coastlines:
 *   100% solid coastline fill (ZERO beige gaps) & ZERO modern country borderlines.
 * - Dynamic 1935 national borders drawn strictly along exact shared Voronoi edges.
 * - Large-territory uppercase nation labels, animated marching arrows, pulsing frontline battle markers,
 *   hover province callbacks, and smooth inertial pan/zoom up to 16x with ZERO aliasing.
 */
export class StrategicMapRenderer {
  private callbacks: StrategicRendererCallbacks;
  private mountEl: HTMLElement | null = null;
  private svg: SVGSVGElement | null = null;
  private resizeObserver: ResizeObserver | null = null;

  // Persistent vector layers
  private provincePolygons = new Map<string, SVGPolygonElement>();
  private provinceFillCache = new Map<string, string>();
  private borders1935Path: SVGPathElement | null = null;
  private territoryLabelLayer: SVGGElement | null = null;
  private highlightLayer: SVGGElement | null = null;
  private marchLayer: SVGGElement | null = null;
  private battleFlashLayer: SVGGElement | null = null;
  private labelLayer: SVGGElement | null = null;
  private armyLayer: SVGGElement | null = null;

  // ViewBox camera + smooth inertial physics
  private vx = 0;
  private vy = 0;
  private vw = MAP_WIDTH;
  private vh = MAP_HEIGHT;
  private velX = 0;
  private velY = 0;
  private targetVx: number | null = null;
  private targetVy: number | null = null;
  private targetVw: number | null = null;
  private animRafId = 0;

  // State change tracking
  private lastOwnerHash = -1;
  private lastMapMode: StrategicMapMode | null = null;
  private lastHighlightKey = '';
  private lastArmyKey = '';
  private lastBattleKey = '';
  private lastHoveredId: string | null = null;

  // Pointer & touch gesture state
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartVw = MAP_WIDTH;
  private pinchWorldAnchor = { x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 };

  private isDragging = false;
  private dragStart = { x: 0, y: 0 };
  private lastDragPos = { x: 0, y: 0 };
  private viewBoxStart = { vx: 0, vy: 0 };
  private dragMoved = false;
  private destroyed = false;

  private selectedArmyId: string | null = null;
  private cleanupListeners: (() => void) | null = null;

  constructor(callbacks: StrategicRendererCallbacks) {
    this.callbacks = callbacks;
  }

  async init(mountEl: HTMLElement): Promise<void> {
    if (this.destroyed) return;
    this.mountEl = mountEl;
    mountEl.innerHTML = '';

    const svg = svgEl('svg', {
      width: '100%',
      height: '100%',
      preserveAspectRatio: 'xMidYMid meet',
      'shape-rendering': 'geometricPrecision',
      'text-rendering': 'geometricPrecision',
    });
    svg.style.display = 'block';
    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.style.touchAction = 'none';
    svg.style.background = '#DCE3EB';
    svg.style.userSelect = 'none';
    this.svg = svg;

    // 1. Defs: Exact merged 50m landmass clipPath + SVG animations for marching arrows & battle pulse
    const defs = svgEl('defs');
    const style = svgEl('style');
    style.textContent = `
      @keyframes fvMarchDash { to { stroke-dashoffset: -28; } }
      @keyframes fvBattlePulse {
        0% { transform: scale(0.75); opacity: 0.95; }
        100% { transform: scale(1.75); opacity: 0; }
      }
      .fv-march-line { animation: fvMarchDash 0.85s linear infinite; }
      .fv-battle-ring { transform-box: fill-box; transform-origin: center; animation: fvBattlePulse 1.2s ease-out infinite; }
    `;
    defs.appendChild(style);

    const clip = svgEl('clipPath', { id: 'fv-earth-50m-clip' });
    clip.appendChild(svgEl('path', { d: LANDMASS_SVG_PATH }));
    defs.appendChild(clip);

    // Marching arrow head marker
    const marker = svgEl('marker', {
      id: 'fv-arrow-head',
      viewBox: '0 0 10 10',
      refX: 7,
      refY: 5,
      markerWidth: 5,
      markerHeight: 5,
      orient: 'auto-start-reverse',
    });
    marker.appendChild(svgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: '#D92B2B' }));
    defs.appendChild(marker);

    svg.appendChild(defs);

    // 2. Archival Swiss Ocean backdrop
    svg.appendChild(
      svgEl('rect', {
        x: -4000,
        y: -3000,
        width: MAP_WIDTH + 8000,
        height: MAP_HEIGHT + 6000,
        fill: '#DCE3EB',
      })
    );

    // 3. 10° Lat/Lon Graticule hairlines
    svg.appendChild(
      svgEl('path', {
        d: GRATICULE_SVG_PATH,
        fill: 'none',
        stroke: 'rgba(17, 24, 39, 0.10)',
        'stroke-width': 0.85,
        'vector-effect': 'non-scaling-stroke',
      })
    );

    // 4. Clipped Landmass & 2,000+ Organic Variable-Density Voronoi Province Polygons
    //    Because Voronoi tiles 100% of the plane with zero gaps, every pixel of land is solidly colored!
    const landGroup = svgEl('g', { 'clip-path': 'url(#fv-earth-50m-clip)' });

    const provGroup = svgEl('g', {
      stroke: 'rgba(17, 17, 17, 0.16)',
      'stroke-width': 0.4,
      'vector-effect': 'non-scaling-stroke',
    });

    for (const tpl of WORLD_PROVINCES) {
      const pts = PROVINCE_POLYGON_POINTS.get(tpl.id);
      if (!pts) continue;
      const poly = svgEl('polygon', {
        points: pts,
        fill: '#94A3B8',
        'fill-opacity': 0.86,
      });
      provGroup.appendChild(poly);
      this.provincePolygons.set(tpl.id, poly);
    }
    landGroup.appendChild(provGroup);

    // 5. Dynamic 1935 National Borders (exact shared Voronoi edges, ZERO modern borderlines)
    this.borders1935Path = svgEl('path', {
      d: '',
      fill: 'none',
      stroke: '#111111',
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'vector-effect': 'non-scaling-stroke',
    });
    landGroup.appendChild(this.borders1935Path);

    // 6. Clipped highlight overlay (selected & reachable provinces never bleed into the ocean!)
    this.highlightLayer = svgEl('g', { 'pointer-events': 'none' });
    landGroup.appendChild(this.highlightLayer);
    svg.appendChild(landGroup);

    // 7. Pure Natural Earth 50m Exterior Coastlines ONLY (ZERO modern country borders)
    svg.appendChild(
      svgEl('path', {
        d: LANDMASS_SVG_PATH,
        fill: 'none',
        stroke: '#111111',
        'stroke-width': 1.25,
        'stroke-linejoin': 'round',
        'vector-effect': 'non-scaling-stroke',
        'pointer-events': 'none',
      })
    );

    // 8. Large-Territory Uppercase Swiss Cartographic Nation Labels
    this.territoryLabelLayer = svgEl('g', { 'pointer-events': 'none' });
    svg.appendChild(this.territoryLabelLayer);

    // 9. Animated Marching Arrows & Frontline Battle Flash Rings
    this.marchLayer = svgEl('g', { 'pointer-events': 'none' });
    this.battleFlashLayer = svgEl('g', { 'pointer-events': 'none' });
    svg.appendChild(this.marchLayer);
    svg.appendChild(this.battleFlashLayer);

    // 10. Swiss Cartographic Neatline
    svg.appendChild(
      svgEl('rect', {
        x: 20,
        y: 16,
        width: MAP_WIDTH - 40,
        height: MAP_HEIGHT - 32,
        fill: 'none',
        stroke: '#111111',
        'stroke-width': 2,
        'vector-effect': 'non-scaling-stroke',
        'pointer-events': 'none',
      })
    );

    // 11. Capital Markers & Compact Labels
    this.labelLayer = svgEl('g', { 'pointer-events': 'none' });
    this.buildCapitalLabels();
    svg.appendChild(this.labelLayer);

    // 12. Vector Swiss NATO Army Counters
    this.armyLayer = svgEl('g');
    svg.appendChild(this.armyLayer);

    mountEl.appendChild(svg);

    this.resetView();
    this.attachPointerControls(mountEl, svg);
    this.startCameraLoop();

    this.resizeObserver = new ResizeObserver(() => {
      if (this.destroyed || !this.mountEl) return;
      this.syncAspectKeepingCenter();
    });
    this.resizeObserver.observe(mountEl);
  }

  private getViewportAspect(): number {
    if (!this.mountEl) return MAP_WIDTH / MAP_HEIGHT;
    const w = Math.max(1, this.mountEl.clientWidth);
    const h = Math.max(1, this.mountEl.clientHeight);
    return w / h;
  }

  private applyViewBox(): void {
    if (!this.svg) return;
    this.svg.setAttribute(
      'viewBox',
      `${this.vx.toFixed(2)} ${this.vy.toFixed(2)} ${this.vw.toFixed(2)} ${this.vh.toFixed(2)}`
    );
  }

  private startCameraLoop(): void {
    const step = () => {
      if (this.destroyed) return;
      let dirty = false;

      // Smooth interpolated zoom target
      if (this.targetVw !== null && this.targetVx !== null && this.targetVy !== null) {
        const ease = 0.22;
        this.vw += (this.targetVw - this.vw) * ease;
        this.vx += (this.targetVx - this.vx) * ease;
        this.vy += (this.targetVy - this.vy) * ease;
        this.vh = this.vw / this.getViewportAspect();
        dirty = true;
        if (Math.abs(this.targetVw - this.vw) < 0.8) {
          this.vw = this.targetVw;
          this.vx = this.targetVx;
          this.vy = this.targetVy;
          this.vh = this.vw / this.getViewportAspect();
          this.targetVw = this.targetVx = this.targetVy = null;
        }
      } else if (!this.isDragging && (Math.abs(this.velX) > 0.15 || Math.abs(this.velY) > 0.15)) {
        // Gentle inertial coasting after pointer pan release
        this.vx += this.velX;
        this.vy += this.velY;
        this.velX *= 0.86;
        this.velY *= 0.86;
        dirty = true;
      }

      if (dirty) this.applyViewBox();
      this.animRafId = requestAnimationFrame(step);
    };
    this.animRafId = requestAnimationFrame(step);
  }

  private syncAspectKeepingCenter(): void {
    const cx = this.vx + this.vw * 0.5;
    const cy = this.vy + this.vh * 0.5;
    const aspect = this.getViewportAspect();
    this.vh = this.vw / aspect;
    this.vx = cx - this.vw * 0.5;
    this.vy = cy - this.vh * 0.5;
    this.applyViewBox();
  }

  public zoomBy(factor: number): void {
    if (this.destroyed || !this.mountEl) return;
    const baseVw = this.targetVw ?? this.vw;
    const baseVx = this.targetVx ?? this.vx;
    const baseVy = this.targetVy ?? this.vy;
    const aspect = this.getViewportAspect();
    const baseVh = baseVw / aspect;
    const cx = baseVx + baseVw * 0.5;
    const cy = baseVy + baseVh * 0.5;

    const minVw = MAP_WIDTH / 16; // 16x razor-sharp vector zoom
    const maxVw = MAP_WIDTH * 1.35;
    const nextVw = Math.max(minVw, Math.min(maxVw, baseVw / factor));
    const nextVh = nextVw / aspect;

    this.velX = 0;
    this.velY = 0;
    this.targetVw = nextVw;
    this.targetVx = cx - nextVw * 0.5;
    this.targetVy = cy - nextVh * 0.5;
  }

  public resetView(): void {
    if (this.destroyed || !this.mountEl) return;
    this.velX = 0;
    this.velY = 0;
    this.targetVw = this.targetVx = this.targetVy = null;
    const aspect = this.getViewportAspect();
    const mapAspect = MAP_WIDTH / MAP_HEIGHT;
    if (aspect > mapAspect) {
      this.vh = MAP_HEIGHT * 1.02;
      this.vw = this.vh * aspect;
    } else {
      this.vw = MAP_WIDTH * 1.02;
      this.vh = this.vw / aspect;
    }
    this.vx = (MAP_WIDTH - this.vw) * 0.5;
    this.vy = (MAP_HEIGHT - this.vh) * 0.5;
    this.applyViewBox();
  }

  private buildCapitalLabels(): void {
    if (!this.labelLayer) return;
    this.labelLayer.innerHTML = '';

    for (const tpl of WORLD_PROVINCES) {
      if (!tpl.isCapital) continue;

      this.labelLayer.appendChild(
        svgEl('rect', {
          x: (tpl.x - 3.6).toFixed(1),
          y: (tpl.y - 3.6).toFixed(1),
          width: 7.2,
          height: 7.2,
          fill: '#111111',
        })
      );
      this.labelLayer.appendChild(
        svgEl('rect', {
          x: (tpl.x - 1.6).toFixed(1),
          y: (tpl.y - 1.6).toFixed(1),
          width: 3.2,
          height: 3.2,
          fill: '#D92B2B',
        })
      );

      const lbl = svgEl('text', {
        x: tpl.x.toFixed(1),
        y: (tpl.y + 11.5).toFixed(1),
        'text-anchor': 'middle',
        fill: '#111111',
        stroke: '#FAFAF7',
        'stroke-width': 2.6,
        'paint-order': 'stroke fill',
        'font-family': 'Helvetica Neue, Inter, Noto Sans Thai, sans-serif',
        'font-size': 8.5,
        'font-weight': 800,
        'letter-spacing': '0.45',
      });
      lbl.textContent = tpl.name.en.toUpperCase();
      this.labelLayer.appendChild(lbl);
    }
  }

  private rebuildTerritoryLabels(state: StrategicState): void {
    if (!this.territoryLabelLayer) return;
    this.territoryLabelLayer.innerHTML = '';

    const anchors = computeTerritoryLabelAnchors(state);
    for (const a of anchors) {
      const def = FACTIONS[a.factionId as keyof typeof FACTIONS];
      if (!def) continue;
      const txt = svgEl('text', {
        x: a.x.toFixed(1),
        y: a.y.toFixed(1),
        'text-anchor': 'middle',
        'dominant-baseline': 'middle',
        fill: '#111111',
        'fill-opacity': 0.34,
        stroke: '#FAFAF7',
        'stroke-opacity': 0.55,
        'stroke-width': 2.2,
        'paint-order': 'stroke fill',
        'font-family': 'Helvetica Neue, Inter, sans-serif',
        'font-size': a.fontSize.toFixed(1),
        'font-weight': 900,
        'letter-spacing': '2.4',
      });
      txt.textContent = def.shortName.en.toUpperCase();
      this.territoryLabelLayer.appendChild(txt);
    }
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.mountEl!.getBoundingClientRect();
    const rx = (clientX - rect.left) / Math.max(1, rect.width);
    const ry = (clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: this.vx + rx * this.vw,
      y: this.vy + ry * this.vh,
    };
  }

  private attachPointerControls(mountEl: HTMLElement, svg: SVGSVGElement): void {
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
      this.velX = 0;
      this.velY = 0;
      this.targetVw = this.targetVx = this.targetVy = null;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 1) {
        this.isDragging = true;
        this.dragMoved = false;
        this.dragStart = { x: e.clientX, y: e.clientY };
        this.lastDragPos = { x: e.clientX, y: e.clientY };
        this.viewBoxStart = { vx: this.vx, vy: this.vy };
      } else if (this.activePointers.size === 2) {
        this.isDragging = false;
        this.dragMoved = true;
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pinchStartVw = this.vw;
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        this.pinchWorldAnchor = this.screenToWorld(midX, midY);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      // Desktop hover tooltip when not dragging
      if (e.pointerType === 'mouse' && !this.isDragging && this.callbacks.onHoverProvince) {
        const w = this.screenToWorld(e.clientX, e.clientY);
        const hit = findNearestProvinceAtWorld(w.x, w.y, 85);
        const nextId = hit ? hit.id : null;
        if (nextId !== this.lastHoveredId || nextId !== null) {
          this.lastHoveredId = nextId;
          this.callbacks.onHoverProvince(nextId, e.clientX, e.clientY);
        }
      }

      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2 && this.pinchStartDist > 0) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const rect = mountEl.getBoundingClientRect();
        const midRx = ((pts[0].x + pts[1].x) * 0.5 - rect.left) / Math.max(1, rect.width);
        const midRy = ((pts[0].y + pts[1].y) * 0.5 - rect.top) / Math.max(1, rect.height);

        const minVw = MAP_WIDTH / 16;
        const maxVw = MAP_WIDTH * 1.35;
        const newVw = Math.max(minVw, Math.min(maxVw, this.pinchStartVw * (this.pinchStartDist / Math.max(1, dist))));
        const aspect = this.getViewportAspect();
        this.vw = newVw;
        this.vh = newVw / aspect;
        this.vx = this.pinchWorldAnchor.x - midRx * this.vw;
        this.vy = this.pinchWorldAnchor.y - midRy * this.vh;
        this.applyViewBox();
        this.dragMoved = true;
        return;
      }

      if (!this.isDragging) return;
      const dx = e.clientX - this.dragStart.x;
      const dy = e.clientY - this.dragStart.y;
      if (Math.hypot(dx, dy) > 8) this.dragMoved = true;

      const rect = mountEl.getBoundingClientRect();
      const stepDx = e.clientX - this.lastDragPos.x;
      const stepDy = e.clientY - this.lastDragPos.y;
      this.lastDragPos = { x: e.clientX, y: e.clientY };

      this.velX = -(stepDx / Math.max(1, rect.width)) * this.vw * 0.85;
      this.velY = -(stepDy / Math.max(1, rect.height)) * this.vh * 0.85;

      this.vx = this.viewBoxStart.vx - (dx / Math.max(1, rect.width)) * this.vw;
      this.vy = this.viewBoxStart.vy - (dy / Math.max(1, rect.height)) * this.vh;
      this.applyViewBox();
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasSingleTap = this.activePointers.size === 1 && !this.dragMoved;
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) this.pinchStartDist = 0;
      if (this.activePointers.size === 0) this.isDragging = false;

      if (wasSingleTap) {
        this.velX = 0;
        this.velY = 0;
        const target = e.target as Element | null;
        if (target?.closest('[data-army-id]')) return;

        const w = this.screenToWorld(e.clientX, e.clientY);
        const hit = findNearestProvinceAtWorld(w.x, w.y, 110);
        if (hit) {
          if (this.selectedArmyId) {
            this.callbacks.onOrderArmyMove(this.selectedArmyId, hit.id);
          }
          this.callbacks.onSelectProvince(hit.id);
        }
      }
    };

    const onPointerLeave = () => {
      if (this.lastHoveredId !== null) {
        this.lastHoveredId = null;
        this.callbacks.onHoverProvince?.(null, 0, 0);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.velX = 0;
      this.velY = 0;
      const rect = mountEl.getBoundingClientRect();
      const rx = (e.clientX - rect.left) / Math.max(1, rect.width);
      const ry = (e.clientY - rect.top) / Math.max(1, rect.height);

      const baseVw = this.targetVw ?? this.vw;
      const baseVx = this.targetVx ?? this.vx;
      const baseVy = this.targetVy ?? this.vy;
      const aspect = this.getViewportAspect();
      const baseVh = baseVw / aspect;

      const worldX = baseVx + rx * baseVw;
      const worldY = baseVy + ry * baseVh;

      const factor = e.deltaY < 0 ? 1.22 : 0.82;
      const minVw = MAP_WIDTH / 16;
      const maxVw = MAP_WIDTH * 1.35;
      const nextVw = Math.max(minVw, Math.min(maxVw, baseVw / factor));
      const nextVh = nextVw / aspect;

      this.targetVw = nextVw;
      this.targetVx = worldX - rx * nextVw;
      this.targetVy = worldY - ry * nextVh;
    };

    svg.addEventListener('pointerdown', onPointerDown);
    svg.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    svg.addEventListener('wheel', onWheel, { passive: false });

    this.cleanupListeners = () => {
      svg.removeEventListener('pointerdown', onPointerDown);
      svg.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      svg.removeEventListener('wheel', onWheel);
    };
  }

  public syncState(
    state: StrategicState,
    selectedProvinceId: string | null,
    selectedArmyId: string | null,
    mapMode: StrategicMapMode,
    _lang: Language
  ): void {
    if (this.destroyed || !this.svg) return;
    this.selectedArmyId = selectedArmyId;

    // 1. Compute lightweight owner hash
    let ownerHash = 0;
    let idx = 1;
    for (const p of WORLD_PROVINCES) {
      const own = state.provinces[p.id]?.owner ?? '';
      ownerHash = (ownerHash * 31 + own.charCodeAt(0) + (own.charCodeAt(1) || 0) * idx++) | 0;
    }

    // 2. Update Voronoi fills, dynamic 1935 borders & territory nation labels when ownership or mode changes
    if (ownerHash !== this.lastOwnerHash || mapMode !== this.lastMapMode) {
      for (const tpl of WORLD_PROVINCES) {
        const prov = state.provinces[tpl.id];
        if (!prov) continue;
        const poly = this.provincePolygons.get(tpl.id);
        if (!poly) continue;

        let fill = '#94A3B8';
        if (mapMode === 'political') {
          fill = FACTIONS[prov.owner]?.color ?? '#94A3B8';
        } else if (mapMode === 'bloc') {
          const blocId = state.factions[prov.owner]?.blocId ?? 'NON_ALIGNED';
          fill = BLOCS[blocId].color;
        } else {
          const score = prov.baseIndustry + prov.baseOil * 1.4;
          fill = score >= 14 ? '#D92B2B' : score >= 9 ? '#1B3B6F' : '#8A867C';
        }

        if (this.provinceFillCache.get(tpl.id) !== fill) {
          this.provinceFillCache.set(tpl.id, fill);
          poly.setAttribute('fill', fill);
        }
      }

      if (ownerHash !== this.lastOwnerHash) {
        if (this.borders1935Path) {
          this.borders1935Path.setAttribute('d', buildDynamic1935BordersPath(state));
        }
        this.rebuildTerritoryLabels(state);
      }
      this.lastOwnerHash = ownerHash;
      this.lastMapMode = mapMode;
    }

    // 3. Selection & reachable highlights + sea lanes
    const highlightKey = `${selectedProvinceId ?? ''}|${selectedArmyId ?? ''}`;
    if (highlightKey !== this.lastHighlightKey && this.highlightLayer) {
      this.lastHighlightKey = highlightKey;
      this.highlightLayer.innerHTML = '';

      const selectedArmy = selectedArmyId ? state.armies.find((a) => a.id === selectedArmyId) : null;
      if (selectedArmy) {
        const fromTpl = PROVINCE_BY_ID.get(selectedArmy.provinceId);
        if (fromTpl) {
          const reachIds = [...fromTpl.neighbors, ...fromTpl.seaLinks];
          for (const rid of reachIds) {
            const pts = PROVINCE_POLYGON_POINTS.get(rid);
            if (!pts) continue;
            this.highlightLayer.appendChild(
              svgEl('polygon', {
                points: pts,
                fill: 'rgba(27, 59, 111, 0.22)',
                stroke: '#1B3B6F',
                'stroke-width': 2.0,
                'vector-effect': 'non-scaling-stroke',
              })
            );
          }
        }
      }

      if (selectedProvinceId) {
        const selTpl = PROVINCE_BY_ID.get(selectedProvinceId);
        const selPts = PROVINCE_POLYGON_POINTS.get(selectedProvinceId);
        if (selPts) {
          this.highlightLayer.appendChild(
            svgEl('polygon', {
              points: selPts,
              fill: 'rgba(217, 43, 43, 0.22)',
              stroke: '#D92B2B',
              'stroke-width': 2.8,
              'vector-effect': 'non-scaling-stroke',
            })
          );
        }
        if (selTpl && this.marchLayer) {
          for (const sid of selTpl.seaLinks) {
            const to = PROVINCE_BY_ID.get(sid);
            if (!to || Math.abs(selTpl.x - to.x) > 1900) continue;
            this.highlightLayer.appendChild(
              svgEl('line', {
                x1: selTpl.x.toFixed(1),
                y1: selTpl.y.toFixed(1),
                x2: to.x.toFixed(1),
                y2: to.y.toFixed(1),
                stroke: '#1B3B6F',
                'stroke-width': 1.8,
                'stroke-dasharray': '6 6',
                'vector-effect': 'non-scaling-stroke',
              })
            );
          }
        }
      }
    }

    // 4. Pulsing Frontline Battle Flash Marker
    const battleKey = state.pendingBattle?.provinceId ?? '';
    if (battleKey !== this.lastBattleKey && this.battleFlashLayer) {
      this.lastBattleKey = battleKey;
      this.battleFlashLayer.innerHTML = '';
      if (battleKey) {
        const tpl = PROVINCE_BY_ID.get(battleKey);
        if (tpl) {
          this.battleFlashLayer.appendChild(
            svgEl('circle', {
              cx: tpl.x.toFixed(1),
              cy: tpl.y.toFixed(1),
              r: 18,
              fill: 'rgba(217, 43, 43, 0.22)',
              stroke: '#D92B2B',
              'stroke-width': 2.5,
              'vector-effect': 'non-scaling-stroke',
              class: 'fv-battle-ring',
            })
          );
          this.battleFlashLayer.appendChild(
            svgEl('circle', {
              cx: tpl.x.toFixed(1),
              cy: tpl.y.toFixed(1),
              r: 7,
              fill: '#D92B2B',
              stroke: '#FAFAF7',
              'stroke-width': 1.5,
              'vector-effect': 'non-scaling-stroke',
            })
          );
        }
      }
    }

    // 5. Crisp Compact Swiss NATO Army Counters + Animated Marching Arrows
    const armyKey =
      `${selectedArmyId ?? ''}|` +
      state.armies
        .map((a) => `${a.id}:${a.provinceId}:${a.targetProvinceId ?? ''}:${a.infantry + a.armor + a.artillery + a.airSupport}`)
        .join(',');

    if (armyKey !== this.lastArmyKey && this.armyLayer && this.marchLayer) {
      this.lastArmyKey = armyKey;
      this.armyLayer.innerHTML = '';
      this.marchLayer.innerHTML = '';

      const grouped = new Map<string, typeof state.armies>();
      for (const army of state.armies) {
        const arr = grouped.get(army.provinceId) ?? [];
        arr.push(army);
        grouped.set(army.provinceId, arr);

        // Animated marching arrow when army is moving to an adjacent province
        if (army.targetProvinceId) {
          const from = PROVINCE_BY_ID.get(army.provinceId);
          const to = PROVINCE_BY_ID.get(army.targetProvinceId);
          if (from && to && Math.abs(from.x - to.x) < 1600) {
            this.marchLayer.appendChild(
              svgEl('line', {
                x1: from.x.toFixed(1),
                y1: from.y.toFixed(1),
                x2: to.x.toFixed(1),
                y2: to.y.toFixed(1),
                stroke: army.factionId === state.playerFaction ? '#1B3B6F' : '#D92B2B',
                'stroke-width': 2.4,
                'stroke-dasharray': '8 6',
                'vector-effect': 'non-scaling-stroke',
                'marker-end': 'url(#fv-arrow-head)',
                class: 'fv-march-line',
              })
            );
          }
        }
      }

      for (const [provId, armies] of grouped.entries()) {
        const tpl = PROVINCE_BY_ID.get(provId);
        if (!tpl) continue;

        armies.forEach((army, idxInProv) => {
          const isSel = army.id === selectedArmyId;
          const facColor = FACTIONS[army.factionId]?.color ?? '#111111';
          const cx = tpl.x + idxInProv * 9;
          const cy = tpl.y - 13 - idxInProv * 6;
          const strength = army.infantry + army.armor + army.artillery + army.airSupport;

          const g = svgEl('g', {
            'data-army-id': army.id,
            cursor: 'pointer',
          });

          // Compact Swiss NATO counter (clean even in dense European heartland!)
          g.appendChild(
            svgEl('rect', {
              x: (cx - 11.5).toFixed(1),
              y: (cy - 6.5).toFixed(1),
              width: 25,
              height: 15,
              fill: '#111111',
            })
          );
          g.appendChild(
            svgEl('rect', {
              x: (cx - 13).toFixed(1),
              y: (cy - 8).toFixed(1),
              width: 25,
              height: 15,
              fill: isSel ? '#111111' : '#FAFAF7',
              stroke: isSel ? '#D92B2B' : '#111111',
              'stroke-width': isSel ? 1.8 : 1.1,
            })
          );
          g.appendChild(
            svgEl('rect', {
              x: (cx - 11).toFixed(1),
              y: (cy - 6).toFixed(1),
              width: 6,
              height: 11,
              fill: facColor,
              stroke: '#111111',
              'stroke-width': 0.6,
            })
          );

          const num = svgEl('text', {
            x: (cx + 3.2).toFixed(1),
            y: (cy + 2.8).toFixed(1),
            'text-anchor': 'middle',
            fill: isSel ? '#FAFAF7' : '#111111',
            'font-family': 'JetBrains Mono, ui-monospace, monospace',
            'font-size': 8.5,
            'font-weight': 800,
          });
          num.textContent = String(strength);
          g.appendChild(num);

          g.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (army.factionId === state.playerFaction) {
              this.callbacks.onSelectArmy(army.id);
              this.callbacks.onSelectProvince(army.provinceId);
            } else {
              if (this.selectedArmyId) {
                this.callbacks.onOrderArmyMove(this.selectedArmyId, army.provinceId);
              }
              this.callbacks.onSelectProvince(army.provinceId);
            }
          });

          this.armyLayer!.appendChild(g);
        });
      }
    }
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.animRafId);
    this.cleanupListeners?.();
    this.resizeObserver?.disconnect();
    if (this.mountEl) this.mountEl.innerHTML = '';
    this.svg = null;
    this.provincePolygons.clear();
    this.provinceFillCache.clear();
  }
}
