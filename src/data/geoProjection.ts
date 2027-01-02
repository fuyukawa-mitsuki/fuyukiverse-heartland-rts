import bakedGeoPaths from './bakedGeoPaths.json';
import { STATE_BY_ID, WORLD_PROVINCES, WORLD_STATES } from './worldMap';
import type { StrategicState } from '../engine/strategic/types';

export const MAP_WIDTH = 3200;
export const MAP_HEIGHT = 1640;

const rawBaked = bakedGeoPaths as {
  landmassSvgPath: string;
  graticuleSvgPath: string;
  stateBordersSvgPath?: string;
};

/**
 * Build-time pre-baked Natural Earth 50m exterior coastlines + islands + bold State borders
 * (zero runtime world-atlas/d3-geo/topojson).
 */
export const LANDMASS_SVG_PATH: string = rawBaked.landmassSvgPath;
export const GRATICULE_SVG_PATH: string = rawBaked.graticuleSvgPath;
export const STATE_BORDERS_SVG_PATH: string = rawBaked.stateBordersSvgPath ?? '';

/**
 * Exact organic Voronoi polygons for all 10,000+ variable-density provinces.
 */
export const PROVINCE_POLYGON_POINTS = new Map<string, string>();
for (let i = 0; i < WORLD_PROVINCES.length; i++) {
  const tpl = WORLD_PROVINCES[i];
  PROVINCE_POLYGON_POINTS.set(tpl.id, tpl.polygonPoints);
}

/**
 * Exact shared Voronoi polygon edges extracted directly from polygon vertex pairs.
 * Stores bounding coordinates for fast viewport-culled zoom-LOD hairline rendering.
 */
export interface BorderEdge {
  aId: string;
  bId: string;
  aStateId: string;
  bStateId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  segment: string;
}

let cachedPrecomputedEdges: BorderEdge[] | null = null;
let cachedStateBoundaryEdges: BorderEdge[] | null = null;
let cachedStateOutlineMap: Map<string, string> | null = null;

/**
 * Lazily computes and caches shared Voronoi province border edges on first invocation.
 */
export function getPrecomputedEdges(): BorderEdge[] {
  if (cachedPrecomputedEdges !== null) return cachedPrecomputedEdges;

  const edges: BorderEdge[] = [];
  const stateEdges: BorderEdge[] = [];
  const edgeOwners = new Map<string, { id: string; stateId: string; x1: number; y1: number; x2: number; y2: number }>();

  for (let idx = 0; idx < WORLD_PROVINCES.length; idx++) {
    const tpl = WORLD_PROVINCES[idx];
    const coords = tpl.polygonCoords;
    const n = coords.length >> 1;
    if (n < 3) continue;

    for (let i = 0; i < n; i++) {
      const ni = (i + 1) % n;
      const x1 = coords[i * 2];
      const y1 = coords[i * 2 + 1];
      const x2 = coords[ni * 2];
      const y2 = coords[ni * 2 + 1];
      const k1 = `${x1},${y1}`;
      const k2 = `${x2},${y2}`;
      const key = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      const existing = edgeOwners.get(key);
      if (existing) {
        const edge: BorderEdge = {
          aId: existing.id,
          bId: tpl.id,
          aStateId: existing.stateId,
          bStateId: tpl.stateId,
          x1,
          y1,
          x2,
          y2,
          segment: `M${x1} ${y1}L${x2} ${y2}`,
        };
        edges.push(edge);
        if (existing.stateId !== tpl.stateId) {
          stateEdges.push(edge);
        }
      } else {
        edgeOwners.set(key, { id: tpl.id, stateId: tpl.stateId, x1, y1, x2, y2 });
      }
    }
  }

  cachedPrecomputedEdges = edges;
  cachedStateBoundaryEdges = stateEdges;
  return edges;
}

export function getStateBoundaryEdges(): BorderEdge[] {
  if (cachedStateBoundaryEdges === null) getPrecomputedEdges();
  return cachedStateBoundaryEdges!;
}

