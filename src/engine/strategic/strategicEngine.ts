import { ALL_FACTION_IDS, FACTIONS, FactionId } from '../../data/factions';
import { SPECIAL_CHARACTERS } from '../../data/characters';
import { TECH_TREE } from '../../data/techTree';
import { PROVINCE_BY_ID, WORLD_PROVINCES } from '../../data/worldMap';
import { LORE_EVENTS, EventChoice } from '../../data/events';
import {
  ArmyGroup,
  CampaignOutcome,
  FactionRuntimeState,
  ProvinceState,
  StrategicState,
  relationKey,
} from './types';
import { calculateAutoResolve } from './autoResolve';

export const BUILD_COSTS = {
  factory: { ic: 120, max: 8 },
  fort: { ic: 90, max: 5 },
  airbase: { ic: 140 },
} as const;

export const RECRUIT_COSTS = {
  infantry: { ic: 70, mp: 60, oil: 15 },
  armor: { ic: 140, mp: 45, oil: 55 },
  artillery: { ic: 110, mp: 40, oil: 30 },
} as const;

export const REINFORCE_COST = { ic: 45, mp: 40, oil: 10 } as const;
export const LEND_LEASE_COOLDOWN_DAYS = 30;
export const VICTORY_WORLD_CONTROL_RATIO = 0.55;

export function getRelation(state: StrategicState, a: FactionId, b: FactionId): 'war' | 'ally' | 'neutral' {
  if (a === b) return 'ally';
  return state.relations[relationKey(a, b)] ?? 'neutral';
}

export function setRelation(
  state: StrategicState,
  a: FactionId,
  b: FactionId,
  rel: 'war' | 'ally' | 'neutral'
): void {
  if (a === b) return;
  state.relations[relationKey(a, b)] = rel;
}

export function areProvincesConnected(fromId: string, toId: string): boolean {
  const from = PROVINCE_BY_ID.get(fromId);
  if (!from) return false;
  return from.neighbors.includes(toId) || from.seaLinks.includes(toId);
}

export function getArmyDivisionCount(army: Pick<ArmyGroup, 'infantry' | 'armor' | 'artillery' | 'airSupport'>): number {
  return army.infantry + army.armor + army.artillery + army.airSupport;
}

export function getFactionMultipliers(state: StrategicState, factionId: FactionId) {
  let indMult = 1;
  let mpMult = 1;
  let oilMult = 1;
  let ppMult = 1;
  let researchMult = 1;

  const def = FACTIONS[factionId];
  if (def) {
    for (const idea of def.ideas) {
      indMult += idea.modifiers.industryBonus ?? 0;
      mpMult += idea.modifiers.manpowerBonus ?? 0;
      oilMult += idea.modifiers.oilBonus ?? 0;
      ppMult += idea.modifiers.ppGainBonus ?? 0;
      researchMult += idea.modifiers.researchSpeedBonus ?? 0;
    }
  }

  const runtime = state.factions[factionId];
  if (runtime) {
    for (const charId of runtime.activeCharacterIds) {
      const ch = SPECIAL_CHARACTERS.find((c) => c.id === charId);
      if (ch) {
        indMult += ch.modifiers.industry ?? 0;
        ppMult += ch.modifiers.ppGain ?? 0;
        researchMult += ch.modifiers.researchSpeed ?? 0;
      }
    }

    for (const techId of runtime.unlockedTechs) {
      const tech = TECH_TREE.find((t) => t.id === techId);
      if (tech) {
        indMult += tech.effects.industryBonus ?? 0;
        oilMult += tech.effects.oilBonus ?? 0;
      }
    }
  }

  return { indMult, mpMult, oilMult, ppMult, researchMult };
}

