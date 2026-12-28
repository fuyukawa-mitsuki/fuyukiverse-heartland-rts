import fs from 'node:fs';
import path from 'node:path';
import { geoNaturalEarth1, geoContains, geoCentroid } from 'd3-geo';
import { feature } from 'topojson-client';

const ROOT = path.resolve(process.cwd());
const topoPath = path.join(ROOT, 'node_modules/world-atlas/countries-50m.json');
const topology = JSON.parse(fs.readFileSync(topoPath, 'utf8'));
const rawCollection = feature(topology, topology.objects.countries);

// Exclude Antarctica (010)
const countries = rawCollection.features.filter((f) => String(f.id) !== '010');
const collection = { type: 'FeatureCollection', features: countries };

const MAP_WIDTH = 3200;
const MAP_HEIGHT = 1640;
const projection = geoNaturalEarth1().fitExtent(
  [
    [40, 30],
    [MAP_WIDTH - 40, MAP_HEIGHT - 30],
  ],
  collection
);

// All 54 canonical De Jure Capitals from "FuyukiVerse A003 Season 6 | Entity Stats"
const CAPITALS = [
  { id: 'london', en: 'London', owner: 'GBR', lon: -0.12, lat: 51.51, vp: 22 },
  { id: 'petrograd', en: 'Petrograd', owner: 'RUS', lon: 30.33, lat: 59.93, vp: 24 },
  { id: 'paris', en: 'Paris', owner: 'FRA', lon: 2.35, lat: 48.86, vp: 20 },
  { id: 'berlin', en: 'Berlin', owner: 'DEU', lon: 13.4, lat: 52.52, vp: 22 },
  { id: 'washington', en: 'Washington D.C.', owner: 'USA', lon: -77.04, lat: 38.91, vp: 24 },
  { id: 'tokyo', en: 'Tokyo', owner: 'JPN', lon: 139.69, lat: 35.69, vp: 24 },
  { id: 'rome', en: 'Rome', owner: 'ITA', lon: 12.49, lat: 41.9, vp: 20 },
  { id: 'nanjing', en: 'Nanjing', owner: 'CHI', lon: 118.8, lat: 32.06, vp: 22 },
  { id: 'ottawa', en: 'Ottawa', owner: 'CAN', lon: -75.7, lat: 45.42, vp: 14 },
  { id: 'delhi', en: 'Delhi', owner: 'IND', lon: 77.21, lat: 28.61, vp: 16 },
  { id: 'canberra', en: 'Canberra', owner: 'AUS', lon: 149.13, lat: -35.28, vp: 14 },
  { id: 'warsaw', en: 'Warsaw', owner: 'POL', lon: 21.01, lat: 52.23, vp: 15 },
  { id: 'antwerp', en: 'Antwerp', owner: 'BNL', lon: 4.4, lat: 51.22, vp: 14 },
  { id: 'mexico_city', en: 'Mexico City', owner: 'MEX', lon: -99.13, lat: 19.43, vp: 14 },
  { id: 'brazilia', en: 'Brazilia', owner: 'BRZ', lon: -47.9, lat: -15.79, vp: 14 },
  { id: 'la_paz', en: 'La Paz', owner: 'BOL', lon: -68.15, lat: -16.5, vp: 12 },
  { id: 'cape_town', en: 'Cape Town', owner: 'ZAF', lon: 18.42, lat: -33.92, vp: 12 },
  { id: 'constantinople', en: 'Constantinople', owner: 'TUR', lon: 28.98, lat: 41.01, vp: 15 },
  { id: 'madrid', en: 'Madrid', owner: 'ESP', lon: -3.7, lat: 40.42, vp: 14 },
  { id: 'bangkok', en: 'Bangkok', owner: 'THA', lon: 100.5, lat: 13.75, vp: 14 },
  { id: 'tegucigalpa', en: 'Tegucigalpa', owner: 'UCA', lon: -87.21, lat: 14.07, vp: 10 },
  { id: 'santo_domingo', en: 'Santo Domingo', owner: 'CAR', lon: -69.9, lat: 18.48, vp: 10 },
  { id: 'oslo', en: 'Oslo', owner: 'NOR', lon: 10.75, lat: 59.91, vp: 12 },
  { id: 'stockholm', en: 'Stockholm', owner: 'SWE', lon: 18.06, lat: 59.33, vp: 12 },
  { id: 'bern', en: 'Bern', owner: 'CHE', lon: 7.45, lat: 46.95, vp: 12 },
  { id: 'budapest', en: 'Budapest', owner: 'HUN', lon: 19.04, lat: 47.5, vp: 12 },
  { id: 'sarajevo', en: 'Sarajevo', owner: 'BIH', lon: 18.41, lat: 43.86, vp: 9 },
  { id: 'belgrade', en: 'Belgrade', owner: 'SRB', lon: 20.46, lat: 44.79, vp: 10 },
  { id: 'athens', en: 'Athens', owner: 'GRC', lon: 23.73, lat: 37.98, vp: 11 },
  { id: 'sofia', en: 'Sofia', owner: 'BGR', lon: 23.32, lat: 42.7, vp: 10 },
  { id: 'bucharest', en: 'Bucharest', owner: 'ROU', lon: 26.1, lat: 44.43, vp: 11 },
  { id: 'helsinki', en: 'Helsinki', owner: 'FIN', lon: 24.94, lat: 60.17, vp: 11 },
  { id: 'lisbon', en: 'Lisbon', owner: 'PRT', lon: -9.14, lat: 38.72, vp: 11 },
  { id: 'ulaanbaatar', en: 'Ulaanbaatar', owner: 'MNG', lon: 106.92, lat: 47.92, vp: 11 },
  { id: 'yangon', en: 'Yangon', owner: 'MMR', lon: 96.15, lat: 16.84, vp: 10 },
  { id: 'hue', en: 'Hue', owner: 'INC', lon: 107.59, lat: 16.46, vp: 11 },
  { id: 'malacca', en: 'Malacca', owner: 'MYS', lon: 102.25, lat: 2.19, vp: 10 },
  { id: 'jerusalem', en: 'Jerusalem', owner: 'PAL', lon: 35.21, lat: 31.77, vp: 11 },
  { id: 'jeddah', en: 'Jeddah', owner: 'HEJ', lon: 39.19, lat: 21.49, vp: 11 },
  { id: 'baghdad', en: 'Baghdad', owner: 'IRQ', lon: 44.36, lat: 33.31, vp: 11 },
  { id: 'tehran', en: 'Tehran', owner: 'IRN', lon: 51.39, lat: 35.69, vp: 12 },
  { id: 'kabul', en: 'Kabul', owner: 'AFG', lon: 69.17, lat: 34.53, vp: 9 },
  { id: 'kathmandu', en: 'Kathmandu', owner: 'NPL', lon: 85.32, lat: 27.71, vp: 9 },
  { id: 'thimphu', en: 'Thimphu', owner: 'BTN', lon: 89.64, lat: 27.47, vp: 8 },
  { id: 'san_jose', en: 'San Jose', owner: 'CRI', lon: -84.09, lat: 9.93, vp: 8 },
  { id: 'panama_city', en: 'Panama City', owner: 'PAN', lon: -79.52, lat: 8.98, vp: 9 },
  { id: 'bogota', en: 'Bogota', owner: 'COL', lon: -74.07, lat: 4.71, vp: 10 },
  { id: 'caracas', en: 'Caracas', owner: 'VEN', lon: -66.9, lat: 10.48, vp: 10 },
  { id: 'quito', en: 'Quito', owner: 'ECU', lon: -78.47, lat: -0.18, vp: 8 },
  { id: 'santiago', en: 'Santiago', owner: 'CHL', lon: -70.66, lat: -33.45, vp: 11 },
  { id: 'buenos_aires', en: 'Buenos Aires', owner: 'ARG', lon: -58.38, lat: -34.6, vp: 12 },
  { id: 'montevideo', en: 'Montevideo', owner: 'URY', lon: -56.16, lat: -34.9, vp: 9 },
  { id: 'asuncion', en: 'Asuncion', owner: 'PRY', lon: -57.58, lat: -25.26, vp: 8 },
  { id: 'wellington', en: 'Wellington', owner: 'NZL', lon: 174.78, lat: -41.29, vp: 10 },
];

