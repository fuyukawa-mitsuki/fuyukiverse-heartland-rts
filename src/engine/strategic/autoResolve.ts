import { FACTIONS, FactionId } from '../../data/factions';
import { SPECIAL_CHARACTERS } from '../../data/characters';
import { TECH_TREE } from '../../data/techTree';
import { BiomeType, PROVINCE_BY_ID } from '../../data/worldMap';
import { ArmyGroup, StrategicState } from './types';

export interface AutoResolveResult {
  winner: 'attacker' | 'defender';
  attackerPower: number;
  defenderPower: number;
  attackerRemaining: { infantry: number; armor: number; artillery: number; airSupport: number };
  defenderRemaining: { infantry: number; armor: number; artillery: number; airSupport: number };
  provinceCaptured: boolean;
}

export interface BattleOddsPreview {
  attackerPower: number;
  defenderPower: number;
  attackerWinChance: number; // 0..100
  biomeMult: number;
  fortMult: number;
  attackerUnsupplied: boolean;
  defenderUnsupplied: boolean;
  isCoastal: boolean;
  attackerNavalBonus: number; // 0..0.20
  defenderNavalBonus: number; // 0..0.20
  attackerAirBonus?: number; // 0..0.24
  defenderAirBonus?: number; // 0..0.24
}

export const UNSUPPLIED_COMBAT_MULT = 0.65; // -35% combat effectiveness when cut off from supply

export const BIOME_DEFENSE_MOD: Record<BiomeType, number> = {
  plains: 1.0,
  steppe: 0.95,
  desert: 1.05,
  urban: 1.3,
  mountain: 1.35,
  jungle: 1.25,
  snow: 1.2,
};

export function isCoastalProvince(provinceId?: string): boolean {
  if (!provinceId) return false;
  const tpl = PROVINCE_BY_ID.get(provinceId);
  return Boolean(tpl && tpl.seaLinks && tpl.seaLinks.length > 0);
}

const airRangeCache = new Map<string, Set<string>>();

export function getProvincesWithinHops(startProvinceId: string, maxHops = 3): Set<string> {
  const cacheKey = `${startProvinceId}:${maxHops}`;
  const cached = airRangeCache.get(cacheKey);
  if (cached) return cached;

  const visited = new Set<string>([startProvinceId]);
  const queue: Array<{ id: string; depth: number }> = [{ id: startProvinceId, depth: 0 }];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.depth >= maxHops) continue;
    const tpl = PROVINCE_BY_ID.get(cur.id);
    if (!tpl) continue;
    for (const nb of tpl.neighbors) {
      if (!visited.has(nb)) {
        visited.add(nb);
        queue.push({ id: nb, depth: cur.depth + 1 });
      }
    }
    for (const sl of tpl.seaLinks) {
      if (!visited.has(sl)) {
        visited.add(sl);
        queue.push({ id: sl, depth: cur.depth + 1 });
      }
    }
  }
  if (airRangeCache.size > 4000) {
    airRangeCache.clear();
  }
  airRangeCache.set(cacheKey, visited);
  return visited;
}

/**
 * Coastal / Sea-Lane Naval Gunfire Support bonus (0..+20%) combining baseline
 * 1935 Navy strength + live stationed StrategicFleet shore bombardment.
 */
export function computeCoastalNavalSupport(
  attackerFaction: FactionId,
  defenderFaction: FactionId,
  provinceId?: string,
  state?: StrategicState
): { isCoastal: boolean; attackerNavalBonus: number; defenderNavalBonus: number } {
  const coastal = isCoastalProvince(provinceId);
  if (!coastal) {
    return { isCoastal: false, attackerNavalBonus: 0, defenderNavalBonus: 0 };
  }
  const atkShips = FACTIONS[attackerFaction]?.military.navyVessels ?? 0;
  const defShips = FACTIONS[defenderFaction]?.military.navyVessels ?? 0;

  let atkRaw =
    atkShips > 0
      ? Math.min(
          0.15,
          (atkShips / 200) * 0.1 + (atkShips > defShips ? ((atkShips - defShips) / 200) * 0.05 : 0)
        )
      : 0;
  let defRaw =
    defShips > 0
      ? Math.min(
          0.15,
          (defShips / 200) * 0.1 + (defShips > atkShips ? ((defShips - atkShips) / 200) * 0.05 : 0)
        )
      : 0;

  // Live StrategicFleet Shore Bombardment (+20% max when a fleet operates on the battle coast / sea-lane)
  if (state?.fleets && state.fleets.length > 0 && provinceId) {
    const tpl = PROVINCE_BY_ID.get(provinceId);
    const navalReach = new Set<string>([provinceId, ...(tpl?.seaLinks ?? [])]);
    let atkFleetPower = 0;
    let defFleetPower = 0;
    for (const fl of state.fleets) {
      if (fl.vessels <= 0 || fl.hp <= 0) continue;
      if (!navalReach.has(fl.provinceId)) continue;
      const mult = fl.mission === 'shore_bombardment' ? 1.35 : fl.mission === 'blockade' ? 0.9 : 1.0;
      const power = fl.vessels * (fl.hp / Math.max(1, fl.maxHp)) * mult;
      if (fl.factionId === attackerFaction) atkFleetPower += power;
      else if (fl.factionId === defenderFaction) defFleetPower += power;
    }
    if (atkFleetPower > 0) {
      atkRaw = Math.min(0.2, Math.max(atkRaw, Math.min(0.2, 0.06 + (atkFleetPower / 60) * 0.14)));
    }
    if (defFleetPower > 0) {
      defRaw = Math.min(0.2, Math.max(defRaw, Math.min(0.2, 0.06 + (defFleetPower / 60) * 0.14)));
    }
  }

  return {
    isCoastal: true,
    attackerNavalBonus: Math.round(atkRaw * 1000) / 1000,
    defenderNavalBonus: Math.round(defRaw * 1000) / 1000,
  };
}