/**
 * Returns the exact crisp exterior SVG border polyline of any single State
 * (for highlighting the selected State in Blueprint Blue on the Hybrid SVG overlay).
 */
export function getStateOutlinePath(stateId: string): string {
  if (cachedStateOutlineMap === null) {
    cachedStateOutlineMap = new Map();
  }
  const hit = cachedStateOutlineMap.get(stateId);
  if (hit !== undefined) return hit;

  const st = STATE_BY_ID.get(stateId);
  if (!st) return '';
  const edgeCount = new Map<string, { seg: string; count: number }>();
  for (let i = 0; i < st.provinceIndices.length; i++) {
    const tpl = WORLD_PROVINCES[st.provinceIndices[i]];
    const coords = tpl.polygonCoords;
    const n = coords.length >> 1;
    for (let k = 0; k < n; k++) {
      const nk = (k + 1) % n;
      const x1 = coords[k * 2];
      const y1 = coords[k * 2 + 1];
      const x2 = coords[nk * 2];
      const y2 = coords[nk * 2 + 1];
      const a = `${x1},${y1}`;
      const b = `${x2},${y2}`;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      const rec = edgeCount.get(key);
      if (rec) {
        rec.count++;
      } else {
        edgeCount.set(key, { seg: `M${x1} ${y1}L${x2} ${y2}`, count: 1 });
      }
    }
  }

  const parts: string[] = [];
  for (const rec of edgeCount.values()) {
    if (rec.count === 1) parts.push(rec.seg);
  }
  const d = parts.join('');
  cachedStateOutlineMap.set(stateId, d);
  return d;
}

/**
 * Backwards-compatible lazy Proxy over getPrecomputedEdges().
 */
export const PRECOMPUTED_EDGES: readonly BorderEdge[] = new Proxy([] as BorderEdge[], {
  get(_target, prop) {
    const edges = getPrecomputedEdges();
    const value = Reflect.get(edges, prop, edges);
    return typeof value === 'function' ? value.bind(edges) : value;
  },
  has(_target, prop) {
    return Reflect.has(getPrecomputedEdges(), prop);
  },
  ownKeys() {
    return Reflect.ownKeys(getPrecomputedEdges());
  },
  getOwnPropertyDescriptor(_target, prop) {
    return Reflect.getOwnPropertyDescriptor(getPrecomputedEdges(), prop);
  },
});

export function polygonPointsToPathD(points: string): string {
  const firstSpace = points.indexOf(' ');
  if (firstSpace === -1) return '';
  return `M${points.slice(0, firstSpace)}L${points.slice(firstSpace + 1).replace(/ /g, 'L')}Z`;
}

let cachedProvincePathD: Map<string, string> | null = null;

export function getProvincePathDMap(): Map<string, string> {
  if (cachedProvincePathD !== null) return cachedProvincePathD;
  const m = new Map<string, string>();
  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const tpl = WORLD_PROVINCES[i];
    if (!tpl.polygonPoints) continue;
    const d = polygonPointsToPathD(tpl.polygonPoints);
    if (d) m.set(tpl.id, d);
  }
  cachedProvincePathD = m;
  return m;
}

let cachedAllProvinceHairlinesPath: string | null = null;

/**
 * Single merged SVG path for all internal shared Voronoi province hairlines.
 */
export function getAllProvinceHairlinesPath(): string {
  if (cachedAllProvinceHairlinesPath !== null) return cachedAllProvinceHairlinesPath;
  const edges = getPrecomputedEdges();
  const parts = new Array<string>(edges.length);
  for (let i = 0; i < edges.length; i++) {
    parts[i] = edges[i].segment;
  }
  cachedAllProvinceHairlinesPath = parts.join('');
  return cachedAllProvinceHairlinesPath;
}

