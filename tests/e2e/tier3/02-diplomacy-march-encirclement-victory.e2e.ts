import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../../../src/data/factions';
import { PROVINCE_BY_ID, WORLD_PROVINCES } from '../../../src/data/worldMap';
import { calculateAutoResolve } from '../../../src/engine/strategic/autoResolve';
import {
  applyBattleOutcomeToStrategic,
  createInitialStrategicState,
  getRelation,
  orderArmyMove,
  performDiplomacyAction,
  tickStrategic,
} from '../../../src/engine/strategic/strategicEngine';

describe('Tier 3.2 — Diplomacy + Multi-Hop March + Encirclement + Auto-Resolve + Victory Flow', () => {
  it('chains GBR/IFN alliance -> invite_bloc -> declare_war -> multi-hop march -> encirclement auto-resolve -> victory', () => {
    const state = createInitialStrategicState('GBR');

    // 1. Canonical GBR <-> IFN alliance
    expect(getRelation(state, 'GBR', 'IND')).toBe('ally');
    expect(getRelation(state, 'GBR', 'AUS')).toBe('ally');

    // 2. Invite non-aligned nation into ATO bloc & verify bloc membership + alliance update
    state.factions.GBR.resources.politicalPower = 500;
    const invited = performDiplomacyAction(state, 'GBR', 'MEX', 'invite_bloc');
    expect(invited, 'GBR (ATO) should be able to invite non-aligned MEX into ATO').toBe(true);
    expect(state.factions.MEX.blocId).toBe('ATO');
    expect(getRelation(state, 'GBR', 'MEX')).toBe('ally');
    expect(getRelation(state, 'FRA', 'MEX'), 'New bloc member MEX should also ally existing ATO member FRA').toBe('ally');

    // 3. Declare war on ITA & verify news log + war state
    const newsBefore = state.newsLog.length;
    expect(performDiplomacyAction(state, 'GBR', 'ITA', 'declare_war')).toBe(true);
    expect(getRelation(state, 'GBR', 'ITA')).toBe('war');
    expect(state.newsLog.length).toBeGreaterThan(newsBefore);

    // 4. Multi-hop BFS march across GBR/friendly provinces
    const gbrArmy = state.armies.find((a) => a.factionId === 'GBR')!;
    const startProv = gbrArmy.provinceId;
    // Find a GBR province exactly 2 hops away
    const hop1List = [...(PROVINCE_BY_ID.get(startProv)?.neighbors ?? []), ...(PROVINCE_BY_ID.get(startProv)?.seaLinks ?? [])].filter(
      (id) => state.provinces[id]?.owner === 'GBR',
    );
    let hop2Target: string | null = null;
    for (const h1 of hop1List) {
      const nbs = [...(PROVINCE_BY_ID.get(h1)?.neighbors ?? []), ...(PROVINCE_BY_ID.get(h1)?.seaLinks ?? [])];
      const found = nbs.find((id) => id !== startProv && !hop1List.includes(id) && state.provinces[id]?.owner === 'GBR');
      if (found) {
        hop2Target = found;
        break;
      }
    }
    expect(hop2Target, 'Expected a 2-hop reachable GBR province from starting army').not.toBeNull();
    expect(orderArmyMove(state, gbrArmy.id, hop2Target!)).toBe(true);

    for (let d = 0; d < 20; d += 1) {
      tickStrategic(state, 1);
      if (gbrArmy.provinceId === hop2Target) break;
    }
    expect(gbrArmy.provinceId).toBe(hop2Target);

    // 5. Encirclement combat penalty against an isolated ITA defender pocket
    const pocketProv = WORLD_PROVINCES.find(
      (p) =>
        p.owner === 'ITA' &&
        p.id !== FACTIONS.ITA.capitalId &&
        !p.isTreatyPort &&
        (p.startingNavalPort ?? 0) < 3 &&
        p.neighbors.length >= 2 &&
        p.seaLinks.length === 0,
    )!;
    state.provinces[pocketProv.id].owner = 'ITA';
    for (const nb of pocketProv.neighbors) {
      state.provinces[nb].owner = 'GBR';
    }
    const itaDefender = state.armies.find((a) => a.factionId === 'ITA')!;
    itaDefender.provinceId = pocketProv.id;
    itaDefender.targetProvinceId = null;
    itaDefender.infantry = 4;
    itaDefender.armor = 1;
    itaDefender.artillery = 0;

    // Compare normal vs encircled defense power in auto-resolve
    const controlState = structuredClone(state);
    const controlDef = controlState.armies.find((a) => a.id === itaDefender.id)!;
    controlDef.provinceId = FACTIONS.ITA.capitalId;
    tickStrategic(controlState, 1);
    const normalRes = calculateAutoResolve(controlState, gbrArmy, controlDef, 'ITA', 'plains', 0, 123);

    tickStrategic(state, 1);
    const encircledRes = calculateAutoResolve(state, gbrArmy, itaDefender, 'ITA', 'plains', 0, 123);
    expect(
      encircledRes.defenderPower,
      `Encircled ITA defender (${encircledRes.defenderPower}) should have lower combat power than supplied defender (${normalRes.defenderPower})`,
    ).toBeLessThan(normalRes.defenderPower * 0.8);

    // 6. Apply Auto-Resolve outcome cleanly & advance to Campaign Victory
    applyBattleOutcomeToStrategic(
      state,
      pocketProv.id,
      gbrArmy.id,
      itaDefender.id,
      'attacker',
      { infantry: Math.max(1, gbrArmy.infantry - 1), armor: gbrArmy.armor, artillery: gbrArmy.artillery, airSupport: gbrArmy.airSupport },
      { infantry: 0, armor: 0, artillery: 0, airSupport: 0 },
    );
    expect(state.provinces[pocketProv.id].owner).toBe('GBR');
    expect(state.armies.find((a) => a.id === itaDefender.id), 'Destroyed defender army must be removed').toBeUndefined();

    // Complete world hegemony -> Victory condition triggers
    for (const p of Object.values(state.provinces)) p.owner = 'GBR';
    tickStrategic(state, 1);
    const outcome =
      (state as unknown as Record<string, unknown>).campaignOutcome ??
      (state as unknown as Record<string, unknown>).victoryState ??
      (state as unknown as Record<string, unknown>).outcome ??
      (state as unknown as Record<string, unknown>).gameOver;
    expect(outcome, 'Achieving global hegemony must trigger Campaign Victory outcome').toBeTruthy();
  });
});
