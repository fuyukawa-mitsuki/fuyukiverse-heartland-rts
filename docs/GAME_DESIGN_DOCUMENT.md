# FuyukiVerse 1935: The Promise of Heartland — Master Game Design Document (GDD v2.0)

> **Document Status**: Canonical Single Source of Truth (v2.0 — AAA Polish + Dual-Platform Web & Android APK)  
> **Repository**: `https://github.com/fuyukawa-mitsuki/fuyukiverse-heartland-rts`  
> **Live Web URL (Auto-Updated on Push)**: `https://fuyukawa-mitsuki.github.io/fuyukiverse-heartland-rts/`  
> **Latest Signed Android APK (Auto-Updated on Push)**: `https://github.com/fuyukawa-mitsuki/fuyukiverse-heartland-rts/releases/latest/download/FuyukiVerse-1935-latest.apk`  
> **Android Package ID**: `com.fuyukiverse.heartland1935`  
> **Companion Lore Repository (Read-Only Reference)**: `fuyukawa-mitsuki/Shinsekai` (HOI4 mod *新世界: New World*)

---

## 1. Project Genesis, Vision & Core Pillars

### 1.1 Origin & Design Evolution
This project began with a single initiative: **create a Dual-Layer Grand RTS game rooted in the alternate-history 1935 FuyukiVerse lore (*Codename RRR — The Promise of Heartland*)**. Across iterative design reviews, live tablet/phone playtesting, AAA polish passes, and native mobile packaging, the project established **eight immutable pillars**:

1. **Dual-Layer Gameplay (Grand Strategy + 2D Isometric RTS)**: Seamless transition via a 0.9s Swiss Dispatch Curtain between global 1935 geopolitics and real-time Company of Heroes–style tactical base building, cover, suppression, veterancy, and combined-arms combat.
2. **Swiss International Typographic Style UI**: Reject generic dark-mode sci-fi or rounded "AI slop" interfaces in favor of crisp Swiss Modernist cartography—warm architectural paper (`#F4F2EC`), pure editorial white (`#FAFAF7`), hairline `1px–2px` black grids (`#111111`), Signal Red (`#D92B2B`), and Blueprint Blue (`#1B3B6F`), with **zero rounded corners, zero gradients, and zero neon glows**.
3. **10,986 Variable-Density Organic Voronoi Provinces Across 842 Administrative States**: Hybrid High-DPI Canvas fills + crisp 1:1 synchronized Vector SVG borders (`Nation 2.2px > State 1.25px > zoom-LOD Province 0.45px`) clipped to merged Natural Earth 50m coastlines (`topojson.merge()`) and 10m Admin-1 boundaries: **zero modern borderlines**, **zero aliasing**, **44 canonical Treaty Ports**, and **1 connected graph component**.
4. **All 54 Canonical 1935 Nations Playable**: Every nation documented in *FuyukiVerse A003 Season 6 | Entity Stats* is selectable, playable, and mapped to authentic 1935 borders aligned with `1935 (2024).png`.
5. **Company of Heroes–Style Seamless Tactical Battlefield & WWII Sprites**: Seamless painterly biome terrain with continuous connected dirt highways (zero checkerboard grid), 12 painterly transparent-background isometric WWII sprites (6 realistic buildings + 6 realistic unit classes), blast craters, construction scaffolding, muzzle flashes, arcing artillery shells, biome weather, and adaptive quality (`LOW / MEDIUM / HIGH`).
6. **Procedural AAA 1935 Web Audio Suite**: Zero-dependency Web Audio synthesizer featuring Master/Music/SFX gain buses, distinct weapon SFX per unit class, and a dynamic 1935 minor-key procedural soundtrack scaling with active combat intensity.
7. **Universal Desktop, Tablet & Mobile Ergonomics**: `Ctrl+1–4` control groups, `A/S/H/Space/Esc` hotkeys, live minimap camera viewport box, pinch-to-zoom, 1-finger panning, floating tactical touch strip (`SELECT / MOVE/ATK / PAN / ALL / STOP`), `100dvh` safe-area layout, unified `⚙` Settings Drawer, and detailed After-Action Report.
8. **Single-Codebase Dual-Platform Delivery (Web + Offline Signed Android APK)**: Automated GitHub Actions CI/CD deploys every push to `main` simultaneously to **GitHub Pages (Web)** and **GitHub Releases (`FuyukiVerse-1935-latest.apk`)** signed with a persistent release keystore for seamless in-place Android upgrades, backed by an in-app update checker.

---

## 2. Canonical Lore Sources & Anti-Hallucination Guardrails

> [!IMPORTANT]
> **Mandatory Rule for Future AI Sessions & Contributors**: Never invent alternate-history lore, fictional nation codes, or contradictory character allegiances. Always verify against the canonical sources below and the TypeScript registries in `src/data/`.

### 2.1 Primary Lore Sources
- **Master Lore Document**: *FuyukiVerse A003 Season 6 | Grand Roleplay | Codename RRR*  
  `https://docs.google.com/document/d/19HGgxDObUGsaj9yF6PmvUNPS9bHqytWgBqZfuokTGuI/edit`
- **Master Nation Statistics Sheet**: *FuyukiVerse A003 Season 6 | Entity Stats* (54 canonical 1935 nations)  
  `https://docs.google.com/spreadsheets/d/1Voc0Hb34jEWgQ-5ZeI8gwfcpH7sowtBPkZwzlfLJuDY/edit`
