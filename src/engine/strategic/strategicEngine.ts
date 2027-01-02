import { ALL_FACTION_IDS, FACTIONS, FactionId } from '../../data/factions';
import { SPECIAL_CHARACTERS } from '../../data/characters';
import { TECH_TREE } from '../../data/techTree';
import {
  PROVINCE_BY_ID,
  PROVINCE_INDEX_BY_ID,
  STATE_BY_ID,
  WORLD_PROVINCES,
  WORLD_STATES,
} from '../../data/worldMap';
import { LORE_EVENTS, EventChoice, LoreEvent, generateDynamicWorldEvent } from '../../data/events';
import {
  AirMissionKind,
  ArmyGroup,
  BrigadePool,
  CampaignOutcome,
  CommandArmyGroup,
  FactionNetIncome,
  FactionRuntimeState,
  FactionUpkeepReport,
  FleetMissionKind,
  ProvinceBuildingKind,
  ProvinceState,
  StateBuildingKind,
  StateRuntime,
  StrategicAirWing,
  StrategicFleet,
  StrategicState,
  StrategicTheater,
  TheaterStance,
  formatCampaignDate,
  relationKey,
} from './types';
import { calculateAutoResolve, getProvincesWithinHops, isCoastalProvince } from './autoResolve';
import { checkCapitulationsAndTriggerPeace } from './peaceConference';

/** Scales raw per-province yields & garrison drain inversely with map granularity (~0.164 for 10,986 provinces) */
export const PROVINCE_ECONOMY_SCALE = 1800 / Math.max(1800, WORLD_PROVINCES.length);

export const STATE_BUILD_COSTS: Record<
  StateBuildingKind,
  { ic: number; max: number; usesSlot: boolean }
> = {
  civ_factory: { ic: 140, max: 10, usesSlot: true },
  mil_factory: { ic: 130, max: 10, usesSlot: true },
  infrastructure: { ic: 110, max: 5, usesSlot: false },
  airbase: { ic: 120, max: 5, usesSlot: false },
  anti_air: { ic: 95, max: 5, usesSlot: false },
  fuel_refinery: { ic: 160, max: 3, usesSlot: true },
};

export const PROVINCE_BUILD_COSTS: Record<ProvinceBuildingKind, { ic: number; max: number }> = {
  fort: { ic: 90, max: 5 },
  naval_port: { ic: 100, max: 5 },
  supply_depot: { ic: 130, max: 1 },
};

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

export const FLEET_BUILD_COST = { ic: 95, mp: 18, oil: 35, vessels: 12 } as const;
export const AIR_WING_BUILD_COST = { ic: 80, mp: 12, oil: 30 } as const;

/** 4-Tier Military OOB Constants (Brigade -> Division -> Army -> Army Group -> Theater) */
export const BRIGADES_PER_DIVISION = 3;
export const MAX_DIVISIONS_PER_ARMY = 24;
export const MAX_BRIGADES_PER_ARMY = MAX_DIVISIONS_PER_ARMY * BRIGADES_PER_DIVISION; // 72
export const MAX_ARMIES_PER_GROUP = 5;

export const BRIGADE_RECRUIT_COSTS = {
  infantry: { ic: 24, mp: 20, oil: 5 },
  armor: { ic: 48, mp: 15, oil: 19 },
  artillery: { ic: 38, mp: 14, oil: 10 },
} as const;

/** Daily military upkeep per full division (3 brigades) calibrated to 54-nation 1935 gross IC/Oil */
export const UPKEEP_PER_DIV = {
  infantry: { ic: 0.16, mp: 0.04, oil: 0.01 },
  armor: { ic: 0.38, mp: 0.03, oil: 0.12 },
  artillery: { ic: 0.28, mp: 0.035, oil: 0.05 },
  airSupport: { ic: 0.34, mp: 0.025, oil: 0.14 },
} as const;

export const ARMY_GROUP_COLORS = [
  '#1B3B6F',
  '#D92B2B',
  '#1A6B3C',
  '#B86B00',
  '#6B2D8F',
  '#0E7490',
] as const;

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
  const key = relationKey(a, b);
  state.relations[key] = rel;
  if (rel === 'war') {
    if (!state.warStartDays) state.warStartDays = {};
    if (state.warStartDays[key] === undefined) {
      state.warStartDays[key] = Math.floor(state.day);
    }
  } else if (state.warStartDays && state.warStartDays[key] !== undefined) {
    delete state.warStartDays[key];
  }
}

export function areProvincesConnected(fromId: string, toId: string): boolean {
  const from = PROVINCE_BY_ID.get(fromId);
  if (!from) return false;
  return from.neighbors.includes(toId) || from.seaLinks.includes(toId);
}

export function getArmyDivisionCount(army: Pick<ArmyGroup, 'infantry' | 'armor' | 'artillery' | 'airSupport'>): number {
  return army.infantry + army.armor + army.artillery + army.airSupport;
}

export function ensureArmyBrigades(army: ArmyGroup): BrigadePool {
  if (!army.brigades) {
    army.brigades = {
      infantry: Math.max(0, Math.round(army.infantry)) * BRIGADES_PER_DIVISION,
      armor: Math.max(0, Math.round(army.armor)) * BRIGADES_PER_DIVISION,
      artillery: Math.max(0, Math.round(army.artillery)) * BRIGADES_PER_DIVISION,
      airSupport: Math.max(0, Math.round(army.airSupport)) * BRIGADES_PER_DIVISION,
    };
  }
  return army.brigades;
}

export function getArmyTotalBrigades(army: ArmyGroup): number {
  if (army.brigades) {
    return (
      army.brigades.infantry +
      army.brigades.armor +
      army.brigades.artillery +
      army.brigades.airSupport
    );
  }
  return getArmyDivisionCount(army) * BRIGADES_PER_DIVISION;
}

export function syncArmyDivisionsFromBrigades(army: ArmyGroup): void {
  const b = ensureArmyBrigades(army);
  b.infantry = Math.max(0, Math.floor(b.infantry));
  b.armor = Math.max(0, Math.floor(b.armor));
  b.artillery = Math.max(0, Math.floor(b.artillery));
  b.airSupport = Math.max(0, Math.floor(b.airSupport));
  army.infantry = Math.floor(b.infantry / BRIGADES_PER_DIVISION);
  army.armor = Math.floor(b.armor / BRIGADES_PER_DIVISION);
  army.artillery = Math.floor(b.artillery / BRIGADES_PER_DIVISION);
  army.airSupport = Math.floor(b.airSupport / BRIGADES_PER_DIVISION);
}

export function syncArmyBrigadesFromDivisions(army: ArmyGroup): void {
  army.brigades = {
    infantry: Math.max(0, Math.round(army.infantry)) * BRIGADES_PER_DIVISION,
    armor: Math.max(0, Math.round(army.armor)) * BRIGADES_PER_DIVISION,
    artillery: Math.max(0, Math.round(army.artillery)) * BRIGADES_PER_DIVISION,
    airSupport: Math.max(0, Math.round(army.airSupport)) * BRIGADES_PER_DIVISION,
  };
}

export function isArmyAlive(army: ArmyGroup): boolean {
  return getArmyDivisionCount(army) > 0 || getArmyTotalBrigades(army) > 0;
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

export function createInitialStates(): Record<string, StateRuntime> {
  const states: Record<string, StateRuntime> = {};
  for (let i = 0; i < WORLD_STATES.length; i++) {
    const st = WORLD_STATES[i];
    states[st.id] = {
      id: st.id,
      controller: st.owner,
      coreOwner: st.owner,
      civFactories: st.startingCivFactories,
      milFactories: st.startingMilFactories,
      infrastructure: st.startingInfrastructure,
      airbaseLevel: st.startingAirbaseLevel,
      antiAir: st.startingAntiAir,
      fuelRefinery: st.startingFuelRefinery,
    };
  }
  return states;
}

export function ensureStatesInitialized(state: StrategicState): Record<string, StateRuntime> {
  if (!state.states) {
    state.states = createInitialStates();
    syncStateControllers(state);
    return state.states;
  }
  let missingAny = false;
  for (let i = 0; i < WORLD_STATES.length; i++) {
    const st = WORLD_STATES[i];
    if (!state.states[st.id]) {
      state.states[st.id] = {
        id: st.id,
        controller: st.owner,
        coreOwner: st.owner,
        civFactories: st.startingCivFactories,
        milFactories: st.startingMilFactories,
        infrastructure: st.startingInfrastructure,
        airbaseLevel: st.startingAirbaseLevel,
        antiAir: st.startingAntiAir,
        fuelRefinery: st.startingFuelRefinery,
      };
      missingAny = true;
    }
  }
  if (missingAny) {
    syncStateControllers(state);
  }
  return state.states;
}

/** Recomputes each State's runtime controller from the majority owner (VP-weighted) of its constituent provinces. */
export function syncStateControllers(state: StrategicState, onlyStateId?: string): void {
  const states = state.states;
  if (!states) return;

  const updateOne = (stTpl: (typeof WORLD_STATES)[number]) => {
    const rt = states[stTpl.id];
    if (!rt) return;
    let bestOwner: FactionId | null = null;
    let bestWeight = -1;
    const weights = new Map<FactionId, number>();
    const pIds = stTpl.provinceIds;
    for (let j = 0; j < pIds.length; j++) {
      const prov = state.provinces[pIds[j]];
      if (!prov) continue;
      const w = (weights.get(prov.owner) ?? 0) + (prov.vp || 1) + (pIds[j] === stTpl.capitalProvinceId ? 8 : 0);
      weights.set(prov.owner, w);
      if (w > bestWeight) {
        bestWeight = w;
        bestOwner = prov.owner;
      }
    }
    if (bestOwner) {
      rt.controller = bestOwner;
    }
  };

  if (onlyStateId) {
    const tpl = STATE_BY_ID.get(onlyStateId);
    if (tpl) updateOne(tpl);
    return;
  }

  for (let i = 0; i < WORLD_STATES.length; i++) {
    updateOne(WORLD_STATES[i]);
  }
}

export function getStateBuildingSlotInfo(
  state: StrategicState,
  stateId: string
): { used: number; max: number; free: number } {
  const tpl = STATE_BY_ID.get(stateId);
  const rt = state.states?.[stateId];
  if (!tpl || !rt) return { used: 0, max: 0, free: 0 };
  const baseSlots = Math.min(
    18,
    Math.max(
      4,
      Math.round(tpl.vp * 0.45 + (tpl.hasCapital ? 6 : 2) + Math.min(4, Math.floor(tpl.provinceIds.length / 8)))
    )
  );
  const infraBonus = Math.max(0, (rt.infrastructure - 1) * 2);
  const max = Math.min(24, baseSlots + infraBonus);
  const used = rt.civFactories + rt.milFactories + rt.fuelRefinery;
  return { used, max, free: Math.max(0, max - used) };
}

export function isStateDemilitarized(state: StrategicState, stateId?: string): boolean {
  if (!stateId) return false;
  const rt = state.states?.[stateId];
  return Boolean(rt && typeof rt.dmzUntilDay === 'number' && rt.dmzUntilDay > state.day);
}

export function isTruceActive(state: StrategicState, a: FactionId, b: FactionId): boolean {
  if (a === b) return false;
  const until = state.truces?.[relationKey(a, b)];
  return typeof until === 'number' && until > state.day;
}

export function getTruceRemainingDays(state: StrategicState, a: FactionId, b: FactionId): number {
  if (a === b) return 0;
  const until = state.truces?.[relationKey(a, b)] ?? 0;
  return Math.max(0, Math.ceil(until - state.day));
}

export function addWarScore(state: StrategicState, factionId: FactionId, amount: number): void {
  if (amount <= 0) return;
  if (!state.warScores) state.warScores = {};
  state.warScores[factionId] = Math.round(((state.warScores[factionId] ?? 0) + amount) * 10) / 10;
}

export function createInitialStrategicState(playerFaction: FactionId): StrategicState {
  const provinces: Record<string, ProvinceState> = {};
  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const tpl = WORLD_PROVINCES[i];
    const prov: ProvinceState = {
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
    if (tpl.startingNavalPort > 0) prov.navalPort = tpl.startingNavalPort;
    if (tpl.isTreatyPort) prov.supplyDepot = true;
    provinces[tpl.id] = prov;
  }
  const states = createInitialStates();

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
      stability: 82,
      deficitDays: 0,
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
  const warStartDays: Record<string, number> = {};
  relations[relationKey('PAL', 'HEJ')] = 'war';
  warStartDays[relationKey('PAL', 'HEJ')] = 0;
  relations[relationKey('RUS', 'MNG')] = 'war';
  warStartDays[relationKey('RUS', 'MNG')] = 0;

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
        brigades: {
          infantry: inf * BRIGADES_PER_DIVISION,
          armor: arm * BRIGADES_PER_DIVISION,
          artillery: art * BRIGADES_PER_DIVISION,
          airSupport: air * BRIGADES_PER_DIVISION,
        },
        morale: 100,
        unsupplied: false,
        veterancy: isSpecializedOnly ? 1 : 0,
        commandGroupId: null,
      });
    }
  }

  // Seed canonical 1935 Strategic Naval Fleets from Military Equipment sheet (`navyVessels`)
  const fleets: StrategicFleet[] = [];
  const airWings: StrategicAirWing[] = [];

  for (const fid of ALL_FACTION_IDS) {
    const def = FACTIONS[fid];
    if (!provinces[def.capitalId]) continue;
    const owned = ownedByFaction[fid] ?? [];
    const coastalOwned = owned
      .filter((t) => t.seaLinks.length > 0)
      .sort((a, b) => (b.id === def.capitalId ? 1 : 0) - (a.id === def.capitalId ? 1 : 0) || b.vp - a.vp);

    const vessels = def.military.navyVessels ?? 0;
    if (vessels >= 4 && coastalOwned.length > 0) {
      const fleetCount = vessels >= 110 && coastalOwned.length >= 3 ? 3 : vessels >= 40 && coastalOwned.length >= 2 ? 2 : 1;
      const basePerFleet = Math.floor(vessels / fleetCount);
      let remVessels = vessels - basePerFleet * fleetCount;
      for (let i = 0; i < fleetCount; i++) {
        const port = coastalOwned[i % coastalOwned.length];
        const vCount = basePerFleet + (remVessels > 0 ? 1 : 0);
        if (remVessels > 0) remVessels--;
        fleets.push({
          id: `flt_${nextId++}`,
          name: `${def.shortName.en} ${ordinalSuffix(i + 1)} Fleet`,
          factionId: fid,
          provinceId: port.id,
          targetProvinceId: null,
          moveProgress: 0,
          vessels: Math.max(4, vCount),
          hp: 100,
          maxHp: 100,
          mission: i === 0 ? 'patrol' : 'shore_bombardment',
        });
      }
    }

    // Seed canonical 1935 Strategic Air Wings from Military Equipment sheet (`totalAirWings`)
    const totalWings = def.military.totalAirWings ?? 0;
    if (totalWings >= 1) {
      const airbaseOwned = owned
        .filter((t) => provinces[t.id]?.hasAirbase || t.id === def.capitalId)
        .sort((a, b) => (b.id === def.capitalId ? 1 : 0) - (a.id === def.capitalId ? 1 : 0) || b.vp - a.vp);
      const wingGroups = totalWings >= 14 && airbaseOwned.length >= 3 ? 3 : totalWings >= 6 && airbaseOwned.length >= 2 ? 2 : 1;
      const baseSquadrons = Math.max(2, Math.floor((totalWings * 2) / wingGroups));
      for (let i = 0; i < wingGroups; i++) {
        const baseProv = airbaseOwned[i % Math.max(1, airbaseOwned.length)] ?? PROVINCE_BY_ID.get(def.capitalId);
        if (!baseProv) continue;
        const fighters = Math.max(1, Math.ceil(baseSquadrons * 0.58));
        const bombers = Math.max(1, baseSquadrons - fighters);
        airWings.push({
          id: `air_${nextId++}`,
          name: `${def.shortName.en} ${ordinalSuffix(i + 1)} Air Wing`,
          factionId: fid,
          baseProvinceId: baseProv.id,
          targetProvinceId: null,
          fighters,
          bombers,
          strength: 100,
          mission: i === 0 ? 'air_superiority' : 'cas',
          rangeHops: 3,
        });
      }
    }
  }

  const state: StrategicState = {
    day: 0,
    playerFaction,
    speed: 1,
    provinces,
    states,
    factions,
    armies,
    fleets,
    airWings,
    relations,
    triggeredEventIds: [],
    activeEvent: null,
    pendingBattle: null,
    newsLog: [
      {
        id: `news_${nextId++}`,
        day: 0,
        textEn: `1 January 1935 — The Promise of Heartland begins across ${WORLD_PROVINCES.length.toLocaleString()} provinces in ${WORLD_STATES.length} states and ${ALL_FACTION_IDS.length} playable nations (${armies.length} corps, ${fleets.length} fleets, ${airWings.length} air wings).`,
        textTh: `1 มกราคม 1935 — เปิดฉาก “คำสัญญาแห่งฮาร์ทแลนด์” ครอบคลุม ${WORLD_PROVINCES.length.toLocaleString()} จังหวัด ใน ${WORLD_STATES.length} รัฐ และ ${ALL_FACTION_IDS.length} ประเทศ (${armies.length} กองทัพ, ${fleets.length} กองเรือ, ${airWings.length} กองบิน)`,
        type: 'info',
      },
    ],
    nextId,
    lendLeaseCooldowns: {},
    battlesWon: 0,
    battlesLost: 0,
    campaignOutcome: null,
    worldTension: 18,
    commandGroups: [],
    theaters: [],
    warStartDays,
    observeMode: false,
    lastDynamicCrisisDay: 1550,
  };

  for (const fid of ALL_FACTION_IDS) {
    ensureFactionCommandStructure(state, fid);
  }
  computeSupplyStatus(state);
  return state;
}

export function getProvinceCoreOwner(provinceId: string): FactionId | null {
  return PROVINCE_BY_ID.get(provinceId)?.owner ?? null;
}

export function isProvinceCore(prov: ProvinceState): boolean {
  const core = getProvinceCoreOwner(prov.id);
  return !core || prov.owner === core;
}

export function getProvinceExtractionRates(prov: ProvinceState): {
  isCore: boolean;
  icMult: number;
  mpMult: number;
  oilMult: number;
  forceLimitWeight: number;
  garrisonIc: number;
  garrisonMp: number;
} {
  if (isProvinceCore(prov)) {
    return {
      isCore: true,
      icMult: 1.0,
      mpMult: 1.0,
      oilMult: 1.0,
      forceLimitWeight: 1.0,
      garrisonIc: 0,
      garrisonMp: 0,
    };
  }
  const res = Math.max(0, Math.min(100, prov.resistance ?? 0));
  const cmp = Math.max(0, Math.min(100, prov.compliance ?? 0));
  const resPenalty = Math.max(0.25, 1 - (res / 100) * 0.65);
  return {
    isCore: false,
    icMult: Math.round((0.25 + (cmp / 100) * 0.55) * resPenalty * 100) / 100,
    mpMult: Math.round((0.1 + (cmp / 100) * 0.25) * resPenalty * 100) / 100,
    oilMult: Math.round((0.35 + (cmp / 100) * 0.45) * resPenalty * 100) / 100,
    forceLimitWeight: 0.25 + (cmp / 100) * 0.35,
    garrisonIc: 0.12 + (res / 100) * 0.28,
    garrisonMp: 0.06 + (res / 100) * 0.22,
  };
}

/** Spend 15 PP + 20 MP to conduct a Military Police pacification sweep on an occupied non-core province. */
export function pacifyProvince(
  state: StrategicState,
  factionId: FactionId,
  provinceId: string
): boolean {
  const prov = state.provinces[provinceId];
  const fac = state.factions[factionId];
  if (!prov || !fac || prov.owner !== factionId || isProvinceCore(prov)) return false;
  if (fac.resources.politicalPower < 15 || fac.resources.manpower < 20) return false;
  if ((prov.resistance ?? 0) <= 5 && (prov.compliance ?? 0) >= 95) return false;

  fac.resources.politicalPower -= 15;
  fac.resources.manpower -= 20;
  prov.resistance = Math.max(0, Math.round(((prov.resistance ?? 0) - 25) * 10) / 10);
  prov.compliance = Math.min(100, Math.round(((prov.compliance ?? 0) + 10) * 10) / 10);
  return true;
}

/** Voluntarily return an occupied non-core province to its canonical 1935 core nation (+10 PP, relieves garrison drain). */
export function returnCoreProvince(
  state: StrategicState,
  factionId: FactionId,
  provinceId: string
): boolean {
  const prov = state.provinces[provinceId];
  const fac = state.factions[factionId];
  const coreOwner = getProvinceCoreOwner(provinceId);
  if (!prov || !fac || !coreOwner || prov.owner !== factionId || coreOwner === factionId) {
    return false;
  }
  if (!state.factions[coreOwner]) return false;

  prov.owner = coreOwner;
  delete prov.resistance;
  delete prov.compliance;
  fac.resources.politicalPower = Math.min(999, fac.resources.politicalPower + 10);

  // Evacuate armies of factionId if no longer allied with coreOwner
  if (getRelation(state, factionId, coreOwner) !== 'ally') {
    for (const army of state.armies) {
      if (army.factionId === factionId && army.provinceId === provinceId) {
        const safePid = findNearestFriendlyProvince(state, factionId, provinceId);
        if (safePid && safePid !== provinceId) {
          army.provinceId = safePid;
          army.targetProvinceId = null;
          army.path = [];
          army.moveProgress = 0;
        }
      }
    }
  }

  const provTpl = PROVINCE_BY_ID.get(provinceId);
  state.newsLog.unshift({
    id: `news_${state.nextId++}`,
    day: Math.floor(state.day),
    textEn: `${FACTIONS[factionId]?.shortName.en ?? factionId} returned ${provTpl?.name.en ?? provinceId} to ${FACTIONS[coreOwner]?.shortName.en ?? coreOwner}.`,
    textTh: `${FACTIONS[factionId]?.shortName.th ?? factionId} คืนดินแดน ${provTpl?.name.th ?? provinceId} ให้ ${FACTIONS[coreOwner]?.shortName.th ?? coreOwner}`,
    type: 'diplomacy',
  });
  computeSupplyStatus(state);
  return true;
}

export function getFactionReserveDailyManpowerBonus(factionId: FactionId): number {
  const maxReserves = FACTIONS[factionId]?.military.maxReserves ?? 500000;
  return maxReserves > 0 ? Math.max(0.2, Math.log10(maxReserves / 20000 + 1) * 4.5) : 0.2;
}

