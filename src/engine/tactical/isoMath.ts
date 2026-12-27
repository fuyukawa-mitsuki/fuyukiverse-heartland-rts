export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 32;
export const HALF_TILE_W = TILE_WIDTH / 2;
export const HALF_TILE_H = TILE_HEIGHT / 2;

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Converts grid coordinates (gx, gy) to 2D isometric world coordinates (ix, iy).
 */
export function gridToIso(gx: number, gy: number): Point2D {
  return {
    x: (gx - gy) * HALF_TILE_W,
    y: (gx + gy) * HALF_TILE_H,
  };
}

/**
 * Inverse projection from 2D isometric world coordinates (ix, iy) back to grid coordinates.
 */
export function isoToGrid(ix: number, iy: number): Point2D {
  const gx = (ix / HALF_TILE_W + iy / HALF_TILE_H) / 2;
  const gy = (iy / HALF_TILE_H - ix / HALF_TILE_W) / 2;
  return { x: gx, y: gy };
}

export function isoDepthKey(gx: number, gy: number, layerOffset = 0): number {
  return (gx + gy) * 100 + layerOffset;
}

/**
 * Fast A* pathfinder on a square 2D tile grid (supports 8-directional movement).
 */
export function findGridPath(
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  width: number,
  height: number,
  isWalkable: (x: number, y: number) => boolean,
  maxSteps = 800
): Point2D[] {
  const sx = Math.max(0, Math.min(width - 1, Math.round(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(startY)));
  let gx = Math.max(0, Math.min(width - 1, Math.round(goalX)));
  let gy = Math.max(0, Math.min(height - 1, Math.round(goalY)));

  if (sx === gx && sy === gy) return [];

  // If goal tile is blocked, find nearest walkable tile in spiral around goal
  if (!isWalkable(gx, gy)) {
    let found = false;
    for (let r = 1; r <= 4 && !found; r++) {
      for (let dy = -r; dy <= r && !found; dy++) {
        for (let dx = -r; dx <= r && !found; dx++) {
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height && isWalkable(nx, ny)) {
            gx = nx;
            gy = ny;
            found = true;
          }
        }
      }
    }
    if (!found) return [];
  }

  const key = (x: number, y: number) => y * width + x;
  const startKey = key(sx, sy);
  const goalKey = key(gx, gy);

  const open: number[] = [startKey];
  const inOpen = new Uint8Array(width * height);
  const closed = new Uint8Array(width * height);
  const gScore = new Float32Array(width * height).fill(Infinity);
  const fScore = new Float32Array(width * height).fill(Infinity);
  const cameFrom = new Int32Array(width * height).fill(-1);

  gScore[startKey] = 0;
  fScore[startKey] = Math.hypot(gx - sx, gy - sy);
  inOpen[startKey] = 1;

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [1, -1, 1.414],
    [-1, 1, 1.414],
    [-1, -1, 1.414],
  ];

  let iterations = 0;
  let bestNode = startKey;
  let bestDist = Math.hypot(gx - sx, gy - sy);

  while (open.length > 0 && iterations++ < maxSteps) {
    // Pick lowest fScore in open
    let bestIdx = 0;
    let lowestF = fScore[open[0]];
    for (let i = 1; i < open.length; i++) {
      const f = fScore[open[i]];
      if (f < lowestF) {
        lowestF = f;
        bestIdx = i;
      }
    }

    const current = open[bestIdx];
    open[bestIdx] = open[open.length - 1];
    open.pop();
    inOpen[current] = 0;
    closed[current] = 1;

    if (current === goalKey) {
      bestNode = current;
      break;
    }

    const cx = current % width;
    const cy = Math.floor(current / width);
    const dGoal = Math.hypot(gx - cx, gy - cy);
    if (dGoal < bestDist) {
      bestDist = dGoal;
      bestNode = current;
    }

    for (const [dx, dy, cost] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nk = key(nx, ny);
      if (closed[nk] || !isWalkable(nx, ny)) continue;

      // Prevent corner cutting on diagonals
      if (dx !== 0 && dy !== 0 && (!isWalkable(cx + dx, cy) || !isWalkable(cx, cy + dy))) {
        continue;
      }

      const tentativeG = gScore[current] + cost;
      if (tentativeG < gScore[nk]) {
        cameFrom[nk] = current;
        gScore[nk] = tentativeG;
        fScore[nk] = tentativeG + Math.hypot(gx - nx, gy - ny);
        if (!inOpen[nk]) {
          open.push(nk);
          inOpen[nk] = 1;
        }
      }
    }
  }

  const path: Point2D[] = [];
  let cur = bestNode;
  while (cur !== -1 && cur !== startKey) {
    path.push({ x: cur % width, y: Math.floor(cur / width) });
    cur = cameFrom[cur];
  }
  path.reverse();
  return path;
}
