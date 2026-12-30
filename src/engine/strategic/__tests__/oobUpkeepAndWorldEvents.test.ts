import { describe, expect, it } from 'vitest';
import {
  BRIGADES_PER_DIVISION,
  MAX_ARMIES_PER_GROUP,
  MAX_DIVISIONS_PER_ARMY,
  assignArmyToGroup,
  autoAssignTheaters,
  computeFactionForceLimit,
  computeFactionUpkeep,
  createCommandArmyGroup,
  createInitialStrategicState,
  createOrUpdateTheater,
  getArmyDivisionCount,
  getArmyTotalBrigades,
  getFactionDailyIncome,
  mergeArmies,
  recruitBrigade,
  recruitDivision,
  sanitizeAndMigrateStrategicState,
  startResearch,
  tickStrategic,
} from '../strategicEngine';
import { runStrategicAI } from '../strategicAI';
import { estimateBattleOdds } from '../autoResolve';
import { LORE_EVENTS } from '../../../data/events';
import { serializeCampaignJson, parseCampaignJson } from '../../../services/saveService';

describe('4-Tier OOB Hierarchy, Upkeep Deficit Cascade, World Events & Legacy Migration', () => {
  it('enforces 3 Brigades = 1 Division, independent brigades, <=24 Divs/Army, and <=5 Armies/Group', () => {
    const state = createInitialStrategicState('NZL');
    const fac = state.factions['NZL'];
    fac.resources.industry = 5000;
    fac.resources.manpower = 5000;
    fac.resources.oil = 5000;

    // Pick a NZL province with no existing army or clear armies in wellington
    state.armies = state.armies.filter((a) => a.factionId !== 'NZL');
    const provId = 'wellington';
    expect(state.provinces[provId]?.owner).toBe('NZL');

    // Recruit 1 independent infantry brigade -> 1 brigade, 0 full divisions
    expect(recruitBrigade(state, 'NZL', provId, 'infantry')).toBe(true);
    let nzlArmies = state.armies.filter((a) => a.factionId === 'NZL');
    expect(nzlArmies.length).toBe(1);
    expect(getArmyTotalBrigades(nzlArmies[0])).toBe(1);
    expect(getArmyDivisionCount(nzlArmies[0])).toBe(0);

    // Recruit 2 more infantry brigades -> auto-forms 1 full Division (3 brigades)
    expect(recruitBrigade(state, 'NZL', provId, 'infantry')).toBe(true);
    expect(recruitBrigade(state, 'NZL', provId, 'infantry')).toBe(true);
    nzlArmies = state.armies.filter((a) => a.factionId === 'NZL');
    expect(nzlArmies.length).toBe(1);
    expect(getArmyTotalBrigades(nzlArmies[0])).toBe(3);
    expect(getArmyDivisionCount(nzlArmies[0])).toBe(1);

    // Fill Army up to 24 Divisions; recruiting beyond 24 must spawn a second Army!
    for (let i = 0; i < 12; i++) {
      recruitDivision(state, 'NZL', provId, 'infantry');
    }
    nzlArmies = state.armies.filter((a) => a.factionId === 'NZL');
    expect(nzlArmies.length).toBeGreaterThanOrEqual(2);
    for (const a of nzlArmies) {
      expect(getArmyDivisionCount(a)).toBeLessThanOrEqual(MAX_DIVISIONS_PER_ARMY);
    }

    // Merging two large armies must still respect MAX_DIVISIONS_PER_ARMY (24)
    mergeArmies(state, nzlArmies[0].id, nzlArmies[1].id);
    for (const a of state.armies.filter((x) => x.factionId === 'NZL')) {
      expect(getArmyDivisionCount(a)).toBeLessThanOrEqual(MAX_DIVISIONS_PER_ARMY);
    }

    // Command Army Group strictly caps at MAX_ARMIES_PER_GROUP (5)
    const testGroup = createCommandArmyGroup(state, 'NZL', 'Test Group 1');
    for (let k = 0; k < 6; k++) {
      state.armies.push({
        id: `test_nzl_army_${k}`,
        name: `Test Army ${k}`,
        factionId: 'NZL',
        provinceId: provId,
        targetProvinceId: null,
        path: [],
        moveProgress: 0,
        infantry: 2,
        armor: 0,
        artillery: 0,
        airSupport: 0,
        brigades: { infantry: 6, armor: 0, artillery: 0, airSupport: 0 },
        morale: 100,
        unsupplied: false,
        veterancy: 0,
        commandGroupId: null,
      });
    }
    for (let k = 0; k < 5; k++) {
      expect(assignArmyToGroup(state, `test_nzl_army_${k}`, testGroup.id)).toBe(true);
    }
    expect(testGroup.armyIds.length).toBe(MAX_ARMIES_PER_GROUP);
    expect(assignArmyToGroup(state, 'test_nzl_army_5', testGroup.id)).toBe(false);
  });

  it('applies daily upkeep, 2x over-cap penalty, and whole-nation deficit cascade (stability, research, combat, auto-demobilization)', () => {
    const state = createInitialStrategicState('NZL');
    const fac = state.factions['NZL'];
    const cap = computeFactionForceLimit(state, 'NZL');
    expect(cap).toBeGreaterThanOrEqual(4);
    expect(cap).toBeLessThanOrEqual(20);

    // Baseline solvent state: start research and record normal 1-day progress
    fac.resources.industry = 500;
    fac.resources.politicalPower = 200;
    expect(startResearch(state, 'NZL', 'land_1')).toBe(true);
    tickStrategic(state, 1);
    const solventProgress = fac.activeResearch!.progressDays;
    expect(solventProgress).toBeGreaterThan(0.5);

    // Overload NZL way above Force Limit (2.5x cap) with zero treasury -> triggers severe deficit!
    const massiveDivs = Math.ceil(cap * 2.5);
    state.armies.push({
      id: 'nzl_overcap_blob',
      name: 'Overcap Army',
      factionId: 'NZL',
      provinceId: 'wellington',
      targetProvinceId: null,
      path: [],
      moveProgress: 0,
      infantry: massiveDivs,
      armor: 10,
      artillery: 6,
      airSupport: 4,
      brigades: {
        infantry: massiveDivs * BRIGADES_PER_DIVISION,
        armor: 30,
        artillery: 18,
        airSupport: 12,
      },
      morale: 100,
      unsupplied: false,
      veterancy: 0,
      commandGroupId: null,
    });

    const overUpkeep = computeFactionUpkeep(state, 'NZL', cap);
    expect(overUpkeep.overCapRatio).toBeGreaterThan(1.5);
    expect(overUpkeep.ic).toBeGreaterThan(25);

    // Drain treasury to 0 and tick 16 days to verify full whole-nation cascade
    fac.resources.industry = 0;
    fac.resources.oil = 0;
    const prevProgress = fac.activeResearch!.progressDays;
    const initialTotalBrigades = state.armies
      .filter((a) => a.factionId === 'NZL')
      .reduce((s, a) => s + getArmyTotalBrigades(a), 0);
    const startStab = fac.stability ?? 82;

    // Tick 1 day first to verify research slowdown & combat penalty
    tickStrategic(state, 1);
    const deficitDayProgress = fac.activeResearch!.progressDays - prevProgress;
    expect(fac.lastUpkeep?.inDeficit).toBe(true);
    expect(deficitDayProgress).toBeLessThan(solventProgress * 0.7);
    expect(fac.stability ?? 82).toBeLessThan(startStab);

    // Combat power drops when faction is in upkeep deficit
    const nzlArmy = state.armies.find((a) => a.id === 'nzl_overcap_blob')!;
    const deficitOdds = estimateBattleOdds(state, nzlArmy, null, 'AUS', 'plains', 0);
    fac.lastUpkeep!.inDeficit = false;
    fac.lastUpkeep!.oilDeficit = false;
    const solventOdds = estimateBattleOdds(state, nzlArmy, null, 'AUS', 'plains', 0);
    expect(deficitOdds.attackerPower).toBeLessThan(solventOdds.attackerPower);
    fac.lastUpkeep!.inDeficit = true;
    fac.lastUpkeep!.oilDeficit = true;

    // Tick 16 more days -> morale drops, recruitment freezes, and auto-demobilization kicks in!
    for (let d = 0; d < 16; d++) {
      state.activeEvent = null;
      tickStrategic(state, 1);
    }
    expect(fac.stability ?? 82).toBeLessThan(startStab - 20);
    expect(recruitDivision(state, 'NZL', 'wellington', 'infantry')).toBe(false);
    const afterTotalBrigades = state.armies
      .filter((a) => a.factionId === 'NZL')
      .reduce((s, a) => s + getArmyTotalBrigades(a), 0);
    expect(afterTotalBrigades).toBeLessThan(initialTotalBrigades);

    // Verify stability penalty reduces gross civilian factory income below 70% stability
    const inc = getFactionDailyIncome(state, 'NZL');
    expect(inc.stability).toBeLessThan(65);
  });

  it('600-Day New Zealand Observe Simulation: zero minor unit spam, zero stack pileups, active 1936+ bot wars & crises', () => {
    const state = createInitialStrategicState('NZL');
    state.observeMode = true;
    expect(LORE_EVENTS.length).toBeGreaterThanOrEqual(20);

    const startWT = state.worldTension ?? 18;
    let totalNewsSeen = 0;
    const seenEventNews = new Set<string>();

    for (let day = 1; day <= 600; day++) {
      tickStrategic(state, 1);
      if (day % 3 === 0) {
        runStrategicAI(state, 'commander');
      }
      // Observe mode must NEVER freeze on modal popups
      expect(state.activeEvent).toBeNull();
      expect(state.pendingBattle).toBeNull();

      for (const n of state.newsLog) {
        if (!seenEventNews.has(n.id)) {
          seenEventNews.add(n.id);
          totalNewsSeen++;
        }
      }
    }

    // 1. World Tension must rise significantly over 1935-1936
    expect(state.worldTension ?? 0).toBeGreaterThan(startWT + 15);

    // 2. Fresh 1936+ world events, bot wars, and diplomacy must appear in newsLog
    const recent1936News = state.newsLog.filter((n) => n.day >= 365);
    expect(recent1936News.length).toBeGreaterThan(3);
    expect(totalNewsSeen).toBeGreaterThan(15);

    // 3. ZERO absurd minor unit spam (Costa Rica, Panama, Nepal, Bhutan stay realistic!)
    for (const minor of ['CRI', 'PAN', 'NPL', 'BTN'] as const) {
      const minorDivs = state.armies
        .filter((a) => a.factionId === minor)
        .reduce((s, a) => s + getArmyTotalBrigades(a) / BRIGADES_PER_DIVISION, 0);
      expect(minorDivs).toBeLessThanOrEqual(25);
    }

    // 4. ZERO 40-deep unmerged province stack pileups anywhere on Earth!
    const stackCounts = new Map<string, number>();
    for (const a of state.armies) {
      if (a.targetProvinceId) continue;
      const key = `${a.provinceId}|${a.factionId}`;
      stackCounts.set(key, (stackCounts.get(key) ?? 0) + 1);
      expect(Number.isFinite(a.morale)).toBe(true);
    }
    const maxIdleStacksPerProv = Math.max(0, ...Array.from(stackCounts.values()));
    expect(maxIdleStacksPerProv).toBeLessThanOrEqual(4);
  }, 15000);

  it('migrates an overspammed legacy Day-1512 v2 save cleanly into legal OOB hierarchy with zero errors', () => {
    const legacy = createInitialStrategicState('NZL');
    legacy.day = 1512.4;
    // Simulate legacy v2 save bloat: Costa Rica with 270 divs & 25 duplicate 2-div stacks in Siberia
    for (let i = 0; i < 25; i++) {
      legacy.armies.push({
        id: `legacy_jpn_${i}`,
        name: `Japan Corps #${i}`,
        factionId: 'JPN',
        provinceId: 'tokyo',
        targetProvinceId: null,
        moveProgress: 0,
        infantry: 2,
        armor: 0,
        artillery: 0,
        airSupport: 0,
        morale: 100,
      });
    }
    legacy.armies.push({
      id: 'legacy_cri_blob',
      name: 'Costa Rica Spam',
      factionId: 'CRI',
      provinceId: 'san_jose',
      targetProvinceId: null,
      moveProgress: 0,
      infantry: 270,
      armor: 15,
      artillery: 0,
      airSupport: 0,
      morale: 100,
    });
    // Strip new v2 fields to imitate a pre-update legacy export JSON
    delete legacy.commandGroups;
    delete legacy.theaters;
    delete legacy.worldTension;

    const json = serializeCampaignJson(legacy);
    const parsed = parseCampaignJson(json);
    expect(parsed).not.toBeNull();
    expect(parsed!.needsOobMigration).toBe(true);

    const migrated = sanitizeAndMigrateStrategicState(parsed!);
    expect(migrated.needsOobMigration).toBe(false);
    expect(migrated.worldTension).toBeGreaterThanOrEqual(18);
    expect((migrated.commandGroups ?? []).length).toBeGreaterThan(0);
    expect((migrated.theaters ?? []).length).toBeGreaterThan(0);

    // Tokyo's 25 duplicate 2-div JPN stacks compacted into <= 3 legal <=24-div armies
    const tokyoJpn = migrated.armies.filter((a) => a.provinceId === 'tokyo' && a.factionId === 'JPN');
    expect(tokyoJpn.length).toBeLessThanOrEqual(3);
    for (const a of tokyoJpn) {
      expect(getArmyDivisionCount(a)).toBeLessThanOrEqual(MAX_DIVISIONS_PER_ARMY);
    }

    // Costa Rica's absurd 270-div legacy spam healed back to realistic Force Limit
    const criDivs = migrated.armies
      .filter((a) => a.factionId === 'CRI')
      .reduce((s, a) => s + getArmyDivisionCount(a), 0);
    expect(criDivs).toBeLessThanOrEqual(20);

    // Verify Theater auto-assignment works cleanly on migrated state
    const th = createOrUpdateTheater(migrated, 'NZL', { stance: 'defend', autoAssign: true });
    expect(th.autoAssign).toBe(true);
    expect(() => autoAssignTheaters(migrated, 'NZL')).not.toThrow();

    // Ticking migrated state forward works cleanly with zero NaN
    tickStrategic(migrated, 2);
    expect(Number.isFinite(migrated.factions['NZL'].resources.industry)).toBe(true);
  });
});
