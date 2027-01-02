import { ALL_FACTION_IDS, FACTIONS, FactionId } from '../../data/factions';
import { PROVINCE_BY_ID, WORLD_PROVINCES } from '../../data/worldMap';
import { TECH_TREE } from '../../data/techTree';
import { ArmyGroup, ProvinceState, StrategicState, relationKey } from './types';
import {
  BRIGADES_PER_DIVISION,
  autoAssignTheaters,
  buildInProvince,
  buildInState,
  buildStrategicAirWing,
  buildStrategicFleet,
  computeFactionUpkeep,
  consolidateProvinceArmies,
  declareWarWithBlocCallToArms,
  demobilizeSurplusBrigades,
  ensureFactionCommandStructure,
  getArmyTotalBrigades,
  getFastProvinceArray,
  getProvinceCoreOwner,
  getRelation,
  isTruceActive,
  orderArmyMove,
  orderFleetMove,
  pacifyProvince,
  performDiplomacyAction,
  recruitBrigade,
  recruitDivision,
  reinforceArmy,
  setAirWingMission,
  setFleetMission,
  startResearch,
} from './strategicEngine';
import { getProvincesWithinHops, isCoastalProvince } from './autoResolve';

export type StrategicAiDifficulty = 'recruit' | 'commander' | 'marshal';

interface DifficultyProfile {
  icBuildThreshold: number;
  minAttackStrength: number;
  minOddsRatio: number;
  redeployInterior: boolean;
  reinforceDamaged: boolean;
  skipModulo: number;
}

const AI_PROFILES: Record<StrategicAiDifficulty, DifficultyProfile> = {
  recruit: {
    icBuildThreshold: 340,
    minAttackStrength: 6,
    minOddsRatio: 1.15,
    redeployInterior: false,
    reinforceDamaged: false,
    skipModulo: 2,
  },
  commander: {
    icBuildThreshold: 250,
    minAttackStrength: 4,
    minOddsRatio: 0.95,
    redeployInterior: true,
    reinforceDamaged: true,
    skipModulo: 1,
  },
  marshal: {
    icBuildThreshold: 190,
    minAttackStrength: 3,
    minOddsRatio: 0.85,
    redeployInterior: true,
    reinforceDamaged: true,
    skipModulo: 1,
  },
};

function armyStrength(a: ArmyGroup): number {
  const b = a.brigades;
  const inf = b ? b.infantry / BRIGADES_PER_DIVISION : a.infantry;
  const arm = b ? b.armor / BRIGADES_PER_DIVISION : a.armor;
  const art = b ? b.artillery / BRIGADES_PER_DIVISION : a.artillery;
  const air = b ? b.airSupport / BRIGADES_PER_DIVISION : a.airSupport;
  const raw = inf + arm * 2.2 + art * 1.6 + air * 1.5;
  return a.unsupplied ? raw * 0.65 : raw;
}

/**
 * Autonomous Bot Diplomacy Pulse (runs every 10 campaign days):
 * - Bloc consolidation (invite_bloc)
 * - Regional & Great Power war declarations with Bloc Call-to-Arms
 * - Wartime Allied Lend-Lease shipments
 * - War-exhaustion / stalemate ceasefires
 */