export function createInitialStrategicState(playerFaction: FactionId): StrategicState {
  const provinces: Record<string, ProvinceState> = {};
  for (const tpl of WORLD_PROVINCES) {
    provinces[tpl.id] = {
      id: tpl.id,
      owner: tpl.owner,
      biome: tpl.biome,
      factories: tpl.startingFactories,
      forts: tpl.startingForts,
      hasAirbase: tpl.startingAirbase,
      vp: tpl.vp,
      baseIndustry: tpl.baseIndustry,
      baseManpower: tpl.baseManpower,
      baseOil: tpl.baseOil,
    };
  }

  const factions: Record<FactionId, FactionRuntimeState> = {};
  for (const fid of ALL_FACTION_IDS) {
    const def = FACTIONS[fid];
    factions[fid] = {
      id: fid,
      blocId: def.blocId,
      resources: { ...def.startingResources },
      unlockedTechs: def.tier === 'great_power' ? ['hard_1'] : [],
      activeResearch: null,
      activeCharacterIds: SPECIAL_CHARACTERS.filter((c) => c.factionId === fid).map((c) => c.id),
    };
  }

  const relations: Record<string, 'war' | 'ally' | 'neutral'> = {};
  for (let i = 0; i < ALL_FACTION_IDS.length; i++) {
    for (let j = i + 1; j < ALL_FACTION_IDS.length; j++) {
      const a = ALL_FACTION_IDS[i];
      const b = ALL_FACTION_IDS[j];
      const fa = FACTIONS[a];
      const fb = FACTIONS[b];
      // Same bloc alliance
      if (fa.blocId !== 'NON_ALIGNED' && fa.blocId === fb.blocId) {
        relations[relationKey(a, b)] = 'ally';
      }
      // GBR is both an ATO Great Power and the Imperial Head of IFN (London HQ)
      if ((a === 'GBR' && fb.blocId === 'IFN') || (b === 'GBR' && fa.blocId === 'IFN')) {
        relations[relationKey(a, b)] = 'ally';
      }
    }
  }

  // Canonical 1935 Active Flashpoint Wars
  relations[relationKey('PAL', 'HEJ')] = 'war';
  relations[relationKey('RUS', 'MNG')] = 'war';

  // Pre-index owned provinces per faction for fast deterministic multi-corps frontier placement
  const ownedByFaction: Record<string, typeof WORLD_PROVINCES> = {};
  for (const tpl of WORLD_PROVINCES) {
    if (!ownedByFaction[tpl.owner]) ownedByFaction[tpl.owner] = [];
    ownedByFaction[tpl.owner].push(tpl);
  }

  // Spawn canonical 1935 frontier Army Corps (1..12 corps per nation) scaled directly from
  // the Military Equipment sheet (1 INF = 1 Div / 12k, 1 ARM = 40 Tanks, 1 AIR = 50 Aircraft, 1-militia floor)
  let nextId = 1;
  const armies: ArmyGroup[] = [];

  const ordinalSuffix = (n: number): string => {
    if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
    const r = n % 10;
    return r === 1 ? `${n}st` : r === 2 ? `${n}nd` : r === 3 ? `${n}rd` : `${n}th`;
  };

  for (const fid of ALL_FACTION_IDS) {
    const def = FACTIONS[fid];
    if (!provinces[def.capitalId]) continue;
    const mil = def.military;
    const owned = ownedByFaction[fid] ?? [];
    const targetCorps = Math.max(
      1,
      Math.min(mil.corpsCount, mil.totalInfantryDivs, Math.max(1, owned.length))
    );

    const capTpl = PROVINCE_BY_ID.get(def.capitalId);
    const chosen: Array<{ id: string; x: number; y: number; isWarBorder: boolean }> = [
      { id: def.capitalId, x: capTpl?.x ?? 0, y: capTpl?.y ?? 0, isWarBorder: false },
    ];
    const chosenIds = new Set<string>([def.capitalId]);

    if (targetCorps > 1 && owned.length > 1) {
      const warBorder: typeof WORLD_PROVINCES = [];
      const foreignBorder: typeof WORLD_PROVINCES = [];
      const interiorHubs: typeof WORLD_PROVINCES = [];

      for (const tpl of owned) {
        if (chosenIds.has(tpl.id)) continue;
        let touchesWar = false;
        let touchesForeign = false;
        for (const nbId of tpl.neighbors) {
          const nbProv = provinces[nbId];
          if (!nbProv || nbProv.owner === fid) continue;
          const rel = relations[relationKey(fid, nbProv.owner)];
          if (rel === 'war') {
            touchesWar = true;
            break;
          }
          if (rel !== 'ally') {
            touchesForeign = true;
          }
        }
        if (touchesWar) warBorder.push(tpl);
        else if (touchesForeign) foreignBorder.push(tpl);
        else interiorHubs.push(tpl);
      }

      const pickFarthestFromPool = (pool: typeof WORLD_PROVINCES, isWarPool: boolean) => {
        while (chosen.length < targetCorps && pool.length > 0) {
          let bestIdx = 0;
          let bestScore = -Infinity;
          for (let i = 0; i < pool.length; i++) {
            const cand = pool[i];
            let minDist = Infinity;
            for (const c of chosen) {
              const d = Math.hypot(cand.x - c.x, cand.y - c.y);
              if (d < minDist) minDist = d;
            }
            const hubBonus =
              cand.vp * 1.4 +
              cand.baseIndustry * 0.6 +
              (cand.startingAirbase ? 3 : 0) +
              (cand.seaLinks.length > 0 ? 2 : 0);
            const score = minDist + hubBonus;
            if (score > bestScore) {
              bestScore = score;
              bestIdx = i;
            }
          }
          const picked = pool.splice(bestIdx, 1)[0];
          chosenIds.add(picked.id);
          chosen.push({ id: picked.id, x: picked.x, y: picked.y, isWarBorder: isWarPool });
        }
      };

      pickFarthestFromPool(warBorder, true);
      pickFarthestFromPool(foreignBorder, false);
      pickFarthestFromPool(interiorHubs, false);
    }

    const nCorps = chosen.length;
    const splitEvenly = (total: number, index: number): number => {
      if (total <= 0) return 0;
      const base = Math.floor(total / nCorps);
      const rem = total % nCorps;
      return base + (index < rem ? 1 : 0);
    };

    const isMilitiaFloor = mil.armyDivisions === 0 && mil.specializedForce === 0;
    const isSpecializedOnly = mil.armyDivisions === 0 && mil.specializedForce > 0;

    for (let idx = 0; idx < nCorps; idx++) {
      const slot = chosen[idx];
      const inf = Math.max(1, splitEvenly(mil.totalInfantryDivs, idx));
      const arm = splitEvenly(mil.totalArmorBattalions, idx);
      const art = splitEvenly(mil.totalArtilleryRegiments, idx);
      const air = splitEvenly(mil.totalAirWings, idx);

      const armyName = isMilitiaFloor
        ? `${def.shortName.en} Home Militia`
        : isSpecializedOnly
          ? `${def.shortName.en} Elite Specialized Corps`
          : idx === 0
            ? `${def.shortName.en} 1st Army`
            : slot.isWarBorder
              ? `${def.shortName.en} ${ordinalSuffix(idx + 1)} Front Army`
              : `${def.shortName.en} ${ordinalSuffix(idx + 1)} Frontier Corps`;

      armies.push({
        id: `army_${nextId++}`,
        name: armyName,
        factionId: fid,
        provinceId: slot.id,
        targetProvinceId: null,
        path: [],
        moveProgress: 0,
        infantry: inf,
        armor: arm,
        artillery: art,
        airSupport: air,
        morale: 100,
        unsupplied: false,
        veterancy: isSpecializedOnly ? 1 : 0,
      });
    }
  }

  const state: StrategicState = {
    day: 0,
    playerFaction,
    speed: 1,
    provinces,
    factions,
    armies,
    relations,
    triggeredEventIds: [],
    activeEvent: null,
    pendingBattle: null,
    newsLog: [
      {
        id: `news_${nextId++}`,
        day: 0,
        textEn: `1 January 1935 — The Promise of Heartland begins across ${WORLD_PROVINCES.length.toLocaleString()} provinces and ${ALL_FACTION_IDS.length} playable nations (${armies.length} active corps).`,
        textTh: `1 มกราคม 1935 — เปิดฉาก “คำสัญญาแห่งฮาร์ทแลนด์” ครอบคลุม ${WORLD_PROVINCES.length.toLocaleString()} จังหวัด และ ${ALL_FACTION_IDS.length} ประเทศที่เล่นได้ทั้งหมด (${armies.length} กองทัพประจำการ)`,
        type: 'info',
      },
    ],
    nextId,
    lendLeaseCooldowns: {},
    battlesWon: 0,
    battlesLost: 0,
    campaignOutcome: null,
  };

  computeSupplyStatus(state);
  return state;
}

export function getFactionReserveDailyManpowerBonus(factionId: FactionId): number {
  const maxReserves = FACTIONS[factionId]?.military.maxReserves ?? 500000;
  return maxReserves > 0 ? Math.max(0.2, Math.log10(maxReserves / 20000 + 1) * 4.5) : 0.2;
}

