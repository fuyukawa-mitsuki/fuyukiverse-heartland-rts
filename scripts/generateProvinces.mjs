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

// Optional Natural Earth 10m Admin-1 real administrative divisions (build-time cache)
const admin1CachePath = path.join(ROOT, 'scripts/cache/ne_10m_admin_1.geojson');
let admin1Features = [];
if (fs.existsSync(admin1CachePath)) {
  const admin1Raw = JSON.parse(fs.readFileSync(admin1CachePath, 'utf8'));
  for (const f of admin1Raw.features || []) {
    if (!f.geometry || !f.properties) continue;
    const adm0 = String(f.properties.adm0_a3 || '');
    if (adm0 === 'ATA') continue;
    // Compute lon/lat bounding box for O(1) spatial pre-rejection
    let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
    const scanCoords = (coords) => {
      if (typeof coords[0] === 'number') {
        if (coords[0] < minLon) minLon = coords[0];
        if (coords[0] > maxLon) maxLon = coords[0];
        if (coords[1] < minLat) minLat = coords[1];
        if (coords[1] > maxLat) maxLat = coords[1];
      } else {
        for (let i = 0; i < coords.length; i++) scanCoords(coords[i]);
      }
    };
    scanCoords(f.geometry.coordinates);
    if (!Number.isFinite(minLon)) continue;
    const name = String(f.properties.name || f.properties.name_en || f.properties.admin || 'Region').trim();
    const region = String(f.properties.region || f.properties.geonunit || '').trim();
    const admin = String(f.properties.admin || '').trim();
    const code = String(f.properties.adm1_code || `${adm0}_${admin1Features.length}`);
    admin1Features.push({
      feature: f,
      code,
      name,
      region,
      admin,
      adm0,
      minLon,
      maxLon,
      minLat,
      maxLat,
    });
  }
  console.log(`Loaded ${admin1Features.length} Natural Earth 10m Admin-1 divisions for administrative state borders.`);
}

// Build spatial bucket index over Admin-1 features (10-degree cells) for blazing-fast lookup
const ADMIN_CELL = 8;
const adminGrid = new Map();
for (let idx = 0; idx < admin1Features.length; idx++) {
  const a = admin1Features[idx];
  const x0 = Math.floor(a.minLon / ADMIN_CELL);
  const x1 = Math.floor(a.maxLon / ADMIN_CELL);
  const y0 = Math.floor(a.minLat / ADMIN_CELL);
  const y1 = Math.floor(a.maxLat / ADMIN_CELL);
  for (let gy = y0; gy <= y1; gy++) {
    for (let gx = x0; gx <= x1; gx++) {
      const k = `${gx},${gy}`;
      let arr = adminGrid.get(k);
      if (!arr) {
        arr = [];
        adminGrid.set(k, arr);
      }
      arr.push(idx);
    }
  }
}

function findAdmin1(lon, lat) {
  const gx = Math.floor(lon / ADMIN_CELL);
  const gy = Math.floor(lat / ADMIN_CELL);
  const list = adminGrid.get(`${gx},${gy}`);
  if (!list) return null;
  for (let i = 0; i < list.length; i++) {
    const a = admin1Features[list[i]];
    if (lon < a.minLon || lon > a.maxLon || lat < a.minLat || lat > a.maxLat) continue;
    if (geoContains(a.feature, [lon, lat])) return a;
  }
  return null;
}

// Precompute country bounding boxes for fast geoContains
const countryBoxes = countries.map((f) => {
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  const scan = (coords) => {
    if (typeof coords[0] === 'number') {
      if (coords[0] < minLon) minLon = coords[0];
      if (coords[0] > maxLon) maxLon = coords[0];
      if (coords[1] < minLat) minLat = coords[1];
      if (coords[1] > maxLat) maxLat = coords[1];
    } else {
      for (let i = 0; i < coords.length; i++) scan(coords[i]);
    }
  };
  if (f.geometry?.coordinates) scan(f.geometry.coordinates);
  return {
    feature: f,
    iso: String(f.id ?? ''),
    name: f.properties?.name || 'Sector',
    centroid: geoCentroid(f),
    minLon,
    maxLon,
    minLat,
    maxLat,
  };
});