function runAutonomousBotDiplomacy(
  state: StrategicState,
  ownedByFaction: Map<FactionId, ProvinceState[]>,
  neighborsByFaction: Map<FactionId, Set<FactionId>>,
  strengthByFaction: Map<FactionId, number>
): void {
  const wholeDay = Math.floor(state.day);
  if (wholeDay <= 10 || wholeDay % 10 !== 0) return;

  const worldTension = state.worldTension ?? 18;

  // Count active wars per faction
  const warCount = new Map<FactionId, number>();
  const activeWarPairs: Array<[FactionId, FactionId, string]> = [];
  for (const [key, rel] of Object.entries(state.relations)) {
    if (rel !== 'war') continue;
    const [a, b] = key.split('|') as [FactionId, FactionId];
    if (!a || !b) continue;
    warCount.set(a, (warCount.get(a) ?? 0) + 1);
    warCount.set(b, (warCount.get(b) ?? 0) + 1);
    activeWarPairs.push([a, b, key]);
  }

  // 1. War-Exhaustion & Stalemate Ceasefires (max 2 per pulse)
  let peaceSigned = 0;
  for (const [a, b, key] of activeWarPairs) {
    if (peaceSigned >= 2) break;
    if (a === state.playerFaction || b === state.playerFaction) continue;
    const startDay = state.warStartDays?.[key] ?? 0;
    const duration = wholeDay - startDay;
    if (duration < 180) continue;

    const fa = state.factions[a];
    const fb = state.factions[b];
    if (!fa || !fb) continue;
    const aExhausted =
      (fa.stability ?? 80) < 40 ||
      (fa.deficitDays ?? 0) >= 10 ||
      (fa.lastUpkeep?.avgResistance ?? 0) >= 52;
    const bExhausted =
      (fb.stability ?? 80) < 40 ||
      (fb.deficitDays ?? 0) >= 10 ||
      (fb.lastUpkeep?.avgResistance ?? 0) >= 52;
    const staleLongWar = duration >= 360 && ((fa.lastUpkeep?.inDeficit ?? false) || (fb.lastUpkeep?.inDeficit ?? false));

    if ((aExhausted && bExhausted) || staleLongWar || (duration >= 220 && (aExhausted || bExhausted))) {
      // Ensure exhausted actor can afford ceasefire PP so bankrupt bots don't lock in zombie wars
      const actor = aExhausted ? a : b;
      const target = actor === a ? b : a;
      if (state.factions[actor].resources.politicalPower < 40) {
        state.factions[actor].resources.politicalPower = 40;
      }
      if (performDiplomacyAction(state, actor, target, 'offer_peace')) {
        peaceSigned++;
      }
    }
  }

  // 2. Allied Lend-Lease Support (max 1 per pulse)
  let lendLeaseSent = 0;
  for (const fid of ALL_FACTION_IDS) {
    if (lendLeaseSent >= 1) break;
    if (fid === state.playerFaction) continue;
    const fac = state.factions[fid];
    if (!fac || fac.blocId === 'NON_ALIGNED') continue;
    if (fac.lastUpkeep?.inDeficit) continue;
    if (fac.resources.industry < 550 || fac.resources.oil < 220) continue;

    for (const allyId of ALL_FACTION_IDS) {
      if (allyId === fid || allyId === state.playerFaction) continue;
      if (getRelation(state, fid, allyId) !== 'ally') continue;
      if ((warCount.get(allyId) ?? 0) === 0) continue;
      const allyFac = state.factions[allyId];
      if (!allyFac) continue;
      if (allyFac.resources.industry < 260 || allyFac.resources.oil < 100 || allyFac.lastUpkeep?.inDeficit) {
        if (performDiplomacyAction(state, fid, allyId, 'lend_lease')) {
          state.newsLog.unshift({
            id: `news_${state.nextId++}`,
            day: wholeDay,
            textEn: `Lend-Lease convoy: ${FACTIONS[fid]?.shortName.en ?? fid} shipped industrial & fuel aid to wartime ally ${FACTIONS[allyId]?.shortName.en ?? allyId}.`,
            textTh: `ขบวนส่งยุทธปัจจัย Lend-Lease: ${FACTIONS[fid]?.shortName.th ?? fid} ส่งเสบียงอุตสาหกรรมและน้ำมันช่วยพันธมิตร ${FACTIONS[allyId]?.shortName.th ?? allyId}`,
            type: 'economy',
          });
          lendLeaseSent++;
          break;
        }
      }
    }
  }

  // 3. Great Power Bloc Invitations (max 1 per pulse when WT >= 15)
  if (worldTension >= 15) {
    const startIdx = Math.floor(wholeDay / 10) % ALL_FACTION_IDS.length;
    for (let k = 0; k < ALL_FACTION_IDS.length; k++) {
      const fid = ALL_FACTION_IDS[(startIdx + k) % ALL_FACTION_IDS.length];
      if (fid === state.playerFaction) continue;
      const def = FACTIONS[fid];
      const fac = state.factions[fid];
      if (!def || !fac || def.tier !== 'great_power' || fac.blocId === 'NON_ALIGNED') continue;
      if (fac.resources.politicalPower < 60 || fac.lastUpkeep?.inDeficit) continue;
      if ((ownedByFaction.get(fid)?.length ?? 0) === 0) continue;

      const neighbors = neighborsByFaction.get(fid);
      if (!neighbors) continue;
      let invited = false;
      for (const targetId of neighbors) {
        if (targetId === state.playerFaction && state.observeMode) continue;
        if (targetId === state.playerFaction) continue; // don't force-convert player bloc without consent
        const tFac = state.factions[targetId];
        if (!tFac || tFac.blocId !== 'NON_ALIGNED') continue;
        if (getRelation(state, fid, targetId) !== 'neutral') continue;
        if ((ownedByFaction.get(targetId)?.length ?? 0) === 0) continue;
        if (performDiplomacyAction(state, fid, targetId, 'invite_bloc')) {
          state.worldTension = Math.min(100, (state.worldTension ?? 18) + 2);
          invited = true;
          break;
        }
      }
      if (invited) break;
    }
  }

  // 4. Autonomous Bot War Declarations with Bloc Call-to-Arms (max 1 new war every 20 days)
  if (wholeDay >= 30 && wholeDay % 20 === 0 && worldTension >= 20) {
    const startIdx = (Math.floor(wholeDay / 20) * 7) % ALL_FACTION_IDS.length;
    for (let k = 0; k < ALL_FACTION_IDS.length; k++) {
      const fid = ALL_FACTION_IDS[(startIdx + k) % ALL_FACTION_IDS.length];
      if (fid === state.playerFaction) continue;
      const fac = state.factions[fid];
      const def = FACTIONS[fid];
      if (!fac || !def) continue;
      const ownedCount = ownedByFaction.get(fid)?.length ?? 0;
      if (ownedCount < 2) continue;
      if ((warCount.get(fid) ?? 0) >= 2) continue;
      if (fac.resources.politicalPower < 30 || (fac.stability ?? 80) < 55 || fac.lastUpkeep?.inDeficit) {
        continue;
      }
      // Overextension guard: consolidate restless non-core conquests before starting new wars
      const nonCoreCount = fac.lastUpkeep?.occupiedNonCoreCount ?? 0;
      const avgRes = fac.lastUpkeep?.avgResistance ?? 0;
      if (avgRes >= 38 || (nonCoreCount > 8 && nonCoreCount > ownedCount * 0.55)) {
        continue;
      }

      const myStr = strengthByFaction.get(fid) ?? 0;
      if (myStr < 4) continue;

      const neighbors = neighborsByFaction.get(fid);
      if (!neighbors || neighbors.size === 0) continue;

      let bestTarget: FactionId | null = null;
      let bestTargetScore = -Infinity;

      for (const nid of neighbors) {
        if (nid === state.playerFaction && state.observeMode) continue;
        if (getRelation(state, fid, nid) !== 'neutral') continue;
        if (isTruceActive(state, fid, nid)) continue;
        if ((ownedByFaction.get(nid)?.length ?? 0) === 0) continue;

        const targetDef = FACTIONS[nid];
        const isGreatClash = def.tier === 'great_power' && targetDef?.tier === 'great_power';
        if (isGreatClash && worldTension < 38) continue;

        const theirStr = Math.max(1, strengthByFaction.get(nid) ?? 1);
        const ratio = myStr / theirStr;
        if (ratio < 1.15) continue;

        // Rival-bloc tensions strongly prefer targeting rival ideological blocs
        const rivalBlocBonus =
          fac.blocId !== 'NON_ALIGNED' &&
          state.factions[nid]?.blocId !== 'NON_ALIGNED' &&
          fac.blocId !== state.factions[nid]?.blocId
            ? 25
            : 0;
        const score = ratio * 15 + rivalBlocBonus + (isGreatClash ? 12 : 0);
        if (score > bestTargetScore) {
          bestTargetScore = score;
          bestTarget = nid;
        }
      }

      if (bestTarget) {
        fac.resources.politicalPower = Math.max(0, fac.resources.politicalPower - 25);
        const declared = declareWarWithBlocCallToArms(state, fid, bestTarget);
        if (declared) break;
      }
    }
  }
}

