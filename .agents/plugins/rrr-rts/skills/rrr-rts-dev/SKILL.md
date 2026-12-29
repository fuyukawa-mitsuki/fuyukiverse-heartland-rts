---
name: rrr-rts-dev
description: Core architecture, tech stack, module boundaries, state/save serialization, and performance invariants for FuyukiVerse 1935 (RRR-RTS). Use when writing TypeScript/React/Zustand/PixiJS/Capacitor code, refactoring modules, editing saveService.ts, or optimizing bundle size and frame pacing. Don't use for Swiss UI styling (use rrr-rts-design-ui), combat/isometric math (use rrr-rts-gameplay-iso), or CI releases (use rrr-rts-release-qa).
---

# RRR-RTS: Core Development & Architecture

Use this skill for all foundational application development in **FuyukiVerse 1935: The Promise of Heartland** (`/home/antigravity/fuyukawa-mitsuki/fuyukiverse-heartland-rts`).

## 1. Tech Stack & Runtime Targets

- **Frontend**: React 19, TypeScript 5.7 (`tsc --noEmit`), Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React.
- **State**: Zustand 5 (`src/store/gameStore.ts`), pure TypeScript simulation engines decoupled from React.
- **Renderers**:
  - Strategic World Map: High-definition vector SVG (`src/renderers/StrategicMapRenderer.ts`) over 1,787 Voronoi provinces (`d3-geo`, `topojson-client`, `world-atlas`).
  - Tactical Battlefield: 2D Isometric WebGL/Canvas via PixiJS 8 (`src/renderers/IsometricBattleRenderer.ts`).
- **Dual-Platform Packaging**:
  - **Web**: Static GitHub Pages at `/fuyukiverse-heartland-rts/` (`vite.config.ts` uses `base: './'`).
  - **Android**: Capacitor 9 (`@capacitor/core`, `@capacitor/android`, `@capacitor/app`, `@capacitor/status-bar`), package ID `com.fuyukiverse.heartland1935`.
- **Testing**: Vitest 3 (`npm test` runs unit + 4-tier E2E tests).

## 2. Canonical Module Boundaries

```text
src/
├── components/        # Swiss-Editorial React UI views & modals (NO simulation math here)
├── data/              # Static canonical datasets (sheetNations, factions, factionSprites,
│                      #   annihilationCampaigns, characters, events, techTree, i18n, worldStats)
├── engine/
│   ├── strategic/     # Grand Strategy state machine (strategicEngine, strategicAI, autoResolve, types)
│   └── tactical/      # 2D Isometric RTS sim (tacticalEngine, tacticalAI, mapGenerator, isoMath, tacticalTypes)
├── renderers/         # Imperative DOM/SVG & PixiJS 8 renderers (StrategicMapRenderer, IsometricBattleRenderer)
├── services/          # Persistence, audio, platform & OTA update checks (saveService, campaignProgressService,
│                      #   audioService, platformService, updateService)
└── store/             # Single Zustand bridge (gameStore.ts) connecting React UI <-> engines
```

## 3. Hard Architecture Invariants

1. **Zero Heavy Imports on Startup Routes**:
   - `HomePage.tsx`, `TitleScreen.tsx`, `NationSelect.tsx`, and `SkirmishSetup.tsx` MUST import summary counts from `src/data/worldStats.ts` (`PROVINCE_COUNT = 1787`, `TOTAL_NATIONS = 54`, `FACTION_PROVINCE_COUNTS`) — NEVER import `generatedProvinces.json` (`~613 KB`) or `worldMap.ts` eagerly on startup.
   - Keep initial JS entry bundle strictly `< 300 KB`.
2. **Relative Paths Only (`./`)**:
   - Every image, sprite, icon, or JSON fetch MUST use `./sprites/...`, `./brand/...`, `./icons/...`, `./banners/...`, or `./assets/...` (never root-absolute `/sprites/...` or `/assets/...`).
3. **Pure Engine Separation**:
   - Put all deterministic simulation ticks, combat math, and pathfinding inside `src/engine/strategic/` or `src/engine/tactical/` so Vitest can test them headlessly without DOM/WebGL mocks.
4. **Save-State v2 Backward Compatibility (`src/services/saveService.ts`)**:
   - Armies serialize using compact v2 `CompactArmyTuple` arrays to maintain `>= 4x` compression even with 187 Day-1 frontier corps.
   - Always support deserializing both legacy v1 object saves and v2 tuple saves; run `npx vitest run src/services/saveService.test.ts` after any state shape change.
5. **Strategic SVG Map Performance (`59–60 FPS`)**:
   - Never introduce `<clipPath>` elements, SVG filters, or per-frame React re-renders over the 1,787 province paths.
   - Apply pan/zoom directly via transform matrix on the root viewport `<g>` element.
6. **PixiJS 8 Zero-Leak Lifecycle**:
   - Pool projectiles, smoke/explosion particles, and floating combat numbers.
   - Always call `.destroy({ children: true })` and clear ticker listeners when leaving `TacticalView.tsx` to prevent WebGL context exhaustion across repeated battles.
7. **Deterministic Shared Helpers**:
   - Whenever both UI display projections and simulation ticks compute a value (for example `getFactionReserveDailyManpowerBonus(fid)` used by both `getFactionDailyIncome()` and `tickStrategic()`), extract a single shared function so UI readouts and engine ticks never drift.

## 4. Standard Dev Loop

```bash
npm run typecheck      # Strict TypeScript check
npm test               # Full Vitest suite (unit + 4-tier E2E)
npm run build          # Production Vite build -> dist/
npm run preview -- --port 5178 --host 127.0.0.1
```
