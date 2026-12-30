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

// Preallocated reusable A* scratch buffers (zero per-call GC allocations!)
let _bufSize = 0;
let _gen = 1;
let _openStamp = new Uint32Array(0);
let _closedStamp = new Uint32Array(0);
let _gStamp = new Uint32Array(0);
let _gScore = new Float32Array(0);
let _fScore = new Float32Array(0);
let _cameFrom = new Int32Array(0);
let _heap = new Int32Array(0);
let _heapPos = new Int32Array(0);

function ensureAStarBuffers(totalCells: number): void {
  if (_bufSize < totalCells) {
    _bufSize = totalCells;
    _openStamp = new Uint32Array(totalCells);
    _closedStamp = new Uint32Array(totalCells);
    _gStamp = new Uint32Array(totalCells);
    _gScore = new Float32Array(totalCells);
    _fScore = new Float32Array(totalCells);
    _cameFrom = new Int32Array(totalCells);
    _heap = new Int32Array(totalCells);
    _heapPos = new Int32Array(totalCells);
    _gen = 1;
  } else {
    _gen++;
    if (_gen >= 0xfffffffe) {
      _openStamp.fill(0);
      _closedStamp.fill(0);
      _gStamp.fill(0);
      _gen = 1;
    }
  }
}

const ASTAR_DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.4142135],
  [1, -1, 1.4142135],
  [-1, 1, 1.4142135],
  [-1, -1, 1.4142135],
];

/**
 * High-performance binary min-heap A* pathfinder on a 2D tile grid (8-directional,
 * corner-cut-safe, zero typed-array allocations per call).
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
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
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

  const totalCells = width * height;
  ensureAStarBuffers(totalCells);
  const gen = _gen;

  const startKey = sy * width + sx;
  const goalKey = gy * width + gx;

  // Binary min-heap helpers operating on shared _heap / _heapPos / _fScore
  let heapLen = 0;

  const siftUp = (idx: number) => {
    const node = _heap[idx];
    const nodeF = _fScore[node];
    while (idx > 0) {
      const parentIdx = (idx - 1) >> 1;
      const parentNode = _heap[parentIdx];
      if (_fScore[parentNode] <= nodeF) break;
      _heap[idx] = parentNode;
      _heapPos[parentNode] = idx;
      idx = parentIdx;
    }
    _heap[idx] = node;
    _heapPos[node] = idx;
  };

  const siftDown = (idx: number) => {
    const node = _heap[idx];
    const nodeF = _fScore[node];
    const half = heapLen >> 1;
    while (idx < half) {
      let childIdx = (idx << 1) + 1;
      let childNode = _heap[childIdx];
      let childF = _fScore[childNode];
      const rightIdx = childIdx + 1;
      if (rightIdx < heapLen) {
        const rightNode = _heap[rightIdx];
        const rightF = _fScore[rightNode];
        if (rightF < childF) {
          childIdx = rightIdx;
          childNode = rightNode;
          childF = rightF;
        }
      }
      if (nodeF <= childF) break;
      _heap[idx] = childNode;
      _heapPos[childNode] = idx;
      idx = childIdx;
    }
    _heap[idx] = node;
    _heapPos[node] = idx;
  };

  const pushHeap = (node: number) => {
    const idx = heapLen++;
    _heap[idx] = node;
    _heapPos[node] = idx;
    siftUp(idx);
  };

  const popHeap = (): number => {
    const top = _heap[0];
    heapLen--;
    if (heapLen > 0) {
      const last = _heap[heapLen];
      _heap[0] = last;
      _heapPos[last] = 0;
      siftDown(0);
    }
    return top;
  };

  _gStamp[startKey] = gen;
  _gScore[startKey] = 0;
  _fScore[startKey] = Math.hypot(gx - sx, gy - sy);
  _cameFrom[startKey] = -1;
  _openStamp[startKey] = gen;
  pushHeap(startKey);

  let iterations = 0;
  let bestNode = startKey;
  let bestDist = Math.hypot(gx - sx, gy - sy);

  while (heapLen > 0 && iterations++ < maxSteps) {
    const current = popHeap();
    _openStamp[current] = 0;
    _closedStamp[current] = gen;

    if (current === goalKey) {
      bestNode = current;
      break;
    }

    const cx = current % width;
    const cy = (current - cx) / width;
    const dGoal = Math.hypot(gx - cx, gy - cy);
    if (dGoal < bestDist) {
      bestDist = dGoal;
      bestNode = current;
    }

    const currentG = _gScore[current];

    for (let d = 0; d < 8; d++) {
      const dir = ASTAR_DIRS[d];
      const dx = dir[0];
      const dy = dir[1];
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nk = ny * width + nx;
      if (_closedStamp[nk] === gen || !isWalkable(nx, ny)) continue;

      // Prevent corner cutting on diagonals
      if (dx !== 0 && dy !== 0 && (!isWalkable(cx + dx, cy) || !isWalkable(cx, cy + dy))) {
        continue;
      }

      const tentativeG = currentG + dir[2];
      const existingG = _gStamp[nk] === gen ? _gScore[nk] : Infinity;
      if (tentativeG < existingG) {
        _cameFrom[nk] = current;
        _gStamp[nk] = gen;
        _gScore[nk] = tentativeG;
        _fScore[nk] = tentativeG + Math.hypot(gx - nx, gy - ny);
        if (_openStamp[nk] !== gen) {
          _openStamp[nk] = gen;
          pushHeap(nk);
        } else {
          siftUp(_heapPos[nk]);
        }
      }
    }
  }

  const path: Point2D[] = [];
  let cur = bestNode;
  while (cur !== -1 && cur !== startKey) {
    const px = cur % width;
    path.push({ x: px, y: (cur - px) / width });
    cur = _cameFrom[cur];
  }
  path.reverse();
  return path;
}