/**
 * Frontline-aware O(P + A) Strategic AI across all 54 nations and 10,986 provinces / 842 states.
 * Enforces fiscal upkeep discipline, Force Limit compliance, autonomous bot diplomacy,
 * HOI4 State vs Province construction, mandatory <=24-div Army consolidation, and Theater staff automation.
 */
export function runStrategicAI(
  state: StrategicState,
  difficulty: StrategicAiDifficulty = 'commander'
): void {
  const profile = AI_PROFILES[difficulty] ?? AI_PROFILES.commander;
  if (profile.skipModulo > 1 && Math.floor(state.day) % profile.skipModulo !== 0) {
    return;
  }

  // First execute player's opted-in Strategic Theater auto-assignments (if any)
  autoAssignTheaters(state, state.playerFaction);

  const ownedByFaction = new Map<FactionId, ProvinceState[]>();
  const frontlineByFaction = new Map<FactionId, ProvinceState[]>();
  const restlessByFaction = new Map<FactionId, ProvinceState[]>();
  const neighborsByFaction = new Map<FactionId, Set<FactionId>>();
  const armiesByProvince = new Map<string, ArmyGroup[]>();
  const strengthByFaction = new Map<FactionId, number>();
  const provArr = getFastProvinceArray(state);

  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const prov = provArr[i];
    if (!prov) continue;
    const tpl = WORLD_PROVINCES[i];
    const owner = prov.owner;

    let list = ownedByFaction.get(owner);
    if (!list) {
      list = [];
      ownedByFaction.set(owner, list);
    }
    list.push(prov);

    if (owner !== tpl.owner && (prov.resistance ?? 0) >= 45) {
      let rl = restlessByFaction.get(owner);
      if (!rl) {
        rl = [];
        restlessByFaction.set(owner, rl);
      }
      rl.push(prov);
    }

    let touchesEnemy = false;
    const nbs = tpl.neighborIndices;
    for (let k = 0; k < nbs.length; k++) {
      const np = provArr[nbs[k]];
      if (!np || np.owner === owner) continue;
      let nbSet = neighborsByFaction.get(owner);
      if (!nbSet) {
        nbSet = new Set();
        neighborsByFaction.set(owner, nbSet);
      }
      nbSet.add(np.owner);
      if (getRelation(state, owner, np.owner) === 'war') {
        touchesEnemy = true;
      }
    }
    if (!touchesEnemy) {
      const seas = tpl.seaLinkIndices;
      for (let k = 0; k < seas.length; k++) {
        const np = provArr[seas[k]];
        if (np && np.owner !== owner && getRelation(state, owner, np.owner) === 'war') {
          touchesEnemy = true;
          break;
        }
      }
    }
    if (touchesEnemy) {
      let fl = frontlineByFaction.get(owner);
      if (!fl) {
        fl = [];
        frontlineByFaction.set(owner, fl);
      }
      fl.push(prov);
    }
  }

  for (const army of state.armies) {
    strengthByFaction.set(
      army.factionId,
      (strengthByFaction.get(army.factionId) ?? 0) + armyStrength(army)
    );
  }

  // 0. Autonomous Bot Diplomacy (Wars + Bloc Call-to-Arms, Invites, Lend-Lease, Ceasefires)
  runAutonomousBotDiplomacy(state, ownedByFaction, neighborsByFaction, strengthByFaction);

  // 1. Fiscal Discipline, Peacetime Demobilization, State/Province Construction, Research & Controlled Recruitment
  for (const fid of ALL_FACTION_IDS) {
    if (fid === state.playerFaction) continue;
    const fac = state.factions[fid];
    const ownedProvs = ownedByFaction.get(fid);
    if (!fac || !ownedProvs || ownedProvs.length === 0) continue;

    const upkeep = fac.lastUpkeep ?? computeFactionUpkeep(state, fid);
    const netIc = fac.lastNetIncome?.ic ?? 2;
    const netOil = fac.lastNetIncome?.oil ?? 1;

    // Mandatory same-province consolidation BEFORE recruitment or movement (eliminates stack pileups)
    consolidateProvinceArmies(state, fid);
    ensureFactionCommandStructure(state, fid);

    // If 4+ full-cap idle armies still sit on one tile, spread excess stacks across neighboring friendly provinces
    const idleByProv = new Map<string, ArmyGroup[]>();
    for (const a of state.armies) {
      if (a.factionId !== fid || a.targetProvinceId) continue;
      const list = idleByProv.get(a.provinceId);
      if (list) list.push(a);
      else idleByProv.set(a.provinceId, [a]);
    }
    for (const [pid, list] of idleByProv) {
      if (list.length <= 3) continue;
      const tpl = PROVINCE_BY_ID.get(pid);
      if (!tpl) continue;
      const friendlyNeighbors = tpl.neighbors.filter(
        (nb) => state.provinces[nb]?.owner === fid && (idleByProv.get(nb)?.length ?? 0) < 2
      );
      if (friendlyNeighbors.length === 0) continue;
      for (let i = 3; i < list.length; i++) {
        const dest = friendlyNeighbors[(i - 3) % friendlyNeighbors.length];
        orderArmyMove(state, list[i].id, dest);
      }
    }

    // Research (avoid bankrupting IC when in deficit)
    if (!fac.activeResearch && !upkeep.inDeficit) {
      const nextTech = TECH_TREE.find(
        (t) =>
          !fac.unlockedTechs.includes(t.id) &&
          (!t.prereq || fac.unlockedTechs.includes(t.prereq)) &&
          fac.resources.industry >= t.costIC + 40 &&
          fac.resources.politicalPower >= t.costPP
      );
      if (nextTech) startResearch(state, fid, nextTech.id);
    }

    // Military Police pacification sweep on restless non-core provinces when holding spare PP & MP
    if (!upkeep.inDeficit && fac.resources.politicalPower >= 45 && fac.resources.manpower >= 60) {
      const restlessList = restlessByFaction.get(fid);
      const restlessProv = restlessList?.find((p) => (p.resistance ?? 0) >= 48);
      if (restlessProv) {
        pacifyProvince(state, fid, restlessProv.id);
      }
    }

    const frontProvs = frontlineByFaction.get(fid) ?? [];
    const atWar = frontProvs.length > 0;

    // Peacetime fiscal demobilization if over 90% Force Limit or running negative net IC
    if (!atWar && (upkeep.totalDivisions > upkeep.forceLimit * 0.9 || (netIc < 0 && upkeep.totalDivisions > 2))) {
      demobilizeSurplusBrigades(state, fid, 3, true);
      continue;
    }

    // Never recruit when in deficit, near Force Limit, or unable to afford ongoing upkeep
    const canSustainNewTroops =
      !upkeep.inDeficit &&
      upkeep.totalDivisions < upkeep.forceLimit * (atWar ? 0.98 : 0.78) &&
      netIc >= 1.5;

    if (atWar) {
      const undefendedFront = frontProvs.find(
        (p) => !state.armies.some((a) => a.provinceId === p.id && a.factionId === fid)
      );
      const recruitTarget = undefendedFront ?? frontProvs[Math.floor(state.day) % frontProvs.length];

      if (canSustainNewTroops && fac.resources.industry >= profile.icBuildThreshold) {
        const useArmor = fac.resources.oil > 160 && netOil >= 1.0 && fac.resources.industry >= 180;
        const useArt = fac.resources.industry >= 140 && difficulty === 'marshal';
        const template = useArmor ? 'armor' : useArt ? 'artillery' : 'infantry';

        const roomDivs = upkeep.forceLimit - upkeep.totalDivisions;
        const recruited =
          roomDivs >= 2
            ? recruitDivision(state, fid, recruitTarget.id, template)
            : recruitBrigade(state, fid, recruitTarget.id, template);
        if (!recruited && recruitTarget.forts < 3 && difficulty !== 'recruit') {
          buildInProvince(state, fid, recruitTarget.id, 'fort');
        }
      } else if (!upkeep.inDeficit && fac.resources.industry >= 160) {
        const stId = recruitTarget.stateId ?? PROVINCE_BY_ID.get(recruitTarget.id)?.stateId;
        const stRt = stId ? state.states?.[stId] : undefined;
        if (stId && stRt && stRt.controller === fid && stRt.antiAir < 2 && Math.floor(state.day) % 6 === 0) {
          buildInState(state, fid, stId, 'anti_air');
        } else if (recruitTarget.forts < 4) {
          buildInProvince(state, fid, recruitTarget.id, 'fort');
        } else if (!recruitTarget.supplyDepot && recruitTarget.vp >= 3) {
          buildInProvince(state, fid, recruitTarget.id, 'supply_depot');
        }
      }
    } else if (fac.resources.industry > profile.icBuildThreshold + 30) {
      const targetProv = ownedProvs[Math.floor(state.day) % ownedProvs.length];
      const stId = targetProv.stateId ?? PROVINCE_BY_ID.get(targetProv.id)?.stateId;
      const stRt = stId ? state.states?.[stId] : undefined;
      let built = false;
      if (stId && stRt && stRt.controller === fid) {
        if (netOil < 2 && stRt.fuelRefinery < 2) {
          built = buildInState(state, fid, stId, 'fuel_refinery');
        } else if (stRt.civFactories < 5) {
          built = buildInState(state, fid, stId, 'civ_factory');
        } else if (stRt.milFactories < 4) {
          built = buildInState(state, fid, stId, 'mil_factory');
        } else if (stRt.infrastructure < 4) {
          built = buildInState(state, fid, stId, 'infrastructure');
        } else if (stRt.airbaseLevel < 2) {
          built = buildInState(state, fid, stId, 'airbase');
        }
      }
      if (!built && isCoastalProvince(targetProv.id) && (targetProv.navalPort ?? 0) < 3) {
        built = buildInProvince(state, fid, targetProv.id, 'naval_port');
      }
      if (!built && targetProv.forts < 2) {
        built = buildInProvince(state, fid, targetProv.id, 'fort');
      }
      if (!built && canSustainNewTroops) {
        const template = fac.resources.oil > 160 && netOil >= 1.0 ? 'armor' : 'infantry';
        recruitBrigade(state, fid, targetProv.id, template);
      }
    }
  }

  // Rebuild fresh province-army index AFTER consolidation & recruitment
  for (const army of state.armies) {
    let arr = armiesByProvince.get(army.provinceId);
    if (!arr) {
      arr = [];
      armiesByProvince.set(army.provinceId, arr);
    }
    arr.push(army);
  }

  // 2. Strategic Theater Staff Execution + Frontline Tactical Operations
  for (const fid of ALL_FACTION_IDS) {
    if (fid === state.playerFaction) continue;
    const owned = ownedByFaction.get(fid);
    if (!owned || owned.length === 0) continue;
    const front = frontlineByFaction.get(fid) ?? [];
    const atWar = front.length > 0;
    const theaters = state.theaters?.filter((t) => t.factionId === fid) ?? [];
    for (const th of theaters) {
      th.autoAssign = true;
      th.stance = atWar ? 'advance' : 'defend';
    }
    if (atWar || Math.floor(state.day) % 15 === 0) {
      autoAssignTheaters(state, fid, {
        ownedProvs: owned,
        warBorderProvs: front,
        armiesByProvince,
      });
    }
  }

  // Secondary tactical pass: reinforce damaged, breakout encircled armies, seize undefended capitals
  for (const army of [...state.armies]) {
    if (army.factionId === state.playerFaction || army.targetProvinceId) continue;
    if (!state.armies.includes(army)) continue;

    const fac = state.factions[army.factionId];
    const inDeficit = fac?.lastUpkeep?.inDeficit ?? false;

    // Field reinforce battered armies if supplied and solvent
    if (
      profile.reinforceDamaged &&
      !inDeficit &&
      !army.unsupplied &&
      army.morale < 65 &&
      (fac?.lastUpkeep?.totalDivisions ?? 0) < (fac?.lastUpkeep?.forceLimit ?? 6)
    ) {
      reinforceArmy(state, army.id);
    }

    const tpl = PROVINCE_BY_ID.get(army.provinceId);
    if (!tpl) continue;
    const links = [...tpl.neighbors, ...tpl.seaLinks];

    // If unsupplied, break out toward a friendly supplied province instead of suicidal attacks
    if (army.unsupplied) {
      const escapeTarget = links.find((nid) => {
        const np = state.provinces[nid];
        return np && (np.owner === army.factionId || getRelation(state, army.factionId, np.owner) === 'ally');
      });
      if (escapeTarget) {
        orderArmyMove(state, army.id, escapeTarget);
        continue;
      }
    }

    // Score adjacent hostile provinces: favor pocket-closing, core liberation, cohesive frontlines & avoid snaking/reckless ocean hops
    const myStr = armyStrength(army);
    const facDef = FACTIONS[army.factionId];
    const isNavalCapable =
      facDef?.tier === 'great_power' || (facDef?.military.navyVessels ?? 0) >= 15;
    const landNeighborSet = new Set(tpl.neighbors);
    let bestHostileId: string | null = null;
    let bestScore = -Infinity;

    for (const nid of links) {
      const np = state.provinces[nid];
      if (!np || getRelation(state, army.factionId, np.owner) !== 'war') continue;

      const isSeaHop = !landNeighborSet.has(nid);
      const defenders = (armiesByProvince.get(nid) ?? []).filter(
        (d) => d.factionId === np.owner || getRelation(state, d.factionId, np.owner) === 'ally'
      );
      const defStr = defenders.reduce((acc, d) => acc + armyStrength(d), 0) + 1.8 + np.forts * 1.1;

      if (myStr < profile.minAttackStrength && defenders.length > 0) continue;
      if (myStr / Math.max(1, defStr) < profile.minOddsRatio && defenders.length > 0) continue;
      if (isSeaHop && !isNavalCapable && (myStr < 5 || myStr / Math.max(1, defStr) < 1.6)) continue;

      const npTpl = PROVINCE_BY_ID.get(nid);
      const totalLand = npTpl?.neighbors.length ?? 0;
      let friendlyLand = 0;
      if (npTpl) {
        for (const n2 of npTpl.neighbors) {
          const p2 = state.provinces[n2];
          if (p2 && (p2.owner === army.factionId || getRelation(state, army.factionId, p2.owner) === 'ally')) {
            friendlyLand++;
          }
        }
      }

      const isCapital = FACTIONS[np.owner]?.capitalId === nid;
      const pocketBonus = totalLand > 0 && friendlyLand / totalLand >= 0.75 ? 22 : 0;
      const cohesionBonus = friendlyLand * 5;
      const snakePenalty = friendlyLand <= 1 && totalLand >= 3 && !isCapital ? -12 : 0;
      const coreBonus = getProvinceCoreOwner(nid) === army.factionId ? 10 : 0;
      const seaPenalty = isSeaHop ? (isNavalCapable ? -4 : -18) : 0;

      const score =
        (myStr - defStr) * 1.8 +
        (isCapital ? 24 : 0) +
        np.vp * 2 +
        (defenders.length === 0 ? 5 : 0) -
        np.forts * 2.5 +
        pocketBonus +
        cohesionBonus +
        snakePenalty +
        coreBonus +
        seaPenalty;

      if (score > bestScore) {
        bestScore = score;
        bestHostileId = nid;
      }
    }

    if (bestHostileId) {
      orderArmyMove(state, army.id, bestHostileId);
      continue;
    }

    // Redeploy idle interior armies toward geographically NEAREST active frontline province or restless non-core garrison
    if (profile.redeployInterior) {
      const frontProvs = frontlineByFaction.get(army.factionId);
      if (frontProvs && frontProvs.length > 0 && !frontProvs.some((p) => p.id === army.provinceId)) {
        let bestFront: ProvinceState | null = null;
        let bestDistSq = Infinity;
        const step = Math.max(1, Math.floor(frontProvs.length / 40));
        for (let fi = 0; fi < frontProvs.length; fi += step) {
          const fp = frontProvs[fi];
          const ft = PROVINCE_BY_ID.get(fp.id);
          if (!ft) continue;
          const dx = ft.x - tpl.x;
          const dy = ft.y - tpl.y;
          const dSq = dx * dx + dy * dy;
          const hasMine = armiesByProvince.get(fp.id)?.some((a) => a.factionId === army.factionId);
          const weighted = hasMine ? dSq * 1.6 : dSq;
          if (weighted < bestDistSq) {
            bestDistSq = weighted;
            bestFront = fp;
          }
        }
        // Only issue long-range redeploy if within reasonable theatre range (~550px map units)
        if (bestFront && bestDistSq < 550 * 550) {
          orderArmyMove(state, army.id, bestFront.id);
        }
      } else if (!frontProvs || frontProvs.length === 0) {
        const restlessList = restlessByFaction.get(army.factionId);
        const unrestTarget = restlessList?.find(
          (p) => !(armiesByProvince.get(p.id)?.some((a) => a.factionId === army.factionId))
        );
        if (unrestTarget && unrestTarget.id !== army.provinceId) {
          orderArmyMove(state, army.id, unrestTarget.id);
        }
      }
    }
  }

  // Autonomous Strategic Naval Fleet & Air Wing operations (every 4 campaign days)
  if (Math.floor(state.day) % 4 === 0) {
    runAiNavalAndAirOperations(state, ownedByFaction);
  }
}