// All 54 canonical De Jure Capitals from "FuyukiVerse A003 Season 6 | Entity Stats"
const CAPITALS = [
  { id: 'london', en: 'London', owner: 'GBR', lon: -0.12, lat: 51.51, vp: 22, port: 3 },
  { id: 'petrograd', en: 'Petrograd', owner: 'RUS', lon: 30.33, lat: 59.93, vp: 24, port: 3 },
  { id: 'paris', en: 'Paris', owner: 'FRA', lon: 2.35, lat: 48.86, vp: 20, port: 0 },
  { id: 'berlin', en: 'Berlin', owner: 'DEU', lon: 13.4, lat: 52.52, vp: 22, port: 0 },
  { id: 'washington', en: 'Washington D.C.', owner: 'USA', lon: -77.04, lat: 38.91, vp: 24, port: 3 },
  { id: 'tokyo', en: 'Tokyo', owner: 'JPN', lon: 139.69, lat: 35.69, vp: 24, port: 4 },
  { id: 'rome', en: 'Rome', owner: 'ITA', lon: 12.49, lat: 41.9, vp: 20, port: 2 },
  { id: 'nanjing', en: 'Nanjing', owner: 'CHI', lon: 118.8, lat: 32.06, vp: 22, port: 2 },
  { id: 'ottawa', en: 'Ottawa', owner: 'CAN', lon: -75.7, lat: 45.42, vp: 14, port: 1 },
  { id: 'delhi', en: 'Delhi', owner: 'IND', lon: 77.21, lat: 28.61, vp: 16, port: 0 },
  { id: 'canberra', en: 'Canberra', owner: 'AUS', lon: 149.13, lat: -35.28, vp: 14, port: 2 },
  { id: 'warsaw', en: 'Warsaw', owner: 'POL', lon: 21.01, lat: 52.23, vp: 15, port: 0 },
  { id: 'antwerp', en: 'Antwerp', owner: 'BNL', lon: 4.4, lat: 51.22, vp: 14, port: 3 },
  { id: 'mexico_city', en: 'Mexico City', owner: 'MEX', lon: -99.13, lat: 19.43, vp: 14, port: 0 },
  { id: 'brazilia', en: 'Brazilia', owner: 'BRZ', lon: -47.9, lat: -15.79, vp: 14, port: 0 },
  { id: 'la_paz', en: 'La Paz', owner: 'BOL', lon: -68.15, lat: -16.5, vp: 12, port: 0 },
  { id: 'cape_town', en: 'Cape Town', owner: 'ZAF', lon: 18.42, lat: -33.92, vp: 12, port: 3 },
  { id: 'constantinople', en: 'Constantinople', owner: 'TUR', lon: 28.98, lat: 41.01, vp: 15, port: 3 },
  { id: 'madrid', en: 'Madrid', owner: 'ESP', lon: -3.7, lat: 40.42, vp: 14, port: 0 },
  { id: 'bangkok', en: 'Bangkok', owner: 'THA', lon: 100.5, lat: 13.75, vp: 14, port: 3 },
  { id: 'tegucigalpa', en: 'Tegucigalpa', owner: 'UCA', lon: -87.21, lat: 14.07, vp: 10, port: 1 },
  { id: 'santo_domingo', en: 'Santo Domingo', owner: 'CAR', lon: -69.9, lat: 18.48, vp: 10, port: 2 },
  { id: 'oslo', en: 'Oslo', owner: 'NOR', lon: 10.75, lat: 59.91, vp: 12, port: 2 },
  { id: 'stockholm', en: 'Stockholm', owner: 'SWE', lon: 18.06, lat: 59.33, vp: 12, port: 2 },
  { id: 'bern', en: 'Bern', owner: 'CHE', lon: 7.45, lat: 46.95, vp: 12, port: 0 },
  { id: 'budapest', en: 'Budapest', owner: 'HUN', lon: 19.04, lat: 47.5, vp: 12, port: 0 },
  { id: 'sarajevo', en: 'Sarajevo', owner: 'BIH', lon: 18.41, lat: 43.86, vp: 9, port: 0 },
  { id: 'belgrade', en: 'Belgrade', owner: 'SRB', lon: 20.46, lat: 44.79, vp: 10, port: 0 },
  { id: 'athens', en: 'Athens', owner: 'GRC', lon: 23.73, lat: 37.98, vp: 11, port: 3 },
  { id: 'sofia', en: 'Sofia', owner: 'BGR', lon: 23.32, lat: 42.7, vp: 10, port: 0 },
  { id: 'bucharest', en: 'Bucharest', owner: 'ROU', lon: 26.1, lat: 44.43, vp: 11, port: 0 },
  { id: 'helsinki', en: 'Helsinki', owner: 'FIN', lon: 24.94, lat: 60.17, vp: 11, port: 2 },
  { id: 'lisbon', en: 'Lisbon', owner: 'PRT', lon: -9.14, lat: 38.72, vp: 11, port: 3 },
  { id: 'ulaanbaatar', en: 'Ulaanbaatar', owner: 'MNG', lon: 106.92, lat: 47.92, vp: 11, port: 0 },
  { id: 'yangon', en: 'Yangon', owner: 'MMR', lon: 96.15, lat: 16.84, vp: 10, port: 2 },
  { id: 'hue', en: 'Hue', owner: 'INC', lon: 107.59, lat: 16.46, vp: 11, port: 2 },
  { id: 'malacca', en: 'Malacca', owner: 'MYS', lon: 102.25, lat: 2.19, vp: 10, port: 3 },
  { id: 'jerusalem', en: 'Jerusalem', owner: 'PAL', lon: 35.21, lat: 31.77, vp: 11, port: 2 },
  { id: 'jeddah', en: 'Jeddah', owner: 'HEJ', lon: 39.19, lat: 21.49, vp: 11, port: 2 },
  { id: 'baghdad', en: 'Baghdad', owner: 'IRQ', lon: 44.36, lat: 33.31, vp: 11, port: 0 },
  { id: 'tehran', en: 'Tehran', owner: 'IRN', lon: 51.39, lat: 35.69, vp: 12, port: 0 },
  { id: 'kabul', en: 'Kabul', owner: 'AFG', lon: 69.17, lat: 34.53, vp: 9, port: 0 },
  { id: 'kathmandu', en: 'Kathmandu', owner: 'NPL', lon: 85.32, lat: 27.71, vp: 9, port: 0 },
  { id: 'thimphu', en: 'Thimphu', owner: 'BTN', lon: 89.64, lat: 27.47, vp: 8, port: 0 },
  { id: 'san_jose', en: 'San Jose', owner: 'CRI', lon: -84.09, lat: 9.93, vp: 8, port: 1 },
  { id: 'panama_city', en: 'Panama City', owner: 'PAN', lon: -79.52, lat: 8.98, vp: 9, port: 3 },
  { id: 'bogota', en: 'Bogota', owner: 'COL', lon: -74.07, lat: 4.71, vp: 10, port: 0 },
  { id: 'caracas', en: 'Caracas', owner: 'VEN', lon: -66.9, lat: 10.48, vp: 10, port: 2 },
  { id: 'quito', en: 'Quito', owner: 'ECU', lon: -78.47, lat: -0.18, vp: 8, port: 0 },
  { id: 'santiago', en: 'Santiago', owner: 'CHL', lon: -70.66, lat: -33.45, vp: 11, port: 2 },
  { id: 'buenos_aires', en: 'Buenos Aires', owner: 'ARG', lon: -58.38, lat: -34.6, vp: 12, port: 3 },
  { id: 'montevideo', en: 'Montevideo', owner: 'URY', lon: -56.16, lat: -34.9, vp: 9, port: 2 },
  { id: 'asuncion', en: 'Asuncion', owner: 'PRY', lon: -57.58, lat: -25.26, vp: 8, port: 0 },
  { id: 'wellington', en: 'Wellington', owner: 'NZL', lon: 174.78, lat: -41.29, vp: 10, port: 3 },
];

