import { BLOCS, FACTIONS } from '../data/factions';
import {
  findNearestProvinceAtWorld,
  PROVINCE_BY_ID,
  WORLD_PROVINCES,
} from '../data/worldMap';
import {
  buildDynamic1935BordersPath,
  GRATICULE_SVG_PATH,
  LANDMASS_SVG_PATH,
  MAP_HEIGHT,
  MAP_WIDTH,
  PROVINCE_HEX_POINTS,
} from '../data/geoProjection';
import { Language } from '../data/i18n';
import { StrategicState } from '../engine/strategic/types';

export type StrategicMapMode = 'political' | 'bloc' | 'resource';

export interface StrategicRendererCallbacks {
  onSelectProvince: (provinceId: string) => void;
  onSelectArmy: (armyId: string | null) => void;
  onOrderArmyMove: (armyId: string, targetProvinceId: string) => void;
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
 * Pure Vector SVG Strategic World Map Renderer.
 * - Uses merged Natural Earth 50m coastlines (ZERO modern country borderlines).
 * - Draws dynamic 1935 national borders strictly between differently-owned provinces.
 * - Zooms and pans via native SVG `viewBox` so every coastline, border, label, and unit
 *   remains razor-sharp with ZERO aliasing at any zoom level (up to 12x).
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
  private highlightLayer: SVGGElement | null = null;
  private armyLayer: SVGGElement | null = null;
  private labelLayer: SVGGElement | null = null;

  // ViewBox camera (world coordinates visible in the SVG viewport)
  private vx = 0;
  private vy = 0;
  private vw = MAP_WIDTH;
  private vh = MAP_HEIGHT;

  // State change tracking
  private lastOwnerHash = -1;
  private lastMapMode: StrategicMapMode | null = null;
  private lastHighlightKey = '';
  private lastArmyKey = '';

  // Pointer & touch gesture state
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartVw = MAP_WIDTH;
  private pinchWorldAnchor = { x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 };

  private isDragging = false;
  private dragStart = { x: 0, y: 0 };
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

    // 1. Defs: Exact Natural Earth 50m merged landmass clipPath (ZERO modern borders)
    const defs = svgEl('defs');
    const clip = svgEl('clipPath', { id: 'fv-earth-50m-clip' });
    clip.appendChild(svgEl('path', { d: LANDMASS_SVG_PATH }));
    defs.appendChild(clip);
    svg.appendChild(defs);

    // 2. Archival Swiss Ocean backdrop (oversized so panning past edges stays ocean)
    svg.appendChild(
      svgEl('rect', {
        x: -4000,
        y: -3000,
        width: MAP_WIDTH + 8000,
        height: MAP_HEIGHT + 6000,
        fill: '#DCE3EB',
      })
    );

    // 3. 10° Lat/Lon Graticule hairlines (non-scaling vector stroke)
    svg.appendChild(
      svgEl('path', {
        d: GRATICULE_SVG_PATH,
        fill: 'none',
        stroke: 'rgba(17, 24, 39, 0.11)',
        'stroke-width': 0.9,
        'vector-effect': 'non-scaling-stroke',
      })
    );

    // 4. Clipped Landmass & 1,238 Vector Province Polygons
    const landGroup = svgEl('g', { 'clip-path': 'url(#fv-earth-50m-clip)' });
    landGroup.appendChild(
      svgEl('rect', {
        x: 0,
        y: 0,
        width: MAP_WIDTH,
        height: MAP_HEIGHT,
        fill: '#E5E1D8',
      })
    );

    const provGroup = svgEl('g', {
      stroke: 'rgba(17, 17, 17, 0.16)',
      'stroke-width': 0.45,
      'vector-effect': 'non-scaling-stroke',
    });

    for (const tpl of WORLD_PROVINCES) {
      const pts = PROVINCE_HEX_POINTS.get(tpl.id);
      if (!pts) continue;
      const poly = svgEl('polygon', {
        points: pts,
        fill: '#E5E1D8',
        'fill-opacity': 0.82,
      });
      provGroup.appendChild(poly);
      this.provincePolygons.set(tpl.id, poly);
    }
    landGroup.appendChild(provGroup);

    // 5. Dynamic 1935 National Borders (clipped cleanly to coastlines, ZERO modern borders)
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
    svg.appendChild(landGroup);

    // 6. Pure Natural Earth 50m Exterior Coastlines ONLY (ZERO modern country outlines)
    svg.appendChild(
      svgEl('path', {
        d: LANDMASS_SVG_PATH,
        fill: 'none',
        stroke: '#111111',
        'stroke-width': 1.25,
        'stroke-linejoin': 'round',
        'vector-effect': 'non-scaling-stroke',
      })
    );