export interface FactionEconBucket {
  ic: number;
  mp: number;
  oil: number;
  provs: number;
  effProvs: number;
  factories: number;
  garrisonIc: number;
  garrisonMp: number;
  nonCoreCount: number;
  resSum: number;
}

/**
 * Single-pass O(P + S) world economy aggregation across 10,986 provinces & 842 states:
 * - Raw province extraction scaled by PROVINCE_ECONOMY_SCALE & State Infrastructure
 * - State buildings: Civilian Factories (+1.6 IC), Military Factories (+0.4 IC & +1.2 FL weight), Refineries (+3.5 Oil)
 * - War Reparations (20% State IC/Oil transfer) and Puppet Tribute (25% gross IC/Oil transfer)
 */
const fastProvinceArrayCache = new WeakMap<Record<string, ProvinceState>, (ProvinceState | undefined)[]>();

/**
 * Returns a WeakMap-cached dense array `arr[i] === state.provinces[WORLD_PROVINCES[i].id]`
 * for O(1) numeric indexing across 10,986 provinces without V8 string dictionary hashing.
 */
export function getFastProvinceArray(state: StrategicState): (ProvinceState | undefined)[] {
  let arr = fastProvinceArrayCache.get(state.provinces);
  if (!arr) {
    arr = new Array(WORLD_PROVINCES.length);
    for (let i = 0; i < WORLD_PROVINCES.length; i++) {
      arr[i] = state.provinces[WORLD_PROVINCES[i].id];
    }
    fastProvinceArrayCache.set(state.provinces, arr);
  }
  return arr;
}

const stateIcMultSumBuf = new Float32Array(WORLD_STATES.length);
const stateProvTotalBuf = new Uint16Array(WORLD_STATES.length);
const stateInfraMultBuf = new Float32Array(WORLD_STATES.length);

export function aggregateWorldEconomy(state: StrategicState): Record<string, FactionEconBucket> {
  const statesMap = ensureStatesInitialized(state);
  const provArr = getFastProvinceArray(state);
  const buckets: Record<string, FactionEconBucket> = {};
  for (let i = 0; i < ALL_FACTION_IDS.length; i++) {
    const fid = ALL_FACTION_IDS[i];
    buckets[fid] = {
      ic: 2,
      mp: 2 + getFactionReserveDailyManpowerBonus(fid),
      oil: 1.5,
      provs: 0,
      effProvs: 0,
      factories: 0,
      garrisonIc: 0,
      garrisonMp: 0,
      nonCoreCount: 0,
      resSum: 0,
    };
  }

  // Per-state controller compliance factor (accumulated during province pass)
  stateIcMultSumBuf.fill(0);
  stateProvTotalBuf.fill(0);
  for (let i = 0; i < WORLD_STATES.length; i++) {
    const st = statesMap[WORLD_STATES[i].id];
    stateInfraMultBuf[i] = st ? 1 + (Math.max(1, st.infrastructure) - 1) * 0.1 : 1.0;
  }

  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const prov = provArr[i];
    if (!prov) continue;
    const b = buckets[prov.owner];
    if (!b) continue;
    const tpl = WORLD_PROVINCES[i];
    const stIdx = tpl.stateIndex;
    const infraMult = stateInfraMultBuf[stIdx];

    if (prov.owner === tpl.owner) {
      b.provs++;
      b.effProvs += PROVINCE_ECONOMY_SCALE;
      b.ic += prov.baseIndustry * 0.09 * PROVINCE_ECONOMY_SCALE * infraMult;
      b.mp += prov.baseManpower * 0.08 * PROVINCE_ECONOMY_SCALE;
      b.oil += prov.baseOil * 0.09 * PROVINCE_ECONOMY_SCALE * infraMult;
      stateIcMultSumBuf[stIdx] += 1.0;
      stateProvTotalBuf[stIdx] += 1;
    } else {
      const res = Math.max(0, Math.min(100, prov.resistance ?? 22));
      const cmp = Math.max(0, Math.min(100, prov.compliance ?? 0));
      const resPenalty = Math.max(0.15, 1 - (res / 100) * 0.72);
      const icMult = Math.min(0.85, (0.28 + (cmp / 100) * 0.48) * resPenalty);
      const mpMult = Math.min(0.55, (0.1 + (cmp / 100) * 0.35) * resPenalty);
      const oilMult = Math.min(0.85, (0.35 + (cmp / 100) * 0.45) * resPenalty);
      const flWeight = Math.min(0.65, 0.25 + (cmp / 100) * 0.35);
      const gIc = 0.22 + (res / 100) * 0.55;
      const gMp = 0.18 + (res / 100) * 0.45;

      b.provs++;
      b.effProvs += flWeight * PROVINCE_ECONOMY_SCALE;
      b.ic += prov.baseIndustry * 0.09 * PROVINCE_ECONOMY_SCALE * infraMult * icMult;
      b.mp += prov.baseManpower * 0.08 * PROVINCE_ECONOMY_SCALE * mpMult;
      b.oil += prov.baseOil * 0.09 * PROVINCE_ECONOMY_SCALE * infraMult * oilMult;
      b.nonCoreCount++;
      b.resSum += res;
      b.garrisonIc += gIc * PROVINCE_ECONOMY_SCALE;
      b.garrisonMp += gMp * PROVINCE_ECONOMY_SCALE;
      stateIcMultSumBuf[stIdx] += icMult;
      stateProvTotalBuf[stIdx] += 1;
    }
  }

  // State-level buildings & War Reparations pass (only 842 states!)
  for (let i = 0; i < WORLD_STATES.length; i++) {
    const stTpl = WORLD_STATES[i];
    const st = statesMap[stTpl.id];
    if (!st) continue;
    const controller = st.controller;
    const b = buckets[controller];
    if (!b) continue;

    const avgEff = stateProvTotalBuf[i] > 0 ? stateIcMultSumBuf[i] / stateProvTotalBuf[i] : 1.0;
    const infraMult = 1 + (Math.max(1, st.infrastructure) - 1) * 0.08;
    const stateIc = (st.civFactories * 1.6 + st.milFactories * 0.4) * infraMult * avgEff;
    const stateOil = st.fuelRefinery * 3.5 * avgEff;
    const stateFactoryFl = (st.civFactories * 0.5 + st.milFactories * 1.2) * avgEff;

    b.factories += stateFactoryFl;

    // War Reparations: 20% of state IC & Oil flows to reparationsTo until reparationsUntilDay
    const repRecipient =
      st.reparationsTo &&
      st.reparationsTo !== controller &&
      (st.reparationsUntilDay ?? 0) > state.day &&
      buckets[st.reparationsTo]
        ? st.reparationsTo
        : null;

    if (repRecipient) {
      const repIc = stateIc * 0.2;
      const repOil = stateOil * 0.2;
      b.ic += stateIc - repIc;
      b.oil += stateOil - repOil;
      buckets[repRecipient].ic += repIc;
      buckets[repRecipient].oil += repOil;
    } else {
      b.ic += stateIc;
      b.oil += stateOil;
    }
  }

  // Puppet / Satellite Tribute: 25% of gross IC & Oil goes to alive overlord
  for (let i = 0; i < ALL_FACTION_IDS.length; i++) {
    const fid = ALL_FACTION_IDS[i];
    const overlord = state.factions[fid]?.puppetOf ?? state.puppets?.[fid];
    if (!overlord || overlord === fid) continue;
    const subB = buckets[fid];
    const ovB = buckets[overlord];
    if (!subB || !ovB || subB.provs === 0 || ovB.provs === 0) continue;
    const tribIc = Math.max(0, (subB.ic - 2) * 0.25);
    const tribOil = Math.max(0, (subB.oil - 1.5) * 0.25);
    subB.ic -= tribIc;
    subB.oil -= tribOil;
    ovB.ic += tribIc;
    ovB.oil += tribOil;
  }

  return buckets;
}

export function computeFactionForceLimit(
  state: StrategicState,
  factionId: FactionId,
  precomputed?: { provCount: number; effectiveProvCount?: number; totalFactories: number }
): number {
  let provCount = precomputed?.provCount ?? 0;
  let effectiveProvCount = precomputed?.effectiveProvCount ?? precomputed?.provCount ?? 0;
  let totalFactories = precomputed?.totalFactories ?? 0;
  if (!precomputed) {
    const econ = aggregateWorldEconomy(state)[factionId];
    if (econ) {
      provCount = econ.provs;
      effectiveProvCount = econ.effProvs;
      totalFactories = econ.factories;
    }
  }
  const tier = FACTIONS[factionId]?.tier ?? 'minor';
  const tierBase = tier === 'great_power' ? 24 : tier === 'secondary_power' ? 10 : 3;
  const mil = FACTIONS[factionId]?.military;
  const startingDivs = mil
    ? mil.totalInfantryDivs + mil.totalArmorBattalions + mil.totalArtilleryRegiments + mil.totalAirWings
    : 4;
  const structuralCap = Math.max(4, Math.round(effectiveProvCount * 0.55 + totalFactories * 0.55 + tierBase));
  // Allow canonical 1935 standing corps to start solvent (~85-92% of cap) while bounding conquered rump states
  const territorialCeiling = Math.max(6, Math.round(effectiveProvCount * 6 + totalFactories * 2.2 + tierBase));
  const historicalFloor =
    provCount > 0 ? Math.min(territorialCeiling, Math.round(startingDivs * 1.12)) : 4;
  return Math.max(4, Math.max(structuralCap, historicalFloor));
}

export function computeStabilityFactoryMult(stability: number): number {
  const s = Math.max(0, Math.min(100, stability));
  if (s >= 70) return 1.0;
  return Math.max(0.65, 1 - (70 - s) * 0.005);
}

export function computeFactionUpkeep(
  state: StrategicState,
  factionId: FactionId,
  precomputedForceLimit?: number,
  precomputedGarrison?: { garrisonIc: number; garrisonMp: number; occupiedNonCoreCount: number; avgResistance: number }
): FactionUpkeepReport {
  let rawIc = 0;
  let rawMp = 0;
  let rawOil = 0;
  let totalBrigades = 0;

  for (const army of state.armies) {
    if (army.factionId !== factionId) continue;
    const b = army.brigades;
    const infDivs = b ? b.infantry / BRIGADES_PER_DIVISION : army.infantry;
    const armDivs = b ? b.armor / BRIGADES_PER_DIVISION : army.armor;
    const artDivs = b ? b.artillery / BRIGADES_PER_DIVISION : army.artillery;
    const airDivs = b ? b.airSupport / BRIGADES_PER_DIVISION : army.airSupport;

    rawIc +=
      infDivs * UPKEEP_PER_DIV.infantry.ic +
      armDivs * UPKEEP_PER_DIV.armor.ic +
      artDivs * UPKEEP_PER_DIV.artillery.ic +
      airDivs * UPKEEP_PER_DIV.airSupport.ic;
    rawMp +=
      infDivs * UPKEEP_PER_DIV.infantry.mp +
      armDivs * UPKEEP_PER_DIV.armor.mp +
      artDivs * UPKEEP_PER_DIV.artillery.mp +
      airDivs * UPKEEP_PER_DIV.airSupport.mp;
    rawOil +=
      infDivs * UPKEEP_PER_DIV.infantry.oil +
      armDivs * UPKEEP_PER_DIV.armor.oil +
      artDivs * UPKEEP_PER_DIV.artillery.oil +
      airDivs * UPKEEP_PER_DIV.airSupport.oil;

    totalBrigades += getArmyTotalBrigades(army);
  }

  let garrisonIc = precomputedGarrison?.garrisonIc ?? 0;
  let garrisonMp = precomputedGarrison?.garrisonMp ?? 0;
  let occupiedNonCoreCount = precomputedGarrison?.occupiedNonCoreCount ?? 0;
  let avgResistance = precomputedGarrison?.avgResistance ?? 0;
  if (!precomputedGarrison) {
    let resSum = 0;
    for (let i = 0; i < WORLD_PROVINCES.length; i++) {
      const prov = state.provinces[WORLD_PROVINCES[i].id];
      if (!prov || prov.owner !== factionId) continue;
      const ext = getProvinceExtractionRates(prov);
      if (!ext.isCore) {
        occupiedNonCoreCount++;
        resSum += prov.resistance ?? 0;
        garrisonIc += ext.garrisonIc * PROVINCE_ECONOMY_SCALE;
        garrisonMp += ext.garrisonMp * PROVINCE_ECONOMY_SCALE;
      }
    }
    avgResistance = occupiedNonCoreCount > 0 ? Math.round((resSum / occupiedNonCoreCount) * 10) / 10 : 0;
  }

  const totalDivisions = Math.round((totalBrigades / BRIGADES_PER_DIVISION) * 10) / 10;
  const forceLimit = precomputedForceLimit ?? computeFactionForceLimit(state, factionId);
  const overCapRatio = forceLimit > 0 ? totalDivisions / forceLimit : 0;
  const overCapMult = overCapRatio > 1.5 ? 3.0 : overCapRatio > 1.0 ? 2.0 : 1.0;

  let navalAirIc = 0;
  let navalAirOil = 0;
  if (state.fleets) {
    for (const fl of state.fleets) {
      if (fl.factionId !== factionId || fl.vessels <= 0) continue;
      navalAirIc += (fl.vessels / 10) * 0.05;
      navalAirOil += (fl.vessels / 10) * 0.07;
    }
  }
  if (state.airWings) {
    for (const w of state.airWings) {
      if (w.factionId !== factionId || w.strength <= 0) continue;
      const sq = w.fighters + w.bombers;
      navalAirIc += sq * 0.03;
      navalAirOil += sq * 0.04;
    }
  }

  const roundedGarrisonIc = occupiedNonCoreCount > 0 ? Math.max(0.1, Math.round(garrisonIc * 10) / 10) : 0;
  const roundedGarrisonMp = occupiedNonCoreCount > 0 ? Math.max(0.1, Math.round(garrisonMp * 10) / 10) : 0;
  const roundedNavalAirIc = Math.round(navalAirIc * 10) / 10;
  const roundedNavalAirOil = Math.round(navalAirOil * 10) / 10;
  const ic = Math.round((rawIc * overCapMult + roundedGarrisonIc + navalAirIc) * 10) / 10;
  const mp = Math.round((rawMp * overCapMult + roundedGarrisonMp) * 10) / 10;
  const oil = Math.round((rawOil * overCapMult + navalAirOil) * 10) / 10;

  const fac = state.factions[factionId];
  const prevDeficit = fac?.lastUpkeep?.inDeficit ?? false;
  const prevOilDeficit = fac?.lastUpkeep?.oilDeficit ?? false;

  return {
    ic,
    mp,
    oil,
    totalDivisions,
    totalBrigades,
    forceLimit,
    overCapRatio: Math.round(overCapRatio * 100) / 100,
    inDeficit: prevDeficit,
    oilDeficit: prevOilDeficit,
    garrisonIc: roundedGarrisonIc,
    garrisonMp: roundedGarrisonMp,
    occupiedNonCoreCount,
    avgResistance,
    navalAirIc: roundedNavalAirIc,
    navalAirOil: roundedNavalAirOil,
  };
}

export function getFactionDailyIncome(state: StrategicState, factionId: FactionId) {
  const b = aggregateWorldEconomy(state)[factionId] ?? {
    ic: 2,
    mp: 2 + getFactionReserveDailyManpowerBonus(factionId),
    oil: 1.5,
    provs: 0,
    effProvs: 0,
    factories: 0,
    garrisonIc: 0,
    garrisonMp: 0,
    nonCoreCount: 0,
    resSum: 0,
  };

  const pp = 2.0;
  const avgResistance = b.nonCoreCount > 0 ? Math.round((b.resSum / b.nonCoreCount) * 10) / 10 : 0;
  const mult = getFactionMultipliers(state, factionId);
  const fac = state.factions[factionId];
  const stability = fac?.stability ?? 82;
  const stabIcMult = computeStabilityFactoryMult(stability);
  const forceLimit = computeFactionForceLimit(state, factionId, {
    provCount: b.provs,
    effectiveProvCount: b.effProvs,
    totalFactories: b.factories,
  });
  const upkeep = computeFactionUpkeep(state, factionId, forceLimit, {
    garrisonIc: b.garrisonIc,
    garrisonMp: b.garrisonMp,
    occupiedNonCoreCount: b.nonCoreCount,
    avgResistance,
  });

  const grossIc = Math.round(b.ic * mult.indMult * stabIcMult * 10) / 10;
  const grossMp = Math.round(b.mp * mult.mpMult * 10) / 10;
  const grossOil = Math.round(b.oil * mult.oilMult * 10) / 10;
  const netIc = Math.round((grossIc - upkeep.ic) * 10) / 10;
  const netMp = Math.round((grossMp - upkeep.mp) * 10) / 10;
  const netOil = Math.round((grossOil - upkeep.oil) * 10) / 10;

  const res = fac?.resources;
  const icDeficit = netIc < 0 && (res ? res.industry + netIc <= 0.5 : false);
  const oilDeficit = netOil < 0 && (res ? res.oil + netOil <= 0.5 : false);
  const mpDeficit = netMp < 0 && (res ? res.manpower + netMp <= 0.5 : false);
  const inDeficit = icDeficit || oilDeficit || mpDeficit;

  const ppMultEff = inDeficit ? mult.ppMult * 0.6 : mult.ppMult;
  const grossPp = Math.round(pp * ppMultEff * 10) / 10;

  let effResearchSpeed = mult.researchMult;
  if (icDeficit) effResearchSpeed *= 0.55;
  if (stability < 30) effResearchSpeed *= 0.15;

  upkeep.inDeficit = inDeficit;
  upkeep.oilDeficit = oilDeficit;

  return {
    industry: netIc,
    manpower: netMp,
    oil: netOil,
    politicalPower: grossPp,
    researchSpeed: Math.round(effResearchSpeed * 100) / 100,
    grossIndustry: grossIc,
    grossManpower: grossMp,
    grossOil: grossOil,
    netIndustry: netIc,
    netManpower: netMp,
    netOil: netOil,
    netPoliticalPower: grossPp,
    upkeep,
    stability,
  };
}

export function refreshAllFactionEconomicSnapshots(state: StrategicState): void {
  const baseInc = aggregateWorldEconomy(state);

  for (const fid of ALL_FACTION_IDS) {
    const fac = state.factions[fid];
    if (!fac) continue;
    const b = baseInc[fid];
    const mult = getFactionMultipliers(state, fid);
    const stability = fac.stability ?? 82;
    const stabIcMult = computeStabilityFactoryMult(stability);
    const forceLimit = computeFactionForceLimit(state, fid, {
      provCount: b.provs,
      effectiveProvCount: b.effProvs,
      totalFactories: b.factories,
    });
    const avgResistance = b.nonCoreCount > 0 ? Math.round((b.resSum / b.nonCoreCount) * 10) / 10 : 0;
    const upkeep = computeFactionUpkeep(state, fid, forceLimit, {
      garrisonIc: b.garrisonIc,
      garrisonMp: b.garrisonMp,
      occupiedNonCoreCount: b.nonCoreCount,
      avgResistance,
    });
    const grossIc = Math.round(b.ic * mult.indMult * stabIcMult * 10) / 10;
    const grossMp = Math.round(b.mp * mult.mpMult * 10) / 10;
    const grossOil = Math.round(b.oil * mult.oilMult * 10) / 10;
    const netIc = Math.round((grossIc - upkeep.ic) * 10) / 10;
    const netMp = Math.round((grossMp - upkeep.mp) * 10) / 10;
    const netOil = Math.round((grossOil - upkeep.oil) * 10) / 10;
    const icDeficit = netIc < 0 && fac.resources.industry + netIc <= 0.5;
    const oilDeficit = netOil < 0 && fac.resources.oil + netOil <= 0.5;
    const mpDeficit = netMp < 0 && fac.resources.manpower + netMp <= 0.5;
    upkeep.inDeficit = icDeficit || oilDeficit || mpDeficit;
    upkeep.oilDeficit = oilDeficit;
    const grossPp = Math.round(2.0 * mult.ppMult * (upkeep.inDeficit ? 0.6 : 1.0) * 10) / 10;

    fac.lastUpkeep = upkeep;
    fac.lastNetIncome = {
      ic: netIc,
      mp: netMp,
      oil: netOil,
      pp: grossPp,
      grossIc,
      grossMp,
      grossOil,
      grossPp,
    };
  }
}

// Module-level reusable numeric BFS scratch buffers for zero-GC 10,986-province graph traversal
const BFS_N = WORLD_PROVINCES.length;
const supplyVisitedBuf = new Uint8Array(BFS_N);
const supplyQueueBuf = new Int32Array(BFS_N);
const pathVisitedBuf = new Uint8Array(BFS_N);
const pathQueueBuf = new Int32Array(BFS_N);
const pathParentBuf = new Int32Array(BFS_N);
const pathDepthBuf = new Int32Array(BFS_N);

/**
 * High-speed numeric BFS supply connectivity from a faction's owned capital,
 * Supply Depots, major Naval Ports (>= Lv.3), and allied capitals, traversing friendly/allied provinces.
 */
const FACTION_INDEX_BY_ID = new Map<FactionId, number>(
  ALL_FACTION_IDS.map((fid, idx) => [fid, idx])
);
const ownerIdxScratch = new Int16Array(BFS_N);
const alliedMaskScratch = new Uint8Array(ALL_FACTION_IDS.length + 1);

