import { ALL_FACTION_IDS, BLOCS, FACTIONS } from '../data/factions';
import {
  findNearestProvinceAtWorld,
  PROVINCE_BY_ID,
  WORLD_PROVINCES,
} from '../data/worldMap';
import {
  buildDynamic1935BordersPath,
  computeTerritoryLabelAnchors,
  getAllProvinceHairlinesPath,
  getPrecomputedEdges,
  getProvincePathDMap,
  GRATICULE_SVG_PATH,
  LANDMASS_SVG_PATH,
  MAP_HEIGHT,
  MAP_WIDTH,
  PROVINCE_POLYGON_POINTS,
} from '../data/geoProjection';
import { Language } from '../data/i18n';
import { StrategicState } from '../engine/strategic/types';
import { computeFactionSupplyMap, getRelation, isProvinceCore } from '../engine/strategic/strategicEngine';
import { getProvincesWithinHops } from '../engine/strategic/autoResolve';

export type StrategicMapMode = 'political' | 'bloc' | 'resource' | 'supply' | 'resistance';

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
 * Pure Vector SVG Strategic World Map Renderer (Tablet & Android WebView Accelerated).
 *
 * Key GPU/Skia performance guarantees (zero tablet freeze, 60 FPS pan/zoom, zero aliasing):
 * 1. ZERO <clipPath> over 1,787 polygons: uses a single flat Even-Odd Inverse Ocean Mask
 *    (`fill-rule="evenodd"`) placed above land fills/borders/highlights so coastal clipping
 *    renders in ~1-2 ms on mobile GPUs instead of stalling Skia with 1,787 clip intersections.
 * 2. Grouped Color <path> Batching: merges all 1,787 provinces into <= 54 fill <path> nodes
 *    (6 in Bloc mode, 5 in Supply mode, 3 in Resource mode) + 1 single internal hairline path.
 * 3. GPU-Cached Zoom-Scaled Strokes: dynamically adjusts stroke-width on zoom instead of
 *    `non-scaling-stroke` + `geometricPrecision` on heavy vector paths, preserving Skia path caching.
 * 4. On-Demand RAF Camera Loop: zero idle 60 FPS RAF spinning or full-SVG infinite CSS animations.
 */
export class StrategicMapRenderer {
  private callbacks: StrategicRendererCallbacks;
  private mountEl: HTMLElement | null = null;
  private mountRect = { left: 0, top: 0, width: 1280, height: 720 };
  private svg: SVGSVGElement | null = null;
  private resizeObserver: ResizeObserver | null = null;

  // Persistent vector layers (<= ~120 total SVG nodes instead of ~2,000)
  private provinceFillLayer: SVGGElement | null = null;
  private provinceHairlinePath: SVGPathElement | null = null;
  private borders1935Path: SVGPathElement | null = null;
  private frontlinePath: SVGPathElement | null = null;
  private highlightLayer: SVGGElement | null = null;
  private graticulePath: SVGPathElement | null = null;
  private coastlinePath: SVGPathElement | null = null;
  private seaLaneLayer: SVGGElement | null = null;
  private territoryLabelLayer: SVGGElement | null = null;
  private marchLayer: SVGGElement | null = null;
  private battleFlashLayer: SVGGElement | null = null;
  private labelLayer: SVGGElement | null = null;
  private armyLayer: SVGGElement | null = null;

  // ViewBox camera + on-demand inertial physics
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
  private dragRafId = 0;
  private lastLodClass = '';
  private lastStrokeZoom = -1;

  // State change tracking
  private lastOwnerHash = -1;
  private lastBlocHash = -1;
  private lastWarHash = -1;
  private lastResHash = -1;
  private lastMapMode: StrategicMapMode | null = null;
  private lastLang: Language | null = null;
  private lastHighlightKey = '';
  private lastArmyKey = '';
  private lastBattleKey = '';
  private lastHoveredId: string | null = null;
  private lastHoverTs = 0;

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

  private refreshMountRect(): void {
    if (!this.mountEl) return;
    const r = this.mountEl.getBoundingClientRect();
    this.mountRect = {
      left: r.left,
      top: r.top,
      width: Math.max(1, r.width || this.mountEl.clientWidth || 1280),
      height: Math.max(1, r.height || this.mountEl.clientHeight || 720),
    };
  }