/**
 * Viewport-culled internal intra-State province hairlines for crisp zoomed-in vector rendering
 * (keeps SVG vertex count minimal at >= 2.2x zoom even with 10,000+ provinces!).
 */
export function getViewportProvinceHairlinesPath(
  vx: number,
  vy: number,
  vw: number,
  vh: number
): string {
  const edges = getPrecomputedEdges();
  const pad = 24;
  const minX = vx - pad;
  const maxX = vx + vw + pad;
  const minY = vy - pad;
  const maxY = vy + vh + pad;
  const parts: string[] = [];
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (e.aStateId !== e.bStateId) continue; // State borders drawn on dedicated bolder path!
    if (
      (e.x1 < minX && e.x2 < minX) ||
      (e.x1 > maxX && e.x2 > maxX) ||
      (e.y1 < minY && e.y2 < minY) ||
      (e.y1 > maxY && e.y2 > maxY)
    ) {
      continue;
    }
    parts.push(e.segment);
  }
  return parts.join('');
}

/**
 * Generates a single SVG path `d` string containing ONLY active 1935/live national borders
 * (exact shared Voronoi edges between adjacent provinces owned by different nations).
 */
export function buildDynamic1935BordersPath(state: StrategicState): string {
  const edges = getPrecomputedEdges();
  const parts: string[] = [];
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    const ownerA = state.provinces[edge.aId]?.owner;
    const ownerB = state.provinces[edge.bId]?.owner;
    if (ownerA && ownerB && ownerA !== ownerB) {
      parts.push(edge.segment);
    }
  }
  return parts.join('');
}

export interface TerritoryLabelAnchor {
  factionId: string;
  x: number;
  y: number;
  fontSize: number;
}

export function computeTerritoryLabelAnchors(state: StrategicState): TerritoryLabelAnchor[] {
  // Fast state-level aggregation (O(States) instead of O(10,000 Provinces)!)
  const byOwner = new Map<string, { xs: number[]; ys: number[]; provCount: number; capX?: number; capY?: number }>();
  for (let i = 0; i < WORLD_STATES.length; i++) {
    const st = WORLD_STATES[i];
    const sampleProvId = st.capitalProvinceId ?? st.provinceIds[0];
    const owner = state.provinces[sampleProvId]?.owner;
    if (!owner) continue;
    let rec = byOwner.get(owner);
    if (!rec) {
      rec = { xs: [], ys: [], provCount: 0 };
      byOwner.set(owner, rec);
    }
    rec.xs.push(st.x);
    rec.ys.push(st.y);
    rec.provCount += st.provinceIds.length;
    if (st.hasCapital && st.owner === owner) {
      rec.capX = st.x;
      rec.capY = st.y;
    }
  }

  const anchors: TerritoryLabelAnchor[] = [];
  for (const [factionId, rec] of byOwner.entries()) {
    if (rec.provCount < 25) continue;

    let ptsX = rec.xs;
    let ptsY = rec.ys;
    if (rec.capX !== undefined && rec.capY !== undefined) {
      const fx: number[] = [];
      const fy: number[] = [];
      for (let i = 0; i < rec.xs.length; i++) {
        if (Math.hypot(rec.xs[i] - rec.capX, rec.ys[i] - rec.capY) <= 560) {
          fx.push(rec.xs[i]);
          fy.push(rec.ys[i]);
        }
      }
      if (fx.length >= 2) {
        ptsX = fx;
        ptsY = fy;
      }
    }

    let sx = 0;
    let sy = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < ptsX.length; i++) {
      sx += ptsX[i];
      sy += ptsY[i];
      if (ptsX[i] < minX) minX = ptsX[i];
      if (ptsX[i] > maxX) maxX = ptsX[i];
    }
    const span = Math.max(40, maxX - minX);
    const fontSize = Math.max(12, Math.min(34, span * 0.085));
    anchors.push({
      factionId,
      x: sx / ptsX.length,
      y: sy / ptsY.length,
      fontSize,
    });
  }
  return anchors;
}
