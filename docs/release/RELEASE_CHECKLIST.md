# Release Checklist — FuyukiVerse 1935: The Promise of Heartland

**Last Verified**: 2027-01-02 (UTC)
**Target Platforms**: Web (GitHub Pages) + Signed Offline Android APK (Capacitor 9)

| # | Release Gate | Status | Evidence |
| :-: | :--- | :---: | :--- |
| 1 | Game launches cleanly on Web & offline Android shell | **DONE** | Live `http://127.0.0.1:5181/` verified + Tier 1/4 smoke tests PASS |
| 2 | Complete RTS match playable start to finish (CoH pacing, `128–512` maps, `2–8` players, bridges, naval/air, victory/defeat) | **DONE** | `largeMapMultiFactionAndBridges.test.ts` (5/5), `victoryModes.test.ts` (7/7), Tier 3.4 lifecycle PASS |
| 3 | Full Tactical Controls (Move, A-Move `Q`, Patrol `P`, Guard `F`, Hold `G`, Retreat `R`, Stop `X`, Demolition `D`, 4 Formations `V`, Groups `1–9`, Speed `0.5×–2×`) | **DONE** | `commandsAndFormations.test.ts` (5/5) + live `I-01` & `512×512 4V4` HUD verification PASS |
| 4 | Zero-Cheat Multi-Slot Enemy AI (`Recruit / Commander / Marshal`) & Strategic Naval/Air AI | **DONE** | `fieldUpgradesAndZeroCheatAI.test.ts` (3/3), `strategicNavalAir.test.ts` (4/4), `oobUpkeepAndWorldEvents.test.ts` (4/4) |
| 5 | Tactical Save/Load (`< 25 KB` `512×512` deterministic saves, 5 Slots + `F5`/`F9`), Compact v2 Strategic Saves (with Fleet/AirWing Tuples) & v1→v2 Campaign Progress | **DONE** | `tacticalSaveService.test.ts` (3/3), `saveService.test.ts` (7/7), `campaignConsequences.test.ts` (4/4) |
| 6 | Swiss-Editorial UI, Campaign Briefing OST, Bottom-Up Consequence Widget, `06 // AIR & NAVAL` Drawer & `1024×600` Tablet Ergonomics | **DONE** | Live Chrome `1280×720` & `1024×600` (`0` clipped buttons, `0` console errors across all 4 flows) |
| 7 | Performance Verified (`20 / 60 / 120` units + `512×512` 8-player 3-bridge battle) | **DONE** | `tacticalBenchmark.test.ts`: `120u p95 = 7.172 ms`; `512×512 8P p50 = 0.808 ms`, `p95 = 3.958 ms` (< 16.67 ms 60 FPS target) |
| 8 | Zero Known Release-Blocking Defects | **DONE** | 0 critical defects; **216/216** automated tests passing (40/40 test files) |
| 9 | Initial Entry JS Bundle `< 300 KB` & Offline Android Asset Parity | **DONE** | `index-CUTjzWE1.js` = `205.15 kB` (`56.77 kB` gzip); `android/app/src/main/assets/public/` mirrored & verified by Tier 4.4 |
| 10 | Asset Usage Rights & Clean Keystore Hygiene | **DONE** | 100% original procedural audio, original FuyukiVerse brand assets & bespoke generated sprites; zero committed keystores |
| 11 | Release Docs & `docs/GAME_DESIGN_DOCUMENT.md` Synchronized | **DONE** | All 7 release governance docs + `GAME_DESIGN_DOCUMENT.md` Section 7.7 updated with verified numbers |
| 12 | Dual-Platform GitHub Actions Release Pipeline Green | **IN PROGRESS** | Verified immediately upon push to `origin/main` via `gh run watch` |
