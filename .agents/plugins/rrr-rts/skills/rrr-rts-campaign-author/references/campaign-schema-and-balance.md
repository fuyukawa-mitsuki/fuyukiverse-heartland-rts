# RRR-RTS Annihilation Campaign Schema & Balance Reference

Authoritative schema from `src/data/annihilationCampaigns.ts` and `src/engine/tactical/tacticalTypes.ts`.

## 1. `AnnihilationMissionDef` Contract

```ts
export interface AnnihilationMissionDef {
  id: string;                          // e.g. 'imp_01', 'eur_03', 'jpn_05'
  code: string;                        // e.g. 'I-01', 'E-03', 'J-05'
  campaignId: 'imperial' | 'eurasian' | 'japanese';
  order: number;                       // 1..5 sequential unlock order
  title: BilingualText;                // { en, th }
  theater: BilingualText;              // { en, th }
  briefing: BilingualText;             // { en, th }
  objectiveSummary: BilingualText;     // { en, th }
  enemyCommander: BilingualText;       // { en, th }
  playerFaction: FactionId;            // Canonical ISO-3 code
  enemyFaction: FactionId;             // Canonical ISO-3 code
  biome: BiomeType;                    // plains | forest | urban | desert | arctic | mountain | jungle
  mapPreset: TacticalMapPreset;        // standard | river_crossing | urban_fortress | open_steppe | mountain_pass
  victoryMode: 'victory_tower' | 'annihilation' | 'destroy_hq' | 'hold_the_line' | 'destroy_structures';
  recommendedDifficulty: 'recruit' | 'commander' | 'marshal';
  seed: number;                        // Deterministic terrain seed
  fortLevel: number;                   // 0..5 starting defensive fortifications
  startingReqBonus: number;            // Extra player starting requisition
  startingTickets?: number;            // Required for 'victory_tower' (standard: 1000)
  surviveDurationSec?: number;         // Required for 'hold_the_line'
  targetBuildingKinds?: BuildingKind[];// Required for 'destroy_structures'
  enemyBonusBuildings?: Array<{ kind: BuildingKind; gx: number; gy: number }>;
  playerStartingForce: { infantry: number; armor: number; artillery: number; airSupport: number };
  enemyStartingForce: { infantry: number; armor: number; artillery: number; airSupport: number };
}
```

## 2. All 5 Supported Tactical Victory Modes

| Mode | Win Condition | Loss Condition | HUD Widget |
| :--- | :--- | :--- | :--- |
| `victory_tower` | Drain enemy VP (`1,000 → 0`) by holding majority of 3 physical Victory Towers (`1–1` stalemate, `3–0` `-7.5 VP/s`) | Player VP reaches `0` or player loses all bases/units | Dual VP bars + 3 Tower ownership badges |
| `annihilation` | Destroy **100%** of enemy buildings AND units (Strict Fog of War) | All player buildings AND units destroyed | Remaining enemy structures + units counter |
| `destroy_hq` | Destroy enemy Field Command HQ (`kind === 'hq'`) | Player HQ destroyed | HQ integrity comparison gauge |
| `hold_the_line` | Survive until `surviveDurationSec` countdown hits `0` | Player HQ / force wiped out before timer expires | Countdown timer + wave pressure badge |
| `destroy_structures` | Destroy all enemy buildings matching `targetBuildingKinds` | Player force/HQ eliminated | Target structure remaining counter |

## 3. Campaign Progress Persistence (`src/services/campaignProgressService.ts`)

- Tracks completed mission IDs per campaign in `localStorage`.
- Mission `order === 1` of each campaign (`imp_01`, `eur_01`, `jpn_01`) is always unlocked.
- Mission `order === N` unlocks as soon as `order === N - 1` is marked completed.
- Completing mission `N < 5` enables the direct **Next Mission** launch button inside `AfterActionModal.tsx`.