function runAiNavalAndAirOperations(
  state: StrategicState,
  ownedByFaction: Map<FactionId, ProvinceState[]>
): void {
  // 1. Naval Fleet Blockade / Shore Bombardment deployment
  if (state.fleets) {
    for (const fl of state.fleets) {
      if (fl.factionId === state.playerFaction || fl.vessels <= 0 || fl.targetProvinceId) continue;
      const tpl = PROVINCE_BY_ID.get(fl.provinceId);
      if (!tpl) continue;
      // Check if an adjacent sea-link leads to a hostile coastal province -> blockade or bombard it!
      const hostileSeaTarget = tpl.seaLinks.find((sid) => {
        const sp = state.provinces[sid];
        return sp && getRelation(state, fl.factionId, sp.owner) === 'war';
      });
      if (hostileSeaTarget) {
        setFleetMission(state, fl.id, fl.vessels >= 25 ? 'blockade' : 'shore_bombardment', true);
        if (fl.vessels >= 20 && fl.hp >= 55) {
          orderFleetMove(state, fl.id, hostileSeaTarget);
        }
      } else {
        const curOwner = state.provinces[fl.provinceId]?.owner;
        if (curOwner && getRelation(state, fl.factionId, curOwner) === 'war') {
          setFleetMission(state, fl.id, 'blockade', true);
        } else {
          setFleetMission(state, fl.id, 'patrol', true);
        }
      }
    }
  }

  // 2. Strategic Air Wing mission assignment (CAS / Air Superiority / Strategic Bombing)
  if (state.airWings) {
    for (const w of state.airWings) {
      if (w.factionId === state.playerFaction || w.strength <= 15) continue;
      const reach = getProvincesWithinHops(w.baseProvinceId, w.rangeHops || 3);
      let hostileTarget: string | null = null;
      for (const pid of reach) {
        const p = state.provinces[pid];
        if (p && getRelation(state, w.factionId, p.owner) === 'war') {
          hostileTarget = pid;
          break;
        }
      }
      if (hostileTarget) {
        const desired =
          w.bombers >= w.fighters && w.strength >= 55
            ? Math.floor(state.day) % 8 === 0
              ? 'strategic_bombing'
              : 'cas'
            : 'air_superiority';
        setAirWingMission(state, w.id, desired, desired === 'strategic_bombing' ? hostileTarget : null);
      } else if (w.strength < 85) {
        setAirWingMission(state, w.id, 'standby');
      } else {
        setAirWingMission(state, w.id, 'air_superiority');
      }
    }
  }

  // 3. Commission replacement vessels or squadrons when economy is healthy (max 1 per pulse globally)
  let builtThisPulse = 0;
  for (const fid of ALL_FACTION_IDS) {
    if (builtThisPulse >= 1) break;
    if (fid === state.playerFaction) continue;
    const fac = state.factions[fid];
    if (!fac || fac.lastUpkeep?.inDeficit || fac.lastUpkeep?.oilDeficit) continue;
    if (fac.resources.industry < 340 || fac.resources.oil < 160) continue;

    const owned = ownedByFaction.get(fid) ?? [];
    const myFleets = (state.fleets ?? []).filter((fl) => fl.factionId === fid);
    const totalShips = myFleets.reduce((s, fl) => s + fl.vessels, 0);
    const myWings = (state.airWings ?? []).filter((w) => w.factionId === fid);

    if (myWings.length < 2) {
      const airProv = owned.find((p) => p.hasAirbase || p.id === FACTIONS[fid]?.capitalId);
      if (airProv && buildStrategicAirWing(state, fid, airProv.id, 'mixed')) {
        builtThisPulse++;
        continue;
      }
    }
    if (totalShips < 30 && (FACTIONS[fid]?.military.navyVessels ?? 0) >= 8) {
      const port = owned.find((p) => isCoastalProvince(p.id));
      if (port && buildStrategicFleet(state, fid, port.id)) {
        builtThisPulse++;
      }
    }
  }
}

export { relationKey };

