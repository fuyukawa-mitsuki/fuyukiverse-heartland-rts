# Test Results — FuyukiVerse 1935: The Promise of Heartland

**Execution Date**: 2027-01-02 (UTC)
**Environment**: Ubuntu 24.04 Linux VM, Node.js v22.23.5, Vitest v3.2.7, Vite v6.4.6, Headless Chromium (Chrome DevTools MCP)

---

## 1. Automated Verification Summary

| Suite | Command | Files | Tests | Result | Duration |
| :--- | :--- | :---: | :---: | :---: | :---: |
| TypeScript Typecheck | `npx tsc --noEmit` | All `src/` | — | **PASS (0 errors)** | ~3.0s |
| Production Bundle Build | `npm run build` | 2,409 modules | — | **PASS (`index` = 240.41 kB)** | 7.27s |
| Unit & Benchmark Suite | `npx vitest run` | 26 / 26 | **136 / 136** | **PASS** | 21.32s |
| 4-Tier E2E Suite | `npx vitest run --config tests/e2e/vitest.e2e.config.ts` | 18 / 18 | **92 / 92** | **PASS** | 9.85s |
| **TOTAL AUTOMATED** | — | **44 / 44** | **228 / 228** | **100% PASS** | **31.17s** |

---

## 2. Coverage Across All 15 Required QA Areas + v1.2.17 Systems

| # | Required QA Area | Verification Source | Result |
| :-: | :--- | :--- | :---: |
| 1 | Fresh installation & launch + Clickable Version Changelog (`v1.2.17 · 2027-01-02`) | `tier1/01`, `tier1/03`, `tier4/01`, `changelogAndAuf.test.ts` (2/2), live `http://127.0.0.1:5182/` | **PASS** |
| 2 | New game creation (10,986-Province / 842-State Grand Strategy + AUF Alignment + 2–8P Skirmish + Bridge Presets) | `statesAnd10kMap.test.ts` (3/3), `mapConnectivity.test.ts` (5/5), `tier1/04`, `tier3/03`, live Chrome Nation Select AUF (`JPN/MNG/THA/INC/IRN`) | **PASS** |
| 3 | Complete match start to finish | `tier3/01`, `tier3/02`, `tier3/04-tactical-completion-lifecycle` | **PASS** |
| 4 | All core unit commands (Move, A-Move, Patrol, Guard, Hold, Retreat, Stop, 4 Formations, Groups `1–9`, Bridge Demolition `D` / Rebuild) | `commandsAndFormations.test.ts` (5/5), `largeMapMultiFactionAndBridges.test.ts` (5/5), `tier1/05` (12/12) | **PASS** |
| 5 | Construction & production (HOI4 6 State Buildings + 3 Province Buildings + Tactical `naval_pier` & `airfield`) | `stateBuildingsAndMigration.test.ts` (3/3), `tacticalEngine.test.ts` (15/15), `largeMapMultiFactionAndBridges.test.ts` (5/5), live Unified State+Province Inspector | **PASS** |
| 6 | Resource economy (State/Province IC/MP/Oil, Strategic Upkeep/Stability/Resistance + CoH 3-Resource MP/AMMO/FUEL + 6 Field Upgrades) | `stateBuildingsAndMigration.test.ts` (3/3), `oobUpkeepAndWorldEvents.test.ts` (4/4), `coreResistanceAndBorders.test.ts` (4/4), `territoryEconomy.test.ts` (4/4) | **PASS** |
| 7 | Enemy AI & HOI4 Peace Conferences (Multi-Round Capitulation Bidding + Mid-War Bilateral Treaties + Anti-Bordergore Treaty-Port Claims) | `peaceConference.test.ts` (4/4), `oobUpkeepAndWorldEvents.test.ts` (600-day sim), `strategicNavalAir.test.ts` (4/4), `fieldUpgradesAndZeroCheatAI.test.ts` (3/3) | **PASS** |
| 8 | Combat, Bridges & Victory conditions (Encirclement `-35%`, Victory Tower, Strict FoW Annihilation, Naval Blockades/Shore Bombardment, 3-Hop CAS) | `victoryModes.test.ts` (7/7), `largeMapMultiFactionAndBridges.test.ts` (5/5), `strategicNavalAir.test.ts` (4/4), `tier1/04`, `tier3/02` | **PASS** |
| 9 | Save/load integrity (Compact v3 Strategic `334 KB` + Auto v2→v3 Migration + Deterministic-Terrain `< 25 KB` `512×512` Tactical Saves) | `saveService.test.ts` (7/7), `stateBuildingsAndMigration.test.ts` (3/3), `tacticalSaveService.test.ts` (3/3), `campaignConsequences.test.ts` (4/4) | **PASS** |
| 10 | UI navigation & `1024×600` tablet ergonomics | Live Chrome DevTools (`1280×720` & `1024×600`): Changelog Modal, Nation Select AUF, 10k Hybrid Canvas+SVG Map (`STATES` mode), Unified State+Province Inspector & Peace Conference Modal (`0` clipped buttons, `0` console errors) | **PASS** |
| 11 | Settings & Campaign Consequence persistence | `tier3/04`, `campaignConsequences.test.ts` (4/4) | **PASS** |
| 12 | Long-duration stability (10,986 provinces) | `oobUpkeepAndWorldEvents.test.ts` (600d Observe, 19.58s), `coreResistanceAndBorders.test.ts` (360d Observe, 16.35s), `tier4/02` (60d war), `tier4/03` (300s all 7 biomes) | **PASS** |
| 13 | Large-scale battles (`120` units + `512×512` 8-player 3-bridge battle) | `tacticalBenchmark.test.ts` (`Small 20 / Medium 60 / Large 120` + `512×512 8P`) | **PASS** |
| 14 | Performance & memory | `tacticalBenchmark.test.ts`: `120u p95=11.262ms`, `512×512 8P p50=0.726ms p95=8.533ms`; 10k Strategic tick `~14.7ms/day` via WeakMap dense array + zero-GC `Int16Array` supply BFS | **PASS** |
| 15 | Build & dual-platform packaging (Web + Offline Android APK mirror) | `npm run build` (`240.41 kB` entry < `300 KB`), `tier1/02` (6/6), `tier4/04` (4/4) | **PASS** |