export function getFactionDailyIncome(state: StrategicState, factionId: FactionId) {
  let industry = 2;
  let manpower = 2 + getFactionReserveDailyManpowerBonus(factionId);
  let oil = 1.5;
  const pp = 2.0;

  for (const prov of Object.values(state.provinces)) {
    if (prov.owner === factionId) {
      industry += prov.baseIndustry * 0.09 + prov.factories * 1.4;
      manpower += prov.baseManpower * 0.08;
      oil += prov.baseOil * 0.09;
    }
  }

  const mult = getFactionMultipliers(state, factionId);

  return {
    industry: Math.round(industry * mult.indMult * 10) / 10,
    manpower: Math.round(manpower * mult.mpMult * 10) / 10,
    oil: Math.round(oil * mult.oilMult * 10) / 10,
    politicalPower: Math.round(pp * mult.ppMult * 10) / 10,
    researchSpeed: mult.researchMult,
  };
}

/**
 * BFS supply connectivity from a faction's owned capital & major supply hubs
 * (factories >= 3 or VP >= 5) plus allied capitals, traversing friendly/allied provinces.
 */
export function computeFactionSupplyMap(state: StrategicState, factionId: FactionId): Set<string> {
  const supplied = new Set<string>();
  const queue: string[] = [];

  const canTraverse = (pid: string): boolean => {
    const prov = state.provinces[pid];
    if (!prov) return false;
    return prov.owner === factionId || getRelation(state, factionId, prov.owner) === 'ally';
  };

  const ownCap = FACTIONS[factionId]?.capitalId;
  if (ownCap && state.provinces[ownCap]?.owner === factionId) {
    supplied.add(ownCap);
    queue.push(ownCap);
  }

  // Allied capitals also anchor coalition supply lines (non-capital encircled pockets cannot self-supply)
  for (const prov of Object.values(state.provinces)) {
    if (supplied.has(prov.id)) continue;
    if (
      prov.owner !== factionId &&
      getRelation(state, factionId, prov.owner) === 'ally' &&
      FACTIONS[prov.owner]?.capitalId === prov.id
    ) {
      supplied.add(prov.id);
      queue.push(prov.id);
    }
  }

  // Fallback: if a faction lost its capital and has no major hubs, use its highest-VP owned province
  if (queue.length === 0) {
    let bestProv: ProvinceState | null = null;
    for (const prov of Object.values(state.provinces)) {
      if (prov.owner === factionId && (!bestProv || prov.vp > bestProv.vp)) {
        bestProv = prov;
      }
    }
    if (bestProv) {
      supplied.add(bestProv.id);
      queue.push(bestProv.id);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const tpl = PROVINCE_BY_ID.get(cur);
    if (!tpl) continue;
    for (const nextId of tpl.neighbors) {
      if (!supplied.has(nextId) && canTraverse(nextId)) {
        supplied.add(nextId);
        queue.push(nextId);
      }
    }
    for (const nextId of tpl.seaLinks) {
      if (!supplied.has(nextId) && canTraverse(nextId)) {
        supplied.add(nextId);
        queue.push(nextId);
      }
    }
  }

  return supplied;
}

/**
 * Recomputes supply connectivity for all factions that currently field armies
 * and marks cut-off armies with `unsupplied = true`.
 */
export function computeSupplyStatus(state: StrategicState): Map<FactionId, Set<string>> {
  const byFaction = new Map<FactionId, Set<string>>();
  const activeFactions = new Set<FactionId>([state.playerFaction]);
  for (const army of state.armies) {
    activeFactions.add(army.factionId);
  }
  for (const fid of activeFactions) {
    byFaction.set(fid, computeFactionSupplyMap(state, fid));
  }
  for (const army of state.armies) {
    const supplied = byFaction.get(army.factionId);
    army.unsupplied = supplied ? !supplied.has(army.provinceId) : false;
  }
  return byFaction;
}

/**
 * Multi-hop BFS pathfinder for army marches.
 * Intermediate provinces must be owned by factionId or an ally;
 * destination province may also be hostile ('war'), never 'neutral'.
 */
export function findArmyPath(
  state: StrategicState,
  factionId: FactionId,
  fromId: string,
  toId: string,
  maxHops = 20
): string[] | null {
  if (fromId === toId) return null;
  const destProv = state.provinces[toId];
  if (!destProv) return null;
  const destRel = getRelation(state, factionId, destProv.owner);
  if (destProv.owner !== factionId && destRel === 'neutral') return null;

  // Fast 1-hop check
  if (areProvincesConnected(fromId, toId)) {
    return [toId];
  }

  const visited = new Set<string>([fromId]);
  const parent = new Map<string, string>();
  const depth = new Map<string, number>([[fromId, 0]]);
  const queue: string[] = [fromId];

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const curDepth = depth.get(cur) ?? 0;
    if (curDepth >= maxHops) continue;

    const tpl = PROVINCE_BY_ID.get(cur);
    if (!tpl) continue;

    const links = tpl.neighbors.length > 0 || tpl.seaLinks.length > 0
      ? [...tpl.neighbors, ...tpl.seaLinks]
      : [];

    for (const nextId of links) {
      if (visited.has(nextId)) continue;
      const np = state.provinces[nextId];
      if (!np) continue;

      if (nextId === toId) {
        // Reconstruct path excluding fromId
        const path: string[] = [toId];
        let step = cur;
        while (step !== fromId) {
          path.push(step);
          const p = parent.get(step);
          if (!p) break;
          step = p;
        }
        path.reverse();
        return path;
      }

      // Intermediate hops MUST be friendly or allied
      const rel = getRelation(state, factionId, np.owner);
      if (np.owner === factionId || rel === 'ally') {
        visited.add(nextId);
        parent.set(nextId, cur);
        depth.set(nextId, curDepth + 1);
        queue.push(nextId);
      }
    }
  }

  return null;
}

export function orderArmyMove(state: StrategicState, armyId: string, targetProvinceId: string): boolean {
  const army = state.armies.find((a) => a.id === armyId);
  if (!army) return false;
  if (army.provinceId === targetProvinceId) return false;

  const path = findArmyPath(state, army.factionId, army.provinceId, targetProvinceId);
  if (!path || path.length === 0) return false;

  army.targetProvinceId = path[0];
  army.path = path.slice(1);
  army.moveProgress = 0;
  return true;
}

