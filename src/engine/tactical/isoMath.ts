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

export const MACRO_CELL_SIZE = 16;

// Separate tiny scratch buffers for coarse macro A* (max 32x32 = 1024 cells on 512x512)
let _mBufSize = 0;
let _mGen = 1;
let _mOpen = new Uint32Array(0);
let _mClosed = new Uint32Array(0);
let _mGStamp = new Uint32Array(0);
let _mG = new Float32Array(0);
let _mF = new Float32Array(0);
let _mCame = new Int32Array(0);
let _mHeap = new Int32Array(0);
let _mHeapPos = new Int32Array(0);

function ensureMacroBuffers(total: number): void {
  if (_mBufSize < total) {
    _mBufSize = total;
    _mOpen = new Uint32Array(total);
    _mClosed = new Uint32Array(total);
    _mGStamp = new Uint32Array(total);
    _mG = new Float32Array(total);
    _mF = new Float32Array(total);
    _mCame = new Int32Array(total);
    _mHeap = new Int32Array(total);
    _mHeapPos = new Int32Array(total);
    _mGen = 1;
  } else {
    _mGen++;
    if (_mGen >= 0xfffffffe) {
      _mOpen.fill(0);
      _mClosed.fill(0);
      _mGStamp.fill(0);
      _mGen = 1;
    }
  }
}

/**
 * Builds a coarse 16x16 macro walkability grid from a tile-level walkability bitmask.
 * Each macro cell stores bitflags:
 *   bit 0 (1): cell has at least one walkable tile
 *   bit 1 (2): east border (+x) has a passable crossing into (mx+1, my)
 *   bit 2 (4): west border (-x) has a passable crossing into (mx-1, my)
 *   bit 3 (8): south border (+y) has a passable crossing into (mx, my+1)
 *   bit 4 (16): north border (-y) has a passable crossing into (mx, my-1)
 */
export function buildMacroGrid(
  walkability: Uint8Array,
  width: number,
  height: number
): { grid: Uint8Array; macroW: number; macroH: number } {
  const macroW = Math.ceil(width / MACRO_CELL_SIZE);
  const macroH = Math.ceil(height / MACRO_CELL_SIZE);
  const grid = new Uint8Array(macroW * macroH);

  for (let my = 0; my < macroH; my++) {
    const y0 = my * MACRO_CELL_SIZE;
    const y1 = Math.min(height, y0 + MACRO_CELL_SIZE);
    for (let mx = 0; mx < macroW; mx++) {
      const x0 = mx * MACRO_CELL_SIZE;
      const x1 = Math.min(width, x0 + MACRO_CELL_SIZE);
      let flags = 0;

      // Check interior walkability
      outer: for (let y = y0; y < y1; y++) {
        const row = y * width;
        for (let x = x0; x < x1; x++) {
          if (walkability[row + x] === 1) {
            flags |= 1;
            break outer;
          }
        }
      }

      if (flags & 1) {
        // East border (+x)
        if (x1 < width) {
          for (let y = y0; y < y1; y++) {
            const row = y * width;
            if (walkability[row + (x1 - 1)] === 1 && walkability[row + x1] === 1) {
              flags |= 2;
              break;
            }
          }
        }
        // West border (-x)
        if (x0 > 0) {
          for (let y = y0; y < y1; y++) {
            const row = y * width;
            if (walkability[row + x0] === 1 && walkability[row + (x0 - 1)] === 1) {
              flags |= 4;
              break;
            }
          }
        }
        // South border (+y)
        if (y1 < height) {
          const rA = (y1 - 1) * width;
          const rB = y1 * width;
          for (let x = x0; x < x1; x++) {
            if (walkability[rA + x] === 1 && walkability[rB + x] === 1) {
              flags |= 8;
              break;
            }
          }
        }
        // North border (-y)
        if (y0 > 0) {
          const rA = y0 * width;
          const rB = (y0 - 1) * width;
          for (let x = x0; x < x1; x++) {
            if (walkability[rA + x] === 1 && walkability[rB + x] === 1) {
              flags |= 16;
              break;
            }
          }
        }
      }

      grid[my * macroW + mx] = flags;
    }
  }

  return { grid, macroW, macroH };
}