// Strategic Treaty Ports & Coastal Enclaves (eligible for HOI4 single-province Treaty Port claims!)
const TREATY_PORTS = [
  { id: 'tp_hong_kong', en: 'Hong Kong', owner: 'GBR', lon: 114.17, lat: 22.32, vp: 10, port: 4 },
  { id: 'tp_singapore', en: 'Singapore', owner: 'MYS', lon: 103.82, lat: 1.35, vp: 10, port: 4 },
  { id: 'tp_gibraltar', en: 'Gibraltar', owner: 'GBR', lon: -5.35, lat: 36.14, vp: 8, port: 4 },
  { id: 'tp_shanghai', en: 'Shanghai', owner: 'CHI', lon: 121.47, lat: 31.23, vp: 12, port: 4 },
  { id: 'tp_danzig', en: 'Danzig', owner: 'POL', lon: 18.65, lat: 54.35, vp: 8, port: 3 },
  { id: 'tp_aden', en: 'Aden', owner: 'GBR', lon: 45.03, lat: 12.79, vp: 7, port: 3 },
  { id: 'tp_alexandria', en: 'Alexandria', owner: 'GBR', lon: 29.92, lat: 31.2, vp: 9, port: 3 },
  { id: 'tp_suez', en: 'Port Said', owner: 'GBR', lon: 32.3, lat: 31.26, vp: 9, port: 4 },
  { id: 'tp_sevastopol', en: 'Sevastopol', owner: 'RUS', lon: 33.52, lat: 44.61, vp: 8, port: 4 },
  { id: 'tp_vladivostok', en: 'Vladivostok', owner: 'RUS', lon: 131.89, lat: 43.12, vp: 9, port: 4 },
  { id: 'tp_busan', en: 'Busan', owner: 'JPN', lon: 129.07, lat: 35.18, vp: 8, port: 3 },
  { id: 'tp_kiel', en: 'Kiel', owner: 'DEU', lon: 10.12, lat: 54.32, vp: 8, port: 4 },
  { id: 'tp_hamburg', en: 'Hamburg', owner: 'DEU', lon: 9.99, lat: 53.55, vp: 9, port: 4 },
  { id: 'tp_marseille', en: 'Marseille', owner: 'FRA', lon: 5.37, lat: 43.3, vp: 9, port: 3 },
  { id: 'tp_naples', en: 'Naples', owner: 'ITA', lon: 14.27, lat: 40.85, vp: 9, port: 3 },
  { id: 'tp_bombay', en: 'Bombay', owner: 'IND', lon: 72.88, lat: 19.08, vp: 10, port: 4 },
  { id: 'tp_calcutta', en: 'Calcutta', owner: 'IND', lon: 88.36, lat: 22.57, vp: 10, port: 3 },
  { id: 'tp_saigon', en: 'Saigon', owner: 'INC', lon: 106.7, lat: 10.78, vp: 9, port: 3 },
  { id: 'tp_qingdao', en: 'Qingdao', owner: 'CHI', lon: 120.38, lat: 36.07, vp: 8, port: 3 },
  { id: 'tp_new_york', en: 'New York', owner: 'USA', lon: -74.01, lat: 40.71, vp: 14, port: 4 },
  { id: 'tp_san_francisco', en: 'San Francisco', owner: 'USA', lon: -122.42, lat: 37.77, vp: 11, port: 4 },
  { id: 'tp_rio', en: 'Rio de Janeiro', owner: 'BRZ', lon: -43.17, lat: -22.91, vp: 10, port: 3 },
  { id: 'tp_sydney', en: 'Sydney', owner: 'AUS', lon: 151.21, lat: -33.87, vp: 10, port: 3 },
  { id: 'tp_bandar_abbas', en: 'Bandar Abbas', owner: 'IRN', lon: 56.28, lat: 27.18, vp: 7, port: 3 },
];