export function cancelArmyMove(state: StrategicState, armyId: string): boolean {
  const army = state.armies.find((a) => a.id === armyId);
  if (!army) return false;
  army.targetProvinceId = null;
  army.path = [];
  army.moveProgress = 0;
  return true;
}

export function splitArmy(state: StrategicState, armyId: string): ArmyGroup | null {
  const army = state.armies.find((a) => a.id === armyId);
  if (!army) return null;
  const total = getArmyDivisionCount(army);
  if (total < 2) return null;

  const newInf = Math.floor(army.infantry / 2);
  const newArm = Math.floor(army.armor / 2);
  const newArt = Math.floor(army.artillery / 2);
  const newAir = Math.floor(army.airSupport / 2);

  const split: ArmyGroup = {
    id: `army_${state.nextId++}`,
    name: `${FACTIONS[army.factionId]?.shortName.en ?? army.factionId} Corps #${state.nextId}`,
    factionId: army.factionId,
    provinceId: army.provinceId,
    targetProvinceId: null,
    path: [],
    moveProgress: 0,
    infantry: newInf,
    armor: newArm,
    artillery: newArt,
    airSupport: newAir,
    morale: army.morale,
    unsupplied: army.unsupplied,
    veterancy: army.veterancy ?? 0,
  };

  army.infantry -= newInf;
  army.armor -= newArm;
  army.artillery -= newArt;
  army.airSupport -= newAir;

  // Guarantee the split army has at least 1 division (e.g. if original had 1 inf + 1 arm)
  if (getArmyDivisionCount(split) === 0) {
    if (army.infantry > 0) {
      army.infantry -= 1;
      split.infantry += 1;
    } else if (army.armor > 0) {
      army.armor -= 1;
      split.armor += 1;
    } else if (army.artillery > 0) {
      army.artillery -= 1;
      split.artillery += 1;
    } else if (army.airSupport > 0) {
      army.airSupport -= 1;
      split.airSupport += 1;
    }
  }

  // Guarantee the original army still has at least 1 division
  if (getArmyDivisionCount(army) === 0 || getArmyDivisionCount(split) === 0) {
    army.infantry += split.infantry;
    army.armor += split.armor;
    army.artillery += split.artillery;
    army.airSupport += split.airSupport;
    return null;
  }

  state.armies.push(split);
  return split;
}

export function mergeArmies(
  state: StrategicState,
  primaryArmyId: string,
  secondaryArmyId?: string
): boolean {
  const primary = state.armies.find((a) => a.id === primaryArmyId);
  if (!primary) return false;

  const candidates = state.armies.filter(
    (a) =>
      a.id !== primary.id &&
      a.factionId === primary.factionId &&
      a.provinceId === primary.provinceId &&
      (secondaryArmyId ? a.id === secondaryArmyId : true)
  );
  if (candidates.length === 0) return false;

  let totalWeight = Math.max(1, getArmyDivisionCount(primary));
  let moraleSum = primary.morale * totalWeight;
  let vetSum = (primary.veterancy ?? 0) * totalWeight;

  const removeIds = new Set<string>();
  for (const other of candidates) {
    const w = Math.max(1, getArmyDivisionCount(other));
    primary.infantry += other.infantry;
    primary.armor += other.armor;
    primary.artillery += other.artillery;
    primary.airSupport += other.airSupport;
    moraleSum += other.morale * w;
    vetSum += (other.veterancy ?? 0) * w;
    totalWeight += w;
    removeIds.add(other.id);
  }

  primary.morale = Math.min(100, Math.round(moraleSum / totalWeight));
  primary.veterancy = Math.min(3, Math.round((vetSum / totalWeight) * 10) / 10);
  state.armies = state.armies.filter((a) => !removeIds.has(a.id));
  return true;
}

export function reinforceArmy(state: StrategicState, armyId: string): boolean {
  const army = state.armies.find((a) => a.id === armyId);
  if (!army || army.unsupplied) return false;
  const prov = state.provinces[army.provinceId];
  const fac = state.factions[army.factionId];
  if (!prov || !fac) return false;
  if (prov.owner !== army.factionId && getRelation(state, army.factionId, prov.owner) !== 'ally') {
    return false;
  }
  if (
    fac.resources.industry < REINFORCE_COST.ic ||
    fac.resources.manpower < REINFORCE_COST.mp ||
    fac.resources.oil < REINFORCE_COST.oil
  ) {
    return false;
  }

  fac.resources.industry -= REINFORCE_COST.ic;
  fac.resources.manpower -= REINFORCE_COST.mp;
  fac.resources.oil -= REINFORCE_COST.oil;
  army.infantry += 1;
  army.morale = Math.min(100, army.morale + 25);
  return true;
}

export function buildInProvince(
  state: StrategicState,
  factionId: FactionId,
  provinceId: string,
  kind: 'factory' | 'fort' | 'airbase'
): boolean {
  const prov = state.provinces[provinceId];
  const fac = state.factions[factionId];
  if (!prov || !fac || prov.owner !== factionId) return false;

  if (kind === 'factory') {
    if (fac.resources.industry < BUILD_COSTS.factory.ic || prov.factories >= BUILD_COSTS.factory.max) return false;
    fac.resources.industry -= BUILD_COSTS.factory.ic;
    prov.factories += 1;
    return true;
  }
  if (kind === 'fort') {
    if (fac.resources.industry < BUILD_COSTS.fort.ic || prov.forts >= BUILD_COSTS.fort.max) return false;
    fac.resources.industry -= BUILD_COSTS.fort.ic;
    prov.forts += 1;
    return true;
  }
  if (kind === 'airbase') {
    if (fac.resources.industry < BUILD_COSTS.airbase.ic || prov.hasAirbase) return false;
    fac.resources.industry -= BUILD_COSTS.airbase.ic;
    prov.hasAirbase = true;
    return true;
  }
  return false;
}