  async init(mountEl: HTMLElement): Promise<void> {
    if (this.destroyed) return;
    this.mountEl = mountEl;
    mountEl.innerHTML = '';
    this.refreshMountRect();

    const svg = svgEl('svg', {
      width: '100%',
      height: '100%',
      preserveAspectRatio: 'xMidYMid meet',
    });
    svg.style.display = 'block';
    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.style.touchAction = 'none';
    svg.style.background = '#DCE3EB';
    svg.style.userSelect = 'none';
    svg.style.contain = 'strict';
    this.svg = svg;

    // 1. Defs: Zoom-adaptive LOD CSS + marching arrow markers (zero continuous full-SVG animations!)
    const defs = svgEl('defs');
    const style = svgEl('style');
    style.textContent = `
      svg.fv-zoom-low .fv-cap-sec, svg.fv-zoom-low .fv-cap-minor { display: none; }
      svg.fv-zoom-med .fv-cap-minor { display: none; }
      svg.fv-zoom-high .fv-terr-lbl { opacity: 0.22; }
    `;
    defs.appendChild(style);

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

    // 2. Archival Swiss Ocean backdrop (under land fills)
    svg.appendChild(
      svgEl('rect', {
        x: -4000,
        y: -3000,
        width: MAP_WIDTH + 8000,
        height: MAP_HEIGHT + 6000,
        fill: '#DCE3EB',
        'pointer-events': 'none',
      })
    );

    // 3. Batched Province Fill Layer (<= 54 merged color <path> elements instead of 1,787 <polygon>s!)
    this.provinceFillLayer = svgEl('g', {
      'fill-opacity': 0.88,
      'pointer-events': 'none',
    });
    svg.appendChild(this.provinceFillLayer);

    // 4. Single merged internal province hairlines path (replaces 1,787 polygon strokes)
    this.provinceHairlinePath = svgEl('path', {
      d: getAllProvinceHairlinesPath(),
      fill: 'none',
      stroke: 'rgba(17, 17, 17, 0.16)',
      'stroke-width': 0.45,
      'pointer-events': 'none',
    });
    svg.appendChild(this.provinceHairlinePath);

    // 5. Dynamic 1935 National Borders (exact shared Voronoi edges)
    this.borders1935Path = svgEl('path', {
      d: '',
      fill: 'none',
      stroke: '#111111',
      'stroke-width': 1.4,
      'stroke-linecap': 'round',
      'pointer-events': 'none',
    });
    svg.appendChild(this.borders1935Path);

    // 5b. Signal Red Active War Frontlines
    this.frontlinePath = svgEl('path', {
      d: '',
      fill: 'none',
      stroke: '#D92B2B',
      'stroke-width': 3.0,
      'stroke-linecap': 'round',
      'pointer-events': 'none',
    });
    svg.appendChild(this.frontlinePath);

    // 6. Land Selection & Reachable Province Highlights (masked cleanly by Ocean Mask below!)
    this.highlightLayer = svgEl('g', { 'pointer-events': 'none' });
    svg.appendChild(this.highlightLayer);

    // 7. EVEN-ODD INVERSE OCEAN MASK — replaces expensive 55,945-vertex <clipPath> with 1 flat GPU path!
    // Everything outside Natural Earth 50m coastlines is crisply painted in Swiss Ocean #DCE3EB.
    const oceanMaskD = `M-4000,-3000H${MAP_WIDTH + 4000}V${MAP_HEIGHT + 3000}H-4000Z${LANDMASS_SVG_PATH}`;
    svg.appendChild(
      svgEl('path', {
        d: oceanMaskD,
        fill: '#DCE3EB',
        'fill-rule': 'evenodd',
        'pointer-events': 'none',
      })
    );

    // 8. 10° Lat/Lon Graticule hairlines (visible cleanly over ocean & land)
    this.graticulePath = svgEl('path', {
      d: GRATICULE_SVG_PATH,
      fill: 'none',
      stroke: 'rgba(17, 24, 39, 0.09)',
      'stroke-width': 0.85,
      'pointer-events': 'none',
    });
    svg.appendChild(this.graticulePath);

    // 9. Single Simplified Natural Earth 50m Exterior Coastlines
    this.coastlinePath = svgEl('path', {
      d: LANDMASS_SVG_PATH,
      fill: 'none',
      stroke: '#111111',
      'stroke-width': 1.2,
      'pointer-events': 'none',
    });
    svg.appendChild(this.coastlinePath);

    // 10. Unclipped Sea-Lane Overlay (MED-08 fix: always visible across oceans!)
    this.seaLaneLayer = svgEl('g', { 'pointer-events': 'none' });
    svg.appendChild(this.seaLaneLayer);

    // 11. Large-Territory Uppercase Swiss Cartographic Nation Labels
    this.territoryLabelLayer = svgEl('g', { 'pointer-events': 'none' });
    svg.appendChild(this.territoryLabelLayer);

    // 12. Marching Arrows & Frontline Battle Markers
    this.marchLayer = svgEl('g', { 'pointer-events': 'none' });
    this.battleFlashLayer = svgEl('g', { 'pointer-events': 'none' });
    svg.appendChild(this.marchLayer);
    svg.appendChild(this.battleFlashLayer);

    // 13. Swiss Cartographic Neatline
    svg.appendChild(
      svgEl('rect', {
        x: 20,
        y: 16,
        width: MAP_WIDTH - 40,
        height: MAP_HEIGHT - 32,
        fill: 'none',
        stroke: '#111111',
        'stroke-width': 2,
        'pointer-events': 'none',
      })
    );

    // 14. Zoom-Adaptive LOD Capital Markers & Labels
    this.labelLayer = svgEl('g', { 'pointer-events': 'none' });
    this.buildCapitalLabels('en');
    svg.appendChild(this.labelLayer);

    // 15. Vector Swiss NATO Army Counters
    this.armyLayer = svgEl('g');
    svg.appendChild(this.armyLayer);

    mountEl.appendChild(svg);

    this.resetView();
    this.attachPointerControls(mountEl, svg);

    this.resizeObserver = new ResizeObserver(() => {
      if (this.destroyed || !this.mountEl) return;
      this.refreshMountRect();
      this.syncAspectKeepingCenter();
    });
    this.resizeObserver.observe(mountEl);
  }

