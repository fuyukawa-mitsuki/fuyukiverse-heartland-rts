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
  attackerNavalBonus: number; // 0..0.15
  defenderNavalBonus: number; // 0..0.15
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

/**
 * Coastal / Sea-Lane Naval Gunfire Support bonus (0..+15%) derived from each
 * nation's canonical 1935 Navy Vessels count (0..198) in the Military Equipment sheet.
 */
export function computeCoastalNavalSupport(
  attackerFaction: FactionId,
  defenderFaction: FactionId,
  provinceId?: string
): { isCoastal: boolean; attackerNavalBonus: number; defenderNavalBonus: number } {
  const coastal = isCoastalProvince(provinceId);
  if (!coastal) {
    return { isCoastal: false, attackerNavalBonus: 0, defenderNavalBonus: 0 };
  }
  const atkShips = FACTIONS[attackerFaction]?.military.navyVessels ?? 0;
  const defShips = FACTIONS[defenderFaction]?.military.navyVessels ?? 0;

  const atkRaw =
    atkShips > 0
      ? Math.min(
          0.15,
          (atkShips / 200) * 0.1 + (atkShips > defShips ? ((atkShips - defShips) / 200) * 0.05 : 0)
        )
      : 0;
  const defRaw =
    defShips > 0
      ? Math.min(
          0.15,
          (defShips / 200) * 0.1 + (defShips > atkShips ? ((defShips - atkShips) / 200) * 0.05 : 0)
        )
      : 0;

  return {
    isCoastal: true,
    attackerNavalBonus: Math.round(atkRaw * 1000) / 1000,
    defenderNavalBonus: Math.round(defRaw * 1000) / 1000,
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

  const naval = computeCoastalNavalSupport(attackerArmy.factionId, defenderFaction, provinceId);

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
        (1 + naval.attackerNavalBonus)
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
        (1 + naval.defenderNavalBonus)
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