export function recruitDivision(
  state: StrategicState,
  factionId: FactionId,
  provinceId: string,
  template: 'infantry' | 'armor' | 'artillery'
): boolean {
  const prov = state.provinces[provinceId];
  const fac = state.factions[factionId];
  if (!prov || !fac || prov.owner !== factionId) return false;

  const costs = RECRUIT_COSTS[template];

  if (
    fac.resources.industry < costs.ic ||
    fac.resources.manpower < costs.mp ||
    fac.resources.oil < costs.oil
  ) {
    return false;
  }

  fac.resources.industry -= costs.ic;
  fac.resources.manpower -= costs.mp;
  fac.resources.oil -= costs.oil;

  const existing = state.armies.find(
    (a) => a.factionId === factionId && a.provinceId === provinceId && !a.targetProvinceId
  );
  if (existing) {
    if (template === 'infantry') existing.infantry += 2;
    if (template === 'armor') existing.armor += 1;
    if (template === 'artillery') existing.artillery += 1;
  } else {
    state.armies.push({
      id: `army_${state.nextId++}`,
      name: `${FACTIONS[factionId]?.shortName.en ?? factionId} Corps #${state.nextId}`,
      factionId,
      provinceId,
      targetProvinceId: null,
      path: [],
      moveProgress: 0,
      infantry: template === 'infantry' ? 2 : 1,
      armor: template === 'armor' ? 1 : 0,
      artillery: template === 'artillery' ? 1 : 0,
      airSupport: prov.hasAirbase ? 1 : 0,
      morale: 100,
      unsupplied: false,
      veterancy: 0,
    });
  }
  return true;
}

export function startResearch(state: StrategicState, factionId: FactionId, techId: string): boolean {
  const fac = state.factions[factionId];
  const tech = TECH_TREE.find((t) => t.id === techId);
  if (!fac || !tech) return false;
  if (fac.unlockedTechs.includes(techId) || fac.activeResearch) return false;
  if (tech.prereq && !fac.unlockedTechs.includes(tech.prereq)) return false;
  if (fac.resources.industry < tech.costIC || fac.resources.politicalPower < tech.costPP) return false;

  fac.resources.industry -= tech.costIC;
  fac.resources.politicalPower -= tech.costPP;
  fac.activeResearch = {
    techId,
    progressDays: 0,
    totalDays: tech.researchDays,
  };
  return true;
}

export function getLendLeaseCooldownRemaining(
  state: StrategicState,
  actor: FactionId,
  target: FactionId
): number {
  const readyDay = state.lendLeaseCooldowns?.[`${actor}|${target}`] ?? 0;
  return Math.max(0, Math.ceil(readyDay - state.day));
}

function findNearestFriendlyProvince(state: StrategicState, factionId: FactionId, fromId: string): string | null {
  const cap = FACTIONS[factionId]?.capitalId;
  if (cap && state.provinces[cap]?.owner === factionId) return cap;
  const tpl = PROVINCE_BY_ID.get(fromId);
  if (tpl) {
    for (const nid of [...tpl.neighbors, ...tpl.seaLinks]) {
      const np = state.provinces[nid];
      if (np && (np.owner === factionId || getRelation(state, factionId, np.owner) === 'ally')) {
        return nid;
      }
    }
  }
  for (const prov of Object.values(state.provinces)) {
    if (prov.owner === factionId) return prov.id;
  }
  return null;
}

export function performDiplomacyAction(
  state: StrategicState,
  actor: FactionId,
  target: FactionId,
  action: 'declare_war' | 'offer_peace' | 'lend_lease' | 'invite_bloc'
): boolean {
  const fac = state.factions[actor];
  const targetFac = state.factions[target];
  if (!fac || !targetFac || actor === target) return false;

  const rel = getRelation(state, actor, target);

  if (action === 'declare_war') {
    if (rel === 'war' || fac.resources.politicalPower < 25) return false;
    const targetAlive = Object.values(state.provinces).some((p) => p.owner === target);
    if (!targetAlive) return false;
    fac.resources.politicalPower -= 25;
    setRelation(state, actor, target, 'war');
    // If they previously shared a bloc, actor/target no longer transit peacefully; clear stranded allied marches
    for (const army of state.armies) {
      if (
        (army.factionId === actor && army.targetProvinceId && state.provinces[army.targetProvinceId]?.owner === target) ||
        (army.factionId === target && army.targetProvinceId && state.provinces[army.targetProvinceId]?.owner === actor)
      ) {
        army.path = [];
      }
    }
    state.newsLog.unshift({
      id: `news_${state.nextId++}`,
      day: Math.floor(state.day),
      textEn: `${FACTIONS[actor].shortName.en} declared WAR on ${FACTIONS[target].shortName.en}!`,
      textTh: `${FACTIONS[actor].shortName.th} ประกาศสงครามกับ ${FACTIONS[target].shortName.th}!`,
      type: 'war',
    });
    return true;
  }

  if (action === 'offer_peace') {
    if (rel !== 'war' || fac.resources.politicalPower < 40) return false;
    fac.resources.politicalPower -= 40;
    setRelation(state, actor, target, 'neutral');

    // Cancel all in-flight marches between actor and target & evacuate stranded armies
    for (const army of state.armies) {
      const isPair =
        (army.factionId === actor && army.targetProvinceId && state.provinces[army.targetProvinceId]?.owner === target) ||
        (army.factionId === target && army.targetProvinceId && state.provinces[army.targetProvinceId]?.owner === actor);
      if (isPair) {
        army.targetProvinceId = null;
        army.path = [];
        army.moveProgress = 0;
      }
      // Also clear any queued path entering the former enemy's territory
      if (army.path && army.path.length > 0) {
        const other = army.factionId === actor ? target : army.factionId === target ? actor : null;
        if (other && army.path.some((pid) => state.provinces[pid]?.owner === other)) {
          army.path = [];
        }
      }
      // Evacuate if currently standing inside the former enemy's province
      const curOwner = state.provinces[army.provinceId]?.owner;
      if ((army.factionId === actor && curOwner === target) || (army.factionId === target && curOwner === actor)) {
        const safePid = findNearestFriendlyProvince(state, army.factionId, army.provinceId);
        if (safePid) {
          army.provinceId = safePid;
          army.targetProvinceId = null;
          army.path = [];
          army.moveProgress = 0;
        }
      }
    }

    // Cancel pending battle if it was between actor and target
    if (
      state.pendingBattle &&
      ((state.pendingBattle.attackerFaction === actor && state.pendingBattle.defenderFaction === target) ||
        (state.pendingBattle.attackerFaction === target && state.pendingBattle.defenderFaction === actor))
    ) {
      state.pendingBattle = null;
    }

    state.newsLog.unshift({
      id: `news_${state.nextId++}`,
      day: Math.floor(state.day),
      textEn: `${FACTIONS[actor].shortName.en} and ${FACTIONS[target].shortName.en} signed a ceasefire.`,
      textTh: `${FACTIONS[actor].shortName.th} และ ${FACTIONS[target].shortName.th} ลงนามหยุดยิง`,
      type: 'diplomacy',
    });
    computeSupplyStatus(state);
    return true;
  }

  if (action === 'lend_lease') {
    if (rel === 'war') return false;
    if (getLendLeaseCooldownRemaining(state, actor, target) > 0) return false;
    if (fac.resources.industry < 80 || fac.resources.oil < 30) return false;
    fac.resources.industry -= 80;
    fac.resources.oil -= 30;
    targetFac.resources.industry = Math.min(9999, targetFac.resources.industry + 80);
    targetFac.resources.oil = Math.min(9999, targetFac.resources.oil + 30);
    fac.resources.politicalPower = Math.min(999, fac.resources.politicalPower + 5);
    if (!state.lendLeaseCooldowns) state.lendLeaseCooldowns = {};
    state.lendLeaseCooldowns[`${actor}|${target}`] = state.day + LEND_LEASE_COOLDOWN_DAYS;
    return true;
  }

  if (action === 'invite_bloc') {
    if (fac.blocId === 'NON_ALIGNED') return false;
    if (rel === 'war' || rel === 'ally' || fac.resources.politicalPower < 60) return false;
    const targetAlive = Object.values(state.provinces).some((p) => p.owner === target);
    if (!targetAlive) return false;
    fac.resources.politicalPower -= 60;
    setRelation(state, actor, target, 'ally');
    targetFac.blocId = fac.blocId;
    // Also ally target with other members of the same bloc (unless actively at war)
    for (const otherId of ALL_FACTION_IDS) {
      if (otherId === target || otherId === actor) continue;
      if (
        state.factions[otherId]?.blocId === fac.blocId &&
        getRelation(state, target, otherId) !== 'war'
      ) {
        setRelation(state, target, otherId, 'ally');
      }
    }
    state.newsLog.unshift({
      id: `news_${state.nextId++}`,
      day: Math.floor(state.day),
      textEn: `${FACTIONS[target].shortName.en} joined the alliance with ${FACTIONS[actor].shortName.en}!`,
      textTh: `${FACTIONS[target].shortName.th} เข้าร่วมพันธมิตรกับ ${FACTIONS[actor].shortName.th}!`,
      type: 'diplomacy',
    });
    computeSupplyStatus(state);
    return true;
  }

  return false;
}

