import { ALL_FACTION_IDS } from '../../data/factions';
import { PROVINCE_BY_ID } from '../../data/worldMap';
import { TECH_TREE } from '../../data/techTree';
import { ProvinceState, StrategicState } from './types';
import {
  buildInProvince,
  getRelation,
  orderArmyMove,
  recruitDivision,
  startResearch,
} from './strategicEngine';

/**
 * Fast O(P + A) strategic AI across all 54 nations and 1,200+ provinces.
 */
export function runStrategicAI(state: StrategicState): void {
  const ownedByFaction = new Map<string, ProvinceState[]>();
  for (const prov of Object.values(state.provinces)) {
    let list = ownedByFaction.get(prov.owner);
    if (!list) {
      list = [];
      ownedByFaction.set(prov.owner, list);
    }
    list.push(prov);
  }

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

    if (fac.resources.industry > 280) {
      const targetProv = ownedProvs[Math.floor(state.day) % ownedProvs.length];
      if (targetProv.factories < 5) {
        buildInProvince(state, fid, targetProv.id, 'factory');
      } else {
        recruitDivision(state, fid, targetProv.id, fac.resources.oil > 120 ? 'armor' : 'infantry');
      }
    }
  }

  for (const army of state.armies) {
    if (army.factionId === state.playerFaction || army.targetProvinceId) continue;
    const tpl = PROVINCE_BY_ID.get(army.provinceId);
    if (!tpl) continue;
    const links = [...tpl.neighbors, ...tpl.seaLinks];
    const hostileTarget = links.find((nid) => {
      const np = state.provinces[nid];
      return np && getRelation(state, army.factionId, np.owner) === 'war';
    });
    if (hostileTarget) {
      const myStrength = army.infantry + army.armor * 2 + army.artillery * 1.5;
      if (myStrength >= 4) {
        orderArmyMove(state, army.id, hostileTarget);
      }
    }
  }
}
