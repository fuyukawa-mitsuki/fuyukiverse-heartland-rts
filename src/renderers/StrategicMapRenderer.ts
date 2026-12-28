import { ALL_FACTION_IDS, BLOCS, FACTIONS } from '../data/factions';
import {
  findNearestProvinceAtWorld,
  PROVINCE_BY_ID,
  WORLD_PROVINCES,
} from '../data/worldMap';
import {
  buildDynamic1935BordersPath,
  computeTerritoryLabelAnchors,
  getPrecomputedEdges,
  GRATICULE_SVG_PATH,
  LANDMASS_SVG_PATH,
  MAP_HEIGHT,
  MAP_WIDTH,
  PROVINCE_POLYGON_POINTS,
} from '../data/geoProjection';
import { Language } from '../data/i18n';
import { StrategicState } from '../engine/strategic/types';
import { computeFactionSupplyMap, getRelation } from '../engine/strategic/strategicEngine';

export type StrategicMapMode = 'political' | 'bloc' | 'resource' | 'supply';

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

/** Collision-free 32-bit FNV-1a string hash feed (fixes CRIT-05 2-char IRQ/IRN, IND/INC, CHI/CHE/CHL collisions) */
function fnv1aFeed(hash: number, str: string): number {
  let h = hash >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= 0x7c; // delimiter '|'
  h = Math.imul(h, 16777619) >>> 0;
  return h;
}

function buildActiveWarFrontlinesPath(state: StrategicState): string {
  const edges = getPrecomputedEdges();
  const parts: string[] = [];
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    const ownerA = state.provinces[edge.aId]?.owner;
    const ownerB = state.provinces[edge.bId]?.owner;
    if (ownerA && ownerB && ownerA !== ownerB && getRelation(state, ownerA, ownerB) === 'war') {
      parts.push(edge.segment);
    }
  }
  return parts.join('');
}

