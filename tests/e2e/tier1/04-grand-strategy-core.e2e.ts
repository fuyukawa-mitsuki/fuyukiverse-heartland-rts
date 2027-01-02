import { describe, expect, it } from 'vitest';
import { LORE_EVENTS } from '../../../src/data/events';
import { ALL_FACTION_IDS, FACTIONS } from '../../../src/data/factions';
import { PROVINCE_BY_ID, WORLD_PROVINCES } from '../../../src/data/worldMap';
import { calculateAutoResolve } from '../../../src/engine/strategic/autoResolve';
import { runStrategicAI } from '../../../src/engine/strategic/strategicAI';
import * as strategicEngineMod from '../../../src/engine/strategic/strategicEngine';
import {
  createInitialStrategicState,
  getFactionDailyIncome,
  getRelation,
  orderArmyMove,
  resolveEventChoice,
  setRelation,
  startResearch,
  tickStrategic,
} from '../../../src/engine/strategic/strategicEngine';
import type { ArmyGroup, StrategicState } from '../../../src/engine/strategic/types';
import { parseCampaignJson, serializeCampaignJson } from '../../../src/services/saveService';
import { findExportedFn, readRepoFile, readRepoFileSafe } from '../helpers/testUtils';

function findMultiHopProvince(
  state: StrategicState,
  startProvId: string,
  factionId: string,
  minHops: number,
  maxHops: number,
): string | null {
  const visited = new Set<string>([startProvId]);
  const queue: Array<{ id: string; dist: number }> = [{ id: startProvId, dist: 0 }];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.dist >= minHops && cur.dist <= maxHops) {
      return cur.id;
    }
    if (cur.dist >= maxHops) continue;
    const tpl = PROVINCE_BY_ID.get(cur.id);
    if (!tpl) continue;
    for (const next of [...tpl.neighbors, ...tpl.seaLinks]) {
      if (visited.has(next)) continue;
      if (state.provinces[next]?.owner !== factionId) continue;
      visited.add(next);
      queue.push({ id: next, dist: cur.dist + 1 });
    }
  }
  return null;
}

