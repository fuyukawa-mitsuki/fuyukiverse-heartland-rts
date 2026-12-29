---
name: rrr-rts-gameplay-iso
description: Dual-layer Grand Strategy simulation (1935 asymmetric OOB, 1-12 frontier corps, reserves, motorized supply, coastal naval support, carryback) and 2D Isometric PixiJS 8 RTS engine (projection, depth sorting, natural terrain, 6 units, 6 buildings, Victory Towers, strict FoW) for FuyukiVerse 1935 (RRR-RTS). Use when changing gameplay mechanics, combat math, AI behavior, isometric rendering, terrain generation, or victory conditions. Don't use for pure UI styling (use rrr-rts-design-ui) or campaign data authoring (use rrr-rts-campaign-author).
---

# RRR-RTS: Dual-Layer Gameplay & 2D Isometric Engine

Use this skill whenever modifying Grand Strategy mechanics (`src/engine/strategic/`), Tactical RTS simulation (`src/engine/tactical/`), or the 2D Isometric PixiJS renderer (`src/renderers/IsometricBattleRenderer.ts`).

Read [`references/combat-and-iso-math.md`](references/combat-and-iso-math.md) for the exact formulas, unit/building blueprints, and isometric depth constants.

## 1. Dual-Layer Architecture & Mode Separation

1. **Mode 01 — Grand Strategy Campaign (`src/engine/strategic/`)**:
   - Real-time pausable world simulation across **54 nations** and **1,787 Voronoi provinces** (`WORLD_PROVINCES`).
   - **Asymmetric 1935 Military Reality**: Every nation deploys Day-1 forces directly scaled from canonical 1935 sheet stats (`1` to `12` frontier corps per nation, **187 active corps worldwide** on Day 1; `PRY` and `ECU` receive a `1`-militia floor; `NPL` deploys `2` Gurkha divisions from its `24,000` specialized force).
   - **Canonical Logistics & Support Modifiers**:
     - **Maximum Reserves** (`maxReserves`): Scales starting manpower and daily reserve manpower income (`getFactionReserveDailyManpowerBonus` shared across `getFactionDailyIncome` and `tickStrategic`).
     - **Motorized Supply** (`motorizedSupply`, `0.0–0.9`): Scales strategic march speed and supply resilience.
     - **Coastal Naval Gunfire Support** (`navyVessels`): Grants `+0%` to `+15%` combat effectiveness on coastal provinces.
   - **Seamless Tactical Transition**: Entering a Mode 01 battle maps strategic army strength, armor, artillery, air wings, fort level, and coastal gunfire into asymmetric tactical starting waves & requisition income, then applies **proportional casualty carryback** back onto the strategic army upon completion.
   - **Strategic Victory**: Controlling `>= 55%` of world provinces (`VICTORY_WORLD_CONTROL_RATIO = 0.55`).
2. **Mode 02 — Annihilation Hub (`Skirmish` & `Story Campaigns`)**:
   - **Skirmish**: ALWAYS enforces fair `1:1` starting forces and identical starting requisition regardless of nation rank so players can test any faction matchup cleanly. Supports two victory modes:
     - `victory_tower`: **3 physical 1935 Victory Towers**, `1,000` starting VP each, `1–1` stalemate (zero bleed), `2–1` standard bleed, `3–0` `-7.5 VP/s` bleed.
     - `annihilation`: **Strict Fog of War**, destroy all enemy structures and combat units to win.
   - **Story Campaigns**: Custom mission forces and 5 victory modes defined in `src/data/annihilationCampaigns.ts`.

## 2. 2D Isometric Engine Standards (`isoMath.ts`, `mapGenerator.ts`, `IsometricBattleRenderer.ts`)

1. **Projection & Depth Sorting**:
   - Diamond isometric grid: `TILE_WIDTH = 64`, `TILE_HEIGHT = 32` (`HALF_TILE_W = 32`, `HALF_TILE_H = 16`).
   - `gridToIso(gx, gy)` → `{ x: (gx - gy) * 32, y: (gx + gy) * 16 }`.
   - `isoDepthKey(gx, gy, layerOffset)` → `(gx + gy) * 100 + layerOffset` — EVERY entity, building, Victory Tower, prop, and unit MUST sort by `isoDepthKey` so south-east foreground objects cleanly occlude north-west background objects.
2. **Natural Company-of-Heroes Terrain (`mapGenerator.ts`)**:
   - Never render flat chessboard grids! Blend procedural elevation shading, biome palettes (`plains`, `forest`, `urban`, `desert`, `arctic`, `mountain`, `jungle`), dirt/paved roads, meandering rivers with `river_ford` and `bridge` chokepoints, craters, `sandbags`, `trench`, `forest`, and `ruins` cover tiles (`inCover` grants `+30%` damage reduction).
   - 5 map presets: `standard`, `river_crossing`, `urban_fortress`, `open_steppe`, `mountain_pass`.
3. **Sprite Grounding & Visual Readability**:
   - Render grounded elliptical drop shadows beneath every unit and building.
   - Use faction-resolved sprites via `resolveUnitSpritePath` / `resolveBuildingSpritePath` (`src/data/factionSprites.ts`) with crisp team-colored selection rings, suppression icons (`suppression >= 50` slows move `-45%` and fire rate `-30%`), and veterancy chevrons (`vetRank 0..3`, `+10%` HP & DMG per rank).
4. **Pathfinding & AI**:
   - `findGridPath` provides 8-directional A* pathfinding with spiral fallback when a goal tile is blocked (capped at `maxSteps = 800` for guaranteed frame safety).
   - Tactical AI (`tacticalAI.ts`) supports `recruit`, `commander`, and `marshal` tiers and must actively contest Victory Towers in `victory_tower` mode or hunt surviving structures/units in `annihilation` mode.

## 3. Verification Requirements

After any gameplay or isometric change:
- Run `npm test` (must pass strategic OOB tests, auto-resolve tests, tactical victory mode tests, and Tier 1–4 E2E simulations).
- Verify zero console errors and `>= 55 FPS` in live `TacticalView` / `StrategicView` at `1024×600`.