// Natural Earth ISO numeric -> canonical 54-nation 1935 owner (aligned with 1935 (2024).png)
const ISO_OWNER = {
  '826': 'GBR', '372': 'GBR', '250': 'FRA', '276': 'DEU', '040': 'DEU', '203': 'DEU',
  '756': 'CHE', '056': 'BNL', '528': 'BNL', '442': 'BNL',
  '724': 'ESP', '620': 'PRT', '380': 'ITA',
  '616': 'POL', '703': 'HUN', '348': 'HUN', '191': 'ITA', '705': 'ITA',
  '070': 'BIH', '688': 'SRB', '499': 'SRB', '807': 'SRB', '008': 'ITA',
  '300': 'GRC', '100': 'BGR', '642': 'ROU', '498': 'ROU',
  '578': 'NOR', '208': 'NOR', '352': 'NOR', '304': 'NOR', '752': 'SWE', '246': 'FIN',
  '643': 'RUS', '804': 'RUS', '112': 'POL', '233': 'RUS', '428': 'RUS', '440': 'POL',
  '398': 'RUS', '860': 'RUS', '795': 'RUS', '417': 'RUS', '762': 'RUS', '268': 'RUS', '051': 'RUS', '031': 'IRN',
  '792': 'TUR', '376': 'PAL', '275': 'PAL', '422': 'PAL', '400': 'IRQ', '760': 'IRQ',
  '368': 'IRQ', '364': 'IRN', '004': 'AFG',
  '682': 'HEJ', '887': 'GBR', '512': 'GBR', '784': 'GBR', '634': 'GBR', '414': 'GBR',
  '504': 'FRA', '012': 'FRA', '788': 'FRA', '434': 'ITA', '818': 'GBR', '729': 'GBR', '728': 'GBR',
  '231': 'ITA', '706': 'ITA', '232': 'ITA', '262': 'FRA',
  '710': 'ZAF', '516': 'ZAF', '072': 'ZAF', '716': 'GBR', '894': 'GBR', '404': 'GBR', '834': 'GBR', '800': 'GBR', '566': 'GBR', '288': 'GBR',
  '466': 'FRA', '562': 'FRA', '148': 'FRA', '686': 'FRA', '384': 'FRA', '120': 'DEU', '450': 'DEU', '178': 'DEU', '266': 'DEU', '140': 'DEU', '478': 'FRA', '854': 'FRA', '324': 'FRA',
  '180': 'DEU', '024': 'PRT', '508': 'PRT',
  '356': 'IND', '586': 'IND', '050': 'IND', '144': 'IND', '104': 'MMR', '524': 'NPL', '064': 'BTN',
  '764': 'THA', '458': 'MYS', '096': 'MYS', '702': 'MYS', '116': 'INC', '418': 'INC', '704': 'INC', '360': 'BNL', '608': 'USA', '598': 'GBR',
  '496': 'MNG', '156': 'CHI', '158': 'JPN', '408': 'JPN', '410': 'JPN', '392': 'JPN',
  '036': 'AUS', '554': 'NZL',
  '840': 'USA', '124': 'CAN',
  '484': 'MEX', '320': 'UCA', '340': 'UCA', '222': 'UCA', '558': 'UCA', '084': 'GBR',
  '188': 'CRI', '591': 'PAN', '192': 'CAR', '214': 'CAR', '332': 'CAR', '388': 'CAR', '630': 'CAR',
  '170': 'COL', '862': 'VEN', '218': 'ECU', '604': 'BOL', '068': 'BOL', '152': 'CHL',
  '032': 'ARG', '858': 'URY', '600': 'PRY', '076': 'BRZ', '328': 'GBR', '740': 'BNL',
};

