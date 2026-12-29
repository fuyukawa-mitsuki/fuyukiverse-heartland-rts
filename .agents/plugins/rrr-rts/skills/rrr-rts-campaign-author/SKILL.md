---
name: rrr-rts-campaign-author
description: Authoring and balancing Annihilation Mode Story Campaigns (Imperial, Eurasian, Japanese x 5 sequential missions in src/data/annihilationCampaigns.ts), Skirmish Victory Tower & Strict FoW Annihilation configs, campaign unlock persistence (src/services/campaignProgressService.ts), and 1935 strategic lore events (src/data/events.ts) for FuyukiVerse 1935 (RRR-RTS). Use when adding or tuning missions, victory objectives, briefings, or events. Don't use for core PixiJS rendering/combat mechanics (use rrr-rts-gameplay-iso) or Swiss UI restyling (use rrr-rts-design-ui).
---

# RRR-RTS: Annihilation Campaigns & Narrative Authoring

Use this skill whenever adding, editing, or balancing missions in **Mode 02 (Annihilation Hub)** or narrative events in **Mode 01 (Grand Strategy)**.

Read [`references/campaign-schema-and-balance.md`](references/campaign-schema-and-balance.md) before modifying mission definitions, victory modes, or progression unlocks.

## 1. Mode 02 Annihilation Hub Structure

Mode 02 (`src/components/SkirmishSetup.tsx`) provides two top-level playable modes:

1. **Story Campaigns (`ANNIHILATION_CAMPAIGNS` in `src/data/annihilationCampaigns.ts`)**:
   - **3 Campaigns × 5 Sequential Missions = 15 Missions total**:
     - `imperial` (`GBR`, codes `I-01`..`I-05`) — Imperial Federation of Nations & ATO Coalition
     - `eurasian` (`RUS`, codes `E-01`..`E-05`) — Eurasian Union Heartland Front
     - `japanese` (`JPN`, codes `J-01`..`J-05`) — Empire of Japan & Asian United Front
   - Sequential progression persists via `src/services/campaignProgressService.ts` (`localStorage` key, mission 1 unlocked by default, completing mission `N` unlocks `N+1` and enables the **Next Mission** button inside `AfterActionModal.tsx`).
2. **Skirmish Mode**:
   - Any of the 54 playable nations vs any opponent across all 5 map presets and 3 AI difficulty levels (`recruit`, `commander`, `marshal`).
   - **Strict 1:1 Force Parity**: Skirmish ALWAYS starts both sides with identical balanced forces and requisition (never apply Mode 01 asymmetric military disparities to Skirmish).
   - **Two Canonical Skirmish Victory Modes**:
     - `victory_tower`: 3 physical 1935 Victory Towers (`1,000` VP, `1–1` stalemate, `3–0` `-7.5/s` bleed).
     - `annihilation`: Strict Fog of War — eliminate every enemy structure and unit.

## 2. Authoring Checklist for New/Edited Missions

1. **Unique Deterministic IDs & Seeds**:
   - Follow `imp_01..05`, `eur_01..05`, `jpn_01..05` (or new campaign prefix) and assign a unique deterministic numeric `seed` (`1935xx`) so terrain generation is reproducible in tests and gameplay.
2. **Canonical 1935 Lore Alignment**:
   - Cross-check faction ISO tags (`GBR`, `DEU`, `RUS`, `JPN`, `CHI`, `ITA`, `FRA`, `USA`, etc.) and commanders with `rrr-rts-lore-canon`.
   - Provide full `{ en, th }` `BilingualText` for `title`, `theater`, `briefing`, `objectiveSummary`, and `enemyCommander`.
3. **Victory Mode Parameters**:
   - `victory_tower`: specify `startingTickets` (default `1000`).
   - `hold_the_line`: specify `surviveDurationSec` (e.g., `180`–`300`).
   - `destroy_structures`: specify `targetBuildingKinds` and optional `enemyBonusBuildings` placed on walkable map coordinates.
   - `destroy_hq` / `annihilation`: ensure enemy HQ and starting forces are cleanly reachable on the chosen `mapPreset`.
4. **Difficulty Curve Across Missions 1 → 5**:
   - Mission 1 (`recruit`): gentle onboarding, player slight edge, `+120–150` `startingReqBonus`.
   - Missions 2–3 (`commander`): balanced combined-arms friction, terrain chokepoints (`river_crossing`, `mountain_pass`).
   - Missions 4–5 (`marshal`): fortress sieges (`urban_fortress`), multi-structure objectives, intense endgame climax.

## 3. Authoring 1935 Strategic Events (`src/data/events.ts`)

- Keep every event grounded in 1935 FuyukiVerse politics (no post-1945 anachronisms).
- Every `EventChoice` must present meaningful strategic tradeoffs (IC / Manpower / Oil / PP / diplomatic relations) with `{ en, th }` copy.
- Validate with `npm test` (including campaign & tactical victory unit/E2E suites).
