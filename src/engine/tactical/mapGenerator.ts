import { BiomeType } from '../../data/worldMap';
import { TileKind, VictoryPoint } from './tacticalTypes';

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
}

export function generateIsometricMap(biome: BiomeType, seed: number): GeneratedBattleMap {
  const width = 40;
  const height = 40;
  const tiles: TileKind[] = new Array(width * height).fill('ground');
  const rng = mulberry32(seed || 1935);

  const setTile = (x: number, y: number, kind: TileKind) => {
    if (x >= 0 && x < width && y >= 0 && y < height) {
      tiles[y * width + x] = kind;
    }
  };

  // Scatter biome obstacles (keep corners clear for player [4..10, 30..36] & enemy [30..36, 4..10])
  const inBaseZone = (x: number, y: number) =>
    (x <= 12 && y >= 27) || (x >= 27 && y <= 12);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (inBaseZone(x, y)) continue;
      const r = rng();
      if (biome === 'mountain' && r < 0.14) setTile(x, y, 'rock');
      else if (biome === 'urban' && r < 0.11) setTile(x, y, 'ruins');
      else if (biome === 'jungle' && r < 0.15) setTile(x, y, 'forest');
      else if (biome === 'plains' && r < 0.06) setTile(x, y, 'forest');
      else if (biome === 'snow' && r < 0.07) setTile(x, y, 'rock');
      else if (biome === 'desert' && r < 0.05) setTile(x, y, 'rock');
      else if (biome === 'steppe' && r < 0.04) setTile(x, y, 'rock');
    }
  }

  // Carve main diagonal highway connecting both bases across the center
  for (let i = 4; i < 36; i++) {
    const rx = i;
    const ry = 39 - i;
    setTile(rx, ry, 'road');
    setTile(rx + 1, ry, 'road');
    setTile(rx, ry - 1, 'road');
  }

  // Secondary cross-road for flanking
  for (let i = 6; i < 34; i++) {
    setTile(i, i, 'road');
  }

  // Clear center & VP zones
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
        if (tiles[ty * width + tx] === 'rock' || tiles[ty * width + tx] === 'water') {
          setTile(tx, ty, 'ground');
        }
      }
    }
    return {
      id: vp.id,
      gx: vp.gx,
      gy: vp.gy,
      owner: null,
      captureProgress: 0,
    };
  });

  // Place Requisition Resource Nodes (symmetric for fair base-building)
  const resourceNodes = [
    { gx: 9, gy: 34 },
    { gx: 5, gy: 25 },
    { gx: 15, gy: 32 },
    { gx: 30, gy: 5 },
    { gx: 34, gy: 14 },
    { gx: 24, gy: 7 },
  ];
  for (const node of resourceNodes) {
    setTile(node.gx, node.gy, 'resource_node');
  }

  return { width, height, tiles, victoryPoints, resourceNodes };
}
