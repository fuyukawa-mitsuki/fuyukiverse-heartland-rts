import fs from 'node:fs';
import path from 'node:path';
import { geoNaturalEarth1, geoContains, geoCentroid, geoGraticule10, geoPath } from 'd3-geo';
import { feature, merge } from 'topojson-client';
import { Delaunay } from 'd3-delaunay';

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

// Strategic island & peninsula anchor seeds to guarantee clean 1935 sovereignty on coastlines/islands
const GEO_ANCHORS = [
  { id: 'anc_scotland', en: 'Edinburgh', owner: 'GBR', lon: -3.2, lat: 56.2 },
  { id: 'anc_ireland', en: 'Dublin', owner: 'GBR', lon: -7.5, lat: 53.3 },
  { id: 'anc_brittany', en: 'Brest', owner: 'FRA', lon: -3.4, lat: 48.2 },
  { id: 'anc_corsica', en: 'Ajaccio', owner: 'FRA', lon: 9.0, lat: 42.1 },
  { id: 'anc_sardinia', en: 'Cagliari', owner: 'ITA', lon: 9.0, lat: 40.0 },
  { id: 'anc_sicily', en: 'Palermo', owner: 'ITA', lon: 14.1, lat: 37.6 },
  { id: 'anc_jutland', en: 'Copenhagen', owner: 'NOR', lon: 9.5, lat: 56.0 },
  { id: 'anc_iceland', en: 'Reykjavik', owner: 'NOR', lon: -19.0, lat: 64.9 },
  { id: 'anc_greenland', en: 'Nuuk', owner: 'NOR', lon: -44.0, lat: 67.5 },
  { id: 'anc_crete', en: 'Heraklion', owner: 'GRC', lon: 24.9, lat: 35.2 },
  { id: 'anc_cyprus', en: 'Nicosia', owner: 'GBR', lon: 33.3, lat: 35.1 },
  { id: 'anc_gibraltar', en: 'Tangier', owner: 'FRA', lon: -5.8, lat: 35.2 },
  { id: 'anc_sri_lanka', en: 'Colombo', owner: 'IND', lon: 80.7, lat: 7.8 },
  { id: 'anc_taiwan', en: 'Taipei', owner: 'JPN', lon: 121.0, lat: 23.7 },
  { id: 'anc_hokkaido', en: 'Sapporo', owner: 'JPN', lon: 142.5, lat: 43.3 },
  { id: 'anc_kyushu', en: 'Nagasaki', owner: 'JPN', lon: 130.8, lat: 32.8 },
  { id: 'anc_sakhalin', en: 'Toyohara', owner: 'JPN', lon: 142.8, lat: 48.5 },
  { id: 'anc_luzon', en: 'Manila', owner: 'USA', lon: 121.0, lat: 15.5 },
  { id: 'anc_mindanao', en: 'Davao', owner: 'USA', lon: 125.0, lat: 7.8 },
  { id: 'anc_sumatra_n', en: 'Medan', owner: 'DEU', lon: 99.0, lat: 2.5 },
  { id: 'anc_sumatra_s', en: 'Palembang', owner: 'DEU', lon: 103.5, lat: -2.8 },
  { id: 'anc_java', en: 'Batavia', owner: 'BNL', lon: 110.0, lat: -7.3 },
  { id: 'anc_borneo_n', en: 'Kuching', owner: 'GBR', lon: 115.5, lat: 4.5 },
  { id: 'anc_borneo_s', en: 'Balikpapan', owner: 'BNL', lon: 114.5, lat: -1.5 },
  { id: 'anc_sulawesi', en: 'Makassar', owner: 'BNL', lon: 120.2, lat: -2.0 },
  { id: 'anc_png', en: 'Port Moresby', owner: 'GBR', lon: 145.5, lat: -6.5 },
  { id: 'anc_madagascar', en: 'Antananarivo', owner: 'DEU', lon: 46.8, lat: -19.0 },
  { id: 'anc_cuba', en: 'Havana', owner: 'CAR', lon: -79.5, lat: 22.0 },
  { id: 'anc_tasmania', en: 'Hobart', owner: 'AUS', lon: 146.6, lat: -42.0 },
  { id: 'anc_nz_south', en: 'Christchurch', owner: 'NZL', lon: 170.5, lat: -44.0 },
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
  if (iso === '156' && lon > 120.5 && lat > 40.5) return 'JPN';
  if (iso === '616' && ((lon > 19.2 && lat > 53.3) || lon < 16.3)) return 'DEU';
  if (iso === '642' && lon < 25.0 && lat > 45.3) return 'HUN';
  if (iso === '434' && lon > 19.5 && lat < 29.8) return 'GBR';
  if (iso === '360' && lon < 106.0 && lat > -6.0) return 'DEU';
  if (iso === '643' && lon > 141.0 && lon < 145.5 && lat > 45.5 && lat < 54.5) return 'JPN';
  return ISO_OWNER[iso] || 'GBR';
}

