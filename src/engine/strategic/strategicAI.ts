import { ALL_FACTION_IDS, FACTIONS, FactionId } from '../../data/factions';
import { PROVINCE_BY_ID } from '../../data/worldMap';
import { TECH_TREE } from '../../data/techTree';
import { ArmyGroup, ProvinceState, StrategicState } from './types';
import {
  buildInProvince,
  getRelation,
  mergeArmies,
  orderArmyMove,
  recruitDivision,
  reinforceArmy,
  startResearch,
} from './strategicEngine';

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
  const raw = a.infantry + a.armor * 2.2 + a.artillery * 1.6 + a.airSupport * 1.5;
  return a.unsupplied ? raw * 0.65 : raw;
}

/**
 * Frontline-aware O(P + A) Strategic AI across all 54 nations and 1,787 provinces.
 * Respects aiDifficulty ('recruit' | 'commander' | 'marshal'), reinforces threatened borders,
 * prioritizes enemy capitals & weak borders, and respects supply connectivity.
 */
export function runStrategicAI(
  state: StrategicState,
  difficulty: StrategicAiDifficulty = 'commander'
): void {
  const profile = AI_PROFILES[difficulty] ?? AI_PROFILES.commander;
  if (profile.skipModulo > 1 && Math.floor(state.day) % profile.skipModulo !== 0) {
    return;
  }

  const ownedByFaction = new Map<FactionId, ProvinceState[]>();
  const frontlineByFaction = new Map<FactionId, ProvinceState[]>();
  const armiesByProvince = new Map<string, ArmyGroup[]>();

  for (const army of state.armies) {
    let arr = armiesByProvince.get(army.provinceId);
    if (!arr) {
      arr = [];
      armiesByProvince.set(army.provinceId, arr);
    }
    arr.push(army);
  }

  for (const prov of Object.values(state.provinces)) {
    let list = ownedByFaction.get(prov.owner);
    if (!list) {
      list = [];
      ownedByFaction.set(prov.owner, list);
    }
    list.push(prov);

    const tpl = PROVINCE_BY_ID.get(prov.id);
    if (tpl) {
      const touchesEnemy =
        tpl.neighbors.some((nid) => {
          const np = state.provinces[nid];
          return np && getRelation(state, prov.owner, np.owner) === 'war';
        }) ||
        tpl.seaLinks.some((nid) => {
          const np = state.provinces[nid];
          return np && getRelation(state, prov.owner, np.owner) === 'war';
        });
      if (touchesEnemy) {
        let fl = frontlineByFaction.get(prov.owner);
        if (!fl) {
          fl = [];
          frontlineByFaction.set(prov.owner, fl);
        }
        fl.push(prov);
      }
    }
  }

  // 1. Economy, Research, Frontline Recruitment & Fortification
  for (const fid of ALL_FACTION_IDS) {
    if (fid === state.playerFaction) continue;
    const fac = state.factions[fid];
    const ownedProvs = ownedByFaction.get(fid);
    if (!fac || !ownedProvs || ownedProvs.length === 0) continue;

    if (!fac.activeResearch) {
      const nextTech = TECH_TREE.find(
        (t) =>
          !fac.unlockedTechs.includes(t.id) &&
          (!t.prereq || fac.unlockedTechs.includes(t.prereq)) &&
          fac.resources.industry >= t.costIC &&
          fac.resources.politicalPower >= t.costPP
      );
      if (nextTech) startResearch(state, fid, nextTech.id);
    }

    const frontProvs = frontlineByFaction.get(fid) ?? [];
    const atWar = frontProvs.length > 0;

    if (atWar) {
      // Prioritize recruiting on threatened border provinces that lack garrisons
      const undefendedFront = frontProvs.find(
        (p) => !(armiesByProvince.get(p.id)?.some((a) => a.factionId === fid))
      );
      const recruitTarget = undefendedFront ?? frontProvs[Math.floor(state.day) % frontProvs.length];

      if (fac.resources.industry >= profile.icBuildThreshold) {
        const template =
          fac.resources.oil > 120 && fac.resources.industry >= 140
            ? 'armor'
            : fac.resources.industry >= 110 && difficulty === 'marshal'
              ? 'artillery'
              : 'infantry';
        const recruited = recruitDivision(state, fid, recruitTarget.id, template);
        if (!recruited && recruitTarget.forts < 3 && difficulty !== 'recruit') {
          buildInProvince(state, fid, recruitTarget.id, 'fort');
        }
      }
    } else if (fac.resources.industry > profile.icBuildThreshold + 30) {
      const targetProv = ownedProvs[Math.floor(state.day) % ownedProvs.length];
      if (targetProv.factories < 5) {
        buildInProvince(state, fid, targetProv.id, 'factory');
      } else {
        recruitDivision(state, fid, targetProv.id, fac.resources.oil > 120 ? 'armor' : 'infantry');
      }
    }
  }

  // 2. Army Operations: Merge small stacks, reinforce damaged, attack weak/capital targets, redeploy to frontline
  for (const army of [...state.armies]) {
    if (army.factionId === state.playerFaction || army.targetProvinceId) continue;
    if (!state.armies.includes(army)) continue;

    // Merge multiple idle friendly armies sitting in the same province
    const sameProvAllies = (armiesByProvince.get(army.provinceId) ?? []).filter(
      (a) => a.id !== army.id && a.factionId === army.factionId && !a.targetProvinceId
    );
    if (sameProvAllies.length > 0 && difficulty !== 'recruit') {
      mergeArmies(state, army.id, sameProvAllies[0].id);
    }

    // Field reinforce battered armies if supplied
    if (profile.reinforceDamaged && !army.unsupplied && army.morale < 65) {
      reinforceArmy(state, army.id);
    }

    const tpl = PROVINCE_BY_ID.get(army.provinceId);
    if (!tpl) continue;
    const links = [...tpl.neighbors, ...tpl.seaLinks];

    // If unsupplied, try to break out toward a friendly supplied province instead of suicidal attacks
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

    // Score adjacent hostile provinces: prioritize enemy capitals, undefended/weak borders, and low forts
    const myStr = armyStrength(army);
    let bestHostileId: string | null = null;
    let bestScore = -Infinity;

    for (const nid of links) {
      const np = state.provinces[nid];
      if (!np || getRelation(state, army.factionId, np.owner) !== 'war') continue;

      const defenders = (armiesByProvince.get(nid) ?? []).filter(
        (d) => d.factionId === np.owner || getRelation(state, d.factionId, np.owner) === 'ally'
      );
      const defStr = defenders.reduce((acc, d) => acc + armyStrength(d), 0) + 1.8 + np.forts * 1.1;

      if (myStr < profile.minAttackStrength) continue;
      if (myStr / Math.max(1, defStr) < profile.minOddsRatio) continue;

      const isCapital = FACTIONS[np.owner]?.capitalId === nid;
      const score =
        (myStr - defStr) * 2 +
        (isCapital ? 25 : 0) +
        np.vp * 2 +
        (defenders.length === 0 ? 8 : 0) -
        np.forts * 2.5;

      if (score > bestScore) {
        bestScore = score;
        bestHostileId = nid;
      }
    }

    if (bestHostileId) {
      orderArmyMove(state, army.id, bestHostileId);
      continue;
    }

    // Redeploy idle interior armies toward active frontline provinces via multi-hop BFS
    if (profile.redeployInterior) {
      const frontProvs = frontlineByFaction.get(army.factionId);
      if (frontProvs && frontProvs.length > 0 && !frontProvs.some((p) => p.id === army.provinceId)) {
        // Pick an undefended or nearest frontline province
        const targetFront =
          frontProvs.find((p) => !(armiesByProvince.get(p.id)?.some((a) => a.factionId === army.factionId))) ??
          frontProvs[Math.floor(state.day + army.infantry) % frontProvs.length];
        if (targetFront) {
          orderArmyMove(state, army.id, targetFront.id);
        }
      }
    }
  }
}