function findBorderCrossingPoint(
  mxA: number,
  myA: number,
  mxB: number,
  myB: number,
  walkability: Uint8Array,
  width: number,
  height: number
): Point2D {
  const x0 = mxA * MACRO_CELL_SIZE;
  const y0 = myA * MACRO_CELL_SIZE;
  const x1 = Math.min(width, x0 + MACRO_CELL_SIZE);
  const y1 = Math.min(height, y0 + MACRO_CELL_SIZE);

  if (mxB === mxA + 1 && myB === myA && x1 < width) {
    let sum = 0;
    let cnt = 0;
    for (let y = y0; y < y1; y++) {
      if (walkability[y * width + (x1 - 1)] === 1 && walkability[y * width + x1] === 1) {
        sum += y;
        cnt++;
      }
    }
    if (cnt > 0) return { x: x1, y: Math.round(sum / cnt) };
  } else if (mxB === mxA - 1 && myB === myA && x0 > 0) {
    let sum = 0;
    let cnt = 0;
    for (let y = y0; y < y1; y++) {
      if (walkability[y * width + x0] === 1 && walkability[y * width + (x0 - 1)] === 1) {
        sum += y;
        cnt++;
      }
    }
    if (cnt > 0) return { x: x0 - 1, y: Math.round(sum / cnt) };
  } else if (myB === myA + 1 && mxB === mxA && y1 < height) {
    let sum = 0;
    let cnt = 0;
    for (let x = x0; x < x1; x++) {
      if (walkability[(y1 - 1) * width + x] === 1 && walkability[y1 * width + x] === 1) {
        sum += x;
        cnt++;
      }
    }
    if (cnt > 0) return { x: Math.round(sum / cnt), y: y1 };
  } else if (myB === myA - 1 && mxB === mxA && y0 > 0) {
    let sum = 0;
    let cnt = 0;
    for (let x = x0; x < x1; x++) {
      if (walkability[y0 * width + x] === 1 && walkability[(y0 - 1) * width + x] === 1) {
        sum += x;
        cnt++;
      }
    }
    if (cnt > 0) return { x: Math.round(sum / cnt), y: y0 - 1 };
  }

  return {
    x: Math.min(width - 1, Math.max(0, mxB * MACRO_CELL_SIZE + (MACRO_CELL_SIZE >> 1))),
    y: Math.min(height - 1, Math.max(0, myB * MACRO_CELL_SIZE + (MACRO_CELL_SIZE >> 1))),
  };
}

const MACRO_CARDINALS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 2],  // east
  [-1, 0, 4], // west
  [0, 1, 8],  // south
  [0, -1, 16], // north
];

/**
 * 2-Level Hierarchical A* pathfinder built for 128x128..512x512 maps.
 * Short distances (<= 48 tiles) run exact binary-heap A* directly.
 * Long cross-map routes search the 16x16 macro grid in <0.1ms using true border-crossing
 * connectivity (so rivers and blown bridges are respected!) and refine the immediate
 * approach segment with local exact A*.
 */