/**
 * Strategic Importance Density Function (target inter-province spacing in map px).
 * Dense small provinces in European Heartland, East Asia, India, and Eastern USA;
 * Massive frontier provinces in Siberia, Sahara, Northern Canada, Greenland, Outback & Amazon.
 */
function getTargetSpacing(lon, lat) {
  // Tier 1: European Heartland (UK, France, Germany, Benelux, Italy, Poland, Balkans, Iberia)
  if (lon >= -11 && lon <= 31 && lat >= 35.5 && lat <= 60.5) return 11;
  // Tier 1b: East Asia Core (Eastern China, Japan, Korea, Taiwan)
  if (lon >= 104 && lon <= 146 && lat >= 19.5 && lat <= 43.5) return 12.5;
  // Tier 2: India, SE Asia, Anatolia/Levant, Eastern USA/Great Lakes
  if (lon >= 68 && lon <= 108 && lat >= 6 && lat <= 33) return 15.5;
  if (lon >= 26 && lon <= 50 && lat >= 29 && lat <= 42) return 16;
  if (lon >= -95 && lon <= -66 && lat >= 28 && lat <= 47) return 16;
  // Tier 3: European Russia (west of Urals), Manchuria, Coastal North Africa, Western USA, Mexico, Brazil Coast, S. Cone
  if (lon >= 31 && lon <= 56 && lat >= 44 && lat <= 61) return 22;
  if (lon >= 115 && lon <= 136 && lat >= 40 && lat <= 51) return 22;
  if (lon >= -10 && lon <= 36 && lat >= 29 && lat <= 36) return 23;
  if (lon >= -125 && lon <= -95 && lat >= 28 && lat <= 49) return 26;
  if (lon >= -106 && lon <= -82 && lat >= 13 && lat <= 28) return 24;
  if (lon >= -56 && lon <= -34 && lat >= -35 && lat <= -4) return 25;
  if (lon >= -74 && lon <= -54 && lat >= -42 && lat <= -18) return 28;
  if (lon >= 14 && lon <= 34 && lat >= -35 && lat <= -22) return 26;
  if (lon >= 140 && lon <= 155 && lat >= -39 && lat <= -24) return 26;
  // Tier 5: Ultra-Sparse Frontiers (Siberia, Far North Canada, Greenland, Sahara, Outback, Deep Amazon)
  if (lat > 62) return 72;
  if (lon > 58 && lat > 48) return 68; // Siberia & Far East
  if (lon < -52 && lat > 52) return 66; // Northern Canada / Yukon / Nunavut
  if (lon >= -17 && lon <= 36 && lat >= 14 && lat < 29) return 60; // Sahara
  if (lon >= 114 && lon <= 141 && lat >= -32 && lat <= -16) return 58; // Australian Outback
  if (lon >= -74 && lon <= -52 && lat >= -14 && lat <= 4) return 52; // Amazon interior
  if (lon >= 50 && lon <= 104 && lat >= 36 && lat <= 50) return 48; // Central Asian steppe & Western desert
  // Tier 4: General Rest of World
  return 32;
}

function hashNum(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

// Spatial hash for fast variable-density Poisson acceptance checks
const ACCEPT_CELL = 40;
const acceptGrid = new Map();
function addAcceptedPoint(x, y, spacing) {
  const cx = Math.floor(x / ACCEPT_CELL);
  const cy = Math.floor(y / ACCEPT_CELL);
  const key = `${cx},${cy}`;
  let arr = acceptGrid.get(key);
  if (!arr) {
    arr = [];
    acceptGrid.set(key, arr);
  }
  arr.push({ x, y, spacing });
}
function isTooClose(x, y, spacing) {
  const cx = Math.floor(x / ACCEPT_CELL);
  const cy = Math.floor(y / ACCEPT_CELL);
  const rCells = Math.ceil(spacing / ACCEPT_CELL) + 1;
  for (let dy = -rCells; dy <= rCells; dy++) {
    for (let dx = -rCells; dx <= rCells; dx++) {
      const arr = acceptGrid.get(`${cx + dx},${cy + dy}`);
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const p = arr[i];
        const minD = Math.min(spacing, p.spacing) * 0.84;
        if (Math.hypot(p.x - x, p.y - y) < minD) return true;
      }
    }
  }
  return false;
}