// Strategic island & peninsula anchor seeds to guarantee clean 1935 sovereignty on coastlines/islands
const GEO_ANCHORS = [
  { id: 'anc_scotland', en: 'Edinburgh', owner: 'GBR', lon: -3.2, lat: 56.2, port: 2 },
  { id: 'anc_ireland', en: 'Dublin', owner: 'GBR', lon: -7.5, lat: 53.3, port: 2 },
  { id: 'anc_brittany', en: 'Brest', owner: 'FRA', lon: -3.4, lat: 48.2, port: 3, tp: 1 },
  { id: 'anc_corsica', en: 'Ajaccio', owner: 'FRA', lon: 9.0, lat: 42.1, port: 2 },
  { id: 'anc_sardinia', en: 'Cagliari', owner: 'ITA', lon: 9.0, lat: 40.0, port: 2 },
  { id: 'anc_sicily', en: 'Palermo', owner: 'ITA', lon: 14.1, lat: 37.6, port: 2 },
  { id: 'anc_jutland', en: 'Copenhagen', owner: 'NOR', lon: 9.5, lat: 56.0, port: 2 },
  { id: 'anc_iceland', en: 'Reykjavik', owner: 'NOR', lon: -19.0, lat: 64.9, port: 2 },
  { id: 'anc_greenland', en: 'Nuuk', owner: 'NOR', lon: -44.0, lat: 67.5, port: 1 },
  { id: 'anc_crete', en: 'Heraklion', owner: 'GRC', lon: 24.9, lat: 35.2, port: 2 },
  { id: 'anc_cyprus', en: 'Nicosia', owner: 'GBR', lon: 33.3, lat: 35.1, port: 2 },
  { id: 'anc_gibraltar', en: 'Tangier', owner: 'FRA', lon: -5.8, lat: 35.2, port: 2 },
  { id: 'anc_sri_lanka', en: 'Colombo', owner: 'IND', lon: 80.7, lat: 7.8, port: 3, tp: 1 },
  { id: 'anc_taiwan', en: 'Taipei', owner: 'JPN', lon: 121.0, lat: 23.7, port: 3 },
  { id: 'anc_hokkaido', en: 'Sapporo', owner: 'JPN', lon: 142.5, lat: 43.3, port: 2 },
  { id: 'anc_kyushu', en: 'Nagasaki', owner: 'JPN', lon: 130.8, lat: 32.8, port: 3, tp: 1 },
  { id: 'anc_sakhalin', en: 'Toyohara', owner: 'JPN', lon: 142.8, lat: 48.5, port: 2 },
  { id: 'anc_luzon', en: 'Manila', owner: 'USA', lon: 121.0, lat: 15.5, port: 3, tp: 1 },
  { id: 'anc_mindanao', en: 'Davao', owner: 'USA', lon: 125.0, lat: 7.8, port: 2 },
  { id: 'anc_sumatra_n', en: 'Medan', owner: 'DEU', lon: 99.0, lat: 2.5, port: 2 },
  { id: 'anc_sumatra_s', en: 'Palembang', owner: 'DEU', lon: 103.5, lat: -2.8, port: 2 },
  { id: 'anc_java', en: 'Batavia', owner: 'BNL', lon: 110.0, lat: -7.3, port: 3, tp: 1 },
  { id: 'anc_borneo_n', en: 'Kuching', owner: 'GBR', lon: 115.5, lat: 4.5, port: 2 },
  { id: 'anc_borneo_s', en: 'Balikpapan', owner: 'BNL', lon: 114.5, lat: -1.5, port: 2 },
  { id: 'anc_sulawesi', en: 'Makassar', owner: 'BNL', lon: 120.2, lat: -2.0, port: 2 },
  { id: 'anc_png', en: 'Port Moresby', owner: 'GBR', lon: 145.5, lat: -6.5, port: 2 },
  { id: 'anc_madagascar', en: 'Antananarivo', owner: 'DEU', lon: 46.8, lat: -19.0, port: 2 },
  { id: 'anc_cuba', en: 'Havana', owner: 'CAR', lon: -79.5, lat: 22.0, port: 3, tp: 1 },
  { id: 'anc_tasmania', en: 'Hobart', owner: 'AUS', lon: 146.6, lat: -42.0, port: 2 },
  { id: 'anc_nz_south', en: 'Christchurch', owner: 'NZL', lon: 170.5, lat: -44.0, port: 2 },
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
 * Variable-Density Importance Spacing (px in 3200x1640 space) targeting >= 10,000 Provinces!
 * High-density strategic heartlands (Europe, East Asia, SE Asia, India, Eastern USA) vs
 * sweeping low-density frontiers (Siberia, Sahara, Amazon, Outback, Arctic Canada).
 */
function getTargetSpacing(lon, lat) {
  // Tier 1: European Heartland (UK, France, Germany, Benelux, Italy, Poland, Balkans, Iberia)
  if (lon >= -11 && lon <= 31 && lat >= 35.5 && lat <= 60.5) return 4.35;
  // Tier 1b: East Asia Core (Eastern China, Japan, Korea, Taiwan)
  if (lon >= 104 && lon <= 146 && lat >= 19.5 && lat <= 43.5) return 4.95;
  // Tier 2: India, SE Asia (Thailand, Indochina, Burma, Malaya), Anatolia/Levant/Iran, Eastern USA
  if (lon >= 68 && lon <= 112 && lat >= 1 && lat <= 33) return 6.05;
  if (lon >= 26 && lon <= 61 && lat >= 25 && lat <= 42) return 6.45;
  if (lon >= -95 && lon <= -66 && lat >= 26 && lat <= 47) return 6.45;
  // Tier 3: European Russia, Manchuria, North Africa Coast, Western USA, Mexico, Brazil Coast, S. Cone, S. Africa, E. Australia
  if (lon >= 31 && lon <= 56 && lat >= 44 && lat <= 61) return 8.8;
  if (lon >= 115 && lon <= 136 && lat >= 40 && lat <= 51) return 8.8;
  if (lon >= -10 && lon <= 36 && lat >= 29 && lat <= 36) return 9.3;
  if (lon >= -125 && lon <= -95 && lat >= 28 && lat <= 49) return 10.2;
  if (lon >= -106 && lon <= -82 && lat >= 13 && lat <= 28) return 9.7;
  if (lon >= -56 && lon <= -34 && lat >= -35 && lat <= -4) return 9.9;
  if (lon >= -74 && lon <= -54 && lat >= -42 && lat <= -18) return 10.8;
  if (lon >= 14 && lon <= 34 && lat >= -35 && lat <= -22) return 10.2;
  if (lon >= 140 && lon <= 155 && lat >= -39 && lat <= -24) return 10.2;
  // Tier 5: Ultra-Sparse Frontiers (Siberia, Arctic Canada, Greenland, Sahara, Outback, Deep Amazon)
  if (lat > 62) return 28.0;
  if (lon > 58 && lat > 48) return 26.5; // Siberia & Far East
  if (lon < -52 && lat > 52) return 25.5; // Northern Canada / Yukon / Nunavut
  if (lon >= -17 && lon <= 36 && lat >= 14 && lat < 29) return 23.5; // Sahara
  if (lon >= 114 && lon <= 141 && lat >= -32 && lat <= -16) return 23.0; // Australian Outback
  if (lon >= -74 && lon <= -52 && lat >= -14 && lat <= 4) return 20.5; // Amazon interior
  if (lon >= 50 && lon <= 104 && lat >= 36 && lat <= 50) return 18.5; // Central Asian steppe & Western desert
  // Tier 4: General Rest of World
  return 12.6;
}

function hashNum(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function sanitizeSlug(str) {
  return String(str || 'region')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28) || 'region';
}

// Spatial hash for fast variable-density Poisson acceptance checks
const ACCEPT_CELL = 16;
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
        const minD = Math.min(spacing, p.spacing) * 0.85;
        const dxp = p.x - x;
        const dyp = p.y - y;
        if (dxp * dxp + dyp * dyp < minD * minD) return true;
      }
    }
  }
  return false;
}

function resolveRawStateKey(owner, lon, lat, fallbackName) {
  const a1 = findAdmin1(lon, lat);
  if (a1) {
    // Use Admin-1 region for hyper-fragmented nations (e.g. UK ceremonial counties, Thailand 77 changwats, Japan 47 prefectures -> clean strategic states!)
    const useRegion =
      a1.region &&
      a1.region.length >= 3 &&
      ['GBR', 'THA', 'FRA', 'ITA', 'ESP', 'PRT', 'POL', 'ROU', 'GRC', 'BGR', 'HUN', 'NOR', 'SWE', 'FIN', 'CHE', 'BNL', 'JPN', 'INC', 'PHL', 'USA', 'RUS', 'CHI', 'IND'].includes(owner) === false;
    const label = (useRegion ? a1.region : a1.name) || fallbackName;
    const key = `${owner}__${sanitizeSlug(a1.region && a1.region.length >= 3 && (a1.adm0 === 'GBR' || a1.adm0 === 'THA' || a1.adm0 === 'PHL' || a1.adm0 === 'VNM' || a1.adm0 === 'FRA') ? a1.region : a1.name)}`;
    const niceName =
      a1.region && a1.region.length >= 3 && (a1.adm0 === 'GBR' || a1.adm0 === 'THA' || a1.adm0 === 'PHL' || a1.adm0 === 'VNM' || a1.adm0 === 'FRA')
        ? a1.region
        : a1.name || label;
    return { key, name: niceName };
  }
  // Spatial fallback bucket (~6 deg) when outside Admin-1 coastal sliver
  const bx = Math.round(lon / 6);
  const by = Math.round(lat / 6);
  return { key: `${owner}__${sanitizeSlug(fallbackName)}_${bx}_${by}`, name: fallbackName };
}

const provinces = [];

