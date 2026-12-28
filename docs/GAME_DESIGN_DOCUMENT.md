# FuyukiVerse 1935: The Promise of Heartland — Master Game Design Document (GDD)

> **Document Status**: Canonical Single Source of Truth (v1.0 — Production Baseline)  
> **Repository**: `https://github.com/fuyukawa-mitsuki/fuyukiverse-heartland-rts`  
> **Live Playable Build**: `https://fuyukawa-mitsuki.github.io/fuyukiverse-heartland-rts/`  
> **Companion Lore Repository (Read-Only Reference)**: `fuyukawa-mitsuki/Shinsekai` (HOI4 mod *新世界: New World*)

---

## 1. Project Genesis, Vision & Core Pillars

### 1.1 Origin & Design Evolution
This project began with a single initiative: **create a browser-based Dual-Layer Grand RTS game rooted in the alternate-history 1935 FuyukiVerse lore (*Codename RRR — The Promise of Heartland*)**. Across iterative design reviews and live playtesting, the project evolved into a complete, publicly playable web strategy title with strict aesthetic, historical, and engineering standards:

1. **Dual-Layer Architecture (Grand Strategy + 2D Isometric RTS)**: Combine macro geopolitical command across the globe with direct, Company of Heroes / Command & Conquer–style tactical base building and combined-arms warfare.
2. **Swiss International Typographic Style UI**: Reject generic dark-mode sci-fi or rounded "AI slop" interfaces in favor of crisp Swiss Modernist cartography—warm architectural paper (`#F4F2EC`), pure editorial white (`#FAFAF7`), hairline `1px–2px` black grids (`#111111`), Signal Red (`#D92B2B`), and Blueprint Blue (`#1B3B6F`), with **zero rounded corners, zero gradients, and zero neon glows**.
3. **High-Definition Real World Geography (1,238 Provinces)**: Replace abstract geometric shapes with a real Natural Earth 50m projection (`3200×1640` canvas baked cleanly inside true coastlines) tessellated into **1,238 playable land provinces**.
4. **All 54 Canonical 1935 Nations Playable**: Every single nation documented in the *FuyukiVerse A003 Season 6 Entity Stats* spreadsheet is selectable, playable, and populated with authentic capitals, governments, blocs, and power-index scaling.
5. **Authentic Isometric WWII Sprites**: Replace abstract rectangles/circles on the tactical battlefield with 12 painterly, transparent-background isometric WWII sprites (6 realistic military structures + 6 realistic unit classes) with shadows, faction pennants, directional flipping, and fiery smoke/explosion FX.
6. **Universal Desktop, Tablet & Mobile Touch Support**: Full pinch-to-zoom, 1-finger panning, floating tactical touch strip (`SELECT`, `MOVE/ATK`, `PAN`, `ALL`), and a strict `100dvh` + `flex-col` viewport contract so tablet and mobile browser chrome never clips bottom command docks.
7. **Bilingual EN / ไทย & Zero-Install Public Distribution**: Built as a static SPA deployed to GitHub Pages with live English/Thai switching, procedural Web Audio SFX, and LocalStorage + JSON save export/import.

---

## 2. Canonical Lore Sources & Anti-Hallucination Guardrails

> [!IMPORTANT]
> **Mandatory Rule for Future AI Sessions & Contributors**: Never invent alternate-history lore, fictional nation codes, or contradictory character allegiances. Always verify against the canonical sources below and the TypeScript registries in `src/data/`.

### 2.1 Primary Lore Sources
- **Master Lore Document**: *FuyukiVerse A003 Season 6 | Grand Roleplay | Codename RRR*  
  `https://docs.google.com/document/d/19HGgxDObUGsaj9yF6PmvUNPS9bHqytWgBqZfuokTGuI/edit`
- **Master Nation Statistics Sheet**: *FuyukiVerse A003 Season 6 | Entity Stats* (54 canonical 1935 nations)  
  `https://docs.google.com/spreadsheets/d/1Voc0Hb34jEWgQ-5ZeI8gwfcpH7sowtBPkZwzlfLJuDY/edit`
- **HOI4 Companion Repo**: `/home/antigravity/fuyukawa-mitsuki/Shinsekai` (kept untouched as reference).

