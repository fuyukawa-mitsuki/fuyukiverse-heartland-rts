# Completion Backlog — FuyukiVerse 1935: The Promise of Heartland

**Last Updated**: 2027-01-02 (UTC)

## Completed Milestones (v3.0 Mega Overhaul + v2.2/v2.3 Autonomous Completion)

| Priority | Item | Status | Notes |
| :---: | :--- | :---: | :--- |
| P0 | CoH Deliberate RTS Pacing (`-35%` speed, `+45%` HP, `1.2/2.5/4.5` VP bleed, `25s` early AI grace) | **DONE** | Verified via `victoryModes.test.ts`, `largeMapMultiFactionAndBridges.test.ts` |
| P0 | Scalable `128–512` Maps & `2–8` Player Team/FFA Skirmish (`1v1..4v4`, `4P/8P FFA`, Adaptive Pop Caps `24/18/14/12`, `32×32` Chunked PixiJS Streaming, Hierarchical A*) | **DONE** | `512×512` 8P benchmarked at `p50=0.808ms / p95=3.958ms`; `< 25 KB` deterministic tactical saves |
| P0 | Destructible & Repairable Bridges (`D` Demolition Charge, Bombardment, `12s` Infantry Rebuild) + 3 Dedicated Bridge Maps (`bridge_viaduct`, `bridge_twin_spans`, `strait_causeway`) | **DONE** | Playable in Skirmish & Campaign `I-01`, `E-02`, `J-03`; live `BR-1..3` HUD strip verified |
| P0 | Dual-Layer Naval & Air Warfare (`naval_pier` + `airfield` + 4 Tactical Naval/Air units + Strategic Fleets, Sea-Lane Blockades, `+20%` Shore Bombardment, 3-Hop Air Wings & `06 // AIR & NAVAL` Drawer) | **DONE** | 12 bundled sprites, 36 fleets & 70 air wings seeded, compact v2 tuple saves, carry-in verified |
| P0 | Campaign Briefing Soundtracks (`briefing_imperial`, `briefing_eurasian`, `briefing_japanese`), 9 Canonical Characters, 15×2-Choice Decisions, 3 Endings/Campaign & Bottom-Up `CampaignConsequenceWidget` | **DONE** | v1→v2 progress migration, carryover modifiers, live radio comms, Hub & Battle bottom-up widget |
| P0 | Strategic OOB, Upkeep Deficit Cascade, Non-Core Resistance & 600-Day Observe Performance Optimization | **DONE** | Batched AI fleet updates + O(1) `alliedSet` in `computeFactionSupplyMap`; 600d Observe passes in `11.8s` |
| P1 | Full QA: 124 Unit/Benchmark tests + 92 4-Tier E2E tests + Live Chrome DevTools `1280×720` & `1024×600` audit | **DONE** | **216/216** automated tests passing; `0` console errors; `0` clipped buttons |
| P1 | Update `docs/GAME_DESIGN_DOCUMENT.md` and all 7 `docs/release/*.md` docs | **DONE** | Synchronized with verified v3.0 measurements |

## Remaining Post-Release / External-Quota Items

| Priority | Item | Status | Exact Reason / Next Action |
| :---: | :--- | :---: | :--- |
| P2 | Stage 2 Bespoke 2K Art Waves 3–8 (`RUS`, `JPN`, `USA`, `FRA`, `ITA`, `CHI`) | **BLOCKED** | External weekly `gemini-nano-banana-3` quota; automated scheduled trigger (`c2460787-50ca-57ff-b9d4-0a17bd3f98f9`) resumes `2027-01-04T00:30:00Z`. Stage 1 faction sprites are active for all 54 nations with 0 broken images. |
| P3 | Hardware GPU Desktop & Physical Android Device FPS Validation | **NOT TESTED** | Headless VM uses SwiftShader CPU WebGL; spot-check `>= 60 FPS` on hardware Desktop GPU and `>= 30 FPS` on physical Android tablet via the CI-published signed APK. |
