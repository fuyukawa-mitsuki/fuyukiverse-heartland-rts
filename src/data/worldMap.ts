import { BilingualText } from './i18n';
import { FactionId } from './factions';
import rawWorldData from './generatedProvinces.json';

export type BiomeType = 'plains' | 'urban' | 'desert' | 'steppe' | 'mountain' | 'jungle' | 'snow';

// Compact v3 payload tuple formats emitted by scripts/generateProvinces.mjs
type RawStateTuple = [
  string, // 0: id
  string, // 1: name
  number, // 2: ownerIdx
  number, // 3: x * 10
  number, // 4: y * 10
  number, // 5: vp
  number, // 6: startingCivFactories
  number, // 7: startingMilFactories
  number, // 8: startingInfrastructure
  number, // 9: startingAirbaseLevel
  number, // 10: startingAntiAir
  number, // 11: startingFuelRefinery
  number, // 12: flags (1=hasCapital, 2=isCoastal)
  string | null, // 13: capitalProvinceId
  number[], // 14: provinceIndices
];

type RawProvinceTuple = [
  string, // 0: id
  string, // 1: name
  number, // 2: ownerIdx
  number, // 3: stateIdx
  number, // 4: biomeIdx
  number, // 5: x * 10
  number, // 6: y * 10
  number, // 7: lon * 100
  number, // 8: lat * 100
  number, // 9: vp
  number, // 10: baseIndustry
  number, // 11: baseManpower
  number, // 12: baseOil
  number, // 13: startingFactories (legacy mirror)
  number, // 14: startingForts
  number, // 15: flags (1=isCapital, 2=startingAirbase, 4=isTreatyPort)
  number, // 16: startingNavalPort
  number[], // 17: neighborIndices
  number[], // 18: seaLinkIndices
  string, // 19: quantized 0.5px polygon points ("2x,2y ...")
];

interface RawWorldPayloadV3 {
  v: 3;
  owners: string[];
  biomes: BiomeType[];
  states: RawStateTuple[];
  provinces: RawProvinceTuple[];
}

export interface StateTemplate {
  id: string;
  index: number;
  name: BilingualText;
  owner: FactionId;
  x: number;
  y: number;
  vp: number;
  startingCivFactories: number;
  startingMilFactories: number;
  startingInfrastructure: number;
  startingAirbaseLevel: number;
  startingAntiAir: number;
  startingFuelRefinery: number;
  hasCapital: boolean;
  isCoastal: boolean;
  capitalProvinceId: string | null;
  provinceIds: string[];
  provinceIndices: number[];
}

export interface ProvinceTemplate {
  id: string;
  index: number;
  stateId: string;
  stateIndex: number;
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
  startingNavalPort: number;
  isTreatyPort: boolean;
  neighbors: string[];
  seaLinks: string[];
  neighborIndices: number[];
  seaLinkIndices: number[];
  isCapital: boolean;
  /** Exact SVG Voronoi polygon points ("x0,y0 x1,y1 ...") */
  polygonPoints: string;
  /** Flat Float32Array [x0,y0,x1,y1,...] for blazing-fast 60 FPS Hybrid Canvas fills */
  polygonCoords: Float32Array;
}

const payload = rawWorldData as unknown as RawWorldPayloadV3;
const ownersPalette = payload.owners;
const biomesPalette = payload.biomes;
const rawStates = payload.states;
const rawProvs = payload.provinces;

// Pre-extract province IDs so index -> id resolution is O(1)
const provIdByIndex: string[] = rawProvs.map((p) => p[0]);

export const WORLD_STATES: StateTemplate[] = rawStates.map((s, idx) => {
  const pIndices = s[14];
  const pIds = new Array<string>(pIndices.length);
  for (let i = 0; i < pIndices.length; i++) {
    pIds[i] = provIdByIndex[pIndices[i]];
  }
  return {
    id: s[0],
    index: idx,
    name: { en: s[1], th: s[1] },
    owner: ownersPalette[s[2]] as FactionId,
    x: s[3] / 10,
    y: s[4] / 10,
    vp: s[5],
    startingCivFactories: s[6],
    startingMilFactories: s[7],
    startingInfrastructure: s[8],
    startingAirbaseLevel: s[9],
    startingAntiAir: s[10],
    startingFuelRefinery: s[11],
    hasCapital: (s[12] & 1) !== 0,
    isCoastal: (s[12] & 2) !== 0,
    capitalProvinceId: s[13],
    provinceIds: pIds,
    provinceIndices: pIndices,
  };
});

export const STATE_BY_ID: Map<string, StateTemplate> = new Map(
  WORLD_STATES.map((s) => [s.id, s])
);

