import { FactionId } from '../../data/factions';
import { WORLD_PROVINCES } from '../../data/worldMap';
import { TECH_TREE } from '../../data/techTree';
import { StrategicState } from './types';
import {
  buildInProvince,
  getRelation,
  orderArmyMove,
  recruitDivision,
  startResearch,
} from './strategicEngine';

/**
 * Runs periodic strategic AI decisions for all non-player nations.
 */
export function runStrategicAI(state: StrategicState): void {
  const factionIds = Object.keys(state.factions) as FactionId[];

  for (const fid of factionIds) {
    if (fid === state.playerFaction) continue;
    const fac = state.factions[fid];
    const ownedProvs = Object.values(state.provinces).filter((p) => p.owner === fid);
    if (ownedProvs.length === 0) continue;

    // 1. Research next available tech
    if (!fac.activeResearch) {
      const nextTech = TECH_TREE.find(
        (t) =>
          !fac.unlockedTechs.includes(t.id) &&
          (!t.prereq || fac.unlockedTechs.includes(t.prereq)) &&
          fac.resources.industry >= t.costIC &&
          fac.resources.politicalPower >= t.costPP
      );
      if (nextTech) {
        startResearch(state, fid, nextTech.id);
      }
    }

    // 2. Build factory or recruit division if rich
    if (fac.resources.industry > 280) {
      const targetProv = ownedProvs[Math.floor(state.day) % ownedProvs.length];
      if (targetProv.factories < 5) {
        buildInProvince(state, fid, targetProv.id, 'factory');
      } else {
        recruitDivision(state, fid, targetProv.id, fac.resources.oil > 120 ? 'armor' : 'infantry');
      }
    }

    // 3. Move idle armies toward hostile adjacent provinces if at war
    const myArmies = state.armies.filter((a) => a.factionId === fid && !a.targetProvinceId);
    for (const army of myArmies) {
      const tpl = WORLD_PROVINCES.find((p) => p.id === army.provinceId);
      if (!tpl) continue;
      const links = [...tpl.neighbors, ...(tpl.seaLinks ?? [])];
      const hostileTarget = links.find((nid) => {
        const np = state.provinces[nid];
        return np && getRelation(state, fid, np.owner) === 'war';
      });
      if (hostileTarget) {
        const myStrength = army.infantry + army.armor * 2 + army.artillery * 1.5;
        if (myStrength >= 4) {
          orderArmyMove(state, army.id, hostileTarget);
        }
      }
    }
  }
}