export function findHierarchicalPath(
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  width: number,
  height: number,
  walkability: Uint8Array,
  macroGrid?: Uint8Array,
  macroW?: number,
  macroH?: number
): Point2D[] {
  const isWalk = (x: number, y: number) => walkability[y * width + x] === 1;
  const dist = Math.hypot(goalX - startX, goalY - startY);

  if (width <= 64 || dist <= 48 || !macroGrid || !macroW || !macroH) {
    return findGridPath(startX, startY, goalX, goalY, width, height, isWalk, dist <= 30 ? 900 : 1600);
  }

  const sx = Math.max(0, Math.min(width - 1, Math.round(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(startY)));
  let gx = Math.max(0, Math.min(width - 1, Math.round(goalX)));
  let gy = Math.max(0, Math.min(height - 1, Math.round(goalY)));

  if (!isWalk(gx, gy)) {
    let found = false;
    for (let r = 1; r <= 6 && !found; r++) {
      for (let dy = -r; dy <= r && !found; dy++) {
        for (let dx = -r; dx <= r && !found; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height && isWalk(nx, ny)) {
            gx = nx;
            gy = ny;
            found = true;
          }
        }
      }
    }
    if (!found) return [];
  }

  const smx = Math.floor(sx / MACRO_CELL_SIZE);
  const smy = Math.floor(sy / MACRO_CELL_SIZE);
  const gmx = Math.floor(gx / MACRO_CELL_SIZE);
  const gmy = Math.floor(gy / MACRO_CELL_SIZE);

  if (smx === gmx && smy === gmy) {
    return findGridPath(sx, sy, gx, gy, width, height, isWalk, 1200);
  }

  const totalMacro = macroW * macroH;
  ensureMacroBuffers(totalMacro);
  const gen = _mGen;
  const startKey = smy * macroW + smx;
  const goalKey = gmy * macroW + gmx;

  let heapLen = 0;
  const siftUp = (idx: number) => {
    const node = _mHeap[idx];
    const nodeF = _mF[node];
    while (idx > 0) {
      const pIdx = (idx - 1) >> 1;
      const pNode = _mHeap[pIdx];
      if (_mF[pNode] <= nodeF) break;
      _mHeap[idx] = pNode;
      _mHeapPos[pNode] = idx;
      idx = pIdx;
    }
    _mHeap[idx] = node;
    _mHeapPos[node] = idx;
  };
  const siftDown = (idx: number) => {
    const node = _mHeap[idx];
    const nodeF = _mF[node];
    const half = heapLen >> 1;
    while (idx < half) {
      let cIdx = (idx << 1) + 1;
      let cNode = _mHeap[cIdx];
      let cF = _mF[cNode];
      const rIdx = cIdx + 1;
      if (rIdx < heapLen) {
        const rNode = _mHeap[rIdx];
        const rF = _mF[rNode];
        if (rF < cF) {
          cIdx = rIdx;
          cNode = rNode;
          cF = rF;
        }
      }
      if (nodeF <= cF) break;
      _mHeap[idx] = cNode;
      _mHeapPos[cNode] = idx;
      idx = cIdx;
    }
    _mHeap[idx] = node;
    _mHeapPos[node] = idx;
  };
  const push = (node: number) => {
    const i = heapLen++;
    _mHeap[i] = node;
    _mHeapPos[node] = i;
    siftUp(i);
  };
  const pop = (): number => {
    const top = _mHeap[0];
    heapLen--;
    if (heapLen > 0) {
      const last = _mHeap[heapLen];
      _mHeap[0] = last;
      _mHeapPos[last] = 0;
      siftDown(0);
    }
    return top;
  };

  _mGStamp[startKey] = gen;
  _mG[startKey] = 0;
  _mF[startKey] = Math.hypot(gmx - smx, gmy - smy);
  _mCame[startKey] = -1;
  _mOpen[startKey] = gen;
  push(startKey);

  let bestNode = startKey;
  let bestDist = Math.hypot(gmx - smx, gmy - smy);
  let iter = 0;

  while (heapLen > 0 && iter++ < totalMacro + 64) {
    const cur = pop();
    _mOpen[cur] = 0;
    _mClosed[cur] = gen;
    if (cur === goalKey) {
      bestNode = cur;
      break;
    }
    const cx = cur % macroW;
    const cy = (cur - cx) / macroW;
    const dGoal = Math.hypot(gmx - cx, gmy - cy);
    if (dGoal < bestDist) {
      bestDist = dGoal;
      bestNode = cur;
    }
    const flags = macroGrid[cur];
    const curG = _mG[cur];

    for (let i = 0; i < 4; i++) {
      const dir = MACRO_CARDINALS[i];
      if ((flags & dir[2]) === 0) continue;
      const nx = cx + dir[0];
      const ny = cy + dir[1];
      if (nx < 0 || nx >= macroW || ny < 0 || ny >= macroH) continue;
      const nk = ny * macroW + nx;
      if (_mClosed[nk] === gen || (macroGrid[nk] & 1) === 0) continue;
      const tg = curG + 1;
      const eg = _mGStamp[nk] === gen ? _mG[nk] : Infinity;
      if (tg < eg) {
        _mCame[nk] = cur;
        _mGStamp[nk] = gen;
        _mG[nk] = tg;
        _mF[nk] = tg + Math.hypot(gmx - nx, gmy - ny);
        if (_mOpen[nk] !== gen) {
          _mOpen[nk] = gen;
          push(nk);
        } else {
          siftUp(_mHeapPos[nk]);
        }
      }
    }
  }

  // Reconstruct macro cell sequence
  const macroCells: Array<{ mx: number; my: number }> = [];
  let c = bestNode;
  while (c !== -1) {
    const mx = c % macroW;
    macroCells.push({ mx, my: (c - mx) / macroW });
    c = _mCame[c];
  }
  macroCells.reverse();

  if (macroCells.length <= 1) {
    return findGridPath(sx, sy, gx, gy, width, height, isWalk, 1400);
  }

  // Convert macro transitions into real walkable border-crossing waypoints
  const coarseWaypoints: Point2D[] = [];
  for (let i = 0; i < macroCells.length - 1; i++) {
    const a = macroCells[i];
    const b = macroCells[i + 1];
    coarseWaypoints.push(findBorderCrossingPoint(a.mx, a.my, b.mx, b.my, walkability, width, height));
  }
  if (bestNode === goalKey) {
    coarseWaypoints.push({ x: gx, y: gy });
  }

  // Refine the first 1..2 macro hops with exact tile A* so units steer cleanly around immediate obstacles,
  // then attach remaining coarse waypoints (which are refined incrementally as the unit advances).
  const refineIdx = Math.min(1, coarseWaypoints.length - 1);
  const firstTarget = coarseWaypoints[refineIdx];
  const localLeg = findGridPath(sx, sy, firstTarget.x, firstTarget.y, width, height, isWalk, 1100);
  const result = localLeg.length > 0 ? localLeg : [firstTarget];
  for (let i = refineIdx + 1; i < coarseWaypoints.length; i++) {
    result.push(coarseWaypoints[i]);
  }
  return result;
}
