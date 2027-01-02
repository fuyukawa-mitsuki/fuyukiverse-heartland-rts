import { describe, expect, it } from 'vitest';
import {
  PROVINCE_BY_ID,
  WORLD_PROVINCES,
  WORLD_STATES,
} from '../../../data/worldMap';
import {
  PROVINCE_BUILD_COSTS,
  STATE_BUILD_COSTS,
  buildInProvince,
  buildInState,
  createInitialStrategicState,
  ensureStatesInitialized,
  getFactionDailyIncome,
  getStateBuildingSlotInfo,
  sanitizeAndMigrateStrategicState,
  tickStrategic,
} from '../strategicEngine';
import { computeStrategicAirSupport, isCoastalProvince } from '../autoResolve';
import { parseCampaignJson, serializeCampaignJson } from '../../../services/saveService';

describe('HOI4 State-Level vs Province-Level Buildings & v2->v3 Save Migration', () => {
  it('constructs all 6 State-level buildings and respects State building slot limits', () => {
    const state = createInitialStrategicState('DEU');
    const deuFac = state.factions.DEU;
    deuFac.resources.industry = 5000;

    const deuState = WORLD_STATES.find((s) => s.owner === 'DEU')!;
    expect(deuState).toBeDefined();
    const statesMap = ensureStatesInitialized(state);
    const rt = statesMap[deuState.id];
    const startCiv = rt.civFactories;
    const startMil = rt.milFactories;
    const startInfra = rt.infrastructure;
    const startAir = rt.airbaseLevel;
    const startAa = rt.antiAir;
    const startRef = rt.fuelRefinery;

    expect(buildInState(state, 'DEU', deuState.id, 'civ_factory')).toBe(true);
    expect(rt.civFactories).toBe(startCiv + 1);

    expect(buildInState(state, 'DEU', deuState.id, 'mil_factory')).toBe(true);
    expect(rt.milFactories).toBe(startMil + 1);

    if (startInfra < STATE_BUILD_COSTS.infrastructure.max) {
      expect(buildInState(state, 'DEU', deuState.id, 'infrastructure')).toBe(true);
      expect(rt.infrastructure).toBe(startInfra + 1);
    }
    if (startAir < STATE_BUILD_COSTS.airbase.max) {
      expect(buildInState(state, 'DEU', deuState.id, 'airbase')).toBe(true);
      expect(rt.airbaseLevel).toBe(startAir + 1);
    }
    expect(buildInState(state, 'DEU', deuState.id, 'anti_air')).toBe(true);
    expect(rt.antiAir).toBe(startAa + 1);

    expect(buildInState(state, 'DEU', deuState.id, 'fuel_refinery')).toBe(true);
    expect(rt.fuelRefinery).toBe(startRef + 1);

    // State Anti-Air reduces incoming enemy air support
    const targetProvId = deuState.provinceIds[0];
    state.airWings = [
      {
        id: 'aw_test',
        name: 'Test Wing',
        factionId: 'FRA',
        baseProvinceId: targetProvId,
        targetProvinceId: targetProvId,
        fighters: 4,
        bombers: 4,
        strength: 100,
        mission: 'cas',
        rangeHops: 4,
      },
    ];
    rt.antiAir = 0;
    const airNoAa = computeStrategicAirSupport(state, 'FRA', 'DEU', targetProvId);
    rt.antiAir = 5;
    const airMaxAa = computeStrategicAirSupport(state, 'FRA', 'DEU', targetProvId);
    expect(airMaxAa.attackerAirBonus).toBeLessThan(airNoAa.attackerAirBonus);

    // Slot info accurately reflects slot usage
    const slots = getStateBuildingSlotInfo(state, deuState.id);
    expect(slots.used).toBe(rt.civFactories + rt.milFactories + rt.fuelRefinery);
    expect(slots.max).toBeGreaterThanOrEqual(slots.used);
  });

  it('constructs Province-level Forts, Coastal Naval Ports, and Supply Depots', () => {
    const state = createInitialStrategicState('GBR');
    state.factions.GBR.resources.industry = 3000;

    const coastalProv = WORLD_PROVINCES.find(
      (p) =>
        p.owner === 'GBR' &&
        isCoastalProvince(p.id) &&
        (state.provinces[p.id].navalPort ?? 0) < 5 &&
        !state.provinces[p.id].supplyDepot
    )!;
    expect(coastalProv).toBeDefined();

    const startFort = state.provinces[coastalProv.id].forts;
    const startPort = state.provinces[coastalProv.id].navalPort ?? 0;

    expect(buildInProvince(state, 'GBR', coastalProv.id, 'fort')).toBe(true);
    expect(state.provinces[coastalProv.id].forts).toBe(startFort + 1);

    expect(buildInProvince(state, 'GBR', coastalProv.id, 'naval_port')).toBe(true);
    expect(state.provinces[coastalProv.id].navalPort).toBe(startPort + 1);

    expect(buildInProvince(state, 'GBR', coastalProv.id, 'supply_depot')).toBe(true);
    expect(state.provinces[coastalProv.id].supplyDepot).toBe(true);

    // Inland province rejects naval_port construction
    const inlandProv = WORLD_PROVINCES.find((p) => p.owner === 'RUS' && !isCoastalProvince(p.id));
    if (inlandProv) {
      state.factions.RUS.resources.industry = 1000;
      expect(PROVINCE_BUILD_COSTS.naval_port.ic).toBeGreaterThan(0);
      expect(buildInProvince(state, 'RUS', inlandProv.id, 'naval_port')).toBe(false);
    }
  });

  it('round-trips compact v3 saves and auto-migrates legacy v2 saves cleanly onto 10,986 provinces & 842 States', () => {
    const state = createInitialStrategicState('JPN');
    const stId = WORLD_STATES.find((s) => s.owner === 'JPN')!.id;
    state.factions.JPN.resources.industry = 1000;
    buildInState(state, 'JPN', stId, 'fuel_refinery');

    const rawJson = serializeCampaignJson(state);
    const parsedEnvelope = JSON.parse(rawJson) as { version: number; state: { v: number } };
    expect(parsedEnvelope.state.v).toBe(3);
    const restored = parseCampaignJson(rawJson)!;
    expect(restored).not.toBeNull();
    expect(restored.states?.[stId]?.fuelRefinery).toBe(state.states?.[stId]?.fuelRefinery);

    // Simulate a legacy v2 save missing `states` and containing obsolete 1,787-map province IDs
    const legacyV2 = createInitialStrategicState('NZL');
    delete legacyV2.states;
    legacyV2.provinces = {
      wellington: legacyV2.provinces.wellington,
      london: { ...legacyV2.provinces.london, owner: 'DEU' },
      p_276_legacy_999: {
        id: 'p_276_legacy_999',
        owner: 'FRA',
        biome: 'plains',
        factories: 2,
        forts: 1,
        hasAirbase: false,
        vp: 2,
        baseIndustry: 4,
        baseManpower: 4,
        baseOil: 1,
      },
    };
    legacyV2.armies[0].provinceId = 'p_276_legacy_999';
    legacyV2.needsOobMigration = true;

    sanitizeAndMigrateStrategicState(legacyV2);
    expect(Object.keys(legacyV2.provinces).length).toBe(WORLD_PROVINCES.length);
    expect(Object.keys(legacyV2.states ?? {}).length).toBe(WORLD_STATES.length);
    expect(legacyV2.provinces.london.owner).toBe('DEU');
    expect(PROVINCE_BY_ID.has(legacyV2.armies[0].provinceId)).toBe(true);

    // Economy remains solvent and ticks smoothly on 10k provinces
    const inc = getFactionDailyIncome(legacyV2, 'NZL');
    expect(Number.isFinite(inc.industry)).toBe(true);
    tickStrategic(legacyV2, 2);
    expect(legacyV2.day).toBeGreaterThanOrEqual(2);
  });
});