const countryBoxes = countries.map((f) => ({
  feature: f,
  iso: String(f.id ?? ''),
  name: f.properties?.name || 'Sector',
  centroid: geoCentroid(f),
}));

function inferBiome(lon, lat) {
  const absLat = Math.abs(lat);
  if (lat > 57 || lat < -52) return 'snow';
  if (absLat < 16 && ((lon > -80 && lon < -45) || (lon > 8 && lon < 32) || (lon > 92 && lon < 155))) return 'jungle';
  if (lat > 14 && lat < 34 && lon > -15 && lon < 60) return 'desert';
  if (lat < -18 && lat > -32 && lon > 115 && lon < 142) return 'desert';
  if (lat > 38 && lat < 52 && lon > 52 && lon < 118) return 'steppe';
  if ((lon > 68 && lon < 102 && lat > 27 && lat < 40) || (lon > -78 && lon < -65 && lat < 10 && lat > -45)) return 'mountain';
  return 'plains';
}

function resolveOwner(iso, lon, lat) {
  // Manchuria under Empire of Japan (1920 Treaty of Takayama)
  if (iso === '156' && lon > 120.5 && lat > 40.5) return 'JPN';
  // East Prussia & Pomerania/Silesia under Germany (1935)
  if (iso === '616' && ((lon > 19.2 && lat > 53.3) || lon < 16.3)) return 'DEU';
  // Transylvania under Greater Hungary (1935)
  if (iso === '642' && lon < 25.0 && lat > 45.3) return 'HUN';
  // Eastern Libya (Cyrenaica/Kufra) under Britain (1935 reference map)
  if (iso === '434' && lon > 19.5 && lat < 29.8) return 'GBR';
  // Sumatra under Germany (1935 reference map)
  if (iso === '360' && lon < 106.0 && lat > -6.0) return 'DEU';
  // Sakhalin under Japan (1935)
  if (iso === '643' && lon > 141.0 && lon < 145.5 && lat > 45.5 && lat < 54.5) return 'JPN';
  return ISO_OWNER[iso] || 'GBR';
}

