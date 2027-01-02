import { describe, it, expect } from 'vitest';
import { createInitialTacticalState, tickTactical } from '../tacticalEngine';
import type { TacticalBattleConfig } from '../tacticalTypes';
import {
  ALL_ANNIHILATION_MISSIONS,
  ANNIHILATION_CAMPAIGNS,
  buildMissionBattleConfig,
  getMissionById,
  getNextMissionInCampaign,
} from '../../../data/annihilationCampaigns';
import { FACTIONS } from '../../../data/factions';
import {
  getCampaignCompletionCount,
  isMissionUnlocked,
  recordMissionVictory,
  type CampaignProgressState,
} from '../../../services/campaignProgressService';

function makeBaseConfig(overrides?: Partial<TacticalBattleConfig>): TacticalBattleConfig {
  return {
    mode: 'skirmish',
    victoryMode: 'victory_tower',
    provinceId: 'test_sector',
    provinceNameEn: 'Test Sector',
    provinceNameTh: 'สมรภูมิทดสอบ',
    biome: 'plains',
    playerFaction: 'GBR',
    enemyFaction: 'DEU',
    playerIsAttacker: true,
    playerStartingForce: { infantry: 3, armor: 1, artillery: 1, airSupport: 0 },
    enemyStartingForce: { infantry: 3, armor: 1, artillery: 1, airSupport: 0 },
    fortLevel: 1,
    playerAttackMult: 1,
    playerDefenseMult: 1,
    enemyAttackMult: 1,
    enemyDefenseMult: 1,
    seed: 4242,
    ...overrides,
  };
}