### 2.2 Canonical Timeline Facts (1 January 1935)
- **Global Setting**: A multipolar 1935 where the *International Association of Nations (IAN)* struggles to contain regional flashpoints: the Palestinian Civil War (Hejaz vs. Nejd, British landing at Tel Aviv, T.E. Lawrence's mediation), the Mongolian Civil War (60 km from Ulaanbaatar), the Iberian/Spanish Civil War (Mussolini's Imperium Secundum vs. Marshal Pétain's French Republic), and a secret global race for atomic fission and continental megastructures (*Atlantropa* / *Prometheus* / *Monde Blanc*).
- **Key Canonical Character Displacements** (Do NOT revert these to OTL WWII allegiances!):
  - **Erwin Rommel** serves the **Republic of China (`CHI`)** in Nanjing, commanding the mechanized *Steel Cavalry*.
  - **Karl Dönitz** serves as Honorary Naval Advisor to the **United States (`USA`)**.
  - **Enrico Fermi** defected from Italy to **Great Britain (`GBR`)** in March 1934.
  - **Friedrich Paulus** serves on the Imperial Staff of **Great Britain (`GBR`)**.
  - **Eva Braun** is Germany's (`DEU`) experimental weapons prodigy ("*The Witch from Germany*").
  - **Hermann Sörgel** is Germany's (`DEU`) architect of the *Atlantropa* megastructure.
- **Canonical ISO-3 Nation Code Guardrails**:
  - Germany is **`DEU`** (never `GER`).
  - Benelux is **`BNL`**, Brazil is **`BRZ`**, Spain is **`ESP`**, Thailand is **`THA`**, Mongolia is **`MNG`**, Iran is **`IRN`**, Iraq/Mesopotamia is **`IRQ`**.

---

## 3. Technical Architecture & Repository Map

### 3.1 Tech Stack
| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **UI & State** | React 19, TypeScript 5.8, Tailwind CSS 4, Zustand 5, `lucide-react` | Swiss HUD, modals, campaign/skirmish setup, bilingual strings |
| **Rendering** | PixiJS v8 (WebGL 2D), HTML5 Canvas 2D | High-definition world map, 2D isometric battlefield, tactical minimap |
| **Geography** | `d3-geo`, `topojson-client`, `world-atlas` (Natural Earth 50m) | Real-world coastline baking & 1,238-province land tessellation |
| **Build & Test** | Vite 6, Vitest 3 | Fast bundling (`base: './'`) and deterministic engine unit tests |
| **Audio & Saves** | Web Audio API (procedural), LocalStorage + JSON | Zero-dependency SFX and portable campaign save files |

### 3.2 Strict Separation of Concerns
1. **Pure Simulation Engines (`src/engine/`)**: Zero React or PixiJS imports. All strategic ticks, AI decisions, auto-resolve combat, isometric pathfinding, combat physics, Fog of War, and Victory Point bleeding are pure TypeScript functions testable in Vitest.
2. **PixiJS WebGL Renderers (`src/renderers/`)**: Subscribe to engine state frames via `requestAnimationFrame`. Handle camera pan/zoom, pinch-to-zoom touch gestures, spatial hit-testing, and sprite/FX drawing.
3. **React Swiss HUD (`src/components/`)**: Declarative overlays throttled to ~7 Hz (`hudAccum >= 0.14s–0.15s`) so React re-renders never bottleneck the 60 FPS WebGL canvas.

### 3.3 Repository File Map
```text
fuyukiverse-heartland-rts/
├── docs/
│   └── GAME_DESIGN_DOCUMENT.md          # This master GDD
├── public/
│   └── sprites/                         # 12 transparent RGBA isometric WWII PNGs
│       ├── bld_{hq,barracks,foundry,artillery,bunker,depot}.png
│       └── unit_{infantry,anti_tank,mechanized,tank,artillery,air}.png
├── scripts/
│   └── generateProvinces.mjs            # Natural Earth 50m -> 1,238 provinces generator
├── src/
│   ├── App.tsx                          # Screen router (title | nation_select | skirmish_setup | strategic | tactical)
│   ├── index.css                        # Swiss typography tokens + 100dvh viewport lock
│   ├── store/gameStore.ts               # Zustand global store (screen, lang, strategicState, tacticalConfig)
│   ├── data/
│   │   ├── sheetNations.ts              # 54 canonical nations from Entity Stats sheet
│   │   ├── factions.ts                  # Playable faction definitions, starting resources, blocs, colors
│   │   ├── generatedProvinces.json      # 1,238 real land provinces + adjacency graph
│   │   ├── worldMap.ts                  # Province templates + O(1) spatial picking grid
│   │   ├── geoProjection.ts             # 3200x1640 Natural Earth 50m HD canvas baker
│   │   ├── characters.ts                # 14 canonical Special Characters & modifiers
│   │   ├── techTree.ts                  # 4-branch, 16-node technology tree
│   │   ├── events.ts                    # 6 scripted 1935 Crisis Events
│   │   └── i18n.ts                      # Complete EN / ไทย bilingual dictionary
│   ├── engine/
│   │   ├── strategic/
│   │   │   ├── types.ts                 # StrategicState, Army, ProvinceState, PendingBattle
│   │   │   ├── strategicEngine.ts       # Daily tick, economy, recruitment, research, diplomacy, events
│   │   │   ├── strategicAI.ts           # Autonomous AI expansion, recruitment, and war declarations
│   │   │   ├── autoResolve.ts           # Deterministic/weighted Auto-Resolve calculator
│   │   │   └── __tests__/strategicEngine.test.ts
│   │   └── tactical/
│   │       ├── isoMath.ts               # 2:1 isometric projection (tile <-> screen)
│   │       ├── tacticalTypes.ts         # Unit/Building blueprints, TacticalState, projectiles, FX
│   │       ├── mapGenerator.ts          # 40x40 seeded biome battlefield generator
│   │       ├── tacticalEngine.ts        # Movement, combat, production queues, FOW, VP bleed, abilities
│   │       ├── tacticalAI.ts            # Enemy base construction, training, and wave assault AI
│   │       └── __tests__/tacticalEngine.test.ts
│   ├── renderers/
│   │   ├── StrategicMapRenderer.ts      # PixiJS HD world map, NATO army chits, pinch-zoom
│   │   └── IsometricBattleRenderer.ts   # PixiJS 2D isometric battlefield, 12 WWII sprites, explosion FX
│   ├── components/
│   │   ├── TitleScreen.tsx              # Swiss editorial landing screen + archive loader
│   │   ├── NationSelect.tsx             # All 54 nations filterable by Bloc / Tier / Search
│   │   ├── SkirmishSetup.tsx            # Instant Tactical RTS skirmish configurator
│   │   ├── StrategicView.tsx            # Grand Strategy HUD, inspector, tech, diplomacy, news wire
│   │   ├── TacticalView.tsx             # 100dvh Isometric RTS HUD, minimap, touch strip, command dock
│   │   ├── EventModal.tsx               # 1935 Crisis Event decision modal
│   │   └── BattlePromptModal.tsx        # Choose Isometric Command vs. Auto-Resolve
│   └── services/
│       ├── audioService.ts              # Procedural Web Audio synthesizer (clicks, gunfire, explosions)
│       ├── saveService.ts               # LocalStorage slots + JSON export/import
│       └── __tests__/saveService.test.ts
```

---

## 4. Layer 1 — Grand Strategy World Simulation

### 4.1 High-Definition Variable-Density Voronoi SVG World Map & 1935 Borders
- **Projection & Zero Modern Borders**: `d3-geo` `geoNaturalEarth1` fitted to `3200×1640`, excluding Antarctica (`ISO numeric 010`). `topojson-client`'s `merge()` fuses all modern country polygons into pure continental/island coastlines (`LANDMASS_SVG_PATH`), eliminating **100% of modern country borderlines**.
- **Variable-Density Organic Voronoi Provinces (1,787+)**: `scripts/generateProvinces.mjs` uses `d3-delaunay` Voronoi tessellation with strategic density weighting (`11px` spacing in the European Heartland = **259 dense provinces**, `12.5px` in East Asia, `15.5–16px` in India/SE Asia/Eastern USA vs `60–72px` in Siberia = **65 massive frontier provinces**, Sahara, Northern Canada, and Outback). Because Voronoi partitions 100% of the map plane, clipping to `#fv-earth-50m-clip` guarantees **100% solid coastline & island coloring with ZERO beige gaps** (Scotland, Brittany, Sicily, Sardinia, Corsica, Jutland, Taiwan, Japan, Sumatra, Java, NZ).
- **Dynamic 1935 Borders & Cartographic Overlays**: Shared Voronoi polygon edges dynamically draw exact 1935 national borders aligned with `1935 (2024).png`. `StrategicMapRenderer.ts` renders directly to a native `<svg>` with `shape-rendering="geometricPrecision"`, `vector-effect="non-scaling-stroke"`, uppercase territory nation labels, animated marching arrows, pulsing frontline battle rings, desktop hover tooltips, and smooth inertial `viewBox` zooming up to **16x zoom** with zero aliasing.

### 4.2 All 54 Playable Nations & 5 Power Blocs
Every nation from the Entity Stats sheet is playable and grouped into 5 canonical blocs plus `NON_ALIGNED`:
1. **ATO** (Atlantic Treaty Organization — led by `USA`, `GBR`, `FRA`, `CAN`, etc.)
2. **IFN** (Imperial Federation / aligned Commonwealth & maritime partners)
3. **EURASIAN_UNION** (Heartland bloc — led by `RUS` / Petrograd Stavka and Eurasian allies)
4. **TREATY_OF_ROME** (Mediterranean/Axis bloc — led by `ITA` / Imperium Secundum, `DEU`, etc.)
5. **AUF** (Asian United Front — led by `JPN`, `CHI` dynamics, and East/Southeast Asian powers)
6. **NON_ALIGNED** (Regional powers such as `THA`, `BRZ`, `IRN`, `ESP`, etc.)

Each nation scales its starting resources, armies, and province industrial base from its canonical Power Index and Personnel stats, with a guaranteed Day-0 industrial floor (`240 + scale * 220` IC) so even minor nations can immediately build, recruit, and start research on Day 1.

### 4.3 Economy, Time & Diplomacy
- **Time Controls**: Real-time campaign starting **1 January 1935**, with `Pause (0x)`, `1x`, `2x`, and `4x` speeds.
- **4 Strategic Resources**:
  - **Industry (IC)**: Constructs province factories/forts, recruits divisions, funds research.
  - **Manpower (MP)**: Recruits infantry, mechanized, armor, artillery, and air wings.
  - **Oil**: Sustains mechanized/armored/air units and unlocks advanced doctrines.
  - **Political Power (PP)**: Drives diplomacy (Declare War, Propose Peace, Form Alliance), event choices, and research.
- **Diplomacy**: Nation-to-nation war/peace/alliance states; moving an army into a hostile province triggers a `PendingBattle`, allowing the player to either **Command in 2D Isometric RTS** or **Auto-Resolve**.

### 4.4 Four-Branch Technology Tree (16 Nodes)
| Branch | Tier 1 | Tier 2 | Tier 3 | Tier 4 |
| :--- | :--- | :--- | :--- | :--- |
| **Land Doctrine** | `land_1` Combined Arms Infantry | `land_2` Steel Cavalry Mechanization *(unlocks Medium Tank)* | `land_3` Heavy Siege Artillery *(unlocks Field Howitzer)* | `land_4` Heartland Deep Battle |
| **Air & Naval** | `air_1` Tactical Air Reconnaissance *(unlocks Fighter-Bomber)* | `air_2` Carrier & Submarine Warfare | `air_3` Strategic Bomber Wings | `air_4` Per Ardua Air Supremacy |
| **Hard Tech** | `hard_1` Synthetic Oil & Heavy Metallurgy | `hard_2` Experimental Fission Physics | `hard_3` Megastructure Engineering *(Atlantropa / Prometheus)* | `hard_4` Atomic Ordinance Project *(unlocks Atomic Strike)* |
| **Soft Tech** | `soft_1` Radio Direction & Radar Grid | `soft_2` Turing Cryptanalysis Machines | `soft_3` Total War Mobilization | `soft_4` Global Hegemony Doctrine |

### 4.5 Canonical Special Characters (14)
| Character | Nation | Tag | Key Modifiers |
| :--- | :--- | :--- | :--- |
| Alan Turing | `GBR` | Soft Technology | +20% Research, +2 Tactical Vision |
| Enrico Fermi | `GBR` | Hard Technology | +25% Research |
| Bernard Montgomery | `GBR` | General | +15% Defense, +10% Attack |
| Friedrich Paulus | `GBR` | General | +12% Defense, +10% Industry |
| Werner Heisenberg | `DEU` | Hard Technology | +25% Research |
| Eva Braun | `DEU` | Hard Technology | +15% Research, +10% Attack |
| Hermann Sörgel | `DEU` | Megastructure | +20% Industry |
| Marshal Philippe Pétain | `FRA` | General | +20% Defense, +15% PP Gain |
| Erwin Rommel | `CHI` | General | +22% Attack, +10% Defense |
| J. Robert Oppenheimer | `USA` | Hard Technology | +25% Research |
| Karl Dönitz | `USA` | General | +15% Attack, +15% Industry |
| Shūmei Ōkawa | `JPN` | Soft Technology | +25% PP Gain, +10% Attack |
| Benito Mussolini | `ITA` | General | +18% Attack, +15% PP Gain |
| Petrograd Eurasian Stavka | `RUS` | General | +15% Attack, +15% Defense |

### 4.6 Scripted 1935 Crisis Events (6)
1. **Day 4 (5 Jan 1935)** — *IAN Emergency Assembly in Brussels* (`ian_emergency_1935`)
2. **Day 14 (15 Jan 1935)** — *60 Kilometers from Ulaanbaatar!* (`mongolia_60km_crisis`)
3. **Day 28 (29 Jan 1935)** — *Hejaz & Nejd Royal Council — Lawrence's Mediation* (`palestine_hejaz_crisis`)
4. **Day 45 (15 Feb 1935)** — *No Step Back: Iberian Escalation* (`spanish_civil_war_escalation`)
5. **Day 70 (12 Mar 1935)** — *The Shadow of Atomic Fire* (`atomic_race_1935`)
6. **Day 95 (6 Apr 1935)** — *Rommel's Steel Cavalry Maneuvers in Nanjing* (`rommel_steel_cavalry`)

---

## 5. Layer 2 — 2D Isometric Tactical RTS

### 5.1 Battlefield & Victory Conditions
- **Map Grid**: `40×40` isometric tiles (`2:1` diamond projection via `isoMath.ts`), procedurally generated per province biome (`plains`, `urban`, `desert`, `mountain`, `jungle`, `tundra`) with roads, forests, rocks, ruins, water obstacles, and Requisition resource nodes.
- **Fog of War**: Dynamic per-tile visibility (`unexplored` / `explored` / `visible`) computed from friendly unit and building vision radii + technology/character bonuses (e.g., Turing `+2` vision, Radar `+2`).
- **Dual Win Conditions**:
  1. **Victory Point Ticket Bleed**: Both sides start at `300 VP`. Controlling a majority of battlefield Victory Points drains enemy tickets until `0`.
  2. **HQ Annihilation**: Destroying the enemy's `Field Command HQ` wins the battle immediately.
- **Strategic Sync**: Surviving tactical forces are summarized via `summarizeSurvivingForce()` and written back to the Grand Strategy armies, updating province ownership and casualties.

### 5.2 Structure Roster (6 Buildings)
| Building (`kind`) | Sprite File | Cost (REQ) | HP | Footprint | Role / Trainable Units |
| :--- | :--- | :---: | :---: | :---: | :--- |
| Field Command HQ (`hq`) | `bld_hq.png` | 400 | 1200 | 2×2 | Base core, `+8 REQ/s`, self-defense gun; trains `infantry`, `air_recon` |
| Supply & Requisition Depot (`supply_depot`) | `bld_depot.png` | 130 | 420 | 1×1 | Economy booster (`+12 REQ/s`) |
| Field Barracks (`barracks`) | `bld_barracks.png` | 160 | 520 | 2×2 | Trains `infantry`, `anti_tank` |
| Armor Motor Pool (`armor_foundry`) | `bld_foundry.png` | 240 | 680 | 2×2 | Trains `mechanized`, `medium_tank` |
| Artillery Park (`artillery_battery`) | `bld_artillery.png` | 260 | 560 | 2×2 | Trains `artillery` |
| Concrete Pillbox Bunker (`bunker`) | `bld_bunker.png` | 140 | 600 | 1×1 | Static defense (`24 DMG`, `6.5` range, `0.9s` CD) |

### 5.3 Unit Roster (6 Combined-Arms Classes)
| Unit (`kind`) | Sprite File | Cost | Build | HP | Speed | DMG | Range | Armor / Bonus | Trained At |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| Rifle Squad (`infantry`) | `unit_infantry.png` | 60 | 4.0s | 100 | 2.3 | 12 | 4.2 | Light | Barracks / HQ |
| Anti-Tank Gun (`anti_tank`) | `unit_anti_tank.png` | 95 | 5.5s | 90 | 1.9 | 28 | 5.5 | Light / **vs Heavy** | Barracks |
| Steel Cavalry Halftrack (`mechanized`) | `unit_mechanized.png` | 120 | 6.0s | 170 | 3.4 | 18 | 4.8 | Light / **vs Light** | Armor Motor Pool |
| Medium Battle Tank (`medium_tank`) | `unit_tank.png` | 185 | 8.0s | 310 | 2.4 | 36 | 5.6 | Heavy / **vs Building** | Armor Motor Pool |
| Field Howitzer (`artillery`) | `unit_artillery.png` | 210 | 9.0s | 140 | 1.5 | 54 | 9.5 | Light (`2.0` splash) / **vs Building** | Artillery Park |
| Tactical Fighter-Bomber (`air_recon`) | `unit_air.png` | 230 | 8.0s | 190 | 4.5 | 32 | 5.2 | Air (`1.2` splash, `10` vision) | Field Command HQ |

### 5.4 General Special Abilities
Each faction has an active battlefield General Ability on cooldown (e.g., *China Shock Blitz*, *Artillery Barrage*, *Atomic Strike* when `hard_4` is researched), triggered from the bottom-right Command Dock button.

---

## 6. Art Direction & Visual Asset Pipeline

### 6.1 Isometric WWII Sprite Standard
All tactical entities are rendered from preloaded transparent RGBA PNGs in `public/sprites/`, loaded via PixiJS `Assets.load<Texture>('./sprites/<name>.png')`:
- **Relative Path Invariant**: Always use `./sprites/*.png` (never `/sprites/*.png`) so assets resolve identically on `http://127.0.0.1:<PORT>/` and `https://fuyukawa-mitsuki.github.io/fuyukiverse-heartland-rts/`.
- **Visual Style**: Painterly, grounded 1935–1940 military realism (Company of Heroes / Men of War feel)—sandbags, corrugated roofs, olive/field-grey armor, soldiers in formation, weathered timber and concrete—never flat colored rectangles.
- **In-Engine Polish (`IsometricBattleRenderer.ts`)**:
  - Soft isometric ground shadow beneath every unit and building.
  - Horizontal sprite flipping (`scale.x = facingLeft ? -s : s`) based on unit movement/attack facing.
  - High-contrast faction pennant & crisp Swiss health bar above each entity.
  - Multi-layer fiery orange/gold flash + expanding dark smoke rings for artillery/tank impacts and building destruction.

---

## 7. Swiss International Typographic UI & Responsive Layout Spec

### 7.1 Immutable Design Tokens
| Token | Hex | Usage |
| :--- | :--- | :--- |
| Architectural Paper | `#F4F2EC` | Primary UI panels, sidebars, docks |
| Editorial White | `#FAFAF7` | Elevated cards, top status bars, buttons |
| Swiss Ink Black | `#111111` | `1px–2px` borders, primary typography, active states |
| Signal Red | `#D92B2B` | Alerts, war states, hostile VP bar, retreat/danger actions |
| Blueprint Blue | `#1B3B6F` | Friendly VP bar, research progress, allied indicators |
| Cartographic Ocean | `#DCE3EB` | World map ocean backdrop |

**Forbidden Patterns**: `rounded-xl`, soft drop shadows, glassmorphism blur, neon glows, purple/cyan gradients, or decorative noise overlays.

### 7.2 `100dvh` Tablet & Mobile Viewport Contract
Mobile and tablet browsers (Chrome on Android, Safari on iPadOS) include dynamic address bars and tab strips that cause `100vh` (`h-screen`) layouts to clip bottom controls off-screen.
- **Mandatory Root Rule**: `html, body, #root` and every top-level screen (`TitleScreen`, `NationSelect`, `SkirmishSetup`, `StrategicView`, `TacticalView`) MUST use `h-[100dvh] w-full overflow-hidden`.
- **Tactical RTS Flex Contract**: `TacticalView.tsx` uses `flex flex-col h-[100dvh]`:
  1. `header`: `shrink-0 h-11` (Top VP / Requisition / Pause / Retreat bar).
  2. `main` canvas wrapper: `relative flex-1 min-h-0` (holds the PixiJS canvas + floating touch mode strip `SELECT / MOVE/ATK / PAN / ALL` and `+`/`-` zoom buttons).
  3. `footer` Command Dock: `shrink-0 h-40 pb-[env(safe-area-inset-bottom)]` (Minimap, selection inspector, Train/Construct buttons, General Ability button).
- **Touch Interaction**:
  - **Grand Strategy**: 1-finger drag pan, 2-finger pinch-to-zoom, tap province to inspect, bottom-left `+ / - / Fit` buttons.
  - **Tactical RTS**: Floating touch mode strip (`SELECT`, `MOVE/ATK`, `PAN`, `ALL`) so tablet/phone players can command armies without right-click or keyboard modifiers.

---

## 8. Build, Test, Verification & Deployment Workflow

### 8.1 Core Commands
Run inside `/home/antigravity/fuyukawa-mitsuki/fuyukiverse-heartland-rts`:
```bash
npm run typecheck   # tsc --noEmit (must be 0 errors)
npm test            # vitest run (3 suites, 9+ tests)
npm run build       # tsc --noEmit && vite build -> dist/
```

### 8.2 Local Browser Verification Rule
Always serve previews bound to IPv4 `127.0.0.1` (avoids IPv6 `::1` sandbox 403 issues):
```bash
npm run preview -- --port 5175 --host 127.0.0.1
```
Verify at both Desktop (`1280×720`) and Tablet Landscape (`1024×600`) with **0 console errors** and zero bottom-dock clipping.

### 8.3 GitHub Pages Deployment (`gh-pages`)
`vite.config.ts` uses `base: './'`. Deploy `dist/` + `.nojekyll` to the orphan `gh-pages` branch:
```bash
tmp=$(mktemp -d)
cp -a dist/. "$tmp/"
touch "$tmp/.nojekyll"
git -C "$tmp" init -b gh-pages
git -C "$tmp" add -A
git -C "$tmp" commit -m "deploy: production build"
git -C "$tmp" remote add origin "$(git remote get-url origin)"
git -C "$tmp" push -f origin gh-pages
rm -rf "$tmp"
```

---

## 9. Long-Term Development Roadmap (v1.1 – v2.0)

| Milestone | Scope & Features |
| :--- | :--- |
| **v1.1 — Polish & Title Screen Fit** | Add scrollable container on `TitleScreen` for short tablet viewports (`<=600px` height); add keyboard hotkey tooltips (`1–6`, `A`, `S`, `Space`) and tactical unit rally-line previews. |
| **v1.2 — Naval & Amphibious Layer** | Add sea zones to `worldMap.ts`, naval fleets (Battleships, Carriers, Submarines per Dönitz & IJN doctrines), and coastal amphibious invasions across the Mediterranean, Atlantic, and Pacific. |
| **v1.3 — Deep Diplomacy & Espionage** | Add faction-specific Focus Trees (UK Imperial Federation, China Steel Cavalry, Germany Atlantropa, Japan New World, Italy Imperium Secundum, Russia Heartland), spy networks, and peace conferences. |
| **v1.4 — Animated Sprites & Audio** | Upgrade static isometric sprites to multi-frame sprite sheets (walk/tread cycles, turret recoil, aircraft banking) and compose period-inspired ambient orchestral/radio audio tracks. |
| **v1.5 — Campaign Scenarios (1936–1940)** | Add branching historical & alternate-history bookmarks (*The Mediterranean Flashpoint 1936*, *Heartland Total War 1938*) and custom map editor for Tactical Skirmishes. |
| **v2.0 — Multiplayer Skirmish** | Optional WebRTC / WebSocket lockstep 1v1 Tactical RTS Skirmish mode using the pure deterministic `tacticalEngine.ts`. |