export function computeFactionSupplyMap(
  state: StrategicState,
  factionId: FactionId,
  precomputed?: {
    hubsByFaction: Map<FactionId, number[]>;
    fallbackByFaction: Map<FactionId, number>;
    ownerIdxArr: Int16Array;
  }
): Set<string> {
  const supplied = new Set<string>();
  let tail = 0;

  alliedMaskScratch.fill(0);
  const alliedSet = new Set<FactionId>([factionId]);
  const warSet = new Set<FactionId>();
  const myFIdx = FACTION_INDEX_BY_ID.get(factionId);
  if (myFIdx !== undefined) alliedMaskScratch[myFIdx] = 1;

  for (let i = 0; i < ALL_FACTION_IDS.length; i++) {
    const otherId = ALL_FACTION_IDS[i];
    if (otherId === factionId) continue;
    const rel = getRelation(state, factionId, otherId);
    if (rel === 'ally') {
      alliedSet.add(otherId);
      alliedMaskScratch[i] = 1;
    } else if (rel === 'war') {
      warSet.add(otherId);
    }
  }

  let ownerArr: Int16Array;
  if (precomputed) {
    ownerArr = precomputed.ownerIdxArr;
  } else {
    ownerArr = ownerIdxScratch;
    for (let i = 0; i < BFS_N; i++) {
      const p = state.provinces[WORLD_PROVINCES[i].id];
      ownerArr[i] = p ? (FACTION_INDEX_BY_ID.get(p.owner) ?? -1) : -1;
    }
  }

  const enqueueIdx = (idx: number) => {
    if (idx < 0 || idx >= BFS_N || supplyVisitedBuf[idx]) return;
    supplyVisitedBuf[idx] = 1;
    supplyQueueBuf[tail++] = idx;
  };

  const ownCap = FACTIONS[factionId]?.capitalId;
  if (ownCap && state.provinces[ownCap]?.owner === factionId) {
    const idx = PROVINCE_INDEX_BY_ID.get(ownCap);
    if (idx !== undefined) enqueueIdx(idx);
  }

  for (const otherId of alliedSet) {
    if (otherId === factionId) continue;
    const allyCap = FACTIONS[otherId]?.capitalId;
    if (!allyCap) continue;
    if (state.provinces[allyCap]?.owner === otherId) {
      const idx = PROVINCE_INDEX_BY_ID.get(allyCap);
      if (idx !== undefined) enqueueIdx(idx);
    }
  }

  // Seed owned Supply Depots & Level 3+ Naval Ports as forward supply hubs across the allied coalition
  if (precomputed) {
    for (const memberId of alliedSet) {
      const hubs = precomputed.hubsByFaction.get(memberId);
      if (hubs) {
        for (let i = 0; i < hubs.length; i++) enqueueIdx(hubs[i]);
      }
    }
    if (tail === 0) {
      const fb = precomputed.fallbackByFaction.get(factionId);
      if (fb !== undefined) enqueueIdx(fb);
    }
  } else {
    let bestFallbackIdx = -1;
    let bestFallbackVp = -1;
    for (let i = 0; i < BFS_N; i++) {
      const oIdx = ownerArr[i];
      if (oIdx < 0 || !alliedMaskScratch[oIdx]) continue;
      const prov = state.provinces[WORLD_PROVINCES[i].id];
      if (!prov) continue;
      if (prov.owner === factionId && prov.vp > bestFallbackVp) {
        bestFallbackVp = prov.vp;
        bestFallbackIdx = i;
      }
      if (prov.supplyDepot || (prov.navalPort ?? 0) >= 3) {
        enqueueIdx(i);
      }
    }
    if (tail === 0 && bestFallbackIdx >= 0) {
      enqueueIdx(bestFallbackIdx);
    }
  }

  // Precompute O(1) fleet blockade power per coastal province index
  let blockadedProvs: Map<number, { friendly: number; hostile: number }> | null = null;
  if (warSet.size > 0 && state.fleets && state.fleets.length > 0) {
    for (const fl of state.fleets) {
      if (fl.vessels <= 0 || fl.hp <= 0) continue;
      const isFriend = alliedSet.has(fl.factionId);
      const isHostileBlockade =
        !isFriend &&
        (fl.mission === 'blockade' || fl.mission === 'intercept') &&
        warSet.has(fl.factionId);
      if (!isFriend && !isHostileBlockade) continue;
      const pIdx = PROVINCE_INDEX_BY_ID.get(fl.provinceId);
      if (pIdx === undefined) continue;
      if (!blockadedProvs) blockadedProvs = new Map();
      let entry = blockadedProvs.get(pIdx);
      if (!entry) {
        entry = { friendly: 0, hostile: 0 };
        blockadedProvs.set(pIdx, entry);
      }
      const pwr = fl.vessels * (fl.hp / Math.max(1, fl.maxHp));
      if (isFriend) entry.friendly += pwr;
      else entry.hostile += pwr;
    }
  }

  let head = 0;
  while (head < tail) {
    const curIdx = supplyQueueBuf[head++];
    const tpl = WORLD_PROVINCES[curIdx];
    const nbs = tpl.neighborIndices;
    for (let k = 0; k < nbs.length; k++) {
      const nextIdx = nbs[k];
      if (supplyVisitedBuf[nextIdx]) continue;
      const oIdx = ownerArr[nextIdx];
      if (oIdx >= 0 && alliedMaskScratch[oIdx]) {
        supplyVisitedBuf[nextIdx] = 1;
        supplyQueueBuf[tail++] = nextIdx;
      }
    }
    const seas = tpl.seaLinkIndices;
    for (let k = 0; k < seas.length; k++) {
      const nextIdx = seas[k];
      if (supplyVisitedBuf[nextIdx]) continue;
      const oIdx = ownerArr[nextIdx];
      if (oIdx < 0 || !alliedMaskScratch[oIdx]) continue;
      if (blockadedProvs) {
        const a = blockadedProvs.get(curIdx);
        const b = blockadedProvs.get(nextIdx);
        const hPwr = (a?.hostile ?? 0) + (b?.hostile ?? 0);
        const fPwr = (a?.friendly ?? 0) + (b?.friendly ?? 0);
        if (hPwr > 0 && hPwr > fPwr * 1.05) continue;
      }
      supplyVisitedBuf[nextIdx] = 1;
      supplyQueueBuf[tail++] = nextIdx;
    }
  }

  // Materialize Set<string> & sparse cleanup in one tight loop
  for (let i = 0; i < tail; i++) {
    const idx = supplyQueueBuf[i];
    supplyVisitedBuf[idx] = 0;
    supplied.add(WORLD_PROVINCES[idx].id);
  }

  return supplied;
}

/**
 * Returns true if a hostile ('war') fleet on Blockade/Intercept mission controls
 * the sea-lane between `fromId` and `toId` without a stronger friendly/allied fleet contesting it.
 */
export function isSeaLaneBlockadedForFaction(
  state: StrategicState,
  factionId: FactionId,
  fromId: string,
  toId: string
): boolean {
  if (!state.fleets || state.fleets.length === 0) return false;
  let hostilePower = 0;
  let friendlyPower = 0;
  for (const fl of state.fleets) {
    if (fl.vessels <= 0 || fl.hp <= 0) continue;
    if (fl.provinceId !== fromId && fl.provinceId !== toId) continue;
    const pwr = fl.vessels * (fl.hp / Math.max(1, fl.maxHp));
    if (fl.factionId === factionId || getRelation(state, factionId, fl.factionId) === 'ally') {
      friendlyPower += pwr;
    } else if (
      getRelation(state, factionId, fl.factionId) === 'war' &&
      (fl.mission === 'blockade' || fl.mission === 'intercept')
    ) {
      hostilePower += pwr;
    }
  }
  return hostilePower > 0 && hostilePower > friendlyPower * 1.05;
}

/**
 * Recomputes supply connectivity for all factions that currently field armies
 * in a SINGLE O(P) typed-array indexing pass + coalition-deduplicated BFS.
 */
export function computeSupplyStatus(state: StrategicState): Map<FactionId, Set<string>> {
  const byFaction = new Map<FactionId, Set<string>>();
  const activeFactions = new Set<FactionId>([state.playerFaction]);
  for (const army of state.armies) {
    activeFactions.add(army.factionId);
  }

  // Single O(P) pass to build Int16Array owner indices + Supply Depots + Lv.3+ Naval Ports
  const hubsByFaction = new Map<FactionId, number[]>();
  const fallbackByFaction = new Map<FactionId, number>();
  const fallbackVpByFaction = new Map<FactionId, number>();
  for (let i = 0; i < BFS_N; i++) {
    const prov = state.provinces[WORLD_PROVINCES[i].id];
    if (!prov) {
      ownerIdxScratch[i] = -1;
      continue;
    }
    const owner = prov.owner;
    ownerIdxScratch[i] = FACTION_INDEX_BY_ID.get(owner) ?? -1;
    const prevVp = fallbackVpByFaction.get(owner) ?? -1;
    if (prov.vp > prevVp) {
      fallbackVpByFaction.set(owner, prov.vp);
      fallbackByFaction.set(owner, i);
    }
    if (prov.supplyDepot || (prov.navalPort ?? 0) >= 3) {
      let arr = hubsByFaction.get(owner);
      if (!arr) {
        arr = [];
        hubsByFaction.set(owner, arr);
      }
      arr.push(i);
    }
  }

  const precomputed = { hubsByFaction, fallbackByFaction, ownerIdxArr: ownerIdxScratch };
  const coalitionCache = new Map<string, Set<string>>();

  for (const fid of activeFactions) {
    const allies: string[] = [fid];
    const wars: string[] = [];
    for (let i = 0; i < ALL_FACTION_IDS.length; i++) {
      const other = ALL_FACTION_IDS[i];
      if (other === fid) continue;
      const rel = getRelation(state, fid, other);
      if (rel === 'ally') allies.push(other);
      else if (rel === 'war') wars.push(other);
    }
    allies.sort();
    wars.sort();
    const sig = `${allies.join(',')}|${wars.join(',')}`;
    let cached = coalitionCache.get(sig);
    if (!cached) {
      cached = computeFactionSupplyMap(state, fid, precomputed);
      coalitionCache.set(sig, cached);
    }
    byFaction.set(fid, cached);
  }
  for (const army of state.armies) {
    const supplied = byFaction.get(army.factionId);
    army.unsupplied = supplied ? !supplied.has(army.provinceId) : false;
  }
  return byFaction;
}

const fastSuppliedOwnerMask = new Uint8Array(BFS_N);

/**
 * Ultra-fast zero-allocation supply check for `tickStrategic()`:
 * Computes supply connectivity across all active coalitions in a single O(P) pass + typed-array BFS
 * with ZERO Set<string> allocations (~1ms for 10,986 provinces), updates `army.unsupplied`,
 * and returns a Uint8Array where `mask[provIndex] === 1` iff the province is supplied for its owner.
 */
function computeSupplyStatusFast(state: StrategicState): Uint8Array {
  fastSuppliedOwnerMask.fill(0);
  const provArr = getFastProvinceArray(state);

  const activeFactions = new Set<FactionId>([state.playerFaction]);
  for (const army of state.armies) {
    activeFactions.add(army.factionId);
  }
  const hasAnyNonCore = { flag: false };

  const hubsByFaction = new Map<FactionId, number[]>();
  const fallbackByFaction = new Map<FactionId, number>();
  const fallbackVpByFaction = new Map<FactionId, number>();
  for (let i = 0; i < BFS_N; i++) {
    const prov = provArr[i];
    if (!prov) {
      ownerIdxScratch[i] = -1;
      continue;
    }
    const owner = prov.owner;
    if (owner !== WORLD_PROVINCES[i].owner) {
      hasAnyNonCore.flag = true;
      activeFactions.add(owner);
    }
    ownerIdxScratch[i] = FACTION_INDEX_BY_ID.get(owner) ?? -1;
    const prevVp = fallbackVpByFaction.get(owner) ?? -1;
    if (prov.vp > prevVp) {
      fallbackVpByFaction.set(owner, prov.vp);
      fallbackByFaction.set(owner, i);
    }
    if (prov.supplyDepot || (prov.navalPort ?? 0) >= 3) {
      let arr = hubsByFaction.get(owner);
      if (!arr) {
        arr = [];
        hubsByFaction.set(owner, arr);
      }
      arr.push(i);
    }
  }

  const seenCoalitions = new Set<string>();
  const hasFleets = Boolean(state.fleets && state.fleets.length > 0);

  for (const fid of activeFactions) {
    alliedMaskScratch.fill(0);
    const allies: string[] = [fid];
    const wars: string[] = [];
    const myFIdx = FACTION_INDEX_BY_ID.get(fid);
    if (myFIdx !== undefined) alliedMaskScratch[myFIdx] = 1;
    for (let i = 0; i < ALL_FACTION_IDS.length; i++) {
      const other = ALL_FACTION_IDS[i];
      if (other === fid) continue;
      const rel = getRelation(state, fid, other);
      if (rel === 'ally') {
        allies.push(other);
        alliedMaskScratch[i] = 1;
      } else if (rel === 'war') {
        wars.push(other);
      }
    }
    allies.sort();
    wars.sort();
    const sig = `${allies.join(',')}|${wars.join(',')}`;
    if (seenCoalitions.has(sig)) continue;
    seenCoalitions.add(sig);

    let tail = 0;
    const enqueueIdx = (idx: number) => {
      if (idx < 0 || idx >= BFS_N || supplyVisitedBuf[idx]) return;
      supplyVisitedBuf[idx] = 1;
      supplyQueueBuf[tail++] = idx;
    };

    for (let m = 0; m < allies.length; m++) {
      const mf = allies[m];
      const cap = FACTIONS[mf]?.capitalId;
      if (cap && state.provinces[cap]?.owner === mf) {
        const idx = PROVINCE_INDEX_BY_ID.get(cap);
        if (idx !== undefined) enqueueIdx(idx);
      }
      const hubs = hubsByFaction.get(mf);
      if (hubs) {
        for (let h = 0; h < hubs.length; h++) enqueueIdx(hubs[h]);
      }
    }
    if (tail === 0) {
      const fb = fallbackByFaction.get(fid);
      if (fb !== undefined) enqueueIdx(fb);
    }

    let blockadedProvs: Map<number, { friendly: number; hostile: number }> | null = null;
    if (wars.length > 0 && hasFleets && state.fleets) {
      const warSet = new Set(wars);
      for (const fl of state.fleets) {
        if (fl.vessels <= 0 || fl.hp <= 0) continue;
        const fIdx = FACTION_INDEX_BY_ID.get(fl.factionId);
        const isFriend = fIdx !== undefined && alliedMaskScratch[fIdx] === 1;
        const isHostileBlockade =
          !isFriend &&
          (fl.mission === 'blockade' || fl.mission === 'intercept') &&
          warSet.has(fl.factionId);
        if (!isFriend && !isHostileBlockade) continue;
        const pIdx = PROVINCE_INDEX_BY_ID.get(fl.provinceId);
        if (pIdx === undefined) continue;
        if (!blockadedProvs) blockadedProvs = new Map();
        let entry = blockadedProvs.get(pIdx);
        if (!entry) {
          entry = { friendly: 0, hostile: 0 };
          blockadedProvs.set(pIdx, entry);
        }
        const pwr = fl.vessels * (fl.hp / Math.max(1, fl.maxHp));
        if (isFriend) entry.friendly += pwr;
        else entry.hostile += pwr;
      }
    }

    let head = 0;
    while (head < tail) {
      const curIdx = supplyQueueBuf[head++];
      const tpl = WORLD_PROVINCES[curIdx];
      const nbs = tpl.neighborIndices;
      for (let k = 0; k < nbs.length; k++) {
        const nextIdx = nbs[k];
        if (supplyVisitedBuf[nextIdx]) continue;
        const oIdx = ownerIdxScratch[nextIdx];
        if (oIdx >= 0 && alliedMaskScratch[oIdx]) {
          supplyVisitedBuf[nextIdx] = 1;
          supplyQueueBuf[tail++] = nextIdx;
        }
      }
      const seas = tpl.seaLinkIndices;
      for (let k = 0; k < seas.length; k++) {
        const nextIdx = seas[k];
        if (supplyVisitedBuf[nextIdx]) continue;
        const oIdx = ownerIdxScratch[nextIdx];
        if (oIdx < 0 || !alliedMaskScratch[oIdx]) continue;
        if (blockadedProvs) {
          const a = blockadedProvs.get(curIdx);
          const b = blockadedProvs.get(nextIdx);
          const hPwr = (a?.hostile ?? 0) + (b?.hostile ?? 0);
          const fPwr = (a?.friendly ?? 0) + (b?.friendly ?? 0);
          if (hPwr > 0 && hPwr > fPwr * 1.05) continue;
        }
        supplyVisitedBuf[nextIdx] = 1;
        supplyQueueBuf[tail++] = nextIdx;
      }
    }

    for (let i = 0; i < tail; i++) {
      const idx = supplyQueueBuf[i];
      supplyVisitedBuf[idx] = 0;
      fastSuppliedOwnerMask[idx] = 1;
    }
  }

  for (const army of state.armies) {
    const pIdx = PROVINCE_INDEX_BY_ID.get(army.provinceId);
    if (pIdx === undefined) {
      army.unsupplied = false;
      continue;
    }
    const prov = state.provinces[army.provinceId];
    if (prov && (prov.owner === army.factionId || getRelation(state, army.factionId, prov.owner) === 'ally')) {
      army.unsupplied = fastSuppliedOwnerMask[pIdx] === 0;
    } else {
      army.unsupplied = true;
    }
  }

  void hasAnyNonCore;
  return fastSuppliedOwnerMask;
}

/**
 * Fast numeric multi-hop BFS pathfinder for army marches across 10,986 provinces.
 * Intermediate provinces must be owned by factionId or an ally;
 * destination province may also be hostile ('war'), never 'neutral'.
 * Respects active Demilitarized Zones (DMZ) in peacetime & sea-lane blockades.
 */
export function findArmyPath(
  state: StrategicState,
  factionId: FactionId,
  fromId: string,
  toId: string,
  maxHops = 45
): string[] | null {
  if (fromId === toId) return null;
  const destProv = state.provinces[toId];
  if (!destProv) return null;
  const destRel = getRelation(state, factionId, destProv.owner);
  if (destProv.owner !== factionId && destRel === 'neutral') return null;

  const fromIdx = PROVINCE_INDEX_BY_ID.get(fromId);
  const toIdx = PROVINCE_INDEX_BY_ID.get(toId);
  if (fromIdx === undefined || toIdx === undefined) return null;

  // Enforce Peace Treaty Demilitarized Zone (DMZ) against peacetime own-troop entry
  const destTpl = WORLD_PROVINCES[toIdx];
  if (destProv.owner === factionId && isStateDemilitarized(state, destTpl.stateId)) {
    return null;
  }

  const fromTpl = WORLD_PROVINCES[fromIdx];
  // Fast 1-hop check (respecting sea-lane blockades)
  if (fromTpl.neighborIndices.includes(toIdx)) {
    return [toId];
  }
  if (fromTpl.seaLinkIndices.includes(toIdx) && !isSeaLaneBlockadedForFaction(state, factionId, fromId, toId)) {
    return [toId];
  }

  // Track touched indices so we clear only visited entries instead of zeroing 11k bytes every call
  const touched: number[] = [fromIdx];
  pathVisitedBuf[fromIdx] = 1;
  pathDepthBuf[fromIdx] = 0;
  let head = 0;
  let tail = 0;
  pathQueueBuf[tail++] = fromIdx;

  let result: string[] | null = null;

  const tryNext = (curIdx: number, curDepth: number, nextIdx: number, isSea: boolean): boolean => {
    if (pathVisitedBuf[nextIdx]) return false;
    const nextTpl = WORLD_PROVINCES[nextIdx];
    const np = state.provinces[nextTpl.id];
    if (!np) return false;
    if (isSea && isSeaLaneBlockadedForFaction(state, factionId, WORLD_PROVINCES[curIdx].id, nextTpl.id)) {
      return false;
    }

    if (nextIdx === toIdx) {
      const path: string[] = [toId];
      let step = curIdx;
      while (step !== fromIdx) {
        path.push(WORLD_PROVINCES[step].id);
        step = pathParentBuf[step];
      }
      path.reverse();
      result = path;
      return true;
    }

    const rel = getRelation(state, factionId, np.owner);
    if (np.owner === factionId || rel === 'ally') {
      if (np.owner === factionId && isStateDemilitarized(state, nextTpl.stateId)) {
        return false;
      }
      pathVisitedBuf[nextIdx] = 1;
      pathParentBuf[nextIdx] = curIdx;
      pathDepthBuf[nextIdx] = curDepth + 1;
      pathQueueBuf[tail++] = nextIdx;
      touched.push(nextIdx);
    }
    return false;
  };

  while (head < tail && !result) {
    const curIdx = pathQueueBuf[head++];
    const curDepth = pathDepthBuf[curIdx];
    if (curDepth >= maxHops) continue;

    const tpl = WORLD_PROVINCES[curIdx];
    const landLinks = tpl.neighborIndices;
    for (let k = 0; k < landLinks.length; k++) {
      if (tryNext(curIdx, curDepth, landLinks[k], false)) break;
    }
    if (result) break;
    const seaLinks = tpl.seaLinkIndices;
    for (let k = 0; k < seaLinks.length; k++) {
      if (tryNext(curIdx, curDepth, seaLinks[k], true)) break;
    }
  }

  for (let i = 0; i < touched.length; i++) {
    pathVisitedBuf[touched[i]] = 0;
  }

  return result;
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
    commandGroupId: null,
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

  syncArmyBrigadesFromDivisions(army);
  syncArmyBrigadesFromDivisions(split);
  state.armies.push(split);
  ensureFactionCommandStructure(state, army.factionId);
  return split;
}

export function mergeArmies(
  state: StrategicState,
  primaryArmyId: string,
  secondaryArmyId?: string
): boolean {
  const primary = state.armies.find((a) => a.id === primaryArmyId);
  if (!primary) return false;
  const pBrig = ensureArmyBrigades(primary);
  let pTotal = getArmyTotalBrigades(primary);
  if (pTotal >= MAX_BRIGADES_PER_ARMY) return false;

  const candidates = state.armies.filter(
    (a) =>
      a.id !== primary.id &&
      a.factionId === primary.factionId &&
      a.provinceId === primary.provinceId &&
      (secondaryArmyId ? a.id === secondaryArmyId : true)
  );
  if (candidates.length === 0) return false;

  let totalWeight = Math.max(1, pTotal);
  let moraleSum = primary.morale * totalWeight;
  let vetSum = (primary.veterancy ?? 0) * totalWeight;

  const removeIds = new Set<string>();
  let mergedAny = false;

  for (const other of candidates) {
    const capacity = MAX_BRIGADES_PER_ARMY - pTotal;
    if (capacity <= 0) break;
    const oBrig = ensureArmyBrigades(other);
    const oTotal = getArmyTotalBrigades(other);
    if (oTotal <= 0) {
      removeIds.add(other.id);
      continue;
    }

    if (oTotal <= capacity) {
      pBrig.infantry += oBrig.infantry;
      pBrig.armor += oBrig.armor;
      pBrig.artillery += oBrig.artillery;
      pBrig.airSupport += oBrig.airSupport;
      pTotal += oTotal;
      moraleSum += other.morale * oTotal;
      vetSum += (other.veterancy ?? 0) * oTotal;
      totalWeight += oTotal;
      removeIds.add(other.id);
      mergedAny = true;
    } else {
      // Partial transfer up to 24-division (72-brigade) Army cap
      let remaining = capacity;
      let moved = 0;
      const branches: Array<keyof BrigadePool> = ['infantry', 'armor', 'artillery', 'airSupport'];
      for (const br of branches) {
        if (remaining <= 0) break;
        const take = Math.min(oBrig[br], remaining);
        if (take > 0) {
          pBrig[br] += take;
          oBrig[br] -= take;
          remaining -= take;
          moved += take;
        }
      }
      if (moved > 0) {
        pTotal += moved;
        moraleSum += other.morale * moved;
        vetSum += (other.veterancy ?? 0) * moved;
        totalWeight += moved;
        syncArmyDivisionsFromBrigades(other);
        if (!isArmyAlive(other)) removeIds.add(other.id);
        mergedAny = true;
      }
    }
  }

  if (!mergedAny) return false;
  syncArmyDivisionsFromBrigades(primary);
  primary.morale = Math.min(100, Math.round(moraleSum / Math.max(1, totalWeight)));
  primary.veterancy = Math.min(3, Math.round((vetSum / Math.max(1, totalWeight)) * 10) / 10);
  if (removeIds.size > 0) {
    state.armies = state.armies.filter((a) => !removeIds.has(a.id));
    if (state.commandGroups) {
      for (const g of state.commandGroups) {
        g.armyIds = g.armyIds.filter((id) => !removeIds.has(id));
      }
    }
  }
  return true;
}

