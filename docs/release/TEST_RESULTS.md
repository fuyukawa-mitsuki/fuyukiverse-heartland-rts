# Test Results — FuyukiVerse 1935: The Promise of Heartland

**Execution Date**: 2027-01-02 (UTC)
**Environment**: Ubuntu 24.04 Linux VM, Node.js v22.23.5, Vitest v3.2.7, Vite v6.4.6, Headless Chromium (Chrome DevTools MCP)

---

## 1. Automated Verification Summary

| Suite | Command | Files | Tests | Result | Duration |
| :--- | :--- | :---: | :---: | :---: | :---: |
| TypeScript Typecheck | `npx tsc --noEmit` | All `src/` | — | **PASS (0 errors)** | ~3.0s |
| Production Bundle Build | `npm run build` | 2,405 modules | — | **PASS (`index` = 205.15 kB)** | 7.59s |
| Unit & Benchmark Suite | `npx vitest run` | 22 / 22 | **124 / 124** | **PASS** | 12.90s |
| 4-Tier E2E Suite | `npx vitest run --config tests/e2e/vitest.e2e.config.ts` | 18 / 18 | **92 / 92** | **PASS** | 6.99s |
| **TOTAL AUTOMATED** | — | **40 / 40** | **216 / 216** | **100% PASS** | **19.89s** |

---

## 2. Coverage Across All 15 Required QA Areas + v3.0 Systems

| # | Required QA Area | Verification Source | Result |
| :-: | :--- | :--- | :---: |
| 1 | Fresh installation & launch | `tier1/01`, `tier1/03`, `tier4/01`, live `http://127.0.0.1:5181/` | **PASS** |
| 2 | New game creation (Campaign + 2–8P Skirmish + Bridge Presets + 54-Nation Grand Strategy) | `tier1/04`, `tier3/03`, `largeMapMultiFactionAndBridges.test.ts`, live Chrome Campaign Hub + `512×512 4V4` Lobby | **PASS** |
| 3 | Complete match start to finish | `tier3/01`, `tier3/02`, `tier3/04-tactical-completion-lifecycle` | **PASS** |
| 4 | All core unit commands (Move, A-Move, Patrol, Guard, Hold, Retreat, Stop, 4 Formations, Groups `1–9`, Bridge Demolition `D` / Rebuild) | `commandsAndFormations.test.ts` (5/5), `largeMapMultiFactionAndBridges.test.ts` (5/5), `tier1/05` (12/12) | **PASS** |
| 5 | Construction & production (incl. `naval_pier` & `airfield` + 4 Naval/Air unit classes) | `tacticalEngine.test.ts` (15/15), `largeMapMultiFactionAndBridges.test.ts` (5/5), live 7-building 4-col CONSTRUCT dock | **PASS** |
| 6 | Resource economy (Strategic Upkeep/Stability/Resistance + CoH 3-Resource MP/AMMO/FUEL + 6 Field Upgrades) | `oobUpkeepAndWorldEvents.test.ts` (4/4), `coreResistanceAndBorders.test.ts` (4/4), `territoryEconomy.test.ts` (4/4), `fieldUpgradesAndZeroCheatAI.test.ts` (3/3) | **PASS** |
| 7 | Enemy AI (Autonomous Strategic Diplomacy/Naval/Air/Theaters + Multi-Slot Zero-Cheat Tactical AI) | `oobUpkeepAndWorldEvents.test.ts` (600-day sim), `strategicNavalAir.test.ts` (4/4), `fieldUpgradesAndZeroCheatAI.test.ts` (3/3) | **PASS** |
| 8 | Combat, Bridges & Victory conditions (Victory Tower, Strict FoW Annihilation, Naval Blockades/Shore Bombardment, 3-Hop CAS/Air Superiority) | `victoryModes.test.ts` (7/7), `largeMapMultiFactionAndBridges.test.ts` (5/5), `strategicNavalAir.test.ts` (4/4), `tier2/03` (8/8) | **PASS** |
| 9 | Save/load integrity (Compact v2 Strategic w/ Fleet & AirWing Tuples + Deterministic-Terrain `< 25 KB` `512×512` Tactical Saves + v1→v2 Campaign Progress) | `saveService.test.ts` (7/7), `tacticalSaveService.test.ts` (3/3), `campaignConsequences.test.ts` (4/4), `largeMapMultiFactionAndBridges.test.ts` | **PASS** |
| 10 | UI navigation & `1024×600` tablet ergonomics | Live Chrome DevTools (`1280×720` & `1024×600`): Campaign Hub + Bottom-Up Consequence Widget, `I-01` Bridge Battle (`0` clipped), `512×512 4V4` (`0` clipped), Grand Strategy `06 // AIR & NAVAL` (`0` console errors) | **PASS** |
| 11 | Settings & Campaign Consequence persistence | `tier3/04`, `campaignConsequences.test.ts` (4/4) | **PASS** |
| 12 | Long-duration stability | `oobUpkeepAndWorldEvents.test.ts` (600d Observe), `coreResistanceAndBorders.test.ts` (360d Observe), `tier4/02` (60d war), `tier4/03` (300s all 7 biomes) | **PASS** |
| 13 | Large-scale battles (`120` units + `512×512` 8-player 3-bridge battle) | `tacticalBenchmark.test.ts` (`Small 20 / Medium 60 / Large 120` + `512×512 8P`) | **PASS** |
| 14 | Performance & memory | `tacticalBenchmark.test.ts`: `120u p95=7.172ms`, `512×512 8P p50=0.808ms p95=3.958ms` (< 16.67ms 60 FPS target) | **PASS** |
| 15 | Build & dual-platform packaging (Web + Offline Android APK mirror) | `npm run build` (`205.15 kB` entry < `300 KB`), `tier1/02` (6/6), `tier4/04` (4/4) | **PASS** |

---

## 3. Defects Discovered & Fixed During v3.0 Verification Loop

1. **Strategic 4-Day AI Pulse Spike (`18×` slowdown, `356ms/day` -> `< 15ms/day`)**: Profiled 600-day Observe timeouts and discovered `setFleetMission()` unconditionally ran full 54-faction `computeSupplyStatus()` for every AI fleet on every 4-day pulse even when the mission had not changed. Short-circuited unchanged fleet missions, added `skipSupplyRefresh` batching for AI, and precomputed O(1) `alliedSet`/`warSet` sets inside `computeFactionSupplyMap()`, dropping 600-day Observe runtime well under budget.
2. **Strategic Daily Upkeep Parity (`CRIT-04`)**: Included `fleets` and `airWings` daily IC/Oil upkeep (`navalAirIc`/`navalAirOil`) in `tickStrategic` `rawUpkeep` so `getFactionDailyIncome` and `tickStrategic` match to `0.01`.
3. **Compact v2 Strategic Save Compression (`>= 4.0×`)**: Packed `StrategicFleet` and `StrategicAirWing` into compact tuple arrays (`CompactFleetTuple`, `CompactAirWingTuple`) with backward-compatible object hydration in `src/services/saveService.ts`.
4. **`512×512` Deterministic Tactical Save Budget (`< 25 KB`)**: Stripped regenerable `bridge.tiles`/`bankTiles` arrays when `proceduralTerrain` is present and re-attached them from deterministic map regeneration on restore (`src/services/tacticalSaveService.ts`).
5. **Visual Polish (`StrategicView.tsx`)**: Replaced raw `AIR_NAVAL` drawer header text with bilingual `06 // AIR & NAVAL` (`06 // ทัพเรือและอากาศ`).