const provinces = [];

// 1. Add all 54 canonical De Jure Capitals
for (const c of CAPITALS) {
  const pt = projection([c.lon, c.lat]);
  if (!pt) continue;
  const sp = getTargetSpacing(c.lon, c.lat);
  addAcceptedPoint(pt[0], pt[1], sp);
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
    pg: '',
  });
}

// 2. Add strategic island & peninsula anchors
for (const a of GEO_ANCHORS) {
  const pt = projection([a.lon, a.lat]);
  if (!pt) continue;
  const sp = getTargetSpacing(a.lon, a.lat);
  if (isTooClose(pt[0], pt[1], sp * 0.65)) continue;
  addAcceptedPoint(pt[0], pt[1], sp);
  const biome = inferBiome(a.lon, a.lat);
  provinces.push({
    id: a.id,
    n: a.en,
    th: a.en,
    o: a.owner,
    b: biome,
    x: Math.round(pt[0] * 10) / 10,
    y: Math.round(pt[1] * 10) / 10,
    lon: Math.round(a.lon * 100) / 100,
    lat: Math.round(a.lat * 100) / 100,
    vp: 4,
    ic: 6,
    mp: 5,
    oil: 3,
    fac: 1,
    frt: 0,
    air: 1,
    cap: 0,
    nb: [],
    sea: [],
    pg: '',
  });
}

// 3. Variable-density jittered sampling over Natural Earth 50m landmasses (2,000+ provinces)
const BASE_STEP = 9;
const countryCounters = new Map();

for (let row = 0; row * BASE_STEP + 34 < MAP_HEIGHT - 30; row++) {
  const baseY = 34 + row * BASE_STEP;
  for (let col = 0; col * BASE_STEP + 44 < MAP_WIDTH - 40; col++) {
    const baseX = 44 + col * BASE_STEP;
    const jx = (hashNum(`jx_${row}_${col}`) - 0.5) * 6.5;
    const jy = (hashNum(`jy_${row}_${col}`) - 0.5) * 6.5;
    const px = baseX + jx;
    const py = baseY + jy;

    const lonLat = projection.invert([px, py]);
    if (!lonLat || Number.isNaN(lonLat[0]) || Number.isNaN(lonLat[1])) continue;
    const [lon, lat] = lonLat;
    if (lon < -180 || lon > 180 || lat < -58 || lat > 78) continue;
    const checkPt = projection([lon, lat]);
    if (!checkPt || Math.hypot(checkPt[0] - px, checkPt[1] - py) > 2.5) continue;

    const spacing = getTargetSpacing(lon, lat);
    if (isTooClose(px, py, spacing)) continue;

    let matched = null;
    for (let i = 0; i < countryBoxes.length; i++) {
      if (geoContains(countryBoxes[i].feature, [lon, lat])) {
        matched = countryBoxes[i];
        break;
      }
    }
    if (!matched) continue;

    addAcceptedPoint(px, py, spacing);
    const owner = resolveOwner(matched.iso, lon, lat);
    const count = (countryCounters.get(matched.name) || 0) + 1;
    countryCounters.set(matched.name, count);

    const pid = `p_${matched.iso}_${count}`;
    const r = hashNum(pid);
    const biome = inferBiome(lon, lat);

    // Core high-density regions carry richer IC/MP than sparse frontier provinces
    const densityFactor = spacing <= 18 ? 1.35 : spacing <= 26 ? 1.0 : 0.7;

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
      vp: r > 0.9 ? 4 : r > 0.65 ? 2 : 1,
      ic: Math.max(1, Math.round((2 + r * 5) * densityFactor)),
      mp: Math.max(1, Math.round((2 + ((r * 7) % 1) * 5) * densityFactor)),
      oil:
        biome === 'desert' || ['RUS', 'USA', 'IRN', 'HEJ', 'IRQ', 'VEN', 'MEX'].includes(owner)
          ? Math.round(3 + r * 7)
          : Math.round(1 + r * 3),
      fac: r > 0.87 ? 1 : 0,
      frt: 0,
      air: r > 0.95 ? 1 : 0,
      cap: 0,
      nb: [],
      sea: [],
      pg: '',
    });
  }
}

