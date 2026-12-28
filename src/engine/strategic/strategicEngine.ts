import { ALL_FACTION_IDS, FACTIONS, FactionId } from '../../data/factions';
import { SPECIAL_CHARACTERS } from '../../data/characters';
import { TECH_TREE } from '../../data/techTree';
import { PROVINCE_BY_ID, WORLD_PROVINCES } from '../../data/worldMap';
import { LORE_EVENTS, EventChoice } from '../../data/events';
import {
  ArmyGroup,
  FactionRuntimeState,
  ProvinceState,
  StrategicState,
  relationKey,
} from './types';
import { calculateAutoResolve } from './autoResolve';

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
      unlockedTechs: [],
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
      if (fa.blocId !== 'NON_ALIGNED' && fa.blocId === fb.blocId) {
        relations[relationKey(a, b)] = 'ally';
      }
    }
  }

  // Canonical 1935 Active Flashpoint Wars
  relations[relationKey('PAL', 'HEJ')] = 'war';
  relations[relationKey('RUS', 'MNG')] = 'war';

  // Spawn an authentic starting army at EVERY SINGLE ONE of the 54 nations' De Jure Capitals,
  // scaled directly from their 1935 Military Personnel & Power Index!
  let nextId = 1;
  const armies: ArmyGroup[] = [];
  for (const fid of ALL_FACTION_IDS) {
    const def = FACTIONS[fid];
    if (!provinces[def.capitalId]) continue;

    const pwrScale = Math.max(0.25, def.pwrIndx / 600000);
    const inf = Math.max(2, Math.min(8, Math.round(2 + pwrScale * 2)));
    const arm = def.tier === 'great_power' ? 3 : def.tier === 'secondary_power' ? 2 : def.tier === 'major_power' ? 1 : 0;
    const art = def.tier === 'great_power' ? 2 : def.tier === 'secondary_power' ? 1 : 1;
    const air = def.tier === 'great_power' ? 2 : def.tier === 'secondary_power' ? 1 : 0;

    armies.push({
      id: `army_${nextId++}`,
      name: `${def.shortName.en} 1st Army`,
      factionId: fid,
      provinceId: def.capitalId,
      targetProvinceId: null,
      moveProgress: 0,
      infantry: inf,
      armor: arm,
      artillery: art,
      airSupport: air,
      morale: 100,
    });
  }

  return {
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
        textEn: `1 January 1935 — The Promise of Heartland begins across ${WORLD_PROVINCES.length.toLocaleString()} provinces and ${ALL_FACTION_IDS.length} playable nations.`,
        textTh: `1 มกราคม 1935 — เปิดฉาก “คำสัญญาแห่งฮาร์ทแลนด์” ครอบคลุม ${WORLD_PROVINCES.length.toLocaleString()} จังหวัด และ ${ALL_FACTION_IDS.length} ประเทศที่เล่นได้ทั้งหมด`,
        type: 'info',
      },
    ],
    nextId,
  };
}

export function getFactionDailyIncome(state: StrategicState, factionId: FactionId) {
  let industry = 2;
  let manpower = 2;
  let oil = 1.5;
  let pp = 2.0;

  for (const prov of Object.values(state.provinces)) {
    if (prov.owner === factionId) {
      industry += prov.baseIndustry * 0.09 + prov.factories * 1.4;
      manpower += prov.baseManpower * 0.08;
      oil += prov.baseOil * 0.09;
    }
  }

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

  return {
    industry: Math.round(industry * indMult * 10) / 10,
    manpower: Math.round(manpower * mpMult * 10) / 10,
    oil: Math.round(oil * oilMult * 10) / 10,
    politicalPower: Math.round(pp * ppMult * 10) / 10,
    researchSpeed: researchMult,
  };
}