// 1. Add all 54 canonical De Jure Capitals
for (const c of CAPITALS) {
  const pt = projection([c.lon, c.lat]);
  if (!pt) continue;
  const sp = getTargetSpacing(c.lon, c.lat);
  addAcceptedPoint(pt[0], pt[1], sp);
  const st = resolveRawStateKey(c.owner, c.lon, c.lat, c.en);
  provinces.push({
    id: c.id,
    n: c.en,
    th: c.en,
    o: c.owner,
    rawStateKey: st.key,
    rawStateName: st.name || c.en,
    s: '',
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
    tp: c.port >= 3 ? 1 : 0,
    np: c.port || 0,
    nb: [],
    sea: [],
    pg: '',
  });
}

// 2. Add Strategic Treaty Ports
for (const tp of TREATY_PORTS) {
  const pt = projection([tp.lon, tp.lat]);
  if (!pt) continue;
  const sp = getTargetSpacing(tp.lon, tp.lat);
  if (isTooClose(pt[0], pt[1], sp * 0.45)) continue;
  addAcceptedPoint(pt[0], pt[1], sp);
  const st = resolveRawStateKey(tp.owner, tp.lon, tp.lat, tp.en);
  provinces.push({
    id: tp.id,
    n: tp.en,
    th: tp.en,
    o: tp.owner,
    rawStateKey: st.key,
    rawStateName: st.name || tp.en,
    s: '',
    b: 'urban',
    x: Math.round(pt[0] * 10) / 10,
    y: Math.round(pt[1] * 10) / 10,
    lon: Math.round(tp.lon * 100) / 100,
    lat: Math.round(tp.lat * 100) / 100,
    vp: tp.vp,
    ic: 8,
    mp: 6,
    oil: 4,
    fac: 1,
    frt: 1,
    air: 1,
    cap: 0,
    tp: 1,
    np: tp.port || 3,
    nb: [],
    sea: [],
    pg: '',
  });
}

// 3. Add strategic island & peninsula anchors
for (const a of GEO_ANCHORS) {
  const pt = projection([a.lon, a.lat]);
  if (!pt) continue;
  const sp = getTargetSpacing(a.lon, a.lat);
  if (isTooClose(pt[0], pt[1], sp * 0.55)) continue;
  addAcceptedPoint(pt[0], pt[1], sp);
  const biome = inferBiome(a.lon, a.lat);
  const st = resolveRawStateKey(a.owner, a.lon, a.lat, a.en);
  provinces.push({
    id: a.id,
    n: a.en,
    th: a.en,
    o: a.owner,
    rawStateKey: st.key,
    rawStateName: st.name || a.en,
    s: '',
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
    tp: a.tp ? 1 : 0,
    np: a.port || 1,
    nb: [],
    sea: [],
    pg: '',
  });
}

// 4. Variable-density jittered sampling over Natural Earth 50m landmasses (target >= 10,000 provinces)
const BASE_STEP = 3.5;
const stateSubCounters = new Map();

for (let row = 0; row * BASE_STEP + 32 < MAP_HEIGHT - 28; row++) {
  const baseY = 32 + row * BASE_STEP;
  for (let col = 0; col * BASE_STEP + 42 < MAP_WIDTH - 38; col++) {
    const baseX = 42 + col * BASE_STEP;
    const jx = (hashNum(`jx_${row}_${col}`) - 0.5) * 2.8;
    const jy = (hashNum(`jy_${row}_${col}`) - 0.5) * 2.8;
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
      const cb = countryBoxes[i];
      if (lon < cb.minLon || lon > cb.maxLon || lat < cb.minLat || lat > cb.maxLat) continue;
      if (geoContains(cb.feature, [lon, lat])) {
        matched = cb;
        break;
      }
    }
    if (!matched) continue;

    addAcceptedPoint(px, py, spacing);
    const owner = resolveOwner(matched.iso, lon, lat);
    const st = resolveRawStateKey(owner, lon, lat, matched.name);
    const subIdx = (stateSubCounters.get(st.key) || 0) + 1;
    stateSubCounters.set(st.key, subIdx);

    const pid = `p_${matched.iso}_${provinces.length}`;
    const r = hashNum(pid);
    const biome = inferBiome(lon, lat);
    const densityFactor = spacing <= 7 ? 1.25 : spacing <= 12 ? 1.0 : 0.72;

    provinces.push({
      id: pid,
      n: `${st.name} ${subIdx}`,
      th: `${st.name} #${subIdx}`,
      o: owner,
      rawStateKey: st.key,
      rawStateName: st.name,
      s: '',
      b: biome,
      x: Math.round(px * 10) / 10,
      y: Math.round(py * 10) / 10,
      lon: Math.round(lon * 100) / 100,
      lat: Math.round(lat * 100) / 100,
      vp: r > 0.94 ? 3 : r > 0.74 ? 2 : 1,
      ic: Math.max(1, Math.round((1 + r * 3) * densityFactor)),
      mp: Math.max(1, Math.round((1 + ((r * 7) % 1) * 3) * densityFactor)),
      oil:
        biome === 'desert' || ['RUS', 'USA', 'IRN', 'HEJ', 'IRQ', 'VEN', 'MEX'].includes(owner)
          ? Math.round(1 + r * 4)
          : Math.round(r * 2),
      fac: r > 0.92 ? 1 : 0,
      frt: 0,
      air: 0,
      cap: 0,
      tp: 0,
      np: 0,
      nb: [],
      sea: [],
      pg: '',
    });
  }
}

console.log(`Sampled ${provinces.length} total provinces across 54 nations.`);

// 5. Compute exact Voronoi polygons & Delaunay land adjacency graph
const coords = provinces.map((p) => [p.x, p.y]);
const delaunay = Delaunay.from(coords);
const voronoi = delaunay.voronoi([0, 0, MAP_WIDTH, MAP_HEIGHT]);

for (let i = 0; i < provinces.length; i++) {
  const poly = voronoi.cellPolygon(i);
  if (poly && poly.length >= 3) {
    const pts = [];
    for (let k = 0; k < poly.length - 1; k++) {
      pts.push(`${Math.round(poly[k][0] * 10) / 10},${Math.round(poly[k][1] * 10) / 10}`);
    }
    provinces[i].pg = pts.join(' ');
  }

  const a = provinces[i];
  const spA = getTargetSpacing(a.lon, a.lat);
  for (const j of delaunay.neighbors(i)) {
    if (j <= i) continue;
    const b = provinces[j];
    const spB = getTargetSpacing(b.lon, b.lat);
    const maxLandDist = Math.max(spA, spB) * 2.05;
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d <= maxLandDist) {
      a.nb.push(j);
      b.nb.push(i);
    }
  }
}