export function resolveEventChoice(state: StrategicState, choice: EventChoice): void {
  const fac = state.factions[state.playerFaction];
  if (!fac) return;
  const eff = choice.effects;
  if (eff.industryDelta) fac.resources.industry = Math.max(0, Math.min(9999, fac.resources.industry + eff.industryDelta));
  if (eff.manpowerDelta) fac.resources.manpower = Math.max(0, Math.min(9999, fac.resources.manpower + eff.manpowerDelta));
  if (eff.oilDelta) fac.resources.oil = Math.max(0, Math.min(9999, fac.resources.oil + eff.oilDelta));
  if (eff.ppDelta) fac.resources.politicalPower = Math.max(0, Math.min(999, fac.resources.politicalPower + eff.ppDelta));
  if (eff.grantTechId) {
    if (!fac.unlockedTechs.includes(eff.grantTechId)) {
      fac.unlockedTechs.push(eff.grantTechId);
    }
    if (fac.activeResearch?.techId === eff.grantTechId) {
      fac.activeResearch = null;
    }
  }
  if (eff.declareWarWith) {
    setRelation(state, state.playerFaction, eff.declareWarWith, 'war');
  }
  if (eff.spawnArmyProvinceId) {
    let targetPid: string | null = null;
    if (eff.spawnArmyProvinceId === 'CAPITAL') {
      const cap = FACTIONS[state.playerFaction]?.capitalId;
      if (cap && state.provinces[cap]?.owner === state.playerFaction) {
        targetPid = cap;
      }
    } else if (state.provinces[eff.spawnArmyProvinceId]?.owner === state.playerFaction) {
      targetPid = eff.spawnArmyProvinceId;
    }
    if (!targetPid) {
      targetPid = findNearestFriendlyProvince(state, state.playerFaction, FACTIONS[state.playerFaction]?.capitalId ?? '');
    }
    if (targetPid) {
      const strength = Math.max(2, Math.round(eff.spawnArmyStrength ?? 3));
      const armor = strength >= 4 ? 1 : 0;
      const artillery = strength >= 5 ? 1 : 0;
      const infantry = Math.max(1, strength - armor - artillery);
      state.armies.push({
        id: `army_${state.nextId++}`,
        name: `${FACTIONS[state.playerFaction]?.shortName.en ?? state.playerFaction} Reserve #${state.nextId}`,
        factionId: state.playerFaction,
        provinceId: targetPid,
        targetProvinceId: null,
        path: [],
        moveProgress: 0,
        infantry,
        armor,
        artillery,
        airSupport: state.provinces[targetPid]?.hasAirbase ? 1 : 0,
        morale: 100,
        unsupplied: false,
        veterancy: 1,
      });
      computeSupplyStatus(state);
    }
  }
  state.activeEvent = null;
}

export function checkCampaignOutcome(state: StrategicState): CampaignOutcome | null {
  if (state.campaignOutcome?.dismissed) {
    return state.campaignOutcome;
  }

  const allProvs = Object.values(state.provinces);
  const totalProvinces = allProvs.length;
  if (totalProvinces === 0) return null;

  let playerProvinces = 0;
  let blocProvinces = 0;
  const provCountByFaction = new Map<FactionId, number>();

  for (const p of allProvs) {
    provCountByFaction.set(p.owner, (provCountByFaction.get(p.owner) ?? 0) + 1);
    if (p.owner === state.playerFaction) {
      playerProvinces++;
      blocProvinces++;
    } else if (getRelation(state, state.playerFaction, p.owner) === 'ally') {
      blocProvinces++;
    }
  }

  const makeOutcome = (
    status: 'victory' | 'defeat',
    reason: CampaignOutcome['reason']
  ): CampaignOutcome => ({
    status,
    reason,
    day: Math.floor(state.day),
    provincesControlled: playerProvinces,
    totalProvinces,
    blocProvincesControlled: blocProvinces,
    battlesWon: state.battlesWon ?? 0,
    battlesLost: state.battlesLost ?? 0,
    dismissed: false,
  });

  if (playerProvinces === 0) {
    state.campaignOutcome = makeOutcome('defeat', 'no_provinces');
    return state.campaignOutcome;
  }

  if (blocProvinces / totalProvinces >= VICTORY_WORLD_CONTROL_RATIO) {
    state.campaignOutcome = makeOutcome('victory', 'world_control');
    return state.campaignOutcome;
  }

  // Check if all rival Great Powers have been defeated (0 provinces left)
  const rivalGreatPowersAlive = ALL_FACTION_IDS.some((fid) => {
    if (fid === state.playerFaction) return false;
    if (FACTIONS[fid]?.tier !== 'great_power') return false;
    if (getRelation(state, state.playerFaction, fid) === 'ally') return false;
    return (provCountByFaction.get(fid) ?? 0) > 0;
  });

  if (!rivalGreatPowersAlive) {
    state.campaignOutcome = makeOutcome('victory', 'rival_blocs_defeated');
    return state.campaignOutcome;
  }

  return null;
}

