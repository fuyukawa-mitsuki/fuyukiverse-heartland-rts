# FuyukiVerse 1935: The Promise of Heartland

A bilingual (**English / ไทย**) **Dual-Layer Grand Strategy + Company of Heroes–Inspired 2D Isometric Real-Time Strategy (RTS)** game built with **React, TypeScript, Vite, Tailwind CSS, PixiJS v8 WebGL, and Capacitor 9 Android**, based on the canonical **FuyukiVerse A003 Season 6 (*Codename RRR: Red for the Monarch, Union and Blood*)** 1935 universe.

- **Play Live on Web**: https://fuyukawa-mitsuki.github.io/fuyukiverse-heartland-rts/
- **Download Signed Offline Android APK**: https://github.com/fuyukawa-mitsuki/fuyukiverse-heartland-rts/releases/latest/download/FuyukiVerse-1935-latest.apk

---

## Key Features

### Mode 01 — Grand Strategy World Layer (`1,787` Organic Voronoi SVG Provinces · All `54` Playable Nations)
- **Zero Modern Borders**: High-resolution density-weighted Voronoi world map with dense European Heartland & East Asian theaters, sea-lane bridges connecting all island provinces, multi-hop BFS army marches, Supply Lines & Encirclement (`-35%` penalty), and pulsing frontline indicators.
- **Canonical 1935 Asymmetric Military OOB**: Authentic 1935 military hierarchies across all **54 playable nations** and **5 ideological blocs** (**ATO**, **IFN**, **Eurasian Union**, **Treaty of Rome**, **Asian United Front**), with 1–12 frontier corps, motorized supply multipliers, reserve pools, coastal naval support, and proportional battle survival carryback.
- **1935 Strategy & Diplomacy**: 4-resource macro economy, 4-branch 16-node Tech & Megastructure Tree (*Project: Prometheus*, *Atlantropa*, *Monde Blanc*, *Turing Cryptanalysis*), Special Characters, Alliance Diplomacy, and scripted 1935 Crisis Events.

### Mode 02 — Annihilation Mode & 2D Isometric Tactical RTS (`40×40` PixiJS v8 WebGL)
- **3 Story Campaigns (15 Handcrafted Missions)** (*Imperial*, *Eurasian*, *Japanese*) + **54-Nation Skirmish** with dual victory modes (**Capture Victory Tower** — 3 isometric towers, 1,000 VP countdown — and **Strict Fog-of-War Total Annihilation**).
- **Company of Heroes–Inspired 3-Resource Territory Economy**: Capture and fortify **8 neutral Fuel, Munitions, and Manpower Territory Sectors** across 5 tactical map presets and 7 biomes to fund mechanized armor, artillery, and Field Doctrine upgrades.
- **Complete AAA RTS Control Suite**:
  - **Commands**: Move (`RMB`), Attack-Move (`Q`), Patrol (`P`), Guard (`F`), Hold Position (`G`), Retreat to HQ (`R`), Stop (`X`), Focus HQ (`H`), Pause (`Space`), Pause & Save Menu (`Esc`).
  - **4 Heading-Aligned Formations (`V`)**: `LINE`, `WEDGE`, `COLUMN`, `BOX` (heavy armor leads, artillery trails).
  - **Control Groups `1–9`** (`Ctrl+1..9` assign, `1..9` select, double-tap focus) & **Tactical Speed (`0.5× / 1× / 1.5× / 2×`, `-` / `+`)**.
  - **6 In-Match Field Doctrine Upgrades**: *Small Arms Doctrine*, *Sloped Armor Plates*, *Motorized Supply Convoys*, *Signal & Rangefinder Optics*, *Ordnance Fire Control*, and *Reinforced Field Engineering*.
- **Zero-Cheat 6-Module Enemy AI (`Recruit / Commander / Marshal`)**: Zero free resource cheats — differentiates strictly by cadence, vision-bounded intelligence, scouting, emergency base-defense scramble, destroyed Barracks/Foundry rebuilding, counter-production, multi-axis flanking, wounded-armor retreat micro, Field Upgrades, and legal General Ability execution.
- **Mid-Battle Tactical Save/Load**: **5 Named Tactical Save Slots + Quick-Save (`F5`) / Quick-Load (`F9`)** with RLE Fog-of-War compression and instant resume from Homepage, Skirmish Hub, or Pause Menu.
- **Swiss-Editorial UI & Accessibility**: Bilingual `EN / ไทย`, `1024×600` tablet-ergonomic & mobile touch controls, Camera Pan Speed (`0.5×–2.0×`), Health Bar Mode (`always | damaged | selected`), and Colorblind High-Contrast Team Palette (`#0EA5E9` vs `#F97316`).

---

## Development & Verification

```bash
npm install
npm run dev
npm run typecheck
npm test
npx vitest run --config tests/e2e/vitest.e2e.config.ts
npm run build
```

## Documentation & Release Governance

- [Game Design Document](docs/GAME_DESIGN_DOCUMENT.md)
- [Development Status](docs/release/DEVELOPMENT_STATUS.md)
- [Completion Backlog](docs/release/COMPLETION_BACKLOG.md)
- [Test Results (`194/194` Passing)](docs/release/TEST_RESULTS.md)
- [Performance Report](docs/release/PERFORMANCE_REPORT.md)
- [Known Issues](docs/release/KNOWN_ISSUES.md)
- [Release Checklist](docs/release/RELEASE_CHECKLIST.md)
- [Next Agent Handoff](docs/release/NEXT_AGENT_HANDOFF.md)
