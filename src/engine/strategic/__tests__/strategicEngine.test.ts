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
import { WORLD_PROVINCES } from '../../../data/worldMap';

describe('Strategic Grand-RTS Engine (1935 FuyukiVerse)', () => {
  it('initializes all 54 world provinces and canonical 1935 wars', () => {
    const state = createInitialStrategicState('GBR');
    expect(Object.keys(state.provinces).length).toBe(WORLD_PROVINCES.length);
    expect(Object.keys(state.provinces).length).toBeGreaterThanOrEqual(50);

    // Canonical 1935 active conflicts
    expect(getRelation(state, 'MON_PRO_RUS', 'MON_PRO_JPN')).toBe('war');
    expect(getRelation(state, 'SPA_NAT', 'SPA_SOC')).toBe('war');
    expect(getRelation(state, 'ITA', 'ETH')).toBe('war');
    expect(getRelation(state, 'GBR', 'GER')).toBe('ally');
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

  it('supports province construction, division recruitment, and tech research', () => {
    const state = createInitialStrategicState('GER');
    const berlinBefore = state.provinces.berlin.factories;
    expect(buildInProvince(state, 'GER', 'berlin', 'factory')).toBe(true);
    expect(state.provinces.berlin.factories).toBe(berlinBefore + 1);

    expect(recruitDivision(state, 'GER', 'berlin', 'infantry')).toBe(true);
    expect(startResearch(state, 'GER', 'land_1')).toBe(true);
    expect(state.factions.GER.activeResearch?.techId).toBe('land_1');
  });

  it('detects hostile army clash and computes deterministic Auto-Resolve', () => {
    const state = createInitialStrategicState('GER');
    expect(performDiplomacyAction(state, 'GER', 'POL', 'declare_war')).toBe(true);
    expect(getRelation(state, 'GER', 'POL')).toBe('war');

    const berlinArmy = state.armies.find((a) => a.factionId === 'GER' && a.provinceId === 'berlin')!;
    expect(orderArmyMove(state, berlinArmy.id, 'warsaw')).toBe(true);

    // Advance enough days for arrival (clear any event in between)
    for (let i = 0; i < 10; i++) {
      if (state.activeEvent) resolveEventChoice(state, state.activeEvent.choices[0]);
      if (state.pendingBattle) break;
      tickStrategic(state, 1);
    }

    expect(state.pendingBattle).not.toBeNull();
    expect(state.pendingBattle?.provinceId).toBe('warsaw');

    const defArmy = state.armies.find((a) => a.id === state.pendingBattle?.defenderArmyId) ?? null;
    const res = calculateAutoResolve(
      state,
      berlinArmy,
      defArmy,
      'POL',
      state.provinces.warsaw.biome,
      state.provinces.warsaw.forts,
      0.5
    );
    expect(res.attackerPower).toBeGreaterThan(0);
    expect(res.defenderPower).toBeGreaterThan(0);
  });
});
