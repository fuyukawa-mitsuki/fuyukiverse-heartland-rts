# Development Status — FuyukiVerse 1935: The Promise of Heartland

**Last Updated**: 2027-01-02 (UTC)
**Repository**: `fuyukawa-mitsuki/fuyukiverse-heartland-rts` (`main`)
**Operation**: v1.2.17 — 10,986 Provinces & 842 Administrative States, HOI4 State/Province Buildings, HOI4 Peace Conferences & Bilateral Treaties, Clickable Version Changelog & Canonical AUF Alignment — **ALL MILESTONES COMPLETE & VERIFIED**

## Status Classification Key
- **DONE** — Implemented and verified via automated tests and/or live browser execution
- **IN PROGRESS** — Currently under active implementation
- **BLOCKED** — Cannot proceed due to external quota/dependency, with exact reason
- **NOT TESTED** — Implemented without live or automated verification

---

## Core Systems Status Matrix

| Area | Subsystem | Status | Verification Evidence |
| :--- | :--- | :--- | :--- |
| **Strategic Layer** | 10,986-Province / 842-State World Map, 44 Treaty Ports, Hybrid High-DPI Canvas + Vector SVG (`Nation 2.2px > State 1.25px > zoom-LOD Province 0.45px`), `STATES` Map Mode & 54 Playable Nations (`THA`/`INC`/`IRN` in `AUF`) | **DONE** | `statesAnd10kMap.test.ts` (3/3), `mapConnectivity.test.ts` (5/5), `changelogAndAuf.test.ts` (2/2), `strategicEngine.test.ts` (13/13), `oobUpkeepAndWorldEvents.test.ts` (4/4 incl. 600-day Observe sim), `coreResistanceAndBorders.test.ts` (4/4 incl. 360-day sim), live Chrome `1280×720` & `1024×600` audit |
| **Strategic Layer** | HOI4 State-Level (`civFactories`, `milFactories`, `infrastructure`, `airbaseLevel`, `antiAir`, `fuelRefinery`) vs Province-Level (`forts`, `navalPort`, `supplyDepot`) Buildings, Unified Split Inspector & v2→v3 Auto-Migration | **DONE** | `stateBuildingsAndMigration.test.ts` (3/3), `saveService.test.ts` (7/7), live Chrome Right Inspector audit |
| **Strategic Layer** | HOI4 Capitulation Peace Conferences (Multi-Round War Participation Score Bidding) & Mid-War Bilateral Negotiated Treaties (State Transfers, Anti-Bordergore Treaty-Port/Border Province Claims, Puppets, Liberation, Return Cores, Reparations, DMZ, Force Bloc, 365-Day Truces) | **DONE** | `peaceConference.test.ts` (4/4), live Chrome `PeaceConferenceModal` SVG post-treaty map + AI acceptance breakdown audit |
| **Strategic Layer** | Strategic Naval Fleets & Air Wings (47 Fleets, 70 Air Wings, Blockades, `+20%` Shore Bombardment, 3-Hop Air Superiority `+12%` / CAS `+18%` / Strategic Bombing, `06 // AIR & NAVAL` Drawer & Carry-In) | **DONE** | `strategicNavalAir.test.ts` (4/4), compact v3 tuple save roundtrip (`saveService.test.ts` 7/7) |
| **Tactical RTS** | CoH Deliberate Pacing (`-35%` speed, `+45%` HP, `1.2/2.5/4.5` VP bleed, `25s` early AI grace), `128–512` Maps, `2–8` Players, Destructible Bridges, Naval (`naval_pier`) & Air (`airfield`), Full Commands, 4 Formations & 6 Field Doctrine Upgrades | **DONE** | `commandsAndFormations.test.ts` (5/5), `victoryModes.test.ts` (7/7), `fieldUpgradesAndZeroCheatAI.test.ts` (3/3), `territoryEconomy.test.ts` (4/4), `largeMapMultiFactionAndBridges.test.ts` (5/5), `tacticalBenchmark.test.ts` (`512×512 8P`: `p50=0.726ms`, `p95=8.533ms`) |
| **Campaigns** | 3 Procedural 1935 Briefing OSTs, 9 Canonical Characters (`campaignCharacters.ts`), 15×2-Choice Decisions, 3 Endings/Campaign, v1→v2 Migration & Bottom-Up `CampaignConsequenceWidget` | **DONE** | `campaignConsequences.test.ts` (4/4), `audioService.test.ts` (6/6) |
| **UI / UX & Versioning** | Clickable Version Badges (`v1.2.17 · 2027-01-02`) across Homepage, TitleScreen, Settings & Field Manual + Searchable Bilingual Changelog Archive (`v1.0.0`→`v1.2.17`), Swiss-Editorial HUD & `1024×600` Tablet Ergonomics | **DONE** | `changelogAndAuf.test.ts` (2/2), live Chrome DevTools `1280×720` & `1024×600` (`0` clipped buttons, `0` console errors across Changelog Modal, Nation Select AUF, 10k Grand Strategy, `STATES` mode & Peace Conference Modal) |
| **Dual-Platform** | Web Production Build (`< 300 KB` entry) + Offline Android APK Asset Parity | **DONE** | `index-D6oaBPnW.js` = `240.41 kB` (`67.32 kB` gzip), `android/app/src/main/assets/public/` mirrored, Tier 1.2 + Tier 4.4 parity tests PASS |
| **Stage 2 Art** | Bespoke 2K Faction Sprites (8 Great Powers × 12 slots) | **BLOCKED** (External Quota — Waves 3–8) | Waves 1 (`DEU`) & 2 (`GBR`) **DONE** (24/96); Wave 3 (`RUS`) 11/12 staged; scheduled trigger `c2460787-50ca-57ff-b9d4-0a17bd3f98f9` resumes `2027-01-04`. Stage 1 faction art active for all 54 nations with 0 broken sprites. |
