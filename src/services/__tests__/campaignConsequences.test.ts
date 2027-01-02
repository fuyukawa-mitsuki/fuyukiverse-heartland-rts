import { describe, expect, it } from 'vitest';
import {
  ALL_ANNIHILATION_MISSIONS,
  ANNIHILATION_CAMPAIGNS,
  buildMissionBattleConfig,
  CAMPAIGN_ENDINGS,
  getMissionById,
} from '../../data/annihilationCampaigns';
import { CAMPAIGN_CHARACTERS, getCharactersForCampaign } from '../../data/campaignCharacters';
import { createInitialTacticalState } from '../../engine/tactical/tacticalEngine';
import {
  computeCampaignConsequenceMods,
  getCampaignDecisions,
  getCampaignEnding,
  migrateCampaignProgress,
  recordMissionDecision,
  recordMissionVictory,
} from '../campaignProgressService';

describe('Campaign Characters (9), 2-Choice Consequences (15 Missions), v1->v2 Migration & 3 Endings', () => {
  it('defines 9 memorable characters (3 per campaign) with bilingual battle radio comms', () => {
    expect(CAMPAIGN_CHARACTERS).toHaveLength(9);
    for (const cid of ['imperial', 'eurasian', 'japanese'] as const) {
      const chars = getCharactersForCampaign(cid);
      expect(chars).toHaveLength(3);
      for (const c of chars) {
        expect(c.name.en.length).toBeGreaterThan(2);
        expect(c.name.th.length).toBeGreaterThan(2);
        expect(c.battleComms.start.en.length).toBeGreaterThan(5);
        expect(c.battleComms.bridge_destroyed.en.length).toBeGreaterThan(5);
        expect(c.battleComms.bridge_rebuilt.en.length).toBeGreaterThan(5);
      }
    }
  });

  it('defines 2 meaningful consequence choices for all 15 missions and 3 distinct endings per campaign', () => {
    expect(ALL_ANNIHILATION_MISSIONS).toHaveLength(15);
    for (const mission of ALL_ANNIHILATION_MISSIONS) {
      expect(mission.consequenceChoices).toHaveLength(2);
      const [optA, optB] = mission.consequenceChoices;
      expect(optA.id).not.toBe(optB.id);
      expect(optA.honorDelta).toBeGreaterThan(0);
      expect(optB.honorDelta).toBeLessThan(0);
    }

    for (const camp of ANNIHILATION_CAMPAIGNS) {
      expect(Object.keys(CAMPAIGN_ENDINGS[camp.id]).sort()).toEqual([
        'heroic',
        'iron_fist',
        'pragmatic',
      ]);
    }

    // Verify 3 dedicated 128x128 bridge missions are wired into campaigns
    expect(getMissionById('imp_01')?.mapPreset).toBe('bridge_viaduct');
    expect(getMissionById('imp_01')?.mapSize).toBe(128);
    expect(getMissionById('eur_02')?.mapPreset).toBe('bridge_twin_spans');
    expect(getMissionById('eur_02')?.mapSize).toBe(128);
    expect(getMissionById('jpn_03')?.mapPreset).toBe('strait_causeway');
    expect(getMissionById('jpn_03')?.mapSize).toBe(128);
  });

  it('migrates legacy v1 campaign progress seamlessly to v2 without losing completions', () => {
    const legacyV1 = {
      version: 1,
      missions: {
        imp_01: { completed: true, bestDifficulty: 'commander', bestTimeSec: 180, completedAt: 1000 },
      },
    };
    const migrated = migrateCampaignProgress(legacyV1);
    expect(migrated.version).toBe(2);
    expect(migrated.missions.imp_01.completed).toBe(true);
    expect(migrated.decisions).toEqual({});
  });

  it('carries cumulative decision modifiers into subsequent missions and resolves all 3 ending tiers', () => {
    let prog = migrateCampaignProgress({ version: 1, missions: {} });

    // Honorable path on imp_01 (+60 MP, +25 FUEL, +1 honor) and imp_02 (+1 ARMOR, +30 FUEL, +1 honor)
    prog = recordMissionVictory('imp_01', 'commander', 210, prog);
    prog = recordMissionDecision('imp_01', 'imp_01_preserve_viaduct', prog);
    prog = recordMissionVictory('imp_02', 'commander', 220, prog);
    prog = recordMissionDecision('imp_02', 'imp_02_protect_pipeline', prog);

    const decisions = getCampaignDecisions('imperial', prog);
    expect(decisions).toHaveLength(2);

    const modsForM3 = computeCampaignConsequenceMods('imperial', 3, prog);
    expect(modsForM3.reqBonus).toBe(60);
    expect(modsForM3.fuelBonus).toBe(55);
    expect(modsForM3.extraArmor).toBe(1);

    // Applying consequenceMods into mission 3 boosts player starting armor & resources
    const m3 = getMissionById('imp_03')!;
    const baseState = createInitialTacticalState(buildMissionBattleConfig(m3, 'commander'));
    const boostedState = createInitialTacticalState(
      buildMissionBattleConfig(m3, 'commander', modsForM3)
    );
    expect(boostedState.playerRequisition).toBeGreaterThan(baseState.playerRequisition);
    expect(boostedState.playerFuel).toBeGreaterThan(baseState.playerFuel);
    expect(
      boostedState.units.filter(
        (u) => u.team === 'player' && (u.kind === 'medium_tank' || u.kind === 'mechanized')
      ).length
    ).toBeGreaterThan(
      baseState.units.filter(
        (u) => u.team === 'player' && (u.kind === 'medium_tank' || u.kind === 'mechanized')
      ).length
    );

    // Ending tiers: +2 honor -> heroic
    expect(getCampaignEnding('imperial', prog).tier).toBe('heroic');

    // Switch both to ruthless -> -2 honor -> iron_fist
    prog = recordMissionDecision('imp_01', 'imp_01_blow_approaches', prog);
    prog = recordMissionDecision('imp_02', 'imp_02_requisition_all', prog);
    expect(getCampaignEnding('imperial', prog).tier).toBe('iron_fist');

    // Mixed choices -> 0 honor -> pragmatic
    prog = recordMissionDecision('imp_01', 'imp_01_preserve_viaduct', prog);
    expect(getCampaignEnding('imperial', prog).tier).toBe('pragmatic');
  });
});