// 4. Compute exact Voronoi polygons & Delaunay land adjacency graph (100% land fill, ZERO gaps!)
const coords = provinces.map((p) => [p.x, p.y]);
const delaunay = Delaunay.from(coords);
const voronoi = delaunay.voronoi([0, 0, MAP_WIDTH, MAP_HEIGHT]);

for (let i = 0; i < provinces.length; i++) {
  const poly = voronoi.cellPolygon(i);
  if (poly && poly.length >= 3) {
    // Drop closing duplicate vertex for compact SVG <polygon points="...">
    const pts = [];
    for (let k = 0; k < poly.length - 1; k++) {
      pts.push(`${poly[k][0].toFixed(1)},${poly[k][1].toFixed(1)}`);
    }
    provinces[i].pg = pts.join(' ');
  }

  // Natural land neighbors via Delaunay triangulation (filtered by max reasonable overland spacing)
  const a = provinces[i];
  const spA = getTargetSpacing(a.lon, a.lat);
  for (const j of delaunay.neighbors(i)) {
    if (j <= i) continue;
    const b = provinces[j];
    const spB = getTargetSpacing(b.lon, b.lat);
    const maxLandDist = Math.max(spA, spB) * 1.95;
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d <= maxLandDist) {
      a.nb.push(b.id);
      b.nb.push(a.id);
    }
  }
}

// 5. Key trans-oceanic sea lanes connecting major capitals/hubs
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

// 6. Connected Components Bridging: ensure EVERY province & island cluster is reachable (componentCount === 1)
function computeConnectedComponents(list, lookup) {
  const visited = new Set();
  const comps = [];
  for (const start of list) {
    if (visited.has(start.id)) continue;
    const comp = [];
    const queue = [start];
    visited.add(start.id);
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      comp.push(cur);
      for (const nid of cur.nb) {
        if (!visited.has(nid)) {
          const next = lookup.get(nid);
          if (next) {
            visited.add(nid);
            queue.push(next);
          }
        }
      }
      for (const sid of cur.sea) {
        if (!visited.has(sid)) {
          const next = lookup.get(sid);
          if (next) {
            visited.add(sid);
            queue.push(next);
          }
        }
      }
    }
    comps.push(comp);
  }
  comps.sort((a, b) => b.length - a.length);
  return comps;
}

let components = computeConnectedComponents(provinces, byId);
let bridgedLinks = 0;
while (components.length > 1) {
  const mainComp = components[0];
  for (let c = 1; c < components.length; c++) {
    const islandComp = components[c];
    let bestU = null;
    let bestV = null;
    let bestDist = Infinity;
    for (const u of islandComp) {
      for (const v of mainComp) {
        if (u.id === v.id) continue;
        const d = Math.hypot(u.x - v.x, u.y - v.y);
        if (d < bestDist) {
          bestDist = d;
          bestU = u;
          bestV = v;
        }
      }
    }
    if (bestU && bestV) {
      if (!bestU.sea.includes(bestV.id)) bestU.sea.push(bestV.id);
      if (!bestV.sea.includes(bestU.id)) bestV.sea.push(bestU.id);
      bridgedLinks++;
    }
  }
  components = computeConnectedComponents(provinces, byId);
}

if (components.length !== 1) {
  throw new Error(`Expected 1 connected component, got ${components.length}`);
}

// 7. Write generatedProvinces.json
const outPath = path.join(ROOT, 'src/data/generatedProvinces.json');
fs.writeFileSync(outPath, JSON.stringify(provinces));

// 8. Build-time Coastline & Graticule SVG Bake (eliminates world-atlas/topojson/d3-geo from runtime bundle)
// Planar Ramer-Douglas-Peucker simplification in 3200x1640 SVG space cuts ~55,945 raw vertices -> ~7,500
// (~85% lighter) so mobile/tablet Android WebView GPUs render pure Vector SVG instantaneously with zero aliasing.
function perpDistSq(p, a, b) {
  let dx = b[0] - a[0];
  let dy = b[1] - a[1];
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      a = b;
    } else if (t > 0) {
      a = [a[0] + dx * t, a[1] + dy * t];
    }
  }
  dx = p[0] - a[0];
  dy = p[1] - a[1];
  return dx * dx + dy * dy;
}

function rdpSimplify(pts, epsSq) {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop();
    let maxD = 0;
    let idx = -1;
    for (let i = first + 1; i < last; i++) {
      const d = perpDistSq(pts[i], pts[first], pts[last]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > epsSq && idx !== -1) {
      keep[idx] = 1;
      stack.push([first, idx], [idx, last]);
    }
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    if (keep[i]) out.push(pts[i]);
  }
  return out;
}

