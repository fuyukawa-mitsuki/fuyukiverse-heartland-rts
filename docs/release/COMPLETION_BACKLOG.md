# Completion Backlog — FuyukiVerse 1935: The Promise of Heartland

**Last Updated**: 2026-12-30 (UTC)

## Completed Milestones (OPERATION: RTS AUTONOMOUS COMPLETION)

| Priority | Item | Status | Notes |
| :---: | :--- | :---: | :--- |
| P0 | Push Stage 2 Wave 2 (`GBR`) to `origin/main` & initialize 7 release governance docs | **DONE** | Pushed `c027d1f`; all 7 docs live under `docs/release/` |
| P0 | Implement `Patrol (P)`, `Guard (F)`, and 4 heading-aligned Formations (`line / wedge / column / box`, `V`) | **DONE** | Engine + Renderer route/tether overlays + HUD strip + unit tests |
| P0 | Expand Control Groups to `1–9` (`Ctrl+1..9`), add Tactical Speed (`0.5×–2×`), Pause Menu & Restart Match | **DONE** | Full Swiss-Editorial Pause Menu + keyboard & touch controls |
| P0 | Implement 6 In-Match Field Doctrine Upgrades (`infantry_weapons`, `composite_armor`, `field_logistics`, `forward_optics`, `fire_control`, `field_fortifications`) | **DONE** | Consumes Munitions/Fuel; used by both Player and Zero-Cheat AI |
| P0 | Replace Marshal resource cheats with Zero-Cheat 6-Module Tactical AI | **DONE** | Vision-bounded intel, scouting, base defense scramble, Barracks/Foundry rebuild, counter-composition, flanking, retreat micro, legal General Ability |
| P0 | Build Mid-Battle Tactical Save/Load (5 Slots + `F5`/`F9` Quick-Save + RLE Fog + Home/Skirmish Resume) | **DONE** | Zero-runtime-dependency `tacticalSaveService.ts` preserves `<300 KB` initial entry bundle |
| P1 | Add Accessibility & Tactical Display Settings (`panSpeed`, `healthBarMode`, `colorblindPalette`) | **DONE** | Persisted in `fv_settings_v1`, synced live into PixiJS renderer & minimap |
| P1 | Optimize A* (binary min-heap + generation-stamped buffers), walkability bitmask cache, spatial hash grid & particle compaction | **DONE** | Benchmarked at 20 / 60 / 120 active units (`p95 = 2.697ms` at 120 units) |
| P1 | Full QA: 102 Unit/Benchmark tests + 92 4-Tier E2E tests + Live Chrome DevTools `1280×720` & `1024×600` audit | **DONE** | 194/194 automated tests passing; 0 console errors; 0 clipped buttons |
| P1 | Update `README.md`, `docs/GAME_DESIGN_DOCUMENT.md`, and all 7 `docs/release/*.md` docs | **DONE** | Synchronized with verified measurements |

## Remaining Post-Release / External-Quota Items

| Priority | Item | Status | Exact Reason / Next Action |
| :---: | :--- | :---: | :--- |
| P2 | Stage 2 Bespoke 2K Art Waves 3–8 (`RUS`, `JPN`, `USA`, `FRA`, `ITA`, `CHI`) | **BLOCKED** | External weekly `gemini-nano-banana-3` quota; automated scheduled trigger (`c2460787-50ca-57ff-b9d4-0a17bd3f98f9`) resumes `2027-01-04T00:30:00Z`. Stage 1 faction sprites are complete and shipped for all 54 nations. |
| P3 | Hardware GPU Desktop & Physical Android Device FPS Validation | **NOT TESTED** | Headless VM only has SwiftShader CPU WebGL (`14.3 FPS` software raster); recommend spot-checking on hardware GPU browser & physical Android tablet via the CI-published signed APK. |