export function reinforceArmy(state: StrategicState, armyId: string): boolean {
  const army = state.armies.find((a) => a.id === armyId);
  if (!army || army.unsupplied) return false;
  const prov = state.provinces[army.provinceId];
  const fac = state.factions[army.factionId];
  if (!prov || !fac) return false;
  if ((fac.deficitDays ?? 0) >= 5) return false;
  if (getArmyTotalBrigades(army) + BRIGADES_PER_DIVISION > MAX_BRIGADES_PER_ARMY) return false;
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
  const b = ensureArmyBrigades(army);
  b.infantry += BRIGADES_PER_DIVISION;
  syncArmyDivisionsFromBrigades(army);
  army.morale = Math.min(100, army.morale + 25);
  return true;
}

/**
 * HOI4-style State-level construction:
 * Civilian Factories, Military Factories, Infrastructure (1..5), Airbases (0..5),
 * State Anti-Air Batteries (0..5), and Synthetic Fuel Refineries (0..3).
 */
export function buildInState(
  state: StrategicState,
  factionId: FactionId,
  stateId: string,
  kind: StateBuildingKind
): boolean {
  const statesMap = ensureStatesInitialized(state);
  const st = statesMap[stateId];
  const stTpl = STATE_BY_ID.get(stateId);
  const fac = state.factions[factionId];
  if (!st || !stTpl || !fac) return false;
  if (st.controller !== factionId) return false;

  const spec = STATE_BUILD_COSTS[kind];
  if (!spec || fac.resources.industry < spec.ic) return false;

  if (spec.usesSlot) {
    const slotInfo = getStateBuildingSlotInfo(state, stateId);
    if (slotInfo.free <= 0) return false;
  }

  switch (kind) {
    case 'civ_factory':
      if (st.civFactories >= spec.max) return false;
      fac.resources.industry -= spec.ic;
      st.civFactories += 1;
      break;
    case 'mil_factory':
      if (st.milFactories >= spec.max) return false;
      fac.resources.industry -= spec.ic;
      st.milFactories += 1;
      break;
    case 'infrastructure':
      if (st.infrastructure >= spec.max) return false;
      fac.resources.industry -= spec.ic;
      st.infrastructure += 1;
      break;
    case 'airbase': {
      if (st.airbaseLevel >= spec.max) return false;
      fac.resources.industry -= spec.ic;
      st.airbaseLevel += 1;
      // Ensure at least one owned hub province in this state exposes hasAirbase for Air Wings
      const capId = stTpl.capitalProvinceId;
      if (capId && state.provinces[capId]?.owner === factionId) {
        state.provinces[capId].hasAirbase = true;
      } else {
        for (let i = 0; i < stTpl.provinceIds.length; i++) {
          const p = state.provinces[stTpl.provinceIds[i]];
          if (p && p.owner === factionId) {
            p.hasAirbase = true;
            break;
          }
        }
      }
      break;
    }
    case 'anti_air':
      if (st.antiAir >= spec.max) return false;
      fac.resources.industry -= spec.ic;
      st.antiAir += 1;
      break;
    case 'fuel_refinery':
      if (st.fuelRefinery >= spec.max) return false;
      fac.resources.industry -= spec.ic;
      st.fuelRefinery += 1;
      break;
    default:
      return false;
  }

  return true;
}

/**
 * Province-level tactical construction:
 * Forts (0..5), Coastal Naval Ports (0..5), and Supply Depots (0..1).
 * Legacy `'factory'` and `'airbase'` calls delegate cleanly to parent State construction.
 */
export function buildInProvince(
  state: StrategicState,
  factionId: FactionId,
  provinceId: string,
  kind: ProvinceBuildingKind | 'factory' | 'airbase'
): boolean {
  const prov = state.provinces[provinceId];
  const fac = state.factions[factionId];
  if (!prov || !fac || prov.owner !== factionId) return false;

  if (kind === 'fort') {
    const cost = PROVINCE_BUILD_COSTS.fort;
    if (fac.resources.industry < cost.ic || prov.forts >= cost.max) return false;
    fac.resources.industry -= cost.ic;
    prov.forts += 1;
    return true;
  }
  if (kind === 'naval_port') {
    if (!isCoastalProvince(provinceId)) return false;
    const cost = PROVINCE_BUILD_COSTS.naval_port;
    const cur = prov.navalPort ?? 0;
    if (fac.resources.industry < cost.ic || cur >= cost.max) return false;
    fac.resources.industry -= cost.ic;
    prov.navalPort = cur + 1;
    if (prov.navalPort >= 3) {
      computeSupplyStatusFast(state);
    }
    return true;
  }
  if (kind === 'supply_depot') {
    const cost = PROVINCE_BUILD_COSTS.supply_depot;
    if (fac.resources.industry < cost.ic || prov.supplyDepot) return false;
    fac.resources.industry -= cost.ic;
    prov.supplyDepot = true;
    computeSupplyStatusFast(state);
    return true;
  }
  // Backwards-compatible shims redirecting to State-level factories & airbases
  if (kind === 'factory') {
    const stId = prov.stateId ?? PROVINCE_BY_ID.get(provinceId)?.stateId;
    if (stId && buildInState(state, factionId, stId, 'civ_factory')) {
      prov.factories = Math.min(BUILD_COSTS.factory.max, prov.factories + 1);
      return true;
    }
    if (fac.resources.industry < BUILD_COSTS.factory.ic || prov.factories >= BUILD_COSTS.factory.max) return false;
    fac.resources.industry -= BUILD_COSTS.factory.ic;
    prov.factories += 1;
    return true;
  }
  if (kind === 'airbase') {
    const stId = prov.stateId ?? PROVINCE_BY_ID.get(provinceId)?.stateId;
    if (stId && buildInState(state, factionId, stId, 'airbase')) {
      prov.hasAirbase = true;
      return true;
    }
    if (fac.resources.industry < BUILD_COSTS.airbase.ic || prov.hasAirbase) return false;
    fac.resources.industry -= BUILD_COSTS.airbase.ic;
    prov.hasAirbase = true;
    return true;
  }
  return false;
}

/**
 * Recruits a single Brigade (1/3 Division; 3 Brigades auto-form 1 Division).
 * Independent brigades are allowed when total < 3; respects 24-Div/72-Brigade Army cap.
 */
export function recruitBrigade(
  state: StrategicState,
  factionId: FactionId,
  provinceId: string,
  template: 'infantry' | 'armor' | 'artillery'
): boolean {
  const prov = state.provinces[provinceId];
  const fac = state.factions[factionId];
  if (!prov || !fac || prov.owner !== factionId) return false;
  if ((fac.deficitDays ?? 0) >= 5) return false;

  const costs = BRIGADE_RECRUIT_COSTS[template];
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
    (a) =>
      a.factionId === factionId &&
      a.provinceId === provinceId &&
      !a.targetProvinceId &&
      getArmyTotalBrigades(a) + 1 <= MAX_BRIGADES_PER_ARMY
  );

  if (existing) {
    const b = ensureArmyBrigades(existing);
    b[template] += 1;
    syncArmyDivisionsFromBrigades(existing);
  } else {
    const brigades: BrigadePool = {
      infantry: template === 'infantry' ? 1 : 0,
      armor: template === 'armor' ? 1 : 0,
      artillery: template === 'artillery' ? 1 : 0,
      airSupport: 0,
    };
    const newArmy: ArmyGroup = {
      id: `army_${state.nextId++}`,
      name: `${FACTIONS[factionId]?.shortName.en ?? factionId} Brigade #${state.nextId}`,
      factionId,
      provinceId,
      targetProvinceId: null,
      path: [],
      moveProgress: 0,
      infantry: 0,
      armor: 0,
      artillery: 0,
      airSupport: 0,
      brigades,
      morale: 100,
      unsupplied: false,
      veterancy: 0,
      commandGroupId: null,
    };
    syncArmyDivisionsFromBrigades(newArmy);
    state.armies.push(newArmy);
    ensureFactionCommandStructure(state, factionId);
  }
  return true;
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
  if ((fac.deficitDays ?? 0) >= 5) return false;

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

  const addInf = template === 'infantry' ? 2 : 0;
  const addArm = template === 'armor' ? 1 : 0;
  const addArt = template === 'artillery' ? 1 : 0;
  const addBrigades = (addInf + addArm + addArt) * BRIGADES_PER_DIVISION;

  const existing = state.armies.find(
    (a) =>
      a.factionId === factionId &&
      a.provinceId === provinceId &&
      !a.targetProvinceId &&
      getArmyTotalBrigades(a) + addBrigades <= MAX_BRIGADES_PER_ARMY
  );
  if (existing) {
    const b = ensureArmyBrigades(existing);
    b.infantry += addInf * BRIGADES_PER_DIVISION;
    b.armor += addArm * BRIGADES_PER_DIVISION;
    b.artillery += addArt * BRIGADES_PER_DIVISION;
    syncArmyDivisionsFromBrigades(existing);
  } else {
    const inf = template === 'infantry' ? 2 : 1;
    const arm = template === 'armor' ? 1 : 0;
    const art = template === 'artillery' ? 1 : 0;
    const air = prov.hasAirbase ? 1 : 0;
    const newArmy: ArmyGroup = {
      id: `army_${state.nextId++}`,
      name: `${FACTIONS[factionId]?.shortName.en ?? factionId} Corps #${state.nextId}`,
      factionId,
      provinceId,
      targetProvinceId: null,
      path: [],
      moveProgress: 0,
      infantry: inf,
      armor: arm,
      artillery: art,
      airSupport: air,
      brigades: {
        infantry: inf * BRIGADES_PER_DIVISION,
        armor: arm * BRIGADES_PER_DIVISION,
        artillery: art * BRIGADES_PER_DIVISION,
        airSupport: air * BRIGADES_PER_DIVISION,
      },
      morale: 100,
      unsupplied: false,
      veterancy: 0,
      commandGroupId: null,
    };
    state.armies.push(newArmy);
    ensureFactionCommandStructure(state, factionId);
  }
  return true;
}

// ---------------------------------------------------------------------------
// 4-Tier OOB Command Army Groups & Strategic Theaters
// ---------------------------------------------------------------------------

export function createCommandArmyGroup(
  state: StrategicState,
  factionId: FactionId,
  name?: string,
  theaterId?: string | null
): CommandArmyGroup {
  if (!state.commandGroups) state.commandGroups = [];
  const existing = state.commandGroups.filter((g) => g.factionId === factionId);
  const idx = existing.length;
  const color = ARMY_GROUP_COLORS[idx % ARMY_GROUP_COLORS.length];
  const group: CommandArmyGroup = {
    id: `ag_${factionId}_${state.nextId++}`,
    name: name ?? `${FACTIONS[factionId]?.shortName.en ?? factionId} Army Group ${idx + 1}`,
    factionId,
    color,
    armyIds: [],
    theaterId: theaterId ?? null,
  };
  state.commandGroups.push(group);
  return group;
}

export function assignArmyToGroup(
  state: StrategicState,
  armyId: string,
  groupId: string
): boolean {
  const army = state.armies.find((a) => a.id === armyId);
  const group = state.commandGroups?.find((g) => g.id === groupId);
  if (!army || !group || army.factionId !== group.factionId) return false;
  if (group.armyIds.includes(armyId)) {
    army.commandGroupId = groupId;
    return true;
  }
  if (group.armyIds.length >= MAX_ARMIES_PER_GROUP) return false;

  // Remove from previous Command Army Group
  if (state.commandGroups) {
    for (const g of state.commandGroups) {
      if (g.id !== groupId) {
        g.armyIds = g.armyIds.filter((id) => id !== armyId);
      }
    }
  }
  group.armyIds.push(armyId);
  army.commandGroupId = groupId;
  return true;
}

export function createOrUpdateTheater(
  state: StrategicState,
  factionId: FactionId,
  config: {
    id?: string;
    name?: { en: string; th: string };
    stance?: TheaterStance;
    targetFactionId?: FactionId | null;
    autoAssign?: boolean;
    priorityProvinceIds?: string[];
  }
): StrategicTheater {
  if (!state.theaters) state.theaters = [];
  if (config.id) {
    const existing = state.theaters.find((t) => t.id === config.id && t.factionId === factionId);
    if (existing) {
      if (config.name) existing.name = config.name;
      if (config.stance) existing.stance = config.stance;
      if (config.targetFactionId !== undefined) existing.targetFactionId = config.targetFactionId;
      if (config.autoAssign !== undefined) existing.autoAssign = config.autoAssign;
      if (config.priorityProvinceIds) existing.priorityProvinceIds = [...config.priorityProvinceIds];
      return existing;
    }
  }

  const count = state.theaters.filter((t) => t.factionId === factionId).length;
  const theater: StrategicTheater = {
    id: config.id ?? `th_${factionId}_${state.nextId++}`,
    name: config.name ?? {
      en: count === 0 ? 'Home Defense Theater' : `Operational Front ${count + 1}`,
      th: count === 0 ? 'แนวรบป้องกันมาตุภูมิ' : `แนวรบยุทธการที่ ${count + 1}`,
    },
    factionId,
    stance: config.stance ?? (count === 0 ? 'defend' : 'advance'),
    targetFactionId: config.targetFactionId ?? null,
    autoAssign: config.autoAssign ?? (factionId !== state.playerFaction),
    priorityProvinceIds: config.priorityProvinceIds ? [...config.priorityProvinceIds] : [],
  };
  state.theaters.push(theater);
  return theater;
}

export function assignGroupToTheater(
  state: StrategicState,
  groupId: string,
  theaterId: string | null
): boolean {
  const group = state.commandGroups?.find((g) => g.id === groupId);
  if (!group) return false;
  if (theaterId !== null) {
    const theater = state.theaters?.find((t) => t.id === theaterId && t.factionId === group.factionId);
    if (!theater) return false;
  }
  group.theaterId = theaterId;
  return true;
}

/**
 * Ensures a faction has at least one Strategic Theater and Command Army Group,
 * prunes stale army IDs, and assigns every orphan army into a legal <=5-Army Group.
 */
export function ensureFactionCommandStructure(
  state: StrategicState,
  factionId: FactionId
): void {
  if (!state.commandGroups) state.commandGroups = [];
  if (!state.theaters) state.theaters = [];

  const factionArmies = state.armies.filter((a) => a.factionId === factionId);
  const aliveIds = new Set(factionArmies.map((a) => a.id));

  let theaters = state.theaters.filter((t) => t.factionId === factionId);
  if (theaters.length === 0) {
    const homeCap = FACTIONS[factionId]?.capitalId;
    const isAi = factionId !== state.playerFaction;
    const defTheater = createOrUpdateTheater(state, factionId, {
      name: { en: 'Home & Frontier Theater', th: 'แนวรบป้องกันและชายแดน' },
      stance: isAi ? 'advance' : 'defend',
      autoAssign: isAi,
      priorityProvinceIds: homeCap ? [homeCap] : [],
    });
    theaters = [defTheater];
  }
  const defaultTheaterId = theaters[0].id;

  const groups = state.commandGroups.filter((g) => g.factionId === factionId);
  for (const g of groups) {
    g.armyIds = g.armyIds.filter((id) => aliveIds.has(id)).slice(0, MAX_ARMIES_PER_GROUP);
    if (!g.theaterId || !theaters.some((t) => t.id === g.theaterId)) {
      g.theaterId = defaultTheaterId;
    }
  }

  // Deduplicate armyIds across groups
  const assignedIds = new Set<string>();
  for (const g of groups) {
    g.armyIds = g.armyIds.filter((id) => {
      if (assignedIds.has(id)) return false;
      assignedIds.add(id);
      return true;
    });
  }

  for (const army of factionArmies) {
    if (assignedIds.has(army.id)) {
      const ownerGroup = groups.find((g) => g.armyIds.includes(army.id));
      army.commandGroupId = ownerGroup?.id ?? null;
      continue;
    }
    let targetGroup = groups.find((g) => g.armyIds.length < MAX_ARMIES_PER_GROUP);
    if (!targetGroup) {
      targetGroup = createCommandArmyGroup(state, factionId, undefined, defaultTheaterId);
      groups.push(targetGroup);
    }
    targetGroup.armyIds.push(army.id);
    army.commandGroupId = targetGroup.id;
    assignedIds.add(army.id);
  }
}

/**
 * Consolidates all idle armies of `factionId` sharing the same province up to
 * MAX_DIVISIONS_PER_ARMY (24 divisions / 72 brigades) to prevent stack clutter.
 */
export function consolidateProvinceArmies(
  state: StrategicState,
  factionId: FactionId
): number {
  const byProv = new Map<string, ArmyGroup[]>();
  for (const army of state.armies) {
    if (army.factionId !== factionId || army.targetProvinceId) continue;
    const list = byProv.get(army.provinceId);
    if (list) list.push(army);
    else byProv.set(army.provinceId, [army]);
  }

  let merges = 0;
  for (const list of byProv.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => getArmyTotalBrigades(b) - getArmyTotalBrigades(a));
    for (let i = 0; i < list.length; i++) {
      const primary = list[i];
      if (!state.armies.includes(primary)) continue;
      if (getArmyTotalBrigades(primary) >= MAX_BRIGADES_PER_ARMY) continue;
      for (let j = i + 1; j < list.length; j++) {
        const other = list[j];
        if (!state.armies.includes(other)) continue;
        if (mergeArmies(state, primary.id, other.id)) {
          merges++;
          if (getArmyTotalBrigades(primary) >= MAX_BRIGADES_PER_ARMY) break;
        }
      }
    }
  }
  return merges;
}

/**
 * Disbands `brigadeCount` surplus brigades from a faction's idle/largest armies,
 * returning reserve manpower to the national pool to relieve upkeep bankruptcy.
 */
export function demobilizeSurplusBrigades(
  state: StrategicState,
  factionId: FactionId,
  brigadeCount = 3,
  silent = false
): number {
  const fac = state.factions[factionId];
  if (!fac) return 0;
  const factionArmies = state.armies
    .filter((a) => a.factionId === factionId)
    .sort((a, b) => {
      // Prefer idle armies, then largest armies
      const aIdle = a.targetProvinceId ? 0 : 1;
      const bIdle = b.targetProvinceId ? 0 : 1;
      if (aIdle !== bIdle) return bIdle - aIdle;
      return getArmyTotalBrigades(b) - getArmyTotalBrigades(a);
    });

  // Never demobilize a faction down to zero total military
  let totalBrigades = factionArmies.reduce((s, a) => s + getArmyTotalBrigades(a), 0);
  if (totalBrigades <= BRIGADES_PER_DIVISION) return 0;

  let remaining = Math.min(brigadeCount, totalBrigades - BRIGADES_PER_DIVISION);
  let removed = 0;
  const removeArmyIds = new Set<string>();

  for (const army of factionArmies) {
    if (remaining <= 0) break;
    const b = ensureArmyBrigades(army);
    const branches: Array<keyof BrigadePool> = ['airSupport', 'armor', 'artillery', 'infantry'];
    for (const br of branches) {
      if (remaining <= 0) break;
      const maxTake = Math.min(b[br], remaining);
      if (maxTake <= 0) continue;
      b[br] -= maxTake;
      remaining -= maxTake;
      removed += maxTake;
      totalBrigades -= maxTake;
    }
    syncArmyDivisionsFromBrigades(army);
    if (!isArmyAlive(army)) {
      removeArmyIds.add(army.id);
    }
  }

  if (removeArmyIds.size > 0) {
    state.armies = state.armies.filter((a) => !removeArmyIds.has(a.id));
    if (state.commandGroups) {
      for (const g of state.commandGroups) {
        g.armyIds = g.armyIds.filter((id) => !removeArmyIds.has(id));
      }
    }
  }

  if (removed > 0) {
    const mpRefund = Math.round(removed * 12);
    fac.resources.manpower = Math.min(9999, fac.resources.manpower + mpRefund);
    if (!silent && (factionId === state.playerFaction || FACTIONS[factionId]?.tier === 'great_power')) {
      const divsText = Math.max(1, Math.round((removed / BRIGADES_PER_DIVISION) * 10) / 10);
      state.newsLog.unshift({
        id: `news_${state.nextId++}`,
        day: Math.floor(state.day),
        textEn: `Upkeep austerity: ${FACTIONS[factionId]?.shortName.en ?? factionId} demobilized ${divsText} div (${removed} brigades) into Manpower reserves (+${mpRefund} MP).`,
        textTh: `มาตรการรัดเข็มขัดงบทหาร: ${FACTIONS[factionId]?.shortName.th ?? factionId} ปลดประจำการ ${divsText} กองพล (${removed} กองพลน้อย) คืนสู่กำลังพลสำรอง (+${mpRefund} MP)`,
        type: 'economy',
      });
    }
  }

  return removed;
}

export interface TheaterPrecomputedIndex {
  ownedProvs: ProvinceState[];
  warBorderProvs: ProvinceState[];
  armiesByProvince: Map<string, ArmyGroup[]>;
}

/**
 * Strategic Theater Auto-Assignment Staff Engine.
 * Executes orders for any Command Army Group attached to an `autoAssign: true` Theater.
 */
