import { BilingualText } from './i18n';
import { FactionId } from './factions';
import rawProvinces from './generatedProvinces.json';

export type BiomeType = 'plains' | 'urban' | 'desert' | 'steppe' | 'mountain' | 'jungle' | 'snow';

interface RawGeneratedProvince {
  id: string;
  n: string;
  th: string;
  o: string;
  b: BiomeType;
  x: number;
  y: number;
  lon: number;
  lat: number;
  vp: number;
  ic: number;
  mp: number;
  oil: number;
  fac: number;
  frt: number;
  air: number;
  cap: number;
  nb: string[];
  sea: string[];
  pg: string;
}

export interface ProvinceTemplate {
  id: string;
  name: BilingualText;
  owner: FactionId;
  biome: BiomeType;
  x: number;
  y: number;
  lon: number;
  lat: number;
  vp: number;
  baseIndustry: number;
  baseManpower: number;
  baseOil: number;
  startingFactories: number;
  startingForts: number;
  startingAirbase: boolean;
  neighbors: string[];
  seaLinks: string[];
  isCapital: boolean;
  /** Exact SVG Voronoi polygon points ("x0,y0 x1,y1 ...") */
  polygonPoints: string;
}

export const WORLD_PROVINCES: ProvinceTemplate[] = (rawProvinces as RawGeneratedProvince[]).map((p) => ({
  id: p.id,
  name: { en: p.n, th: p.th },
  owner: p.o as FactionId,
  biome: p.b,
  x: p.x,
  y: p.y,
  lon: p.lon,
  lat: p.lat,
  vp: p.vp,
  baseIndustry: p.ic,
  baseManpower: p.mp,
  baseOil: p.oil,
  startingFactories: p.fac,
  startingForts: p.frt,
  startingAirbase: p.air === 1,
  neighbors: p.nb,
  seaLinks: p.sea,
  isCapital: p.cap === 1,
  polygonPoints: p.pg,
}));

export const PROVINCE_BY_ID: Map<string, ProvinceTemplate> = new Map(
  WORLD_PROVINCES.map((p) => [p.id, p])
);

// Fast spatial grid index for O(1) Voronoi nearest-seed picking across 2,000+ variable-density provinces
const CELL_SIZE = 75;
const SPATIAL_GRID = new Map<string, ProvinceTemplate[]>();
for (const p of WORLD_PROVINCES) {
  const cx = Math.floor(p.x / CELL_SIZE);
  const cy = Math.floor(p.y / CELL_SIZE);
  const key = `${cx},${cy}`;
  let bucket = SPATIAL_GRID.get(key);
  if (!bucket) {
    bucket = [];
    SPATIAL_GRID.set(key, bucket);
  }
  bucket.push(p);
}

export function findNearestProvinceAtWorld(wx: number, wy: number, maxDist = 110): ProvinceTemplate | null {
  const cx = Math.floor(wx / CELL_SIZE);
  const cy = Math.floor(wy / CELL_SIZE);
  let best: ProvinceTemplate | null = null;
  let bestD = maxDist;
  const ring = Math.ceil(maxDist / CELL_SIZE);

  for (let dy = -ring; dy <= ring; dy++) {
    for (let dx = -ring; dx <= ring; dx++) {
      const bucket = SPATIAL_GRID.get(`${cx + dx},${cy + dy}`);
      if (!bucket) continue;
      for (const p of bucket) {
        const d = Math.hypot(p.x - wx, p.y - wy);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
    }
  }
  return best;
}
