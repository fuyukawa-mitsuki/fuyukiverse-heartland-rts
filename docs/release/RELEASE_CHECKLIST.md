# Release Checklist — FuyukiVerse 1935: The Promise of Heartland

**Last Verified**: 2027-01-02 (UTC)
**Target Platforms**: Web (GitHub Pages) + Signed Offline Android APK (Capacitor 9)

| # | Release Gate | Status | Evidence |
| :-: | :--- | :---: | :--- |
| 1 | Game launches cleanly on Web & offline Android shell + Clickable Version Badges (`v1.2.17 · 2027-01-02`) | **DONE** | Live `http://127.0.0.1:5182/` verified + `changelogAndAuf.test.ts` (2/2) + Tier 1/4 smoke tests PASS |
| 2 | 10,986-Province / 842-State World Map, Hybrid Canvas+SVG (`Nation > State > Province` Borders), `AUF` Alignment (`THA`/`INC`/`IRN`) & Complete Tactical RTS (`128–512` maps, `2–8` players, bridges, naval/air) | **DONE** | `statesAnd10kMap.test.ts` (3/3), `mapConnectivity.test.ts` (5/5), `largeMapMultiFactionAndBridges.test.ts` (5/5), Tier 3.4 lifecycle PASS |
| 3 | HOI4 State-Level (`6`) vs Province-Level (`3`) Buildings, Unified Split Inspector & Full Tactical Controls | **DONE** | `stateBuildingsAndMigration.test.ts` (3/3), `commandsAndFormations.test.ts` (5/5), live Unified Inspector audit PASS |
| 4 | HOI4 Capitulation Peace Conferences & Mid-War Bilateral Treaties (State Transfers, Anti-Bordergore Treaty-Port Claims, Puppets, Liberation, Reparations, DMZ, 365-Day Truces) | **DONE** | `peaceConference.test.ts` (4/4) + live Chrome `PeaceConferenceModal` SVG preview & AI acceptance breakdown PASS |
| 5 | Compact v3 Strategic Saves (`334 KB`) + Auto v2→v3 Migration, `< 25 KB` `512×512` Tactical Saves & v1→v2 Campaign Progress | **DONE** | `saveService.test.ts` (7/7), `stateBuildingsAndMigration.test.ts` (3/3), `tacticalSaveService.test.ts` (3/3), `campaignConsequences.test.ts` (4/4) |
| 6 | Swiss-Editorial UI, Searchable Changelog Archive, `STATES` Map Mode, Peace Conference Modal & `1024×600` Tablet Ergonomics | **DONE** | Live Chrome `1280×720` & `1024×600` (`0` clipped buttons, `0` console errors across all flows) |
| 7 | Performance Verified (`10,986` Provinces + `120` Units + `512×512` 8-Player 3-Bridge Battle) | **DONE** | `tacticalBenchmark.test.ts`: `120u p95 = 11.262 ms`; `512×512 8P p50 = 0.726 ms`, `p95 = 8.533 ms`; 10k Strategic tick `~14.7 ms/day` |
| 8 | Zero Known Release-Blocking Defects | **DONE** | 0 critical defects; **228/228** automated tests passing (44/44 test files) |
| 9 | Initial Entry JS Bundle `< 300 KB` & Offline Android Asset Parity | **DONE** | `index-D6oaBPnW.js` = `240.41 kB` (`67.32 kB` gzip); `android/app/src/main/assets/public/` mirrored & verified by Tier 4.4 |
| 10 | Asset Usage Rights & Clean Keystore Hygiene | **DONE** | 100% original procedural audio, Natural Earth Public Domain Admin-1/50m vector geometry, original FuyukiVerse assets; zero committed keystores |
| 11 | Release Docs & `docs/GAME_DESIGN_DOCUMENT.md` Synchronized | **DONE** | Release governance docs + `GAME_DESIGN_DOCUMENT.md` Section 7.8 updated with verified v1.2.17 numbers |
| 12 | Dual-Platform GitHub Actions Release Pipeline Green | **IN PROGRESS** | Verified immediately upon push to `origin/main` via `gh run watch` |
