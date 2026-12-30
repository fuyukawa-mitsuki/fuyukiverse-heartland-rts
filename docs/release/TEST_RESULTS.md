# Test Results — FuyukiVerse 1935: The Promise of Heartland

**Execution Date**: 2026-12-30 (UTC)
**Environment**: Ubuntu 24.04 Linux VM, Node.js v22.23.5, Vitest v3.2.7, Vite v6.4.6, Headless Chromium (Chrome DevTools MCP)

---

## 1. Automated Verification Summary

| Suite | Command | Files | Tests | Result | Duration |
| :--- | :--- | :---: | :---: | :---: | :---: |
| TypeScript Typecheck | `npm run typecheck` | All `src/` | — | **PASS (0 errors)** | ~3.0s |
| Production Bundle Build | `npm run build` | 2,403 modules | — | **PASS (`index` = 183.19 kB)** | 7.45s |
| Unit & Benchmark Suite | `npx vitest run` | 19 / 19 | **110 / 110** | **PASS** | 12.54s |
| 4-Tier E2E Suite | `npx vitest run --config tests/e2e/vitest.e2e.config.ts` | 18 / 18 | **92 / 92** | **PASS** | 5.62s |
| **TOTAL AUTOMATED** | — | **37 / 37** | **202 / 202** | **100% PASS** | **18.16s** |

---

## 2. Coverage Across All 15 Required QA Areas

| # | Required QA Area | Verification Source | Result |
| :-: | :--- | :--- | :---: |
| 1 | Fresh installation & launch | `tier1/01-brand-icons-splash`, `tier1/03-homepage-dual-entry`, `tier4/01-dist-artifact-smoke`, live `http://127.0.0.1:5179/` | **PASS** |
| 2 | New game creation (Campaign + Skirmish + Flashpoints) | `tier1/04-grand-strategy-core`, `tier3/03-homepage-flashpoint-skirmish-flow`, live NZL Observe + Flashpoint launch | **PASS** |
| 3 | Complete match start to finish | `tier3/01`, `tier3/02`, `tier3/04-tactical-completion-lifecycle` | **PASS** |
| 4 | All core unit commands (Move, A-Move, Patrol, Guard, Hold, Retreat, Stop, 4 Formations, Groups 1–9) | `commandsAndFormations.test.ts` (5/5), `tier1/05-tactical-rts-core` (12/12), live HUD check | **PASS** |
| 5 | Construction & production | `tacticalEngine.test.ts` (15/15), `tier1/05-tactical-rts-core` (HIGH-04 walkable spawns) | **PASS** |
| 6 | Resource economy (Strategic Daily Upkeep/Stability Cascade + CoH 3-Resource MP/AMMO/FUEL + 8 Sectors + 6 Field Upgrades) | `oobUpkeepAndWorldEvents.test.ts` (4/4), `territoryEconomy.test.ts` (4/4), `fieldUpgradesAndZeroCheatAI.test.ts` (3/3) | **PASS** |
| 7 | Enemy AI (Autonomous Strategic Diplomacy/Theaters/Fiscal Discipline + Zero-Cheat Tactical Recruit/Commander/Marshal) | `oobUpkeepAndWorldEvents.test.ts` (600-day Observe sim), `fieldUpgradesAndZeroCheatAI.test.ts` | **PASS** |
| 8 | Combat & victory conditions (Victory Tower, Strict FoW Annihilation, Campaign modes, Strategic Upkeep Combat Penalties) | `victoryModes.test.ts` (7/7), `tier2/03-tactical-boundaries` (8/8 incl. HIGH-09 FoW), `oobUpkeepAndWorldEvents.test.ts` | **PASS** |
| 9 | Save/load integrity (Campaign + Legacy v2 OOB Migration + 5-Slot Tactical + Quick-Save F5/F9 + RLE Fog) | `saveService.test.ts` (7/7), `oobUpkeepAndWorldEvents.test.ts` (Day-1512 migration), `tacticalSaveService.test.ts` (3/3), `tier3/04`, `tier4/02` | **PASS** |
| 10 | UI navigation & `1024×600` tablet ergonomics | Live Chrome DevTools MCP (`1280×720` & `1024×600`): Strategic OOB/Observe HUD + Tactical HUD, `overflowX=false`, `clippedButtons=[]`, 0 console errors | **PASS** |
| 11 | Settings persistence (Audio, Quality, Pan Speed, Health Bar Mode, Colorblind Palette) | `tier3/04-tactical-completion-lifecycle`, live SettingsDrawer Section 04 verified | **PASS** |
| 12 | Long-duration stability | `oobUpkeepAndWorldEvents.test.ts` (600-day full-world NZL Observe sim), `tier4/02-world-war-60day-sim` (60-day global war), `tier4/03-tactical-300s-all-biomes` (300s across all 7 biomes) | **PASS** |
| 13 | Large-scale battles (120+ active units) | `tacticalBenchmark.test.ts` (Small 20 / Medium 60 / Large 120 units × 300 ticks) | **PASS** |
| 14 | Performance & memory | `tacticalBenchmark.test.ts` (`p50=1.518ms`, `p95=5.840ms` at 120u) + live Chrome JS Heap (`22.55–27.12 MB`) | **PASS** |
| 15 | Build & dual-platform packaging (Web + Android APK mirror) | `npm run build` (`182.58 kB` entry via `strategic-engine` split chunk), `tier1/02-build-bundle-ci` (6/6), `tier4/04-dual-platform-parity` (4/4) | **PASS** |

---

## 3. Defects Discovered & Fixed During QA Loop

1. **HIGH-09 Regression Caught by Tier 2 E2E**: New AI active scouting dispatched a lone enemy unit even when enemy structures had been stripped (`enemyBuildings.length === 0`), causing it to walk into artillery's 6-tile sight radius inside the FoW test. Fixed by guarding Section 8 when `enemyBuildings.length === 0 && visiblePlayerUnits.length === 0` and initializing `nextThinkSec` to the true difficulty cadence.
2. **HIGH-04 Early-Rush Regression Caught by Tier 1 E2E**: `scoutTargets` ordered `victoryPoints[0]` (player's home VP) ahead of enemy-side sectors, causing early AI squads to dive into player rally points at `t=0.9s`. Fixed by sorting scout targets near-to-far from enemy HQ.
3. **Bundle Coupling Caught Before Build**: `tacticalSaveService.ts` initially imported `rebuildWalkabilityCache` from `tacticalEngine.ts`; fixed via lazy walkability rebuild (`walkabilityDirty: true`). Also split `src/engine/strategic/` + `src/data/events.ts` into the `strategic-engine` Vite chunk, reducing `index-*.js` from `282.89 kB` down to `182.58 kB`.
4. **MED-13 Keydown Guard Regex**: Restored direct `if (settingsOpen || isSettingsOpen) return;` guard in `TacticalView.tsx`.
5. **Grand Strategy Unit Spam, Frozen Post-1935 Events & Diagonal Map Stacks (v2.3)**: Fixed via 4-tier OOB hierarchy (`Brigade→Division→Army≤24→Army Group≤5→Theater`), daily IC/Oil/MP military upkeep with soft Force Limit & whole-nation deficit cascade, 20 canonical 1935–1940 crisis events + recurring dynamic flashpoints, autonomous bot diplomacy (bloc invites, wars with Bloc Call-to-Arms, Lend-Lease, war-exhaustion ceasefires), single combined Swiss NATO province-faction SVG badges, `OBSERVE` mode, legacy v2 save auto-migration, and `1024×600` Inspector clearance (`lg:max-h-[calc(100dvh-260px)]`).
