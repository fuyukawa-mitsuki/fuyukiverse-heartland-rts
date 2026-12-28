import { geoGraticule10, geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countries50m from 'world-atlas/countries-50m.json';
import { BLOCS, FACTIONS } from './factions';
import { PROVINCE_BY_ID, WORLD_PROVINCES } from './worldMap';
import { StrategicState } from '../engine/strategic/types';

export const MAP_WIDTH = 3200;
export const MAP_HEIGHT = 1640;

const topology = countries50m as unknown as Topology<{ countries: GeometryCollection }>;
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

/**
 * Renders the High-Definition 3200x1640 Natural Earth 50m cartographic world map
 * with all 1,100+ provinces tessellated cleanly inside exact 50m coastlines.
 */
export function renderHDWorldMapToCanvas(
  canvas: HTMLCanvasElement,
  state: StrategicState,
  mapMode: 'political' | 'bloc' | 'resource',
  selectedProvinceId: string | null,
  reachableIds: Set<string>
): void {
  if (canvas.width !== MAP_WIDTH || canvas.height !== MAP_HEIGHT) {
    canvas.width = MAP_WIDTH;
    canvas.height = MAP_HEIGHT;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const path = geoPath(WORLD_PROJECTION, ctx);

  // 1. Archival Swiss Ocean
  ctx.fillStyle = '#DCE3EB';
  ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

  // 2. 10° Lat/Lon Graticule Hairlines
  ctx.beginPath();
  path(geoGraticule10());
  ctx.strokeStyle = 'rgba(17, 24, 39, 0.10)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 3. Clip to exact Natural Earth 50m landmasses and paint all 1,100+ province hex cells
  ctx.save();
  ctx.beginPath();
  path(playableCollection);
  ctx.clip();

  // Neutral land base under any tiny coastal slivers
  ctx.fillStyle = '#E5E1D8';
  ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

  const hexR = 21;
  const cos6 = [0, 1, 2, 3, 4, 5].map((i) => Math.cos((Math.PI / 3) * i - Math.PI / 6) * hexR);
  const sin6 = [0, 1, 2, 3, 4, 5].map((i) => Math.sin((Math.PI / 3) * i - Math.PI / 6) * hexR);

  for (const tpl of WORLD_PROVINCES) {
    const prov = state.provinces[tpl.id];
    if (!prov) continue;

    let fill = '#E5E1D8';
    if (mapMode === 'political') {
      fill = FACTIONS[prov.owner]?.color ?? '#94A3B8';
    } else if (mapMode === 'bloc') {
      const blocId = state.factions[prov.owner]?.blocId ?? 'NON_ALIGNED';
      fill = BLOCS[blocId].color;
    } else {
      const score = prov.baseIndustry + prov.baseOil * 1.4;
      fill = score >= 14 ? '#D92B2B' : score >= 9 ? '#1B3B6F' : '#8A867C';
    }

    ctx.beginPath();
    ctx.moveTo(tpl.x + cos6[0], tpl.y + sin6[0]);
    for (let i = 1; i < 6; i++) {
      ctx.lineTo(tpl.x + cos6[i], tpl.y + sin6[i]);
    }
    ctx.closePath();

    const isSel = tpl.id === selectedProvinceId;
    const isReach = reachableIds.has(tpl.id);
    ctx.globalAlpha = isSel ? 0.98 : isReach ? 0.92 : 0.74;
    ctx.fillStyle = fill;
    ctx.fill();

    // Crisp internal province border hairline
    ctx.globalAlpha = 1;
    ctx.strokeStyle = isSel ? '#D92B2B' : isReach ? '#1B3B6F' : 'rgba(17, 17, 17, 0.24)';
    ctx.lineWidth = isSel ? 3.5 : isReach ? 2.6 : 0.65;
    ctx.stroke();
  }

  ctx.restore();

  // 4. Crisp Natural Earth 50m coastlines & national country outlines on top
  ctx.beginPath();
  path(playableCollection);
  ctx.strokeStyle = 'rgba(17, 17, 17, 0.62)';
  ctx.lineWidth = 1.05;
  ctx.stroke();

  // 5. Highlight selected province & capital squares
  for (const tpl of WORLD_PROVINCES) {
    if (!tpl.isCapital && tpl.id !== selectedProvinceId) continue;
    const isSel = tpl.id === selectedProvinceId;
    const s = tpl.isCapital ? 7 : 5;
    ctx.fillStyle = tpl.isCapital ? '#111111' : '#FAFAF7';
    ctx.fillRect(tpl.x - s, tpl.y - s, s * 2, s * 2);
    if (tpl.isCapital) {
      ctx.fillStyle = '#D92B2B';
      ctx.fillRect(tpl.x - 3, tpl.y - 3, 6, 6);
    }
    if (isSel) {
      ctx.strokeStyle = '#D92B2B';
      ctx.lineWidth = 3;
      ctx.strokeRect(tpl.x - s - 5, tpl.y - s - 5, (s + 5) * 2, (s + 5) * 2);
    }
  }

  // 6. Sea lane lines for selected province only (keeps 1,100+ map crystal clear)
  if (selectedProvinceId) {
    const selTpl = PROVINCE_BY_ID.get(selectedProvinceId);
    if (selTpl) {
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = '#1B3B6F';
      ctx.lineWidth = 2;
      for (const sid of selTpl.seaLinks) {
        const to = PROVINCE_BY_ID.get(sid);
        if (!to || Math.abs(selTpl.x - to.x) > 1900) continue;
        ctx.beginPath();
        ctx.moveTo(selTpl.x, selTpl.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 7. Outer Swiss cartographic neatline
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 16, MAP_WIDTH - 40, MAP_HEIGHT - 32);
}