function simplifySvgPolylinePath(rawD, epsilonPx, minRingAreaPx = 0) {
  const subpaths = rawD.split('M').filter(Boolean);
  const epsSq = epsilonPx * epsilonPx;
  const outParts = [];

  for (const sp of subpaths) {
    const closed = sp.endsWith('Z') || sp.endsWith('z');
    const clean = closed ? sp.slice(0, -1) : sp;
    const tokens = clean.split('L');
    const pts = [];
    for (const tok of tokens) {
      const [xs, ys] = tok.split(',');
      const x = parseFloat(xs);
      const y = parseFloat(ys);
      if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
    }
    if (pts.length < 2) continue;

    if (closed && minRingAreaPx > 0) {
      let area2 = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        area2 += a[0] * b[1] - b[0] * a[1];
      }
      if (Math.abs(area2) * 0.5 < minRingAreaPx) continue;
    }

    const simp = rdpSimplify(pts, epsSq);
    if (closed && simp.length < 3) continue;
    if (!closed && simp.length < 2) continue;

    let d = `M${simp[0][0].toFixed(1)},${simp[0][1].toFixed(1)}`;
    for (let i = 1; i < simp.length; i++) {
      d += `L${simp[i][0].toFixed(1)},${simp[i][1].toFixed(1)}`;
    }
    if (closed) d += 'Z';
    outParts.push(d);
  }
  return outParts.join('');
}

const playableGeometries = topology.objects.countries.geometries.filter(
  (g) => String(g.id) !== '010'
);
const svgPathGenerator = geoPath(projection).digits(1);
const mergedLandmass = merge(topology, playableGeometries);
const rawLandmassSvgPath = svgPathGenerator(mergedLandmass) ?? '';
const rawGraticuleSvgPath = svgPathGenerator(geoGraticule10()) ?? '';

// 0.55px RDP tolerance keeps all continents & strategic islands razor-sharp while dropping 85%+ redundant vertices
const landmassSvgPath = simplifySvgPolylinePath(rawLandmassSvgPath, 0.55, 2.5);
const graticuleSvgPath = simplifySvgPolylinePath(rawGraticuleSvgPath, 0.9, 0);

const bakedGeoPath = path.join(ROOT, 'src/data/bakedGeoPaths.json');
fs.writeFileSync(
  bakedGeoPath,
  JSON.stringify({ landmassSvgPath, graticuleSvgPath })
);

// 9. Auto-generate static src/data/worldStats.ts (zero imports of generatedProvinces.json or worldMap.ts)
const factionCountsMap = new Map();
for (const p of provinces) {
  factionCountsMap.set(p.o, (factionCountsMap.get(p.o) || 0) + 1);
}
const sortedFactions = [...factionCountsMap.keys()].sort();
const countsLines = sortedFactions.map((fid) => `  ${fid}: ${factionCountsMap.get(fid)},`).join('\n');

const worldStatsContent = `// Auto-generated by scripts/generateProvinces.mjs — DO NOT EDIT MANUALLY.
// Static world metadata with ZERO imports of generatedProvinces.json or worldMap.ts.

export const PROVINCE_COUNT: number = ${provinces.length};
export const TOTAL_NATIONS: number = ${sortedFactions.length};
export const FACTION_PROVINCE_COUNTS: Record<string, number> = {
${countsLines}
};
`;
const worldStatsPath = path.join(ROOT, 'src/data/worldStats.ts');
fs.writeFileSync(worldStatsPath, worldStatsContent, 'utf8');

const euCount = provinces.filter((p) => p.lon >= -11 && p.lon <= 31 && p.lat >= 35.5 && p.lat <= 60.5).length;
const sibCount = provinces.filter((p) => p.lon > 58 && p.lat > 48).length;
const ownerSet = new Set(provinces.map((p) => p.o));
console.log(
  `Generated ${provinces.length} variable-density Voronoi provinces across ${ownerSet.size} nations (Europe Heartland: ${euCount}, Siberia: ${sibCount}, bridged sea links: ${bridgedLinks}, components: ${components.length}) -> ${outPath}`
);
console.log(
  `Baked SVG geo paths (landmass: ${landmassSvgPath.length} chars, graticule: ${graticuleSvgPath.length} chars) -> ${bakedGeoPath}`
);
console.log(`Generated static world stats -> ${worldStatsPath}`);