export function autoAssignTheaters(
  state: StrategicState,
  factionId: FactionId,
  precomputed?: TheaterPrecomputedIndex
): number {
  ensureFactionCommandStructure(state, factionId);
  const theaters = (state.theaters ?? []).filter(
    (t) => t.factionId === factionId && t.autoAssign
  );
  if (theaters.length === 0) return 0;

  const groups = (state.commandGroups ?? []).filter((g) => g.factionId === factionId);
  if (groups.length === 0) return 0;

  // Check quickly if any idle army actually belongs to an autoAssign theater before scanning provinces!
  const autoTheaterIds = new Set(theaters.map((t) => t.id));
  const candidateArmyIds = new Set<string>();
  for (const g of groups) {
    if (g.theaterId && autoTheaterIds.has(g.theaterId)) {
      for (const aid of g.armyIds) candidateArmyIds.add(aid);
    }
  }
  const armyById = new Map<string, ArmyGroup>();
  let hasIdleArmy = false;
  for (const a of state.armies) {
    if (a.factionId === factionId && candidateArmyIds.has(a.id)) {
      armyById.set(a.id, a);
      if (!a.targetProvinceId) hasIdleArmy = true;
    }
  }
  if (!hasIdleArmy) return 0;

  const ownedProvs: ProvinceState[] = precomputed?.ownedProvs ?? [];
  const warBorderProvs: ProvinceState[] = precomputed?.warBorderProvs ?? [];
  const foreignBorderProvs: ProvinceState[] = [];
  const enemyByProv = new Map<string, FactionId[]>();
  let atWar = warBorderProvs.length > 0;

  if (!precomputed) {
    for (const prov of Object.values(state.provinces)) {
      if (prov.owner !== factionId) continue;
      ownedProvs.push(prov);
      const tpl = PROVINCE_BY_ID.get(prov.id);
      if (!tpl) continue;
      let touchesWar = false;
      let touchesForeign = false;
      const enemies: FactionId[] = [];
      for (const nbId of [...tpl.neighbors, ...tpl.seaLinks]) {
        const nb = state.provinces[nbId];
        if (!nb || nb.owner === factionId) continue;
        const rel = getRelation(state, factionId, nb.owner);
        if (rel === 'war') {
          touchesWar = true;
          atWar = true;
          enemies.push(nb.owner);
        } else if (rel !== 'ally') {
          touchesForeign = true;
        }
      }
      if (touchesWar) {
        warBorderProvs.push(prov);
        enemyByProv.set(prov.id, enemies);
      } else if (touchesForeign) {
        foreignBorderProvs.push(prov);
      }
    }
  } else {
    // Only scan war borders when precomputed (fast O(ownedProvs.length))
    for (const prov of warBorderProvs) {
      const tpl = PROVINCE_BY_ID.get(prov.id);
      if (!tpl) continue;
      const enemies: FactionId[] = [];
      for (const nbId of [...tpl.neighbors, ...tpl.seaLinks]) {
        const nb = state.provinces[nbId];
        if (nb && nb.owner !== factionId && getRelation(state, factionId, nb.owner) === 'war') {
          enemies.push(nb.owner);
        }
      }
      enemyByProv.set(prov.id, enemies);
    }
    if (!atWar) {
      for (const prov of ownedProvs) {
        const tpl = PROVINCE_BY_ID.get(prov.id);
        if (!tpl) continue;
        if (tpl.neighbors.some((nid) => {
          const nb = state.provinces[nid];
          return nb && nb.owner !== factionId && getRelation(state, factionId, nb.owner) !== 'ally';
        })) {
          foreignBorderProvs.push(prov);
          if (foreignBorderProvs.length >= 12) break;
        }
      }
    }
  }

  if (ownedProvs.length === 0) return 0;
  const capId = FACTIONS[factionId]?.capitalId;
  const homeHubs = ownedProvs
    .slice()
    .sort((a, b) => (b.id === capId ? 100 : 0) + b.vp * 3 + b.factories - ((a.id === capId ? 100 : 0) + a.vp * 3 + a.factories))
    .slice(0, 6);

  // Build quick lookup of friendly/enemy garrison count per relevant province
  const friendlyDivsByProv = new Map<string, number>();
  const enemyDivsByProv = new Map<string, number>();
  const armySource = precomputed ? precomputed.armiesByProvince : null;
  if (armySource) {
    for (const [pid, list] of armySource.entries()) {
      for (const a of list) {
        const divs = getArmyTotalBrigades(a) / BRIGADES_PER_DIVISION;
        if (a.factionId === factionId) {
          friendlyDivsByProv.set(pid, (friendlyDivsByProv.get(pid) ?? 0) + divs);
        } else if (atWar && getRelation(state, factionId, a.factionId) === 'war') {
          enemyDivsByProv.set(pid, (enemyDivsByProv.get(pid) ?? 0) + divs);
        }
      }
    }
  } else {
    for (const a of state.armies) {
      const divs = getArmyTotalBrigades(a) / BRIGADES_PER_DIVISION;
      if (a.factionId === factionId) {
        friendlyDivsByProv.set(a.provinceId, (friendlyDivsByProv.get(a.provinceId) ?? 0) + divs);
      } else if (atWar && getRelation(state, factionId, a.factionId) === 'war') {
        enemyDivsByProv.set(a.provinceId, (enemyDivsByProv.get(a.provinceId) ?? 0) + divs);
      }
    }
  }

  let ordersIssued = 0;

  for (const theater of theaters) {
    const assignedGroups = groups.filter((g) => g.theaterId === theater.id);
    const theaterArmies: ArmyGroup[] = [];
    for (const g of assignedGroups) {
      for (const aid of g.armyIds) {
        const a = armyById.get(aid);
        if (a && !a.targetProvinceId) theaterArmies.push(a);
      }
    }
    if (theaterArmies.length === 0) continue;

    // Pick relevant frontier pool for this theater
    const targetFilter = theater.targetFactionId;
    const filteredWarBorders = targetFilter
      ? warBorderProvs.filter((p) => enemyByProv.get(p.id)?.includes(targetFilter))
      : warBorderProvs;
    const frontPool =
      filteredWarBorders.length > 0
        ? filteredWarBorders
        : warBorderProvs.length > 0
          ? warBorderProvs
          : foreignBorderProvs.length > 0
            ? foreignBorderProvs
            : homeHubs;

    let frontCursor = 0;

    for (const army of theaterArmies) {
      const myDivs = getArmyTotalBrigades(army) / BRIGADES_PER_DIVISION;
      const curTpl = PROVINCE_BY_ID.get(army.provinceId);
      if (!curTpl) continue;

      if (theater.stance === 'garrison') {
        const priority =
          theater.priorityProvinceIds.find((pid) => state.provinces[pid]?.owner === factionId) ??
          homeHubs[0]?.id;
        if (priority && army.provinceId !== priority && !homeHubs.some((h) => h.id === army.provinceId)) {
          if (orderArmyMove(state, army.id, priority)) ordersIssued++;
        }
        continue;
      }

      if (theater.stance === 'advance' && atWar && army.morale >= 42 && myDivs >= 1) {
        // Check adjacent hostile targets with border-cohesion & pocket-closing scoring
        let bestEnemyTarget: string | null = null;
        let bestScore = -Infinity;
        const facDef = FACTIONS[factionId];
        const isNavalCapable =
          facDef?.tier === 'great_power' || (facDef?.military.navyVessels ?? 0) >= 15;
        const landNeighborSet = new Set(curTpl.neighbors);

        for (const nbId of [...curTpl.neighbors, ...curTpl.seaLinks]) {
          const nb = state.provinces[nbId];
          if (!nb) continue;
          if (getRelation(state, factionId, nb.owner) !== 'war') continue;
          if (targetFilter && nb.owner !== targetFilter && filteredWarBorders.length > 0) continue;
          const isSeaHop = !landNeighborSet.has(nbId);
          const enemyStrength = enemyDivsByProv.get(nbId) ?? 0;
          const fortPenalty = nb.forts * 1.4;
          if (isSeaHop && !isNavalCapable && myDivs < Math.max(4, enemyStrength * 1.8)) continue;

          if (myDivs >= (enemyStrength + fortPenalty) * 0.9 || enemyStrength === 0) {
            const nbTpl = PROVINCE_BY_ID.get(nbId);
            const totalLand = nbTpl?.neighbors.length ?? 0;
            let friendlyLand = 0;
            if (nbTpl) {
              for (const n2 of nbTpl.neighbors) {
                const p2 = state.provinces[n2];
                if (p2 && (p2.owner === factionId || getRelation(state, factionId, p2.owner) === 'ally')) {
                  friendlyLand++;
                }
              }
            }
            const pocketBonus = totalLand > 0 && friendlyLand / totalLand >= 0.75 ? 20 : 0;
            const cohesionBonus = friendlyLand * 5;
            const isCap = FACTIONS[nb.owner]?.capitalId === nbId;
            const snakePenalty = friendlyLand <= 1 && totalLand >= 3 && !isCap ? -12 : 0;
            const coreBonus = getProvinceCoreOwner(nbId) === factionId ? 10 : 0;
            const seaPenalty = isSeaHop ? (isNavalCapable ? -4 : -18) : 0;

            const score =
              nb.vp * 2.5 +
              nb.factories * 1.5 -
              enemyStrength * 2 -
              fortPenalty +
              pocketBonus +
              cohesionBonus +
              snakePenalty +
              coreBonus +
              seaPenalty;
            if (score > bestScore) {
              bestScore = score;
              bestEnemyTarget = nbId;
            }
          }
        }
        if (bestEnemyTarget) {
          if (orderArmyMove(state, army.id, bestEnemyTarget)) {
            ordersIssued++;
            continue;
          }
        }
      }

      // If not actively fighting on a war front, prioritize garrisoning high-resistance non-core provinces
      if (!atWar) {
        const unrestTarget = ownedProvs.find(
          (p) =>
            !isProvinceCore(p) &&
            (p.resistance ?? 0) >= 42 &&
            (friendlyDivsByProv.get(p.id) ?? 0) === 0
        );
        if (unrestTarget && unrestTarget.id !== army.provinceId) {
          if (orderArmyMove(state, army.id, unrestTarget.id)) {
            friendlyDivsByProv.set(
              unrestTarget.id,
              (friendlyDivsByProv.get(unrestTarget.id) ?? 0) + myDivs
            );
            ordersIssued++;
            continue;
          }
        }
      }

      // DEFEND or ADVANCE redeployment: march rear armies to geographically nearest thinly held frontline province
      const isAlreadyOnFront = frontPool.some((p) => p.id === army.provinceId);
      if (!isAlreadyOnFront && frontPool.length > 0) {
        let dest: ProvinceState | null = null;
        let bestScore = Infinity;
        const step = Math.max(1, Math.floor(frontPool.length / 32));
        for (let k = 0; k < frontPool.length; k += step) {
          const cand = frontPool[(frontCursor + k) % frontPool.length];
          const ct = PROVINCE_BY_ID.get(cand.id);
          if (!ct) continue;
          const dx = ct.x - curTpl.x;
          const dy = ct.y - curTpl.y;
          const dSq = dx * dx + dy * dy;
          const gVal = friendlyDivsByProv.get(cand.id) ?? 0;
          const score = dSq * (1 + gVal * 0.35);
          if (score < bestScore) {
            bestScore = score;
            dest = cand;
          }
        }
        frontCursor++;
        if (dest && dest.id !== army.provinceId) {
          const dt = PROVINCE_BY_ID.get(dest.id);
          const distSq = dt ? (dt.x - curTpl.x) ** 2 + (dt.y - curTpl.y) ** 2 : Infinity;
          if (distSq < 550 * 550 && orderArmyMove(state, army.id, dest.id)) {
            friendlyDivsByProv.set(dest.id, (friendlyDivsByProv.get(dest.id) ?? 0) + myDivs);
            ordersIssued++;
          }
        }
      }
    }
  }

  return ordersIssued;
}

/**
 * Declares war between `actor` and `target`, raises World Tension, records warStartDays,
 * and triggers realistic Bloc Call-to-Arms for solvent, ready allies (max 2 per side).
 */
export function declareWarWithBlocCallToArms(
  state: StrategicState,
  actor: FactionId,
  target: FactionId,
  reasonEn?: string,
  reasonTh?: string
): boolean {
  if (actor === target) return false;
  if (getRelation(state, actor, target) === 'war') return false;
  if (isTruceActive(state, actor, target)) return false;
  let actorAlive = false;
  let targetAlive = false;
  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const p = state.provinces[WORLD_PROVINCES[i].id];
    if (!p) continue;
    if (p.owner === actor) actorAlive = true;
    else if (p.owner === target) targetAlive = true;
    if (actorAlive && targetAlive) break;
  }
  if (!actorAlive || !targetAlive) return false;

  setRelation(state, actor, target, 'war');
  const isMajor =
    FACTIONS[actor]?.tier === 'great_power' || FACTIONS[target]?.tier === 'great_power';
  state.worldTension = Math.min(100, (state.worldTension ?? 18) + (isMajor ? 8 : 4));

  const suffixEn = reasonEn ? ` (${reasonEn})` : '';
  const suffixTh = reasonTh ? ` (${reasonTh})` : '';
  state.newsLog.unshift({
    id: `news_${state.nextId++}`,
    day: Math.floor(state.day),
    textEn: `${FACTIONS[actor]?.shortName.en ?? actor} declared WAR on ${FACTIONS[target]?.shortName.en ?? target}!${suffixEn}`,
    textTh: `${FACTIONS[actor]?.shortName.th ?? actor} ประกาศสงครามกับ ${FACTIONS[target]?.shortName.th ?? target}!${suffixTh}`,
    type: 'war',
  });

  // Count active wars per faction to avoid every minor joining 5 simultaneous global wars
  const activeWarCount = (fid: FactionId): number => {
    let n = 0;
    for (const [k, v] of Object.entries(state.relations)) {
      if (v === 'war' && (k.startsWith(`${fid}|`) || k.endsWith(`|${fid}`))) n++;
    }
    return n;
  };

  // Precompute factions bordering actor or target so distant unrelated minors aren't dragged across continents
  const regionalNeighbors = new Set<FactionId>();
  const aliveFactions = new Set<FactionId>();
  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const tpl = WORLD_PROVINCES[i];
    const prov = state.provinces[tpl.id];
    if (!prov) continue;
    aliveFactions.add(prov.owner);
    if (prov.owner !== actor && prov.owner !== target) continue;
    for (let k = 0; k < tpl.neighborIndices.length; k++) {
      const nb = state.provinces[WORLD_PROVINCES[tpl.neighborIndices[k]].id];
      if (nb && nb.owner !== prov.owner) regionalNeighbors.add(nb.owner);
    }
    for (let k = 0; k < tpl.seaLinkIndices.length; k++) {
      const nb = state.provinces[WORLD_PROVINCES[tpl.seaLinkIndices[k]].id];
      if (nb && nb.owner !== prov.owner) regionalNeighbors.add(nb.owner);
    }
  }

  const joinedNamesEn: string[] = [];
  const joinedNamesTh: string[] = [];

  const callAlliesFor = (principal: FactionId, enemy: FactionId) => {
    const principalBloc = state.factions[principal]?.blocId;
    if (!principalBloc || principalBloc === 'NON_ALIGNED') return;
    let called = 0;
    for (const allyId of ALL_FACTION_IDS) {
      if (called >= 2) break;
      if (allyId === principal || allyId === enemy) continue;
      if (state.observeMode && allyId === state.playerFaction) continue;
      if (getRelation(state, principal, allyId) !== 'ally') continue;
      if (getRelation(state, allyId, enemy) === 'war' || getRelation(state, allyId, enemy) === 'ally') {
        continue;
      }
      if (isTruceActive(state, allyId, enemy)) continue;
      const allyTier = FACTIONS[allyId]?.tier ?? 'minor';
      // Only call regional neighbors or Great/Secondary powers of the bloc
      if (allyTier !== 'great_power' && allyTier !== 'secondary_power' && !regionalNeighbors.has(allyId)) {
        continue;
      }
      const allyFac = state.factions[allyId];
      if (!allyFac || (allyFac.stability ?? 80) < 48 || allyFac.lastUpkeep?.inDeficit) continue;
      if ((allyFac.lastUpkeep?.avgResistance ?? 0) >= 42) continue;
      if (activeWarCount(allyId) >= 2) continue;
      if (!aliveFactions.has(allyId)) continue;

      setRelation(state, allyId, enemy, 'war');
      joinedNamesEn.push(FACTIONS[allyId]?.shortName.en ?? allyId);
      joinedNamesTh.push(FACTIONS[allyId]?.shortName.th ?? allyId);
      called++;
    }
  };

  callAlliesFor(target, actor);
  callAlliesFor(actor, target);

  if (joinedNamesEn.length > 0) {
    state.worldTension = Math.min(100, (state.worldTension ?? 18) + 3);
    state.newsLog.unshift({
      id: `news_${state.nextId++}`,
      day: Math.floor(state.day),
      textEn: `Bloc Call-to-Arms: ${joinedNamesEn.join(', ')} entered the ${FACTIONS[actor]?.shortName.en ?? actor}–${FACTIONS[target]?.shortName.en ?? target} conflict!`,
      textTh: `เรียกพันธมิตรเข้าสู่สงคราม: ${joinedNamesTh.join(', ')} เข้าร่วมศึก ${FACTIONS[actor]?.shortName.th ?? actor}–${FACTIONS[target]?.shortName.th ?? target}!`,
      type: 'war',
    });
  }

  return true;
}

/**
 * Migrates legacy v2 saves (including 1,787-province maps, overspammed saves with 40-deep diagonal stacks
 * and 270-div minors) cleanly into the v3 10,986-province + 842-State, 4-tier OOB, Upkeep & Peace model.
 */