// 6. Consolidate raw Admin-1 divisions into clean strategic States (~700-1,100 States)
// Any micro Admin-1 bucket with < 4 provinces merges into its closest land-adjacent same-owner State!
const rawBuckets = new Map();
for (let i = 0; i < provinces.length; i++) {
  const p = provinces[i];
  let b = rawBuckets.get(p.rawStateKey);
  if (!b) {
    b = { key: p.rawStateKey, name: p.rawStateName, owner: p.o, indices: [], hasCap: false };
    rawBuckets.set(p.rawStateKey, b);
  }
  b.indices.push(i);
  if (p.cap === 1) b.hasCap = true;
}

// Count total states per owner so small nations don't merge away their only state
const ownerStateCount = new Map();
for (const b of rawBuckets.values()) {
  ownerStateCount.set(b.owner, (ownerStateCount.get(b.owner) || 0) + 1);
}

// Merge tiny (<5 provinces, non-capital) Admin-1 fragments into adjacent same-owner state
const provToBucket = new Array(provinces.length);
for (const b of rawBuckets.values()) {
  for (const idx of b.indices) provToBucket[idx] = b.key;
}

const sortedSmall = [...rawBuckets.values()]
  .filter((b) => b.indices.length < 5 && !b.hasCap)
  .sort((a, b) => a.indices.length - b.indices.length);

for (const small of sortedSmall) {
  if ((ownerStateCount.get(small.owner) || 0) <= 1) continue;
  const cur = rawBuckets.get(small.key);
  if (!cur || cur.indices.length === 0 || cur.indices.length >= 5) continue;

  // Find adjacent same-owner bucket with the most shared borders
  const adjScore = new Map();
  for (const idx of cur.indices) {
    for (const nbIdx of provinces[idx].nb) {
      const nbKey = provToBucket[nbIdx];
      if (nbKey === small.key) continue;
      const nbBucket = rawBuckets.get(nbKey);
      if (!nbBucket || nbBucket.owner !== cur.owner) continue;
      adjScore.set(nbKey, (adjScore.get(nbKey) || 0) + 1);
    }
  }
  let bestKey = null;
  let bestSc = 0;
  for (const [k, sc] of adjScore) {
    if (sc > bestSc) {
      bestSc = sc;
      bestKey = k;
    }
  }
  if (bestKey) {
    const target = rawBuckets.get(bestKey);
    for (const idx of cur.indices) {
      target.indices.push(idx);
      provToBucket[idx] = bestKey;
    }
    rawBuckets.delete(small.key);
    ownerStateCount.set(small.owner, (ownerStateCount.get(small.owner) || 1) - 1);
  }
}

// Also merge any oversized micro-fragment clusters (e.g. if total states > 1050, gently merge <7 province non-capital states)
if (rawBuckets.size > 1050) {
  const mediumSmall = [...rawBuckets.values()]
    .filter((b) => b.indices.length < 7 && !b.hasCap)
    .sort((a, b) => a.indices.length - b.indices.length);
  for (const small of mediumSmall) {
    if (rawBuckets.size <= 950) break;
    if ((ownerStateCount.get(small.owner) || 0) <= 2) continue;
    const cur = rawBuckets.get(small.key);
    if (!cur || cur.indices.length === 0 || cur.indices.length >= 7) continue;
    const adjScore = new Map();
    for (const idx of cur.indices) {
      for (const nbIdx of provinces[idx].nb) {
        const nbKey = provToBucket[nbIdx];
        if (nbKey === small.key) continue;
        const nbBucket = rawBuckets.get(nbKey);
        if (!nbBucket || nbBucket.owner !== cur.owner) continue;
        adjScore.set(nbKey, (adjScore.get(nbKey) || 0) + 1);
      }
    }
    let bestKey = null;
    let bestSc = 0;
    for (const [k, sc] of adjScore) {
      if (sc > bestSc) {
        bestSc = sc;
        bestKey = k;
      }
    }
    if (bestKey) {
      const target = rawBuckets.get(bestKey);
      for (const idx of cur.indices) {
        target.indices.push(idx);
        provToBucket[idx] = bestKey;
      }
      rawBuckets.delete(small.key);
      ownerStateCount.set(small.owner, (ownerStateCount.get(small.owner) || 1) - 1);
    }
  }
}

// Finalize clean State IDs & state-level starting buildings/stats
const states = [];
const usedStateIds = new Set();
for (const b of rawBuckets.values()) {
  if (b.indices.length === 0) continue;
  let sid = `st_${b.owner.toLowerCase()}_${sanitizeSlug(b.name)}`;
  let suffix = 2;
  while (usedStateIds.has(sid)) {
    sid = `st_${b.owner.toLowerCase()}_${sanitizeSlug(b.name)}_${suffix++}`;
  }
  usedStateIds.add(sid);

  let sumX = 0, sumY = 0, sumVp = 0, sumIc = 0, sumMp = 0, sumOil = 0;
  let hasCap = false;
  let capitalProvId = null;
  let coastalCount = 0;
  for (const idx of b.indices) {
    const p = provinces[idx];
    p.s = sid;
    sumX += p.x;
    sumY += p.y;
    sumVp += p.vp;
    sumIc += p.ic;
    sumMp += p.mp;
    sumOil += p.oil;
    if (p.cap === 1) {
      hasCap = true;
      capitalProvId = p.id;
    }
    if (p.np > 0 || p.tp === 1) coastalCount++;
  }
  const n = b.indices.length;
  const cx = Math.round((sumX / n) * 10) / 10;
  const cy = Math.round((sumY / n) * 10) / 10;
  const r = hashNum(sid);

  // Calibrate realistic HOI4-style starting State buildings so total national economy stays balanced with 1935 stats!
  const civ = hasCap ? 4 : sumIc >= 22 ? 2 : r > 0.62 ? 1 : 0;
  const mil = hasCap ? 3 : sumIc >= 24 ? 1 : r > 0.78 ? 1 : 0;
  const infra = hasCap ? 4 : sumIc >= 20 ? 3 : sumIc >= 10 ? 2 : 1;
  const air = hasCap ? 3 : sumVp >= 14 ? 2 : r > 0.84 ? 1 : 0;
  const aa = hasCap ? 2 : r > 0.88 ? 1 : 0;
  const ref = sumOil >= 28 ? 1 : 0;

  states.push({
    id: sid,
    n: b.name,
    th: b.name,
    o: b.owner,
    x: cx,
    y: cy,
    vp: sumVp,
    civ,
    mil,
    inf: infra,
    air,
    aa,
    ref,
    cap: hasCap ? 1 : 0,
    capId: capitalProvId,
    p: b.indices,
    coast: coastalCount > 0 ? 1 : 0,
  });
}

