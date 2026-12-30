# Performance Report — FuyukiVerse 1935: The Promise of Heartland

**Measurement Date**: 2026-12-30 (UTC)
**Build**: Vite v6.4.6 production build (`npm run build`)

---

## 1. Engine Simulation Benchmarks (`src/engine/tactical/__tests__/tacticalBenchmark.test.ts`)

Measured over **300 active combat ticks** (`dt = 0.05s`, Marshal Zero-Cheat AI active every 15 ticks, both armies ordered into central clash with `wedge` vs `line` formations, binary-heap A*, cached walkability bitmask, and uniform spatial hash grid `SPATIAL_CELL_SIZE = 4`):

| Battle Scale | Active Units | p50 Tick Time | p95 Tick Time | Max Tick Spike | 60 FPS Budget (`16.67 ms`) | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Small Battle** | 20 units | **0.224 ms** | **1.535 ms** | 9.712 ms | 9.2% of budget | **PASS** |
| **Medium Battle** | 60 units | **0.546 ms** | **2.211 ms** | 7.991 ms | 13.3% of budget | **PASS** |
| **Large Battle** | 120 units | **1.439 ms** | **2.697 ms** | 13.233 ms | 16.2% of budget | **PASS** |

*Note*: Max spikes occur exclusively on the initial army-wide A* order dispatch tick; steady-state combat ticks stay under `2.7 ms` even at **120 active units**.

---

## 2. Production Bundle Size Breakdown

| Asset | Raw Size | Gzip Size | Budget / Notes |
| :--- | :---: | :---: | :--- |
| `dist/assets/index-BtXXIwux.js` (Initial Entry) | **282.89 kB** | **78.33 kB** | **PASS** (strictly `< 300 KB` budget) |
| `dist/assets/react-vendor-LulYhd5F.js` | 223.23 kB | 69.25 kB | Shared React runtime |
| `dist/assets/TacticalView-C2SxG44S.js` | 181.59 kB | 50.51 kB | Lazy-loaded on battle entry |
| `dist/assets/StrategicView-Cu7aeGNK.js` | 76.62 kB | 19.90 kB | Lazy-loaded on Mode 01 entry |
| `dist/assets/pixi-vendor-CDyQaLfV.js` | 618.19 kB | 180.47 kB | Lazy-loaded PixiJS v8 WebGL |
| `dist/assets/world-data-DzVGtcbW.js` | 812.62 kB | 191.45 kB | Lazy-loaded 1,787-province Voronoi geometry |
| `dist/assets/index-C89S48fF.css` | 45.12 kB | 8.33 kB | Swiss-Editorial Tailwind CSS |

---

## 3. Live Browser Runtime & Memory Telemetry (Chrome DevTools MCP)

Measured on live Vite production preview (`http://127.0.0.1:5178/`):

| Viewport | Renderer Environment | Measured JS Heap | Live RAF Avg / p95 | Console Errors | Layout Clipping |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Desktop (`1280×720`)** | Headless Chromium / SwiftShader CPU WebGL (`ANGLE Vulkan SwiftShader`) | **22.55 MB** used / 84.06 MB total | `70.06 ms` avg (`14.3 FPS`, CPU software rasterizer) | **0 errors** | None (`overflowX: false`) |
| **Tablet (`1024×600`)** | Headless Chromium / SwiftShader CPU WebGL | **27.12 MB** used | CPU software rasterizer | **0 errors** | **0 clipped buttons** (`overflowX: false`) |

### Honest Hardware Note
- Simulation CPU overhead (`0.22–1.44 ms` p50 across 20–120 units) and JS heap memory (`22–27 MB`) are verified well within **60 FPS Desktop** and **30+ FPS Tablet** budgets.
- Because the automated Linux VM has no physical GPU, Chrome falls back to **SwiftShader software WebGL** (`14.3 FPS` software rasterization). Real hardware GPU Desktop (`>= 60 FPS`) and physical Android APK (`>= 30 FPS`) frame-rate validation remains an honest hardware-verification item (see `KNOWN_ISSUES.md`).

---

## 4. Key Optimizations Applied

1. **Zero-Allocation Binary-Heap A*** (`src/engine/tactical/isoMath.ts`): Replaced `O(N)` open-set scans and per-call `Map`/`Set` allocations with module-level generation-stamped `Uint32Array` / `Float32Array` / `Int32Array` buffers and a binary min-heap (`O(log N)` pop & decrease-key).
2. **Cached Walkability Bitmask** (`src/engine/tactical/tacticalEngine.ts`): Added `walkabilityCache: Uint8Array` invalidated lazily via `walkabilityDirty = true` on building placement or destruction, eliminating repeated building-footprint scans inside A* and spawn checks.
3. **Uniform Spatial Hash Grid** (`SPATIAL_CELL_SIZE = 4` tiles): Replaced `O(N²)` target acquisition and unit separation loops with `O(N)` 3×3 neighborhood bucket lookups.
4. **In-Place Array Compaction**: Eliminated per-tick `.filter()` GC churn on `particles`, `muzzleFlashes`, `floatingCallouts`, and `treadTracks`.
5. **Bounded `tickTactical()` Sub-Stepping**: Clamps `dt * gameSpeed <= 0.25s` and sub-steps at `<= 0.05s` for deterministic `0.5×–2×` speed with zero projectile tunneling.