export function sanitizeAndMigrateStrategicState(state: StrategicState): StrategicState {
  if (typeof state.worldTension !== 'number' || !Number.isFinite(state.worldTension)) {
    state.worldTension = Math.min(85, 18 + Math.floor(state.day / 45));
  }
  if (!state.commandGroups) state.commandGroups = [];
  if (!state.theaters) state.theaters = [];
  if (!state.warStartDays) state.warStartDays = {};
  if (!state.truces) state.truces = {};
  if (!state.warScores) state.warScores = {};
  if (!state.puppets) state.puppets = {};
  if (state.activePeaceConference === undefined) state.activePeaceConference = null;
  if (typeof state.observeMode !== 'boolean') state.observeMode = false;
  if (typeof state.lastDynamicCrisisDay !== 'number') {
    state.lastDynamicCrisisDay = Math.max(1550, Math.floor(state.day) - 30);
  }

  // Automatic v2 (1,787-province) -> v3 (10,986-province + 842-State) Geographic Save Migration
  let matchedCurrentProvs = 0;
  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    if (state.provinces[WORLD_PROVINCES[i].id]) matchedCurrentProvs++;
  }
  const isLegacyMap = matchedCurrentProvs < WORLD_PROVINCES.length * 0.5;
  if (isLegacyMap) {
    const legacyProvs = state.provinces;
    // Compute dominant owner per legacy ISO numeric prefix (e.g. p_250_* -> France)
    const isoOwnerCounts = new Map<string, Map<FactionId, number>>();
    for (const [lid, lp] of Object.entries(legacyProvs)) {
      const m = /^p_(\d+)_/.exec(lid);
      if (!m) continue;
      let counts = isoOwnerCounts.get(m[1]);
      if (!counts) {
        counts = new Map();
        isoOwnerCounts.set(m[1], counts);
      }
      counts.set(lp.owner, (counts.get(lp.owner) ?? 0) + 1);
    }
    const dominantByIso = new Map<string, FactionId>();
    for (const [iso, counts] of isoOwnerCounts.entries()) {
      let bestOwner: FactionId | null = null;
      let bestCnt = 0;
      for (const [fid, cnt] of counts.entries()) {
        if (cnt > bestCnt) {
          bestCnt = cnt;
          bestOwner = fid;
        }
      }
      if (bestOwner) dominantByIso.set(iso, bestOwner);
    }

    const migratedProvinces: Record<string, ProvinceState> = {};
    for (let i = 0; i < WORLD_PROVINCES.length; i++) {
      const tpl = WORLD_PROVINCES[i];
      const exactLegacy = legacyProvs[tpl.id];
      let owner: FactionId = tpl.owner;
      let forts = tpl.startingForts;
      let hasAirbase = tpl.startingAirbase;
      let resistance: number | undefined;
      let compliance: number | undefined;

      if (exactLegacy) {
        owner = exactLegacy.owner;
        forts = exactLegacy.forts;
        hasAirbase = exactLegacy.hasAirbase;
        resistance = exactLegacy.resistance;
        compliance = exactLegacy.compliance;
      } else {
        const m = /^p_(\d+)_/.exec(tpl.id);
        const capId = FACTIONS[tpl.owner]?.capitalId;
        const legacyCapOwner = capId ? legacyProvs[capId]?.owner : undefined;
        if (m && dominantByIso.has(m[1])) {
          owner = dominantByIso.get(m[1])!;
        } else if (legacyCapOwner && legacyCapOwner !== tpl.owner) {
          owner = legacyCapOwner;
        }
      }

      const nextProv: ProvinceState = {
        id: tpl.id,
        stateId: tpl.stateId,
        owner,
        biome: tpl.biome,
        factories: tpl.startingFactories,
        forts,
        hasAirbase,
        navalPort: tpl.startingNavalPort,
        supplyDepot: tpl.isTreatyPort,
        vp: tpl.vp,
        baseIndustry: tpl.baseIndustry,
        baseManpower: tpl.baseManpower,
        baseOil: tpl.baseOil,
      };
      if (owner !== tpl.owner) {
        nextProv.resistance = typeof resistance === 'number' ? resistance : 28;
        nextProv.compliance = typeof compliance === 'number' ? compliance : 10;
      }
      migratedProvinces[tpl.id] = nextProv;
    }

    state.provinces = migratedProvinces;
    state.states = createInitialStates();
    syncStateControllers(state);

    // Relocate any armies, fleets & air wings whose legacy province ID no longer exists in v3
    for (const army of state.armies) {
      if (!state.provinces[army.provinceId]) {
        const safe = findNearestFriendlyProvince(state, army.factionId, FACTIONS[army.factionId]?.capitalId ?? '');
        if (safe) army.provinceId = safe;
        army.targetProvinceId = null;
        army.path = [];
        army.moveProgress = 0;
      } else if (army.targetProvinceId && !state.provinces[army.targetProvinceId]) {
        army.targetProvinceId = null;
        army.path = [];
        army.moveProgress = 0;
      }
    }
    if (state.fleets) {
      for (const fl of state.fleets) {
        if (!state.provinces[fl.provinceId] || !isCoastalProvince(fl.provinceId)) {
          const coastal = WORLD_PROVINCES.find(
            (t) => t.seaLinks.length > 0 && state.provinces[t.id]?.owner === fl.factionId
          );
          if (coastal) fl.provinceId = coastal.id;
          fl.targetProvinceId = null;
          fl.moveProgress = 0;
        }
      }
    }
    if (state.airWings) {
      for (const w of state.airWings) {
        if (!state.provinces[w.baseProvinceId]) {
          const safe = findNearestFriendlyProvince(state, w.factionId, FACTIONS[w.factionId]?.capitalId ?? '');
          if (safe) w.baseProvinceId = safe;
          w.targetProvinceId = null;
        }
      }
    }
    state.needsOobMigration = true;
  } else {
    // Ensure every province carries stateId and states map is hydrated
    for (let i = 0; i < WORLD_PROVINCES.length; i++) {
      const tpl = WORLD_PROVINCES[i];
      const prov = state.provinces[tpl.id];
      if (prov && !prov.stateId) {
        prov.stateId = tpl.stateId;
      }
    }
    ensureStatesInitialized(state);
    syncStateControllers(state);
  }

  // Record start days for any existing active wars missing from warStartDays
  for (const [k, rel] of Object.entries(state.relations)) {
    if (rel === 'war' && state.warStartDays[k] === undefined) {
      state.warStartDays[k] = Math.max(0, Math.floor(state.day) - 30);
    }
  }

  // Initialize stability, deficitDays, puppets, and brigade pools
  for (const fid of ALL_FACTION_IDS) {
    const fac = state.factions[fid];
    if (!fac) continue;
    if (typeof fac.stability !== 'number' || !Number.isFinite(fac.stability)) {
      fac.stability = 80;
    }
    if (typeof fac.deficitDays !== 'number' || !Number.isFinite(fac.deficitDays)) {
      fac.deficitDays = 0;
    }
    if (fac.puppetOf && !state.puppets[fid]) {
      state.puppets[fid] = fac.puppetOf;
    } else if (state.puppets[fid] && !fac.puppetOf) {
      fac.puppetOf = state.puppets[fid];
    }
  }

  // Ensure valid brigades on all armies & drop dead/invalid armies
  state.armies = state.armies.filter((a) => {
    if (!a || !state.provinces[a.provinceId]) return false;
    ensureArmyBrigades(a);
    syncArmyDivisionsFromBrigades(a);
    return isArmyAlive(a);
  });

  // Compact same-province stacks per faction into legal <=24-div Armies (even marching duplicates on legacy saves)
  const shouldCompactLegacy = Boolean(state.needsOobMigration) || state.commandGroups.length === 0;
  if (shouldCompactLegacy) {
    const grouped = new Map<string, ArmyGroup[]>();
    for (const a of state.armies) {
      const key = `${a.provinceId}|${a.factionId}`;
      const list = grouped.get(key);
      if (list) list.push(a);
      else grouped.set(key, [a]);
    }
    const compacted: ArmyGroup[] = [];
    for (const list of grouped.values()) {
      if (list.length === 1) {
        const single = list[0];
        if (getArmyTotalBrigades(single) <= MAX_BRIGADES_PER_ARMY) {
          compacted.push(single);
          continue;
        }
      }
      // Pool all brigades in this (province, faction) and emit clean <=24-div Armies
      const pool: BrigadePool = { infantry: 0, armor: 0, artillery: 0, airSupport: 0 };
      let totalB = 0;
      let moraleSum = 0;
      let vetSum = 0;
      for (const a of list) {
        const b = ensureArmyBrigades(a);
        const tb = getArmyTotalBrigades(a);
        pool.infantry += b.infantry;
        pool.armor += b.armor;
        pool.artillery += b.artillery;
        pool.airSupport += b.airSupport;
        totalB += tb;
        moraleSum += a.morale * Math.max(1, tb);
        vetSum += (a.veterancy ?? 0) * Math.max(1, tb);
      }
      const avgMorale = Math.min(100, Math.round(moraleSum / Math.max(1, totalB)));
      const avgVet = Math.min(3, Math.round((vetSum / Math.max(1, totalB)) * 10) / 10);
      const base = list[0];
      let chunkIdx = 0;
      while (pool.infantry + pool.armor + pool.artillery + pool.airSupport > 0) {
        let cap = MAX_BRIGADES_PER_ARMY;
        const sub: BrigadePool = { infantry: 0, armor: 0, artillery: 0, airSupport: 0 };
        const branches: Array<keyof BrigadePool> = ['infantry', 'armor', 'artillery', 'airSupport'];
        for (const br of branches) {
          const take = Math.min(pool[br], cap);
          sub[br] = take;
          pool[br] -= take;
          cap -= take;
        }
        const army: ArmyGroup = {
          id: chunkIdx === 0 ? base.id : `army_${state.nextId++}`,
          name:
            chunkIdx === 0
              ? base.name
              : `${FACTIONS[base.factionId]?.shortName.en ?? base.factionId} Army #${state.nextId}`,
          factionId: base.factionId,
          provinceId: base.provinceId,
          targetProvinceId: chunkIdx === 0 ? base.targetProvinceId : null,
          path: chunkIdx === 0 ? [...(base.path ?? [])] : [],
          moveProgress: chunkIdx === 0 ? base.moveProgress : 0,
          infantry: 0,
          armor: 0,
          artillery: 0,
          airSupport: 0,
          brigades: sub,
          morale: avgMorale,
          unsupplied: Boolean(base.unsupplied),
          veterancy: avgVet,
          commandGroupId: null,
        };
        syncArmyDivisionsFromBrigades(army);
        compacted.push(army);
        chunkIdx++;
      }
    }
    state.armies = compacted;

    // Trim legacy unbounded AI overspam (e.g., 270-div Costa Rica from pre-upkeep saves) back to reserve Manpower
    if (state.day > 30) {
      for (const fid of ALL_FACTION_IDS) {
        if (!state.factions[fid]) continue;
        const cap = computeFactionForceLimit(state, fid);
        const upkeep = computeFactionUpkeep(state, fid, cap);
        const maxAllowedDivs = Math.max(6, Math.round(cap * 1.25));
        if (upkeep.totalDivisions > maxAllowedDivs) {
          const excessBrigades = Math.round((upkeep.totalDivisions - maxAllowedDivs) * BRIGADES_PER_DIVISION);
          demobilizeSurplusBrigades(state, fid, excessBrigades, true);
        }
      }
    }
  }

  for (const fid of ALL_FACTION_IDS) {
    if (state.factions[fid]) {
      ensureFactionCommandStructure(state, fid);
    }
  }

  // Hydrate non-core occupation resistance & clean zero-garrison 1-tile surrounded non-core exclaves
  const suppliedByFaction = computeSupplyStatus(state);
  const occupiedProvsWithArmies = new Set(state.armies.map((a) => `${a.provinceId}|${a.factionId}`));
  let cleanedExclaves = 0;

  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const tpl = WORLD_PROVINCES[i];
    const prov = state.provinces[tpl.id];
    if (!prov) continue;
    const coreOwner = tpl.owner;
    if (prov.owner === coreOwner) {
      delete prov.resistance;
      delete prov.compliance;
      continue;
    }

    const isSupplied = suppliedByFaction.get(prov.owner)?.has(prov.id) ?? false;
    const hasGarrison = occupiedProvsWithArmies.has(`${prov.id}|${prov.owner}`);

    // Clean up zero-garrison, cut-off 1-tile non-core Swiss-cheese holes on legacy save import
    if (!hasGarrison && tpl.neighborIndices.length > 0) {
      let sameOwnerNeighbors = 0;
      const neighborOwnerCounts = new Map<FactionId, number>();
      for (let k = 0; k < tpl.neighborIndices.length; k++) {
        const nb = state.provinces[WORLD_PROVINCES[tpl.neighborIndices[k]].id];
        if (!nb) continue;
        if (nb.owner === prov.owner) sameOwnerNeighbors++;
        else neighborOwnerCounts.set(nb.owner, (neighborOwnerCounts.get(nb.owner) ?? 0) + 1);
      }
      const hasFriendlySea = tpl.seaLinkIndices.some(
        (si) => state.provinces[WORLD_PROVINCES[si].id]?.owner === prov.owner
      );
      if (sameOwnerNeighbors === 0 && !hasFriendlySea && neighborOwnerCounts.size > 0) {
        let dominantNeighbor: FactionId | null = null;
        let maxCnt = 0;
        for (const [nfid, cnt] of neighborOwnerCounts.entries()) {
          if (cnt > maxCnt) {
            maxCnt = cnt;
            dominantNeighbor = nfid;
          }
        }
        if (dominantNeighbor && maxCnt >= Math.ceil(tpl.neighborIndices.length * 0.6)) {
          const targetOwner = neighborOwnerCounts.has(coreOwner) ? coreOwner : dominantNeighbor;
          prov.owner = targetOwner;
          if (targetOwner === coreOwner) {
            delete prov.resistance;
            delete prov.compliance;
          } else {
            prov.resistance = 24;
            prov.compliance = 10;
          }
          cleanedExclaves++;
          continue;
        }
      }
    }

    if (typeof prov.resistance !== 'number' || !Number.isFinite(prov.resistance)) {
      prov.resistance = !isSupplied && !hasGarrison ? 72 : 32;
    }
    if (typeof prov.compliance !== 'number' || !Number.isFinite(prov.compliance)) {
      prov.compliance = isSupplied ? 12 : 0;
    }
  }

  if (cleanedExclaves > 0) {
    syncStateControllers(state);
    computeSupplyStatus(state);
  }
  refreshAllFactionEconomicSnapshots(state);
  state.needsOobMigration = false;
  return state;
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

export function findNearestFriendlyProvince(
  state: StrategicState,
  factionId: FactionId,
  fromId: string
): string | null {
  const cap = FACTIONS[factionId]?.capitalId;
  if (cap && state.provinces[cap]?.owner === factionId) return cap;
  const tpl = PROVINCE_BY_ID.get(fromId);
  if (tpl) {
    for (let k = 0; k < tpl.neighborIndices.length; k++) {
      const nid = WORLD_PROVINCES[tpl.neighborIndices[k]].id;
      const np = state.provinces[nid];
      if (np && (np.owner === factionId || getRelation(state, factionId, np.owner) === 'ally')) {
        return nid;
      }
    }
    for (let k = 0; k < tpl.seaLinkIndices.length; k++) {
      const nid = WORLD_PROVINCES[tpl.seaLinkIndices[k]].id;
      const np = state.provinces[nid];
      if (np && (np.owner === factionId || getRelation(state, factionId, np.owner) === 'ally')) {
        return nid;
      }
    }
  }
  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const id = WORLD_PROVINCES[i].id;
    if (state.provinces[id]?.owner === factionId) return id;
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
    if (isTruceActive(state, actor, target)) return false;
    let targetAlive = false;
    for (let i = 0; i < WORLD_PROVINCES.length; i++) {
      if (state.provinces[WORLD_PROVINCES[i].id]?.owner === target) {
        targetAlive = true;
        break;
      }
    }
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

    // Cancel all in-flight marches between actor and target BEFORE exclave ownership settlement
    for (const army of state.armies) {
      const isPair =
        (army.factionId === actor && army.targetProvinceId && state.provinces[army.targetProvinceId]?.owner === target) ||
        (army.factionId === target && army.targetProvinceId && state.provinces[army.targetProvinceId]?.owner === actor);
      if (isPair) {
        army.targetProvinceId = null;
        army.path = [];
        army.moveProgress = 0;
      }
      if (army.path && army.path.length > 0) {
        const other = army.factionId === actor ? target : army.factionId === target ? actor : null;
        if (other && army.path.some((pid) => state.provinces[pid]?.owner === other)) {
          army.targetProvinceId = null;
          army.path = [];
          army.moveProgress = 0;
        }
      }
    }

    // Clean Peace Border Settlement: return cut-off/unsupplied non-core exclaves between actor & target
    const actorSupply = computeFactionSupplyMap(state, actor);
    const targetSupply = computeFactionSupplyMap(state, target);
    let returnedExclaves = 0;
    for (let i = 0; i < WORLD_PROVINCES.length; i++) {
      const tpl = WORLD_PROVINCES[i];
      const prov = state.provinces[tpl.id];
      if (!prov) continue;
      const coreOwner = tpl.owner;
      if (prov.owner === actor && coreOwner === target) {
        const hasSameLandNb = tpl.neighborIndices.some(
          (ni) => state.provinces[WORLD_PROVINCES[ni].id]?.owner === actor
        );
        if (!actorSupply.has(prov.id) || !hasSameLandNb) {
          prov.owner = target;
          delete prov.resistance;
          delete prov.compliance;
          returnedExclaves++;
        }
      } else if (prov.owner === target && coreOwner === actor) {
        const hasSameLandNb = tpl.neighborIndices.some(
          (ni) => state.provinces[WORLD_PROVINCES[ni].id]?.owner === target
        );
        if (!targetSupply.has(prov.id) || !hasSameLandNb) {
          prov.owner = actor;
          delete prov.resistance;
          delete prov.compliance;
          returnedExclaves++;
        }
      }
    }

    // Evacuate armies currently standing inside the former enemy's province
    for (const army of state.armies) {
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

    const settleEn = returnedExclaves > 0 ? ` (${returnedExclaves} isolated enclaves restored)` : '';
    const settleTh = returnedExclaves > 0 ? ` (คืนดินแดนตัดขาด ${returnedExclaves} จังหวัด)` : '';
    state.newsLog.unshift({
      id: `news_${state.nextId++}`,
      day: Math.floor(state.day),
      textEn: `${FACTIONS[actor].shortName.en} and ${FACTIONS[target].shortName.en} signed a ceasefire.${settleEn}`,
      textTh: `${FACTIONS[actor].shortName.th} และ ${FACTIONS[target].shortName.th} ลงนามหยุดยิง${settleTh}`,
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
      const air = state.provinces[targetPid]?.hasAirbase ? 1 : 0;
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
        airSupport: air,
        brigades: {
          infantry: infantry * BRIGADES_PER_DIVISION,
          armor: armor * BRIGADES_PER_DIVISION,
          artillery: artillery * BRIGADES_PER_DIVISION,
          airSupport: air * BRIGADES_PER_DIVISION,
        },
        morale: 100,
        unsupplied: false,
        veterancy: 1,
        commandGroupId: null,
      });
      ensureFactionCommandStructure(state, state.playerFaction);
      computeSupplyStatus(state);
    }
  }
  state.activeEvent = null;
}

export function checkCampaignOutcome(state: StrategicState): CampaignOutcome | null {
  if (state.campaignOutcome?.dismissed) {
    return state.campaignOutcome;
  }

  let totalProvinces = 0;
  let playerProvinces = 0;
  let blocProvinces = 0;
  const provCountByFaction = new Map<FactionId, number>();
  const provArr = getFastProvinceArray(state);

  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const p = provArr[i];
    if (!p) continue;
    totalProvinces++;
    provCountByFaction.set(p.owner, (provCountByFaction.get(p.owner) ?? 0) + 1);
    if (p.owner === state.playerFaction) {
      playerProvinces++;
      blocProvinces++;
    } else if (getRelation(state, state.playerFaction, p.owner) === 'ally') {
      blocProvinces++;
    }
  }
  if (totalProvinces === 0) return null;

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
  defenderRemaining: { infantry: number; armor: number; artillery: number; airSupport: number },
  skipSupplyRecompute = false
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
    syncArmyBrigadesFromDivisions(atk);
    atk.targetProvinceId = null;
    atk.path = [];
    atk.moveProgress = 0;

    const atkTotal = getArmyDivisionCount(atk);
    // Prevent ghost armies: only capture & occupy if at least 1 division survived
    if (winner === 'attacker' && prov && atkTotal > 0) {
      const oldOwner = prov.owner;
      const coreOwner = getProvinceCoreOwner(provinceId);
      let newOwner: FactionId = atk.factionId;

      // 1. Allied Core Liberation: if liberating an ally's canonical core, return directly to that ally
      if (
        coreOwner &&
        coreOwner !== atk.factionId &&
        getRelation(state, atk.factionId, coreOwner) === 'ally' &&
        (getRelation(state, coreOwner, oldOwner) === 'war' ||
          Object.values(state.provinces).some((p) => p.owner === coreOwner))
      ) {
        newOwner = coreOwner;
      } else if (provTpl && coreOwner !== atk.factionId) {
        // 2. Contiguous-Ally Front Attribution: if attacker has no land border here (marching across ally's front),
        //    credit the bordering ally so allies don't paint disjointed confetti speckles across Europe/Africa
        const attackerBordersByLand = provTpl.neighbors.some(
          (nid) => state.provinces[nid]?.owner === atk.factionId
        );
        const attackerHasSeaBeachhead = provTpl.seaLinks.some(
          (nid) => state.provinces[nid]?.owner === atk.factionId
        );
        if (!attackerBordersByLand && !attackerHasSeaBeachhead) {
          const allyBorderCount = new Map<FactionId, number>();
          for (const nid of provTpl.neighbors) {
            const nb = state.provinces[nid];
            if (!nb || nb.owner === atk.factionId || nb.owner === oldOwner) continue;
            if (getRelation(state, atk.factionId, nb.owner) === 'ally') {
              allyBorderCount.set(nb.owner, (allyBorderCount.get(nb.owner) ?? 0) + 1);
            }
          }
          let bestAlly: FactionId | null = null;
          let bestCnt = 0;
          for (const [afid, cnt] of allyBorderCount.entries()) {
            if (cnt > bestCnt) {
              bestCnt = cnt;
              bestAlly = afid;
            }
          }
          if (bestAlly) {
            newOwner = bestAlly;
          }
        }
      }

      prov.owner = newOwner;
      if (!coreOwner || newOwner === coreOwner) {
        delete prov.resistance;
        delete prov.compliance;
      } else {
        // Newly occupied non-core land immediately carries active local resistance & resets compliance
        prov.resistance = Math.min(85, Math.max(22, Math.round((prov.resistance ?? 0) + 22)));
        prov.compliance = Math.max(0, Math.round((prov.compliance ?? 0) * 0.25));
      }
      if (provTpl?.stateId) {
        syncStateControllers(state, provTpl.stateId);
      }
      addWarScore(state, atk.factionId, 20 + (prov.vp || 1) * 8);

      atk.provinceId = provinceId;
      atk.morale = Math.min(100, atk.morale + 10);
      const liberatedNoteEn =
        newOwner !== atk.factionId ? ` (for ${FACTIONS[newOwner]?.shortName.en ?? newOwner})` : '';
      const liberatedNoteTh =
        newOwner !== atk.factionId ? ` (มอบให้ ${FACTIONS[newOwner]?.shortName.th ?? newOwner})` : '';
      state.newsLog.unshift({
        id: `news_${state.nextId++}`,
        day: Math.floor(state.day),
        textEn: `${FACTIONS[atk.factionId].shortName.en} captured ${provTpl?.name.en ?? provinceId} from ${FACTIONS[oldOwner].shortName.en}${liberatedNoteEn}!`,
        textTh: `${FACTIONS[atk.factionId].shortName.th} ยึด ${provTpl?.name.th ?? provinceId} จาก ${FACTIONS[oldOwner].shortName.th}${liberatedNoteTh} สำเร็จ!`,
        type: 'battle',
      });
    } else if (atkTotal <= 0) {
      if (prov) addWarScore(state, prov.owner, 15);
      state.armies = state.armies.filter((a) => a.id !== atk.id);
    } else {
      if (prov && winner === 'defender') addWarScore(state, prov.owner, 12);
      atk.morale = Math.max(30, atk.morale - 20);
    }
  }

  if (def) {
    def.infantry = Math.max(0, defenderRemaining.infantry);
    def.armor = Math.max(0, defenderRemaining.armor);
    def.artillery = Math.max(0, defenderRemaining.artillery);
    def.airSupport = Math.max(0, defenderRemaining.airSupport);
    syncArmyBrigadesFromDivisions(def);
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

  // Final sweep: guarantee ZERO 0-strength ghost armies remain & prune dead IDs from command groups
  state.armies = state.armies.filter((a) => isArmyAlive(a));
  if (state.commandGroups) {
    const aliveIds = new Set(state.armies.map((a) => a.id));
    for (const g of state.commandGroups) {
      g.armyIds = g.armyIds.filter((id) => aliveIds.has(id));
    }
  }
  state.pendingBattle = null;
  if (!skipSupplyRecompute) {
    computeSupplyStatus(state);
    checkCapitulationsAndTriggerPeace(state);
    checkCampaignOutcome(state);
  }
}

/**
 * Applies global geopolitical effects attached to a LoreEvent (World Tension,
 * bloc joins, AI-vs-AI crisis wars, and World News crisis dispatch).
 */
export function applyEventWorldEffects(state: StrategicState, ev: LoreEvent): void {
  const we = ev.worldEffects;
  if (!we) return;

  if (we.tensionDelta) {
    state.worldTension = Math.max(0, Math.min(100, (state.worldTension ?? 18) + we.tensionDelta));
  }

  if (we.majorGlobalCrisis) {
    state.newsLog.unshift({
      id: `news_${state.nextId++}`,
      day: Math.floor(state.day),
      textEn: `GLOBAL CRISIS: ${ev.title.en}`,
      textTh: `วิกฤตโลก: ${ev.title.th}`,
      type: 'crisis',
    });
  }

  if (we.blocJoins) {
    for (const join of we.blocJoins) {
      const leaderFac = state.factions[join.leader];
      const targetFac = state.factions[join.target];
      if (!leaderFac || !targetFac) continue;
      if (state.observeMode && join.target === state.playerFaction) continue;
      if (leaderFac.blocId === 'NON_ALIGNED' || targetFac.blocId !== 'NON_ALIGNED') continue;
      if (getRelation(state, join.leader, join.target) === 'war') continue;
      const aliveL = Object.values(state.provinces).some((p) => p.owner === join.leader);
      const aliveT = Object.values(state.provinces).some((p) => p.owner === join.target);
      if (!aliveL || !aliveT) continue;
      setRelation(state, join.leader, join.target, 'ally');
      targetFac.blocId = leaderFac.blocId;
      for (const otherId of ALL_FACTION_IDS) {
        if (otherId === join.target || otherId === join.leader) continue;
        if (
          state.factions[otherId]?.blocId === leaderFac.blocId &&
          getRelation(state, join.target, otherId) !== 'war'
        ) {
          setRelation(state, join.target, otherId, 'ally');
        }
      }
      state.newsLog.unshift({
        id: `news_${state.nextId++}`,
        day: Math.floor(state.day),
        textEn: `${FACTIONS[join.target]?.shortName.en ?? join.target} joined ${FACTIONS[join.leader]?.shortName.en ?? join.leader}'s bloc (${leaderFac.blocId})!`,
        textTh: `${FACTIONS[join.target]?.shortName.th ?? join.target} เข้าร่วมกลุ่มพันธมิตร ${leaderFac.blocId} กับ ${FACTIONS[join.leader]?.shortName.th ?? join.leader}!`,
        type: 'diplomacy',
      });
    }
  }

  if (we.globalWarPairs) {
    for (const [a, b] of we.globalWarPairs) {
      if (state.observeMode && (a === state.playerFaction || b === state.playerFaction)) continue;
      if (getRelation(state, a, b) === 'ally' || getRelation(state, a, b) === 'war') continue;
      declareWarWithBlocCallToArms(state, a, b, ev.title.en, ev.title.th);
    }
  }
}