/**
 * Strategic Air Wing support within 3-hop range:
 * - Air Superiority fighters: up to +12% combat bonus (and suppresses hostile CAS)
 * - Close Air Support (CAS) bombers: up to +18% combat bonus
 * - Defender State Anti-Air batteries: -12% per level (up to -60%) against attacking aircraft
 */
export function computeStrategicAirSupport(
  state: StrategicState,
  attackerFaction: FactionId,
  defenderFaction: FactionId,
  provinceId?: string
): { attackerAirBonus: number; defenderAirBonus: number } {
  if (!provinceId || !state.airWings || state.airWings.length === 0) {
    return { attackerAirBonus: 0, defenderAirBonus: 0 };
  }

  let atkFighters = 0;
  let atkCas = 0;
  let defFighters = 0;
  let defCas = 0;

  for (const w of state.airWings) {
    if (w.strength <= 10 || w.mission === 'standby') continue;
    if (w.factionId !== attackerFaction && w.factionId !== defenderFaction) continue;
    const reach = getProvincesWithinHops(w.baseProvinceId, w.rangeHops || 3);
    if (!reach.has(provinceId)) continue;
    const eff = w.strength / 100;
    const fVal = w.fighters * eff * (w.mission === 'air_superiority' ? 1.25 : 0.6);
    const cVal = w.bombers * eff * (w.mission === 'cas' ? 1.35 : w.mission === 'air_superiority' ? 0.35 : 0.2);
    if (w.factionId === attackerFaction) {
      atkFighters += fVal;
      atkCas += cVal;
    } else {
      defFighters += fVal;
      defCas += cVal;
    }
  }

  const totalFighters = atkFighters + defFighters;
  const atkAirSupRatio = totalFighters > 0 ? atkFighters / totalFighters : 0.5;
  const defAirSupRatio = totalFighters > 0 ? defFighters / totalFighters : 0.5;

  const atkSupBonus = atkFighters > 0 ? Math.min(0.12, (atkFighters / 8) * 0.12 * atkAirSupRatio) : 0;
  const defSupBonus = defFighters > 0 ? Math.min(0.12, (defFighters / 8) * 0.12 * defAirSupRatio) : 0;
  const atkCasBonus = atkCas > 0 ? Math.min(0.18, (atkCas / 6) * 0.18 * (0.4 + 0.6 * atkAirSupRatio)) : 0;
  const defCasBonus = defCas > 0 ? Math.min(0.18, (defCas / 6) * 0.18 * (0.4 + 0.6 * defAirSupRatio)) : 0;

  // State-level Anti-Air mitigates hostile attacking air support by -12% per level (max -60%)
  const provTpl = PROVINCE_BY_ID.get(provinceId);
  const stateAa = provTpl ? (state.states?.[provTpl.stateId]?.antiAir ?? 0) : 0;
  const aaMitigation = Math.max(0.4, 1 - stateAa * 0.12);

  return {
    attackerAirBonus: Math.round(Math.min(0.24, (atkSupBonus + atkCasBonus) * aaMitigation) * 1000) / 1000,
    defenderAirBonus: Math.round(Math.min(0.24, defSupBonus + defCasBonus) * 1000) / 1000,
  };
}

