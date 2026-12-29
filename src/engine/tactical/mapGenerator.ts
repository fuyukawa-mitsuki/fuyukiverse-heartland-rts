import { BiomeType } from '../../data/worldMap';
import { TacticalMapPresetKind, TerritorySector, TileKind, VictoryPoint } from './tacticalTypes';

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
  victoryPoints: VictoryPoint[];
  resourceNodes: { gx: number; gy: number }[];
  resourceSectors: TerritorySector[];
}

export function generateIsometricMap(
  biome: BiomeType,
  seed: number,
  mapPreset: TacticalMapPresetKind = 'standard'
): GeneratedBattleMap {
  const width = 40;
  const height = 40;
  const tiles: TileKind[] = new Array(width * height).fill('ground');
  const rng = mulberry32(seed || 1935);

  const getTile = (x: number, y: number): TileKind => {
    if (x < 0 || x >= width || y < 0 || y >= height) return 'rock';
    return tiles[y * width + x];
  };

  const setTile = (x: number, y: number, kind: TileKind) => {
    if (x >= 0 && x < width && y >= 0 && y < height) {
      tiles[y * width + x] = kind;
    }
  };

  // Keep corners clear for player [4..12, 27..36] & enemy [27..36, 4..12]
  const inBaseZone = (x: number, y: number) =>
    (x <= 12 && y >= 27) || (x >= 27 && y <= 12);

  // 1. Scatter biome obstacles & tactical cover across ALL 7 biomes
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (inBaseZone(x, y)) continue;
      const r = rng();
      if (biome === 'mountain') {
        if (r < 0.12) setTile(x, y, 'rock');
        else if (r < 0.16) setTile(x, y, 'trench');
        else if (r < 0.19) setTile(x, y, 'sandbags');
      } else if (biome === 'urban') {
        if (r < 0.11) setTile(x, y, 'ruins');
        else if (r < 0.15) setTile(x, y, 'sandbags');
      } else if (biome === 'jungle') {
        if (r < 0.15) setTile(x, y, 'forest');
        else if (r < 0.18) setTile(x, y, 'trench');
      } else if (biome === 'plains') {
        if (r < 0.06) setTile(x, y, 'forest');
        else if (r < 0.095) setTile(x, y, 'sandbags');
        else if (r < 0.115) setTile(x, y, 'trench');
      } else if (biome === 'snow') {
        if (r < 0.06) setTile(x, y, 'rock');
        else if (r < 0.11) setTile(x, y, 'forest');
        else if (r < 0.145) setTile(x, y, 'trench');
      } else if (biome === 'desert') {
        if (r < 0.05) setTile(x, y, 'rock');
        else if (r < 0.09) setTile(x, y, 'ruins');
        else if (r < 0.125) setTile(x, y, 'sandbags');
      } else if (biome === 'steppe') {
        if (r < 0.04) setTile(x, y, 'rock');
        else if (r < 0.085) setTile(x, y, 'trench');
        else if (r < 0.115) setTile(x, y, 'sandbags');
      }
    }
  }

  // 2. Apply Map Preset macro-geography
  if (mapPreset === 'urban_fortress') {
    // Dense ruined street grid with fortified sandbag intersections
    for (let y = 6; y < 34; y++) {
      for (let x = 6; x < 34; x++) {
        if (inBaseZone(x, y)) continue;
        if ((x % 5 === 0 || y % 5 === 0) && rng() < 0.65) {
          setTile(x, y, 'road');
        } else if (x % 5 === 2 && y % 5 === 2) {
          setTile(x, y, 'ruins');
        } else if ((x % 5 === 1 || y % 5 === 1) && rng() < 0.25) {
          setTile(x, y, 'sandbags');
        }
      }
    }
  } else if (mapPreset === 'open_steppe') {
    // Clear heavy rocks to open armor maneuver lanes, add trench & sandbag cover lines
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (getTile(x, y) === 'rock' && rng() < 0.78) {
          setTile(x, y, 'ground');
        }
      }
    }
    // Symmetric field trench arcs near center flanks
    for (let i = -3; i <= 3; i++) {
      setTile(16 + i, 24 - i, 'trench');
      setTile(23 + i, 15 - i, 'trench');
    }
  } else if (mapPreset === 'mountain_pass') {
    // Diagonal rock ridges creating 3 distinct mountain passes
    for (let i = 2; i < 38; i++) {
      const rx = i;
      const ry = i;
      if (inBaseZone(rx, ry)) continue;
      // Leave 3 wide passes around i=11, i=20, i=28
      const inPass =
        Math.abs(i - 11) <= 2 || Math.abs(i - 20) <= 2 || Math.abs(i - 28) <= 2;
      if (!inPass) {
        setTile(rx, ry, 'rock');
        setTile(rx + 1, ry, 'rock');
        setTile(rx, ry + 1, 'rock');
      } else {
        setTile(rx - 2, ry + 2, 'trench');
        setTile(rx + 2, ry - 2, 'sandbags');
      }
    }
  }

  // 3. Carve main diagonal highway connecting both bases across the center
  for (let i = 4; i < 36; i++) {
    const rx = i;
    const ry = 39 - i;
    setTile(rx, ry, 'road');
    setTile(rx + 1, ry, 'road');
    setTile(rx, ry - 1, 'road');
  }

  // Secondary cross-road for flanking (except river_crossing where river takes the diagonal)
  if (mapPreset !== 'river_crossing') {
    for (let i = 6; i < 34; i++) {
      setTile(i, i, 'road');
    }
  }

  // 4. River Crossing preset: diagonal deep river + central bridge + 2 flanking shallow fords
  if (mapPreset === 'river_crossing') {
    for (let i = 0; i < 40; i++) {
      const meander = Math.round(Math.sin(i * 0.25) * 1.1);
      const rx = i;
      const ry = Math.max(0, Math.min(39, i + meander));
      if (inBaseZone(rx, ry)) continue;

      // 2-tile wide deep river
      setTile(rx, ry, 'water');
      if (ry + 1 < height && !inBaseZone(rx, ry + 1)) {
        setTile(rx, ry + 1, 'water');
      }
      if (rx + 1 < width && !inBaseZone(rx + 1, ry)) {
        setTile(rx + 1, ry, 'water');
      }
    }

    // Center fortified bridge chokepoint along main highway (around 20,20)
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const bx = 20 + dx;
        const by = 20 + dy;
        if (Math.abs(dx + dy) <= 1) {
          setTile(bx, by, 'bridge');
        }
      }
    }
    // Sandbags & trenches guarding both bridgeheads
    setTile(17, 22, 'sandbags');
    setTile(18, 23, 'trench');
    setTile(22, 17, 'sandbags');
    setTile(23, 18, 'trench');

    // West & East shallow fordable river crossings (around 11,11 and 28,28)
    const fordCenters = [
      { x: 11, y: 11 },
      { x: 28, y: 28 },
    ];
    for (const fc of fordCenters) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const fx = fc.x + dx;
          const fy = fc.y + dy;
          if (getTile(fx, fy) === 'water') {
            setTile(fx, fy, 'river_ford');
          }
        }
      }
    }
  }

  // 5. Clear center & VP zones + place tactical cover near VPs
  const vpCoords = [
    { id: 'vp_center', gx: 20, gy: 20 },
    { id: 'vp_west', gx: 11, gy: 12 },
    { id: 'vp_east', gx: 28, gy: 27 },
  ];

  const victoryPoints: VictoryPoint[] = vpCoords.map((vp) => {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const tx = vp.gx + dx;
        const ty = vp.gy + dy;
        const cur = getTile(tx, ty);
        if (cur === 'rock' || cur === 'water') {
          setTile(tx, ty, mapPreset === 'river_crossing' && cur === 'water' ? 'river_ford' : 'ground');
        }
      }
    }
    // Add flanking sandbag/trench cover on edges of VP zone
    if (getTile(vp.gx - 2, vp.gy) === 'ground') setTile(vp.gx - 2, vp.gy, 'sandbags');
    if (getTile(vp.gx + 2, vp.gy) === 'ground') setTile(vp.gx + 2, vp.gy, 'sandbags');

    return {
      id: vp.id,
      gx: vp.gx,
      gy: vp.gy,
      owner: null,
      captureProgress: 0,
    };
  });

  // 6. Place 8 Symmetric Company of Heroes-style Capturable Territory Resource Sectors
  //    Players & AI MUST send squads out to capture Fuel, Munitions, and Manpower territory!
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
    // Strategic Manpower Sectors (home staging sectors — neutral at start so opening squads fan out!)
    {
      id: 'sec_mp_south',
      name: { en: 'Southern Staging Sector', th: 'เขตกำลังพลแนวใต้' },
      kind: 'manpower',
      tier: 'standard',
      gx: 13,
      gy: 29,
      manpowerPerSec: 4.8,
      munitionsPerSec: 0.6,
      fuelPerSec: 0.4,
    },
    {
      id: 'sec_mp_north',
      name: { en: 'Northern Staging Sector', th: 'เขตกำลังพลแนวเหนือ' },
      kind: 'manpower',
      tier: 'standard',
      gx: 26,
      gy: 10,
      manpowerPerSec: 4.8,
      munitionsPerSec: 0.6,
      fuelPerSec: 0.4,
    },
    // Flank Fuel Sectors
    {
      id: 'sec_fuel_west',
      name: { en: 'Western Petrol Dump', th: 'คลังเชื้อเพลิงฝั่งตะวันตก' },
      kind: 'fuel',
      tier: 'standard',
      gx: 6,
      gy: 22,
      manpowerPerSec: 1.5,
      munitionsPerSec: 0,
      fuelPerSec: 2.8,
    },
    {
      id: 'sec_fuel_east',
      name: { en: 'Eastern Petrol Dump', th: 'คลังเชื้อเพลิงฝั่งตะวันออก' },
      kind: 'fuel',
      tier: 'standard',
      gx: 33,
      gy: 17,
      manpowerPerSec: 1.5,
      munitionsPerSec: 0,
      fuelPerSec: 2.8,
    },
    // Flank Munitions Sectors
    {
      id: 'sec_ammo_south',
      name: { en: 'Southern Ordnance Cache', th: 'คลังกระสุนแนวใต้' },
      kind: 'munitions',
      tier: 'standard',
      gx: 17,
      gy: 33,
      manpowerPerSec: 1.5,
      munitionsPerSec: 3.8,
      fuelPerSec: 0,
    },
    {
      id: 'sec_ammo_north',
      name: { en: 'Northern Ordnance Cache', th: 'คลังกระสุนแนวเหนือ' },
      kind: 'munitions',
      tier: 'standard',
      gx: 22,
      gy: 6,
      manpowerPerSec: 1.5,
      munitionsPerSec: 3.8,
      fuelPerSec: 0,
    },
    // High-Yield Contested Midfield Sectors (high risk, high Fuel / Munitions reward!)
    {
      id: 'sec_fuel_high',
      name: { en: 'High-Yield Fuel Reserve', th: 'คลังน้ำมันยุทธศาสตร์หลัก' },
      kind: 'fuel',
      tier: 'high',
      gx: 15,
      gy: 16,
      manpowerPerSec: 2.2,
      munitionsPerSec: 0,
      fuelPerSec: 4.6,
    },
    {
      id: 'sec_ammo_high',
      name: { en: 'High-Yield Munitions Arsenal', th: 'คลังสรรพาวุธยุทธศาสตร์หลัก' },
      kind: 'munitions',
      tier: 'high',
      gx: 24,
      gy: 23,
      manpowerPerSec: 2.2,
      munitionsPerSec: 5.8,
      fuelPerSec: 0,
    },
  ];

  const resourceSectors: TerritorySector[] = sectorSeeds.map((s) => {
    // Clear obstacles in a 3x3 pad around each sector so squads & depots always have clean access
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
    // Place tactical sandbag cover on one flank of each contested point
    if (getTile(s.gx, s.gy - 2) === 'ground') setTile(s.gx, s.gy - 2, 'sandbags');
    setTile(s.gx, s.gy, 'resource_node');
    return {
      ...s,
      owner: null,
      captureProgress: 0,
      cachedByTeam: null,
    };
  });

  const resourceNodes = resourceSectors.map((s) => ({ gx: s.gx, gy: s.gy }));

  return { width, height, tiles, victoryPoints, resourceNodes, resourceSectors };
}