export function dismissCampaignOutcome(state: StrategicState): void {
  if (state.campaignOutcome) {
    state.campaignOutcome.dismissed = true;
  }
}

export function applyBattleOutcomeToStrategic(
  state: StrategicState,
  provinceId: string,
  attackerArmyId: string,
  defenderArmyId: string | null,
  winner: 'attacker' | 'defender',
  attackerRemaining: { infantry: number; armor: number; artillery: number; airSupport: number },
  defenderRemaining: { infantry: number; armor: number; artillery: number; airSupport: number }
): void {
  const prov = state.provinces[provinceId];
  const provTpl = PROVINCE_BY_ID.get(provinceId);
  const atk = state.armies.find((a) => a.id === attackerArmyId);
  const def = defenderArmyId ? state.armies.find((a) => a.id === defenderArmyId) : null;

  // Track campaign win/loss statistics for the player
  if (atk && prov) {
    const playerInvolved =
      atk.factionId === state.playerFaction ||
      prov.owner === state.playerFaction ||
      def?.factionId === state.playerFaction;
    if (playerInvolved) {
      const playerWasAttacker = atk.factionId === state.playerFaction;
      const playerWon =
        (playerWasAttacker && winner === 'attacker') || (!playerWasAttacker && winner === 'defender');
      if (playerWon) {
        state.battlesWon = (state.battlesWon ?? 0) + 1;
      } else {
        state.battlesLost = (state.battlesLost ?? 0) + 1;
      }
    }
  }

  if (atk) {
    atk.infantry = Math.max(0, attackerRemaining.infantry);
    atk.armor = Math.max(0, attackerRemaining.armor);
    atk.artillery = Math.max(0, attackerRemaining.artillery);
    atk.airSupport = Math.max(0, attackerRemaining.airSupport);
    atk.targetProvinceId = null;
    atk.path = [];
    atk.moveProgress = 0;

    const atkTotal = getArmyDivisionCount(atk);
    // Prevent ghost armies: only capture & occupy if at least 1 division survived
    if (winner === 'attacker' && prov && atkTotal > 0) {
      const oldOwner = prov.owner;
      prov.owner = atk.factionId;
      atk.provinceId = provinceId;
      atk.morale = Math.min(100, atk.morale + 10);
      state.newsLog.unshift({
        id: `news_${state.nextId++}`,
        day: Math.floor(state.day),
        textEn: `${FACTIONS[atk.factionId].shortName.en} captured ${provTpl?.name.en ?? provinceId} from ${FACTIONS[oldOwner].shortName.en}!`,
        textTh: `${FACTIONS[atk.factionId].shortName.th} ยึด ${provTpl?.name.th ?? provinceId} จาก ${FACTIONS[oldOwner].shortName.th} สำเร็จ!`,
        type: 'battle',
      });
    } else if (atkTotal <= 0) {
      state.armies = state.armies.filter((a) => a.id !== atk.id);
    } else {
      atk.morale = Math.max(30, atk.morale - 20);
    }
  }

  if (def) {
    def.infantry = Math.max(0, defenderRemaining.infantry);
    def.armor = Math.max(0, defenderRemaining.armor);
    def.artillery = Math.max(0, defenderRemaining.artillery);
    def.airSupport = Math.max(0, defenderRemaining.airSupport);
    const defTotal = getArmyDivisionCount(def);
    if (winner === 'attacker' || defTotal <= 0) {
      state.armies = state.armies.filter((a) => a.id !== def.id);
    } else {
      def.morale = Math.min(100, def.morale + 8);
    }
  }

  // Handle any secondary/allied defending armies still stationed in the captured province
  if (winner === 'attacker' && atk && getArmyDivisionCount(atk) > 0) {
    const displaced = state.armies.filter(
      (a) =>
        a.provinceId === provinceId &&
        a.factionId !== atk.factionId &&
        getRelation(state, atk.factionId, a.factionId) === 'war'
    );
    const removeIds = new Set<string>();
    for (const d of displaced) {
      const retreatPid = findNearestFriendlyProvince(state, d.factionId, provinceId);
      if (retreatPid && retreatPid !== provinceId) {
        d.provinceId = retreatPid;
        d.targetProvinceId = null;
        d.path = [];
        d.moveProgress = 0;
        d.morale = Math.max(25, d.morale - 25);
      } else {
        removeIds.add(d.id);
      }
    }
    if (removeIds.size > 0) {
      state.armies = state.armies.filter((a) => !removeIds.has(a.id));
    }
  }

  // Final sweep: guarantee ZERO 0-strength ghost armies remain
  state.armies = state.armies.filter((a) => getArmyDivisionCount(a) > 0);
  state.pendingBattle = null;
  computeSupplyStatus(state);
  checkCampaignOutcome(state);
}

