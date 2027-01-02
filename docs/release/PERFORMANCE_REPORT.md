# Performance Report — FuyukiVerse 1935: The Promise of Heartland

**Measurement Date**: 2027-01-02 (UTC)
**Build**: Vite v6.4.6 production build (`npm run build`)

---

## 1. Engine Simulation Benchmarks (`src/engine/tactical/__tests__/tacticalBenchmark.test.ts`)

Measured over **300 active combat ticks** (`dt = 0.05s`, Marshal Zero-Cheat AI active, binary-heap + 2-level Hierarchical A* (`16×16` macro portals), cached walkability bitmask, and uniform spatial hash grid `SPATIAL_CELL_SIZE = 4`):

| Battle Scale | Map & Slots | Active Units | p50 Tick Time | p95 Tick Time | Max Tick Spike | 60 FPS Budget (`16.67 ms`) | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Small Battle** | `128×128` 2P | 20 units | **0.262 ms** | **2.575 ms** | 6.911 ms | 15.4% of budget | **PASS** |
| **Medium Battle** | `128×128` 2P | 60 units | **0.828 ms** | **5.743 ms** | 11.591 ms | 34.5% of budget | **PASS** |
| **Large Battle** | `128×128` 2P | 120 units | **2.162 ms** | **7.172 ms** | 13.908 ms | 43.0% of budget | **PASS** |
| **v3.0 Mega Battle** | **`512×512` 8P (3 Bridges)** | **62 units (8 AI/Human slots)** | **0.808 ms** | **3.958 ms** | 18.901 ms | **23.7% of budget** | **PASS** |

*Note*: Even on a full **`512×512` 8-player bridge battlefield (262,144 tiles)**, steady-state simulation stays at **`0.808 ms` p50 / `3.958 ms` p95** thanks to 2-level Hierarchical A*, O(1) spatial hashing, and viewport-local Fog-of-War.

---

## 2. Production Bundle Size Breakdown

| Asset | Raw Size | Gzip Size | Budget / Notes |
| :--- | :---: | :---: | :--- |
| `dist/assets/index-CUTjzWE1.js` (Initial Entry) | **205.15 kB** | **56.77 kB** | **PASS** (strictly `< 300 KB` budget) |
| `dist/assets/react-vendor-LulYhd5F.js` | 223.23 kB | 69.25 kB | Shared React runtime |
| `dist/assets/CampaignConsequenceWidget-9RcZcV5p.js` | 186.28 kB | 53.72 kB | Lazy-loaded Campaign/Tactical shared chunk |
| `dist/assets/strategic-engine-b0l7yEqN.js` | 182.61 kB | 53.18 kB | Lazy-loaded Grand Strategy simulation + Naval/Air |
| `dist/assets/TacticalView-D1Yrg84v.js` | 136.25 kB | 35.90 kB | Lazy-loaded Tactical RTS HUD & PixiJS renderer |
| `dist/assets/StrategicView-DJ7YiQbu.js` | 101.32 kB | 25.69 kB | Lazy-loaded Grand Strategy SVG HUD |
| `dist/assets/SkirmishSetup-COsXTrGb.js` | 29.02 kB | 6.92 kB | Lazy-loaded Campaign Hub & 2–8P Skirmish Lobby |
| `dist/assets/pixi-vendor-CDyQaLfV.js` | 618.19 kB | 180.47 kB | Lazy-loaded PixiJS v8 WebGL |
| `dist/assets/world-data-DzVGtcbW.js` | 812.62 kB | 191.45 kB | Lazy-loaded 1,787-province Voronoi geometry |
| `dist/assets/index-Cw3l_twd.css` | 46.62 kB | 8.61 kB | Swiss-Editorial Tailwind CSS |

---

## 3. Live Browser Runtime Verification (Chrome DevTools MCP)

Measured on live Vite production preview (`http://127.0.0.1:5181/`):

| Screen / Scenario | Viewport | Console Errors | Layout Clipping | Verified Features |
| :--- | :---: | :---: | :---: | :--- |
| **Campaign Hub + Expanded Bottom-Up Consequence Widget** | `1280×720` | **0** | **0 clipped** | 3 campaigns, 3 canonical characters, `1935 BRIEFING OST`, `I-01 BRIDGE 128`, slide-up widget (`top=516, bottom=720`) |
| **Campaign `I-01` Bridge Viaduct (`128×128`)** | `1280×720` & `1024×600` | **0** | **0 clipped** | Chunked PixiJS isometric bridge, `BR-1..3` pills, `BLOW SPAN [D]` strip, 7-building 4-col dock (`naval_pier` + `airfield`), battle consequence widget |
| **Skirmish `512×512` `4V4` Twin Spans Lobby & Live Battle** | `1280×720` | **0** | **0 clipped** | 8 color-coded command slots, `ADAPTIVE POP CAP: 12/SLOT`, `multi-slot-scoreboard` (`8` Great Powers), 5 VPs, 3 bridges |
| **Grand Strategy `GBR` + `06 // AIR & NAVAL` Drawer** | `1280×720` | **0** | **0 clipped** | 36 seeded fleets & 70 air wings, Fleet/Air SVG badges, 3-hop dashed air range ring (`266` ring segments over Europe) |

### Honest Hardware Note
- Simulation CPU overhead (`0.81 ms` p50 on `512×512` 8-player bridge battles; `2.16 ms` p50 at 120 units) is well within **60 FPS Desktop** and **30+ FPS Tablet** budgets.
- Because the automated Linux VM has no physical GPU, Chrome uses **SwiftShader software WebGL** (`~12–14 FPS` software rasterization). Real hardware GPU Desktop (`>= 60 FPS`) and physical Android APK (`>= 30 FPS`) frame-rate validation remains tracked in `KNOWN_ISSUES.md`.

---

## 4. Key v3.0 Performance Optimizations Applied

1. **`32×32`-Tile Virtual PixiJS Terrain Chunk Streaming** (`src/renderers/IsometricBattleRenderer.ts`): Renders only camera-visible chunks (`<= 64` LRU cached offscreen textures) instead of full-map bitmaps, keeping `512×512` VRAM constant and zero-freeze.
2. **2-Level Hierarchical A*** (`src/engine/tactical/isoMath.ts`): Automatically builds a `16×16` macro-region portal graph on maps `> 128×128`, invalidating only the touched regions on bridge destruction/rebuild.
3. **Viewport-Local Fog-of-War & Camera-Frustum Entity Culling** (`IsometricBattleRenderer.ts`): Updates only visible fog tiles and hides off-screen PixiJS unit/building sprites.
4. **O(1) Precomputed `alliedSet`/`warSet` & Batched Fleet Supply Refresh** (`src/engine/strategic/strategicEngine.ts`, `strategicAI.ts`): Eliminated `~500k` per-pass string allocations in `computeFactionSupplyMap` and fixed an `18×` AI naval pulse spike (`356ms` -> `< 15ms`), allowing full 600-day global 54-nation simulations to finish in `~11.8s`.
