import { describe, it, expect } from 'vitest';
import {
  buildInProvince,
  createInitialStrategicState,
  getRelation,
  orderArmyMove,
  performDiplomacyAction,
  recruitDivision,
  resolveEventChoice,
  startResearch,
  tickStrategic,
} from '../strategicEngine';
import { calculateAutoResolve } from '../autoResolve';
import { PROVINCE_BY_ID, WORLD_PROVINCES } from '../../../data/worldMap';
import { PLAYABLE_FACTIONS } from '../../../data/factions';

describe('Strategic Grand-RTS Engine (1935 FuyukiVerse — 1,000+ Provinces & 54 Playable Nations)', () => {
  it('initializes 1,000+ real geographic provinces and all 54 canonical playable nations', () => {
    const state = createInitialStrategicState('GBR');
    expect(Object.keys(state.provinces).length).toBe(WORLD_PROVINCES.length);
    expect(Object.keys(state.provinces).length).toBeGreaterThanOrEqual(1000);
    expect(PLAYABLE_FACTIONS.length).toBe(54);

    // Canonical 1935 active conflicts & alliances
    expect(getRelation(state, 'PAL', 'HEJ')).toBe('war');
    expect(getRelation(state, 'RUS', 'MNG')).toBe('war');
    expect(getRelation(state, 'GBR', 'DEU')).toBe('ally');
  });

  it('accumulates resources and triggers the Jan 5, 1935 IAN Emergency Event', () => {
    const state = createInitialStrategicState('JPN');
    const startIC = state.factions.JPN.resources.industry;
    tickStrategic(state, 5);
    expect(state.factions.JPN.resources.industry).toBeGreaterThan(startIC);
    expect(state.activeEvent?.id).toBe('ian_emergency_1935');

    resolveEventChoice(state, state.activeEvent!.choices[0]);
    expect(state.activeEvent).toBeNull();
  });

  it('supports province construction, division recruitment, and tech research for any nation (e.g., Thailand / Siam)', () => {
    const state = createInitialStrategicState('THA');
    const before = state.provinces.bangkok.factories;
    expect(buildInProvince(state, 'THA', 'bangkok', 'factory')).toBe(true);
    expect(state.provinces.bangkok.factories).toBe(before + 1);

    expect(recruitDivision(state, 'THA', 'bangkok', 'infantry')).toBe(true);
    expect(startResearch(state, 'THA', 'land_1')).toBe(true);
    expect(state.factions.THA.activeResearch?.techId).toBe('land_1');
  });

  it('detects hostile army clash and computes deterministic Auto-Resolve', () => {
    const state = createInitialStrategicState('DEU');
    const berlinTpl = PROVINCE_BY_ID.get('berlin')!;
    const neighborId = berlinTpl.neighbors[0];
    // Assign neighbor to POL and declare war
    state.provinces[neighborId].owner = 'POL';
    expect(performDiplomacyAction(state, 'DEU', 'POL', 'declare_war')).toBe(true);

    const berlinArmy = state.armies.find((a) => a.factionId === 'DEU' && a.provinceId === 'berlin')!;
    expect(orderArmyMove(state, berlinArmy.id, neighborId)).toBe(true);

    for (let i = 0; i < 10; i++) {
      if (state.activeEvent) resolveEventChoice(state, state.activeEvent.choices[0]);
      if (state.pendingBattle) break;
      tickStrategic(state, 1);
    }

    expect(state.pendingBattle).not.toBeNull();
    expect(state.pendingBattle?.provinceId).toBe(neighborId);

    const defArmy = state.armies.find((a) => a.id === state.pendingBattle?.defenderArmyId) ?? null;
    const res = calculateAutoResolve(
      state,
      berlinArmy,
      defArmy,
      'POL',
      state.provinces[neighborId].biome,
      state.provinces[neighborId].forts,
      0.5
    );
    expect(res.attackerPower).toBeGreaterThan(0);
    expect(res.defenderPower).toBeGreaterThan(0);
  });
});