export function tickStrategic(state: StrategicState, dtDays: number): void {
  if (state.activeEvent || state.pendingBattle || dtDays <= 0) return;

  const prevWholeDay = Math.floor(state.day);
  state.day += dtDays;
  const currWholeDay = Math.floor(state.day);

  // Fast single-pass O(P + F) daily income aggregation with full Idea/Character/Tech multipliers (CRIT-04)
  if (currWholeDay > prevWholeDay) {
    const daysPassed = currWholeDay - prevWholeDay;
    const baseInc: Record<string, { ic: number; mp: number; oil: number }> = {};
    for (const fid of ALL_FACTION_IDS) {
      baseInc[fid] = { ic: 2, mp: 2 + getFactionReserveDailyManpowerBonus(fid), oil: 1.5 };
    }
    for (const prov of Object.values(state.provinces)) {
      const b = baseInc[prov.owner];
      if (!b) continue;
      b.ic += prov.baseIndustry * 0.09 + prov.factories * 1.4;
      b.mp += prov.baseManpower * 0.08;
      b.oil += prov.baseOil * 0.09;
    }

    for (const fid of ALL_FACTION_IDS) {
      const fac = state.factions[fid];
      if (!fac) continue;
      const b = baseInc[fid];
      const mult = getFactionMultipliers(state, fid);

      fac.resources.industry = Math.min(9999, fac.resources.industry + b.ic * mult.indMult * daysPassed);
      fac.resources.manpower = Math.min(9999, fac.resources.manpower + b.mp * mult.mpMult * daysPassed);
      fac.resources.oil = Math.min(9999, fac.resources.oil + b.oil * mult.oilMult * daysPassed);
      fac.resources.politicalPower = Math.min(999, fac.resources.politicalPower + 2.0 * mult.ppMult * daysPassed);

      if (fac.activeResearch) {
        fac.activeResearch.progressDays += daysPassed * mult.researchMult;
        if (fac.activeResearch.progressDays >= fac.activeResearch.totalDays) {
          const completedId = fac.activeResearch.techId;
          if (!fac.unlockedTechs.includes(completedId)) {
            fac.unlockedTechs.push(completedId);
          }
          fac.activeResearch = null;
          if (fid === state.playerFaction) {
            const tech = TECH_TREE.find((t) => t.id === completedId);
            state.newsLog.unshift({
              id: `news_${state.nextId++}`,
              day: currWholeDay,
              textEn: `Research complete: ${tech?.name.en ?? completedId}`,
              textTh: `วิจัยสำเร็จ: ${tech?.name.th ?? completedId}`,
              type: 'tech',
            });
          }
        }
      }
    }

    // Recompute supply lines & apply morale attrition to encircled armies (high motorization softens logistics attrition)
    computeSupplyStatus(state);
    for (const army of state.armies) {
      const motor = FACTIONS[army.factionId]?.military.motorizedSupply ?? 0.3;
      if (army.unsupplied) {
        const drain = 2.5 * (1 - motor * 0.25);
        army.morale = Math.max(25, Math.round((army.morale - drain * daysPassed) * 10) / 10);
      } else if (army.morale < 100 && !army.targetProvinceId) {
        army.morale = Math.min(100, Math.round((army.morale + 1.5 * daysPassed) * 10) / 10);
      }
    }

    checkCampaignOutcome(state);

    for (const ev of LORE_EVENTS) {
      if (currWholeDay >= ev.triggerDay && !state.triggeredEventIds.includes(ev.id)) {
        if (!ev.targetFactions || ev.targetFactions.includes(state.playerFaction)) {
          state.triggeredEventIds.push(ev.id);
          state.activeEvent = ev;
          break;
        }
      }
    }
  }

  for (const army of [...state.armies]) {
    if (!army.targetProvinceId) continue;
    // Skip if army was removed in an earlier battle this tick
    if (!state.armies.includes(army)) continue;

    // Unsupplied armies march 25% slower; Motorized Supply (0.0..0.9) scales strategic march speed (0.85x..1.255x)
    const motor = FACTIONS[army.factionId]?.military.motorizedSupply ?? 0.3;
    const motorMult = 0.85 + motor * 0.45;
    const speedMult = (army.unsupplied ? 0.75 : 1.0) * motorMult;
    army.moveProgress += dtDays * 0.35 * speedMult;
    if (army.moveProgress >= 1) {
      const destId = army.targetProvinceId;
      const destProv = state.provinces[destId];
      if (!destProv) {
        army.targetProvinceId = null;
        army.path = [];
        army.moveProgress = 0;
        continue;
      }

      const rel = getRelation(state, army.factionId, destProv.owner);

      // Guard against neutral trespass (e.g., ceasefire or third-party capture while en route)
      if (destProv.owner !== army.factionId && rel === 'neutral') {
        army.targetProvinceId = null;
        army.path = [];
        army.moveProgress = 0;
        continue;
      }

      if (rel !== 'war') {
        // Friendly or allied province arrival
        army.provinceId = destId;
        army.moveProgress = 0;
        // Advance multi-hop BFS queue if present
        if (army.path && army.path.length > 0) {
          const nextHop = army.path.shift()!;
          const nextProv = state.provinces[nextHop];
          const nextRel = nextProv ? getRelation(state, army.factionId, nextProv.owner) : 'neutral';
          if (
            nextProv &&
            areProvincesConnected(destId, nextHop) &&
            (nextProv.owner === army.factionId || nextRel !== 'neutral')
          ) {
            army.targetProvinceId = nextHop;
          } else {
            army.targetProvinceId = null;
            army.path = [];
          }
        } else {
          army.targetProvinceId = null;
        }
        continue;
      }

      // Hostile province arrival — gather all defending owner & allied armies
      const defenders = state.armies.filter(
        (a) =>
          a.provinceId === destId &&
          (a.factionId === destProv.owner ||
            (getRelation(state, a.factionId, destProv.owner) === 'ally' &&
              getRelation(state, army.factionId, a.factionId) === 'war'))
      );
      defenders.sort((a, b) => getArmyDivisionCount(b) - getArmyDivisionCount(a));
      const primaryDefender = defenders[0] ?? null;

      const playerIsDefender =
        destProv.owner === state.playerFaction ||
        defenders.some((d) => d.factionId === state.playerFaction);

      if (army.factionId === state.playerFaction || playerIsDefender) {
        state.pendingBattle = {
          id: `battle_${state.nextId++}`,
          provinceId: destId,
          attackerFaction: army.factionId,
          defenderFaction: destProv.owner,
          attackerArmyId: army.id,
          defenderArmyId: primaryDefender?.id ?? null,
          defenderArmyIds: defenders.map((d) => d.id),
          biome: destProv.biome,
          fortLevel: destProv.forts,
          attackerUnsupplied: Boolean(army.unsupplied),
          defenderUnsupplied: Boolean(primaryDefender?.unsupplied),
        };
        break;
      } else {
        const res = calculateAutoResolve(
          state,
          army,
          primaryDefender,
          destProv.owner,
          destProv.biome,
          destProv.forts,
          (state.day * 13.37) % 1,
          defenders,
          destId
        );
        applyBattleOutcomeToStrategic(
          state,
          destId,
          army.id,
          primaryDefender?.id ?? null,
          res.winner,
          res.attackerRemaining,
          res.defenderRemaining
        );
      }
    }
  }

  if (state.newsLog.length > 40) {
    state.newsLog.length = 40;
  }
}