export function orderArmyMove(state: StrategicState, armyId: string, targetProvinceId: string): boolean {
  const army = state.armies.find((a) => a.id === armyId);
  if (!army) return false;
  if (army.provinceId === targetProvinceId) return false;
  if (!areProvincesConnected(army.provinceId, targetProvinceId)) return false;

  const targetProv = state.provinces[targetProvinceId];
  if (!targetProv) return false;

  const rel = getRelation(state, army.factionId, targetProv.owner);
  if (targetProv.owner !== army.factionId && rel === 'neutral') {
    return false;
  }

  army.targetProvinceId = targetProvinceId;
  army.moveProgress = 0;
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
    if (fac.resources.industry < 120 || prov.factories >= 8) return false;
    fac.resources.industry -= 120;
    prov.factories += 1;
    return true;
  }
  if (kind === 'fort') {
    if (fac.resources.industry < 90 || prov.forts >= 5) return false;
    fac.resources.industry -= 90;
    prov.forts += 1;
    return true;
  }
  if (kind === 'airbase') {
    if (fac.resources.industry < 140 || prov.hasAirbase) return false;
    fac.resources.industry -= 140;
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

  const costs = {
    infantry: { ic: 70, mp: 60, oil: 15 },
    armor: { ic: 140, mp: 45, oil: 55 },
    artillery: { ic: 110, mp: 40, oil: 30 },
  }[template];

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
      moveProgress: 0,
      infantry: template === 'infantry' ? 3 : 1,
      armor: template === 'armor' ? 1 : 0,
      artillery: template === 'artillery' ? 1 : 0,
      airSupport: prov.hasAirbase ? 1 : 0,
      morale: 100,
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
    fac.resources.politicalPower -= 25;
    setRelation(state, actor, target, 'war');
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
    state.newsLog.unshift({
      id: `news_${state.nextId++}`,
      day: Math.floor(state.day),
      textEn: `${FACTIONS[actor].shortName.en} and ${FACTIONS[target].shortName.en} signed a ceasefire.`,
      textTh: `${FACTIONS[actor].shortName.th} และ ${FACTIONS[target].shortName.th} ลงนามหยุดยิง`,
      type: 'diplomacy',
    });
    return true;
  }

  if (action === 'lend_lease') {
    if (rel === 'war' || fac.resources.industry < 80) return false;
    fac.resources.industry -= 80;
    targetFac.resources.industry += 80;
    targetFac.resources.oil += 30;
    fac.resources.politicalPower += 10;
    return true;
  }

  if (action === 'invite_bloc') {
    if (rel === 'war' || rel === 'ally' || fac.resources.politicalPower < 60) return false;
    fac.resources.politicalPower -= 60;
    setRelation(state, actor, target, 'ally');
    targetFac.blocId = fac.blocId;
    state.newsLog.unshift({
      id: `news_${state.nextId++}`,
      day: Math.floor(state.day),
      textEn: `${FACTIONS[target].shortName.en} joined the alliance with ${FACTIONS[actor].shortName.en}!`,
      textTh: `${FACTIONS[target].shortName.th} เข้าร่วมพันธมิตรกับ ${FACTIONS[actor].shortName.th}!`,
      type: 'diplomacy',
    });
    return true;
  }

  return false;
}

