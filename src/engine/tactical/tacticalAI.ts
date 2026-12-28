import { TacticalState } from './tacticalTypes';
import {
  canPlaceBuilding,
  orderUnitsMove,
  placeBuilding,
  queueUnitProduction,
} from './tacticalEngine';

/**
 * Real-time AI opponent for the 2D Isometric Tactical Battle layer.
 * - Expands depots, armor foundry, artillery park, and pillboxes.
 * - Dynamically counters heavy player armor with anti-tank guns.
 * - Uses lateral flanking vectors for fast mechanized/tank squads around contested VPs.
 */
export function runTacticalAI(state: TacticalState): void {
  const enemyBuildings = state.buildings.filter((b) => b.team === 'enemy');
  const enemyUnits = state.units.filter((u) => u.team === 'enemy');
  const playerArmorCount = state.units.filter(
    (u) => u.team === 'player' && (u.kind === 'medium_tank' || u.kind === 'mechanized')
  ).length;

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

  // 2. Train adaptive counter-composition
  if (enemyUnits.length < 18) {
    const foundry = enemyBuildings.find(
      (b) => b.kind === 'armor_foundry' && b.buildProgress >= 1 && b.queue.length < 2
    );
    if (foundry && state.enemyRequisition >= 190) {
      queueUnitProduction(
        state,
        foundry.id,
        enemyUnits.length % 3 === 0 ? 'mechanized' : 'medium_tank'
      );
    } else {
      const barracks = enemyBuildings.find(
        (b) => b.kind === 'barracks' && b.buildProgress >= 1 && b.queue.length < 2
      );
      if (barracks && state.enemyRequisition >= 100) {
        const needAT = playerArmorCount >= 2 && enemyUnits.length % 2 === 0;
        queueUnitProduction(state, barracks.id, needAT ? 'anti_tank' : 'infantry');
      }
    }
  }

  // 3. Direct idle enemy units with flanking split:
  //    - Infantry/AT/Artillery press main uncaptured VP
  //    - Fast Armor/Mechanized flank laterally around contested VPs
  const idleEnemy = enemyUnits.filter((u) => u.path.length === 0 && !u.targetEntityId);
  if (idleEnemy.length >= 2) {
    const unheldVPs = state.victoryPoints.filter((vp) => vp.owner !== 'enemy');
    const primaryTarget = unheldVPs[0] ? { x: unheldVPs[0].gx, y: unheldVPs[0].gy } : { x: 6, y: 33 };
    const flankVP = unheldVPs[1] ?? unheldVPs[0];

    const flankers = idleEnemy.filter((u) => u.kind === 'mechanized' || u.kind === 'medium_tank');
    const mainLine = idleEnemy.filter((u) => u.kind !== 'mechanized' && u.kind !== 'medium_tank');

    if (mainLine.length > 0) {
      orderUnitsMove(
        state,
        mainLine.map((u) => u.id),
        primaryTarget.x,
        primaryTarget.y,
        true
      );
    }
    if (flankers.length > 0) {
      const fx = flankVP ? Math.max(3, Math.min(36, flankVP.gx + (state.elapsedSec % 20 > 10 ? 4 : -4))) : 10;
      const fy = flankVP ? Math.max(3, Math.min(36, flankVP.gy + (state.elapsedSec % 20 > 10 ? -3 : 3))) : 28;
      orderUnitsMove(
        state,
        flankers.map((u) => u.id),
        fx,
        fy,
        true
      );
    }
  }
}