    // 7. Highlight Layer (Selected province, reachable provinces, sea lanes)
    this.highlightLayer = svgEl('g');
    svg.appendChild(this.highlightLayer);

    // 8. Swiss Cartographic Neatline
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
      })
    );

    // 9. Capital Markers & Vector Labels
    this.labelLayer = svgEl('g', { 'pointer-events': 'none' });
    this.buildCapitalLabels();
    svg.appendChild(this.labelLayer);

    // 10. Vector Swiss NATO Army Counters
    this.armyLayer = svgEl('g');
    svg.appendChild(this.armyLayer);

    mountEl.appendChild(svg);

    this.resetView();
    this.attachPointerControls(mountEl, svg);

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
    const cx = this.vx + this.vw * 0.5;
    const cy = this.vy + this.vh * 0.5;
    const minVw = MAP_WIDTH / 12; // 12x razor-sharp vector zoom
    const maxVw = MAP_WIDTH * 1.35;
    const newVw = Math.max(minVw, Math.min(maxVw, this.vw / factor));
    const aspect = this.getViewportAspect();
    this.vw = newVw;
    this.vh = newVw / aspect;
    this.vx = cx - this.vw * 0.5;
    this.vy = cy - this.vh * 0.5;
    this.applyViewBox();
  }

  public resetView(): void {
    if (this.destroyed || !this.mountEl) return;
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

      // Capital square marker (black outer + signal red core)
      this.labelLayer.appendChild(
        svgEl('rect', {
          x: (tpl.x - 5.5).toFixed(1),
          y: (tpl.y - 5.5).toFixed(1),
          width: 11,
          height: 11,
          fill: '#111111',
        })
      );
      this.labelLayer.appendChild(
        svgEl('rect', {
          x: (tpl.x - 2.5).toFixed(1),
          y: (tpl.y - 2.5).toFixed(1),
          width: 5,
          height: 5,
          fill: '#D92B2B',
        })
      );

      // Pure vector capital label (always crisp at any zoom)
      const lbl = svgEl('text', {
        x: tpl.x.toFixed(1),
        y: (tpl.y + 18).toFixed(1),
        'text-anchor': 'middle',
        fill: '#111111',
        stroke: '#FAFAF7',
        'stroke-width': 3.5,
        'paint-order': 'stroke fill',
        'font-family': 'Helvetica Neue, Inter, Noto Sans Thai, sans-serif',
        'font-size': 12.5,
        'font-weight': 800,
        'letter-spacing': '0.5',
      });
      lbl.textContent = tpl.name.en.toUpperCase();
      this.labelLayer.appendChild(lbl);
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
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 1) {
        this.isDragging = true;
        this.dragMoved = false;
        this.dragStart = { x: e.clientX, y: e.clientY };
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
      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2 && this.pinchStartDist > 0) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const rect = mountEl.getBoundingClientRect();
        const midRx = ((pts[0].x + pts[1].x) * 0.5 - rect.left) / Math.max(1, rect.width);
        const midRy = ((pts[0].y + pts[1].y) * 0.5 - rect.top) / Math.max(1, rect.height);

        const minVw = MAP_WIDTH / 12;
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
        // If user tapped an army counter directly, let its click handler run
        const target = e.target as Element | null;
        if (target?.closest('[data-army-id]')) return;

        const w = this.screenToWorld(e.clientX, e.clientY);
        const hit = findNearestProvinceAtWorld(w.x, w.y, 36);
        if (hit) {
          if (this.selectedArmyId) {
            this.callbacks.onOrderArmyMove(this.selectedArmyId, hit.id);
          }
          this.callbacks.onSelectProvince(hit.id);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = mountEl.getBoundingClientRect();
      const rx = (e.clientX - rect.left) / Math.max(1, rect.width);
      const ry = (e.clientY - rect.top) / Math.max(1, rect.height);
      const worldX = this.vx + rx * this.vw;
      const worldY = this.vy + ry * this.vh;

      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      const minVw = MAP_WIDTH / 12;
      const maxVw = MAP_WIDTH * 1.35;
      const newVw = Math.max(minVw, Math.min(maxVw, this.vw / factor));
      const aspect = this.getViewportAspect();

      this.vw = newVw;
      this.vh = newVw / aspect;
      this.vx = worldX - rx * this.vw;
      this.vy = worldY - ry * this.vh;
      this.applyViewBox();
    };

    svg.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    svg.addEventListener('wheel', onWheel, { passive: false });

    this.cleanupListeners = () => {
      svg.removeEventListener('pointerdown', onPointerDown);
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

    // 2. Update province fills & dynamic 1935 borders only when ownership or mode changes
    if (ownerHash !== this.lastOwnerHash || mapMode !== this.lastMapMode) {
      for (const tpl of WORLD_PROVINCES) {
        const prov = state.provinces[tpl.id];
        if (!prov) continue;
        const poly = this.provincePolygons.get(tpl.id);
        if (!poly) continue;

        let fill = '#E5E1D8';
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

      if (ownerHash !== this.lastOwnerHash && this.borders1935Path) {
        this.borders1935Path.setAttribute('d', buildDynamic1935BordersPath(state));
      }
      this.lastOwnerHash = ownerHash;
      this.lastMapMode = mapMode;
    }

    // 3. Update selection & reachable highlights + sea lanes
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
            const pts = PROVINCE_HEX_POINTS.get(rid);
            if (!pts) continue;
            this.highlightLayer.appendChild(
              svgEl('polygon', {
                points: pts,
                fill: 'rgba(27, 59, 111, 0.18)',
                stroke: '#1B3B6F',
                'stroke-width': 2.2,
                'vector-effect': 'non-scaling-stroke',
                'pointer-events': 'none',
              })
            );
          }
        }
      }

      if (selectedProvinceId) {
        const selTpl = PROVINCE_BY_ID.get(selectedProvinceId);
        const selPts = PROVINCE_HEX_POINTS.get(selectedProvinceId);
        if (selPts) {
          this.highlightLayer.appendChild(
            svgEl('polygon', {
              points: selPts,
              fill: 'rgba(217, 43, 43, 0.16)',
              stroke: '#D92B2B',
              'stroke-width': 3,
              'vector-effect': 'non-scaling-stroke',
              'pointer-events': 'none',
            })
          );
        }
        if (selTpl) {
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
                'pointer-events': 'none',
              })
            );
          }
        }
      }
    }

    // 4. Render crisp vector Swiss NATO army counters
    const armyKey =
      `${selectedArmyId ?? ''}|` +
      state.armies
        .map((a) => `${a.id}:${a.provinceId}:${a.infantry + a.armor + a.artillery + a.airSupport}`)
        .join(',');

    if (armyKey !== this.lastArmyKey && this.armyLayer) {
      this.lastArmyKey = armyKey;
      this.armyLayer.innerHTML = '';

      const grouped = new Map<string, typeof state.armies>();
      for (const army of state.armies) {
        const arr = grouped.get(army.provinceId) ?? [];
        arr.push(army);
        grouped.set(army.provinceId, arr);
      }

      for (const [provId, armies] of grouped.entries()) {
        const tpl = PROVINCE_BY_ID.get(provId);
        if (!tpl) continue;

        armies.forEach((army, idxInProv) => {
          const isSel = army.id === selectedArmyId;
          const facColor = FACTIONS[army.factionId]?.color ?? '#111111';
          const cx = tpl.x + idxInProv * 12;
          const cy = tpl.y - 22 - idxInProv * 8;
          const strength = army.infantry + army.armor + army.artillery + army.airSupport;

          const g = svgEl('g', {
            'data-army-id': army.id,
            cursor: 'pointer',
          });

          // Hard Swiss drop shadow
          g.appendChild(
            svgEl('rect', {
              x: (cx - 17).toFixed(1),
              y: (cy - 10).toFixed(1),
              width: 38,
              height: 24,
              fill: '#111111',
            })
          );

          // Main white counter box
          g.appendChild(
            svgEl('rect', {
              x: (cx - 19).toFixed(1),
              y: (cy - 12).toFixed(1),
              width: 38,
              height: 24,
              fill: isSel ? '#111111' : '#FAFAF7',
              stroke: isSel ? '#D92B2B' : '#111111',
              'stroke-width': isSel ? 2.4 : 1.5,
            })
          );

          // Faction color chip
          g.appendChild(
            svgEl('rect', {
              x: (cx - 16).toFixed(1),
              y: (cy - 9).toFixed(1),
              width: 9,
              height: 18,
              fill: facColor,
              stroke: '#111111',
              'stroke-width': 0.8,
            })
          );

          // Strength number
          const num = svgEl('text', {
            x: (cx + 5).toFixed(1),
            y: (cy + 4.5).toFixed(1),
            'text-anchor': 'middle',
            fill: isSel ? '#FAFAF7' : '#111111',
            'font-family': 'JetBrains Mono, ui-monospace, monospace',
            'font-size': 12,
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
    this.cleanupListeners?.();
    this.resizeObserver?.disconnect();
    if (this.mountEl) this.mountEl.innerHTML = '';
    this.svg = null;
    this.provincePolygons.clear();
    this.provinceFillCache.clear();
  }
}