function decodeQuantizedPolygon(raw: string): { points: string; coords: Float32Array } {
  if (!raw) return { points: '', coords: new Float32Array(0) };
  const tokens = raw.split(' ');
  const n = tokens.length;
  const coords = new Float32Array(n * 2);
  const pts = new Array<string>(n);
  for (let i = 0; i < n; i++) {
    const comma = tokens[i].indexOf(',');
    const x = parseInt(tokens[i].slice(0, comma), 10) * 0.5;
    const y = parseInt(tokens[i].slice(comma + 1), 10) * 0.5;
    coords[i * 2] = x;
    coords[i * 2 + 1] = y;
    pts[i] = `${x},${y}`;
  }
  return { points: pts.join(' '), coords };
}

export const WORLD_PROVINCES: ProvinceTemplate[] = rawProvs.map((p, idx) => {
  const stIdx = p[3];
  const stId = WORLD_STATES[stIdx]?.id ?? `st_unknown_${stIdx}`;
  const flags = p[15];
  const nbIdx = p[17];
  const seaIdx = p[18];
  const nbIds = new Array<string>(nbIdx.length);
  for (let i = 0; i < nbIdx.length; i++) nbIds[i] = provIdByIndex[nbIdx[i]];
  const seaIds = new Array<string>(seaIdx.length);
  for (let i = 0; i < seaIdx.length; i++) seaIds[i] = provIdByIndex[seaIdx[i]];
  const decoded = decodeQuantizedPolygon(p[19]);

  return {
    id: p[0],
    index: idx,
    stateId: stId,
    stateIndex: stIdx,
    name: { en: p[1], th: p[1] },
    owner: ownersPalette[p[2]] as FactionId,
    biome: biomesPalette[p[4]] ?? 'plains',
    x: p[5] / 10,
    y: p[6] / 10,
    lon: p[7] / 100,
    lat: p[8] / 100,
    vp: p[9],
    baseIndustry: p[10],
    baseManpower: p[11],
    baseOil: p[12],
    startingFactories: p[13],
    startingForts: p[14],
    isCapital: (flags & 1) !== 0,
    startingAirbase: (flags & 2) !== 0,
    isTreatyPort: (flags & 4) !== 0,
    startingNavalPort: p[16],
    neighbors: nbIds,
    seaLinks: seaIds,
    neighborIndices: nbIdx,
    seaLinkIndices: seaIdx,
    polygonPoints: decoded.points,
    polygonCoords: decoded.coords,
  };
});

export const PROVINCE_BY_ID: Map<string, ProvinceTemplate> = new Map(
  WORLD_PROVINCES.map((p) => [p.id, p])
);

export const PROVINCE_INDEX_BY_ID: Map<string, number> = new Map(
  WORLD_PROVINCES.map((p, idx) => [p.id, idx])
);

// Fast spatial grid index for O(1) Voronoi nearest-seed picking across 10,000+ variable-density provinces
const CELL_SIZE = 28;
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

export function findNearestProvinceAtWorld(wx: number, wy: number, maxDist = 85): ProvinceTemplate | null {
  const cx = Math.floor(wx / CELL_SIZE);
  const cy = Math.floor(wy / CELL_SIZE);
  let best: ProvinceTemplate | null = null;
  let bestDSq = maxDist * maxDist;
  const ring = Math.min(4, Math.ceil(maxDist / CELL_SIZE));

  for (let dy = -ring; dy <= ring; dy++) {
    for (let dx = -ring; dx <= ring; dx++) {
      const bucket = SPATIAL_GRID.get(`${cx + dx},${cy + dy}`);
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const p = bucket[i];
        const ddx = p.x - wx;
        const ddy = p.y - wy;
        const dSq = ddx * ddx + ddy * ddy;
        if (dSq < bestDSq) {
          bestDSq = dSq;
          best = p;
        }
      }
    }
  }
  return best;
}

/**
 * Finds the nearest 10,000+ map province to a geographic (lon, lat) coordinate.
 * Used by automatic v2 (1,787-province) -> v3 (10,000+-province) save migration.
 */
export function findNearestProvinceByLonLat(lon: number, lat: number): ProvinceTemplate | null {
  let best: ProvinceTemplate | null = null;
  let bestDSq = Infinity;
  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const p = WORLD_PROVINCES[i];
    const dl = p.lon - lon;
    const da = p.lat - lat;
    const dSq = dl * dl + da * da;
    if (dSq < bestDSq) {
      bestDSq = dSq;
      best = p;
    }
  }
  return best;
}
