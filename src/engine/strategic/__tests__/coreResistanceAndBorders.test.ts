import { describe, expect, it } from 'vitest';
import { PROVINCE_BY_ID } from '../../../data/worldMap';
import {
  applyBattleOutcomeToStrategic,
  createInitialStrategicState,
  getFactionDailyIncome,
  getProvinceCoreOwner,
  getProvinceExtractionRates,
  isProvinceCore,
  pacifyProvince,
  performDiplomacyAction,
  returnCoreProvince,
  sanitizeAndMigrateStrategicState,
  setRelation,
  tickStrategic,
} from '../strategicEngine';
import { runStrategicAI } from '../strategicAI';
import { parseCampaignJson, serializeCampaignJson } from '../../../services/saveService';

describe('Non-Core Resistance, Partisan Uprisings, Allied Attribution & Clean Borders', () => {
  it('reduces non-core extraction, charges occupation garrison upkeep, and supports Pacify / Return Core', () => {
    const state = createInitialStrategicState('DEU');
    const paris = state.provinces['paris'];
    expect(paris).toBeDefined();
    expect(getProvinceCoreOwner('paris')).toBe('FRA');
    expect(isProvinceCore(paris)).toBe(true);

    const baselineDeuIncome = getFactionDailyIncome(state, 'DEU');
    expect(baselineDeuIncome.upkeep.occupiedNonCoreCount).toBe(0);
    expect(baselineDeuIncome.upkeep.garrisonIc).toBe(0);

    // Occupy Paris as Germany (non-core!)
    paris.owner = 'DEU';
    paris.resistance = 40;
    paris.compliance = 0;

    expect(isProvinceCore(paris)).toBe(false);
    const ext = getProvinceExtractionRates(paris);
    expect(ext.isCore).toBe(false);
    expect(ext.icMult).toBeLessThan(0.25); // reduced by non-core base & 40% resistance
    expect(ext.mpMult).toBeLessThan(0.1);
    expect(ext.garrisonIc).toBeGreaterThan(0.2);
    expect(ext.garrisonMp).toBeGreaterThan(0.1);

    const occIncome = getFactionDailyIncome(state, 'DEU');
    expect(occIncome.upkeep.occupiedNonCoreCount).toBe(1);
    expect(occIncome.upkeep.garrisonIc).toBeGreaterThan(0);
    expect(occIncome.upkeep.avgResistance).toBe(40);

    // Pacify reduces resistance by 25 and raises compliance by 10
    state.factions['DEU'].resources.politicalPower = 100;
    state.factions['DEU'].resources.manpower = 200;
    expect(pacifyProvince(state, 'DEU', 'paris')).toBe(true);
    expect(paris.resistance).toBe(15);
    expect(paris.compliance).toBe(10);

    // Compact v2 save round-trip preserves non-core resistance & compliance
    const json = serializeCampaignJson(state);
    const parsed = parseCampaignJson(json);
    expect(parsed).not.toBeNull();
    expect(parsed!.provinces['paris'].resistance).toBe(15);
    expect(parsed!.provinces['paris'].compliance).toBe(10);

    // Return core restores ownership to France & clears resistance/compliance
    const ppBefore = state.factions['DEU'].resources.politicalPower;
    expect(returnCoreProvince(state, 'DEU', 'paris')).toBe(true);
    expect(paris.owner).toBe('FRA');
    expect(paris.resistance).toBeUndefined();
    expect(paris.compliance).toBeUndefined();
    expect(state.factions['DEU'].resources.politicalPower).toBe(ppBefore + 10);
  });

  it('triggers rapid resistance & Partisan Uprising liberating unguarded/cut-off non-core enclaves', () => {
    const state = createInitialStrategicState('NZL');
    state.observeMode = true;

    // Simulate Burma occupying an unguarded, cut-off non-core province in Europe (berlin)
    const berlin = state.provinces['berlin'];
    berlin.owner = 'MMR';
    berlin.resistance = 30;
    berlin.compliance = 0;

    // Ensure no MMR armies are garrisoned in Berlin
    state.armies = state.armies.filter((a) => !(a.factionId === 'MMR' && a.provinceId === 'berlin'));

    // Tick 20 days — cut-off unguarded non-core province should rapidly revolt back to Germany!
    for (let d = 0; d < 20; d++) {
      tickStrategic(state, 1);
    }

    expect(berlin.owner).toBe('DEU');
    expect(berlin.resistance).toBeUndefined();
    expect(state.newsLog.some((n) => n.type === 'partisan')).toBe(true);
  });

  it('attributes allied liberations & contiguous-front captures cleanly and cleans exclaves on ceasefire', () => {
    const state = createInitialStrategicState('GBR');

    // 1. Allied Core Liberation: CAN (ally of GBR) recaptures a GBR core occupied by DEU -> goes to GBR
    const scotland = state.provinces['anc_scotland'];
    scotland.owner = 'DEU';
    scotland.resistance = 35;
    setRelation(state, 'CAN', 'GBR', 'ally');
    setRelation(state, 'CAN', 'DEU', 'war');
    setRelation(state, 'GBR', 'DEU', 'war');

    const canArmy = state.armies.find((a) => a.factionId === 'CAN')!;
    canArmy.provinceId = 'london';
    applyBattleOutcomeToStrategic(
      state,
      'anc_scotland',
      canArmy.id,
      null,
      'attacker',
      { infantry: 3, armor: 0, artillery: 0, airSupport: 0 },
      { infantry: 0, armor: 0, artillery: 0, airSupport: 0 }
    );
    expect(scotland.owner).toBe('GBR');
    expect(scotland.resistance).toBeUndefined();

    // 2. Contiguous-Ally Front Attribution: CAN marches through FRA border into a DEU province (not bordering CAN)
    // Find a DEU province that borders FRA by land
    const deuBorderingFra = Object.values(state.provinces).find((p) => {
      if (p.owner !== 'DEU') return false;
      const tpl = PROVINCE_BY_ID.get(p.id);
      return tpl?.neighbors.some((nid) => state.provinces[nid]?.owner === 'FRA');
    });
    expect(deuBorderingFra).toBeDefined();
    setRelation(state, 'CAN', 'FRA', 'ally');
    applyBattleOutcomeToStrategic(
      state,
      deuBorderingFra!.id,
      canArmy.id,
      null,
      'attacker',
      { infantry: 3, armor: 0, artillery: 0, airSupport: 0 },
      { infantry: 0, armor: 0, artillery: 0, airSupport: 0 }
    );
    // Credited to contiguous ally FRA instead of painting a disjointed CAN speckle in Germany
    expect(deuBorderingFra!.owner).toBe('FRA');
    expect(deuBorderingFra!.resistance).toBeGreaterThanOrEqual(22);

    // 3. Clean Peace Border Settlement: cut-off non-core exclave returns to its core owner on ceasefire
    const isolatedDeuProv = state.provinces['berlin'];
    isolatedDeuProv.owner = 'FRA'; // isolated from France's contiguous land border
    setRelation(state, 'FRA', 'DEU', 'war');
    state.factions['FRA'].resources.politicalPower = 100;
    expect(performDiplomacyAction(state, 'FRA', 'DEU', 'offer_peace')).toBe(true);
    expect(isolatedDeuProv.owner).toBe('DEU');
    expect(isolatedDeuProv.resistance).toBeUndefined();
  });

  it('sanitizes legacy bordergore saves (1-tile Swiss-cheese exclaves) and maintains coherent borders over 360-day Observe sim', () => {
    const state = createInitialStrategicState('NZL');
    state.observeMode = true;

    // Inject synthetic Day-7488-style 1-tile non-core Swiss-cheese holes with zero garrison
    const hole = Object.values(state.provinces).find((p) => {
      if (p.owner !== 'USA') return false;
      const tpl = PROVINCE_BY_ID.get(p.id);
      return (
        tpl &&
        tpl.neighbors.length >= 4 &&
        tpl.neighbors.every((nid) => state.provinces[nid]?.owner === 'USA')
      );
    });
    expect(hole).toBeDefined();
    hole!.owner = 'ROU'; // Romania 1-tile hole inside USA
    state.armies = state.armies.filter((a) => a.provinceId !== hole!.id);
    delete hole!.resistance;

    // Legacy migration immediately cleans the zero-garrison 1-tile surrounded exclave
    sanitizeAndMigrateStrategicState(state);
    expect(hole!.owner).toBe('USA');

    // Run 360 days of autonomous Observe simulation and verify isolated unguarded 1-tile non-core holes stay near zero
    for (let day = 1; day <= 360; day++) {
      tickStrategic(state, 1);
      runStrategicAI(state, 'commander');
    }

    let isolatedUnguardedHoles = 0;
    const occupied = new Set(state.armies.map((a) => `${a.provinceId}|${a.factionId}`));
    for (const p of Object.values(state.provinces)) {
      if (isProvinceCore(p)) continue;
      if (occupied.has(`${p.id}|${p.owner}`)) continue;
      const tpl = PROVINCE_BY_ID.get(p.id);
      if (!tpl || tpl.neighbors.length < 3) continue;
      const sameOwnerNbs = tpl.neighbors.filter((nid) => state.provinces[nid]?.owner === p.owner).length;
      if (sameOwnerNbs === 0) isolatedUnguardedHoles++;
    }

    // Because isolated pockets surge +4.8 resistance/day and collapse within ~15 days, very few transient holes can exist at any instant
    expect(isolatedUnguardedHoles).toBeLessThan(12);
  }, 20000);
});
