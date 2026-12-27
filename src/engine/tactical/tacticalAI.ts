import { TacticalState } from './tacticalTypes';
import {
  canPlaceBuilding,
  orderUnitsMove,
  placeBuilding,
  queueUnitProduction,
} from './tacticalEngine';

/**
 * Real-time AI opponent for the 2D Isometric Tactical Battle layer.
 * Expands supply depots, constructs armor foundry & bunkers, trains units, and contests VPs / Player HQ.
 */
export function runTacticalAI(state: TacticalState): void {
  const enemyBuildings = state.buildings.filter((b) => b.team === 'enemy');
  const enemyUnits = state.units.filter((u) => u.team === 'enemy');

  // 1. Expand base structures
  const hasFoundry = enemyBuildings.some((b) => b.kind === 'armor_foundry');
  const depotCount = enemyBuildings.filter((b) => b.kind === 'supply_depot').length;
  const bunkerCount = enemyBuildings.filter((b) => b.kind === 'bunker').length;

  if (depotCount < 2 && state.enemyRequisition >= 140) {
    if (canPlaceBuilding(state, 'enemy', 'supply_depot', 34, 14)) {
      placeBuilding(state, 'enemy', 'supply_depot', 34, 14);
    }
  } else if (!hasFoundry && state.enemyRequisition >= 250) {
    if (canPlaceBuilding(state, 'enemy', 'armor_foundry', 31, 10)) {
      placeBuilding(state, 'enemy', 'armor_foundry', 31, 10);
    }
  } else if (bunkerCount < 2 && state.enemyRequisition >= 150) {
    if (canPlaceBuilding(state, 'enemy', 'bunker', 25, 13)) {
      placeBuilding(state, 'enemy', 'bunker', 25, 13);
    }
  }

  // 2. Train reinforcements
  if (enemyUnits.length < 18) {
    const foundry = enemyBuildings.find((b) => b.kind === 'armor_foundry' && b.queue.length < 2);
    if (foundry && state.enemyRequisition >= 190) {
      queueUnitProduction(state, foundry.id, 'medium_tank');
    } else {
      const barracks = enemyBuildings.find((b) => b.kind === 'barracks' && b.queue.length < 2);
      if (barracks && state.enemyRequisition >= 100) {
        queueUnitProduction(state, barracks.id, enemyUnits.length % 3 === 0 ? 'anti_tank' : 'infantry');
      }
    }
  }

  // 3. Direct idle enemy units toward uncaptured VPs or Player HQ
  const idleEnemy = enemyUnits.filter((u) => u.path.length === 0 && !u.targetEntityId);
  if (idleEnemy.length >= 2) {
    const unheldVP = state.victoryPoints.find((vp) => vp.owner !== 'enemy');
    const target = unheldVP ? { x: unheldVP.gx, y: unheldVP.gy } : { x: 6, y: 33 };
    orderUnitsMove(
      state,
      idleEnemy.map((u) => u.id),
      target.x,
      target.y,
      true
    );
  }
}