- **Canonical 1935 State Border Reference Map**: `1935 (2024).png` (`10000×3929`)  
  `https://drive.google.com/file/d/1GKFxG3dl0vpO7D7j37b7TT1BXktmNmGq/view`
- **HOI4 Companion Repo**: `/home/antigravity/fuyukawa-mitsuki/Shinsekai` (kept untouched as reference).

### 2.2 Canonical Timeline Facts (1 January 1935)
- **Global Setting**: A multipolar 1935 where the *International Association of Nations (IAN)* struggles to contain regional flashpoints: the Palestinian Civil War (Hejaz vs. Nejd, British landing at Tel Aviv, T.E. Lawrence's mediation), the Mongolian Civil War (60 km from Ulaanbaatar), the Iberian/Spanish Civil War (Mussolini's Imperium Secundum vs. Marshal Pétain's French Republic), and a secret global race for atomic fission and continental megastructures (*Atlantropa* / *Prometheus* / *Monde Blanc*).
- **Key Canonical Character Displacements** (Do NOT revert these to OTL WWII allegiances!):
  - **Erwin Rommel** → **Republic of China (`CHI`)**, Commander of the *Steel Cavalry* in Nanjing.
  - **Karl Dönitz** → **United States (`USA`)**, Honorary Naval Advisor.
  - **Enrico Fermi** → **Great Britain (`GBR`)**, defected from Italy in March 1934.
  - **Friedrich Paulus** → **Great Britain (`GBR`)**, Imperial Operational Staff General.
  - **Eva Braun** → **Germany (`DEU`)**, experimental weapons prodigy ("*The Witch from Germany*").
  - **Hermann Sörgel** → **Germany (`DEU`)**, architect of the *Atlantropa* megastructure.
- **Canonical ISO-3 Nation Code Guardrails**:
  - Germany is **`DEU`** (never `GER`).
  - Benelux is **`BNL`**, Brazil is **`BRZ`**, Spain is **`ESP`**, Thailand is **`THA`**, Mongolia is **`MNG`**, Iran is **`IRN`**, Iraq/Mesopotamia is **`IRQ`**.

---

## 3. Technical Architecture & Repository Map

### 3.1 Tech Stack
| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **UI & State** | React 19, TypeScript 5.7+, Tailwind CSS 4, Zustand 5, `lucide-react` | Swiss HUD, Settings Drawer, Dispatch Curtain, After-Action Report, bilingual UI |
| **Strategic Map** | Native DOM `<svg>`, `d3-geo`, `topojson-client`, `d3-delaunay`, `world-atlas` (50m) | 1,787 variable-density organic Voronoi provinces, zero aliasing at 16x zoom |
| **Tactical RTS** | PixiJS v8 (WebGL 2D), HTML5 Canvas 2D | CoH-style painted terrain, 12 WWII sprites, FX, decals, weather, minimap |
| **Native Android** | Capacitor 9 (`@capacitor/android`, `@capacitor/app`, `@capacitor/status-bar`) | Offline-bundled signed APK (`com.fuyukiverse.heartland1935`), immersive mode, auto-rotate, Back button |
| **Build, Test & CI** | Vite 6 (`base: './'`), Vitest 3, GitHub Actions, Gradle + JDK 21 | Automated dual-platform verification, `gh-pages` Web deploy, and signed APK Releases |
| **Audio & Saves** | Procedural Web Audio API, LocalStorage + JSON | Zero-asset WWII SFX + dynamic 1935 music; persistent settings & campaign saves |

### 3.2 Strict Separation of Concerns
1. **Pure Simulation Engines (`src/engine/`)**: Zero React, PixiJS, or Capacitor imports. All strategic ticks, AI decisions, auto-resolve combat, isometric pathfinding, cover/suppression/veterancy physics, Fog of War, and Victory Point bleeding are pure TypeScript functions tested in Vitest.
2. **Renderers (`src/renderers/`)**: `StrategicMapRenderer.ts` (native SVG + inertial `viewBox` camera) and `IsometricBattleRenderer.ts` (PixiJS v8 + painted CoH terrain canvas + adaptive FX).
3. **Platform & Audio Services (`src/services/`)**: `platformService.ts`, `updateService.ts`, `audioService.ts`, `saveService.ts`.
4. **React Swiss HUD (`src/components/`)**: Declarative overlays throttled to ~7 Hz (`hudAccum >= 0.14s–0.15s`) so React never throttles 60 FPS gameplay.

### 3.3 Repository File Map
```text
fuyukiverse-heartland-rts/
├── .github/workflows/
│   └── release-dual-platform.yml        # Auto-verifies & deploys Web + Signed Android APK on push to main
├── android/                             # Native Capacitor Android Gradle project (com.fuyukiverse.heartland1935)
│   └── app/
│       ├── build.gradle                 # Dynamic APP_VERSION_CODE/NAME + env-based release keystore signing
│       └── src/main/
│           ├── AndroidManifest.xml      # fullSensor auto-rotate + hardwareAccelerated
│           ├── java/.../MainActivity.java  # Sticky edge-to-edge immersive full-screen mode
│           └── res/mipmap-*/            # Swiss 1935 adaptive launcher icons (mdpi..xxxhdpi)
├── capacitor.config.ts                  # Capacitor appId, webDir: 'dist', androidScheme: 'https'
├── docs/
│   └── GAME_DESIGN_DOCUMENT.md          # This canonical Master GDD (v2.0)
├── public/
│   └── sprites/                         # 12 transparent RGBA isometric WWII PNGs (bundled offline in Web & APK)
├── scripts/
│   └── generateProvinces.mjs            # Natural Earth 50m + d3-delaunay -> 1,787 variable-density Voronoi provinces
├── src/
│   ├── App.tsx                          # Screen router, SettingsDrawer, DispatchCurtain, Android Back button & music sync
│   ├── index.css                        # Swiss typography tokens + 100dvh viewport lock
│   ├── vite-env.d.ts                    # __APP_VERSION__ & __APP_BUILD__ global type declarations
│   ├── store/gameStore.ts               # Zustand store + persisted quality/audio settings (fv_settings_v1)
│   ├── data/
│   │   ├── sheetNations.ts              # 54 canonical nations from Entity Stats sheet
│   │   ├── factions.ts                  # Playable faction definitions, starting resources, blocs, colors
│   │   ├── generatedProvinces.json      # 1,787 variable-density Voronoi polygons + adjacency + sea lanes
│   │   ├── worldMap.ts                  # Province templates + O(1) spatial hash nearest-seed picking
│   │   ├── geoProjection.ts             # topojson.merge() coastlines, exact shared Voronoi 1935 borders & nation labels
│   │   ├── characters.ts                # 14 canonical Special Characters & modifiers
│   │   ├── techTree.ts                  # 4-branch, 16-node technology tree
│   │   ├── events.ts                    # 6 scripted 1935 Crisis Events
│   │   └── i18n.ts                      # Complete EN / ไทย bilingual dictionary
│   ├── engine/
│   │   ├── strategic/                   # types, strategicEngine, strategicAI, autoResolve + tests
│   │   └── tactical/                    # isoMath, tacticalTypes, mapGenerator, tacticalEngine, tacticalAI + tests
│   ├── renderers/
│   │   ├── StrategicMapRenderer.ts      # Native SVG Voronoi renderer, nation labels, marching arrows, inertia
│   │   └── IsometricBattleRenderer.ts   # CoH painted terrain, 12 WWII sprites, craters, weather, shake, viewport bounds
│   ├── components/
│   │   ├── TitleScreen.tsx              # Swiss landing screen, v1.2.x badge, Android APK download / in-app updater
│   │   ├── NationSelect.tsx             # All 54 nations filterable by Bloc / Tier / Search
│   │   ├── SkirmishSetup.tsx            # Instant Tactical RTS skirmish configurator
│   │   ├── StrategicView.tsx            # Grand Strategy HUD, hover tooltip, inspector, tech, diplomacy, news wire
│   │   ├── TacticalView.tsx             # 100dvh Isometric RTS HUD, Ctrl+1-4 groups, hotkeys, minimap viewport box
│   │   ├── SettingsDrawer.tsx           # Unified ⚙ drawer: Graphics Low/Med/High, Master/Music/SFX, Hotkeys
│   │   ├── DispatchCurtain.tsx          # 0.9s Swiss sector deployment transition curtain
│   │   ├── AfterActionModal.tsx         # Detailed post-battle report (casualties, structures, damage, MVP)
│   │   ├── EventModal.tsx               # 1935 Crisis Event decision modal
│   │   └── BattlePromptModal.tsx        # Choose Isometric Command vs. Auto-Resolve
│   └── services/
│       ├── audioService.ts              # Master/Music/SFX Web Audio suite + per-weapon SFX + dynamic 1935 music
│       ├── platformService.ts           # Capacitor Android detection, immersive StatusBar, hardware Back button
│       ├── updateService.ts             # Offline-safe GitHub Releases latest APK version checker + tests
│       └── saveService.ts               # LocalStorage slots + JSON export/import + tests
```

---

## 4. Layer 1 — Grand Strategy World Simulation

### 4.1 High-Definition Variable-Density Voronoi SVG World Map & 1935 Borders
- **Projection & Zero Modern Borders**: `d3-geo` `geoNaturalEarth1` fitted to `3200×1640`, excluding Antarctica (`ISO numeric 010`). `topojson-client`'s `merge()` fuses all modern country polygons into pure continental/island coastlines (`LANDMASS_SVG_PATH`), eliminating **100% of modern country borderlines**.
- **Variable-Density Organic Voronoi Provinces (1,787)**: `scripts/generateProvinces.mjs` uses `d3-delaunay` Voronoi tessellation with strategic density weighting (`11px` spacing in the European Heartland = **259 dense provinces**, `12.5px` in East Asia, `15.5–16px` in India/SE Asia/Eastern USA vs `60–72px` in Siberia = **65 massive frontier provinces**, Sahara, Northern Canada, and Outback), plus forward-projection wrap-around guards and strategic peninsula/island anchors. Clipping to `#fv-earth-50m-clip` guarantees **100% solid coastline & island coloring with ZERO beige gaps**.
- **Dynamic 1935 Borders & Cartographic Polish**: Shared Voronoi polygon edges dynamically draw exact 1935 national borders aligned with `1935 (2024).png` (German Mittelafrika/East Prussia/Sumatra, Greater Hungary, British Cyrenaica/Aden/PNG, unified Iraq/Syria/Jordan, Japanese Manchuria/Korea/Sakhalin/Taiwan, Dutch East Indies). `StrategicMapRenderer.ts` renders directly to a native `<svg>` with `shape-rendering="geometricPrecision"`, `vector-effect="non-scaling-stroke"`, uppercase territory nation labels, compact NATO army counters, animated marching arrows, pulsing frontline battle rings, desktop hover province tooltips, and smooth inertial `viewBox` zooming up to **16x zoom** with zero aliasing.

### 4.2 All 54 Playable Nations & 5 Power Blocs
Every nation from the Entity Stats sheet is playable across 5 canonical blocs (`ATO`, `IFN`, `EURASIAN_UNION`, `TREATY_OF_ROME`, `AUF`) + `NON_ALIGNED`. Starting resources scale from canonical Power Index and Personnel with a Day-0 IC floor (`240 + scale * 220`) so even minor nations can immediately build, recruit, and research.

### 4.3 Economy, Time, Tech Tree, Characters & Crisis Events
- **Time & Resources**: Starts **1 January 1935** (`0x / 1x / 2x / 4x`), 4 resources (`Industry`, `Manpower`, `Oil`, `Political Power`), diplomacy (`War`, `Peace`, `Alliance`), Autonomous Strategic AI, and Auto-Resolve vs. Isometric Battle prompt.
- **16-Node Tech Tree (4 Branches)**:
  - **Land**: `land_1` Combined Arms → `land_2` Steel Cavalry (`medium_tank`) → `land_3` Heavy Siege Artillery (`artillery`) → `land_4` Heartland Deep Battle.
  - **Air & Naval**: `air_1` Tactical Air Recon (`air_recon`) → `air_2` Carrier & Sub Warfare → `air_3` Strategic Bombers → `air_4` Per Ardua Air Supremacy.
  - **Hard Tech**: `hard_1` Synthetic Oil → `hard_2` Experimental Fission → `hard_3` Megastructures (Atlantropa/Prometheus) → `hard_4` Atomic Ordinance (Atomic Strike).
  - **Soft Tech**: `soft_1` Radio & Radar → `soft_2` Turing Cryptanalysis → `soft_3` Total War Mobilization → `soft_4` Global Hegemony.
- **14 Canonical Special Characters** (`characters.ts`) & **6 Scripted 1935 Crisis Events** (`events.ts`).

---

## 5. Layer 2 — 2D Isometric Tactical RTS (AAA Company of Heroes-lite)

### 5.1 Seamless Organic Battlefield Terrain & Victory Conditions
- **Seamless CoH-Style Painted Terrain**: `IsometricBattleRenderer.ts` bakes a continuous painterly biome surface onto an offscreen canvas texture (`plains`, `urban`, `desert`, `steppe`, `mountain`, `jungle`, `snow`) featuring multi-layered soil/meadow patches, micro-grain speckle, **continuous connected WWII dirt roads** with muddy shoulders and twin armor tread ruts, clustered multi-lobed painted forest canopies with ground shadows, shattered masonry ruins, faceted boulders, and reflective water — **zero checkerboard tile grid**.
- **Fog of War & Dual Win Conditions**: Dynamic per-tile Fog of War (`unexplored` / `explored` / `visible`); win by draining enemy Victory Point tickets (`300 -> 0`) or destroying the enemy `Field Command HQ`. Post-battle outcomes present the Swiss **After-Action Report Modal** and sync surviving forces & province control back to the Strategic Map.

### 5.2 Company of Heroes-lite Combat Depth & Flanking AI
- **Directional Cover**: Standing on `forest` or `ruins` sets `inCover = true` (`+30%` damage reduction, `-40%` suppression intake) with a teal Cover Shield icon.
- **Infantry Suppression**: MG/bunker/tank/artillery hits build suppression (`0..100`, decays `18/s`); at `>= 50`, infantry/AT move `-45%` slower and fire `-30%` slower with an amber suppression bar and `SUPPRESSED` callout.
- **3-Rank Veterancy**: Damage and kills award XP (`100 / 260 / 500`) promoting units through `★`, `★★`, `★★★` (`+10%` max HP and `+10%` damage per rank, `+25%` promotion heal, `+VET I/II/III` floating callout).
- **Construction Scaffolding**: Newly placed field structures construct over `4.2s–5.5s` (`buildProgress: 0.05 -> 1.0`) with visible timber/steel scaffolding before activating production or turrets.
- **Adaptive Flanking AI (`tacticalAI.ts`)**: Counters heavy player armor by recruiting Anti-Tank Guns and sends fast `mechanized`/`medium_tank` squads on lateral flanking paths around contested Victory Points.

### 5.3 Structure & Unit Rosters (12 Painterly Isometric WWII Sprites)
All sprites live in `public/sprites/` and load via relative `./sprites/*.png` URLs so they resolve identically on Web root, GitHub Pages subpath, and offline inside the Android APK.
- **6 Structures**: Field Command HQ (`bld_hq.png`, 400 REQ, 1200 HP), Supply & Requisition Depot (`bld_depot.png`, 130 REQ, `+12 REQ/s`), Field Barracks (`bld_barracks.png`, 160 REQ), Armor Motor Pool (`bld_foundry.png`, 240 REQ), Artillery Park (`bld_artillery.png`, 260 REQ), Concrete Pillbox Bunker (`bld_bunker.png`, 140 REQ).
- **6 Unit Classes**: Rifle Squad (`unit_infantry.png`, 60), Anti-Tank Gun (`unit_anti_tank.png`, 95, bonus vs Heavy), Steel Cavalry Halftrack (`unit_mechanized.png`, 120, bonus vs Light), Medium Battle Tank (`unit_tank.png`, 185, bonus vs Building), Field Howitzer (`unit_artillery.png`, 210, `9.5` range + `2.0` splash + parabolic shell arc), Tactical Fighter-Bomber (`unit_air.png`, 230, `10` vision + airborne hover).

### 5.4 Adaptive Visual FX & Procedural AAA Audio
- **Adaptive Quality (`LOW / MEDIUM / HIGH`)**: Auto-defaults to `medium` on tablets/phones and `high` on desktop; toggleable live via `⚙ Settings`:
  - Persistent blast craters (`0 / 24 / 64`), screen shake (`0% / 50% / 100%`), biome ambient weather (`0 / 25 / 65` particles), damaged-building smoke plumes (`Off / Subtle / Full`), directional muzzle flashes, glowing bullet tracers, and rally/order lines.
- **Procedural AAA Web Audio (`audioService.ts`)**: Master / Music / SFX gain buses; distinct weapon signatures per unit class (rifle crack, dual-pulse MG, AT crack, 75mm tank thump, booming howitzer + shell whistle, aircraft strafing); dynamic 1935 wartime ambient music that intensifies snare cadence & minor brass ostinato during active firefights.

---

## 6. Swiss International Typographic UI & Command Ergonomics

### 6.1 Immutable Design Tokens
| Token | Hex | Usage |
| :--- | :--- | :--- |
| Architectural Paper | `#F4F2EC` | Primary UI panels, sidebars, docks |
| Editorial White | `#FAFAF7` | Elevated cards, top status bars, buttons |
| Swiss Ink Black | `#111111` | `1px–2px` borders, typography, active states |
| Signal Red | `#D92B2B` | Alerts, war states, hostile VP bar, retreat/danger actions |
| Blueprint Blue | `#1B3B6F` | Friendly VP bar, research progress, Android APK CTA |
| Cartographic Ocean | `#DCE3EB` | World map ocean backdrop |

**Forbidden Patterns**: `rounded-xl`, soft drop shadows, glassmorphism blur, neon glows, or decorative gradients.

### 6.2 `100dvh` Responsive Layout & Controls
- **Root Contract**: `html, body, #root` and all 5 screens use `h-[100dvh] w-full overflow-hidden` with `pb-[env(safe-area-inset-bottom)]` so Android gesture bars and mobile browser chrome never clip bottom controls.
- **Command Ergonomics**:
  - Keyboard: `WASD/Arrows` (Pan), `Scroll` (Zoom), `Ctrl+1..4` / `1..4` (Control Groups + double-tap focus), `A` (Attack-Move), `S` (Stop), `H` (Focus HQ), `Space` (Pause), `Esc` (Cancel).
  - Touch: 1-finger pan, 2-finger pinch-to-zoom, floating `[SELECT | MOVE/ATK | PAN | ALL | STOP]` + `[1][2][3][4]` strip, and live white **Minimap Camera Viewport Box**.

---

## 7. Dual-Platform Architecture (Web + Android APK) & Auto-Update Pipeline

### 7.1 Single-Codebase Parity Contract
From v2.0 onward, **every feature, asset, and bug fix MUST ship simultaneously to both Web and Android APK** from the single `main` branch:
- **Package Identity**: `com.fuyukiverse.heartland1935` (`FuyukiVerse 1935`), `minSdk 24` (Android 7.0+), `targetSdk 36`.
- **Native Shell Polish**: Sticky immersive full-screen mode (`MainActivity.java`), `fullSensor` seamless auto-rotate without WebView reload (`AndroidManifest.xml`), hardware WebGL acceleration, Swiss 1935 adaptive icons (`mdpi`..`xxxhdpi`), and hardware Back button navigation (`platformService.ts`).
- **Offline-First Bundling**: `npx cap sync android` copies the entire `dist/` directory (all 12 WWII sprites, 1,787-province Voronoi dataset, JS/CSS bundles) directly into `android/app/src/main/assets/public/`, allowing 100% offline play on Android.
- **In-App Update Checker (`updateService.ts`)**: When launched on Android with internet connectivity, silently checks `releases/latest` on GitHub and displays a non-intrusive Signal Red update banner on `TitleScreen` when `latestBuild > __APP_BUILD__`.

### 7.2 Persistent Keystore & Automated GitHub Actions CI/CD
Every push to `main` triggers `.github/workflows/release-dual-platform.yml`:
1. Runs `npm ci`, `npm run typecheck`, and `npm test` (12+ Vitest tests).
2. Builds the shared bundle with synchronized `APP_VERSION_CODE=${{ github.run_number }}` and `APP_VERSION_NAME=1.2.${{ github.run_number }}`.
3. **Web Auto-Deploy**: Force-publishes `dist/` to `gh-pages` → live immediately at `https://fuyukawa-mitsuki.github.io/fuyukiverse-heartland-rts/`.
4. **Android APK Auto-Build & Release**: Syncs Capacitor (`npx cap sync android`), decodes the encrypted persistent RSA-2048 keystore from GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`), compiles `./gradlew assembleRelease`, verifies the signature with `apksigner`, and updates GitHub Release **`latest`** with **`FuyukiVerse-1935-latest.apk`** + versioned **`FuyukiVerse-1935-v1.2.<N>.apk`**.
5. Because every CI build uses the **exact same persistent release keystore**, Android users install newer APKs **in-place over existing installs without losing saved campaigns**.

### 7.3 Mandatory Dual-Platform Guardrails for Future Development
> [!CAUTION]
> Every contributor or AI agent modifying this codebase MUST enforce these rules:
> 1. **Relative Asset Paths Only**: Always reference bundled public assets with `./` (e.g., `./sprites/unit_tank.png`), NEVER leading `/sprites/...`, or offline Android Capacitor WebView will fail to load them.
> 2. **Zero External Runtime Dependencies**: Never rely on external CDNs, Google Fonts, or remote media for core gameplay — the Android APK must remain 100% playable offline.
> 3. **Safe-Area & `100dvh` Invariant**: All screens must use `h-[100dvh]` and respect `env(safe-area-inset-*)` in both Portrait and Landscape orientations.
> 4. **Never Commit Keystores**: `*.jks`, `*.keystore`, and `android/local.properties` must remain gitignored; signing keys live exclusively in GitHub Actions Secrets.
> 5. **Verify Both Targets Before Pushing**: Run `npm run typecheck && npm test && npm run build` (and `npx cap sync android` + `./gradlew assembleRelease` whenever native Android plugins or Gradle files change).

### 7.4 v2.1 Release Additions (Homepage, FuyukiVerse Brand Identity & Deep Gameplay/Graphics Overhaul)
- **Swiss Editorial Homepage (`HomePage.tsx`) & Adaptive Entry**: Web opens on the scrollable Swiss Editorial Homepage (`#home` ↔ `#play` hash routing, `<300 KB` initial entry JS via `React.lazy()` + build-time coastline SVG bake in `bakedGeoPaths.json` & `worldStats.ts`), featuring 1-click Flashpoint Skirmishes, 5-Bloc dossiers, 1935 Lore Timeline, and direct Android APK download. Offline Android APK boots directly into the compact `100dvh` Command Hub (`TitleScreen.tsx`) with an offline `FieldManualModal.tsx`.
- **FuyukiVerse Brand Identity (`FV-CI v1.1`)**: Official Black Double-Headed Eagle (`./brand/fv-symbol.svg`) on Swiss `#F4F2EC` paper across Web favicons, `manifest.webmanifest`, OG card, Android adaptive/legacy/monochrome launcher icons (`mdpi`–`xxxhdpi`), and all 11 Android `splash.png` screens, plus `./brand/fv-logo.svg` & `./brand/fv-network-compact.svg` on the Homepage.
- **Modern RTS Hybrid Controls**: Conflict-free desktop controls (`WASD` / Arrows / Middle-Drag pan; **`Q`** or `Shift+RMB` = Attack-Move; **`X`** = Stop; **`R`** = Retreat to HQ; **`G`** = Hold Position; `RMB` = Move/Attack; `Ctrl+1..4` = Control Groups; `H` = HQ; `Space` = Pause; `Esc` = Cancel).
- **Grand Strategy & Tactical RTS Upgrades**: Full 1-component world connectivity (sea-lane bridges to all 19 island provinces), Idea/Character/Tech multipliers in `tickStrategic()`, multi-hop BFS marches, Army Split/Merge/Reinforce, Supply Lines & Encirclement (`-35%` combat penalty), Campaign Victory/Defeat (`CampaignChronicleModal`), pooled zero-leak PixiJS v8 renderer with blurred offscreen Fog-of-War, Tank Directional Flank Armor (`+40%`), Campaign unit tech-gating (`land_2`/`land_3`/`air_1`), `hard_4` Atomic Strike, `visionBonus`, `cipher_reveal`, fordable rivers/bridges, Audio 2.0, and full `EN / ไทย` localization for all 54 nations.

### 7.5 v2.2 Release Additions (Operation: RTS Autonomous Completion)
- **Full Tactical Command & Formation Suite**: Added `Patrol (P)` with looping route visualization, `Guard (F)` with friendly escort/tether tracking & leash enforcement, 4 heading-aligned Formations (`line`, `wedge`, `column`, `box`, cycle `V`) placing armor ahead of artillery, full `1–9` Control Groups (`Ctrl+1..9`), Tactical Speed controls (`0.5× / 1× / 1.5× / 2×`, `-`/`+`) with bounded sub-stepping, and a Swiss-Editorial **Pause Menu** (`Esc`) with **Restart Match**.
- **6 In-Match Field Doctrine Upgrades**: Researchable via Munitions & Fuel (*Small Arms Doctrine*, *Sloped Armor Plates*, *Motorized Supply Convoys*, *Signal & Rangefinder Optics*, *Ordnance Fire Control*, *Reinforced Field Engineering*) by both player and AI.
- **Zero-Cheat 6-Module Enemy AI**: Eliminated Marshal resource cheats; scaled `Recruit / Commander / Marshal` strictly via cadence, vision-bounded intelligence, scouting, base-defense scramble, destroyed-structure rebuilding, counter-production, flanking, wounded-armor retreat micro, Field Upgrades, and legal General Ability execution.
- **Mid-Battle Tactical Save/Load & Accessibility**: Added **5 Named Tactical Save Slots + Quick-Save (`F5`) / Quick-Load (`F9`)** with RLE Fog compression (`tacticalSaveService.ts`, zero runtime coupling to keep entry `<300 KB`), plus `panSpeed`, `healthBarMode`, and `colorblindPalette` in `SettingsDrawer.tsx`.
- **Engine Performance Engineering**: Upgraded A* to a zero-allocation binary min-heap with generation-stamped typed arrays, cached walkability bitmask, `4×4` spatial hash grid, and in-place particle compaction — verified at `p95 = 2.697 ms/tick` for **120 active units** (`194/194` automated tests passing).

### 7.6 v2.3 Release Additions (4-Tier Strategic OOB, Military Upkeep & Autonomous 1935–1940+ World Engine)
- **4-Tier Order of Battle & Strategic Theaters**: Implemented `Brigade` (smallest independent unit, `3 Brigades = 1 Division`) → `Division` → `Army` (strictly capped at `24 Divisions / 72 Brigades`) → `CommandArmyGroup` (capped at `5 Armies`) → `StrategicTheater` (`GARRISON / DEFEND / ADVANCE` + `AUTO-ASSIGN`) with an interactive `05 // OOB & THEATERS` Swiss drawer and Brigade/Division (`BRIG / DIV`) recruitment toggle.
- **Daily Military Upkeep, Soft Force Limit & Whole-Nation Deficit Cascade**: Added daily IC/Oil/Manpower upkeep (`2×` over Force Limit, `3×` above `150%`). Running deficits cascades across the entire state: daily Stability drain, civilian factory output penalties below `70%` stability, `-40%` PP gain, `-45%` IC-deficit research slowdown (`0.15×` below `30%` stability), `-4` morale/day, `-25%` combat / `-35%` Oil-deficit Armor/Air auto-resolve penalties, recruitment freeze after `5` bankrupt days, and automatic demobilization after `15` bankrupt days.
- **Autonomous 1935–1940+ World Engine & `OBSERVE` Mode**: Expanded canonical crises to **20 1935–1940 FuyukiVerse events** with `worldEffects` (`worldTension`, wars, alliances) plus recurring post-1939 dynamic flashpoints (`generateDynamicWorldEvent()`). Added autonomous bot diplomacy (`runAutonomousBotDiplomacy()`: bloc invites, wars + Bloc Call-to-Arms, wartime Lend-Lease, war-exhaustion ceasefires), non-blocking `OBSERVE` (`OBS`) mode, and color-coded `WORLD WIRE DISPATCH` (`ALL` / `MY NATION`).
- **Single Combined SVG Province-Faction Badges & Legacy v2 Save Migration**: Replaced diagonal multi-army SVG cascades with one crisp Swiss NATO badge per `(provinceId, factionId)` (`×N` multi-army pill, Army Group header bar, red deficit/supply alert dot), added automatic legacy v2 save migration (`sanitizeAndMigrateStrategicState()`), and split `strategic-engine` into its own Vite chunk (`index-DSanblG0.js = 183.19 kB`, `202/202` tests passing).
- **Non-Core Occupation Resistance, Partisan Uprisings & Anti-Bordergore Engine**: Canonical 1935 cores yield 100% output, whereas occupied non-core provinces yield reduced extraction (`25%` IC / `10%` MP base scaling with `compliance` & `resistance`), charge daily occupation garrison IC/MP upkeep, suffer partisan sabotage & morale drain, and trigger contiguous **Partisan Uprisings** (`resistance ≥ 80%`) plus rapid collapse of cut-off unguarded pockets. Added Allied Core Liberation & Contiguous-Ally Front Attribution, border-cohesion pocket-closing AI with anti-snaking & transoceanic restraint, Clean Peace Border Settlement (`offer_peace`), `PACIFY` / `RETURN CORE` actions, and a dedicated **`RESIST`** SVG map mode.

### 7.7 v3.0 Release Additions (Mega Overhaul — 512×512 8P RTS, Destructible Bridges, Naval & Air Warfare, Campaign OST & Consequences)
- **CoH Deliberate Pacing & Scalable 128–512 Maps / 2–8 Players**: Rebalanced tactical movement (`-35%`), unit durability (`+45%` HP), VP bleed (`1.2 / 2.5 / 4.5` VP/s), and early AI buildup grace (`25s`). Added `128×128 / 256×256 / 384×384 / 512×512` maps and `2–8` player Team & FFA skirmishes (`1v1`, `2v2`, `3v3`, `4v4`, `4P FFA`, `8P FFA`) with adaptive per-slot pop caps (`24 / 18 / 14 / 12`), `32×32`-tile virtual PixiJS terrain chunk streaming, 2-level Hierarchical A* (`16×16` coarse portal graph), viewport-local Fog-of-War, camera-frustum culling, and compact deterministic-terrain tactical saves (`< 25 KB` even on `512×512`).
- **Destructible & Repairable Bridges + 3 Dedicated Bridge Maps**: Added `bridge_viaduct`, `bridge_twin_spans`, and `strait_causeway` presets playable in Skirmish and wired into Campaigns `I-01`, `E-02`, and `J-03`. Bridges take combat/bombardment damage and Infantry Demolition Charges (`D`, `25` Munitions), sinking land units and converting spans to impassable water until rebuilt by Infantry (`12s`, `35` Munitions).
- **Full Naval & Air Warfare Across Both Layers**:
  - *Tactical RTS*: Added `naval_pier` (`gunboat`, `monitor`) and `airfield` (`fighter`, `dive_bomber`) with 12 bundled WebP/PNG sprites, coastal/airfield placement validation, water-channel naval navigation, and unobstructed air flight.
  - *Grand Strategy*: Added `StrategicFleet` (seeded from 1935 `navyVessels` — 36 initial fleets, Sea-Lane Blockades, daily Naval Battles, `+20%` Shore Bombardment) and `StrategicAirWing` (seeded from `totalAirWings` — 70 initial wings, 3-hop Air Superiority `+12%` / CAS `+18%` / Strategic Bombing), SVG map fleet/air badges + 3-hop range ring, `06 // AIR & NAVAL` drawer, compact tuple v2 saves, and naval/air carry-in into tactical battles.
- **Campaign Briefing Soundtracks, 9 Memorable Characters & Persistent Bottom-Up Consequence Widget**: Added 3 procedural 1935 briefing OSTs (`briefing_imperial`, `briefing_eurasian`, `briefing_japanese`), 9 canonical characters (`src/data/campaignCharacters.ts`) with Swiss geometric SVG insignia & live battle radio comms, 2-choice post-mission strategic decisions across all 15 missions, 3 endings per campaign, v1→v2 progress auto-migration, and a collapsible slide-up `CampaignConsequenceWidget` in both Campaign Hub and live battles.

### 7.8 v1.2.17 Release Additions (10,986 Provinces & 842 States, HOI4 Peace Conferences, Clickable Changelog & AUF Alignment)
- **10,986 Variable-Density Provinces & 842 Administrative States (`scripts/generateProvinces.mjs`)**: Scaled the world theater 6× to **10,986 provinces** grouped into **842 real Natural Earth 10m Admin-1 States** across all 54 playable nations (**44 canonical Treaty Ports**, **1 connected graph component**). Built a **Hybrid High-DPI Canvas + 1:1 Vector SVG** renderer (`StrategicMapRenderer.ts`) with strict border hierarchy (**Nation `2.2px` > State `1.25px` > zoom-LOD Province `0.45px`**), a new **`STATES`** map mode, and WeakMap dense-array + zero-GC `Int16Array` supply BFS (`~14.7ms/day`).
- **HOI4-Exact State vs Province Buildings & v2→v3 Save Migration**: Split construction into **State-Level** (`civFactories`, `milFactories`, `infrastructure`, `airbaseLevel`, `antiAir`, `fuelRefinery` sharing State building slots) and **Province-Level** (`forts`, `navalPort`, `supplyDepot`), unified in a split Blueprint-Blue State / Signal-Red Province Right Inspector (`StrategicView.tsx`), with lossless compact v3 saves (`~334 KB`) and automatic geographic `v2 (1,787) → v3 (10,986 + 842 States)` migration (`saveService.ts`).
- **HOI4 Peace Conferences & Mid-War Bilateral Treaties (`peaceConference.ts` & `PeaceConferenceModal.tsx`)**: Implemented both **Capitulation Multi-Round Peace Conferences** (War Participation % score bidding + AI rounds) and **Mid-War Bilateral Negotiated Treaties** (two-sided give-and-take swaps with transparent AI Acceptance Score breakdown). Default State transfers + optional Single-Province claims gated by anti-bordergore rules (Treaty Ports/coastal hubs with claimant sea access, contiguous border tiles, or own Cores; isolated landlocked enclaves hard-blocked), plus Puppet/Satellite, Liberate Nation, Return Cores, War Reparations (`20%` IC/Oil, 365d), Demilitarized Zone (`DMZ`, 365d), Force Bloc, and 365-day Truces.
- **Clickable Version Badges + Release Dates + Searchable Changelog Archive**: Every version badge (`v1.2.17 · 2027-01-02`) across `HomePage`, `TitleScreen`, `SettingsDrawer`, and `FieldManualModal` opens `ChangelogModal.tsx` with EN/TH bilingual search & category filters (`v1.0.0` → latest).
- **Canonical Asian United Front (`AUF`) Alignment**: Moved Thailand (`THA`), Indochina (`INC`), and Iran (`IRN`) into `AUF` alongside Japan (`JPN`) and Mongolia (`MNG`) (`src/data/sheetNations.ts`).

---

## 8. Long-Term Development Roadmap (v2.2 – v3.0)

| Milestone | Scope & Features |
| :--- | :--- |
| **v2.2 — Naval & Amphibious Layer** | Sea zones on the Voronoi SVG map, fleets (Carriers, Battleships, Submarines per Dönitz & IJN doctrines), coastal bombardments, and amphibious landings. |
| **v2.3 — Deep Diplomacy & Focus Trees** | Faction-specific 1935 Focus Trees (UK Imperial Federation, China Steel Cavalry, Germany Atlantropa, Japan New World, Italy Imperium Secundum, Russia Heartland), espionage, and peace conferences. |
| **v2.4 — Animated Multi-Frame Sprites & Native Haptics** | Multi-frame sprite sheets (walk cycles, turret recoil, aircraft banking) + Capacitor Haptics vibration on heavy explosions/artillery strikes on Android. |
| **v2.5 — Campaign Bookmarks (1936–1940) & Map Editor** | Additional historical/alternate-history start dates (*Mediterranean Flashpoint 1936*, *Heartland Total War 1938*) and a custom Tactical Skirmish map editor. |
| **v3.0 — Cross-Platform Web + Android Multiplayer** | Deterministic WebRTC / WebSocket 1v1 Tactical RTS Skirmish mode between Web and Android APK players using pure `tacticalEngine.ts`. |