export function resolveEventChoice(state: StrategicState, choice: EventChoice): void {
  const fac = state.factions[state.playerFaction];
  if (!fac) return;
  const eff = choice.effects;
  if (eff.industryDelta) fac.resources.industry = Math.max(0, fac.resources.industry + eff.industryDelta);
  if (eff.manpowerDelta) fac.resources.manpower = Math.max(0, fac.resources.manpower + eff.manpowerDelta);
  if (eff.oilDelta) fac.resources.oil = Math.max(0, fac.resources.oil + eff.oilDelta);
  if (eff.ppDelta) fac.resources.politicalPower = Math.max(0, fac.resources.politicalPower + eff.ppDelta);
  if (eff.grantTechId && !fac.unlockedTechs.includes(eff.grantTechId)) {
    fac.unlockedTechs.push(eff.grantTechId);
  }
  if (eff.declareWarWith) {
    setRelation(state, state.playerFaction, eff.declareWarWith, 'war');
  }
  state.activeEvent = null;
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

  if (atk) {
    atk.infantry = attackerRemaining.infantry;
    atk.armor = attackerRemaining.armor;
    atk.artillery = attackerRemaining.artillery;
    atk.airSupport = attackerRemaining.airSupport;
    atk.targetProvinceId = null;
    atk.moveProgress = 0;

    const atkTotal = atk.infantry + atk.armor + atk.artillery + atk.airSupport;
    if (winner === 'attacker' && prov) {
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
    def.infantry = defenderRemaining.infantry;
    def.armor = defenderRemaining.armor;
    def.artillery = defenderRemaining.artillery;
    def.airSupport = defenderRemaining.airSupport;
    const defTotal = def.infantry + def.armor + def.artillery + def.airSupport;
    if (winner === 'attacker' || defTotal <= 0) {
      state.armies = state.armies.filter((a) => a.id !== def.id);
    } else {
      def.morale = Math.min(100, def.morale + 8);
    }
  }

  state.pendingBattle = null;
}

export function tickStrategic(state: StrategicState, dtDays: number): void {
  if (state.activeEvent || state.pendingBattle || dtDays <= 0) return;

  const prevWholeDay = Math.floor(state.day);
  state.day += dtDays;
  const currWholeDay = Math.floor(state.day);

  // Fast single-pass O(P) daily income aggregation across all 1,200+ provinces & 54 nations
  if (currWholeDay > prevWholeDay) {
    const daysPassed = currWholeDay - prevWholeDay;
    const baseInc: Record<string, { ic: number; mp: number; oil: number }> = {};
    for (const fid of ALL_FACTION_IDS) {
      baseInc[fid] = { ic: 2, mp: 2, oil: 1.5 };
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
      fac.resources.industry = Math.min(9999, fac.resources.industry + b.ic * daysPassed);
      fac.resources.manpower = Math.min(9999, fac.resources.manpower + b.mp * daysPassed);
      fac.resources.oil = Math.min(9999, fac.resources.oil + b.oil * daysPassed);
      fac.resources.politicalPower = Math.min(999, fac.resources.politicalPower + 2.0 * daysPassed);

      if (fac.activeResearch) {
        fac.activeResearch.progressDays += daysPassed;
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
    army.moveProgress += dtDays * 0.35; // Crisp pace across dense 1,200+ province grid
    if (army.moveProgress >= 1) {
      const destId = army.targetProvinceId;
      const destProv = state.provinces[destId];
      if (!destProv) {
        army.targetProvinceId = null;
        army.moveProgress = 0;
        continue;
      }

      const hostile = getRelation(state, army.factionId, destProv.owner) === 'war';
      const defenderArmy =
        state.armies.find((a) => a.provinceId === destId && a.factionId === destProv.owner) ?? null;

      if (!hostile) {
        army.provinceId = destId;
        army.targetProvinceId = null;
        army.moveProgress = 0;
      } else if (army.factionId === state.playerFaction || destProv.owner === state.playerFaction) {
        state.pendingBattle = {
          id: `battle_${state.nextId++}`,
          provinceId: destId,
          attackerFaction: army.factionId,
          defenderFaction: destProv.owner,
          attackerArmyId: army.id,
          defenderArmyId: defenderArmy?.id ?? null,
          biome: destProv.biome,
          fortLevel: destProv.forts,
        };
        break;
      } else {
        const res = calculateAutoResolve(
          state,
          army,
          defenderArmy,
          destProv.owner,
          destProv.biome,
          destProv.forts,
          (state.day * 13.37) % 1
        );
        applyBattleOutcomeToStrategic(
          state,
          destId,
          army.id,
          defenderArmy?.id ?? null,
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