function hashNum(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

const provinces = [];
const capPositions = [];

// 1. Add all 54 canonical De Jure Capitals
for (const c of CAPITALS) {
  const pt = projection([c.lon, c.lat]);
  if (!pt) continue;
  provinces.push({
    id: c.id,
    n: c.en,
    th: c.en,
    o: c.owner,
    b: 'urban',
    x: Math.round(pt[0] * 10) / 10,
    y: Math.round(pt[1] * 10) / 10,
    lon: Math.round(c.lon * 100) / 100,
    lat: Math.round(c.lat * 100) / 100,
    vp: c.vp,
    ic: 14,
    mp: 12,
    oil: ['USA', 'RUS', 'IRN', 'HEJ', 'IRQ', 'VEN', 'MEX'].includes(c.owner) ? 14 : 6,
    fac: 3,
    frt: 2,
    air: 1,
    cap: 1,
    nb: [],
    sea: [],
  });
  capPositions.push({ x: pt[0], y: pt[1] });
}

// 2. Sample dense staggered hex-lattice over Natural Earth 50m landmasses (~1,200+ provinces)
const DX = 34;
const DY = 29;
const countryCounters = new Map();

for (let row = 0; row * DY + 40 < MAP_HEIGHT - 30; row++) {
  const py = 40 + row * DY;
  const xOffset = (row % 2) * (DX / 2);
  for (let px = 50 + xOffset; px < MAP_WIDTH - 40; px += DX) {
    let tooClose = false;
    for (let i = 0; i < capPositions.length; i++) {
      if (Math.hypot(capPositions[i].x - px, capPositions[i].y - py) < 20) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const lonLat = projection.invert([px, py]);
    if (!lonLat || Number.isNaN(lonLat[0]) || Number.isNaN(lonLat[1])) continue;
    const [lon, lat] = lonLat;
    if (lon < -180 || lon > 180 || lat < -58 || lat > 76) continue;

    let matched = null;
    for (const c of countryBoxes) {
      if (geoContains(c.feature, [lon, lat])) {
        matched = c;
        break;
      }
    }
    if (!matched) continue;

    const owner = resolveOwner(matched.iso, lon, lat);
    const count = (countryCounters.get(matched.name) || 0) + 1;
    countryCounters.set(matched.name, count);

    const pid = `p_${matched.iso}_${count}`;
    const r = hashNum(pid);
    const biome = inferBiome(lon, lat);

    provinces.push({
      id: pid,
      n: `${matched.name} ${count}`,
      th: `${matched.name} #${count}`,
      o: owner,
      b: biome,
      x: Math.round(px * 10) / 10,
      y: Math.round(py * 10) / 10,
      lon: Math.round(lon * 100) / 100,
      lat: Math.round(lat * 100) / 100,
      vp: r > 0.88 ? 4 : r > 0.6 ? 2 : 1,
      ic: Math.round(2 + r * 5),
      mp: Math.round(2 + ((r * 7) % 1) * 5),
      oil: biome === 'desert' || ['RUS', 'USA', 'IRN', 'HEJ', 'IRQ', 'VEN', 'MEX'].includes(owner)
        ? Math.round(3 + r * 7)
        : Math.round(1 + r * 3),
      fac: r > 0.85 ? 1 : 0,
      frt: 0,
      air: r > 0.94 ? 1 : 0,
      cap: 0,
      nb: [],
      sea: [],
    });
  }
}

// 3. Spatial neighbor graph (land adjacency within 48px)
const MAX_NEIGHBOR_DIST = 48;
for (let i = 0; i < provinces.length; i++) {
  const a = provinces[i];
  for (let j = i + 1; j < provinces.length; j++) {
    const b = provinces[j];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d <= MAX_NEIGHBOR_DIST) {
      a.nb.push(b.id);
      b.nb.push(a.id);
    }
  }
}

// 4. Key trans-oceanic sea lanes connecting major capitals/hubs
const SEA_PAIRS = [
  ['london', 'paris'], ['london', 'antwerp'], ['london', 'oslo'], ['london', 'ottawa'], ['london', 'washington'],
  ['lisbon', 'brazilia'], ['madrid', 'rome'], ['rome', 'athens'], ['rome', 'constantinople'],
  ['tokyo', 'nanjing'], ['tokyo', 'canberra'], ['tokyo', 'washington'], ['tokyo', 'malacca'],
  ['bangkok', 'malacca'], ['malacca', 'canberra'], ['canberra', 'wellington'],
  ['delhi', 'jeddah'], ['delhi', 'cape_town'], ['cape_town', 'buenos_aires'],
  ['washington', 'santo_domingo'], ['santo_domingo', 'caracas'], ['panama_city', 'san_jose'],
];
const byId = new Map(provinces.map((p) => [p.id, p]));
for (const [u, v] of SEA_PAIRS) {
  const a = byId.get(u);
  const b = byId.get(v);
  if (a && b) {
    if (!a.sea.includes(v)) a.sea.push(v);
    if (!b.sea.includes(u)) b.sea.push(u);
  }
}

// Connect any isolated island province to its nearest neighbor via sea lane
for (const p of provinces) {
  if (p.nb.length === 0 && p.sea.length === 0) {
    let best = null;
    let bestD = Infinity;
    for (const q of provinces) {
      if (q.id === p.id) continue;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
    if (best) {
      p.sea.push(best.id);
      if (!best.sea.includes(p.id)) best.sea.push(p.id);
    }
  }
}

const outPath = path.join(ROOT, 'src/data/generatedProvinces.json');
fs.writeFileSync(outPath, JSON.stringify(provinces));
console.log(`Generated ${provinces.length} real Natural Earth 50m land provinces across 54 nations -> ${outPath}`);
