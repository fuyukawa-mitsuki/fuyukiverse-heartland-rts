import { describe, it, expect } from 'vitest';
import {
  LEND_LEASE_COOLDOWN_DAYS,
  applyBattleOutcomeToStrategic,
  buildInProvince,
  checkCampaignOutcome,
  computeSupplyStatus,
  createInitialStrategicState,
  findArmyPath,
  getArmyDivisionCount,
  getFactionDailyIncome,
  getLendLeaseCooldownRemaining,
  getRelation,
  mergeArmies,
  orderArmyMove,
  performDiplomacyAction,
  recruitDivision,
  reinforceArmy,
  resolveEventChoice,
  splitArmy,
  startResearch,
  tickStrategic,
} from '../strategicEngine';
import {
  UNSUPPLIED_COMBAT_MULT,
  calculateAutoResolve,
  estimateBattleOdds,
} from '../autoResolve';
import { runStrategicAI } from '../strategicAI';
import { PROVINCE_BY_ID, WORLD_PROVINCES } from '../../../data/worldMap';
import { FACTIONS, PLAYABLE_FACTIONS } from '../../../data/factions';
import { LORE_EVENTS } from '../../../data/events';
import { THAI_NATION_NAMES } from '../../../data/thaiNationNames';

describe('Strategic Grand-RTS Engine (1935 FuyukiVerse — 1,787 Provinces & 54 Playable Nations)', () => {
  it('initializes all real geographic provinces, 54 canonical playable nations, and GBR↔IFN starting alliance', () => {
    const state = createInitialStrategicState('GBR');
    expect(Object.keys(state.provinces).length).toBe(WORLD_PROVINCES.length);
    expect(Object.keys(state.provinces).length).toBeGreaterThanOrEqual(1000);
    expect(PLAYABLE_FACTIONS.length).toBe(54);

    // Canonical 1935 active conflicts & alliances
    expect(getRelation(state, 'PAL', 'HEJ')).toBe('war');
    expect(getRelation(state, 'RUS', 'MNG')).toBe('war');
    expect(getRelation(state, 'GBR', 'DEU')).toBe('ally');
    // GBR is Imperial Head of IFN as well as ATO
    expect(getRelation(state, 'GBR', 'IND')).toBe('ally');
    expect(getRelation(state, 'GBR', 'AUS')).toBe('ally');
    expect(getRelation(state, 'GBR', 'ZAF')).toBe('ally');
    expect(getRelation(state, 'GBR', 'NZL')).toBe('ally');
  });

  it('CRIT-04: tickStrategic applies Idea/Character/Tech multipliers to income and researchSpeed', () => {
    const state = createInitialStrategicState('GBR');
    // GBR has Project Prometheus (+25% research, +10% IC), Per Ardua (+10% PP),
    // Alan Turing (+20% research), Enrico Fermi (+25% research), Friedrich Paulus (+10% IC)
    const income = getFactionDailyIncome(state, 'GBR');
    expect(income.researchSpeed).toBeGreaterThan(1.6);

    expect(startResearch(state, 'GBR', 'land_1')).toBe(true);
    const startIC = state.factions.GBR.resources.industry;
    const startPP = state.factions.GBR.resources.politicalPower;

    // Tick 2 days (before Day 4 IAN event)
    tickStrategic(state, 2);

    const expectedICGain = income.industry * 2;
    const expectedPPGain = income.politicalPower * 2;
    expect(state.factions.GBR.resources.industry - startIC).toBeCloseTo(expectedICGain, 0);
    expect(state.factions.GBR.resources.politicalPower - startPP).toBeCloseTo(expectedPPGain, 0);
    expect(state.factions.GBR.activeResearch?.progressDays).toBeCloseTo(2 * income.researchSpeed, 2);
  });

  it('accumulates resources and triggers the Jan 1935 IAN Emergency Event', () => {
    const state = createInitialStrategicState('JPN');
    const startIC = state.factions.JPN.resources.industry;
    tickStrategic(state, 17);
    expect(state.factions.JPN.resources.industry).toBeGreaterThan(startIC);
    expect(state.activeEvent?.id).toBe('ian_emergency_1935');

    resolveEventChoice(state, state.activeEvent!.choices[0]);
    expect(state.activeEvent).toBeNull();
  });

  it('supports spawnArmyProvinceId event choices (Manstein Hungary / 1936 Arms Race)', () => {
    const state = createInitialStrategicState('DEU');
    const mansteinEv = LORE_EVENTS.find((e) => e.id === 'manstein_hungary_1935')!;
    expect(mansteinEv).toBeDefined();
    const beforeArmies = state.armies.filter((a) => a.factionId === 'DEU').length;
    state.activeEvent = mansteinEv;
    resolveEventChoice(state, mansteinEv.choices[0]);
    const afterArmies = state.armies.filter((a) => a.factionId === 'DEU').length;
    expect(afterArmies).toBe(beforeArmies + 1);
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

  it('supports multi-hop BFS army marches across friendly/allied provinces', () => {
    const state = createInitialStrategicState('RUS');
    const army = state.armies.find((a) => a.factionId === 'RUS' && a.provinceId === 'petrograd')!;
    const startTpl = PROVINCE_BY_ID.get('petrograd')!;

    // Find a friendly province 2 hops away from Petrograd
    let twoHopDest: string | null = null;
    for (const n1 of startTpl.neighbors) {
      if (state.provinces[n1]?.owner !== 'RUS') continue;
      const n1Tpl = PROVINCE_BY_ID.get(n1);
      if (!n1Tpl) continue;
      for (const n2 of n1Tpl.neighbors) {
        if (n2 !== 'petrograd' && !startTpl.neighbors.includes(n2) && state.provinces[n2]?.owner === 'RUS') {
          twoHopDest = n2;
          break;
        }
      }
      if (twoHopDest) break;
    }

    expect(twoHopDest).not.toBeNull();
    const path = findArmyPath(state, 'RUS', 'petrograd', twoHopDest!);
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThanOrEqual(2);
    expect(path![path!.length - 1]).toBe(twoHopDest);

    expect(orderArmyMove(state, army.id, twoHopDest!)).toBe(true);
    expect(army.targetProvinceId).toBe(path![0]);
    expect(army.path?.length).toBe(path!.length - 1);

    // Advance enough days for both hops to complete
    for (let i = 0; i < 12; i++) {
      if (state.activeEvent) resolveEventChoice(state, state.activeEvent.choices[0]);
      tickStrategic(state, 1);
      if (army.provinceId === twoHopDest) break;
    }
    expect(army.provinceId).toBe(twoHopDest);
    expect(army.targetProvinceId).toBeNull();
  });

  it('supports Army Split, Merge, and Field Reinforcement', () => {
    const state = createInitialStrategicState('DEU');
    const army = state.armies.find((a) => a.factionId === 'DEU' && a.provinceId === 'berlin')!;
    const initialDivs = getArmyDivisionCount(army);
    expect(initialDivs).toBeGreaterThanOrEqual(4);

    // Split
    const second = splitArmy(state, army.id);
    expect(second).not.toBeNull();
    expect(getArmyDivisionCount(army) + getArmyDivisionCount(second!)).toBe(initialDivs);

    // Reinforce
    army.morale = 70;
    const beforeInf = army.infantry;
    expect(reinforceArmy(state, army.id)).toBe(true);
    expect(army.infantry).toBe(beforeInf + 1);
    expect(army.morale).toBe(95);

    // Merge back
    expect(mergeArmies(state, army.id, second!.id)).toBe(true);
    expect(state.armies.find((a) => a.id === second!.id)).toBeUndefined();
    expect(getArmyDivisionCount(army)).toBe(initialDivs + 1);
  });

  it('detects encircled/unsupplied armies and applies exact -35% combat penalty in auto-resolve', () => {
    const state = createInitialStrategicState('DEU');
    const berlinArmy = state.armies.find((a) => a.factionId === 'DEU' && a.provinceId === 'berlin')!;

    // Pick a remote enemy-surrounded province (e.g. an isolated province in South America)
    const remoteProv = WORLD_PROVINCES.find((p) => p.owner === 'ARG' && !p.isCapital)!;
    state.provinces[remoteProv.id].owner = 'DEU';
    state.provinces[remoteProv.id].factories = 0;
    state.provinces[remoteProv.id].vp = 1;
    // Ensure all neighbors belong to neutral/hostile ARG so it is cut off from Berlin
    for (const nb of [...remoteProv.neighbors, ...remoteProv.seaLinks]) {
      if (state.provinces[nb]) state.provinces[nb].owner = 'ARG';
    }
    berlinArmy.provinceId = remoteProv.id;

    computeSupplyStatus(state);
    expect(berlinArmy.unsupplied).toBe(true);

    const suppliedCopy = { ...berlinArmy, unsupplied: false };
    const suppliedOdds = estimateBattleOdds(state, suppliedCopy, null, 'ARG', 'plains', 0);
    const unsuppliedOdds = estimateBattleOdds(state, berlinArmy, null, 'ARG', 'plains', 0);

    expect(unsuppliedOdds.attackerUnsupplied).toBe(true);
    expect(unsuppliedOdds.attackerPower).toBeCloseTo(
      Math.round(suppliedOdds.attackerPower * UNSUPPLIED_COMBAT_MULT),
      -1
    );
  });

  it('enforces lend_lease 30-day cooldown and ceasefire cancels active marches', () => {
    const state = createInitialStrategicState('USA');
    // Lend-lease to GBR succeeds once, then goes on 30-day cooldown
    expect(performDiplomacyAction(state, 'USA', 'GBR', 'lend_lease')).toBe(true);
    expect(getLendLeaseCooldownRemaining(state, 'USA', 'GBR')).toBe(LEND_LEASE_COOLDOWN_DAYS);
    expect(performDiplomacyAction(state, 'USA', 'GBR', 'lend_lease')).toBe(false);

    // Ceasefire cancels in-flight marches between warring factions
    const state2 = createInitialStrategicState('DEU');
    const berlinTpl = PROVINCE_BY_ID.get('berlin')!;
    const neighborId = berlinTpl.neighbors[0];
    state2.provinces[neighborId].owner = 'POL';
    expect(performDiplomacyAction(state2, 'DEU', 'POL', 'declare_war')).toBe(true);
    const army = state2.armies.find((a) => a.factionId === 'DEU' && a.provinceId === 'berlin')!;
    expect(orderArmyMove(state2, army.id, neighborId)).toBe(true);
    expect(army.targetProvinceId).toBe(neighborId);

    state2.factions.DEU.resources.politicalPower = 100;
    expect(performDiplomacyAction(state2, 'DEU', 'POL', 'offer_peace')).toBe(true);
    expect(getRelation(state2, 'DEU', 'POL')).toBe('neutral');
    expect(army.targetProvinceId).toBeNull();
  });

  it('detects hostile army clash, prevents ghost armies, and computes deterministic Auto-Resolve', () => {
    const state = createInitialStrategicState('DEU');
    const berlinTpl = PROVINCE_BY_ID.get('berlin')!;
    const neighborId = berlinTpl.neighbors[0];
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

    // Applying 0 surviving divisions must never leave a ghost army
    applyBattleOutcomeToStrategic(
      state,
      neighborId,
      berlinArmy.id,
      defArmy?.id ?? null,
      'attacker',
      { infantry: 0, armor: 0, artillery: 0, airSupport: 0 },
      { infantry: 0, armor: 0, artillery: 0, airSupport: 0 }
    );
    expect(state.armies.find((a) => a.id === berlinArmy.id)).toBeUndefined();
  });

  it('triggers Campaign Victory (>= 55% world control) and Defeat (0 provinces)', () => {
    const winState = createInitialStrategicState('GBR');
    const allIds = Object.keys(winState.provinces);
    const targetCount = Math.ceil(allIds.length * 0.56);
    for (let i = 0; i < targetCount; i++) {
      winState.provinces[allIds[i]].owner = 'GBR';
    }
    const winOutcome = checkCampaignOutcome(winState);
    expect(winOutcome?.status).toBe('victory');
    expect(winOutcome?.reason).toBe('world_control');

    const loseState = createInitialStrategicState('BTN');
    for (const p of Object.values(loseState.provinces)) {
      if (p.owner === 'BTN') p.owner = 'IND';
    }
    const loseOutcome = checkCampaignOutcome(loseState);
    expect(loseOutcome?.status).toBe('defeat');
    expect(loseOutcome?.reason).toBe('no_provinces');
  });

  it('runs frontline-aware Strategic AI cleanly across all difficulty levels', () => {
    const state = createInitialStrategicState('GBR');
    expect(() => runStrategicAI(state, 'recruit')).not.toThrow();
    expect(() => runStrategicAI(state, 'commander')).not.toThrow();
    expect(() => runStrategicAI(state, 'marshal')).not.toThrow();
  });

  it('provides complete 54-nation Thai localization in THAI_NATION_NAMES and FACTIONS', () => {
    expect(Object.keys(THAI_NATION_NAMES).length).toBe(54);
    for (const fid of PLAYABLE_FACTIONS) {
      const th = THAI_NATION_NAMES[fid];
      expect(th, `Missing Thai entry for ${fid}`).toBeDefined();
      expect(th.name.length).toBeGreaterThan(0);
      expect(th.shortName.length).toBeGreaterThan(0);
      expect(th.capital.length).toBeGreaterThan(0);
      expect(FACTIONS[fid].name.th).toBe(th.name);
      expect(FACTIONS[fid].capitalName.th).toBe(th.capital);
    }
  });
});