describe('Annihilation Mode — Victory Conditions Engine', () => {
  it('Capture Victory Tower: starts at 1,000 VP with 3 towers, enforces 1-1 stalemate (0/s), scales bleed 1/2/3 towers without instant win, and does NOT auto-win on HQ destruction alone', () => {
    const state = createInitialTacticalState(makeBaseConfig({ victoryMode: 'victory_tower' }));
    expect(state.victoryMode).toBe('victory_tower');
    expect(state.playerTickets).toBe(1000);
    expect(state.enemyTickets).toBe(1000);
    expect(state.victoryPoints).toHaveLength(3);

    // Move units away from towers so capture progress stays fixed during bleed checks
    for (const u of state.units) {
      u.x = u.team === 'player' ? 3 : 36;
      u.y = u.team === 'player' ? 36 : 3;
    }

    // 1-1 tie (3rd tower neutral) => exact 0/s stalemate
    state.victoryPoints[0].owner = 'player';
    state.victoryPoints[0].captureProgress = 100;
    state.victoryPoints[1].owner = 'enemy';
    state.victoryPoints[1].captureProgress = -100;
    state.victoryPoints[2].owner = null;
    state.victoryPoints[2].captureProgress = 0;

    tickTactical(state, 0.1);
    expect(state.vpBleedRatePlayer).toBe(0);
    expect(state.vpBleedRateEnemy).toBe(0);
    expect(state.playerTickets).toBe(1000);
    expect(state.enemyTickets).toBe(1000);

    // 2-1 majority (diff = 1) => 1.2 VP/s CoH deliberate drain on enemy
    state.victoryPoints[2].owner = 'player';
    state.victoryPoints[2].captureProgress = 100;
    tickTactical(state, 0.1);
    expect(state.vpBleedRateEnemy).toBeCloseTo(1.2, 5);
    expect(state.enemyTickets).toBeCloseTo(999.88, 3);

    // 2-0 (diff = 2) => 2.5 VP/s
    state.victoryPoints[1].owner = null;
    state.victoryPoints[1].captureProgress = 0;
    const before2 = state.enemyTickets;
    tickTactical(state, 0.1);
    expect(state.vpBleedRateEnemy).toBeCloseTo(2.5, 5);
    expect(before2 - state.enemyTickets).toBeCloseTo(0.25, 3);

    // 3-0 (all 3 towers) => 4.5 VP/s faster bleed, NOT an instant win!
    state.victoryPoints[1].owner = 'player';
    state.victoryPoints[1].captureProgress = 100;
    const before3 = state.enemyTickets;
    tickTactical(state, 0.1);
    expect(state.vpBleedRateEnemy).toBeCloseTo(4.5, 5);
    expect(before3 - state.enemyTickets).toBeCloseTo(0.45, 3);
    expect(state.winner).toBeNull();

    // Destroying enemy HQ alone while enemy barracks/units survive does NOT end Victory Tower mode
    state.buildings = state.buildings.filter((b) => !(b.team === 'enemy' && b.kind === 'hq'));
    tickTactical(state, 0.05);
    expect(state.winner).toBeNull();

    // Enemy tickets dropping to 0 awards player victory
    state.enemyTickets = 0.05;
    tickTactical(state, 0.1);
    expect(state.enemyTickets).toBe(0);
    expect(state.winner).toBe('player');
  });

  it('Strict Fog-of-War Annihilation: spawns 0 Victory Towers, has no ticket bleed, requires 100% enemy buildings AND 100% enemy units destroyed, and never auto-reveals stragglers', () => {
    const state = createInitialTacticalState(makeBaseConfig({ victoryMode: 'annihilation' }));
    expect(state.victoryMode).toBe('annihilation');
    expect(state.victoryPoints).toHaveLength(0);

    // Step 1: Destroying enemy HQ alone does NOT win while other enemy buildings or units exist
    state.buildings = state.buildings.filter((b) => !(b.team === 'enemy' && b.kind === 'hq'));
    tickTactical(state, 0.1);
    expect(state.winner).toBeNull();

    // Step 2: Destroying ALL enemy buildings while 1 hidden enemy infantry unit remains does NOT win
    state.buildings = state.buildings.filter((b) => b.team !== 'enemy');
    const enemyUnits = state.units.filter((u) => u.team === 'enemy');
    expect(enemyUnits.length).toBeGreaterThan(0);
    const loneStraggler = enemyUnits[0];
    loneStraggler.x = 37;
    loneStraggler.y = 2;
    state.units = state.units.filter((u) => u.team === 'player' || u.id === loneStraggler.id);

    // Ensure Fog of War remains strictly unrevealed at the far corner (cipherRevealTimer === 0)
    state.cipherRevealTimer = 0;
    state.fog.fill(0);
    tickTactical(state, 0.1);
    tickTactical(state, 0.1);
    expect(state.winner).toBeNull();
    expect(state.fog[Math.round(loneStraggler.y) * state.width + Math.round(loneStraggler.x)]).toBe(0);

    // Step 3: Eliminating the final enemy unit immediately awards player victory
    loneStraggler.hp = 0;
    tickTactical(state, 0.05);
    expect(state.winner).toBe('player');
  });

  it('Campaign Objective — destroy_hq: wins immediately once enemy HQ is destroyed', () => {
    const state = createInitialTacticalState(makeBaseConfig({ victoryMode: 'destroy_hq' }));
    expect(state.victoryPoints).toHaveLength(0);
    tickTactical(state, 0.05);
    expect(state.winner).toBeNull();

    state.buildings = state.buildings.filter((b) => !(b.team === 'enemy' && b.kind === 'hq'));
    tickTactical(state, 0.05);
    expect(state.winner).toBe('player');
  });

  it('Campaign Objective — hold_the_line: wins once surviveDurationSec elapses with player HQ intact and loses if player HQ falls', () => {
    const state = createInitialTacticalState(
      makeBaseConfig({ victoryMode: 'hold_the_line', surviveDurationSec: 180 })
    );
    state.elapsedSec = 179.95;
    tickTactical(state, 0.01);
    expect(state.winner).toBeNull();

    tickTactical(state, 0.1);
    expect(state.winner).toBe('player');

    // Defeat case: player HQ destroyed before timer expires
    const loseState = createInitialTacticalState(
      makeBaseConfig({ victoryMode: 'hold_the_line', surviveDurationSec: 180 })
    );
    loseState.buildings = loseState.buildings.filter((b) => !(b.team === 'player' && b.kind === 'hq'));
    tickTactical(loseState, 0.05);
    expect(loseState.winner).toBe('enemy');
  });

  it('Campaign Objective — destroy_structures: spawns bonus targets and wins once all designated enemy target facilities are razed', () => {
    const state = createInitialTacticalState(
      makeBaseConfig({
        victoryMode: 'destroy_structures',
        targetBuildingKinds: ['artillery_battery', 'armor_foundry'],
        enemyBonusBuildings: [
          { kind: 'artillery_battery', gx: 34, gy: 12 },
          { kind: 'armor_foundry', gx: 34, gy: 20 },
        ],
      })
    );
    expect(state.victoryPoints).toHaveLength(0);
    expect(state.initialTargetStructures).toBeGreaterThanOrEqual(2);
    tickTactical(state, 0.05);
    expect(state.winner).toBeNull();

    // Destroy all target facilities while leaving enemy HQ intact
    state.buildings = state.buildings.filter(
      (b) => !(b.team === 'enemy' && (b.kind === 'artillery_battery' || b.kind === 'armor_foundry'))
    );
    tickTactical(state, 0.05);
    expect(state.winner).toBe('player');
  });
});

