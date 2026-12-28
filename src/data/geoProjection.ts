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
 * Precomputed crisp vector hex polygons for all 1,200+ provinces.
 */
const HEX_R = 20.6;
const COS6 = [0, 1, 2, 3, 4, 5].map((i) => Math.cos((Math.PI / 3) * i - Math.PI / 6) * HEX_R);
const SIN6 = [0, 1, 2, 3, 4, 5].map((i) => Math.sin((Math.PI / 3) * i - Math.PI / 6) * HEX_R);

export const PROVINCE_HEX_POINTS = new Map<string, string>();
for (const tpl of WORLD_PROVINCES) {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    pts.push(`${(tpl.x + COS6[i]).toFixed(1)},${(tpl.y + SIN6[i]).toFixed(1)}`);
  }
  PROVINCE_HEX_POINTS.set(tpl.id, pts.join(' '));
}

/**
 * Precomputed shared-edge border segments between adjacent provinces.
 * Used to draw dynamic 1935 national borders ONLY where two adjacent provinces
 * have different owners (zero modern borderlines).
 */
interface BorderEdge {
  aId: string;
  bId: string;
  segment: string;
}

const PRECOMPUTED_EDGES: BorderEdge[] = [];
const seenPairs = new Set<string>();
const provById = new Map(WORLD_PROVINCES.map((p) => [p.id, p]));

for (const a of WORLD_PROVINCES) {
  for (const bId of a.neighbors) {
    const key = a.id < bId ? `${a.id}|${bId}` : `${bId}|${a.id}`;
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);

    const b = provById.get(bId);
    if (!b) continue;

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1 || dist > 52) continue;

    // Midpoint and perpendicular bisector of length ~22px (hex edge length)
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    const halfLen = 11.4;
    const nx = (-dy / dist) * halfLen;
    const ny = (dx / dist) * halfLen;

    const x1 = (mx - nx).toFixed(1);
    const y1 = (my - ny).toFixed(1);
    const x2 = (mx + nx).toFixed(1);
    const y2 = (my + ny).toFixed(1);

    PRECOMPUTED_EDGES.push({
      aId: a.id,
      bId,
      segment: `M${x1} ${y1}L${x2} ${y2}`,
    });
  }
}

/**
 * Generates a single SVG path `d` string containing ONLY the active 1935 national borders
 * (shared edges between adjacent provinces owned by different nations).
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
