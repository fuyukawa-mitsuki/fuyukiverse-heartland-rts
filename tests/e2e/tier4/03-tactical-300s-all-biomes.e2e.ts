import { describe, expect, it } from 'vitest';
import type { BiomeType } from '../../../src/data/worldMap';
import { runTacticalAI } from '../../../src/engine/tactical/tacticalAI';
import {
  createInitialTacticalState,
  isTileCover,
  isTileWalkable,
  orderUnitsMove,
  queueUnitProduction,
  tickTactical,
} from '../../../src/engine/tactical/tacticalEngine';
import { makeBattleConfig, makeBuilding } from '../helpers/testUtils';

const ALL_BIOMES: BiomeType[] = ['plains', 'urban', 'desert', 'steppe', 'mountain', 'jungle', 'snow'];

describe('Tier 4.3 — Scenarios 4 & 5: 300s Tactical RTS Sim (All 7 Biomes + River) & Difficulty/Tech-Gating', () => {
  it('Scenario 4: runs a 300-second live Tactical RTS simulation across ALL 7 biomes + river_crossing with zero NaN/zombies/stuck units', () => {
    const scenarios: Array<{ label: string; biome: BiomeType; preset?: 'standard' | 'river_crossing'; seed: number }> = [
      ...ALL_BIOMES.map((biome, idx) => ({ label: biome, biome, preset: 'standard' as const, seed: 193500 + idx * 37 })),
      { label: 'river_crossing', biome: 'plains', preset: 'river_crossing', seed: 193599 },
    ];

    for (const sc of scenarios) {
      const state = createInitialTacticalState(
        makeBattleConfig({
          biome: sc.biome,
          mapPreset: sc.preset,
          aiDifficulty: 'commander',
          seed: sc.seed,
          playerStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 1 },
          enemyStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 1 },
        }),
      );

      // 1. Cover tiles must exist in EVERY biome
      let coverTiles = 0;
      for (let y = 0; y < state.height; y += 1) {
        for (let x = 0; x < state.width; x += 1) {
          if (isTileCover(state, x, y)) coverTiles += 1;
        }
      }
      expect(coverTiles, `Scenario "${sc.label}" must have >= 10 cover tiles`).toBeGreaterThanOrEqual(10);

      if (sc.preset === 'river_crossing') {
        expect(
          state.tiles.filter((t) => t === 'water').length,
          'river_crossing scenario must generate water river tiles',
        ).toBeGreaterThanOrEqual(15);
      }

      // 2. Starting ground units must spawn on walkable tiles
      for (const u of state.units) {
        if (u.kind === 'air_recon') continue;
        expect(
          isTileWalkable(state, Math.floor(u.x), Math.floor(u.y)),
          `Scenario "${sc.label}": starting unit ${u.id} spawned on unwalkable tile`,
        ).toBe(true);
      }

      // 3. Push player units to contest VPs & run 300 simulated seconds (1,200 steps @ dt=0.25)
      const vpMid = state.victoryPoints[1] ?? state.victoryPoints[0];
      const playerGround = state.units.filter((u) => u.team === 'player');
      orderUnitsMove(
        state,
        playerGround.map((u) => u.id),
        vpMid.gx,
        vpMid.gy,
        true,
      );

      let totalShotsFired = 0;
      for (let step = 0; step < 1200; step += 1) {
        if (step % 6 === 0) runTacticalAI(state);
        // Periodically rally idle player squads toward contested VPs so combat stays active
        if (step > 0 && step % 120 === 0) {
          const idlePlayer = state.units.filter((u) => u.team === 'player' && u.path.length === 0 && !u.targetEntityId);
          if (idlePlayer.length > 0) {
            const targetVp = state.victoryPoints[(step / 120) % state.victoryPoints.length] ?? vpMid;
            orderUnitsMove(
              state,
              idlePlayer.map((u) => u.id),
              targetVp.gx,
              targetVp.gy,
              true,
            );
          }
        }

        const events = tickTactical(state, 0.25);
        totalShotsFired += events.firedKinds.length;

        // Every unit must remain finite and strictly alive (zero zombie hp <= 0 units)
        for (const u of state.units) {
          expect(Number.isFinite(u.x) && Number.isFinite(u.y), `${sc.label}: NaN unit coords`).toBe(true);
          expect(u.hp, `${sc.label}: dead/zombie unit ${u.id} remained in state.units`).toBeGreaterThan(0);
          if (u.kind !== 'air_recon') {
            const tile = state.tiles[Math.floor(u.y) * state.width + Math.floor(u.x)];
            expect(
              tile !== 'rock' && tile !== 'water',
              `${sc.label}: ground unit ${u.id} entered impassable ${tile} at (${Math.floor(u.x)},${Math.floor(u.y)})`,
            ).toBe(true);
          }
        }

        if (state.winner) break;
      }

      expect(Number.isFinite(state.playerTickets) && Number.isFinite(state.enemyTickets)).toBe(true);
      expect(Number.isFinite(state.playerRequisition) && Number.isFinite(state.enemyRequisition)).toBe(true);
      expect(
        totalShotsFired > 0 || state.winner !== null || state.victoryPoints.some((v) => v.captureProgress !== 0),
        `Scenario "${sc.label}": expected live combat or VP capture activity over 300s simulation`,
      ).toBe(true);
    }
  });

  it('Scenario 5: verifies AI Difficulty (recruit vs marshal) & Campaign Tech-Gating vs Skirmish full-match behavior', () => {
    const runDifficultySample = (aiDifficulty: 'recruit' | 'marshal') => {
      const state = createInitialTacticalState(
        makeBattleConfig({
          biome: 'plains',
          aiDifficulty,
          seed: 193555,
          playerStartingForce: { infantry: 2, armor: 1, artillery: 0, airSupport: 0 },
          enemyStartingForce: { infantry: 2, armor: 1, artillery: 0, airSupport: 0 },
        }),
      );
      let aiTrainedOrBuiltScore = 0;
      const startBuildings = state.buildings.filter((b) => b.team === 'enemy').length;
      const startUnits = state.units.filter((u) => u.team === 'enemy').length;

      for (let step = 0; step < 480; step += 1) {
        if (step % 6 === 0) runTacticalAI(state);
        tickTactical(state, 0.25);
        if (state.winner) break;
      }

      const endBuildings = state.buildings.filter((b) => b.team === 'enemy').length;
      const endUnits = state.units.filter((u) => u.team === 'enemy').length;
      aiTrainedOrBuiltScore =
        Math.max(0, endBuildings - startBuildings) * 2 +
        Math.max(0, endUnits - startUnits) +
        state.metrics.playerUnitsLost +
        Math.round(state.enemyRequisition / 100);
      return {
        state,
        endBuildings,
        endUnits,
        enemyReq: state.enemyRequisition,
        score: aiTrainedOrBuiltScore,
        playerTickets: state.playerTickets,
      };
    };

    const recruit = runDifficultySample('recruit');
    const marshal = runDifficultySample('marshal');

    expect(
      marshal.score > recruit.score ||
        marshal.enemyReq > recruit.enemyReq ||
        marshal.playerTickets < recruit.playerTickets ||
        marshal.endUnits > recruit.endUnits,
      `Marshal AI (score=${marshal.score}, req=${marshal.enemyReq.toFixed(0)}, units=${marshal.endUnits}) must be measurably stronger/faster than Recruit AI (score=${recruit.score}, req=${recruit.enemyReq.toFixed(0)}, units=${recruit.endUnits})`,
    ).toBe(true);

    // Campaign Tech-Gating vs Skirmish full-match check
    const camp = createInitialTacticalState(
      makeBattleConfig({
        mode: 'campaign',
        unlockedUnits: ['infantry', 'mechanized', 'anti_tank'],
        seed: 193566,
      }),
    );
    const skir = createInitialTacticalState(
      makeBattleConfig({
        mode: 'skirmish',
        seed: 193566,
      }),
    );

    for (const st of [camp, skir]) {
      st.playerRequisition = 2000;
      st.playerMunitions = 500;
      st.playerFuel = 500;
      st.buildings.push(
        makeBuilding({
          id: 'foundry_s5',
          team: 'player',
          kind: 'armor_foundry',
          gx: 10,
          gy: 30,
        }),
      );
    }

    expect(queueUnitProduction(camp, 'foundry_s5', 'medium_tank'), 'Campaign without land_2 must gate medium_tank').toBe(false);
    expect(queueUnitProduction(skir, 'foundry_s5', 'medium_tank'), 'Skirmish must keep medium_tank unlocked').toBe(true);
  });
});
