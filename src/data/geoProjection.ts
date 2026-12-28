import { geoGraticule10, geoNaturalEarth1, geoPath, geoCentroid } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countries50m from 'world-atlas/countries-50m.json';
import { BLOCS, FACTIONS } from './factions';
import { WORLD_PROVINCES } from './worldMap';
import { StrategicState } from '../engine/strategic/types';

export const MAP_WIDTH = 3200;
export const MAP_HEIGHT = 1640;

const topology = countries50m as unknown as Topology<{ countries: GeometryCollection }>;
const rawCollection = feature(topology, topology.objects.countries);

// Filter out Antarctica (ISO 010) so the playable 1935 globe maximizes detail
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

export function projectLonLat(lon: number, lat: number): { x: number; y: number } {
  const pt = WORLD_PROJECTION([lon, lat]);
  return pt ? { x: pt[0], y: pt[1] } : { x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 };
}

/**
 * Maps ISO 3166-1 numeric codes from Natural Earth 50m to the primary FuyukiVerse 1935 province.
 * Any unlisted country cleanly resolves to its geographically nearest FuyukiVerse province.
 */
const ISO_TO_PROVINCE: Record<string, string> = {
  '826': 'london', // UK
  '372': 'london', // Ireland
  '250': 'paris', // France
  '276': 'berlin', // Germany
  '040': 'munich', // Austria
  '756': 'munich', // Switzerland
  '056': 'benelux', // Belgium
  '528': 'benelux', // Netherlands
  '442': 'benelux', // Luxembourg
  '724': 'madrid', // Spain
  '620': 'madrid', // Portugal
  '380': 'rome', // Italy
  '616': 'warsaw', // Poland
  '203': 'munich', // Czechia
  '703': 'warsaw', // Slovakia
  '348': 'balkans', // Hungary
  '642': 'balkans', // Romania
  '100': 'balkans', // Bulgaria
  '688': 'balkans', // Serbia
  '191': 'balkans', // Croatia
  '070': 'balkans', // Bosnia
  '705': 'milan', // Slovenia
  '300': 'greece', // Greece
  '578': 'norway', // Norway
  '752': 'norway', // Sweden
  '208': 'norway', // Denmark
  '246': 'finland', // Finland
  '643': 'moscow', // Russia
  '804': 'ukraine', // Ukraine
  '112': 'warsaw', // Belarus
  '398': 'kazakh_steppe', // Kazakhstan
  '860': 'kazakh_steppe', // Uzbekistan
  '795': 'kazakh_steppe', // Turkmenistan
  '792': 'anatolia', // Turkey
  '376': 'palestine', // Israel / Palestine
  '275': 'palestine', // Palestine
  '400': 'palestine', // Jordan
  '760': 'palestine', // Syria
  '422': 'palestine', // Lebanon
  '368': 'mesopotamia', // Iraq
  '364': 'persia', // Iran
  '004': 'afghanistan', // Afghanistan
  '682': 'arabia', // Saudi Arabia (Hejaz & Nejd)
  '887': 'arabia', // Yemen
  '512': 'arabia', // Oman
  '504': 'morocco', // Morocco
  '012': 'algiers', // Algeria
  '788': 'algiers', // Tunisia
  '434': 'libya', // Libya
  '818': 'cairo', // Egypt
  '729': 'cairo', // Sudan
  '231': 'ethiopia', // Ethiopia
  '706': 'ethiopia', // Somalia
  '232': 'ethiopia', // Eritrea
  '710': 'south_africa', // South Africa
  '516': 'south_africa', // Namibia
  '072': 'south_africa', // Botswana
  '356': 'india_west', // India
  '586': 'india_west', // Pakistan
  '050': 'burma', // Bangladesh
  '104': 'burma', // Myanmar
  '764': 'siam', // Thailand / Siam
  '458': 'siam', // Malaysia
  '116': 'siam', // Cambodia
  '418': 'siam', // Laos
  '704': 'canton', // Vietnam
  '496': 'ulaanbaatar', // Mongolia
  '156': 'nanjing', // China
  '158': 'formosa', // Taiwan / Formosa
  '408': 'manchuria', // North Korea
  '410': 'manchuria', // South Korea
  '392': 'hiroshima', // Japan
  '036': 'australia', // Australia
  '554': 'australia', // New Zealand
  '840': 'washington', // United States
  '124': 'canada_east', // Canada
  '484': 'texas', // Mexico
  '076': 'brazil', // Brazil
};