export function getFactionCombatModifiers(
  state: StrategicState,
  factionId: FactionId
): {
  attackMult: number;
  defenseMult: number;
} {
  let attack = 1.0;
  let defense = 1.0;

  const def = FACTIONS[factionId];
  if (def) {
    for (const idea of def.ideas) {
      attack += idea.modifiers.combatAttackBonus ?? 0;
      defense += idea.modifiers.combatDefenseBonus ?? 0;
    }
  }

  const runtime = state.factions[factionId];
  if (runtime) {
    for (const charId of runtime.activeCharacterIds) {
      const ch = SPECIAL_CHARACTERS.find((c) => c.id === charId);
      if (ch) {
        attack += ch.modifiers.combatAttack ?? 0;
        defense += ch.modifiers.combatDefense ?? 0;
      }
    }

    for (const techId of runtime.unlockedTechs) {
      const tech = TECH_TREE.find((t) => t.id === techId);
      if (tech) {
        attack += tech.effects.attackBonus ?? 0;
        defense += tech.effects.defenseBonus ?? 0;
      }
    }
  }

  return { attackMult: attack, defenseMult: defense };
}

export function computeArmyBasePower(
  army: Pick<ArmyGroup, 'infantry' | 'armor' | 'artillery' | 'airSupport' | 'morale' | 'veterancy' | 'brigades'>,
  oilDeficit = false
): number {
  const b = army.brigades;
  const inf = b ? b.infantry / 3 : army.infantry;
  const arm = b ? b.armor / 3 : army.armor;
  const art = b ? b.artillery / 3 : army.artillery;
  const air = b ? b.airSupport / 3 : army.airSupport;
  const mechOilMult = oilDeficit ? 0.87 : 1.0; // combined with 0.75 deficit mult -> ~0.65 (-35% total) for Armor/Air
  const raw = inf * 10 + arm * 26 * mechOilMult + art * 20 + air * 28 * mechOilMult;
  const vetMult = 1 + Math.min(3, Math.max(0, army.veterancy ?? 0)) * 0.06;
  return raw * (0.65 + 0.35 * (army.morale / 100)) * vetMult;
}

export function estimateBattleOdds(
  state: StrategicState,
  attackerArmy: ArmyGroup,
  defenderArmy: ArmyGroup | null,
  defenderFaction: FactionId,
  biome: BiomeType,
  fortLevel: number,
  extraDefenderArmies: ArmyGroup[] = [],
  provinceId?: string
): BattleOddsPreview {
  const atkMods = getFactionCombatModifiers(state, attackerArmy.factionId);
  const defMods = getFactionCombatModifiers(state, defenderFaction);

  const atkUnsupplied = Boolean(attackerArmy.unsupplied);
  const defUnsupplied = Boolean(defenderArmy?.unsupplied);

  const atkSupplyMult = atkUnsupplied ? UNSUPPLIED_COMBAT_MULT : 1.0;
  const defSupplyMult = defUnsupplied ? UNSUPPLIED_COMBAT_MULT : 1.0;

  const atkUpkeep = state.factions[attackerArmy.factionId]?.lastUpkeep;
  const defUpkeep = state.factions[defenderFaction]?.lastUpkeep;
  const atkDeficitMult = atkUpkeep?.inDeficit ? 0.75 : 1.0;
  const defDeficitMult = defUpkeep?.inDeficit ? 0.75 : 1.0;

  const naval = computeCoastalNavalSupport(attackerArmy.factionId, defenderFaction, provinceId, state);
  const air = computeStrategicAirSupport(state, attackerArmy.factionId, defenderFaction, provinceId);

  const coreOwner = provinceId ? PROVINCE_BY_ID.get(provinceId)?.owner ?? null : null;
  const provState = provinceId ? state.provinces[provinceId] : undefined;
  const isDefenderCore = !coreOwner || defenderFaction === coreOwner;
  const isAttackerLiberatingCore = Boolean(
    coreOwner && attackerArmy.factionId === coreOwner && !isDefenderCore
  );
  const provResistance = !isDefenderCore
    ? Math.max(0, Math.min(100, provState?.resistance ?? 0))
    : 0;

  // Undefended homelands rally territorial militia; occupied high-resistance non-core zones crumble easily
  const isDefenderCapital = Boolean(provinceId && FACTIONS[defenderFaction]?.capitalId === provinceId);
  const undefendedGarrison = !provinceId
    ? 22
    : isDefenderCore
      ? isDefenderCapital
        ? 36
        : 26
      : Math.max(8, Math.round(18 - provResistance * 0.1));

  const atkBase = computeArmyBasePower(attackerArmy, Boolean(atkUpkeep?.oilDeficit));
  let defBase = defenderArmy
    ? computeArmyBasePower(defenderArmy, Boolean(defUpkeep?.oilDeficit))
    : undefendedGarrison;
  // Allied/secondary defenders contribute supporting firepower
  for (const extra of extraDefenderArmies) {
    if (extra.id === defenderArmy?.id) continue;
    const extraSupply = extra.unsupplied ? UNSUPPLIED_COMBAT_MULT : 1.0;
    const extraUpkeep = state.factions[extra.factionId]?.lastUpkeep;
    const extraDeficit = extraUpkeep?.inDeficit ? 0.75 : 1.0;
    defBase += computeArmyBasePower(extra, Boolean(extraUpkeep?.oilDeficit)) * 0.65 * extraSupply * extraDeficit;
  }

  const fortMult = 1 + fortLevel * 0.16;
  const biomeMult = BIOME_DEFENSE_MOD[biome] ?? 1.0;
  // Local partisans aid core liberators (+18%) and sabotage foreign occupiers (up to -25%)
  const partisanAtkMult = isAttackerLiberatingCore ? 1.18 : 1.0;
  const partisanDefMult = !isDefenderCore ? Math.max(0.75, 1 - (provResistance / 100) * 0.25) : 1.0;

  const attackerPower = Math.max(
    1,
    Math.round(
      atkBase *
        atkMods.attackMult *
        atkSupplyMult *
        atkDeficitMult *
        partisanAtkMult *
        (1 + naval.attackerNavalBonus + air.attackerAirBonus)
    )
  );
  const defenderPower = Math.max(
    1,
    Math.round(
      defBase *
        defMods.defenseMult *
        defSupplyMult *
        defDeficitMult *
        partisanDefMult *
        fortMult *
        biomeMult *
        (1 + naval.defenderNavalBonus + air.defenderAirBonus)
    )
  );

  const total = attackerPower + defenderPower;
  const rawPct = Math.round((attackerPower / Math.max(1, total)) * 100);
  const attackerWinChance = Math.max(5, Math.min(95, rawPct));

  return {
    attackerPower,
    defenderPower,
    attackerWinChance,
    biomeMult,
    fortMult,
    attackerUnsupplied: atkUnsupplied,
    defenderUnsupplied: defUnsupplied,
    isCoastal: naval.isCoastal,
    attackerNavalBonus: naval.attackerNavalBonus,
    defenderNavalBonus: naval.defenderNavalBonus,
    attackerAirBonus: air.attackerAirBonus,
    defenderAirBonus: air.defenderAirBonus,
  };
}

