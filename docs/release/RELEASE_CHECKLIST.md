# Release Checklist — FuyukiVerse 1935: The Promise of Heartland

**Last Verified**: 2026-12-30 (UTC)
**Target Platforms**: Web (GitHub Pages) + Signed Offline Android APK (Capacitor 9)

| # | Release Gate | Status | Evidence |
| :-: | :--- | :---: | :--- |
| 1 | Game launches cleanly on Web & offline Android shell | **DONE** | Live `http://127.0.0.1:5178/` verified + Tier 1/4 smoke tests PASS |
| 2 | Complete RTS match playable start to finish (Economy, Build, Produce, Research, Combat, Victory/Defeat) | **DONE** | Tier 3.4 lifecycle E2E + `victoryModes.test.ts` + `territoryEconomy.test.ts` PASS |
| 3 | Full Tactical Controls (Select, Box, Move, A-Move `Q`, Patrol `P`, Guard `F`, Hold `G`, Retreat `R`, Stop `X`, 4 Formations `V`, Groups `1–9`, Speed `0.5×–2×`) | **DONE** | `commandsAndFormations.test.ts` (5/5) + live HUD verification PASS |
| 4 | Zero-Cheat Enemy AI (`Recruit / Commander / Marshal`) | **DONE** | `fieldUpgradesAndZeroCheatAI.test.ts` verifies identical resource rules + scouting, defense scramble, rebuild, counter-composition, upgrades & legal General Ability |
| 5 | Mid-Battle Tactical Save/Load (5 Slots + `F5`/`F9` Quick-Save + Home/Skirmish Resume) & Campaign Saves | **DONE** | `tacticalSaveService.test.ts` (3/3), `saveService.test.ts` (7/7), live Pause Menu save verified |
| 6 | Swiss-Editorial UI, Pause Menu, Settings & Accessibility (`panSpeed`, `healthBarMode`, `colorblindPalette`) | **DONE** | Live Chrome `1280×720` & `1024×600` (`0` clipped buttons, `0` console errors) |
| 7 | Performance Verified (Small 20 / Medium 60 / Large 120 units) | **DONE** | `tacticalBenchmark.test.ts`: `p95 = 2.697 ms` at 120 active units; JS Heap `22.5–27.1 MB` |
| 8 | Zero Known Release-Blocking Defects | **DONE** | 0 critical defects; 198/198 automated tests passing (incl. 600-day NZL Observe & Day-1512 migration) |
| 9 | Initial Entry JS Bundle `< 300 KB` & Offline Android Asset Parity | **DONE** | `index-C2Mr5zk_.js` = `182.58 kB` (`49.81 kB` gzip); `android/app/src/main/assets/public/` mirrored & verified by Tier 4.4 |
| 10 | Asset Usage Rights & Clean Keystore Hygiene | **DONE** | 100% original procedural audio, original FuyukiVerse brand assets & bespoke generated sprites; zero committed keystores |
| 11 | Release Docs, `README.md`, & `docs/GAME_DESIGN_DOCUMENT.md` Synchronized | **DONE** | All release governance docs + `GAME_DESIGN_DOCUMENT.md` Section 7.6 updated with verified numbers |
| 12 | Dual-Platform GitHub Actions Release Pipeline Green | **IN PROGRESS** | Verified immediately upon push to `origin/main` via `gh run watch` |