interface CachedGeoCountry {
  isoId: string;
  provinceId: string;
  feature: (typeof PLAYABLE_FEATURES)[number];
}

// Precompute nearest province for every Natural Earth 50m country once
const CACHED_COUNTRIES: CachedGeoCountry[] = PLAYABLE_FEATURES.map((f) => {
  const isoId = String(f.id ?? '');
  if (ISO_TO_PROVINCE[isoId]) {
    return { isoId, provinceId: ISO_TO_PROVINCE[isoId], feature: f };
  }
  const [clon, clat] = geoCentroid(f);
  let nearestId = WORLD_PROVINCES[0].id;
  let bestDist = Infinity;
  for (const p of WORLD_PROVINCES) {
    const d = Math.hypot(p.lon - clon, p.lat - clat);
    if (d < bestDist) {
      bestDist = d;
      nearestId = p.id;
    }
  }
  return { isoId, provinceId: nearestId, feature: f };
});

export function getProjectedProvincePositions(): Map<string, { x: number; y: number }> {
  const map = new Map<string, { x: number; y: number }>();
  for (const p of WORLD_PROVINCES) {
    map.set(p.id, projectLonLat(p.lon, p.lat));
  }
  return map;
}

/**
 * Renders the High-Definition 3200x1640 Natural Earth 50m cartographic world map
 * onto a Canvas2D in Swiss Editorial Cartographic style.
 */
export function renderHDWorldMapToCanvas(
  canvas: HTMLCanvasElement,
  state: StrategicState,
  mapMode: 'political' | 'bloc' | 'resource',
  selectedProvinceId: string | null
): void {
  if (canvas.width !== MAP_WIDTH || canvas.height !== MAP_HEIGHT) {
    canvas.width = MAP_WIDTH;
    canvas.height = MAP_HEIGHT;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const path = geoPath(WORLD_PROJECTION, ctx);

  // 1. Swiss Cartographic Archival Ocean Background
  ctx.fillStyle = '#DCE3EB';
  ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

  // 2. Crisp 10° Lat/Lon Graticule Hairlines
  ctx.beginPath();
  path(geoGraticule10());
  ctx.strokeStyle = 'rgba(17, 24, 39, 0.10)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 3. Natural Earth 50m Country Polygons filled by FuyukiVerse 1935 control
  for (const item of CACHED_COUNTRIES) {
    const prov = state.provinces[item.provinceId];
    let fill = '#E5E1D8';

    if (prov) {
      if (mapMode === 'political') {
        fill = FACTIONS[prov.owner].color;
      } else if (mapMode === 'bloc') {
        const blocId = state.factions[prov.owner].blocId;
        fill = BLOCS[blocId].color;
      } else {
        const score = prov.baseIndustry + prov.baseOil * 1.4;
        fill = score >= 32 ? '#D92B2B' : score >= 22 ? '#1B3B6F' : '#8A867C';
      }
    }

    ctx.beginPath();
    path(item.feature);
    ctx.save();
    ctx.globalAlpha = item.provinceId === selectedProvinceId ? 0.92 : 0.72;
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();

    // Crisp hairline borders & coastlines
    ctx.strokeStyle = item.provinceId === selectedProvinceId ? '#111111' : 'rgba(17, 17, 17, 0.52)';
    ctx.lineWidth = item.provinceId === selectedProvinceId ? 2.4 : 0.95;
    ctx.stroke();
  }

  // 4. Outer cartographic neatline border
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 16, MAP_WIDTH - 40, MAP_HEIGHT - 32);
}