---

## 3. Defects Discovered & Fixed During v1.2.17 Verification Loop

1. **Hybrid Map Viewport Height Collapse (`StrategicMapRenderer.ts`)**: Live Chrome DevTools visual audit caught `mountEl.style.position = 'relative'` overriding Tailwind's `absolute inset-0`, collapsing `<canvas>` and `<svg>` to `height: 0`. Fixed by checking `window.getComputedStyle(mountEl).position === 'static'`, restoring full `1280×720` / `1024×600` Hybrid Canvas+SVG rendering.
2. **Encircled Foreign-Capital Supply Exploit (`strategicEngine.ts`)**: Initializing `supplyDepot = true` on `tpl.isCapital` gave encircled foreign invaders inside a captured enemy capital self-supply. Scoped initial `supplyDepot` to `tpl.isTreatyPort` (capitals already self-supply their own owner via `FACTIONS[fid].capitalId`).
3. **10,986-Province Simulation Speedup (`3.9×`, `78.4ms/day` → `14.7ms/day`)**: Added WeakMap-cached dense `getFastProvinceArray`, inline core economy fast-path, zero-GC `computeSupplyStatusFast` (`Int16Array` + coalition-deduplicated BFS), and geographically nearest frontline AI selection.
4. **Post-Treaty Evacuation Stack Pileup (`peaceConference.ts` & `strategicAI.ts`)**: Added evacuated-army dispersal across adjacent non-DMZ friendly tiles + automatic `consolidateProvinceArmies` in `executePeaceTreaty`, plus AI dispersal of `>3` idle stacks per province.
5. **Local Version Stamp & Tooltip Polish (`vite.config.ts` & `StrategicView.tsx`)**: Updated local fallback version code to `17` (`v1.2.17`) and switched `.replace('_', ' ')` to `.replace(/_/g, ' ')` in the State building tooltip.