function triggerDynamicPost1939Crisis(state: StrategicState, currWholeDay: number): LoreEvent | null {
  // Find two surviving non-allied bordering powers (preferring Great/Secondary powers) not currently at war
  const provCount = new Map<FactionId, number>();
  const borderPairs = new Set<string>();
  for (const prov of Object.values(state.provinces)) {
    provCount.set(prov.owner, (provCount.get(prov.owner) ?? 0) + 1);
    const tpl = PROVINCE_BY_ID.get(prov.id);
    if (!tpl) continue;
    for (const nbId of tpl.neighbors) {
      const nb = state.provinces[nbId];
      if (!nb || nb.owner === prov.owner) continue;
      borderPairs.add(relationKey(prov.owner, nb.owner));
    }
  }

  let chosenPair: [FactionId, FactionId] | null = null;
  let bestScore = -Infinity;

  for (const key of borderPairs) {
    const [a, b] = key.split('|') as [FactionId, FactionId];
    if (state.observeMode && (a === state.playerFaction || b === state.playerFaction)) continue;
    const rel = getRelation(state, a, b);
    if (rel === 'war' || rel === 'ally') continue;
    const pa = provCount.get(a) ?? 0;
    const pb = provCount.get(b) ?? 0;
    if (pa < 2 || pb < 2) continue;
    const fa = FACTIONS[a];
    const fb = FACTIONS[b];
    const tierScore =
      (fa?.tier === 'great_power' ? 30 : fa?.tier === 'secondary_power' ? 15 : 5) +
      (fb?.tier === 'great_power' ? 30 : fb?.tier === 'secondary_power' ? 15 : 5);
    const jitter = ((currWholeDay * 31 + a.charCodeAt(0) * 17 + b.charCodeAt(1) * 13) % 23);
    const score = tierScore + Math.min(20, pa + pb) + jitter;
    if (score > bestScore) {
      bestScore = score;
      chosenPair = pa >= pb ? [a, b] : [b, a];
    }
  }

  if (!chosenPair) return null;
  const [actor, target] = chosenPair;
  const ev = generateDynamicWorldEvent(
    currWholeDay,
    actor,
    FACTIONS[actor]?.shortName.en ?? actor,
    FACTIONS[actor]?.shortName.th ?? actor,
    target,
    FACTIONS[target]?.shortName.en ?? target,
    FACTIONS[target]?.shortName.th ?? target,
    formatCampaignDate(currWholeDay, 'en'),
    formatCampaignDate(currWholeDay, 'th')
  );
  return ev;
}