// 7. Key trans-oceanic sea lanes connecting major capitals, treaty ports & hubs
const SEA_PAIRS = [
  ['london', 'paris'], ['london', 'antwerp'], ['london', 'oslo'], ['london', 'ottawa'], ['london', 'tp_new_york'],
  ['lisbon', 'tp_rio'], ['tp_gibraltar', 'anc_gibraltar'], ['tp_gibraltar', 'tp_marseille'], ['tp_marseille', 'rome'],
  ['rome', 'athens'], ['athens', 'constantinople'], ['constantinople', 'tp_sevastopol'], ['tp_alexandria', 'athens'],
  ['tp_suez', 'tp_aden'], ['tp_aden', 'tp_bombay'], ['tp_bombay', 'anc_sri_lanka'], ['anc_sri_lanka', 'tp_singapore'],
  ['tp_singapore', 'malacca'], ['tp_singapore', 'tp_saigon'], ['tp_saigon', 'tp_hong_kong'], ['tp_hong_kong', 'tp_shanghai'],
  ['tp_shanghai', 'tokyo'], ['tokyo', 'tp_busan'], ['tokyo', 'tp_vladivostok'], ['tokyo', 'anc_taiwan'],
  ['tokyo', 'tp_sydney'], ['tokyo', 'tp_san_francisco'], ['bangkok', 'tp_saigon'], ['bangkok', 'malacca'],
  ['tp_singapore', 'anc_java'], ['anc_java', 'tp_sydney'], ['tp_sydney', 'wellington'], ['tp_hong_kong', 'anc_luzon'],
  ['delhi', 'jeddah'], ['tp_bombay', 'tp_bandar_abbas'], ['tp_bombay', 'cape_town'], ['cape_town', 'buenos_aires'],
  ['washington', 'anc_cuba'], ['anc_cuba', 'santo_domingo'], ['santo_domingo', 'caracas'], ['panama_city', 'tp_san_francisco'],
  ['tp_kiel', 'oslo'], ['tp_danzig', 'stockholm'], ['stockholm', 'helsinki'], ['helsinki', 'petrograd'],
];
const idxById = new Map(provinces.map((p, idx) => [p.id, idx]));
for (const [uId, vId] of SEA_PAIRS) {
  const ui = idxById.get(uId);
  const vi = idxById.get(vId);
  if (ui !== undefined && vi !== undefined && ui !== vi) {
    if (!provinces[ui].sea.includes(vi)) provinces[ui].sea.push(vi);
    if (!provinces[vi].sea.includes(ui)) provinces[vi].sea.push(ui);
    if (provinces[ui].np === 0) provinces[ui].np = 1;
    if (provinces[vi].np === 0) provinces[vi].np = 1;
  }
}

// 8. Connected Components Bridging: ensure EVERY province & island cluster is reachable (componentCount === 1)
function computeConnectedComponents() {
  const visited = new Uint8Array(provinces.length);
  const comps = [];
  for (let start = 0; start < provinces.length; start++) {
    if (visited[start]) continue;
    const comp = [];
    const queue = [start];
    visited[start] = 1;
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      comp.push(cur);
      const p = provinces[cur];
      for (let k = 0; k < p.nb.length; k++) {
        const nxt = p.nb[k];
        if (!visited[nxt]) {
          visited[nxt] = 1;
          queue.push(nxt);
        }
      }
      for (let k = 0; k < p.sea.length; k++) {
        const nxt = p.sea[k];
        if (!visited[nxt]) {
          visited[nxt] = 1;
          queue.push(nxt);
        }
      }
    }
    comps.push(comp);
  }
  comps.sort((a, b) => b.length - a.length);
  return comps;
}

let components = computeConnectedComponents();
let bridgedLinks = 0;
while (components.length > 1) {
  const mainComp = components[0];
  for (let c = 1; c < components.length; c++) {
    const islandComp = components[c];
    let bestU = -1;
    let bestV = -1;
    let bestDistSq = Infinity;
    for (let iu = 0; iu < islandComp.length; iu++) {
      const u = islandComp[iu];
      const pu = provinces[u];
      for (let iv = 0; iv < mainComp.length; iv++) {
        const v = mainComp[iv];
        if (u === v) continue;
        const pv = provinces[v];
        const dx = pu.x - pv.x;
        const dy = pu.y - pv.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestU = u;
          bestV = v;
        }
      }
    }
    if (bestU !== -1 && bestV !== -1) {
      if (!provinces[bestU].sea.includes(bestV)) provinces[bestU].sea.push(bestV);
      if (!provinces[bestV].sea.includes(bestU)) provinces[bestV].sea.push(bestU);
      if (provinces[bestU].np === 0) provinces[bestU].np = 1;
      if (provinces[bestV].np === 0) provinces[bestV].np = 1;
      bridgedLinks++;
    }
  }
  components = computeConnectedComponents();
}

if (components.length !== 1) {
  throw new Error(`Expected 1 connected component, got ${components.length}`);
}

// 9. Pre-extract exact State Borders SVG path (shared edges between distinct states)
// and emit compact quantized world data!
const stateIndexById = new Map(states.map((st, idx) => [st.id, idx]));
const stateBorderSegments = [];
const edgeOwners = new Map();
for (let i = 0; i < provinces.length; i++) {
  const pg = provinces[i].pg;
  if (!pg) continue;
  const verts = pg.split(' ');
  const n = verts.length;
  if (n < 3) continue;
  for (let k = 0; k < n; k++) {
    const v1 = verts[k];
    const v2 = verts[(k + 1) % n];
    const key = v1 < v2 ? `${v1}|${v2}` : `${v2}|${v1}`;
    const existing = edgeOwners.get(key);
    if (existing !== undefined) {
      if (provinces[existing].s !== provinces[i].s) {
        const [x1, y1] = v1.split(',');
        const [x2, y2] = v2.split(',');
        stateBorderSegments.push(`M${x1} ${y1}L${x2} ${y2}`);
      }
    } else {
      edgeOwners.set(key, i);
    }
  }
}

