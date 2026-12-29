import { BuildingKind, TacticalAiDifficulty, TacticalState } from './tacticalTypes';
import {
  canPlaceBuilding,
  orderUnitsMove,
  orderUnitsRetreat,
  placeBuilding,
  queueUnitProduction,
} from './tacticalEngine';

function tryPlaceFromCandidates(
  state: TacticalState,
  kind: BuildingKind,
  candidates: [number, number][]
): boolean {
  for (const [gx, gy] of candidates) {
    if (canPlaceBuilding(state, 'enemy', kind, gx, gy)) {
      return placeBuilding(state, 'enemy', kind, gx, gy);
    }
  }
  return false;
}

/**
 * Real-time AI opponent for the 2D Isometric Tactical Battle layer.
 * - Supports 3 difficulty tiers: 'recruit' | 'commander' | 'marshal'.
 * - Expands depots (prioritizing resource_node tiles), armor foundry, artillery park, and pillboxes.
 * - Dynamically counters heavy player armor with anti-tank guns & combined-arms builds.
 * - Uses lateral flanking vectors for fast mechanized/tank squads around contested VPs.
 */
export function runTacticalAI(state: TacticalState): void {
  const difficulty: TacticalAiDifficulty = state.config.aiDifficulty ?? 'commander';

  // Recruit AI acts on every other AI cycle to give newcomers breathing room
  if (difficulty === 'recruit' && Math.floor(state.elapsedSec / 1.5) % 2 === 1) {
    return;
  }

  // Marshal AI receives a slight logistical tempo boost
  if (difficulty === 'marshal') {
    state.enemyRequisition += 3.5;
  }

  const enemyBuildings = state.buildings.filter((b) => b.team === 'enemy' && b.hp > 0);
  const enemyUnits = state.units.filter((u) => u.team === 'enemy' && u.hp > 0 && !u.dead);
  const playerArmorCount = state.units.filter(
    (u) => u.team === 'player' && u.hp > 0 && (u.kind === 'medium_tank' || u.kind === 'mechanized')
  ).length;

  const maxUnits = difficulty === 'recruit' ? 10 : difficulty === 'marshal' ? 24 : 18;
  const targetDepots = difficulty === 'recruit' ? 1 : difficulty === 'marshal' ? 3 : 2;
  const targetBunkers = difficulty === 'recruit' ? 1 : difficulty === 'marshal' ? 3 : 2;

  // 1. Expand base structures with safe candidate fallback coordinates
  const hasFoundry = enemyBuildings.some((b) => b.kind === 'armor_foundry');
  const hasArtilleryPark = enemyBuildings.some((b) => b.kind === 'artillery_battery');
  const depotCount = enemyBuildings.filter((b) => b.kind === 'supply_depot').length;
  const bunkerCount = enemyBuildings.filter((b) => b.kind === 'bunker').length;

  if (depotCount < targetDepots && state.enemyRequisition >= 135) {
    // Prioritize enemy-side resource nodes (34,14) and (24,7)
    tryPlaceFromCandidates(state, 'supply_depot', [
      [34, 14],
      [24, 7],
      [33, 11],
      [27, 6],
    ]);
  } else if (!hasFoundry && state.enemyRequisition >= 245) {
    tryPlaceFromCandidates(state, 'armor_foundry', [
      [31, 10],
      [28, 10],
      [32, 12],
      [26, 6],
    ]);
  } else if (difficulty !== 'recruit' && !hasArtilleryPark && state.enemyRequisition >= 270) {
    tryPlaceFromCandidates(state, 'artillery_battery', [
      [34, 9],
      [29, 3],
      [35, 11],
      [26, 4],
    ]);
  } else if (bunkerCount < targetBunkers && state.enemyRequisition >= 145) {
    tryPlaceFromCandidates(state, 'bunker', [
      [25, 13],
      [27, 15],
      [23, 11],
      [29, 14],
    ]);
  }

  // 2. Train adaptive combined-arms counter-composition
  if (enemyUnits.length < maxUnits) {
    const artilleryPark = enemyBuildings.find(
      (b) => b.kind === 'artillery_battery' && b.buildProgress >= 1 && b.queue.length < 1
    );
    const foundry = enemyBuildings.find(
      (b) => b.kind === 'armor_foundry' && b.buildProgress >= 1 && b.queue.length < 2
    );
    const barracks = enemyBuildings.find(
      (b) => b.kind === 'barracks' && b.buildProgress >= 1 && b.queue.length < 2
    );
    const hq = enemyBuildings.find(
      (b) => b.kind === 'hq' && b.buildProgress >= 1 && b.queue.length < 1
    );

    const enemyArtCount = enemyUnits.filter((u) => u.kind === 'artillery').length;
    const enemyAirCount = enemyUnits.filter((u) => u.kind === 'air_recon').length;

    if (
      difficulty === 'marshal' &&
      hq &&
      enemyAirCount < 2 &&
      state.enemyRequisition >= 240 &&
      enemyUnits.length >= 8
    ) {
      queueUnitProduction(state, hq.id, 'air_recon');
    } else if (artilleryPark && enemyArtCount < (difficulty === 'marshal' ? 3 : 2) && state.enemyRequisition >= 215) {
      queueUnitProduction(state, artilleryPark.id, 'artillery');
    } else if (foundry && state.enemyRequisition >= 190) {
      queueUnitProduction(
        state,
        foundry.id,
        enemyUnits.length % 3 === 0 ? 'mechanized' : 'medium_tank'
      );
    } else if (barracks && state.enemyRequisition >= 100) {
      const needAT = playerArmorCount >= 2 && enemyUnits.length % 2 === 0;
      queueUnitProduction(state, barracks.id, needAT ? 'anti_tank' : 'infantry');
    }
  }

  // 3. Marshal AI retreats critically wounded heavy armor back to HQ for repair
  if (difficulty === 'marshal') {
    const woundedArmor = enemyUnits.filter(
      (u) =>
        (u.kind === 'medium_tank' || u.kind === 'artillery') &&
        u.stance !== 'retreat' &&
        u.hp / u.maxHp < 0.28
    );
    if (woundedArmor.length > 0) {
      orderUnitsRetreat(
        state,
        woundedArmor.map((u) => u.id)
      );
    }
  }

  // 4. Direct idle enemy units with objective-aware flanking split:
  //    - Tower modes: contest unheld Victory Towers + lateral armor flanking
  //    - Hold the Line: relentless waves toward Player HQ & defensive line
  //    - Annihilation / Destroy HQ / Sabotage: hunt player structures & units directly
  const idleEnemy = enemyUnits.filter(
    (u) => u.stance !== 'retreat' && u.path.length === 0 && !u.targetEntityId
  );
  const minSquadPush = difficulty === 'recruit' ? 3 : 2;

  if (idleEnemy.length >= minSquadPush) {
    const playerBuildings = state.buildings.filter((b) => b.team === 'player' && b.hp > 0);
    const playerUnits = state.units.filter((u) => u.team === 'player' && u.hp > 0 && !u.dead);
    const playerHQ = playerBuildings.find((b) => b.kind === 'hq');

    const pickPlayerTarget = (): { x: number; y: number } => {
      if (playerHQ) return { x: playerHQ.gx + 1, y: playerHQ.gy + 1 };
      if (playerBuildings.length > 0) return { x: playerBuildings[0].gx, y: playerBuildings[0].gy };
      if (playerUnits.length > 0) return { x: playerUnits[0].x, y: playerUnits[0].y };
      return { x: 6, y: 33 };
    };

    const unheldVPs = state.victoryPoints.filter((vp) => vp.owner !== 'enemy');
    let primaryTarget: { x: number; y: number };
    let flankTarget: { x: number; y: number };

    if (state.victoryMode === 'hold_the_line') {
      primaryTarget = pickPlayerTarget();
      flankTarget = unheldVPs[0] ? { x: unheldVPs[0].gx, y: unheldVPs[0].gy } : primaryTarget;
    } else if (state.victoryPoints.length > 0 && unheldVPs.length > 0) {
      primaryTarget = { x: unheldVPs[0].gx, y: unheldVPs[0].gy };
      const flankVP = unheldVPs[1] ?? unheldVPs[0];
      flankTarget = { x: flankVP.gx, y: flankVP.gy };
    } else {
      // Annihilation / Destroy HQ / Sabotage (or all VPs already held): press player forces & base
      primaryTarget = pickPlayerTarget();
      flankTarget =
        playerUnits.length > 0
          ? { x: playerUnits[0].x, y: playerUnits[0].y }
          : primaryTarget;
    }

    if (difficulty === 'recruit') {
      orderUnitsMove(
        state,
        idleEnemy.map((u) => u.id),
        primaryTarget.x,
        primaryTarget.y,
        true
      );
      return;
    }

    const flankers = idleEnemy.filter(
      (u) => u.kind === 'mechanized' || u.kind === 'medium_tank' || u.kind === 'air_recon'
    );
    const mainLine = idleEnemy.filter(
      (u) => u.kind !== 'mechanized' && u.kind !== 'medium_tank' && u.kind !== 'air_recon'
    );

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
      const swing = state.elapsedSec % 20 > 10 ? 4 : -4;
      const fx = Math.max(3, Math.min(36, flankTarget.x + swing));
      const fy = Math.max(3, Math.min(36, flankTarget.y - Math.sign(swing) * 3));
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
