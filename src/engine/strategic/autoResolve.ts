import { FACTIONS, FactionId } from '../../data/factions';
import { SPECIAL_CHARACTERS } from '../../data/characters';
import { TECH_TREE } from '../../data/techTree';
import { BiomeType } from '../../data/worldMap';
import { ArmyGroup, StrategicState } from './types';

export interface AutoResolveResult {
  winner: 'attacker' | 'defender';
  attackerPower: number;
  defenderPower: number;
  attackerRemaining: { infantry: number; armor: number; artillery: number; airSupport: number };
  defenderRemaining: { infantry: number; armor: number; artillery: number; airSupport: number };
  provinceCaptured: boolean;
}

const BIOME_DEFENSE_MOD: Record<BiomeType, number> = {
  plains: 1.0,
  steppe: 0.95,
  desert: 1.05,
  urban: 1.3,
  mountain: 1.35,
  jungle: 1.25,
  snow: 1.2,
};

export function getFactionCombatModifiers(state: StrategicState, factionId: FactionId): {
  attackMult: number;
  defenseMult: number;
} {
  let attack = 1.0;
  let defense = 1.0;

  const def = FACTIONS[factionId];
  for (const idea of def.ideas) {
    attack += idea.modifiers.combatAttackBonus ?? 0;
    defense += idea.modifiers.combatDefenseBonus ?? 0;
  }

  const runtime = state.factions[factionId];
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

  return { attackMult: attack, defenseMult: defense };
}

export function computeArmyBasePower(army: Pick<ArmyGroup, 'infantry' | 'armor' | 'artillery' | 'airSupport' | 'morale'>): number {
  const raw = army.infantry * 10 + army.armor * 26 + army.artillery * 20 + army.airSupport * 28;
  return raw * (0.65 + 0.35 * (army.morale / 100));
}

export function calculateAutoResolve(
  state: StrategicState,
  attackerArmy: ArmyGroup,
  defenderArmy: ArmyGroup | null,
  defenderFaction: FactionId,
  biome: BiomeType,
  fortLevel: number,
  rngSeed = 0.5
): AutoResolveResult {
  const atkMods = getFactionCombatModifiers(state, attackerArmy.factionId);
  const defMods = getFactionCombatModifiers(state, defenderFaction);

  const atkBase = computeArmyBasePower(attackerArmy);
  // Even an ungarrisoned province has a small local militia garrison
  const defBase = defenderArmy
    ? computeArmyBasePower(defenderArmy)
    : 22;

  const fortMult = 1 + fortLevel * 0.16;
  const biomeMult = BIOME_DEFENSE_MOD[biome] ?? 1.0;

  const variance = 0.92 + (rngSeed % 1) * 0.16;
  const attackerPower = Math.round(atkBase * atkMods.attackMult * variance);
  const defenderPower = Math.round(defBase * defMods.defenseMult * fortMult * biomeMult);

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