describe('Annihilation Mode — 15-Mission Campaign Catalog & Sequential Progression', () => {
  it('defines exactly 3 campaigns (Imperial, Eurasian, Japanese) with 5 valid missions each (15 total)', () => {
    expect(ANNIHILATION_CAMPAIGNS).toHaveLength(3);
    expect(ANNIHILATION_CAMPAIGNS.map((c) => c.id)).toEqual(['imperial', 'eurasian', 'japanese']);
    expect(ALL_ANNIHILATION_MISSIONS).toHaveLength(15);

    for (const mission of ALL_ANNIHILATION_MISSIONS) {
      expect(FACTIONS[mission.playerFaction]).toBeDefined();
      expect(FACTIONS[mission.enemyFaction]).toBeDefined();
      const cfg = buildMissionBattleConfig(mission);
      const state = createInitialTacticalState(cfg);
      expect(state.victoryMode).toBe(mission.victoryMode);
      expect(state.winner).toBeNull();
      if (mission.victoryMode === 'victory_tower') {
        expect(state.victoryPoints).toHaveLength(3);
        expect(state.playerTickets).toBe(1000);
      } else if (
        mission.victoryMode === 'annihilation' ||
        mission.victoryMode === 'destroy_hq' ||
        mission.victoryMode === 'destroy_structures'
      ) {
        expect(state.victoryPoints).toHaveLength(0);
      }
      if (mission.victoryMode === 'destroy_structures') {
        expect(state.initialTargetStructures).toBeGreaterThan(0);
      }
    }
  });

  it('enforces sequential mission unlocking and records best difficulty & completion counts', () => {
    let progress: CampaignProgressState = { version: 1, missions: {} };

    // Mission 1 of every campaign is unlocked initially; Mission 2 is locked
    expect(isMissionUnlocked('imp_01', progress)).toBe(true);
    expect(isMissionUnlocked('eur_01', progress)).toBe(true);
    expect(isMissionUnlocked('jpn_01', progress)).toBe(true);
    expect(isMissionUnlocked('imp_02', progress)).toBe(false);
    expect(isMissionUnlocked('imp_05', progress)).toBe(false);

    // Completing imp_01 unlocks imp_02 but not imp_03
    progress = recordMissionVictory('imp_01', 'recruit', 210, progress);
    expect(isMissionUnlocked('imp_02', progress)).toBe(true);
    expect(isMissionUnlocked('imp_03', progress)).toBe(false);
    expect(getCampaignCompletionCount('imperial', progress)).toEqual({ completed: 1, total: 5 });

    // Replaying imp_01 on marshal upgrades bestDifficulty and records faster time
    progress = recordMissionVictory('imp_01', 'marshal', 145, progress);
    expect(progress.missions['imp_01'].bestDifficulty).toBe('marshal');
    expect(progress.missions['imp_01'].bestTimeSec).toBe(145);

    // Next mission helper chains I-01 -> I-02 and returns null after I-05
    expect(getMissionById('imp_01')?.code).toBe('I-01');
    expect(getNextMissionInCampaign('imp_01')?.id).toBe('imp_02');
    expect(getNextMissionInCampaign('imp_05')).toBeNull();
  });
});
