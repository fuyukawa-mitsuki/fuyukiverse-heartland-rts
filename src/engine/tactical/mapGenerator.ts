import { BiomeType } from '../../data/worldMap';
import { Point2D } from './isoMath';
import {
  TacticalBridge,
  TacticalMapPresetKind,
  TacticalMapSize,
  TerritorySector,
  TileKind,
  VictoryPoint,
} from './tacticalTypes';

export const TILE_KINDS: readonly TileKind[] = [
  'ground',
  'road',
  'water',
  'river_ford',
  'bridge',
  'rock',
  'forest',
  'ruins',
  'sandbags',
  'trench',
  'resource_node',
] as const;

export const TILE_TO_CODE: Record<TileKind, number> = {
  ground: 0,
  road: 1,
  water: 2,
  river_ford: 3,
  bridge: 4,
  rock: 5,
  forest: 6,
  ruins: 7,
  sandbags: 8,
  trench: 9,
  resource_node: 10,
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GeneratedBattleMap {
  width: number;
  height: number;
  tiles: TileKind[];
  tileCodes: Uint8Array;
  victoryPoints: VictoryPoint[];
  resourceNodes: { gx: number; gy: number }[];
  resourceSectors: TerritorySector[];
  bridges: TacticalBridge[];
  spawnZones: Point2D[];
}

export function isBridgeMapPreset(preset: TacticalMapPresetKind): boolean {
  return (
    preset === 'bridge_viaduct' ||
    preset === 'bridge_twin_spans' ||
    preset === 'strait_causeway' ||
    preset === 'river_crossing'
  );
}

/**
 * Computes balanced HQ spawn zones for 2..8 players.
 * Even indices (0, 2, 4, 6) favor the SW half; odd indices (1, 3, 5, 7) favor the NE half
 * so both Team battles (SW vs NE across rivers/bridges) and 8-player FFA feel balanced!
 */
export function computeSpawnZones(width: number, height: number, slotCount: number): Point2D[] {
  const clampedCount = Math.max(2, Math.min(8, Math.round(slotCount)));
  if (width === 40 && height === 40 && clampedCount === 2) {
    return [
      { x: 6, y: 33 },
      { x: 33, y: 6 },
    ];
  }

  const m = Math.max(6, Math.round(width * 0.11));
  const hiX = width - 1 - m;
  const hiY = height - 1 - m;
  const q1 = Math.round(width * 0.28);
  const q3 = Math.round(width * 0.72);
  const mid = Math.round(width * 0.5);

  // Ordered so pairs (0,1), (2,3), (4,5), (6,7) sit on opposite banks of the NW->SE diagonal river
  const templates: Point2D[] = [
    { x: m, y: hiY },       // 0: SW corner (SW bank)
    { x: hiX, y: m },       // 1: NE corner (NE bank)
    { x: m, y: mid },       // 2: West flank (SW bank)
    { x: hiX, y: mid },     // 3: East flank (NE bank)
    { x: mid, y: hiY },     // 4: South flank (SW bank)
    { x: mid, y: m },       // 5: North flank (NE bank)
    { x: q1, y: hiY - Math.round(m * 0.35) }, // 6: SSW bank
    { x: q3, y: m + Math.round(m * 0.35) },   // 7: NNE bank
  ];

  return templates.slice(0, clampedCount).map((pt) => ({
    x: Math.max(5, Math.min(width - 6, pt.x)),
    y: Math.max(5, Math.min(height - 6, pt.y)),
  }));
}

export function generateIsometricMap(
  biome: BiomeType,
  seed: number,
  mapPreset: TacticalMapPresetKind = 'standard',
  mapSize: TacticalMapSize = 40,
  slotCount = 2
): GeneratedBattleMap {
  const width = mapSize;
  const height = mapSize;
  const total = width * height;
  const tileCodes = new Uint8Array(total);
  const tiles: TileKind[] = new Array<TileKind>(total).fill('ground');
  const rng = mulberry32(seed || 1935);

  const getTile = (x: number, y: number): TileKind => {
    if (x < 0 || x >= width || y < 0 || y >= height) return 'rock';
    return tiles[y * width + x];
  };

  const setTile = (x: number, y: number, kind: TileKind) => {
    if (x >= 0 && x < width && y >= 0 && y < height) {
      const idx = y * width + x;
      tiles[idx] = kind;
      tileCodes[idx] = TILE_TO_CODE[kind];
    }
  };

  const spawnZones = computeSpawnZones(width, height, slotCount);
  const baseRadius = width <= 40 ? 7 : Math.max(9, Math.min(18, Math.round(width * 0.08)));

  const inBaseZone = (x: number, y: number): boolean => {
    if (width === 40 && spawnZones.length === 2) {
      return (x <= 12 && y >= 27) || (x >= 27 && y <= 12);
    }
    for (let i = 0; i < spawnZones.length; i++) {
      const sp = spawnZones[i];
      if (Math.abs(x - sp.x) <= baseRadius && Math.abs(y - sp.y) <= baseRadius) {
        return true;
      }
    }
    return false;
  };

  // 1. Scatter biome obstacles & tactical cover across ALL 7 biomes
  //    On large maps (128..512), use clustered micro-patches so terrain looks natural and fast.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (inBaseZone(x, y)) continue;
      const r = rng();
      if (biome === 'mountain') {
        if (r < 0.11) setTile(x, y, 'rock');
        else if (r < 0.15) setTile(x, y, 'trench');
        else if (r < 0.18) setTile(x, y, 'sandbags');
      } else if (biome === 'urban') {
        if (r < 0.10) setTile(x, y, 'ruins');
        else if (r < 0.14) setTile(x, y, 'sandbags');
      } else if (biome === 'jungle') {
        if (r < 0.14) setTile(x, y, 'forest');
        else if (r < 0.17) setTile(x, y, 'trench');
      } else if (biome === 'plains') {
        if (r < 0.055) setTile(x, y, 'forest');
        else if (r < 0.085) setTile(x, y, 'sandbags');
        else if (r < 0.105) setTile(x, y, 'trench');
      } else if (biome === 'snow') {
        if (r < 0.055) setTile(x, y, 'rock');
        else if (r < 0.105) setTile(x, y, 'forest');
        else if (r < 0.135) setTile(x, y, 'trench');
      } else if (biome === 'desert') {
        if (r < 0.048) setTile(x, y, 'rock');
        else if (r < 0.085) setTile(x, y, 'ruins');
        else if (r < 0.115) setTile(x, y, 'sandbags');
      } else if (biome === 'steppe') {
        if (r < 0.038) setTile(x, y, 'rock');
        else if (r < 0.08) setTile(x, y, 'trench');
        else if (r < 0.105) setTile(x, y, 'sandbags');
      }
    }
  }

  // 2. Apply Map Preset macro-geography
  const scale = width / 40;
  const bridges: TacticalBridge[] = [];

  if (mapPreset === 'urban_fortress') {
    const pad = Math.round(6 * scale);
    const blockStep = Math.max(5, Math.round(6 * Math.min(2, scale)));
    for (let y = pad; y < height - pad; y++) {
      for (let x = pad; x < width - pad; x++) {
        if (inBaseZone(x, y)) continue;
        if ((x % blockStep === 0 || y % blockStep === 0) && rng() < 0.72) {
          setTile(x, y, 'road');
        } else if (x % blockStep === 2 && y % blockStep === 2) {
          setTile(x, y, 'ruins');
        } else if ((x % blockStep === 1 || y % blockStep === 1) && rng() < 0.22) {
          setTile(x, y, 'sandbags');
        }
      }
    }
  } else if (mapPreset === 'open_steppe') {
    for (let i = 0; i < total; i++) {
      if (tiles[i] === 'rock' && rng() < 0.78) {
        tiles[i] = 'ground';
        tileCodes[i] = 0;
      }
    }
    const arcLen = Math.round(3 * Math.min(4, scale));
    const c1x = Math.round(16 * scale);
    const c1y = Math.round(24 * scale);
    const c2x = Math.round(23 * scale);
    const c2y = Math.round(15 * scale);
    for (let i = -arcLen; i <= arcLen; i++) {
      setTile(c1x + i, c1y - i, 'trench');
      setTile(c2x + i, c2y - i, 'trench');
    }
  } else if (mapPreset === 'mountain_pass') {
    const p1 = Math.round(width * 0.275);
    const p2 = Math.round(width * 0.5);
    const p3 = Math.round(width * 0.725);
    const passHalf = Math.max(2, Math.round(2.5 * Math.min(3, scale)));
    const ridgeHalf = Math.max(1, Math.round(scale * 0.9));
    for (let i = 2; i < width - 2; i++) {
      if (inBaseZone(i, i)) continue;
      const inPass =
        Math.abs(i - p1) <= passHalf ||
        Math.abs(i - p2) <= passHalf ||
        Math.abs(i - p3) <= passHalf;
      if (!inPass) {
        for (let r = -ridgeHalf; r <= ridgeHalf; r++) {
          setTile(i + r, i, 'rock');
          setTile(i, i + r, 'rock');
        }
      } else {
        setTile(i - 2, i + 2, 'trench');
        setTile(i + 2, i - 2, 'sandbags');
      }
    }
  }

  // 3. Carve main highways connecting bases through the central theater
  const drawRoadLine = (x0: number, y0: number, x1: number, y1: number, halfWidth = 1) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let s = 0; s <= steps; s++) {
      const rx = Math.round(x0 + ((x1 - x0) * s) / steps);
      const ry = Math.round(y0 + ((y1 - y0) * s) / steps);
      for (let dy = -halfWidth; dy <= halfWidth; dy++) {
        for (let dx = -halfWidth; dx <= halfWidth; dx++) {
          if (Math.abs(dx) + Math.abs(dy) <= halfWidth) {
            setTile(rx + dx, ry + dy, 'road');
          }
        }
      }
    }
  };

  if (width === 40 && spawnZones.length === 2) {
    for (let i = 4; i < 36; i++) {
      const rx = i;
      const ry = 39 - i;
      setTile(rx, ry, 'road');
      setTile(rx + 1, ry, 'road');
      setTile(rx, ry - 1, 'road');
    }
    if (!isBridgeMapPreset(mapPreset)) {
      for (let i = 6; i < 34; i++) {
        setTile(i, i, 'road');
      }
    }
  } else {
    const midX = Math.floor(width / 2);
    const midY = Math.floor(height / 2);
    for (const sp of spawnZones) {
      drawRoadLine(sp.x, sp.y, midX, midY, width >= 256 ? 2 : 1);
    }
    // Perimeter ring road connecting adjacent flanks
    if (!isBridgeMapPreset(mapPreset)) {
      for (let i = 0; i < spawnZones.length; i++) {
        const a = spawnZones[i];
        const b = spawnZones[(i + 1) % spawnZones.length];
        drawRoadLine(a.x, a.y, b.x, b.y, 1);
      }
    }
  }

  // Helper to carve a destructible bridge span across a river/strait at (cx, cy) along SW<->NE axis
  const carveDiagonalBridge = (
    id: string,
    name: { en: string; th: string },
    cx: number,
    cy: number,
    spanHalfLen: number,
    deckHalfWidth: number,
    maxHp = 600
  ): TacticalBridge => {
    const bridgeTiles: Point2D[] = [];
    const seen = new Set<number>();
    // Bridge axis runs along SW (+dy, -dx) to NE (-dy, +dx) perpendicular to NW->SE river
    for (let s = -spanHalfLen; s <= spanHalfLen; s++) {
      for (let w = -deckHalfWidth; w <= deckHalfWidth; w++) {
        const bx = cx + s + w;
        const by = cy - s + w;
        if (bx < 1 || bx >= width - 1 || by < 1 || by >= height - 1) continue;
        const key = by * width + bx;
        if (seen.has(key)) continue;
        seen.add(key);
        if (getTile(bx, by) === 'water' || Math.abs(s) <= Math.max(1, spanHalfLen - 1)) {
          setTile(bx, by, 'bridge');
          bridgeTiles.push({ x: bx, y: by });
        }
      }
    }

    // Clear landing approaches & record riverbank repair tiles on both sides of the span
    const bankTiles: Point2D[] = [];
    const bankOffset = spanHalfLen + 1;
    const bankCoords: Point2D[] = [
      { x: cx - bankOffset, y: cy + bankOffset },
      { x: cx - bankOffset - 1, y: cy + bankOffset + 1 },
      { x: cx + bankOffset, y: cy - bankOffset },
      { x: cx + bankOffset + 1, y: cy - bankOffset - 1 },
    ];
    for (const bp of bankCoords) {
      const bx = Math.max(2, Math.min(width - 3, bp.x));
      const by = Math.max(2, Math.min(height - 3, bp.y));
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cur = getTile(bx + dx, by + dy);
          if (cur === 'water' || cur === 'rock') {
            setTile(bx + dx, by + dy, 'road');
          }
        }
      }
      setTile(bx, by, 'road');
      bankTiles.push({ x: bx, y: by });
    }

    // Place bridgehead sandbag & trench defenses
    setTile(cx - bankOffset - 2, cy + bankOffset + 1, 'sandbags');
    setTile(cx - bankOffset - 1, cy + bankOffset + 2, 'trench');
    setTile(cx + bankOffset + 2, cy - bankOffset - 1, 'sandbags');
    setTile(cx + bankOffset + 1, cy - bankOffset - 2, 'trench');

    return {
      id,
      name,
      tiles: bridgeTiles,
      bankTiles,
      hp: maxHp,
      maxHp,
      state: 'intact',
      repairProgress: 0,
      repairingSlotId: null,
      orientation: 'horizontal',
    };
  };

  // Helper to carve a wide navigable river along NW->SE diagonal with optional central island
  const carveDiagonalRiver = (riverHalfWidth: number, meanderAmp: number, islandRadius = 0) => {
    const mid = Math.floor(width / 2);
    for (let i = 0; i < width; i++) {
      const meander = Math.round(Math.sin((i / width) * Math.PI * 3.5) * meanderAmp);
      const centerY = Math.max(0, Math.min(height - 1, i + meander));
      for (let off = -riverHalfWidth; off <= riverHalfWidth; off++) {
        const rx = i;
        const ry = centerY + off;
        if (rx < 0 || rx >= width || ry < 0 || ry >= height) continue;
        if (inBaseZone(rx, ry)) continue;
        if (islandRadius > 0 && Math.hypot(rx - mid, ry - mid) <= islandRadius) continue;
        setTile(rx, ry, 'water');
      }
    }
  };

  // 4. River & Dedicated Destructible Bridge Map Presets
  if (mapPreset === 'river_crossing') {
    const rHalf = width <= 40 ? 1 : Math.max(2, Math.round(width * 0.025));
    carveDiagonalRiver(rHalf, width <= 40 ? 1.1 : Math.max(2, width * 0.02), 0);

    const mid = Math.floor(width / 2);
    bridges.push(
      carveDiagonalBridge(
        'bridge_center',
        { en: 'Central Highway Bridge', th: 'สะพานทางหลวงกลาง' },
        mid,
        mid,
        rHalf + 2,
        1,
        600
      )
    );

    // West & East shallow fordable river crossings
    const f1 = Math.round(width * 0.275);
    const f2 = Math.round(width * 0.725);
    const fordRad = Math.max(2, Math.round(rHalf + 1));
    for (const fc of [{ x: f1, y: f1 }, { x: f2, y: f2 }]) {
      for (let dy = -fordRad; dy <= fordRad; dy++) {
        for (let dx = -fordRad; dx <= fordRad; dx++) {
          if (getTile(fc.x + dx, fc.y + dy) === 'water') {
            setTile(fc.x + dx, fc.y + dy, 'river_ford');
          }
        }
      }
    }
  } else if (mapPreset === 'bridge_viaduct') {
    // Iron Viaduct: Wide deep river + central fortified island + 2 heavy steel bridges
    const rHalf = Math.max(3, Math.round(width * 0.045));
    const islandRad = Math.max(4, Math.round(width * 0.065));
    carveDiagonalRiver(rHalf, Math.max(2, width * 0.015), islandRad);

    const mid = Math.floor(width / 2);
    const spanLen = rHalf + 2;
    const nwPos = Math.round(width * 0.30);
    const sePos = Math.round(width * 0.70);

    bridges.push(
      carveDiagonalBridge(
        'bridge_viaduct_west',
        { en: 'West Iron Viaduct', th: 'สะพานเหล็กเวียดักต์ตะวันตก' },
        nwPos,
        nwPos,
        spanLen,
        1,
        600
      ),
      carveDiagonalBridge(
        'bridge_viaduct_east',
        { en: 'East Iron Viaduct', th: 'สะพานเหล็กเวียดักต์ตะวันออก' },
        sePos,
        sePos,
        spanLen,
        1,
        600
      )
    );
    // Connect central island VP with two short causeways from SW & NE banks
    bridges.push(
      carveDiagonalBridge(
        'bridge_island_link',
        { en: 'Citadel Island Span', th: 'สะพานข้ามเกาะป้อมกลาง' },
        mid,
        mid,
        Math.max(3, islandRad + rHalf - 2),
        1,
        650
      )
    );
  } else if (mapPreset === 'bridge_twin_spans') {
    // Twin Spans Delta: Wide river + secondary delta channel + 3 destructible spans + wide Gunboat corridors
    const rHalf = Math.max(3, Math.round(width * 0.042));
    carveDiagonalRiver(rHalf, Math.max(2, width * 0.025), 0);

    // Secondary navigable estuary branch along top-left & bottom-right edges for Naval Piers
    const branchHalf = Math.max(2, Math.round(width * 0.024));
    for (let x = 0; x < width; x++) {
      const yBranch = Math.round(height * 0.5 + Math.sin((x / width) * Math.PI * 2) * (height * 0.18));
      for (let off = -branchHalf; off <= branchHalf; off++) {
        const ty = yBranch + off;
        if (!inBaseZone(x, ty) && Math.abs(x - ty) > rHalf * 2) {
          if (x > width * 0.22 && x < width * 0.78) {
            setTile(x, ty, 'water');
          }
        }
      }
    }

    const spanLen = rHalf + 2;
    const pNorth = Math.round(width * 0.25);
    const pCenter = Math.round(width * 0.50);
    const pSouth = Math.round(width * 0.75);

    bridges.push(
      carveDiagonalBridge(
        'bridge_delta_north',
        { en: 'North Delta Bridge', th: 'สะพานดินดอนสามเหลี่ยมเหนือ' },
        pNorth,
        pNorth,
        spanLen,
        1,
        600
      ),
      carveDiagonalBridge(
        'bridge_delta_center',
        { en: 'Central Truss Span', th: 'สะพานโครงเหล็กกลาง' },
        pCenter,
        pCenter,
        spanLen,
        1,
        600
      ),
      carveDiagonalBridge(
        'bridge_delta_south',
        { en: 'South Delta Bridge', th: 'สะพานดินดอนสามเหลี่ยมใต้' },
        pSouth,
        pSouth,
        spanLen,
        1,
        600
      )
    );
  } else if (mapPreset === 'strait_causeway') {
    // Grand Strait Causeway: Massive deep navigable strait + single monumental bottleneck causeway (750 HP)
    const rHalf = Math.max(5, Math.round(width * 0.08));
    carveDiagonalRiver(rHalf, Math.max(1, width * 0.01), 0);

    const mid = Math.floor(width / 2);
    bridges.push(
      carveDiagonalBridge(
        'bridge_grand_causeway',
        { en: 'Grand Strait Causeway', th: 'สะพานเขื่อนยุทธศาสตร์ช่องแคบ' },
        mid,
        mid,
        rHalf + 3,
        2,
        750
      )
    );
  }

  // On non-bridge large maps, add a coastal river inlet near two opposite flanks so Naval Piers are usable there too
  if (!isBridgeMapPreset(mapPreset) && width >= 128) {
    const covRad = Math.max(4, Math.round(width * 0.045));
    const cov1 = { x: Math.round(width * 0.14), y: Math.round(height * 0.14) };
    const cov2 = { x: Math.round(width * 0.86), y: Math.round(height * 0.86) };
    for (const cv of [cov1, cov2]) {
      for (let dy = -covRad; dy <= covRad; dy++) {
        for (let dx = -covRad; dx <= covRad; dx++) {
          if (Math.hypot(dx, dy) <= covRad && !inBaseZone(cv.x + dx, cv.y + dy)) {
            setTile(cv.x + dx, cv.y + dy, 'water');
          }
        }
      }
    }
  }

  // Guarantee a clean shoreline pocket adjacent to each HQ on Bridge maps so Naval Piers can be built near base
  if (isBridgeMapPreset(mapPreset) && width >= 128) {
    const mid = Math.floor(width / 2);
    for (const sp of spawnZones) {
      // Connect a 2-tile wide canal toward the central river axis from just outside base plateau
      const dirX = sp.x < mid ? 1 : -1;
      const dirY = sp.y < mid ? 1 : -1;
      const startX = sp.x + dirX * (baseRadius + 2);
      const startY = sp.y + dirY * (baseRadius - 2);
      for (let step = 0; step < Math.round(width * 0.25); step++) {
        const cx = Math.round(startX + dirX * step * 0.6);
        const cy = Math.round(startY + dirY * step * 0.6);
        if (cx < 2 || cx >= width - 2 || cy < 2 || cy >= height - 2) break;
        if (getTile(cx, cy) === 'water') break;
        if (getTile(cx, cy) !== 'bridge' && getTile(cx, cy) !== 'road' && !inBaseZone(cx, cy)) {
          setTile(cx, cy, 'water');
          if (getTile(cx + 1, cy) !== 'bridge' && getTile(cx + 1, cy) !== 'road' && !inBaseZone(cx + 1, cy)) {
            setTile(cx + 1, cy, 'water');
          }
        }
      }
    }
  }

  // 5. Clear center & VP zones + place tactical cover near VPs
  const vpCoords: Array<{ id: string; gx: number; gy: number }> =
    width === 40
      ? [
          { id: 'vp_center', gx: 20, gy: 20 },
          { id: 'vp_west', gx: 11, gy: 12 },
          { id: 'vp_east', gx: 28, gy: 27 },
        ]
      : width >= 384
        ? [
            { id: 'vp_center', gx: Math.round(width * 0.50), gy: Math.round(height * 0.50) },
            { id: 'vp_west', gx: Math.round(width * 0.26), gy: Math.round(height * 0.30) },
            { id: 'vp_east', gx: Math.round(width * 0.74), gy: Math.round(height * 0.70) },
            { id: 'vp_north', gx: Math.round(width * 0.68), gy: Math.round(height * 0.32) },
            { id: 'vp_south', gx: Math.round(width * 0.32), gy: Math.round(height * 0.68) },
          ]
        : [
            { id: 'vp_center', gx: Math.round(width * 0.50), gy: Math.round(height * 0.50) },
            { id: 'vp_west', gx: Math.round(width * 0.28), gy: Math.round(height * 0.31) },
            { id: 'vp_east', gx: Math.round(width * 0.72), gy: Math.round(height * 0.69) },
          ];

  const victoryPoints: VictoryPoint[] = vpCoords.map((vp) => {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const tx = vp.gx + dx;
        const ty = vp.gy + dy;
        const cur = getTile(tx, ty);
        if (cur === 'rock' || (cur === 'water' && mapPreset !== 'strait_causeway')) {
          setTile(tx, ty, mapPreset === 'river_crossing' && cur === 'water' ? 'river_ford' : 'ground');
        }
      }
    }
    if (getTile(vp.gx - 2, vp.gy) === 'ground') setTile(vp.gx - 2, vp.gy, 'sandbags');
    if (getTile(vp.gx + 2, vp.gy) === 'ground') setTile(vp.gx + 2, vp.gy, 'sandbags');

    return {
      id: vp.id,
      gx: vp.gx,
      gy: vp.gy,
      owner: null,
      ownerAllianceTeam: null,
      captureProgress: 0,
    };
  });

  // 6. Place Symmetric Company of Heroes-style Capturable Territory Resource Sectors
  const sx = (v: number) => Math.max(4, Math.min(width - 5, Math.round((v / 40) * width)));
  const sy = (v: number) => Math.max(4, Math.min(height - 5, Math.round((v / 40) * height)));

  const sectorSeeds: Array<{
    id: string;
    name: { en: string; th: string };
    kind: 'manpower' | 'munitions' | 'fuel';
    tier: 'standard' | 'high';
    gx: number;
    gy: number;
    manpowerPerSec: number;
    munitionsPerSec: number;
    fuelPerSec: number;
  }> = [
    {
      id: 'sec_mp_south',
      name: { en: 'Southern Staging Sector', th: 'เขตกำลังพลแนวใต้' },
      kind: 'manpower',
      tier: 'standard',
      gx: width === 40 ? 13 : sx(13),
      gy: width === 40 ? 29 : sy(29),
      manpowerPerSec: 4.8,
      munitionsPerSec: 0.6,
      fuelPerSec: 0.4,
    },
    {
      id: 'sec_mp_north',
      name: { en: 'Northern Staging Sector', th: 'เขตกำลังพลแนวเหนือ' },
      kind: 'manpower',
      tier: 'standard',
      gx: width === 40 ? 26 : sx(26),
      gy: width === 40 ? 10 : sy(10),
      manpowerPerSec: 4.8,
      munitionsPerSec: 0.6,
      fuelPerSec: 0.4,
    },
    {
      id: 'sec_fuel_west',
      name: { en: 'Western Petrol Dump', th: 'คลังเชื้อเพลิงฝั่งตะวันตก' },
      kind: 'fuel',
      tier: 'standard',
      gx: width === 40 ? 6 : sx(7),
      gy: width === 40 ? 22 : sy(22),
      manpowerPerSec: 1.5,
      munitionsPerSec: 0,
      fuelPerSec: 2.8,
    },
    {
      id: 'sec_fuel_east',
      name: { en: 'Eastern Petrol Dump', th: 'คลังเชื้อเพลิงฝั่งตะวันออก' },
      kind: 'fuel',
      tier: 'standard',
      gx: width === 40 ? 33 : sx(33),
      gy: width === 40 ? 17 : sy(17),
      manpowerPerSec: 1.5,
      munitionsPerSec: 0,
      fuelPerSec: 2.8,
    },
    {
      id: 'sec_ammo_south',
      name: { en: 'Southern Ordnance Cache', th: 'คลังกระสุนแนวใต้' },
      kind: 'munitions',
      tier: 'standard',
      gx: width === 40 ? 17 : sx(17),
      gy: width === 40 ? 33 : sy(33),
      manpowerPerSec: 1.5,
      munitionsPerSec: 3.8,
      fuelPerSec: 0,
    },
    {
      id: 'sec_ammo_north',
      name: { en: 'Northern Ordnance Cache', th: 'คลังกระสุนแนวเหนือ' },
      kind: 'munitions',
      tier: 'standard',
      gx: width === 40 ? 22 : sx(22),
      gy: width === 40 ? 6 : sy(7),
      manpowerPerSec: 1.5,
      munitionsPerSec: 3.8,
      fuelPerSec: 0,
    },
    {
      id: 'sec_fuel_high',
      name: { en: 'High-Yield Fuel Reserve', th: 'คลังน้ำมันยุทธศาสตร์หลัก' },
      kind: 'fuel',
      tier: 'high',
      gx: width === 40 ? 15 : sx(15),
      gy: width === 40 ? 16 : sy(16),
      manpowerPerSec: 2.2,
      munitionsPerSec: 0,
      fuelPerSec: 4.6,
    },
    {
      id: 'sec_ammo_high',
      name: { en: 'High-Yield Munitions Arsenal', th: 'คลังสรรพาวุธยุทธศาสตร์หลัก' },
      kind: 'munitions',
      tier: 'high',
      gx: width === 40 ? 24 : sx(24),
      gy: width === 40 ? 23 : sy(23),
      manpowerPerSec: 2.2,
      munitionsPerSec: 5.8,
      fuelPerSec: 0,
    },
  ];

  // Add extra staging sectors for slots 2..7 on larger maps so every faction has a nearby economy node
  if (width >= 128 && spawnZones.length > 2) {
    const mid = Math.floor(width / 2);
    for (let sIdx = 2; sIdx < spawnZones.length; sIdx++) {
      const sp = spawnZones[sIdx];
      const gx = Math.round(sp.x + (mid - sp.x) * 0.28);
      const gy = Math.round(sp.y + (mid - sp.y) * 0.28);
      const kind: 'manpower' | 'munitions' | 'fuel' =
        sIdx % 3 === 0 ? 'fuel' : sIdx % 3 === 1 ? 'munitions' : 'manpower';
      sectorSeeds.push({
        id: `sec_slot_${sIdx}`,
        name: {
          en: `Sector ${sIdx + 1} Forward Depot`,
          th: `เขตส่งกำลังบำรุงแนวหน้า ${sIdx + 1}`,
        },
        kind,
        tier: 'standard',
        gx,
        gy,
        manpowerPerSec: kind === 'manpower' ? 4.4 : 1.6,
        munitionsPerSec: kind === 'munitions' ? 3.8 : 0.4,
        fuelPerSec: kind === 'fuel' ? 2.8 : 0.3,
      });
    }
  }

  const resourceSectors: TerritorySector[] = sectorSeeds.map((s) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = s.gx + dx;
        const ty = s.gy + dy;
        const cur = getTile(tx, ty);
        if (cur === 'rock' || cur === 'water') {
          setTile(tx, ty, mapPreset === 'river_crossing' && cur === 'water' ? 'river_ford' : 'ground');
        }
      }
    }
    if (getTile(s.gx, s.gy - 2) === 'ground') setTile(s.gx, s.gy - 2, 'sandbags');
    setTile(s.gx, s.gy, 'resource_node');
    return {
      ...s,
      owner: null,
      captureProgress: 0,
      cachedByTeam: null,
    };
  });

  // Final pass: make sure every HQ spawn plateau has clean walkable ground
  for (const sp of spawnZones) {
    const clearRad = width <= 40 ? 4 : 6;
    for (let dy = -clearRad; dy <= clearRad; dy++) {
      for (let dx = -clearRad; dx <= clearRad; dx++) {
        const tx = sp.x + dx;
        const ty = sp.y + dy;
        const cur = getTile(tx, ty);
        if (cur === 'rock' || cur === 'water') {
          setTile(tx, ty, 'ground');
        }
      }
    }
  }

  const resourceNodes = resourceSectors.map((s) => ({ gx: s.gx, gy: s.gy }));

  return {
    width,
    height,
    tiles,
    tileCodes,
    victoryPoints,
    resourceNodes,
    resourceSectors,
    bridges,
    spawnZones,
  };
}