export function tickStrategic(state: StrategicState, dtDays: number): void {
  if (state.activeEvent || state.pendingBattle || state.activePeaceConference || dtDays <= 0) return;

  const prevWholeDay = Math.floor(state.day);
  state.day += dtDays;
  const currWholeDay = Math.floor(state.day);

  // Fast single-pass O(P + S + A + F) daily economy, upkeep, stability, resistance, research & crisis pass
  if (currWholeDay > prevWholeDay) {
    const daysPassed = currWholeDay - prevWholeDay;
    const baseInc = aggregateWorldEconomy(state);

    // Pre-aggregate raw upkeep & brigade totals per faction in O(A + Fl + W)
    const rawUpkeep: Record<
      string,
      { ic: number; mp: number; oil: number; brigades: number; navalAirIc: number; navalAirOil: number }
    > = {};
    for (const army of state.armies) {
      let u = rawUpkeep[army.factionId];
      if (!u) {
        u = { ic: 0, mp: 0, oil: 0, brigades: 0, navalAirIc: 0, navalAirOil: 0 };
        rawUpkeep[army.factionId] = u;
      }
      const b = army.brigades;
      const infDivs = b ? b.infantry / BRIGADES_PER_DIVISION : army.infantry;
      const armDivs = b ? b.armor / BRIGADES_PER_DIVISION : army.armor;
      const artDivs = b ? b.artillery / BRIGADES_PER_DIVISION : army.artillery;
      const airDivs = b ? b.airSupport / BRIGADES_PER_DIVISION : army.airSupport;
      u.ic +=
        infDivs * UPKEEP_PER_DIV.infantry.ic +
        armDivs * UPKEEP_PER_DIV.armor.ic +
        artDivs * UPKEEP_PER_DIV.artillery.ic +
        airDivs * UPKEEP_PER_DIV.airSupport.ic;
      u.mp +=
        infDivs * UPKEEP_PER_DIV.infantry.mp +
        armDivs * UPKEEP_PER_DIV.armor.mp +
        artDivs * UPKEEP_PER_DIV.artillery.mp +
        airDivs * UPKEEP_PER_DIV.airSupport.mp;
      u.oil +=
        infDivs * UPKEEP_PER_DIV.infantry.oil +
        armDivs * UPKEEP_PER_DIV.armor.oil +
        artDivs * UPKEEP_PER_DIV.artillery.oil +
        airDivs * UPKEEP_PER_DIV.airSupport.oil;
      u.brigades += getArmyTotalBrigades(army);
    }
    if (state.fleets) {
      for (const fl of state.fleets) {
        if (fl.vessels <= 0) continue;
        let u = rawUpkeep[fl.factionId];
        if (!u) {
          u = { ic: 0, mp: 0, oil: 0, brigades: 0, navalAirIc: 0, navalAirOil: 0 };
          rawUpkeep[fl.factionId] = u;
        }
        u.navalAirIc += (fl.vessels / 10) * 0.05;
        u.navalAirOil += (fl.vessels / 10) * 0.07;
      }
    }
    if (state.airWings) {
      for (const w of state.airWings) {
        if (w.strength <= 0) continue;
        let u = rawUpkeep[w.factionId];
        if (!u) {
          u = { ic: 0, mp: 0, oil: 0, brigades: 0, navalAirIc: 0, navalAirOil: 0 };
          rawUpkeep[w.factionId] = u;
        }
        const sq = w.fighters + w.bombers;
        u.navalAirIc += sq * 0.03;
        u.navalAirOil += sq * 0.04;
      }
    }

    // Track which factions are currently at war (for peacetime vs wartime stability cap)
    const atWarFactions = new Set<FactionId>();
    for (const [k, rel] of Object.entries(state.relations)) {
      if (rel === 'war') {
        const [a, b] = k.split('|');
        if (a) atWarFactions.add(a);
        if (b) atWarFactions.add(b);
      }
    }

    for (const fid of ALL_FACTION_IDS) {
      const fac = state.factions[fid];
      if (!fac) continue;
      const b = baseInc[fid];
      const mult = getFactionMultipliers(state, fid);
      const stability = fac.stability ?? 82;
      const stabIcMult = computeStabilityFactoryMult(stability);

      const forceLimit = computeFactionForceLimit(state, fid, {
        provCount: b.provs,
        effectiveProvCount: b.effProvs,
        totalFactories: b.factories,
      });
      const u = rawUpkeep[fid] ?? { ic: 0, mp: 0, oil: 0, brigades: 0, navalAirIc: 0, navalAirOil: 0 };
      const totalDivisions = Math.round((u.brigades / BRIGADES_PER_DIVISION) * 10) / 10;
      const overCapRatio = forceLimit > 0 ? totalDivisions / forceLimit : 0;
      const overCapMult = overCapRatio > 1.5 ? 3.0 : overCapRatio > 1.0 ? 2.0 : 1.0;

      const garrisonIc = Math.round(b.garrisonIc * 10) / 10;
      const garrisonMp = Math.round(b.garrisonMp * 10) / 10;
      const navalAirIc = Math.round(u.navalAirIc * 10) / 10;
      const navalAirOil = Math.round(u.navalAirOil * 10) / 10;
      const avgResistance = b.nonCoreCount > 0 ? Math.round((b.resSum / b.nonCoreCount) * 10) / 10 : 0;

      const upkeepIc = Math.round((u.ic * overCapMult + b.garrisonIc + u.navalAirIc) * 10) / 10;
      const upkeepMp = Math.round((u.mp * overCapMult + b.garrisonMp) * 10) / 10;
      const upkeepOil = Math.round((u.oil * overCapMult + u.navalAirOil) * 10) / 10;

      const grossIc = b.ic * mult.indMult * stabIcMult;
      const grossMp = b.mp * mult.mpMult;
      const grossOil = b.oil * mult.oilMult;

      const netIc = grossIc - upkeepIc;
      const netMp = grossMp - upkeepMp;
      const netOil = grossOil - upkeepOil;

      const nextIcRaw = fac.resources.industry + netIc * daysPassed;
      const nextMpRaw = fac.resources.manpower + netMp * daysPassed;
      const nextOilRaw = fac.resources.oil + netOil * daysPassed;

      const icDeficit = netIc < 0 && nextIcRaw <= 0.5;
      const oilDeficit = netOil < 0 && nextOilRaw <= 0.5;
      const mpDeficit = netMp < 0 && nextMpRaw <= 0.5;
      const inDeficit = icDeficit || oilDeficit || mpDeficit;

      const ppMultEff = inDeficit ? mult.ppMult * 0.6 : mult.ppMult;
      const grossPp = 2.0 * ppMultEff;

      fac.resources.industry = Math.max(0, Math.min(9999, nextIcRaw));
      fac.resources.manpower = Math.max(0, Math.min(9999, nextMpRaw));
      fac.resources.oil = Math.max(0, Math.min(9999, nextOilRaw));
      fac.resources.politicalPower = Math.max(0, Math.min(999, fac.resources.politicalPower + grossPp * daysPassed));

      fac.lastUpkeep = {
        ic: upkeepIc,
        mp: upkeepMp,
        oil: upkeepOil,
        totalDivisions,
        totalBrigades: u.brigades,
        forceLimit,
        overCapRatio: Math.round(overCapRatio * 100) / 100,
        inDeficit,
        oilDeficit,
        garrisonIc,
        garrisonMp,
        occupiedNonCoreCount: b.nonCoreCount,
        avgResistance,
        navalAirIc,
        navalAirOil,
      };
      fac.lastNetIncome = {
        ic: Math.round(netIc * 10) / 10,
        mp: Math.round(netMp * 10) / 10,
        oil: Math.round(netOil * 10) / 10,
        pp: Math.round(grossPp * 10) / 10,
        grossIc: Math.round(grossIc * 10) / 10,
        grossMp: Math.round(grossMp * 10) / 10,
        grossOil: Math.round(grossOil * 10) / 10,
        grossPp: Math.round(grossPp * 10) / 10,
      };

      // Whole-nation deficit crisis cascade: stability drain, research slowdown & 15-day auto-demobilization
      if (inDeficit) {
        fac.deficitDays = (fac.deficitDays ?? 0) + daysPassed;
        const stabDrain = (overCapRatio > 1.0 ? 2.5 : 1.5) * daysPassed;
        fac.stability = Math.max(0, Math.round((stability - stabDrain) * 10) / 10);
        if (fac.deficitDays >= 15) {
          const toDisband = overCapRatio > 1.2 ? 6 : 3;
          demobilizeSurplusBrigades(state, fid, toDisband, false);
          fac.deficitDays = 5;
        }
      } else {
        fac.deficitDays = 0;
        const targetStab = atWarFactions.has(fid) ? 75 : 85;
        if (stability < targetStab) {
          fac.stability = Math.min(targetStab, Math.round((stability + 0.6 * daysPassed) * 10) / 10);
        } else {
          fac.stability = stability;
        }
      }

      if (fac.activeResearch) {
        let researchRate = mult.researchMult;
        if (icDeficit) researchRate *= 0.55; // -45% research speed during IC deficit
        if ((fac.stability ?? 82) < 30) researchRate *= 0.15; // severe civilian unrest stalls labs
        fac.activeResearch.progressDays += daysPassed * researchRate;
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

    // Recompute supply lines & apply morale attrition (upkeep deficit + encirclement + non-core partisan ambush)
    const suppliedOwnerMask = computeSupplyStatusFast(state);
    const garrisonDivsByProvOwner = new Map<string, number>();
    for (const army of state.armies) {
      const k = `${army.provinceId}|${army.factionId}`;
      garrisonDivsByProvOwner.set(
        k,
        (garrisonDivsByProvOwner.get(k) ?? 0) + getArmyTotalBrigades(army) / BRIGADES_PER_DIVISION
      );

      const motor = FACTIONS[army.factionId]?.military.motorizedSupply ?? 0.3;
      const inDeficit = state.factions[army.factionId]?.lastUpkeep?.inDeficit ?? false;
      const curProv = state.provinces[army.provinceId];
      const partisanDrain =
        curProv && !isProvinceCore(curProv) && (curProv.resistance ?? 0) >= 30
          ? ((curProv.resistance ?? 0) >= 60 ? 1.8 : 1.0)
          : 0;

      if (inDeficit) {
        army.morale = Math.max(15, Math.round((army.morale - (4.0 + partisanDrain) * daysPassed) * 10) / 10);
      } else if (army.unsupplied) {
        const drain = 2.5 * (1 - motor * 0.25) + partisanDrain;
        army.morale = Math.max(25, Math.round((army.morale - drain * daysPassed) * 10) / 10);
      } else if (partisanDrain > 0) {
        army.morale = Math.max(35, Math.round((army.morale - partisanDrain * daysPassed) * 10) / 10);
      } else if (army.morale < 100 && !army.targetProvinceId) {
        army.morale = Math.min(100, Math.round((army.morale + 1.5 * daysPassed) * 10) / 10);
      }
    }

    // Daily Non-Core Occupation Resistance, Compliance, Sabotage, Partisan Uprisings & Cut-Off Enclave Collapse
    let partisanNewsToday = 0;
    let uprisingsOccurred = false;
    const processedRevoltIds = new Set<string>();
    const provArr = getFastProvinceArray(state);

    for (let i = 0; i < WORLD_PROVINCES.length; i++) {
      const prov = provArr[i];
      if (!prov) continue;
      const tpl = WORLD_PROVINCES[i];
      const coreOwner = tpl.owner;
      if (prov.owner === coreOwner) {
        if (prov.resistance !== undefined) delete prov.resistance;
        if (prov.compliance !== undefined) delete prov.compliance;
        continue;
      }
      if (processedRevoltIds.has(prov.id)) continue;

      const occupier = prov.owner;
      const occFac = state.factions[occupier];
      const isSupplied = suppliedOwnerMask[i] === 1;
      const ownDivsHere = garrisonDivsByProvOwner.get(`${prov.id}|${occupier}`) ?? 0;

      let adjGarrison = false;
      let sameOwnerLandNbs = 0;
      for (let k = 0; k < tpl.neighborIndices.length; k++) {
        const nbIdx = tpl.neighborIndices[k];
        const nb = provArr[nbIdx];
        if (nb && nb.owner === occupier) {
          sameOwnerLandNbs++;
          if ((garrisonDivsByProvOwner.get(`${WORLD_PROVINCES[nbIdx].id}|${occupier}`) ?? 0) > 0) {
            adjGarrison = true;
          }
        }
      }

      const isolatedPocket = (!isSupplied || sameOwnerLandNbs === 0) && ownDivsHere === 0;
      const atWarWithCore = getRelation(state, occupier, coreOwner) === 'war';
      const inDeficit = occFac?.lastUpkeep?.inDeficit ?? false;
      const occStab = occFac?.stability ?? 80;

      let res = prov.resistance ?? 22;
      let cmp = prov.compliance ?? 0;

      // Target resistance driven by war with core owner, lack of supply, fiscal crisis, VP & garrison presence
      let resTarget = 42;
      if (atWarWithCore) resTarget += 16;
      if (inDeficit) resTarget += 18;
      if (occStab < 60) resTarget += 12;
      if (!isSupplied) resTarget += 26;
      if (sameOwnerLandNbs === 0) resTarget += 14;
      if (prov.vp >= 5) resTarget += 10;
      resTarget -= cmp * 0.45;
      if (ownDivsHere > 0) {
        resTarget -= ownDivsHere >= 3 ? 42 : 30;
      } else if (adjGarrison) {
        resTarget -= 12;
      }
      resTarget = Math.max(0, Math.min(100, resTarget));

      if (isolatedPocket) {
        // Cut-off unguarded non-core pockets rapidly collapse via local partisan takeover (~15-18 days)
        res = Math.min(100, res + 4.8 * daysPassed);
        cmp = Math.max(0, cmp - 0.8 * daysPassed);
      } else if (res < resTarget) {
        const climbRate = ownDivsHere === 0 && atWarWithCore ? 2.1 : 1.15;
        res = Math.min(resTarget, res + climbRate * daysPassed);
      } else if (res > resTarget) {
        const calmRate = ownDivsHere > 0 ? 1.45 : 0.45;
        res = Math.max(resTarget, res - calmRate * daysPassed);
      }

      if (isSupplied && res < 35) {
        cmp = Math.min(100, cmp + (ownDivsHere > 0 ? 0.28 : 0.12) * daysPassed);
      } else if (res >= 60) {
        cmp = Math.max(0, cmp - 0.45 * daysPassed);
      }

      prov.resistance = Math.round(res * 10) / 10;
      prov.compliance = Math.round(cmp * 10) / 10;

      // Partisan sabotage on high-resistance unguarded provinces (deterministic every 25 days)
      if (res >= 55 && ownDivsHere === 0 && currWholeDay % 25 === 0) {
        if (prov.forts > 0) {
          prov.forts = Math.max(0, prov.forts - 1);
        } else if (prov.factories > 1) {
          prov.factories = Math.max(1, prov.factories - 1);
        }
      }

      // Partisan Uprising & Chain Liberation when resistance >= 80% on unguarded (or cut-off tiny-garrison) non-core land
      const canUprise =
        res >= 80 && (ownDivsHere === 0 || (res >= 95 && !isSupplied && ownDivsHere < 2));

      if (canUprise && state.factions[coreOwner]) {
        const wasCoreEliminated = (baseInc[coreOwner]?.provs ?? 0) === 0;
        // Collect this province + adjacent unguarded high-resistance cores of the same coreOwner for clean contiguous liberation
        const uprisingIds: string[] = [prov.id];
        processedRevoltIds.add(prov.id);
        for (let k = 0; k < tpl.neighborIndices.length; k++) {
          const nbTpl = WORLD_PROVINCES[tpl.neighborIndices[k]];
          const nid = nbTpl.id;
          if (processedRevoltIds.has(nid)) continue;
          const nb = state.provinces[nid];
          if (
            nb &&
            nb.owner === occupier &&
            nbTpl.owner === coreOwner &&
            (nb.resistance ?? 0) >= 60 &&
            (garrisonDivsByProvOwner.get(`${nid}|${occupier}`) ?? 0) === 0
          ) {
            uprisingIds.push(nid);
            processedRevoltIds.add(nid);
          }
        }

        for (const uid of uprisingIds) {
          const up = state.provinces[uid];
          if (!up) continue;
          up.owner = coreOwner;
          delete up.resistance;
          delete up.compliance;
          if (baseInc[coreOwner]) baseInc[coreOwner].provs++;
          if (baseInc[occupier]) baseInc[occupier].provs = Math.max(0, baseInc[occupier].provs - 1);
        }
        syncStateControllers(state, tpl.stateId);

        // Displace any tiny cut-off occupier garrison that got overrun by the uprising
        if (ownDivsHere > 0) {
          for (const a of state.armies) {
            if (a.factionId === occupier && uprisingIds.includes(a.provinceId)) {
              const safePid = findNearestFriendlyProvince(state, occupier, a.provinceId);
              if (safePid && !uprisingIds.includes(safePid)) {
                a.provinceId = safePid;
                a.targetProvinceId = null;
                a.path = [];
                a.moveProgress = 0;
                a.morale = Math.max(20, a.morale - 25);
              }
            }
          }
        }

        // If the core nation was revived from annexation, restore a minimal provisional government & Liberation Militia
        const coreFac = state.factions[coreOwner];
        if (wasCoreEliminated && coreFac) {
          coreFac.resources.industry = Math.max(coreFac.resources.industry, 80);
          coreFac.resources.manpower = Math.max(coreFac.resources.manpower, 60);
          coreFac.resources.oil = Math.max(coreFac.resources.oil, 30);
          coreFac.resources.politicalPower = Math.max(coreFac.resources.politicalPower, 25);
          coreFac.stability = Math.max(coreFac.stability ?? 65, 65);
          if (getRelation(state, coreOwner, occupier) !== 'ally') {
            setRelation(state, coreOwner, occupier, 'war');
          }
          state.armies.push({
            id: `army_${state.nextId++}`,
            name: `${FACTIONS[coreOwner]?.shortName.en ?? coreOwner} Partisans`,
            factionId: coreOwner,
            provinceId: prov.id,
            targetProvinceId: null,
            path: [],
            moveProgress: 0,
            infantry: 1,
            armor: 0,
            artillery: 0,
            airSupport: 0,
            brigades: { infantry: 2, armor: 0, artillery: 0, airSupport: 0 },
            morale: 85,
            unsupplied: false,
            veterancy: 0,
            commandGroupId: null,
          });
          ensureFactionCommandStructure(state, coreOwner);
        }

        if (partisanNewsToday < 2) {
          const cntSuffixEn = uprisingIds.length > 1 ? ` (+${uprisingIds.length - 1} adjacent)` : '';
          const cntSuffixTh = uprisingIds.length > 1 ? ` (+${uprisingIds.length - 1} จังหวัดใกล้เคียง)` : '';
          state.newsLog.unshift({
            id: `news_${state.nextId++}`,
            day: currWholeDay,
            textEn: `PARTISAN UPRISING: ${FACTIONS[coreOwner]?.shortName.en ?? coreOwner} resistance liberated ${tpl.name.en}${cntSuffixEn} from ${FACTIONS[occupier]?.shortName.en ?? occupier}!`,
            textTh: `ขบวนการต่อต้านลุกฮือ: พลพรรค ${FACTIONS[coreOwner]?.shortName.th ?? coreOwner} ปลดปล่อย ${tpl.name.th}${cntSuffixTh} จาก ${FACTIONS[occupier]?.shortName.th ?? occupier}!`,
            type: 'partisan',
          });
          partisanNewsToday++;
        }
        uprisingsOccurred = true;
      }
    }

    if (uprisingsOccurred) {
      computeSupplyStatusFast(state);
    }

    checkCapitulationsAndTriggerPeace(state);
    checkCampaignOutcome(state);
    if (state.activePeaceConference) return;

    // Trigger canonical 1935-1940 FuyukiVerse crisis events
    let firedEvent: LoreEvent | null = null;
    for (const ev of LORE_EVENTS) {
      if (currWholeDay >= ev.triggerDay && !state.triggeredEventIds.includes(ev.id)) {
        if (!ev.targetFactions || ev.targetFactions.includes(state.playerFaction)) {
          state.triggeredEventIds.push(ev.id);
          applyEventWorldEffects(state, ev);
          firedEvent = ev;
          break;
        }
      }
    }

    // Recurring post-1939 dynamic geopolitical flashpoints every ~140 days
    if (
      !firedEvent &&
      currWholeDay >= 1650 &&
      currWholeDay - (state.lastDynamicCrisisDay ?? 1550) >= 140
    ) {
      const dynEv = triggerDynamicPost1939Crisis(state, currWholeDay);
      state.lastDynamicCrisisDay = currWholeDay;
      if (dynEv) {
        state.triggeredEventIds.push(dynEv.id);
        applyEventWorldEffects(state, dynEv);
        firedEvent = dynEv;
      }
    }

    if (firedEvent) {
      if (state.observeMode) {
        // Non-blocking Observe Mode: silently apply default choice without pausing the world!
        const defaultChoice = firedEvent.choices[0];
        if (defaultChoice) {
          resolveEventChoice(state, defaultChoice);
        }
      } else {
        state.activeEvent = firedEvent;
      }
    }
  }

  let aiBattlesResolved = false;
  for (const army of [...state.armies]) {
    if (!army.targetProvinceId) continue;
    // Skip if army was removed in an earlier battle this tick
    if (!state.armies.includes(army)) continue;

    // Unsupplied armies march 25% slower; Motorized Supply & State Infrastructure boost march speed
    const motor = FACTIONS[army.factionId]?.military.motorizedSupply ?? 0.3;
    const motorMult = 0.85 + motor * 0.45;
    const curProvTpl = PROVINCE_BY_ID.get(army.provinceId);
    const stInfra = curProvTpl ? (state.states?.[curProvTpl.stateId]?.infrastructure ?? 1) : 1;
    const infraSpeedMult = 1 + (Math.max(1, stInfra) - 1) * 0.1;
    const speedMult = (army.unsupplied ? 0.75 : 1.0) * motorMult * infraSpeedMult;
    army.moveProgress += dtDays * 0.52 * speedMult;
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

      // Guard against neutral trespass or DMZ violation while en route
      const destTpl = PROVINCE_BY_ID.get(destId);
      if (
        (destProv.owner !== army.factionId && rel === 'neutral') ||
        (destProv.owner === army.factionId && isStateDemilitarized(state, destTpl?.stateId))
      ) {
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
          const nextTpl = PROVINCE_BY_ID.get(nextHop);
          const nextRel = nextProv ? getRelation(state, army.factionId, nextProv.owner) : 'neutral';
          const blockedByDmz = Boolean(
            nextProv && nextProv.owner === army.factionId && isStateDemilitarized(state, nextTpl?.stateId)
          );
          if (
            nextProv &&
            !blockedByDmz &&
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
      defenders.sort((a, b) => getArmyTotalBrigades(b) - getArmyTotalBrigades(a));
      const primaryDefender = defenders[0] ?? null;

      const playerIsDefender =
        destProv.owner === state.playerFaction ||
        defenders.some((d) => d.factionId === state.playerFaction);

      if ((army.factionId === state.playerFaction || playerIsDefender) && !state.observeMode) {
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
          res.defenderRemaining,
          true
        );
        aiBattlesResolved = true;
      }
    }
  }

  if (aiBattlesResolved) {
    if (currWholeDay === prevWholeDay || currWholeDay % 2 === 0) {
      computeSupplyStatusFast(state);
    }
    checkCampaignOutcome(state);
  }

  // Advance Strategic Naval Fleets & Air Wings (Naval Battles, Sea-Lane Blockades, Air Interception & Strategic Bombing)
  tickNavalAndAirOperations(state, dtDays, currWholeDay > prevWholeDay, currWholeDay);

  if (state.newsLog.length > 60) {
    state.newsLog.length = 60;
  }
}

// ============================================================================
// GRAND STRATEGY NAVAL FLEETS & AIR WINGS OPERATIONS (v3.0)
// ============================================================================

export function buildStrategicFleet(
  state: StrategicState,
  factionId: FactionId,
  provinceId: string
): StrategicFleet | null {
  const prov = state.provinces[provinceId];
  if (!prov || prov.owner !== factionId || !isCoastalProvince(provinceId)) return null;
  const fac = state.factions[factionId];
  if (!fac) return null;
  if (
    fac.resources.industry < FLEET_BUILD_COST.ic ||
    fac.resources.manpower < FLEET_BUILD_COST.mp ||
    fac.resources.oil < FLEET_BUILD_COST.oil
  ) {
    return null;
  }

  fac.resources.industry -= FLEET_BUILD_COST.ic;
  fac.resources.manpower -= FLEET_BUILD_COST.mp;
  fac.resources.oil -= FLEET_BUILD_COST.oil;

  if (!state.fleets) state.fleets = [];
  // Reinforce existing fleet stationed in the port if under 80 vessels, else commission a new fleet
  const existing = state.fleets.find(
    (fl) => fl.factionId === factionId && fl.provinceId === provinceId && !fl.targetProvinceId && fl.vessels < 80
  );
  if (existing) {
    existing.vessels = Math.min(80, existing.vessels + FLEET_BUILD_COST.vessels);
    existing.hp = Math.min(existing.maxHp, existing.hp + 25);
    return existing;
  }

  const count = state.fleets.filter((fl) => fl.factionId === factionId).length + 1;
  const fleet: StrategicFleet = {
    id: `flt_${state.nextId++}`,
    name: `${FACTIONS[factionId]?.shortName.en ?? factionId} Fleet #${count}`,
    factionId,
    provinceId,
    targetProvinceId: null,
    moveProgress: 0,
    vessels: FLEET_BUILD_COST.vessels,
    hp: 100,
    maxHp: 100,
    mission: 'patrol',
  };
  state.fleets.push(fleet);
  return fleet;
}

export function orderFleetMove(
  state: StrategicState,
  fleetId: string,
  targetProvinceId: string
): boolean {
  const fleet = state.fleets?.find((fl) => fl.id === fleetId);
  if (!fleet || fleet.vessels <= 0 || fleet.provinceId === targetProvinceId) return false;
  if (!isCoastalProvince(targetProvinceId)) return false;

  const fromTpl = PROVINCE_BY_ID.get(fleet.provinceId);
  const targetProv = state.provinces[targetProvinceId];
  if (!fromTpl || !targetProv) return false;

  // Allow moving into friendly, allied, or hostile ('war') coastal zones (not neutral foreign ports)
  const rel = getRelation(state, fleet.factionId, targetProv.owner);
  if (targetProv.owner !== fleet.factionId && rel === 'neutral') return false;

  // Verify coastal/sea-lane reachability (fast bounded BFS across seaLinks & coastal neighbors)
  const fromIdx = PROVINCE_INDEX_BY_ID.get(fleet.provinceId);
  const targetIdx = PROVINCE_INDEX_BY_ID.get(targetProvinceId);
  if (fromIdx === undefined || targetIdx === undefined) return false;

  let reachable =
    fromTpl.seaLinkIndices.includes(targetIdx) ||
    fromTpl.neighborIndices.includes(targetIdx);

  if (!reachable) {
    // Allow open-ocean redeployment between any two ocean-linked ports (seaLinks.length > 0) or up to 16 coastal hops
    if (fromTpl.seaLinkIndices.length > 0 && (PROVINCE_BY_ID.get(targetProvinceId)?.seaLinkIndices.length ?? 0) > 0) {
      reachable = true;
    } else {
      const seen = new Set<number>([fromIdx]);
      const queue: Array<{ idx: number; dist: number }> = [{ idx: fromIdx, dist: 0 }];
      let head = 0;
      while (head < queue.length && !reachable) {
        const cur = queue[head++];
        if (cur.dist >= 16) continue;
        const ct = WORLD_PROVINCES[cur.idx];
        for (let k = 0; k < ct.seaLinkIndices.length; k++) {
          const ni = ct.seaLinkIndices[k];
          if (ni === targetIdx) {
            reachable = true;
            break;
          }
          if (!seen.has(ni)) {
            seen.add(ni);
            queue.push({ idx: ni, dist: cur.dist + 1 });
          }
        }
        if (reachable) break;
        for (let k = 0; k < ct.neighborIndices.length; k++) {
          const ni = ct.neighborIndices[k];
          if (ni === targetIdx) {
            reachable = true;
            break;
          }
          if (!seen.has(ni) && isCoastalProvince(WORLD_PROVINCES[ni].id)) {
            seen.add(ni);
            queue.push({ idx: ni, dist: cur.dist + 1 });
          }
        }
      }
    }
  }

  if (!reachable) return false;

  fleet.targetProvinceId = targetProvinceId;
  fleet.moveProgress = 0;
  return true;
}

export function setFleetMission(
  state: StrategicState,
  fleetId: string,
  mission: FleetMissionKind,
  skipSupplyRefresh = false
): boolean {
  const fleet = state.fleets?.find((fl) => fl.id === fleetId);
  if (!fleet) return false;
  if (fleet.mission === mission) return true;
  fleet.mission = mission;
  if (!skipSupplyRefresh) {
    computeSupplyStatus(state);
  }
  return true;
}

export function buildStrategicAirWing(
  state: StrategicState,
  factionId: FactionId,
  baseProvinceId: string,
  composition: 'fighter' | 'bomber' | 'mixed' = 'mixed'
): StrategicAirWing | null {
  const prov = state.provinces[baseProvinceId];
  const def = FACTIONS[factionId];
  if (!prov || prov.owner !== factionId) return null;
  if (!prov.hasAirbase && def?.capitalId !== baseProvinceId) return null;

  const fac = state.factions[factionId];
  if (!fac) return null;
  if (
    fac.resources.industry < AIR_WING_BUILD_COST.ic ||
    fac.resources.manpower < AIR_WING_BUILD_COST.mp ||
    fac.resources.oil < AIR_WING_BUILD_COST.oil
  ) {
    return null;
  }

  fac.resources.industry -= AIR_WING_BUILD_COST.ic;
  fac.resources.manpower -= AIR_WING_BUILD_COST.mp;
  fac.resources.oil -= AIR_WING_BUILD_COST.oil;

  if (!state.airWings) state.airWings = [];
  const addF = composition === 'fighter' ? 3 : composition === 'mixed' ? 2 : 1;
  const addB = composition === 'bomber' ? 3 : composition === 'mixed' ? 2 : 1;

  const existing = state.airWings.find(
    (w) => w.factionId === factionId && w.baseProvinceId === baseProvinceId && w.fighters + w.bombers < 14
  );
  if (existing) {
    existing.fighters += addF;
    existing.bombers += addB;
    existing.strength = Math.min(100, existing.strength + 25);
    return existing;
  }

  const count = state.airWings.filter((w) => w.factionId === factionId).length + 1;
  const wing: StrategicAirWing = {
    id: `air_${state.nextId++}`,
    name: `${def?.shortName.en ?? factionId} Air Wing #${count}`,
    factionId,
    baseProvinceId,
    targetProvinceId: null,
    fighters: addF,
    bombers: addB,
    strength: 100,
    mission: composition === 'bomber' ? 'cas' : 'air_superiority',
    rangeHops: 3,
  };
  state.airWings.push(wing);
  return wing;
}

export function rebaseAirWing(
  state: StrategicState,
  wingId: string,
  newBaseProvinceId: string
): boolean {
  const wing = state.airWings?.find((w) => w.id === wingId);
  if (!wing || wing.baseProvinceId === newBaseProvinceId) return false;
  const prov = state.provinces[newBaseProvinceId];
  if (!prov) return false;
  const rel = getRelation(state, wing.factionId, prov.owner);
  if (prov.owner !== wing.factionId && rel !== 'ally') return false;
  const isCap = FACTIONS[prov.owner]?.capitalId === newBaseProvinceId;
  if (!prov.hasAirbase && !isCap) return false;

  wing.baseProvinceId = newBaseProvinceId;
  wing.targetProvinceId = null;
  return true;
}

export function setAirWingMission(
  state: StrategicState,
  wingId: string,
  mission: AirMissionKind,
  targetProvinceId?: string | null
): boolean {
  const wing = state.airWings?.find((w) => w.id === wingId);
  if (!wing) return false;
  if (targetProvinceId) {
    const reach = getProvincesWithinHops(wing.baseProvinceId, wing.rangeHops || 3);
    if (!reach.has(targetProvinceId)) return false;
    wing.targetProvinceId = targetProvinceId;
  } else if (mission !== 'strategic_bombing') {
    wing.targetProvinceId = null;
  }
  wing.mission = mission;
  return true;
}

/**
 * Computes starting Tactical RTS naval & air reinforcements contributed by
 * friendly Grand Strategy Fleets (on battle coast / sea-link) & Air Wings (within 3 hops).
 */
export function getSupportingNavalAndAirForProvince(
  state: StrategicState,
  factionId: FactionId,
  provinceId: string
): {
  monitors: number;
  gunboats: number;
  fighters: number;
  diveBombers: number;
} {
  let monitors = 0;
  let gunboats = 0;
  let fighters = 0;
  let diveBombers = 0;

  if (isCoastalProvince(provinceId) && state.fleets) {
    const tpl = PROVINCE_BY_ID.get(provinceId);
    const reach = new Set<string>([provinceId, ...(tpl?.seaLinks ?? [])]);
    let vessels = 0;
    for (const fl of state.fleets) {
      if (fl.vessels <= 0 || fl.hp <= 0) continue;
      if (fl.factionId !== factionId && getRelation(state, factionId, fl.factionId) !== 'ally') continue;
      if (reach.has(fl.provinceId)) {
        vessels += fl.vessels;
      }
    }
    if (vessels >= 10) {
      monitors = Math.min(2, Math.floor(vessels / 22) + 1);
      gunboats = Math.min(2, Math.floor(vessels / 15));
    }
  }

  if (state.airWings) {
    let fSq = 0;
    let bSq = 0;
    for (const w of state.airWings) {
      if (w.strength <= 15 || w.mission === 'standby') continue;
      if (w.factionId !== factionId && getRelation(state, factionId, w.factionId) !== 'ally') continue;
      const reach = getProvincesWithinHops(w.baseProvinceId, w.rangeHops || 3);
      if (reach.has(provinceId)) {
        fSq += w.fighters;
        bSq += w.bombers;
      }
    }
    if (fSq >= 1) fighters = Math.min(2, Math.ceil(fSq / 4));
    if (bSq >= 1) diveBombers = Math.min(2, Math.ceil(bSq / 4));
  }

  return { monitors, gunboats, fighters, diveBombers };
}

function tickNavalAndAirOperations(
  state: StrategicState,
  dtDays: number,
  crossedDay: boolean,
  currWholeDay: number
): void {
  let supplyNeedsRefresh = false;

  // 1. Advance moving Strategic Fleets
  if (state.fleets && state.fleets.length > 0) {
    for (const fl of state.fleets) {
      if (!fl.targetProvinceId || fl.vessels <= 0) continue;
      fl.moveProgress += dtDays * 0.65;
      if (fl.moveProgress >= 1) {
        fl.provinceId = fl.targetProvinceId;
        fl.targetProvinceId = null;
        fl.moveProgress = 0;
        supplyNeedsRefresh = true;
      }
    }
  }

  if (!crossedDay) {
    return;
  }

  // 2. Daily Naval Battles & Port Repair
  if (state.fleets && state.fleets.length > 0) {
    const byProv = new Map<string, StrategicFleet[]>();
    for (const fl of state.fleets) {
      if (fl.vessels <= 0) continue;
      // Gentle repair when docked in friendly port
      const prov = state.provinces[fl.provinceId];
      if (prov && prov.owner === fl.factionId && fl.hp < fl.maxHp) {
        fl.hp = Math.min(fl.maxHp, fl.hp + 3);
      }
      let list = byProv.get(fl.provinceId);
      if (!list) {
        list = [];
        byProv.set(fl.provinceId, list);
      }
      list.push(fl);
    }

    let navalNews = 0;
    for (const [provId, localFleets] of byProv) {
      if (localFleets.length < 2) continue;
      for (let i = 0; i < localFleets.length; i++) {
        for (let j = i + 1; j < localFleets.length; j++) {
          const a = localFleets[i];
          const b = localFleets[j];
          if (a.vessels <= 0 || b.vessels <= 0) continue;
          if (getRelation(state, a.factionId, b.factionId) !== 'war') continue;

          const pwrA = a.vessels * (a.hp / 100);
          const pwrB = b.vessels * (b.hp / 100);
          const lossA = Math.max(1, Math.round(pwrB * 0.08));
          const lossB = Math.max(1, Math.round(pwrA * 0.08));
          a.vessels = Math.max(0, a.vessels - lossA);
          b.vessels = Math.max(0, b.vessels - lossB);
          a.hp = Math.max(10, a.hp - 12);
          b.hp = Math.max(10, b.hp - 12);
          supplyNeedsRefresh = true;

          if (navalNews < 2) {
            const pName = PROVINCE_BY_ID.get(provId)?.name.en ?? provId;
            state.newsLog.unshift({
              id: `news_${state.nextId++}`,
              day: currWholeDay,
              textEn: `NAVAL ENGAGEMENT off ${pName}: ${a.name} (-${lossA} ships) clashed with ${b.name} (-${lossB} ships).`,
              textTh: `ยุทธนาวีใกล้ ${pName}: ${a.name} (เสีย ${lossA} ลำ) ปะทะกับ ${b.name} (เสีย ${lossB} ลำ)`,
              type: 'battle',
            });
            navalNews++;
          }
        }
      }
    }
    state.fleets = state.fleets.filter((fl) => fl.vessels > 0);
  }

  // 3. Daily Air Superiority Interception, Strategic Bombing & Readiness Recovery
  if (state.airWings && state.airWings.length > 0) {
    let bombNews = 0;
    for (const wing of state.airWings) {
      // Relocate automatically if base province was lost
      const baseProv = state.provinces[wing.baseProvinceId];
      if (!baseProv || (baseProv.owner !== wing.factionId && getRelation(state, wing.factionId, baseProv.owner) !== 'ally')) {
        const capId = FACTIONS[wing.factionId]?.capitalId;
        if (capId && state.provinces[capId]?.owner === wing.factionId) {
          wing.baseProvinceId = capId;
        } else {
          wing.strength = 0;
          continue;
        }
      }

      if (wing.mission === 'standby') {
        wing.strength = Math.min(100, wing.strength + 4);
        continue;
      }

      // Strategic Bombing mission (every 5 days on hostile target within 3 hops)
      if (wing.mission === 'strategic_bombing' && wing.bombers > 0 && wing.strength >= 25 && currWholeDay % 5 === 0) {
        const reach = getProvincesWithinHops(wing.baseProvinceId, wing.rangeHops || 3);
        let targetId = wing.targetProvinceId;
        if (!targetId || !reach.has(targetId) || !state.provinces[targetId] || getRelation(state, wing.factionId, state.provinces[targetId].owner) !== 'war') {
          // Pick best hostile factory/fort target in 3-hop range
          targetId = null;
          let bestVal = 0;
          for (const pid of reach) {
            const p = state.provinces[pid];
            if (!p || getRelation(state, wing.factionId, p.owner) !== 'war') continue;
            const val = p.factories * 3 + p.forts * 2;
            if (val > bestVal) {
              bestVal = val;
              targetId = pid;
            }
          }
          wing.targetProvinceId = targetId;
        }

        if (targetId && state.provinces[targetId]) {
          const tp = state.provinces[targetId];
          const tpTpl = PROVINCE_BY_ID.get(targetId);
          const targetSt = tpTpl ? state.states?.[tpTpl.stateId] : undefined;
          const aaLevel = targetSt?.antiAir ?? 0;
          const aaMitigation = Math.max(0.4, 1 - aaLevel * 0.12);
          // Check opposing fighters defending targetId
          let interceptorStrength = 0;
          for (const opp of state.airWings) {
            if (opp.strength <= 15 || opp.fighters <= 0 || opp.mission !== 'air_superiority') continue;
            if (getRelation(state, wing.factionId, opp.factionId) !== 'war') continue;
            if (getProvincesWithinHops(opp.baseProvinceId, opp.rangeHops || 3).has(targetId)) {
              interceptorStrength += opp.fighters * (opp.strength / 100);
              opp.strength = Math.max(15, opp.strength - 3);
            }
          }
          wing.strength = Math.max(
            15,
            wing.strength - Math.min(22, 2 + Math.round(interceptorStrength * 1.4) + aaLevel * 2)
          );
          if (wing.bombers * (wing.strength / 100) * aaMitigation > interceptorStrength * 0.8) {
            if (tp.forts > 0) {
              tp.forts = Math.max(0, tp.forts - 1);
            } else if (targetSt && targetSt.milFactories > 1) {
              targetSt.milFactories = Math.max(1, targetSt.milFactories - 1);
            } else if (targetSt && targetSt.civFactories > 1) {
              targetSt.civFactories = Math.max(1, targetSt.civFactories - 1);
            } else if (tp.factories > 1) {
              tp.factories = Math.max(1, tp.factories - 1);
            }
            if (bombNews < 1) {
              const pName = tpTpl?.name.en ?? targetId;
              state.newsLog.unshift({
                id: `news_${state.nextId++}`,
                day: currWholeDay,
                textEn: `STRATEGIC BOMBING: ${wing.name} struck fortifications & industry in ${pName}${aaLevel > 0 ? ` (AA Lv.${aaLevel} engaged)` : ''}.`,
                textTh: `การทิ้งระเบิดทางยุทธศาสตร์: ${wing.name} โจมตีป้อมปราการและโรงงานใน ${pName}${aaLevel > 0 ? ` (ปตอ. ระดับ ${aaLevel} ยิงสกัด)` : ''}`,
                type: 'battle',
              });
              bombNews++;
            }
          }
        }
      } else {
        // Gentle readiness replenishment on air_superiority / cas
        wing.strength = Math.min(100, wing.strength + 1.5);
      }
    }
    state.airWings = state.airWings.filter((w) => w.strength > 0);
  }

  if (supplyNeedsRefresh && currWholeDay % 5 === 0) {
    computeSupplyStatus(state);
  }
}
