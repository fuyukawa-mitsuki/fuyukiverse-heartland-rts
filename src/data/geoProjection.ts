import { geoGraticule10, geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature, merge } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countries50m from 'world-atlas/countries-50m.json';
import { WORLD_PROVINCES } from './worldMap';
import { StrategicState } from '../engine/strategic/types';

export const MAP_WIDTH = 3200;
export const MAP_HEIGHT = 1640;

const topology = countries50m as unknown as Topology<{ countries: GeometryCollection }>;
const playableGeometries = topology.objects.countries.geometries.filter(
  (g) => String(g.id) !== '010'
);

const rawCollection = feature(topology, topology.objects.countries);
const PLAYABLE_FEATURES = rawCollection.features.filter((f) => String(f.id) !== '010');

const playableCollection = {
  type: 'FeatureCollection' as const,
  features: PLAYABLE_FEATURES,
};

export const WORLD_PROJECTION = geoNaturalEarth1().fitExtent(
  [
    [40, 30],
    [MAP_WIDTH - 40, MAP_HEIGHT - 30],
  ],
  playableCollection
);

const svgPathGenerator = geoPath(WORLD_PROJECTION);

/**
 * Pure merged Natural Earth 50m landmasses (exterior coastlines + islands ONLY).
 * Merging all modern country geometries eliminates 100% of modern internal borderlines.
 */
const mergedLandmass = merge(topology, playableGeometries as never);

export const LANDMASS_SVG_PATH: string = svgPathGenerator(mergedLandmass) ?? '';
export const GRATICULE_SVG_PATH: string = svgPathGenerator(geoGraticule10()) ?? '';

/**
 * Exact organic Voronoi polygons for all 2,000+ variable-density provinces.
 * Partitioning 100% of the map plane guarantees ZERO uncolored coastal gaps anywhere.
 */
export const PROVINCE_POLYGON_POINTS = new Map<string, string>();
for (const tpl of WORLD_PROVINCES) {
  PROVINCE_POLYGON_POINTS.set(tpl.id, tpl.polygonPoints);
}

/**
 * Exact shared Voronoi polygon edges extracted directly from polygon vertex pairs.
 * Guarantees pixel-perfect 1935 national border polylines with ZERO gaps and ZERO modern borders.
 */
interface BorderEdge {
  aId: string;
  bId: string;
  segment: string;
}

const PRECOMPUTED_EDGES: BorderEdge[] = [];
const edgeOwners = new Map<string, { id: string; v1: string; v2: string }>();

for (const tpl of WORLD_PROVINCES) {
  if (!tpl.polygonPoints) continue;
  const verts = tpl.polygonPoints.split(' ');
  const n = verts.length;
  if (n < 3) continue;

  for (let i = 0; i < n; i++) {
    const v1 = verts[i];
    const v2 = verts[(i + 1) % n];
    const key = v1 < v2 ? `${v1}|${v2}` : `${v2}|${v1}`;
    const existing = edgeOwners.get(key);
    if (existing) {
      const [x1, y1] = v1.split(',');
      const [x2, y2] = v2.split(',');
      PRECOMPUTED_EDGES.push({
        aId: existing.id,
        bId: tpl.id,
        segment: `M${x1} ${y1}L${x2} ${y2}`,
      });
    } else {
      edgeOwners.set(key, { id: tpl.id, v1, v2 });
    }
  }
}

/**
 * Generates a single SVG path `d` string containing ONLY active 1935 national borders
 * (exact shared Voronoi edges between adjacent provinces owned by different nations).
 */
export function buildDynamic1935BordersPath(state: StrategicState): string {
  const parts: string[] = [];
  for (let i = 0; i < PRECOMPUTED_EDGES.length; i++) {
    const edge = PRECOMPUTED_EDGES[i];
    const ownerA = state.provinces[edge.aId]?.owner;
    const ownerB = state.provinces[edge.bId]?.owner;
    if (ownerA && ownerB && ownerA !== ownerB) {
      parts.push(edge.segment);
    }
  }
  return parts.join('');
}

/**
 * Computes centroid + visual bounding span for large territories so we can render
 * crisp Swiss cartographic uppercase nation labels on the SVG map.
 */
export interface TerritoryLabelAnchor {
  factionId: string;
  x: number;
  y: number;
  fontSize: number;
}

export function computeTerritoryLabelAnchors(state: StrategicState): TerritoryLabelAnchor[] {
  // Group provinces by owner and find each nation's largest connected/dense cluster near its capital
  const byOwner = new Map<string, { xs: number[]; ys: number[]; capX?: number; capY?: number }>();
  for (const tpl of WORLD_PROVINCES) {
    const owner = state.provinces[tpl.id]?.owner;
    if (!owner) continue;
    let rec = byOwner.get(owner);
    if (!rec) {
      rec = { xs: [], ys: [] };
      byOwner.set(owner, rec);
    }
    rec.xs.push(tpl.x);
    rec.ys.push(tpl.y);
    if (tpl.isCapital && tpl.owner === owner) {
      rec.capX = tpl.x;
      rec.capY = tpl.y;
    }
  }

  const anchors: TerritoryLabelAnchor[] = [];
  for (const [factionId, rec] of byOwner.entries()) {
    if (rec.xs.length < 7) continue;

    // Filter to home cluster (within 520px of capital if capital exists, so colonial empires don't average into the Atlantic Ocean!)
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
      if (fx.length >= 4) {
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