export function calculateAutoResolve(
  state: StrategicState,
  attackerArmy: ArmyGroup,
  defenderArmy: ArmyGroup | null,
  defenderFaction: FactionId,
  biome: BiomeType,
  fortLevel: number,
  rngSeed = 0.5,
  extraDefenderArmies: ArmyGroup[] = [],
  provinceId?: string
): AutoResolveResult {
  const preview = estimateBattleOdds(
    state,
    attackerArmy,
    defenderArmy,
    defenderFaction,
    biome,
    fortLevel,
    extraDefenderArmies,
    provinceId
  );

  const variance = 0.92 + (Math.abs(rngSeed) % 1) * 0.16;
  const attackerPower = Math.round(preview.attackerPower * variance);
  const defenderPower = preview.defenderPower;

  const winner = attackerPower >= defenderPower ? 'attacker' : 'defender';
  const ratio =
    winner === 'attacker'
      ? Math.min(0.85, defenderPower / Math.max(1, attackerPower))
      : Math.min(0.85, attackerPower / Math.max(1, defenderPower));

  const scaleLoss = (count: number, lossRate: number) =>
    Math.max(0, Math.round(count * (1 - lossRate)));

  const atkLossRate = winner === 'attacker' ? ratio * 0.45 : Math.min(0.75, 0.35 + ratio * 0.4);
  const defLossRate = winner === 'defender' ? ratio * 0.42 : Math.min(0.85, 0.45 + ratio * 0.4);

  const attackerRemaining = {
    infantry: Math.max(winner === 'attacker' ? 1 : 0, scaleLoss(attackerArmy.infantry, atkLossRate)),
    armor: scaleLoss(attackerArmy.armor, atkLossRate),
    artillery: scaleLoss(attackerArmy.artillery, atkLossRate),
    airSupport: scaleLoss(attackerArmy.airSupport, atkLossRate * 0.7),
  };

  const defenderRemaining = defenderArmy
    ? {
        infantry: Math.max(winner === 'defender' ? 1 : 0, scaleLoss(defenderArmy.infantry, defLossRate)),
        armor: scaleLoss(defenderArmy.armor, defLossRate),
        artillery: scaleLoss(defenderArmy.artillery, defLossRate),
        airSupport: scaleLoss(defenderArmy.airSupport, defLossRate * 0.7),
      }
    : { infantry: 0, armor: 0, artillery: 0, airSupport: 0 };

  return {
    winner,
    attackerPower,
    defenderPower,
    attackerRemaining,
    defenderRemaining,
    provinceCaptured: winner === 'attacker',
  };
}
