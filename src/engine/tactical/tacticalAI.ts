import { BUILDING_BLUEPRINTS, BuildingKind, TacticalAiDifficulty, TacticalState, UNIT_BLUEPRINTS } from './tacticalTypes';
import {
  canAffordCost,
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
 * - Actively dispatches squads to capture Fuel, Munitions, and Manpower territory sectors (CoH-style).
 * - Fortifies captured Fuel/Munitions sectors with Supply Outpost Caches (+65% yield) and pillboxes.
 * - Dynamically counters heavy player armor with anti-tank guns & combined-arms builds.
 * - Uses lateral flanking vectors for fast mechanized/tank squads around contested VPs & sectors.
 */
export function runTacticalAI(state: TacticalState): void {
  const difficulty: TacticalAiDifficulty = state.config.aiDifficulty ?? 'commander';

  // Recruit AI acts on every other AI cycle to give newcomers breathing room
  if (difficulty === 'recruit' && Math.floor(state.elapsedSec / 1.5) % 2 === 1) {
    return;
  }

  // Marshal AI receives a slight logistical tempo boost
  if (difficulty === 'marshal') {
    state.enemyRequisition += 2.2;
    state.enemyMunitions += 0.55;
    state.enemyFuel += 0.35;
  }

  const enemyBuildings = state.buildings.filter((b) => b.team === 'enemy' && b.hp > 0);
  const enemyUnits = state.units.filter((u) => u.team === 'enemy' && u.hp > 0 && !u.dead);
  const playerArmorCount = state.units.filter(
    (u) => u.team === 'player' && u.hp > 0 && (u.kind === 'medium_tank' || u.kind === 'mechanized')
  ).length;

  const maxUnits = difficulty === 'recruit' ? 10 : difficulty === 'marshal' ? 24 : 18;
  const targetDepots = difficulty === 'recruit' ? 1 : difficulty === 'marshal' ? 3 : 2;
  const targetBunkers = difficulty === 'recruit' ? 1 : difficulty === 'marshal' ? 3 : 2;

  // 1. Expand base structures & fortify captured Fuel/Munitions sectors with Supply Caches
  const hasFoundry = enemyBuildings.some((b) => b.kind === 'armor_foundry');
  const hasArtilleryPark = enemyBuildings.some((b) => b.kind === 'artillery_battery');
  const depotCount = enemyBuildings.filter((b) => b.kind === 'supply_depot').length;
  const bunkerCount = enemyBuildings.filter((b) => b.kind === 'bunker').length;

  const uncachedEnemySectors = state.resourceSectors.filter(
    (sec) => sec.owner === 'enemy' && sec.cachedByTeam !== 'enemy'
  );

  const depotBp = BUILDING_BLUEPRINTS.supply_depot;
  const foundryBp = BUILDING_BLUEPRINTS.armor_foundry;
  const artyBp = BUILDING_BLUEPRINTS.artillery_battery;
  const bunkerBp = BUILDING_BLUEPRINTS.bunker;

  if (
    depotCount < targetDepots &&
    uncachedEnemySectors.length > 0 &&
    canAffordCost(state, 'enemy', depotBp.cost, depotBp.munitionsCost, depotBp.fuelCost)
  ) {
    // Prioritize fortifying captured Fuel/Munitions sectors into CoH Resource Caches
    const sorted = [...uncachedEnemySectors].sort((a, b) => (b.fuelPerSec + b.munitionsPerSec) - (a.fuelPerSec + a.munitionsPerSec));
    const candidates: [number, number][] = [];
    for (const sec of sorted) {
      candidates.push([sec.gx + 1, sec.gy], [sec.gx - 1, sec.gy], [sec.gx, sec.gy + 1], [sec.gx, sec.gy - 1]);
    }
    tryPlaceFromCandidates(state, 'supply_depot', candidates);
  } else if (
    !hasFoundry &&
    canAffordCost(state, 'enemy', foundryBp.cost, foundryBp.munitionsCost, foundryBp.fuelCost)
  ) {
    tryPlaceFromCandidates(state, 'armor_foundry', [
      [31, 10],
      [28, 10],
      [32, 12],
      [26, 6],
    ]);
  } else if (
    difficulty !== 'recruit' &&
    !hasArtilleryPark &&
    canAffordCost(state, 'enemy', artyBp.cost, artyBp.munitionsCost, artyBp.fuelCost)
  ) {
    tryPlaceFromCandidates(state, 'artillery_battery', [
      [34, 9],
      [29, 3],
      [35, 11],
      [26, 4],
    ]);
  } else if (
    bunkerCount < targetBunkers &&
    canAffordCost(state, 'enemy', bunkerBp.cost, bunkerBp.munitionsCost, bunkerBp.fuelCost)
  ) {
    tryPlaceFromCandidates(state, 'bunker', [
      [25, 13],
      [27, 15],
      [23, 11],
      [29, 14],
    ]);
  }

  // 2. Train adaptive combined-arms counter-composition (checking Manpower + Munitions + Fuel)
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

    const airBp = UNIT_BLUEPRINTS.air_recon;
    const artUnitBp = UNIT_BLUEPRINTS.artillery;
    const tankBp = UNIT_BLUEPRINTS.medium_tank;
    const mechBp = UNIT_BLUEPRINTS.mechanized;
    const atBp = UNIT_BLUEPRINTS.anti_tank;
    const infBp = UNIT_BLUEPRINTS.infantry;

    if (
      difficulty === 'marshal' &&
      hq &&
      enemyAirCount < 2 &&
      enemyUnits.length >= 8 &&
      canAffordCost(state, 'enemy', airBp.cost, airBp.munitionsCost, airBp.fuelCost)
    ) {
      queueUnitProduction(state, hq.id, 'air_recon');
    } else if (
      artilleryPark &&
      enemyArtCount < (difficulty === 'marshal' ? 3 : 2) &&
      canAffordCost(state, 'enemy', artUnitBp.cost, artUnitBp.munitionsCost, artUnitBp.fuelCost)
    ) {
      queueUnitProduction(state, artilleryPark.id, 'artillery');
    } else if (foundry) {
      const preferMech = enemyUnits.length % 3 === 0;
      if (!preferMech && canAffordCost(state, 'enemy', tankBp.cost, tankBp.munitionsCost, tankBp.fuelCost)) {
        queueUnitProduction(state, foundry.id, 'medium_tank');
      } else if (canAffordCost(state, 'enemy', mechBp.cost, mechBp.munitionsCost, mechBp.fuelCost)) {
        queueUnitProduction(state, foundry.id, 'mechanized');
      }
    } else if (barracks) {
      const needAT =
        playerArmorCount >= 2 &&
        enemyUnits.length % 2 === 0 &&
        canAffordCost(state, 'enemy', atBp.cost, atBp.munitionsCost, atBp.fuelCost);
      if (needAT) {
        queueUnitProduction(state, barracks.id, 'anti_tank');
      } else if (canAffordCost(state, 'enemy', infBp.cost, infBp.munitionsCost, infBp.fuelCost)) {
        queueUnitProduction(state, barracks.id, 'infantry');
      }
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

  // 4. Direct idle enemy units:
  //    - First secure home & flank Fuel/Munitions/Manpower Territory Sectors so AI gathers Fuel & Ammo!
  //    - Then contest Victory Towers or press player base/forces depending on Victory Mode.
  const idleEnemy = enemyUnits.filter(
    (u) => u.stance !== 'retreat' && u.path.length === 0 && !u.targetEntityId
  );

  // Opening/Ongoing Territory Sector Capture Dispatch (even 1 idle ground squad can cap!)
  const enemyHeldSectors = state.resourceSectors.filter((s) => s.owner === 'enemy').length;
  const unheldSectors = state.resourceSectors
    .filter((s) => s.owner !== 'enemy')
    .sort((a, b) => Math.hypot(a.gx - 33, a.gy - 6) - Math.hypot(b.gx - 33, b.gy - 6));

  if (idleEnemy.length > 0 && unheldSectors.length > 0 && enemyHeldSectors < 4 && state.victoryMode !== 'hold_the_line') {
    const groundIdle = idleEnemy.filter((u) => u.kind !== 'air_recon');
    if (groundIdle.length > 0) {
      // Send 1–2 squads to nearest unheld Fuel / Munitions / Manpower sectors
      const capCount = Math.min(groundIdle.length, Math.min(2, unheldSectors.length));
      for (let i = 0; i < capCount; i++) {
        const targetSec = unheldSectors[i];
        orderUnitsMove(state, [groundIdle[i].id], targetSec.gx + 0.5, targetSec.gy + 0.5, true);
      }
      if (idleEnemy.length <= capCount) return;
    }
  }

  const remainingIdle = enemyUnits.filter(
    (u) => u.stance !== 'retreat' && u.path.length === 0 && !u.targetEntityId
  );
  const minSquadPush = difficulty === 'recruit' ? 3 : 2;

  if (remainingIdle.length >= minSquadPush) {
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
    } else if (unheldSectors.length > 0 && enemyHeldSectors < 5) {
      primaryTarget = { x: unheldSectors[0].gx + 0.5, y: unheldSectors[0].gy + 0.5 };
      flankTarget = pickPlayerTarget();
    } else {
      primaryTarget = pickPlayerTarget();
      flankTarget =
        playerUnits.length > 0
          ? { x: playerUnits[0].x, y: playerUnits[0].y }
          : primaryTarget;
    }

    if (difficulty === 'recruit') {
      orderUnitsMove(
        state,
        remainingIdle.map((u) => u.id),
        primaryTarget.x,
        primaryTarget.y,
        true
      );
      return;
    }

    const flankers = remainingIdle.filter(
      (u) => u.kind === 'mechanized' || u.kind === 'medium_tank' || u.kind === 'air_recon'
    );
    const mainLine = remainingIdle.filter(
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