describe('Tier 1.4 — Grand Strategy Engine Core, Connectivity, GDD v2.0 Wiring & Upgrades', () => {
  it('enforces 10,000+ provinces, 54 nations, valid capitals, and 1 connected graph component (HIGH-07)', () => {
    expect(WORLD_PROVINCES.length).toBeGreaterThanOrEqual(10000);
    expect(ALL_FACTION_IDS.length).toBe(54);

    // Every canonical nation must have a valid capital province and own >= 1 province
    const ownedCounts = new Map<string, number>();
    for (const p of WORLD_PROVINCES) {
      ownedCounts.set(p.owner, (ownedCounts.get(p.owner) ?? 0) + 1);
    }
    for (const fid of ALL_FACTION_IDS) {
      expect(ownedCounts.get(fid) ?? 0, `Faction ${fid} owns 0 provinces`).toBeGreaterThanOrEqual(1);
      expect(
        PROVINCE_BY_ID.has(FACTIONS[fid].capitalId),
        `Faction ${fid} capital ${FACTIONS[fid].capitalId} missing from PROVINCE_BY_ID`,
      ).toBe(true);
    }

    // BFS connected component check across neighbors + seaLinks
    const visited = new Set<string>();
    let components = 0;
    for (const prov of WORLD_PROVINCES) {
      if (visited.has(prov.id)) continue;
      components += 1;
      const queue = [prov.id];
      visited.add(prov.id);
      while (queue.length > 0) {
        const cur = PROVINCE_BY_ID.get(queue.shift()!);
        if (!cur) continue;
        for (const nb of [...cur.neighbors, ...cur.seaLinks]) {
          if (!visited.has(nb) && PROVINCE_BY_ID.has(nb)) {
            visited.add(nb);
            queue.push(nb);
          }
        }
      }
    }

    expect(
      components,
      `Expected 1 fully connected world province graph (0 unreachable island clusters), found ${components}`,
    ).toBe(1);
  });

  it('starts GBR allied with all IFN nations as well as ATO, and preserves canonical 1935 wars (PAL-HEJ, RUS-MNG)', () => {
    const state = createInitialStrategicState('GBR');

    const ifnMembers = ALL_FACTION_IDS.filter((id) => FACTIONS[id].blocId === 'IFN');
    expect(ifnMembers.length).toBeGreaterThanOrEqual(5);
    for (const member of ifnMembers) {
      expect(
        getRelation(state, 'GBR', member),
        `GBR (London) must start allied with IFN member ${member}`,
      ).toBe('ally');
    }

    expect(getRelation(state, 'GBR', 'FRA')).toBe('ally');
    expect(getRelation(state, 'GBR', 'DEU')).toBe('ally');
    expect(getRelation(state, 'PAL', 'HEJ')).toBe('war');
    expect(getRelation(state, 'RUS', 'MNG')).toBe('war');
  });

  it('applies Idea, Character & Tech daily economic AND researchSpeed multipliers inside tickStrategic (CRIT-04)', () => {
    const state = createInitialStrategicState('GBR');
    // Pick a tech GBR does not yet own
    const targetTech = !state.factions.GBR.unlockedTechs.includes('hard_2') ? 'hard_2' : 'soft_2';
    state.factions.GBR.resources.politicalPower = 500;
    const started = startResearch(state, 'GBR', targetTech);
    expect(started, `GBR should be able to start research on ${targetTech}`).toBe(true);

    const income = getFactionDailyIncome(state, 'GBR');
    expect(income.researchSpeed, 'GBR (Prometheus + Turing + Fermi) must have researchSpeed > 1.2').toBeGreaterThan(1.2);

    const beforeIc = state.factions.GBR.resources.industry;
    const beforeMp = state.factions.GBR.resources.manpower;
    const beforeOil = state.factions.GBR.resources.oil;
    const beforePp = state.factions.GBR.resources.politicalPower;

    tickStrategic(state, 1);

    const deltaIc = state.factions.GBR.resources.industry - beforeIc;
    const deltaMp = state.factions.GBR.resources.manpower - beforeMp;
    const deltaOil = state.factions.GBR.resources.oil - beforeOil;
    const deltaPp = state.factions.GBR.resources.politicalPower - beforePp;
    const researchProgress = state.factions.GBR.activeResearch?.progressDays ?? 0;

    // Must match getFactionDailyIncome (within tight floating tolerance), NOT unmultiplied base + flat 2.0 PP
    expect(deltaIc, 'tickStrategic daily IC accrual must apply getFactionDailyIncome multipliers').toBeCloseTo(income.industry, 1);
    expect(deltaMp, 'tickStrategic daily MP accrual must apply getFactionDailyIncome multipliers').toBeCloseTo(income.manpower, 1);
    expect(deltaOil, 'tickStrategic daily Oil accrual must apply getFactionDailyIncome multipliers').toBeCloseTo(income.oil, 1);
    expect(deltaPp, 'tickStrategic daily PP accrual must apply getFactionDailyIncome multipliers').toBeCloseTo(income.politicalPower, 1);
    expect(
      researchProgress,
      `tickStrategic research progress (${researchProgress}) must apply GBR researchSpeed (${income.researchSpeed}) > 1.2`,
    ).toBeCloseTo(income.researchSpeed, 1);
  });

  it('supports multi-hop BFS army marches from interior provinces across multiple hops', () => {
    const state = createInitialStrategicState('RUS');
    const army = state.armies.find((a) => a.factionId === 'RUS');
    expect(army).toBeDefined();

    const targetProv = findMultiHopProvince(state, army!.provinceId, 'RUS', 3, 4);
    expect(targetProv, 'Expected a RUS-owned province 3-4 hops from starting army').not.toBeNull();

    const ordered = orderArmyMove(state, army!.id, targetProv!);
    expect(ordered, 'orderArmyMove must accept multi-hop reachable target provinces via BFS').toBe(true);

    // Advance enough days to traverse 3-4 hops (~4 days per hop => ~25 days)
    for (let i = 0; i < 30; i += 1) {
      tickStrategic(state, 1);
      if (army!.provinceId === targetProv) break;
    }

    expect(
      army!.provinceId,
      `Multi-hop army march failed to reach destination ${targetProv} (ended at ${army!.provinceId})`,
    ).toBe(targetProv);
  });

  it('supports Army Split, Merge, and Field Reinforcement mechanics', () => {
    const modRecord = strategicEngineMod as Record<string, unknown>;
    const splitFn = findExportedFn<(state: StrategicState, armyId: string) => boolean | ArmyGroup | null>(modRecord, [
      'splitArmy',
      'splitArmyGroup',
      'divideArmy',
    ]);
    const mergeFn = findExportedFn<(state: StrategicState, aId: string, bId?: string) => boolean>(modRecord, [
      'mergeArmies',
      'mergeArmyGroups',
      'mergeArmiesInProvince',
    ]);
    const reinforceFn = findExportedFn<(state: StrategicState, armyId: string) => boolean>(modRecord, [
      'reinforceArmy',
      'reinforceArmyGroup',
      'replenishArmy',
    ]);

    expect(splitFn, 'Missing M3 exported splitArmy / splitArmyGroup function in strategicEngine.ts').not.toBeNull();
    expect(mergeFn, 'Missing M3 exported mergeArmies / mergeArmyGroups function in strategicEngine.ts').not.toBeNull();
    expect(reinforceFn, 'Missing M3 exported reinforceArmy / reinforceArmyGroup function in strategicEngine.ts').not.toBeNull();

    const state = createInitialStrategicState('DEU');
    const army = state.armies.find((a) => a.factionId === 'DEU')!;
    army.infantry = 8;
    army.armor = 4;
    army.artillery = 2;
    const totalBefore = army.infantry + army.armor + army.artillery;
    const countBefore = state.armies.length;

    const splitRes = splitFn!(state, army.id);
    expect(Boolean(splitRes), 'splitArmy must succeed on a multi-division army').toBe(true);
    expect(state.armies.length, 'Splitting must add a new army in the same province').toBe(countBefore + 1);

    const sameProvArmies = state.armies.filter((a) => a.factionId === 'DEU' && a.provinceId === army.provinceId);
    expect(sameProvArmies.length).toBeGreaterThanOrEqual(2);
    const totalAfterSplit = sameProvArmies.reduce((s, a) => s + a.infantry + a.armor + a.artillery, 0);
    expect(totalAfterSplit, 'Splitting must conserve total division count').toBe(totalBefore);

    // Merge back
    const merged =
      mergeFn!.length >= 3
        ? mergeFn!(state, sameProvArmies[0].id, sameProvArmies[1].id)
        : mergeFn!(state, sameProvArmies[0].provinceId);
    expect(merged, 'mergeArmies must combine friendly armies in the same province').toBe(true);
    const afterMerge = state.armies.filter((a) => a.factionId === 'DEU' && a.provinceId === army.provinceId);
    const mergedStrength = afterMerge.reduce((s, a) => s + a.infantry + a.armor + a.artillery, 0);
    expect(mergedStrength).toBe(totalBefore);

    // Field reinforcement on damaged/low-morale army
    const targetArmy = afterMerge[0];
    targetArmy.morale = 45;
    const infBefore = targetArmy.infantry;
    state.factions.DEU.resources.industry = 1000;
    state.factions.DEU.resources.manpower = 1000;
    const reinforced = reinforceFn!(state, targetArmy.id);
    expect(reinforced, 'reinforceArmy must succeed when faction has IC/MP in friendly territory').toBe(true);
    expect(
      targetArmy.morale > 45 || targetArmy.infantry > infBefore,
      'reinforceArmy must restore morale and/or division strength',
    ).toBe(true);
  });

  it('computes Supply Lines & Encirclement penalty (~-35% combat power when cut off from capital/supply)', () => {
    const state = createInitialStrategicState('DEU');
    const army = state.armies.find((a) => a.factionId === 'DEU')!;
    const capId = FACTIONS.DEU.capitalId;

    // Put army in a distant isolated pocket completely surrounded by hostile provinces
    const isolatedProv = WORLD_PROVINCES.find(
      (p) =>
        p.id !== capId &&
        p.neighbors.length >= 2 &&
        p.seaLinks.length === 0 &&
        !p.neighbors.includes(capId),
    )!;
    state.provinces[isolatedProv.id].owner = 'DEU';
    for (const nb of isolatedProv.neighbors) {
      state.provinces[nb].owner = 'FRA';
    }
    setRelation(state, 'DEU', 'FRA', 'war');

    // Measure supplied auto-resolve power at capital vs unsupplied pocket
    army.provinceId = capId;
    const suppliedState = structuredClone(state);
    const suppliedArmy = suppliedState.armies.find((a) => a.id === army.id)!;
    tickStrategic(suppliedState, 1);

    const encircledState = structuredClone(state);
    const encircledArmy = encircledState.armies.find((a) => a.id === army.id)!;
    encircledArmy.provinceId = isolatedProv.id;
    tickStrategic(encircledState, 1);

    const suppliedPower = calculateAutoResolve(
      suppliedState,
      suppliedArmy,
      null,
      'FRA',
      'plains',
      0,
      42,
    ).attackerPower;

    const encircledPower = calculateAutoResolve(
      encircledState,
      encircledArmy,
      null,
      'FRA',
      'plains',
      0,
      42,
    ).attackerPower;

    const ratio = encircledPower / suppliedPower;
    expect(
      ratio,
      `Encircled unsupplied army should suffer ~35% combat penalty (ratio=${ratio.toFixed(2)}, supplied=${suppliedPower}, encircled=${encircledPower})`,
    ).toBeLessThanOrEqual(0.75);
  });

  it('implements Campaign Victory & Defeat detection and CampaignChronicleModal.tsx (MED-09)', () => {
    // 1. Defeat when player loses all provinces (no softlock)
    const defeatState = createInitialStrategicState('PRY');
    for (const prov of Object.values(defeatState.provinces)) {
      if (prov.owner === 'PRY') prov.owner = 'BRZ';
    }
    tickStrategic(defeatState, 1);

    const outcomeField =
      (defeatState as unknown as Record<string, unknown>).campaignOutcome ??
      (defeatState as unknown as Record<string, unknown>).victoryState ??
      (defeatState as unknown as Record<string, unknown>).outcome ??
      (defeatState as unknown as Record<string, unknown>).gameOver;

    expect(
      outcomeField,
      'Losing all player provinces must trigger a Campaign Defeat state instead of softlocking (MED-09)',
    ).toBeTruthy();

    // 2. Victory when player achieves overwhelming world/VP hegemony
    const victoryState = createInitialStrategicState('GBR');
    for (const prov of Object.values(victoryState.provinces)) {
      prov.owner = 'GBR';
    }
    tickStrategic(victoryState, 1);

    const victoryOutcome =
      (victoryState as unknown as Record<string, unknown>).campaignOutcome ??
      (victoryState as unknown as Record<string, unknown>).victoryState ??
      (victoryState as unknown as Record<string, unknown>).outcome ??
      (victoryState as unknown as Record<string, unknown>).gameOver;

    expect(victoryOutcome, 'Owning 100% of world provinces must trigger Campaign Victory state').toBeTruthy();
    expect(JSON.stringify(victoryOutcome).toLowerCase()).toContain('vict');

    // 3. CampaignChronicleModal.tsx UI exists
    const modal = readRepoFileSafe('src/components/CampaignChronicleModal.tsx');
    expect(modal, 'Missing M3 deliverable src/components/CampaignChronicleModal.tsx').not.toBeNull();
  });

  it('moves interior Strategic AI armies toward active war fronts instead of freezing at capitals (HIGH-08)', () => {
    // Player is BRZ (neutral observer), RUS starts at war with MNG on Day 0
    const state = createInitialStrategicState('BRZ');
    const rusArmiesBefore = state.armies
      .filter((a) => a.factionId === 'RUS')
      .map((a) => ({ id: a.id, prov: a.provinceId }));

    expect(rusArmiesBefore.length).toBeGreaterThanOrEqual(1);

    let movedCount = 0;
    for (let day = 0; day < 25; day += 1) {
      runStrategicAI(state);
      tickStrategic(state, 1);
      // Dismiss any active lore event so simulation continues freely
      state.activeEvent = null;
      state.pendingBattle = null;
    }

    for (const before of rusArmiesBefore) {
      const after = state.armies.find((a) => a.id === before.id);
      if (!after || after.provinceId !== before.prov || after.targetProvinceId !== null) {
        movedCount += 1;
      }
    }

    expect(
      movedCount,
      'RUS Strategic AI armies must march toward the active MNG war front instead of staying frozen at Petrograd (HIGH-08)',
    ).toBeGreaterThanOrEqual(1);
  });

  it('produces compact serialized v3 campaign saves (< 500 KB for 10,000+ provinces & 842 States) and round-trips faithfully (HIGH-12)', () => {
    const state = createInitialStrategicState('GBR');
    tickStrategic(state, 3);
    const json = serializeCampaignJson(state);

    expect(
      Buffer.byteLength(json, 'utf8'),
      `Compact v3 save JSON should be < 500 KB (got ${(Buffer.byteLength(json, 'utf8') / 1024).toFixed(1)} KB)`,
    ).toBeLessThan(500 * 1024);

    const parsed = parseCampaignJson(json);
    expect(parsed, 'parseCampaignJson must restore compact save cleanly').not.toBeNull();
    expect(Object.keys(parsed!.provinces).length).toBe(WORLD_PROVINCES.length);
    expect(parsed!.playerFaction).toBe('GBR');
    expect(parsed!.day).toBe(state.day);
    expect(parsed!.armies.length).toBe(state.armies.length);
  });

  it('expands 1935–36 Lore Events past Day 95 and wires spawnArmyProvinceId in resolveEventChoice (MED-10)', () => {
    expect(
      LORE_EVENTS.length,
      `Expected expanded 1935–36 lore events (> 6), got ${LORE_EVENTS.length}`,
    ).toBeGreaterThan(6);
    const maxEventDay = Math.max(...LORE_EVENTS.map((e) => e.triggerDay));
    expect(maxEventDay, 'Expanded 1935–36 events must extend past Day 95 (April 1935)').toBeGreaterThan(95);

    const state = createInitialStrategicState('GBR');
    const armiesBefore = state.armies.length;
    const capId = FACTIONS.GBR.capitalId;

    resolveEventChoice(state, {
      id: 'e2e_spawn_army',
      label: { en: 'Mobilize Reserve Corps', th: 'ระดมกองกำลังสำรอง' },
      effectText: { en: 'Spawn Reserve Corps', th: 'เรียกกองพลสำรอง' },
      effects: {
        spawnArmyProvinceId: capId,
        spawnArmyStrength: 5,
      },
    });

    const spawnedAtCap = state.armies.filter((a) => a.factionId === 'GBR' && a.provinceId === capId);
    const totalStrengthIncrease = state.armies.length > armiesBefore || spawnedAtCap.some((a) => a.infantry >= 5);
    expect(
      totalStrengthIncrease,
      'resolveEventChoice must handle spawnArmyProvinceId & spawnArmyStrength (MED-10)',
    ).toBe(true);
  });

  it('provides Battle Odds/Terrain preview in BattlePromptModal and Bloc/Thai filtering in NationSelect (MED-12)', () => {
    const promptSrc = readRepoFile('src/components/BattlePromptModal.tsx');
    expect(promptSrc, 'BattlePromptModal must display estimated battle odds / win probability').toMatch(
      /odds|calculateAutoResolve|attackerPower|chance|%/i,
    );
    expect(promptSrc, 'BattlePromptModal must display terrain/biome/fort modifier breakdown').toMatch(
      /BIOME|fortLevel|terrain|defense/i,
    );

    const nationSelectSrc = readRepoFile('src/components/NationSelect.tsx');
    expect(nationSelectSrc, 'NationSelect must implement Power Bloc filtering (GDD §3.3)').toMatch(
      /blocFilter|selectedBloc|BLOCS/i,
    );
    expect(nationSelectSrc, 'NationSelect search must match Thai nation names (f.name.th)').toMatch(/\.name\.th/);
  });
});