// Compact tuple encoding for generatedProvinces.json (keeps 10,000+ provinces super fast & lean!)
// Palette-encode owners & biomes to cut JSON size in half
const ownerPalette = [...new Set(provinces.map((p) => p.o))].sort();
const ownerPaletteIdx = new Map(ownerPalette.map((o, i) => [o, i]));
const biomePalette = ['plains', 'urban', 'desert', 'steppe', 'mountain', 'jungle', 'snow'];
const biomePaletteIdx = new Map(biomePalette.map((b, i) => [b, i]));

// Compact province tuple:
// [0:id, 1:name, 2:ownerIdx, 3:stateIdx, 4:biomeIdx, 5:x10, 6:y10, 7:lon100, 8:lat100,
//  9:vp, 10:ic, 11:mp, 12:oil, 13:fac, 14:frt, 15:flags(cap|air|tp), 16:np, 17:nbIdx[], 18:seaIdx[], 19:pgDelta]
const compactProvinces = provinces.map((p) => {
  const flags = (p.cap ? 1 : 0) | (p.air ? 2 : 0) | (p.tp ? 4 : 0);
  // Quantize polygon vertices to integer 0.5px steps ("x y ...") for ultra-compact crisp storage
  const rawPts = p.pg ? p.pg.split(' ') : [];
  const qPts = [];
  for (let k = 0; k < rawPts.length; k++) {
    const [xs, ys] = rawPts[k].split(',');
    qPts.push(`${Math.round(parseFloat(xs) * 2)},${Math.round(parseFloat(ys) * 2)}`);
  }
  return [
    p.id,
    p.n,
    ownerPaletteIdx.get(p.o),
    stateIndexById.get(p.s),
    biomePaletteIdx.get(p.b) ?? 0,
    Math.round(p.x * 10),
    Math.round(p.y * 10),
    Math.round(p.lon * 100),
    Math.round(p.lat * 100),
    p.vp,
    p.ic,
    p.mp,
    p.oil,
    p.fac,
    p.frt,
    flags,
    p.np,
    p.nb,
    p.sea,
    qPts.join(' '),
  ];
});

// Compact state tuple:
// [0:id, 1:name, 2:ownerIdx, 3:x10, 4:y10, 5:vp, 6:civ, 7:mil, 8:inf, 9:air, 10:aa, 11:ref, 12:flags(cap|coast), 13:capId, 14:provIndices[]]
const compactStates = states.map((s) => [
  s.id,
  s.n,
  ownerPaletteIdx.get(s.o),
  Math.round(s.x * 10),
  Math.round(s.y * 10),
  s.vp,
  s.civ,
  s.mil,
  s.inf,
  s.air,
  s.aa,
  s.ref,
  (s.cap ? 1 : 0) | (s.coast ? 2 : 0),
  s.capId,
  s.p,
]);

const worldPayload = {
  v: 3,
  owners: ownerPalette,
  biomes: biomePalette,
  states: compactStates,
  provinces: compactProvinces,
};

const outPath = path.join(ROOT, 'src/data/generatedProvinces.json');
fs.writeFileSync(outPath, JSON.stringify(worldPayload));

// 10. Build-time Coastline, Graticule & Bold State Borders SVG Bake
function perpDistSq(p, a, b) {
  let dx = b[0] - a[0];
  let dy = b[1] - a[1];
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
    if (t > 1) a = b;
    else if (t > 0) a = [a[0] + dx * t, a[1] + dy * t];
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
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i]);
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

const landmassSvgPath = simplifySvgPolylinePath(rawLandmassSvgPath, 0.55, 2.5);
const graticuleSvgPath = simplifySvgPolylinePath(rawGraticuleSvgPath, 0.9, 0);
const stateBordersSvgPath = stateBorderSegments.join('');

const bakedGeoPath = path.join(ROOT, 'src/data/bakedGeoPaths.json');
fs.writeFileSync(
  bakedGeoPath,
  JSON.stringify({ landmassSvgPath, graticuleSvgPath, stateBordersSvgPath })
);

// 11. Auto-generate static src/data/worldStats.ts (zero imports of generatedProvinces.json or worldMap.ts)
const factionCountsMap = new Map();
const factionStateCountsMap = new Map();
for (const p of provinces) {
  factionCountsMap.set(p.o, (factionCountsMap.get(p.o) || 0) + 1);
}
for (const s of states) {
  factionStateCountsMap.set(s.o, (factionStateCountsMap.get(s.o) || 0) + 1);
}
const sortedFactions = [...factionCountsMap.keys()].sort();
const countsLines = sortedFactions.map((fid) => `  ${fid}: ${factionCountsMap.get(fid)},`).join('\n');
const stateCountsLines = sortedFactions.map((fid) => `  ${fid}: ${factionStateCountsMap.get(fid) || 0},`).join('\n');

const worldStatsContent = `// Auto-generated by scripts/generateProvinces.mjs — DO NOT EDIT MANUALLY.
// Static world metadata with ZERO imports of generatedProvinces.json or worldMap.ts.

export const PROVINCE_COUNT: number = ${provinces.length};
export const STATE_COUNT: number = ${states.length};
export const TOTAL_NATIONS: number = ${sortedFactions.length};
export const FACTION_PROVINCE_COUNTS: Record<string, number> = {
${countsLines}
};
export const FACTION_STATE_COUNTS: Record<string, number> = {
${stateCountsLines}
};
`;
const worldStatsPath = path.join(ROOT, 'src/data/worldStats.ts');
fs.writeFileSync(worldStatsPath, worldStatsContent, 'utf8');

const euCount = provinces.filter((p) => p.lon >= -11 && p.lon <= 31 && p.lat >= 35.5 && p.lat <= 60.5).length;
const sibCount = provinces.filter((p) => p.lon > 58 && p.lat > 48).length;
const tpCount = provinces.filter((p) => p.tp === 1).length;
const sizeMB = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);
const bakedKB = (fs.statSync(bakedGeoPath).size / 1024).toFixed(1);
console.log(
  `Generated ${provinces.length} variable-density provinces in ${states.length} administrative states across ${sortedFactions.length} nations`
);
console.log(
  `  Europe Heartland: ${euCount}, Siberia: ${sibCount}, Treaty Ports: ${tpCount}, Bridged Sea Links: ${bridgedLinks}, Components: ${components.length}`
);
console.log(`  Output: generatedProvinces.json = ${sizeMB} MB, bakedGeoPaths.json = ${bakedKB} KB`);