/**
 * Pure Vector SVG Strategic World Map Renderer (AAA Swiss Cartography).
 * - Variable-density organic Voronoi provinces (1,787) clipped to merged Natural Earth 50m coastlines.
 * - Dynamic 1935 national borders + pulsing Signal Red active war frontlines along exact shared edges.
 * - Coastal shelf halo, outside-clip ocean sea-lanes, zoom-adaptive LOD capital & territory labels (EN/TH),
 *   multi-hop BFS marching routes, and 4 map modes (Political, Blocs, Resources, Supply/Frontlines).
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
  private frontlinePath: SVGPathElement | null = null;
  private territoryLabelLayer: SVGGElement | null = null;
  private highlightLayer: SVGGElement | null = null;
  private seaLaneLayer: SVGGElement | null = null;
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
  private lastLodClass = '';

  // State change tracking
  private lastOwnerHash = -1;
  private lastBlocHash = -1;
  private lastWarHash = -1;
  private lastMapMode: StrategicMapMode | null = null;
  private lastLang: Language | null = null;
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
  private lastDragEndTime = 0;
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

    // 1. Defs: Exact merged 50m landmass clipPath + SVG animations & zoom-adaptive LOD CSS
    const defs = svgEl('defs');
    const style = svgEl('style');
    style.textContent = `
      @keyframes fvMarchDash { to { stroke-dashoffset: -28; } }
      @keyframes fvBattlePulse {
        0% { transform: scale(0.75); opacity: 0.95; }
        100% { transform: scale(1.75); opacity: 0; }
      }
      @keyframes fvFrontlinePulse {
        0%, 100% { stroke-opacity: 0.95; }
        50% { stroke-opacity: 0.42; }
      }
      .fv-march-line { animation: fvMarchDash 0.85s linear infinite; }
      .fv-battle-ring { transform-box: fill-box; transform-origin: center; animation: fvBattlePulse 1.2s ease-out infinite; }
      .fv-frontline-path { animation: fvFrontlinePulse 1.5s ease-in-out infinite; }
      svg.fv-zoom-low .fv-cap-sec, svg.fv-zoom-low .fv-cap-minor { display: none; }
      svg.fv-zoom-med .fv-cap-minor { display: none; }
      svg.fv-zoom-high .fv-terr-lbl { opacity: 0.22; }
    `;
    defs.appendChild(style);

    const clip = svgEl('clipPath', { id: 'fv-earth-50m-clip' });
    clip.appendChild(svgEl('path', { d: LANDMASS_SVG_PATH }));
    defs.appendChild(clip);

    // Marching arrow head markers (blue for player, red for enemy)
    const makeArrowMarker = (id: string, color: string) => {
      const m = svgEl('marker', {
        id,
        viewBox: '0 0 10 10',
        refX: 7,
        refY: 5,
        markerWidth: 5,
        markerHeight: 5,
        orient: 'auto-start-reverse',
      });
      m.appendChild(svgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: color }));
      return m;
    };
    defs.appendChild(makeArrowMarker('fv-arrow-head', '#D92B2B'));
    defs.appendChild(makeArrowMarker('fv-arrow-head-blue', '#1B3B6F'));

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

    // 3b. Subtle Hydrographic Coastal Shelf Halo under landmasses
    svg.appendChild(
      svgEl('path', {
        d: LANDMASS_SVG_PATH,
        fill: 'none',
        stroke: 'rgba(27, 59, 111, 0.14)',
        'stroke-width': 6.5,
        'stroke-linejoin': 'round',
        'vector-effect': 'non-scaling-stroke',
        'pointer-events': 'none',
      })
    );

    // 4. Clipped Landmass & 1,787 Organic Variable-Density Voronoi Province Polygons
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

    // 5. Dynamic 1935 National Borders (exact shared Voronoi edges)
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

    // 5b. Pulsing Signal Red Active War Frontlines
    this.frontlinePath = svgEl('path', {
      d: '',
      fill: 'none',
      stroke: '#D92B2B',
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'vector-effect': 'non-scaling-stroke',
      class: 'fv-frontline-path',
      'pointer-events': 'none',
    });
    landGroup.appendChild(this.frontlinePath);

    // 6. Clipped highlight overlay (selected & reachable land provinces never bleed into ocean)
    this.highlightLayer = svgEl('g', { 'pointer-events': 'none' });
    landGroup.appendChild(this.highlightLayer);
    svg.appendChild(landGroup);

    // 7. Pure Natural Earth 50m Exterior Coastlines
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

    // 7b. Unclipped Sea-Lane Overlay (MED-08 fix: always visible across oceans!)
    this.seaLaneLayer = svgEl('g', { 'pointer-events': 'none' });
    svg.appendChild(this.seaLaneLayer);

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

    // 11. Zoom-Adaptive LOD Capital Markers & Labels
    this.labelLayer = svgEl('g', { 'pointer-events': 'none' });
    this.buildCapitalLabels('en');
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

  /** MED-07: Clamp camera pan so the map can never drift off-screen */
  private clampViewBox(): void {
    const padX = Math.min(this.vw * 0.25, 420);
    const padY = Math.min(this.vh * 0.25, 260);
    const minVx = -padX;
    const maxVx = MAP_WIDTH - this.vw + padX;
    if (minVx <= maxVx) {
      this.vx = Math.max(minVx, Math.min(maxVx, this.vx));
    } else {
      this.vx = (MAP_WIDTH - this.vw) * 0.5;
    }

    const minVy = -padY;
    const maxVy = MAP_HEIGHT - this.vh + padY;
    if (minVy <= maxVy) {
      this.vy = Math.max(minVy, Math.min(maxVy, this.vy));
    } else {
      this.vy = (MAP_HEIGHT - this.vh) * 0.5;
    }
  }

  private updateLodClass(): void {
    if (!this.svg) return;
    const zoom = MAP_WIDTH / Math.max(1, this.vw);
    const lodClass = zoom < 1.55 ? 'fv-zoom-low' : zoom < 3.2 ? 'fv-zoom-med' : 'fv-zoom-high';
    if (lodClass !== this.lastLodClass) {
      this.svg.classList.remove('fv-zoom-low', 'fv-zoom-med', 'fv-zoom-high');
      this.svg.classList.add(lodClass);
      this.lastLodClass = lodClass;
    }
  }

  private applyViewBox(): void {
    if (!this.svg) return;
    this.clampViewBox();
    this.svg.setAttribute(
      'viewBox',
      `${this.vx.toFixed(2)} ${this.vy.toFixed(2)} ${this.vw.toFixed(2)} ${this.vh.toFixed(2)}`
    );
    this.updateLodClass();
  }

  private startCameraLoop(): void {
    const step = () => {
      if (this.destroyed) return;
      let dirty = false;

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

    const minVw = MAP_WIDTH / 16;
    const maxVw = MAP_WIDTH * 1.25;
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

  private buildCapitalLabels(lang: Language): void {
    if (!this.labelLayer) return;
    this.labelLayer.innerHTML = '';

    for (const tpl of WORLD_PROVINCES) {
      if (!tpl.isCapital) continue;
      const fac = FACTIONS[tpl.owner];
      const tier = fac?.tier ?? 'minor_power';
      const lodClass =
        tier === 'great_power'
          ? 'fv-cap-gp'
          : tier === 'secondary_power' || tier === 'major_power'
            ? 'fv-cap-sec'
            : 'fv-cap-minor';

      const g = svgEl('g', { class: lodClass });

      g.appendChild(
        svgEl('rect', {
          x: (tpl.x - 3.6).toFixed(1),
          y: (tpl.y - 3.6).toFixed(1),
          width: 7.2,
          height: 7.2,
          fill: '#111111',
        })
      );
      g.appendChild(
        svgEl('rect', {
          x: (tpl.x - 1.6).toFixed(1),
          y: (tpl.y - 1.6).toFixed(1),
          width: 3.2,
          height: 3.2,
          fill: '#D92B2B',
        })
      );

      const capLabel =
        lang === 'th'
          ? fac?.capitalName.th ?? tpl.name.th
          : tpl.name.en.toUpperCase();

      const lbl = svgEl('text', {
        x: tpl.x.toFixed(1),
        y: (tpl.y + 11.5).toFixed(1),
        'text-anchor': 'middle',
        fill: '#111111',
        stroke: '#FAFAF7',
        'stroke-width': 2.6,
        'paint-order': 'stroke fill',
        'font-family': 'Helvetica Neue, Inter, Noto Sans Thai, sans-serif',
        'font-size': tier === 'great_power' ? 9.0 : 8.0,
        'font-weight': 800,
        'letter-spacing': lang === 'th' ? '0.1' : '0.45',
      });
      lbl.textContent = capLabel;
      g.appendChild(lbl);
      this.labelLayer.appendChild(g);
    }
  }

  private rebuildTerritoryLabels(state: StrategicState, lang: Language): void {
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
        'fill-opacity': 0.36,
        stroke: '#FAFAF7',
        'stroke-opacity': 0.58,
        'stroke-width': 2.2,
        'paint-order': 'stroke fill',
        'font-family': 'Helvetica Neue, Inter, Noto Sans Thai, sans-serif',
        'font-size': a.fontSize.toFixed(1),
        'font-weight': 900,
        'letter-spacing': lang === 'th' ? '0.6' : '2.4',
        class: 'fv-terr-lbl',
      });
      txt.textContent = lang === 'th' ? def.shortName.th : def.shortName.en.toUpperCase();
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

  /** LOW-06: Scale ocean/province click pick radius with current zoom level */
  private getZoomScaledPickRadius(baseMax = 95): number {
    const ratio = this.vw / MAP_WIDTH;
    return Math.max(18, Math.min(baseMax, ratio * baseMax));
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
        const hit = findNearestProvinceAtWorld(w.x, w.y, this.getZoomScaledPickRadius(75));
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
        const maxVw = MAP_WIDTH * 1.25;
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
      if (this.dragMoved) {
        this.lastDragEndTime = Date.now();
      }
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) this.pinchStartDist = 0;
      if (this.activePointers.size === 0) this.isDragging = false;

      if (wasSingleTap) {
        this.velX = 0;
        this.velY = 0;
        const target = e.target as Element | null;
        if (target?.closest('[data-army-id]')) return;

        const w = this.screenToWorld(e.clientX, e.clientY);
        const hit = findNearestProvinceAtWorld(w.x, w.y, this.getZoomScaledPickRadius(95));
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
      const maxVw = MAP_WIDTH * 1.25;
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
    lang: Language
  ): void {
    if (this.destroyed || !this.svg) return;
    this.selectedArmyId = selectedArmyId;

    // 1. CRIT-05 fix: Full-string FNV-1a ownerHash + live blocHash + warHash
    let ownerHash = 2166136261;
    for (let i = 0; i < WORLD_PROVINCES.length; i++) {
      const own = state.provinces[WORLD_PROVINCES[i].id]?.owner ?? '';
      ownerHash = fnv1aFeed(ownerHash, own);
    }

    let blocHash = 2166136261;
    for (let i = 0; i < ALL_FACTION_IDS.length; i++) {
      const fid = ALL_FACTION_IDS[i];
      blocHash = fnv1aFeed(blocHash, state.factions[fid]?.blocId ?? 'NON_ALIGNED');
    }

    let warHash = 2166136261;
    for (const [rk, rv] of Object.entries(state.relations)) {
      if (rv === 'war' || rv === 'ally') {
        warHash = fnv1aFeed(warHash, `${rk}:${rv}`);
      }
    }

    const ownerChanged = ownerHash !== this.lastOwnerHash;
    const blocChanged = blocHash !== this.lastBlocHash;
    const warChanged = warHash !== this.lastWarHash;
    const modeChanged = mapMode !== this.lastMapMode;
    const langChanged = lang !== this.lastLang;

    if (langChanged) {
      this.buildCapitalLabels(lang);
      this.rebuildTerritoryLabels(state, lang);
      this.lastLang = lang;
    }

    // 2. Update Voronoi fills, dynamic 1935 borders, war frontlines & territory labels
    const needsFillUpdate =
      ownerChanged ||
      modeChanged ||
      (mapMode === 'bloc' && blocChanged) ||
      (mapMode === 'supply' && warChanged);

    if (needsFillUpdate) {
      const playerSupplySet =
        mapMode === 'supply' ? computeFactionSupplyMap(state, state.playerFaction) : null;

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
        } else if (mapMode === 'supply') {
          const isPlayer = prov.owner === state.playerFaction;
          const rel = getRelation(state, state.playerFaction, prov.owner);
          if (isPlayer) {
            fill = playerSupplySet?.has(prov.id) ? '#1B3B6F' : '#D92B2B';
          } else if (rel === 'ally') {
            fill = playerSupplySet?.has(prov.id) ? '#0D9488' : '#EA580C';
          } else if (rel === 'war') {
            fill = '#991B1B';
          } else {
            fill = '#C7C3B8';
          }
        } else {
          const score = prov.baseIndustry + prov.baseOil * 1.4;
          fill = score >= 14 ? '#D92B2B' : score >= 9 ? '#1B3B6F' : '#8A867C';
        }

        if (this.provinceFillCache.get(tpl.id) !== fill) {
          this.provinceFillCache.set(tpl.id, fill);
          poly.setAttribute('fill', fill);
        }
      }

      if (ownerChanged) {
        if (this.borders1935Path) {
          this.borders1935Path.setAttribute('d', buildDynamic1935BordersPath(state));
        }
        this.rebuildTerritoryLabels(state, lang);
      }

      this.lastOwnerHash = ownerHash;
      this.lastBlocHash = blocHash;
      this.lastMapMode = mapMode;
    }

    if (ownerChanged || warChanged) {
      if (this.frontlinePath) {
        this.frontlinePath.setAttribute('d', buildActiveWarFrontlinesPath(state));
      }
      this.lastWarHash = warHash;
    }

    // 3. Selection & reachable highlights + unclipped ocean sea-lanes (MED-08 fix)
    const selectedArmy = selectedArmyId ? state.armies.find((a) => a.id === selectedArmyId) ?? null : null;
    const highlightKey = `${selectedProvinceId ?? ''}|${selectedArmyId ?? ''}|${selectedArmy?.provinceId ?? ''}|${selectedArmy?.targetProvinceId ?? ''}|${selectedArmy?.path?.join(',') ?? ''}`;
    if (highlightKey !== this.lastHighlightKey && this.highlightLayer && this.seaLaneLayer) {
      this.lastHighlightKey = highlightKey;
      this.highlightLayer.innerHTML = '';
      this.seaLaneLayer.innerHTML = '';

      if (selectedArmy) {
        const fromTpl = PROVINCE_BY_ID.get(selectedArmy.provinceId);
        if (fromTpl) {
          const reachIds = [...fromTpl.neighbors, ...fromTpl.seaLinks];
          for (const rid of reachIds) {
            const rp = state.provinces[rid];
            if (!rp) continue;
            const rel = getRelation(state, selectedArmy.factionId, rp.owner);
            if (rp.owner !== selectedArmy.factionId && rel === 'neutral') continue;
            const pts = PROVINCE_POLYGON_POINTS.get(rid);
            if (!pts) continue;
            const isWar = rel === 'war';
            this.highlightLayer.appendChild(
              svgEl('polygon', {
                points: pts,
                fill: isWar ? 'rgba(217, 43, 43, 0.24)' : 'rgba(27, 59, 111, 0.22)',
                stroke: isWar ? '#D92B2B' : '#1B3B6F',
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
        // Sea-lane dashed overlay rendered OUTSIDE landmass clipPath so ocean crossings are always visible!
        if (selTpl) {
          for (const sid of selTpl.seaLinks) {
            const to = PROVINCE_BY_ID.get(sid);
            if (!to || Math.abs(selTpl.x - to.x) > 1900) continue;
            this.seaLaneLayer.appendChild(
              svgEl('line', {
                x1: selTpl.x.toFixed(1),
                y1: selTpl.y.toFixed(1),
                x2: to.x.toFixed(1),
                y2: to.y.toFixed(1),
                stroke: '#1B3B6F',
                'stroke-width': 1.9,
                'stroke-dasharray': '6 5',
                'stroke-opacity': 0.85,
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

    // 5. Crisp Compact Swiss NATO Army Counters + Multi-Hop BFS Animated Marching Arrows
    const armyKey =
      `${selectedArmyId ?? ''}|` +
      state.armies
        .map(
          (a) =>
            `${a.id}:${a.provinceId}:${a.targetProvinceId ?? ''}:${a.path?.join('>') ?? ''}:${a.infantry + a.armor + a.artillery + a.airSupport}:${a.unsupplied ? 1 : 0}`
        )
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

        // Render full multi-hop BFS marching route
        if (army.targetProvinceId) {
          const hops = [army.provinceId, army.targetProvinceId, ...(army.path ?? [])];
          const isPlayer = army.factionId === state.playerFaction;
          const strokeColor = isPlayer ? '#1B3B6F' : '#D92B2B';
          const markerUrl = isPlayer ? 'url(#fv-arrow-head-blue)' : 'url(#fv-arrow-head)';

          for (let h = 0; h < hops.length - 1; h++) {
            const from = PROVINCE_BY_ID.get(hops[h]);
            const to = PROVINCE_BY_ID.get(hops[h + 1]);
            if (!from || !to || Math.abs(from.x - to.x) > 1600) continue;
            const isLast = h === hops.length - 2;
            const attrs: Record<string, string | number> = {
              x1: from.x.toFixed(1),
              y1: from.y.toFixed(1),
              x2: to.x.toFixed(1),
              y2: to.y.toFixed(1),
              stroke: strokeColor,
              'stroke-width': h === 0 ? 2.5 : 1.9,
              'stroke-dasharray': h === 0 ? '8 6' : '5 5',
              'stroke-opacity': h === 0 ? 0.95 : 0.72,
              'vector-effect': 'non-scaling-stroke',
              class: 'fv-march-line',
            };
            if (isLast) {
              attrs['marker-end'] = markerUrl;
            }
            this.marchLayer.appendChild(svgEl('line', attrs));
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

          // Compact Swiss NATO counter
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
              stroke: army.unsupplied ? '#D92B2B' : isSel ? '#D92B2B' : '#111111',
              'stroke-width': isSel || army.unsupplied ? 1.9 : 1.1,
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

          // Red supply-cut badge dot on unsupplied counters
          if (army.unsupplied) {
            g.appendChild(
              svgEl('circle', {
                cx: (cx + 11.5).toFixed(1),
                cy: (cy - 7.5).toFixed(1),
                r: 3.4,
                fill: '#D92B2B',
                stroke: '#FAFAF7',
                'stroke-width': 0.9,
              })
            );
          }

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
            if (this.dragMoved || Date.now() - this.lastDragEndTime < 160) return;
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
