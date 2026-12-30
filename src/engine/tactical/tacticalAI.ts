import { FACTIONS } from '../../data/factions';
import {
  BUILDING_BLUEPRINTS,
  BuildingKind,
  FIELD_UPGRADE_BLUEPRINTS,
  FieldUpgradeId,
  TacticalAiDifficulty,
  TacticalState,
  TacticalUnit,
  UNIT_BLUEPRINTS,
} from './tacticalTypes';
import {
  canAffordCost,
  canPlaceBuilding,
  getBuildingCenter,
  getGeneralAbilityMunitionsCost,
  isEntityVisibleToTeam,
  orderUnitsAttackTarget,
  orderUnitsGuard,
  orderUnitsMove,
  orderUnitsRetreat,
  placeBuilding,
  queueUnitProduction,
  startFieldUpgrade,
  triggerTeamGeneralAbility,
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
 * Zero-Cheat Real-Time Tactical AI Opponent (Recruit / Commander / Marshal).
 *
 * ZERO hidden resource cheats — enemy economy runs on the exact same base trickle,
 * Territory Sectors, Supply Caches, and Field Upgrades as the player.
 * Difficulty scales strictly through:
 *  - Decision cadence (Recruit 3.0s, Commander 1.5s, Marshal 0.9s)
 *  - Real vision-bounded intelligence gathering & active scouting
 *  - Base defense scramble & destroyed-infrastructure recovery (rebuilds Barracks/Foundry)
 *  - Observed counter-composition & Field Doctrine research
 *  - Multi-axis armor flanking (`wedge` + `line`), wounded-armor retreat micro, focus-fire & General Ability
 */
export function runTacticalAI(state: TacticalState): void {
  const difficulty: TacticalAiDifficulty = state.config.aiDifficulty ?? 'commander';

  const enemyBuildings = state.buildings.filter((b) => b.team === 'enemy' && b.hp > 0);
  const enemyUnits = state.units.filter((u) => u.team === 'enemy' && u.hp > 0 && !u.dead);
  const enemyHQ = enemyBuildings.find((b) => b.kind === 'hq');
  const hqCenter = enemyHQ ? getBuildingCenter(enemyHQ) : { x: 33, y: 6 };

  // 0. Real Vision-Bounded Intelligence Scan (no omniscient maphack!)
  const mem = state.enemyMemory;
  const visiblePlayerUnits: TacticalUnit[] = [];
  for (const u of state.units) {
    if (u.team !== 'player' || u.hp <= 0 || u.dead) continue;
    if (isEntityVisibleToTeam(state, 'enemy', u.x, u.y, false)) {
      visiblePlayerUnits.push(u);
    }
  }

  if (visiblePlayerUnits.length > 0) {
    mem.observedPlayerKinds = {
      infantry: 0,
      anti_tank: 0,
      mechanized: 0,
      medium_tank: 0,
      artillery: 0,
      air_recon: 0,
    };
    let sx = 0;
    let sy = 0;
    for (const pu of visiblePlayerUnits) {
      mem.observedPlayerKinds[pu.kind]++;
      sx += pu.x;
      sy += pu.y;
    }
    mem.lastSeenPlayerPos = { x: sx / visiblePlayerUnits.length, y: sy / visiblePlayerUnits.length };
  }

  const observedArmorCount = mem.observedPlayerKinds.medium_tank + mem.observedPlayerKinds.mechanized;
  const observedInfantryCount = mem.observedPlayerKinds.infantry + mem.observedPlayerKinds.anti_tank;

  const maxUnits = difficulty === 'recruit' ? 12 : difficulty === 'marshal' ? 24 : 18;
  const targetDepots = difficulty === 'recruit' ? 1 : difficulty === 'marshal' ? 3 : 2;
  const targetBunkers = difficulty === 'recruit' ? 1 : difficulty === 'marshal' ? 3 : 2;

  // 1. Infrastructure Recovery & Economic Expansion (rebuilds lost Barracks/Foundry + fortifies Sectors)
  const hasBarracks = enemyBuildings.some((b) => b.kind === 'barracks');
  const hasFoundry = enemyBuildings.some((b) => b.kind === 'armor_foundry');
  const hasArtilleryPark = enemyBuildings.some((b) => b.kind === 'artillery_battery');
  const depotCount = enemyBuildings.filter((b) => b.kind === 'supply_depot').length;
  const bunkerCount = enemyBuildings.filter((b) => b.kind === 'bunker').length;

  const uncachedEnemySectors = state.resourceSectors.filter(
    (sec) => sec.owner === 'enemy' && sec.cachedByTeam !== 'enemy'
  );

  const barracksBp = BUILDING_BLUEPRINTS.barracks;
  const depotBp = BUILDING_BLUEPRINTS.supply_depot;
  const foundryBp = BUILDING_BLUEPRINTS.armor_foundry;
  const artyBp = BUILDING_BLUEPRINTS.artillery_battery;
  const bunkerBp = BUILDING_BLUEPRINTS.bunker;

  if (
    !hasBarracks &&
    canAffordCost(state, 'enemy', barracksBp.cost, barracksBp.munitionsCost, barracksBp.fuelCost)
  ) {
    // Emergency infrastructure recovery: rebuild destroyed Barracks near HQ!
    tryPlaceFromCandidates(state, 'barracks', [
      [29, 7],
      [30, 9],
      [27, 6],
      [33, 9],
      [28, 4],
    ]);
  } else if (
    depotCount < targetDepots &&
    uncachedEnemySectors.length > 0 &&
    canAffordCost(state, 'enemy', depotBp.cost, depotBp.munitionsCost, depotBp.fuelCost)
  ) {
    // Fortify highest-value captured Fuel/Munitions sectors into CoH Resource Caches (+65% yield)
    const sorted = [...uncachedEnemySectors].sort(
      (a, b) => b.fuelPerSec * 2 + b.munitionsPerSec - (a.fuelPerSec * 2 + a.munitionsPerSec)
    );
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
      [34, 8],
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

  // 2. Field Doctrine Research (Commander up to 3 upgrades, Marshal full 6-upgrade doctrine; zero cheats!)
  if (difficulty !== 'recruit' && !state.enemyActiveUpgrade && enemyHQ && enemyHQ.buildProgress >= 1) {
    const maxUpgrades = difficulty === 'marshal' ? 6 : 3;
    if (state.enemyUpgrades.length < maxUpgrades && enemyUnits.length >= 4) {
      const upgradeOrder: FieldUpgradeId[] =
        difficulty === 'marshal'
          ? [
              'field_logistics',
              observedArmorCount >= 2 ? 'infantry_weapons' : 'composite_armor',
              'composite_armor',
              'forward_optics',
              'fire_control',
              'field_fortifications',
            ]
          : ['field_logistics', 'infantry_weapons', 'composite_armor'];

      for (const upgId of upgradeOrder) {
        if (state.enemyUpgrades.includes(upgId)) continue;
        const ubp = FIELD_UPGRADE_BLUEPRINTS[upgId];
        // Leave modest Munitions/Fuel reserve so production never starves
        if (
          state.enemyMunitions >= ubp.munitionsCost + 15 &&
          state.enemyFuel >= ubp.fuelCost + 10
        ) {
          startFieldUpgrade(state, 'enemy', upgId);
          break;
        }
      }
    }
  }

  // 3. Adaptive Combined-Arms Counter-Production (driven by observed player intel!)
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
    const enemyAtCount = enemyUnits.filter((u) => u.kind === 'anti_tank').length;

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
      enemyUnits.length >= 7 &&
      canAffordCost(state, 'enemy', airBp.cost, airBp.munitionsCost, airBp.fuelCost)
    ) {
      queueUnitProduction(state, hq.id, 'air_recon');
    } else if (
      artilleryPark &&
      enemyArtCount < (difficulty === 'marshal' ? 3 : 2) &&
      canAffordCost(state, 'enemy', artUnitBp.cost, artUnitBp.munitionsCost, artUnitBp.fuelCost)
    ) {
      queueUnitProduction(state, artilleryPark.id, 'artillery');
    } else if (
      barracks &&
      observedArmorCount >= 2 &&
      enemyAtCount < Math.min(4, observedArmorCount) &&
      canAffordCost(state, 'enemy', atBp.cost, atBp.munitionsCost, atBp.fuelCost)
    ) {
      // Counter observed heavy player armor with Anti-Tank crews
      queueUnitProduction(state, barracks.id, 'anti_tank');
    } else if (foundry) {
      const preferMech = observedInfantryCount > observedArmorCount * 2 || enemyUnits.length % 3 === 0;
      if (!preferMech && canAffordCost(state, 'enemy', tankBp.cost, tankBp.munitionsCost, tankBp.fuelCost)) {
        queueUnitProduction(state, foundry.id, 'medium_tank');
      } else if (canAffordCost(state, 'enemy', mechBp.cost, mechBp.munitionsCost, mechBp.fuelCost)) {
        queueUnitProduction(state, foundry.id, 'mechanized');
      } else if (canAffordCost(state, 'enemy', tankBp.cost, tankBp.munitionsCost, tankBp.fuelCost)) {
        queueUnitProduction(state, foundry.id, 'medium_tank');
      }
    } else if (barracks && canAffordCost(state, 'enemy', infBp.cost, infBp.munitionsCost, infBp.fuelCost)) {
      queueUnitProduction(state, barracks.id, 'infantry');
    }
  }

  // 4. Marshal Micro: Retreat critically wounded heavy armor/artillery to HQ for repair
  if (difficulty === 'marshal') {
    const woundedArmor = enemyUnits.filter(
      (u) =>
        (u.kind === 'medium_tank' || u.kind === 'artillery') &&
        u.stance !== 'retreat' &&
        u.hp / u.maxHp < 0.3
    );
    if (woundedArmor.length > 0) {
      orderUnitsRetreat(
        state,
        woundedArmor.map((u) => u.id)
      );
    }
  }

  // 5. Enemy General Special Ability Execution (Commander / Marshal — pays full Munitions + cooldown!)
  if (difficulty !== 'recruit' && state.enemyAbilityCooldown <= 0) {
    const enemyFaction = state.config.enemyFaction;
    const abilityCost = getGeneralAbilityMunitionsCost(enemyFaction);
    const abilityType = FACTIONS[enemyFaction]?.specialAbility.type;
    if (state.enemyMunitions >= abilityCost) {
      if (abilityType === 'fortify_line') {
        const woundedCount = enemyUnits.filter((u) => u.hp / u.maxHp < 0.65).length;
        if (woundedCount >= 3) {
          triggerTeamGeneralAbility(state, 'enemy', hqCenter.x, hqCenter.y);
        }
      } else if (abilityType === 'blitz_charge') {
        if (visiblePlayerUnits.length >= 2 && enemyUnits.length >= 4) {
          triggerTeamGeneralAbility(state, 'enemy', enemyUnits[0].x, enemyUnits[0].y);
        }
      } else if (abilityType === 'cipher_reveal') {
        if (visiblePlayerUnits.length === 0 && state.elapsedSec > 25) {
          triggerTeamGeneralAbility(state, 'enemy', 20, 20);
        }
      } else if (visiblePlayerUnits.length >= 2) {
        // Artillery barrage / air strike on densest visible player squad cluster
        let bestCenter = visiblePlayerUnits[0];
        let bestCluster = 0;
        for (const candidate of visiblePlayerUnits) {
          let cluster = 0;
          for (const other of visiblePlayerUnits) {
            if (Math.hypot(other.x - candidate.x, other.y - candidate.y) <= 4.5) cluster++;
          }
          if (cluster > bestCluster) {
            bestCluster = cluster;
            bestCenter = candidate;
          }
        }
        const minCluster = difficulty === 'marshal' ? 2 : 3;
        if (bestCluster >= minCluster) {
          triggerTeamGeneralAbility(state, 'enemy', bestCenter.x, bestCenter.y);
        }
      }
    }
  }

  // 6. Emergency Base Defense Scramble (react immediately when HQ/base structures are raided!)
  const baseThreat =
    visiblePlayerUnits.find((pu) => Math.hypot(pu.x - hqCenter.x, pu.y - hqCenter.y) <= 12) ??
    null;
  const defensePoint = baseThreat
    ? { x: baseThreat.x, y: baseThreat.y }
    : mem.underAttackTimer > 0 && mem.underAttackPos
      ? mem.underAttackPos
      : null;

  if (defensePoint && difficulty !== 'recruit') {
    const defenders = enemyUnits
      .filter(
        (u) =>
          u.stance !== 'retreat' &&
          Math.hypot(u.x - defensePoint.x, u.y - defensePoint.y) <= 16
      )
      .sort(
        (a, b) =>
          Math.hypot(a.x - defensePoint.x, a.y - defensePoint.y) -
          Math.hypot(b.x - defensePoint.x, b.y - defensePoint.y)
      )
      .slice(0, difficulty === 'marshal' ? 6 : 4);

    if (defenders.length > 0) {
      if (baseThreat) {
        orderUnitsAttackTarget(
          state,
          defenders.map((d) => d.id),
          baseThreat.id
        );
      } else if (enemyHQ) {
        orderUnitsGuard(
          state,
          defenders.map((d) => d.id),
          { entityId: enemyHQ.id }
        );
      } else {
        orderUnitsMove(
          state,
          defenders.map((d) => d.id),
          defensePoint.x,
          defensePoint.y,
          true,
          'line'
        );
      }
    }
  }

  // 7. Marshal Focus-Fire Micro: prioritize wounded high-threat targets (artillery/tanks)
  if (difficulty === 'marshal' && visiblePlayerUnits.length > 0) {
    const priorityTarget = [...visiblePlayerUnits].sort((a, b) => {
      const valA = (a.kind === 'artillery' ? 3 : a.kind === 'medium_tank' ? 2 : 1) + (1 - a.hp / a.maxHp) * 2;
      const valB = (b.kind === 'artillery' ? 3 : b.kind === 'medium_tank' ? 2 : 1) + (1 - b.hp / b.maxHp) * 2;
      return valB - valA;
    })[0];
    if (priorityTarget) {
      const nearbyStrikers = enemyUnits.filter(
        (u) =>
          u.stance !== 'retreat' &&
          Math.hypot(u.x - priorityTarget.x, u.y - priorityTarget.y) <= UNIT_BLUEPRINTS[u.kind].range + 1.5
      );
      if (nearbyStrikers.length >= 2) {
        orderUnitsAttackTarget(
          state,
          nearbyStrikers.slice(0, 4).map((u) => u.id),
          priorityTarget.id
        );
      }
    }
  }

  // 8. Territory Capture, Active Scouting & Coordinated Multi-Axis Offensive Pushes
  if (enemyBuildings.length === 0 && visiblePlayerUnits.length === 0) return;

  const idleEnemy = enemyUnits.filter(
    (u) => u.stance !== 'retreat' && u.stance !== 'guard' && u.path.length === 0 && !u.targetEntityId
  );
  if (idleEnemy.length === 0) return;

  const enemyHeldSectors = state.resourceSectors.filter((s) => s.owner === 'enemy').length;
  const unheldSectors = state.resourceSectors
    .filter((s) => s.owner !== 'enemy')
    .sort((a, b) => Math.hypot(a.gx - hqCenter.x, a.gy - hqCenter.y) - Math.hypot(b.gx - hqCenter.x, b.gy - hqCenter.y));

  // 8a. Active Scouting when no player forces are currently spotted (sweep near-to-far from enemy HQ)
  if (difficulty !== 'recruit' && visiblePlayerUnits.length === 0 && idleEnemy.length >= 1) {
    const scoutPool = idleEnemy.filter((u) => u.kind === 'air_recon' || u.kind === 'mechanized' || u.kind === 'infantry');
    if (scoutPool.length > 0 && state.resourceSectors.length > 0) {
      const scoutTargets: Array<{ x: number; y: number }> = [
        ...unheldSectors.map((sec) => ({ x: sec.gx + 0.5, y: sec.gy + 0.5 })),
        ...state.victoryPoints
          .map((vp) => ({ x: vp.gx, y: vp.gy }))
          .sort((a, b) => Math.hypot(a.x - hqCenter.x, a.y - hqCenter.y) - Math.hypot(b.x - hqCenter.x, b.y - hqCenter.y)),
        { x: 10, y: 29 },
      ];
      if (scoutTargets.length > 0) {
        const chosen = scoutTargets[mem.scoutCursor % scoutTargets.length];
        mem.scoutCursor++;
        orderUnitsMove(state, [scoutPool[0].id], chosen.x, chosen.y, true, 'column');
        if (idleEnemy.length === 1) return;
      }
    }
  }

  // 8b. Territory Sector Capture Dispatch (Fuel / Munitions / Manpower)
  const capIdle = enemyUnits.filter(
    (u) => u.stance !== 'retreat' && u.stance !== 'guard' && u.path.length === 0 && !u.targetEntityId && u.kind !== 'air_recon'
  );
  if (capIdle.length > 0 && unheldSectors.length > 0 && enemyHeldSectors < 4 && state.victoryMode !== 'hold_the_line') {
    const capCount = Math.min(capIdle.length, Math.min(2, unheldSectors.length));
    for (let i = 0; i < capCount; i++) {
      const targetSec = unheldSectors[i];
      orderUnitsMove(state, [capIdle[i].id], targetSec.gx + 0.5, targetSec.gy + 0.5, true, 'column');
    }
    if (capIdle.length <= capCount) return;
  }

  // 8c. Coordinated Combined-Arms Push (Victory Towers, Contested Sectors, or Observed Enemy Base)
  const remainingIdle = enemyUnits.filter(
    (u) => u.stance !== 'retreat' && u.stance !== 'guard' && u.path.length === 0 && !u.targetEntityId
  );
  const minSquadPush = difficulty === 'recruit' ? 3 : 2;
  if (remainingIdle.length < minSquadPush) return;

  const unheldVPs = state.victoryPoints.filter((vp) => vp.owner !== 'enemy');
  const fallbackPlayerBase = mem.lastSeenPlayerPos ?? { x: 6, y: 33 };

  let primaryTarget: { x: number; y: number };
  let flankTarget: { x: number; y: number };

  if (state.victoryMode === 'hold_the_line') {
    primaryTarget = fallbackPlayerBase;
    flankTarget = unheldVPs[0] ? { x: unheldVPs[0].gx, y: unheldVPs[0].gy } : primaryTarget;
  } else if (state.victoryPoints.length > 0 && unheldVPs.length > 0) {
    primaryTarget = { x: unheldVPs[0].gx, y: unheldVPs[0].gy };
    const flankVP = unheldVPs[1] ?? unheldVPs[0];
    flankTarget = { x: flankVP.gx, y: flankVP.gy };
  } else if (unheldSectors.length > 0 && enemyHeldSectors < 5) {
    primaryTarget = { x: unheldSectors[0].gx + 0.5, y: unheldSectors[0].gy + 0.5 };
    flankTarget = fallbackPlayerBase;
  } else {
    primaryTarget = fallbackPlayerBase;
    flankTarget = visiblePlayerUnits[0] ? { x: visiblePlayerUnits[0].x, y: visiblePlayerUnits[0].y } : { x: 6, y: 33 };
  }

  if (difficulty === 'recruit') {
    orderUnitsMove(
      state,
      remainingIdle.map((u) => u.id),
      primaryTarget.x,
      primaryTarget.y,
      true,
      'box'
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
      true,
      'line'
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
      true,
      'wedge'
    );
  }
}