  private getViewportAspect(): number {
    return this.mountRect.width / Math.max(1, this.mountRect.height);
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

  private updateLodAndStrokes(): void {
    if (!this.svg) return;
    const zoom = MAP_WIDTH / Math.max(1, this.vw);
    const lodClass = zoom < 1.55 ? 'fv-zoom-low' : zoom < 3.2 ? 'fv-zoom-med' : 'fv-zoom-high';
    if (lodClass !== this.lastLodClass) {
      this.svg.classList.remove('fv-zoom-low', 'fv-zoom-med', 'fv-zoom-high');
      this.svg.classList.add(lodClass);
      this.lastLodClass = lodClass;
    }

    // Keep razor-sharp vector stroke widths across 1x-16x zoom WITHOUT disabling GPU path caching
    if (this.lastStrokeZoom < 0 || Math.abs(zoom - this.lastStrokeZoom) / Math.max(0.5, this.lastStrokeZoom) > 0.06) {
      this.lastStrokeZoom = zoom;
      const inv = 1 / Math.max(0.75, zoom);
      this.coastlinePath?.setAttribute('stroke-width', Math.max(0.18, 1.2 * inv).toFixed(2));
      this.borders1935Path?.setAttribute('stroke-width', Math.max(0.22, 1.45 * inv).toFixed(2));
      this.frontlinePath?.setAttribute('stroke-width', Math.max(0.45, 3.1 * inv).toFixed(2));
      this.provinceHairlinePath?.setAttribute('stroke-width', Math.max(0.12, 0.45 * inv).toFixed(2));
      this.graticulePath?.setAttribute('stroke-width', Math.max(0.16, 0.85 * inv).toFixed(2));
    }
  }

  private applyViewBox(): void {
    if (!this.svg) return;
    this.clampViewBox();
    this.svg.setAttribute(
      'viewBox',
      `${this.vx.toFixed(2)} ${this.vy.toFixed(2)} ${this.vw.toFixed(2)} ${this.vh.toFixed(2)}`
    );
    this.updateLodAndStrokes();
  }

  private scheduleDragViewBox(): void {
    if (this.dragRafId !== 0 || this.destroyed) return;
    this.dragRafId = requestAnimationFrame(() => {
      this.dragRafId = 0;
      if (!this.destroyed) this.applyViewBox();
    });
  }

  /** On-demand inertial/zoom camera RAF loop — stops completely when idle (0% idle CPU/GPU!). */
  private ensureCameraLoop(): void {
    if (this.animRafId !== 0 || this.destroyed) return;
    const step = () => {
      this.animRafId = 0;
      if (this.destroyed) return;
      let needsNext = false;

      if (this.targetVw !== null && this.targetVx !== null && this.targetVy !== null) {
        const ease = 0.24;
        this.vw += (this.targetVw - this.vw) * ease;
        this.vx += (this.targetVx - this.vx) * ease;
        this.vy += (this.targetVy - this.vy) * ease;
        this.vh = this.vw / this.getViewportAspect();
        if (Math.abs(this.targetVw - this.vw) < 0.8) {
          this.vw = this.targetVw;
          this.vx = this.targetVx;
          this.vy = this.targetVy;
          this.vh = this.vw / this.getViewportAspect();
          this.targetVw = this.targetVx = this.targetVy = null;
        } else {
          needsNext = true;
        }
        this.applyViewBox();
      } else if (!this.isDragging && (Math.abs(this.velX) > 0.25 || Math.abs(this.velY) > 0.25)) {
        this.vx += this.velX;
        this.vy += this.velY;
        this.velX *= 0.84;
        this.velY *= 0.84;
        this.applyViewBox();
        if (Math.abs(this.velX) > 0.25 || Math.abs(this.velY) > 0.25) {
          needsNext = true;
        } else {
          this.velX = 0;
          this.velY = 0;
        }
      }

      if (needsNext) {
        this.animRafId = requestAnimationFrame(step);
      }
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
    this.ensureCameraLoop();
  }

  public resetView(): void {
    if (this.destroyed || !this.mountEl) return;
    this.refreshMountRect();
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

    const frag = document.createDocumentFragment();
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
        'stroke-width': 2.4,
        'paint-order': 'stroke fill',
        'font-family': 'Helvetica Neue, Inter, Noto Sans Thai, sans-serif',
        'font-size': tier === 'great_power' ? 9.0 : 8.0,
        'font-weight': 800,
        'letter-spacing': lang === 'th' ? '0.1' : '0.45',
      });
      lbl.textContent = capLabel;
      g.appendChild(lbl);
      frag.appendChild(g);
    }
    this.labelLayer.appendChild(frag);
  }

  private rebuildTerritoryLabels(state: StrategicState, lang: Language): void {
    if (!this.territoryLabelLayer) return;
    this.territoryLabelLayer.innerHTML = '';

    const frag = document.createDocumentFragment();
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
        'stroke-width': 2.0,
        'paint-order': 'stroke fill',
        'font-family': 'Helvetica Neue, Inter, Noto Sans Thai, sans-serif',
        'font-size': a.fontSize.toFixed(1),
        'font-weight': 900,
        'letter-spacing': lang === 'th' ? '0.6' : '2.4',
        class: 'fv-terr-lbl',
      });
      txt.textContent = lang === 'th' ? def.shortName.th : def.shortName.en.toUpperCase();
      frag.appendChild(txt);
    }
    this.territoryLabelLayer.appendChild(frag);
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.mountRect;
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

  private attachPointerControls(_mountEl: HTMLElement, svg: SVGSVGElement): void {
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
      this.refreshMountRect();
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
      // Desktop hover tooltip throttled to <= 20 Hz so mouse movement never thrashes React
      if (e.pointerType === 'mouse' && !this.isDragging && this.callbacks.onHoverProvince) {
        const now = performance.now();
        if (now - this.lastHoverTs >= 50) {
          this.lastHoverTs = now;
          const w = this.screenToWorld(e.clientX, e.clientY);
          const hit = findNearestProvinceAtWorld(w.x, w.y, this.getZoomScaledPickRadius(75));
          const nextId = hit ? hit.id : null;
          if (nextId !== this.lastHoveredId || nextId !== null) {
            this.lastHoveredId = nextId;
            this.callbacks.onHoverProvince(nextId, e.clientX, e.clientY);
          }
        }
      }

      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const rect = this.mountRect;

      if (this.activePointers.size === 2 && this.pinchStartDist > 0) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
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
        this.scheduleDragViewBox();
        this.dragMoved = true;
        return;
      }

      if (!this.isDragging) return;
      const dx = e.clientX - this.dragStart.x;
      const dy = e.clientY - this.dragStart.y;
      if (Math.hypot(dx, dy) > 8) this.dragMoved = true;

      const stepDx = e.clientX - this.lastDragPos.x;
      const stepDy = e.clientY - this.lastDragPos.y;
      this.lastDragPos = { x: e.clientX, y: e.clientY };

      this.velX = -(stepDx / Math.max(1, rect.width)) * this.vw * 0.85;
      this.velY = -(stepDy / Math.max(1, rect.height)) * this.vh * 0.85;

      this.vx = this.viewBoxStart.vx - (dx / Math.max(1, rect.width)) * this.vw;
      this.vy = this.viewBoxStart.vy - (dy / Math.max(1, rect.height)) * this.vh;
      this.scheduleDragViewBox();
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasSingleTap = this.activePointers.size === 1 && !this.dragMoved;
      if (this.dragMoved) {
        this.lastDragEndTime = Date.now();
      }
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) this.pinchStartDist = 0;
      if (this.activePointers.size === 0) {
        this.isDragging = false;
        if (this.dragMoved && (Math.abs(this.velX) > 0.4 || Math.abs(this.velY) > 0.4)) {
          this.ensureCameraLoop();
        }
      }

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
      const rect = this.mountRect;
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
      this.ensureCameraLoop();
    };

    svg.addEventListener('pointerdown', onPointerDown);
    svg.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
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
    lang: Language,
    selectedAirWingId: string | null = null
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

    let resHash = this.lastResHash;
    if (mapMode === 'resistance') {
      resHash = 2166136261;
      for (let i = 0; i < WORLD_PROVINCES.length; i++) {
        const p = state.provinces[WORLD_PROVINCES[i].id];
        if (!p || isProvinceCore(p)) continue;
        const bucket = (p.resistance ?? 0) >= 55 ? 3 : (p.resistance ?? 0) >= 25 ? 2 : 1;
        resHash = fnv1aFeed(resHash, `${p.id}:${bucket}`);
      }
    }

    const ownerChanged = ownerHash !== this.lastOwnerHash;
    const blocChanged = blocHash !== this.lastBlocHash;
    const warChanged = warHash !== this.lastWarHash;
    const resChanged = mapMode === 'resistance' && resHash !== this.lastResHash;
    const modeChanged = mapMode !== this.lastMapMode;
    const langChanged = lang !== this.lastLang;

    if (langChanged) {
      this.buildCapitalLabels(lang);
      this.rebuildTerritoryLabels(state, lang);
      this.lastLang = lang;
    }

    // 2. Rebuild Batched Per-Color Province Fill <path>s (<= 54 nodes total!)
    const needsFillUpdate =
      ownerChanged ||
      modeChanged ||
      resChanged ||
      (mapMode === 'bloc' && blocChanged) ||
      (mapMode === 'supply' && warChanged);

    if (needsFillUpdate && this.provinceFillLayer) {
      const playerSupplySet =
        mapMode === 'supply' ? computeFactionSupplyMap(state, state.playerFaction) : null;
      const pathDMap = getProvincePathDMap();
      const buckets = new Map<string, string[]>();

      for (let i = 0; i < WORLD_PROVINCES.length; i++) {
        const tpl = WORLD_PROVINCES[i];
        const prov = state.provinces[tpl.id];
        if (!prov) continue;
        const d = pathDMap.get(tpl.id);
        if (!d) continue;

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
        } else if (mapMode === 'resistance') {
          if (isProvinceCore(prov)) {
            fill = prov.owner === state.playerFaction ? '#C9D6E3' : '#D8D4C9';
          } else {
            const res = prov.resistance ?? 0;
            fill = res >= 55 ? '#D92B2B' : res >= 25 ? '#EA580C' : '#EAB308';
          }
        } else {
          const score = prov.baseIndustry + prov.baseOil * 1.4;
          fill = score >= 14 ? '#D92B2B' : score >= 9 ? '#1B3B6F' : '#8A867C';
        }

        let arr = buckets.get(fill);
        if (!arr) {
          arr = [];
          buckets.set(fill, arr);
        }
        arr.push(d);
      }

      const frag = document.createDocumentFragment();
      for (const [fill, parts] of buckets.entries()) {
        frag.appendChild(
          svgEl('path', {
            d: parts.join(''),
            fill,
          })
        );
      }
      this.provinceFillLayer.innerHTML = '';
      this.provinceFillLayer.appendChild(frag);

      if (ownerChanged) {
        if (this.borders1935Path) {
          this.borders1935Path.setAttribute('d', buildDynamic1935BordersPath(state));
        }
        this.rebuildTerritoryLabels(state, lang);
      }

      this.lastOwnerHash = ownerHash;
      this.lastBlocHash = blocHash;
      this.lastResHash = resHash;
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

      const hlFrag = document.createDocumentFragment();
      const seaFrag = document.createDocumentFragment();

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
            hlFrag.appendChild(
              svgEl('polygon', {
                points: pts,
                fill: isWar ? 'rgba(217, 43, 43, 0.26)' : 'rgba(27, 59, 111, 0.24)',
                stroke: isWar ? '#D92B2B' : '#1B3B6F',
                'stroke-width': 2.0,
              })
            );
          }
        }
      }

      if (selectedProvinceId) {
        const selTpl = PROVINCE_BY_ID.get(selectedProvinceId);
        const selPts = PROVINCE_POLYGON_POINTS.get(selectedProvinceId);
        if (selPts) {
          hlFrag.appendChild(
            svgEl('polygon', {
              points: selPts,
              fill: 'rgba(217, 43, 43, 0.24)',
              stroke: '#D92B2B',
              'stroke-width': 2.6,
            })
          );
        }
        // Sea-lane dashed overlay rendered ABOVE Ocean Mask so ocean crossings are always visible!
        if (selTpl) {
          for (const sid of selTpl.seaLinks) {
            const to = PROVINCE_BY_ID.get(sid);
            if (!to || Math.abs(selTpl.x - to.x) > 1900) continue;
            seaFrag.appendChild(
              svgEl('line', {
                x1: selTpl.x.toFixed(1),
                y1: selTpl.y.toFixed(1),
                x2: to.x.toFixed(1),
                y2: to.y.toFixed(1),
                stroke: '#1B3B6F',
                'stroke-width': 1.9,
                'stroke-dasharray': '6 5',
                'stroke-opacity': 0.85,
              })
            );
          }
        }
      }

      this.highlightLayer.appendChild(hlFrag);
      this.seaLaneLayer.appendChild(seaFrag);
    }

    // 4. Frontline Battle Marker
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
            })
          );
        }
      }
    }

    // 5. Crisp Combined Swiss NATO Province-Faction Badges + Multi-Hop BFS Marching Arrows
    const groupColorById = new Map<string, string>();
    if (state.commandGroups) {
      for (const g of state.commandGroups) {
        groupColorById.set(g.id, g.color);
      }
    }

    const fleetKey = (state.fleets ?? [])
      .map((fl) => `${fl.id}:${fl.provinceId}:${fl.targetProvinceId ?? ''}:${fl.vessels}:${fl.mission}`)
      .join(',');
    const airKey = (state.airWings ?? [])
      .map((w) => `${w.id}:${w.baseProvinceId}:${w.fighters + w.bombers}:${w.mission}`)
      .join(',');

    const armyKey =
      `${selectedArmyId ?? ''}|${selectedAirWingId ?? ''}|` +
      state.armies
        .map((a) => {
          const brig = a.brigades
            ? a.brigades.infantry + a.brigades.armor + a.brigades.artillery + a.brigades.airSupport
            : (a.infantry + a.armor + a.artillery + a.airSupport) * 3;
          const defFlag = state.factions[a.factionId]?.lastUpkeep?.inDeficit ? 1 : 0;
          return `${a.id}:${a.provinceId}:${a.targetProvinceId ?? ''}:${a.path?.join('>') ?? ''}:${brig}:${a.unsupplied ? 1 : 0}:${defFlag}:${a.commandGroupId ?? ''}`;
        })
        .join(',') +
      `|F:${fleetKey}|A:${airKey}`;

    if (armyKey !== this.lastArmyKey && this.armyLayer && this.marchLayer) {
      this.lastArmyKey = armyKey;
      this.armyLayer.innerHTML = '';
      this.marchLayer.innerHTML = '';

      const marchFrag = document.createDocumentFragment();
      const armyFrag = document.createDocumentFragment();

      // Group armies by province -> faction so every (province, faction) renders ONE crisp combined badge (ZERO diagonal staircases)
      const byProvince = new Map<string, Map<string, typeof state.armies>>();
      for (const army of state.armies) {
        let facMap = byProvince.get(army.provinceId);
        if (!facMap) {
          facMap = new Map();
          byProvince.set(army.provinceId, facMap);
        }
        const arr = facMap.get(army.factionId);
        if (arr) arr.push(army);
        else facMap.set(army.factionId, [army]);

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
            };
            if (isLast) {
              attrs['marker-end'] = markerUrl;
            }
            marchFrag.appendChild(svgEl('line', attrs));
          }
        }
      }

      for (const [provId, facMap] of byProvince.entries()) {
        const tpl = PROVINCE_BY_ID.get(provId);
        if (!tpl) continue;

        // Order factions deterministically: player first, then largest total strength (max 2 side-by-side badges)
        const facEntries = Array.from(facMap.entries()).sort((a, b) => {
          if (a[0] === state.playerFaction) return -1;
          if (b[0] === state.playerFaction) return 1;
          return b[1].length - a[1].length;
        });
        const visibleEntries = facEntries.slice(0, 2);

        visibleEntries.forEach(([factionId, armies], facIdx) => {
          const isSel = armies.some((a) => a.id === selectedArmyId);
          const facColor = FACTIONS[factionId]?.color ?? '#111111';
          const sideOffset = visibleEntries.length === 2 ? (facIdx === 0 ? -14 : 14) : 0;
          const cx = tpl.x + sideOffset;
          const cy = tpl.y - 13;

          let totalDivs = 0;
          let totalBrigades = 0;
          let anyUnsupplied = false;
          let groupColor: string | null = null;

          for (const a of armies) {
            const b = a.brigades;
            if (b) {
              totalBrigades += b.infantry + b.armor + b.artillery + b.airSupport;
            } else {
              totalBrigades += (a.infantry + a.armor + a.artillery + a.airSupport) * 3;
            }
            totalDivs += a.infantry + a.armor + a.artillery + a.airSupport;
            if (a.unsupplied) anyUnsupplied = true;
            if (!groupColor && a.commandGroupId) {
              groupColor = groupColorById.get(a.commandGroupId) ?? null;
            }
          }

          const inDeficit = Boolean(state.factions[factionId]?.lastUpkeep?.inDeficit);
          const alertState = anyUnsupplied || inDeficit;
          const labelText = totalDivs > 0 ? String(totalDivs) : `${Math.max(1, totalBrigades)}B`;
          const primaryArmy = armies.find((a) => a.id === selectedArmyId) ?? armies[0];

          const g = svgEl('g', {
            'data-army-id': primaryArmy.id,
            'data-province-stack': `${provId}:${factionId}:${armies.length}`,
            cursor: 'pointer',
          });

          // Hard Swiss drop shadow
          g.appendChild(
            svgEl('rect', {
              x: (cx - 12.5).toFixed(1),
              y: (cy - 6.5).toFixed(1),
              width: 27,
              height: 15.5,
              fill: '#111111',
            })
          );
          // Main NATO counter plate
          g.appendChild(
            svgEl('rect', {
              x: (cx - 14).toFixed(1),
              y: (cy - 8).toFixed(1),
              width: 27,
              height: 15.5,
              fill: isSel ? '#111111' : '#FAFAF7',
              stroke: alertState ? '#D92B2B' : isSel ? '#D92B2B' : '#111111',
              'stroke-width': isSel || alertState ? 1.9 : 1.1,
            })
          );
          // Left faction color stripe
          g.appendChild(
            svgEl('rect', {
              x: (cx - 12.2).toFixed(1),
              y: (cy - 6.2).toFixed(1),
              width: 5.5,
              height: 11.8,
              fill: facColor,
              stroke: '#111111',
              'stroke-width': 0.55,
            })
          );

          // Thin top Command Army Group color bar (when assigned to an Army Group)
          if (groupColor) {
            g.appendChild(
              svgEl('rect', {
                x: (cx - 6.2).toFixed(1),
                y: (cy - 7.3).toFixed(1),
                width: 18.4,
                height: 2.3,
                fill: groupColor,
              })
            );
          }

          // Multi-army stack pill (`×N`) when > 1 army shares this province
          if (armies.length > 1) {
            g.appendChild(
              svgEl('rect', {
                x: (cx + 6.5).toFixed(1),
                y: (cy - 12.5).toFixed(1),
                width: 12.5,
                height: 8.2,
                fill: '#111111',
                stroke: '#FAFAF7',
                'stroke-width': 0.7,
              })
            );
            const stackTxt = svgEl('text', {
              x: (cx + 12.7).toFixed(1),
              y: (cy - 6.2).toFixed(1),
              'text-anchor': 'middle',
              fill: '#FAFAF7',
              'font-family': 'JetBrains Mono, ui-monospace, monospace',
              'font-size': 6.4,
              'font-weight': 800,
            });
            stackTxt.textContent = `×${armies.length}`;
            g.appendChild(stackTxt);
          } else if (alertState) {
            // Supply or upkeep deficit alert dot
            g.appendChild(
              svgEl('circle', {
                cx: (cx + 12.5).toFixed(1),
                cy: (cy - 7.5).toFixed(1),
                r: 3.2,
                fill: '#D92B2B',
                stroke: '#FAFAF7',
                'stroke-width': 0.9,
              })
            );
          }

          const num = svgEl('text', {
            x: (cx + 3.0).toFixed(1),
            y: (cy + 3.2).toFixed(1),
            'text-anchor': 'middle',
            fill: isSel ? '#FAFAF7' : '#111111',
            'font-family': 'JetBrains Mono, ui-monospace, monospace',
            'font-size': labelText.length > 2 ? 7.4 : 8.5,
            'font-weight': 800,
          });
          num.textContent = labelText;
          g.appendChild(num);

          g.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (this.dragMoved || Date.now() - this.lastDragEndTime < 160) return;
            if (factionId === state.playerFaction) {
              // Cycle through multiple armies in the same province if already selected
              const curIdx = armies.findIndex((a) => a.id === this.selectedArmyId);
              const nextArmy = armies[(curIdx + 1) % armies.length];
              this.callbacks.onSelectArmy(nextArmy.id);
              this.callbacks.onSelectProvince(provId);
            } else {
              if (this.selectedArmyId) {
                this.callbacks.onOrderArmyMove(this.selectedArmyId, provId);
              }
              this.callbacks.onSelectProvince(provId);
            }
          });

          armyFrag.appendChild(g);
        });
      }

      // 5b. Strategic Naval Fleet Anchor Badges (coastal ports & sea-lanes)
      if (state.fleets && state.fleets.length > 0) {
        const fleetsByProv = new Map<string, typeof state.fleets>();
        for (const fl of state.fleets) {
          if (fl.vessels <= 0) continue;
          const arr = fleetsByProv.get(fl.provinceId);
          if (arr) arr.push(fl);
          else fleetsByProv.set(fl.provinceId, [fl]);
        }
        for (const [provId, localFleets] of fleetsByProv) {
          const tpl = PROVINCE_BY_ID.get(provId);
          if (!tpl) continue;
          const primary = localFleets.find((f) => f.factionId === state.playerFaction) ?? localFleets[0];
          const totalShips = localFleets
            .filter((f) => f.factionId === primary.factionId)
            .reduce((s, f) => s + f.vessels, 0);
          const isPlayer = primary.factionId === state.playerFaction;
          const isBlockading = localFleets.some((f) => f.mission === 'blockade');
          const fx = tpl.x + 15;
          const fy = tpl.y - 12;

          const fg = svgEl('g', { style: 'cursor:pointer;' });
          fg.appendChild(
            svgEl('rect', {
              x: (fx - 11).toFixed(1),
              y: (fy - 6).toFixed(1),
              width: 22,
              height: 12,
              fill: isPlayer ? '#0F766E' : '#1E293B',
              stroke: isBlockading ? '#D92B2B' : '#FAFAF7',
              'stroke-width': isBlockading ? 1.5 : 0.9,
            })
          );
          const txt = svgEl('text', {
            x: fx.toFixed(1),
            y: (fy + 3).toFixed(1),
            'text-anchor': 'middle',
            fill: '#FAFAF7',
            'font-family': 'JetBrains Mono, ui-monospace, monospace',
            'font-size': 7.2,
            'font-weight': 800,
          });
          txt.textContent = `⚓${totalShips}`;
          fg.appendChild(txt);
          fg.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.callbacks.onSelectProvince(provId);
          });
          armyFrag.appendChild(fg);
        }
      }

      // 5c. Strategic Air Wing Roundel Badges + Selected 3-Hop Air Range Ring
      if (state.airWings && state.airWings.length > 0) {
        const selWing = selectedAirWingId
          ? state.airWings.find((w) => w.id === selectedAirWingId) ?? null
          : null;
        if (selWing) {
          const baseTpl = PROVINCE_BY_ID.get(selWing.baseProvinceId);
          if (baseTpl) {
            const reach = getProvincesWithinHops(selWing.baseProvinceId, selWing.rangeHops || 3);
            let maxDist = 48;
            for (const pid of reach) {
              const pTpl = PROVINCE_BY_ID.get(pid);
              if (!pTpl) continue;
              const d = Math.hypot(pTpl.x - baseTpl.x, pTpl.y - baseTpl.y);
              if (d < 420 && d > maxDist) maxDist = d;
            }
            marchFrag.appendChild(
              svgEl('circle', {
                cx: baseTpl.x.toFixed(1),
                cy: baseTpl.y.toFixed(1),
                r: Math.min(260, Math.max(46, maxDist + 14)).toFixed(1),
                fill: 'rgba(27, 59, 111, 0.08)',
                stroke: '#1B3B6F',
                'stroke-width': 1.8,
                'stroke-dasharray': '6 4',
                'pointer-events': 'none',
              })
            );
          }
        }

        const wingsByProv = new Map<string, typeof state.airWings>();
        for (const w of state.airWings) {
          if (w.strength <= 0) continue;
          const arr = wingsByProv.get(w.baseProvinceId);
          if (arr) arr.push(w);
          else wingsByProv.set(w.baseProvinceId, [w]);
        }
        for (const [provId, localWings] of wingsByProv) {
          const tpl = PROVINCE_BY_ID.get(provId);
          if (!tpl) continue;
          const primary = localWings.find((w) => w.factionId === state.playerFaction) ?? localWings[0];
          const totalSq = localWings
            .filter((w) => w.factionId === primary.factionId)
            .reduce((s, w) => s + w.fighters + w.bombers, 0);
          const isPlayer = primary.factionId === state.playerFaction;
          const isSel = localWings.some((w) => w.id === selectedAirWingId);
          const ax = tpl.x - 15;
          const ay = tpl.y - 12;

          const ag = svgEl('g', { style: 'cursor:pointer;' });
          ag.appendChild(
            svgEl('circle', {
              cx: ax.toFixed(1),
              cy: ay.toFixed(1),
              r: 7.2,
              fill: isSel ? '#D92B2B' : isPlayer ? '#1B3B6F' : '#475569',
              stroke: '#FAFAF7',
              'stroke-width': isSel ? 1.5 : 0.9,
            })
          );
          const txt = svgEl('text', {
            x: ax.toFixed(1),
            y: (ay + 2.6).toFixed(1),
            'text-anchor': 'middle',
            fill: '#FAFAF7',
            'font-family': 'JetBrains Mono, ui-monospace, monospace',
            'font-size': 6.8,
            'font-weight': 800,
          });
          txt.textContent = `✈${totalSq}`;
          ag.appendChild(txt);
          ag.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.callbacks.onSelectProvince(provId);
          });
          armyFrag.appendChild(ag);
        }
      }

      this.marchLayer.appendChild(marchFrag);
      this.armyLayer.appendChild(armyFrag);
    }
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.animRafId) cancelAnimationFrame(this.animRafId);
    if (this.dragRafId) cancelAnimationFrame(this.dragRafId);
    this.animRafId = 0;
    this.dragRafId = 0;
    this.cleanupListeners?.();
    this.resizeObserver?.disconnect();
    if (this.mountEl) this.mountEl.innerHTML = '';
    this.svg = null;
  }
}
