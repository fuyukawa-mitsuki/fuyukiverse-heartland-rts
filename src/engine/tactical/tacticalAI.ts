import { FACTIONS } from '../../data/factions';
import {
  BUILDING_BLUEPRINTS,
  BuildingKind,
  FIELD_UPGRADE_BLUEPRINTS,
  FieldUpgradeId,
  TacticalAiDifficulty,
  EnemyAiMemory,
  TacticalSlotRuntime,
  TacticalState,
  TacticalTeam,
  TacticalUnit,
  UNIT_BLUEPRINTS,
  UnitKind,
} from './tacticalTypes';
import {
  areEntitiesHostile,
  canAffordCost,
  canPlaceBuilding,
  getBridgeCenter,
  getBuildingCenter,
  getGeneralAbilityMunitionsCost,
  getSlotRuntime,
  isEntityVisibleToTeam,
  orderUnitsAttackBridge,
  orderUnitsAttackTarget,
  orderUnitsGuard,
  orderUnitsMove,
  orderUnitsRepairBridge,
  orderUnitsRetreat,
  placeBuilding,
  queueUnitProduction,
  startFieldUpgrade,
  triggerTeamGeneralAbility,
} from './tacticalEngine';

function createZeroObservedKinds(): Record<UnitKind, number> {
  return {
    infantry: 0,
    anti_tank: 0,
    mechanized: 0,
    medium_tank: 0,
    artillery: 0,
    air_recon: 0,
    gunboat: 0,
    monitor: 0,
    fighter: 0,
    dive_bomber: 0,
  };
}

function tryPlaceFromCandidates(
  state: TacticalState,
  team: TacticalTeam,
  kind: BuildingKind,
  candidates: [number, number][],
  slotId?: number
): boolean {
  for (const [gx, gy] of candidates) {
    if (canPlaceBuilding(state, team, kind, gx, gy, slotId)) {
      return placeBuilding(state, team, kind, gx, gy, slotId);
    }
  }
  return false;
}

function buildRelativeCandidates(
  hqX: number,
  hqY: number,
  width: number,
  height: number,
  offsets: [number, number][]
): [number, number][] {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const sx = hqX >= cx ? -1 : 1;
  const sy = hqY >= cy ? -1 : 1;
  const res: [number, number][] = [];
  for (const [dx, dy] of offsets) {
    const gx = Math.max(2, Math.min(width - 4, Math.round(hqX + dx * sx)));
    const gy = Math.max(2, Math.min(height - 4, Math.round(hqY + dy * sy)));
    res.push([gx, gy]);
  }
  return res;
}

function findCoastalCandidates(
  state: TacticalState,
  team: TacticalTeam,
  hqX: number,
  hqY: number,
  slotId?: number
): [number, number][] {
  const maxR = Math.min(24, Math.max(12, Math.round(state.width * 0.2)));
  const found: [number, number][] = [];
  const step = state.width > 64 ? 2 : 1;
  for (let r = 3; r <= maxR && found.length < 6; r += step) {
    for (let dx = -r; dx <= r && found.length < 6; dx += step) {
      for (const dy of [-r, r]) {
        const gx = Math.round(hqX + dx);
        const gy = Math.round(hqY + dy);
        if (gx < 2 || gx >= state.width - 3 || gy < 2 || gy >= state.height - 3) continue;
        if (canPlaceBuilding(state, team, 'naval_pier', gx, gy, slotId)) {
          found.push([gx, gy]);
        }
      }
    }
    for (let dy = -r + step; dy <= r - step && found.length < 6; dy += step) {
      for (const dx of [-r, r]) {
        const gx = Math.round(hqX + dx);
        const gy = Math.round(hqY + dy);
        if (gx < 2 || gx >= state.width - 3 || gy < 2 || gy >= state.height - 3) continue;
        if (canPlaceBuilding(state, team, 'naval_pier', gx, gy, slotId)) {
          found.push([gx, gy]);
        }
      }
    }
  }
  return found;
}

function runSlotAIInternal(
  state: TacticalState,
  slotId: number,
  team: TacticalTeam,
  allianceTeam: number,
  factionId: string,
  difficulty: TacticalAiDifficulty,
  mem: EnemyAiMemory,
  popCap: number
): void {
  const isPrimaryEnemy = slotId === 1;
  const selfIdentity = { team, ownerSlotId: slotId, allianceTeam };

  const ownBuildings = state.buildings.filter(
    (b) => (b.ownerSlotId ?? (b.team === 'player' ? 0 : 1)) === slotId && b.hp > 0
  );
  const ownUnits = state.units.filter(
    (u) => (u.ownerSlotId ?? (u.team === 'player' ? 0 : 1)) === slotId && u.hp > 0 && !u.dead
  );
  const ownHQ = ownBuildings.find((b) => b.kind === 'hq');
  const defaultFallbackHq =
    slotId === 1
      ? { x: Math.max(4, state.width - 7), y: 6 }
      : { x: state.width * 0.5, y: state.height * 0.5 };
  const hqCenter = ownHQ ? getBuildingCenter(ownHQ) : defaultFallbackHq;

  // 0. Real Vision-Bounded Intelligence Scan (no omniscient maphack!)
  const visibleHostileUnits: TacticalUnit[] = [];
  for (const u of state.units) {
    if (u.hp <= 0 || u.dead) continue;
    if (!areEntitiesHostile(selfIdentity, u)) continue;
    const isVisible =
      slotId === 1
        ? isEntityVisibleToTeam(state, 'enemy', u.x, u.y, false)
        : ownUnits.some((ou) => Math.hypot(ou.x - u.x, ou.y - u.y) <= UNIT_BLUEPRINTS[ou.kind].vision + 1) ||
          ownBuildings.some((ob) => {
            const c = getBuildingCenter(ob);
            return Math.hypot(c.x - u.x, c.y - u.y) <= BUILDING_BLUEPRINTS[ob.kind].vision + 1;
          });
    if (isVisible) {
      visibleHostileUnits.push(u);
    }
  }

  if (visibleHostileUnits.length > 0) {
    mem.observedPlayerKinds = createZeroObservedKinds();
    let sx = 0;
    let sy = 0;
    for (const hu of visibleHostileUnits) {
      mem.observedPlayerKinds[hu.kind] = (mem.observedPlayerKinds[hu.kind] ?? 0) + 1;
      sx += hu.x;
      sy += hu.y;
    }
    mem.lastSeenPlayerPos = {
      x: sx / visibleHostileUnits.length,
      y: sy / visibleHostileUnits.length,
    };
  }

  const observedArmorCount =
    (mem.observedPlayerKinds.medium_tank ?? 0) + (mem.observedPlayerKinds.mechanized ?? 0);
  const observedInfantryCount =
    (mem.observedPlayerKinds.infantry ?? 0) + (mem.observedPlayerKinds.anti_tank ?? 0);
  const observedAirCount =
    (mem.observedPlayerKinds.fighter ?? 0) +
    (mem.observedPlayerKinds.dive_bomber ?? 0) +
    (mem.observedPlayerKinds.air_recon ?? 0);

  const diffMaxUnits = difficulty === 'recruit' ? 12 : difficulty === 'marshal' ? 24 : 18;
  const maxUnits = Math.min(popCap, diffMaxUnits);
  const targetDepots = difficulty === 'recruit' ? 1 : difficulty === 'marshal' ? 3 : 2;
  const targetBunkers = difficulty === 'recruit' ? 1 : difficulty === 'marshal' ? 3 : 2;

  // 1. Infrastructure Recovery & Economic Expansion (HQ-relative so 40..512 maps & all 8 spawns work!)
  const hasBarracks = ownBuildings.some((b) => b.kind === 'barracks');
  const hasFoundry = ownBuildings.some((b) => b.kind === 'armor_foundry');
  const hasArtilleryPark = ownBuildings.some((b) => b.kind === 'artillery_battery');
  const hasNavalPier = ownBuildings.some((b) => b.kind === 'naval_pier');
  const hasAirfield = ownBuildings.some((b) => b.kind === 'airfield');
  const depotCount = ownBuildings.filter((b) => b.kind === 'supply_depot').length;
  const bunkerCount = ownBuildings.filter((b) => b.kind === 'bunker').length;

  const uncachedOwnSectors = state.resourceSectors.filter(
    (sec) => sec.owner === team && sec.cachedByTeam !== team
  );

  const barracksBp = BUILDING_BLUEPRINTS.barracks;
  const depotBp = BUILDING_BLUEPRINTS.supply_depot;
  const foundryBp = BUILDING_BLUEPRINTS.armor_foundry;
  const artyBp = BUILDING_BLUEPRINTS.artillery_battery;
  const bunkerBp = BUILDING_BLUEPRINTS.bunker;
  const navalBp = BUILDING_BLUEPRINTS.naval_pier;
  const airfieldBp = BUILDING_BLUEPRINTS.airfield;

  const hasWaterTheatre =
    (state.bridges && state.bridges.length > 0) ||
    state.config.mapPreset === 'bridge_viaduct' ||
    state.config.mapPreset === 'bridge_twin_spans' ||
    state.config.mapPreset === 'strait_causeway' ||
    state.config.mapPreset === 'river_crossing';

  if (
    !hasBarracks &&
    canAffordCost(state, team, barracksBp.cost, barracksBp.munitionsCost, barracksBp.fuelCost, slotId)
  ) {
    const candidates = buildRelativeCandidates(hqCenter.x, hqCenter.y, state.width, state.height, [
      [4, 1],
      [3, 3],
      [6, 0],
      [0, 3],
      [5, -2],
    ]);
    tryPlaceFromCandidates(state, team, 'barracks', candidates, slotId);
  } else if (
    depotCount < targetDepots &&
    uncachedOwnSectors.length > 0 &&
    canAffordCost(state, team, depotBp.cost, depotBp.munitionsCost, depotBp.fuelCost, slotId)
  ) {
    const sorted = [...uncachedOwnSectors].sort(
      (a, b) => b.fuelPerSec * 2 + b.munitionsPerSec - (a.fuelPerSec * 2 + a.munitionsPerSec)
    );
    const candidates: [number, number][] = [];
    for (const sec of sorted.slice(0, 3)) {
      candidates.push(
        [sec.gx + 1, sec.gy],
        [sec.gx - 1, sec.gy],
        [sec.gx, sec.gy + 1],
        [sec.gx, sec.gy - 1]
      );
    }
    tryPlaceFromCandidates(state, team, 'supply_depot', candidates, slotId);
  } else if (
    !hasFoundry &&
    canAffordCost(state, team, foundryBp.cost, foundryBp.munitionsCost, foundryBp.fuelCost, slotId)
  ) {
    const candidates = buildRelativeCandidates(hqCenter.x, hqCenter.y, state.width, state.height, [
      [2, 4],
      [5, 4],
      [1, 6],
      [7, 1],
      [-1, 3],
    ]);
    tryPlaceFromCandidates(state, team, 'armor_foundry', candidates, slotId);
  } else if (
    hasWaterTheatre &&
    !hasNavalPier &&
    state.elapsedSec >= 20 &&
    canAffordCost(state, team, navalBp.cost, navalBp.munitionsCost, navalBp.fuelCost, slotId)
  ) {
    const coastal = findCoastalCandidates(state, team, hqCenter.x, hqCenter.y, slotId);
    if (coastal.length > 0) {
      tryPlaceFromCandidates(state, team, 'naval_pier', coastal, slotId);
    }
  } else if (
    difficulty !== 'recruit' &&
    !hasAirfield &&
    hasFoundry &&
    state.elapsedSec >= 40 &&
    canAffordCost(state, team, airfieldBp.cost, airfieldBp.munitionsCost, airfieldBp.fuelCost, slotId)
  ) {
    const candidates = buildRelativeCandidates(hqCenter.x, hqCenter.y, state.width, state.height, [
      [-2, 5],
      [6, -3],
      [8, 3],
      [3, 7],
      [-3, -2],
    ]);
    tryPlaceFromCandidates(state, team, 'airfield', candidates, slotId);
  } else if (
    difficulty !== 'recruit' &&
    !hasArtilleryPark &&
    canAffordCost(state, team, artyBp.cost, artyBp.munitionsCost, artyBp.fuelCost, slotId)
  ) {
    const candidates = buildRelativeCandidates(hqCenter.x, hqCenter.y, state.width, state.height, [
      [-1, 4],
      [4, -3],
      [-2, 6],
      [7, -2],
    ]);
    tryPlaceFromCandidates(state, team, 'artillery_battery', candidates, slotId);
  } else if (
    bunkerCount < targetBunkers &&
    canAffordCost(state, team, bunkerBp.cost, bunkerBp.munitionsCost, bunkerBp.fuelCost, slotId)
  ) {
    // Prefer fortifying nearest intact bridgehead if within 22 tiles, else forward of HQ
    const bridgeCandidates: [number, number][] = [];
    if (state.bridges && state.bridges.length > 0) {
      const nearBridge = [...state.bridges]
        .filter((br) => br.state !== 'destroyed')
        .sort((a, b) => {
          const ca = getBridgeCenter(a);
          const cb = getBridgeCenter(b);
          return Math.hypot(ca.x - hqCenter.x, ca.y - hqCenter.y) - Math.hypot(cb.x - hqCenter.x, cb.y - hqCenter.y);
        })[0];
      if (nearBridge) {
        const nearestBank = [...nearBridge.bankTiles].sort(
          (a, b) => Math.hypot(a.x - hqCenter.x, a.y - hqCenter.y) - Math.hypot(b.x - hqCenter.x, b.y - hqCenter.y)
        )[0];
        if (nearestBank && Math.hypot(nearestBank.x - hqCenter.x, nearestBank.y - hqCenter.y) <= 22) {
          bridgeCandidates.push(
            [Math.round(nearestBank.x) + 1, Math.round(nearestBank.y)],
            [Math.round(nearestBank.x) - 1, Math.round(nearestBank.y)],
            [Math.round(nearestBank.x), Math.round(nearestBank.y) + 1],
            [Math.round(nearestBank.x), Math.round(nearestBank.y) - 1]
          );
        }
      }
    }
    const hqBunkers = buildRelativeCandidates(hqCenter.x, hqCenter.y, state.width, state.height, [
      [8, 7],
      [6, 9],
      [10, 5],
      [4, 8],
    ]);
    tryPlaceFromCandidates(state, team, 'bunker', [...bridgeCandidates, ...hqBunkers], slotId);
  }

  // 2. Field Doctrine Research (Primary Enemy Slot 1 — zero cheats!)
  if (isPrimaryEnemy && difficulty !== 'recruit' && !state.enemyActiveUpgrade && ownHQ && ownHQ.buildProgress >= 1) {
    const maxUpgrades = difficulty === 'marshal' ? 6 : 3;
    if (state.enemyUpgrades.length < maxUpgrades && ownUnits.length >= 4) {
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
        if (state.enemyMunitions >= ubp.munitionsCost + 15 && state.enemyFuel >= ubp.fuelCost + 10) {
          startFieldUpgrade(state, 'enemy', upgId);
          break;
        }
      }
    }
  }

  // 3. Adaptive Combined-Arms Counter-Production (Land + Naval + Air!)
  if (ownUnits.length < maxUnits) {
    const airfield = ownBuildings.find(
      (b) => b.kind === 'airfield' && b.buildProgress >= 1 && b.queue.length < 1
    );
    const navalPier = ownBuildings.find(
      (b) => b.kind === 'naval_pier' && b.buildProgress >= 1 && b.queue.length < 1
    );
    const artilleryPark = ownBuildings.find(
      (b) => b.kind === 'artillery_battery' && b.buildProgress >= 1 && b.queue.length < 1
    );
    const foundry = ownBuildings.find(
      (b) => b.kind === 'armor_foundry' && b.buildProgress >= 1 && b.queue.length < 2
    );
    const barracks = ownBuildings.find(
      (b) => b.kind === 'barracks' && b.buildProgress >= 1 && b.queue.length < 2
    );
    const hq = ownBuildings.find(
      (b) => b.kind === 'hq' && b.buildProgress >= 1 && b.queue.length < 1
    );

    const ownArtCount = ownUnits.filter((u) => u.kind === 'artillery').length;
    const ownAirCount = ownUnits.filter(
      (u) => u.kind === 'air_recon' || u.kind === 'fighter' || u.kind === 'dive_bomber'
    ).length;
    const ownNavalCount = ownUnits.filter((u) => u.kind === 'gunboat' || u.kind === 'monitor').length;
    const ownAtCount = ownUnits.filter((u) => u.kind === 'anti_tank').length;

    const airBp = UNIT_BLUEPRINTS.air_recon;
    const fighterBp = UNIT_BLUEPRINTS.fighter;
    const bomberBp = UNIT_BLUEPRINTS.dive_bomber;
    const gunboatBp = UNIT_BLUEPRINTS.gunboat;
    const monitorBp = UNIT_BLUEPRINTS.monitor;
    const artUnitBp = UNIT_BLUEPRINTS.artillery;
    const tankBp = UNIT_BLUEPRINTS.medium_tank;
    const mechBp = UNIT_BLUEPRINTS.mechanized;
    const atBp = UNIT_BLUEPRINTS.anti_tank;
    const infBp = UNIT_BLUEPRINTS.infantry;

    if (
      airfield &&
      ownAirCount < (difficulty === 'marshal' ? 3 : 2) &&
      (observedAirCount > 0 || observedArmorCount >= 1 || (state.bridges?.length ?? 0) > 0)
    ) {
      if (
        observedAirCount > 0 &&
        canAffordCost(state, team, fighterBp.cost, fighterBp.munitionsCost, fighterBp.fuelCost, slotId)
      ) {
        queueUnitProduction(state, airfield.id, 'fighter');
      } else if (
        canAffordCost(state, team, bomberBp.cost, bomberBp.munitionsCost, bomberBp.fuelCost, slotId)
      ) {
        queueUnitProduction(state, airfield.id, 'dive_bomber');
      }
    } else if (navalPier && ownNavalCount < (difficulty === 'marshal' ? 3 : 2)) {
      if (
        ownNavalCount >= 1 &&
        canAffordCost(state, team, monitorBp.cost, monitorBp.munitionsCost, monitorBp.fuelCost, slotId)
      ) {
        queueUnitProduction(state, navalPier.id, 'monitor');
      } else if (
        canAffordCost(state, team, gunboatBp.cost, gunboatBp.munitionsCost, gunboatBp.fuelCost, slotId)
      ) {
        queueUnitProduction(state, navalPier.id, 'gunboat');
      }
    } else if (
      difficulty === 'marshal' &&
      hq &&
      ownAirCount < 2 &&
      ownUnits.length >= 7 &&
      canAffordCost(state, team, airBp.cost, airBp.munitionsCost, airBp.fuelCost, slotId)
    ) {
      queueUnitProduction(state, hq.id, 'air_recon');
    } else if (
      artilleryPark &&
      ownArtCount < (difficulty === 'marshal' ? 3 : 2) &&
      canAffordCost(state, team, artUnitBp.cost, artUnitBp.munitionsCost, artUnitBp.fuelCost, slotId)
    ) {
      queueUnitProduction(state, artilleryPark.id, 'artillery');
    } else if (
      barracks &&
      observedArmorCount >= 2 &&
      ownAtCount < Math.min(4, observedArmorCount) &&
      canAffordCost(state, team, atBp.cost, atBp.munitionsCost, atBp.fuelCost, slotId)
    ) {
      queueUnitProduction(state, barracks.id, 'anti_tank');
    } else if (foundry) {
      const preferMech = observedInfantryCount > observedArmorCount * 2 || ownUnits.length % 3 === 0;
      if (!preferMech && canAffordCost(state, team, tankBp.cost, tankBp.munitionsCost, tankBp.fuelCost, slotId)) {
        queueUnitProduction(state, foundry.id, 'medium_tank');
      } else if (canAffordCost(state, team, mechBp.cost, mechBp.munitionsCost, mechBp.fuelCost, slotId)) {
        queueUnitProduction(state, foundry.id, 'mechanized');
      } else if (canAffordCost(state, team, tankBp.cost, tankBp.munitionsCost, tankBp.fuelCost, slotId)) {
        queueUnitProduction(state, foundry.id, 'medium_tank');
      }
    } else if (barracks && canAffordCost(state, team, infBp.cost, infBp.munitionsCost, infBp.fuelCost, slotId)) {
      queueUnitProduction(state, barracks.id, 'infantry');
    }
  }

  // 4. Marshal Micro: Retreat critically wounded heavy armor/artillery to HQ for repair
  if (difficulty === 'marshal') {
    const woundedArmor = ownUnits.filter(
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

  // 5. Primary Enemy General Special Ability Execution (pays full Munitions + cooldown!)
  if (isPrimaryEnemy && difficulty !== 'recruit' && state.enemyAbilityCooldown <= 0) {
    const abilityCost = getGeneralAbilityMunitionsCost(factionId);
    const abilityType = FACTIONS[factionId]?.specialAbility.type;
    if (state.enemyMunitions >= abilityCost) {
      if (abilityType === 'fortify_line') {
        const woundedCount = ownUnits.filter((u) => u.hp / u.maxHp < 0.65).length;
        if (woundedCount >= 3) {
          triggerTeamGeneralAbility(state, 'enemy', hqCenter.x, hqCenter.y);
        }
      } else if (abilityType === 'blitz_charge') {
        if (visibleHostileUnits.length >= 2 && ownUnits.length >= 4) {
          triggerTeamGeneralAbility(state, 'enemy', ownUnits[0].x, ownUnits[0].y);
        }
      } else if (abilityType === 'cipher_reveal') {
        if (visibleHostileUnits.length === 0 && state.elapsedSec > 25) {
          triggerTeamGeneralAbility(state, 'enemy', state.width * 0.5, state.height * 0.5);
        }
      } else if (visibleHostileUnits.length >= 2) {
        let bestCenter = visibleHostileUnits[0];
        let bestCluster = 0;
        for (const candidate of visibleHostileUnits) {
          let cluster = 0;
          for (const other of visibleHostileUnits) {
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

  // 6. Emergency Base Defense Scramble
  const baseThreat =
    visibleHostileUnits.find((hu) => Math.hypot(hu.x - hqCenter.x, hu.y - hqCenter.y) <= 14) ??
    null;
  const defensePoint = baseThreat
    ? { x: baseThreat.x, y: baseThreat.y }
    : mem.underAttackTimer > 0 && mem.underAttackPos
      ? mem.underAttackPos
      : null;

  if (defensePoint && difficulty !== 'recruit') {
    const defenders = ownUnits
      .filter(
        (u) =>
          u.stance !== 'retreat' &&
          Math.hypot(u.x - defensePoint.x, u.y - defensePoint.y) <= 18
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
      } else if (ownHQ) {
        orderUnitsGuard(
          state,
          defenders.map((d) => d.id),
          { entityId: ownHQ.id }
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

  // 7. Bridge-Aware Tactical Decisions (Rebuild blown spans or bombard enemy-held chokepoints)
  if (state.bridges && state.bridges.length > 0) {
    // 7a. Rebuild destroyed bridges if we have infantry + 35 Munitions
    const destroyedBridge = state.bridges.find((br) => br.state === 'destroyed');
    if (destroyedBridge && canAffordCost(state, team, 0, 35, 0, slotId)) {
      const alreadyRepairing = ownUnits.some((u) => u.repairBridgeId === destroyedBridge.id);
      if (!alreadyRepairing) {
        const engineer = ownUnits.find(
          (u) => u.kind === 'infantry' && u.stance !== 'retreat' && !u.targetEntityId && !u.repairBridgeId
        );
        if (engineer) {
          orderUnitsRepairBridge(state, [engineer.id], destroyedBridge.id);
        }
      }
    }

    // 7b. Bombard enemy-crossed bridges when outgunned (Commander / Marshal)
    if (difficulty !== 'recruit' && visibleHostileUnits.length > ownUnits.length * 1.15) {
      const threatenedBridge = state.bridges.find((br) => {
        if (br.state === 'destroyed') return false;
        const bc = getBridgeCenter(br);
        return visibleHostileUnits.some((hu) => Math.hypot(hu.x - bc.x, hu.y - bc.y) <= 5.5);
      });
      if (threatenedBridge) {
        const bridgeBusters = ownUnits.filter(
          (u) =>
            (u.kind === 'artillery' || u.kind === 'dive_bomber' || u.kind === 'monitor') &&
            u.stance !== 'retreat' &&
            !u.targetBridgeId
        );
        if (bridgeBusters.length > 0) {
          orderUnitsAttackBridge(
            state,
            bridgeBusters.slice(0, 2).map((u) => u.id),
            threatenedBridge.id
          );
        }
      }
    }
  }

  // 8. Marshal Focus-Fire Micro
  if (difficulty === 'marshal' && visibleHostileUnits.length > 0) {
    const priorityTarget = [...visibleHostileUnits].sort((a, b) => {
      const valA =
        (a.kind === 'artillery' || a.kind === 'monitor' ? 3 : a.kind === 'medium_tank' || a.kind === 'dive_bomber' ? 2 : 1) +
        (1 - a.hp / a.maxHp) * 2;
      const valB =
        (b.kind === 'artillery' || b.kind === 'monitor' ? 3 : b.kind === 'medium_tank' || b.kind === 'dive_bomber' ? 2 : 1) +
        (1 - b.hp / b.maxHp) * 2;
      return valB - valA;
    })[0];
    if (priorityTarget) {
      const nearbyStrikers = ownUnits.filter(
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

  // 9. Territory Capture, Active Scouting & Coordinated Multi-Axis Offensive Pushes
  if (ownBuildings.length === 0 && visibleHostileUnits.length === 0) return;

  const idleUnits = ownUnits.filter(
    (u) =>
      u.stance !== 'retreat' &&
      u.stance !== 'guard' &&
      u.path.length === 0 &&
      !u.targetEntityId &&
      !u.targetBridgeId &&
      !u.repairBridgeId
  );
  if (idleUnits.length === 0) return;

  const ownHeldSectors = state.resourceSectors.filter((s) => s.owner === team).length;
  const unheldSectors = state.resourceSectors
    .filter((s) => s.owner !== team)
    .sort((a, b) => Math.hypot(a.gx - hqCenter.x, a.gy - hqCenter.y) - Math.hypot(b.gx - hqCenter.x, b.gy - hqCenter.y));

  // 9a. Naval units patrol water near bridges or bombard hostile shore positions
  const idleNaval = idleUnits.filter((u) => u.kind === 'gunboat' || u.kind === 'monitor');
  if (idleNaval.length > 0 && state.bridges && state.bridges.length > 0) {
    const targetBr = state.bridges[mem.scoutCursor % state.bridges.length];
    const bc = getBridgeCenter(targetBr);
    orderUnitsMove(
      state,
      idleNaval.map((u) => u.id),
      bc.x,
      bc.y,
      true,
      'line'
    );
  }

  const idleLandAndAir = idleUnits.filter((u) => u.kind !== 'gunboat' && u.kind !== 'monitor');
  if (idleLandAndAir.length === 0) return;

  // 9b. Territory Sector Capture Dispatch (runs immediately even during 25s early buildup grace!)
  const capIdle = idleLandAndAir.filter(
    (u) => u.kind !== 'air_recon' && u.kind !== 'fighter' && u.kind !== 'dive_bomber'
  );
  if (capIdle.length > 0 && unheldSectors.length > 0 && ownHeldSectors < 4 && state.victoryMode !== 'hold_the_line') {
    const capCount = Math.min(capIdle.length, Math.min(2, unheldSectors.length));
    for (let i = 0; i < capCount; i++) {
      const targetSec = unheldSectors[i];
      orderUnitsMove(state, [capIdle[i].id], targetSec.gx + 0.5, targetSec.gy + 0.5, true, 'column');
    }
    if (capIdle.length <= capCount) return;
  }

  // CoH Deliberate Early Buildup Grace (25s): hold off aggressive long-range base pushes early so players establish economy & frontlines
  if (state.elapsedSec < 25 && state.victoryMode !== 'hold_the_line') {
    return;
  }

  // 9c. Active Scouting when no hostile forces are currently spotted
  if (difficulty !== 'recruit' && visibleHostileUnits.length === 0 && idleLandAndAir.length >= 1) {
    const scoutPool = idleLandAndAir.filter(
      (u) => u.kind === 'air_recon' || u.kind === 'fighter' || u.kind === 'mechanized' || u.kind === 'infantry'
    );
    if (scoutPool.length > 0 && state.resourceSectors.length > 0) {
      const scoutTargets: Array<{ x: number; y: number }> = [
        ...unheldSectors.slice(0, 4).map((sec) => ({ x: sec.gx + 0.5, y: sec.gy + 0.5 })),
        ...state.victoryPoints
          .map((vp) => ({ x: vp.gx, y: vp.gy }))
          .sort((a, b) => Math.hypot(a.x - hqCenter.x, a.y - hqCenter.y) - Math.hypot(b.x - hqCenter.x, b.y - hqCenter.y)),
        { x: state.width * 0.5, y: state.height * 0.5 },
      ];
      if (scoutTargets.length > 0) {
        const chosen = scoutTargets[mem.scoutCursor % scoutTargets.length];
        mem.scoutCursor++;
        orderUnitsMove(state, [scoutPool[0].id], chosen.x, chosen.y, true, 'column');
        if (idleLandAndAir.length === 1) return;
      }
    }
  }

  // 9d. Coordinated Combined-Arms Push (Victory Towers, Contested Sectors, or Observed Hostile Base)
  const remainingIdle = ownUnits.filter(
    (u) =>
      u.stance !== 'retreat' &&
      u.stance !== 'guard' &&
      u.path.length === 0 &&
      !u.targetEntityId &&
      !u.targetBridgeId &&
      !u.repairBridgeId &&
      u.kind !== 'gunboat' &&
      u.kind !== 'monitor'
  );
  const minSquadPush = difficulty === 'recruit' ? 3 : 2;
  if (remainingIdle.length < minSquadPush) return;

  const unheldVPs = state.victoryPoints
    .filter((vp) => vp.owner !== team)
    .sort((a, b) => Math.hypot(a.gx - hqCenter.x, a.gy - hqCenter.y) - Math.hypot(b.gx - hqCenter.x, b.gy - hqCenter.y));

  // Locate nearest hostile HQ only as fallback if no VPs or observed hostiles exist
  const nearestHostileHq = state.buildings
    .filter((b) => b.kind === 'hq' && b.hp > 0 && areEntitiesHostile(selfIdentity, b))
    .map((b) => getBuildingCenter(b))
    .sort((a, b) => Math.hypot(a.x - hqCenter.x, a.y - hqCenter.y) - Math.hypot(b.x - hqCenter.x, b.y - hqCenter.y))[0];

  const fallbackHostileBase =
    mem.lastSeenPlayerPos ?? nearestHostileHq ?? { x: state.width * 0.25, y: state.height * 0.75 };

  let primaryTarget: { x: number; y: number };
  let flankTarget: { x: number; y: number };

  if (state.victoryMode === 'hold_the_line') {
    primaryTarget = fallbackHostileBase;
    flankTarget = unheldVPs[0] ? { x: unheldVPs[0].gx, y: unheldVPs[0].gy } : primaryTarget;
  } else if (state.victoryPoints.length > 0 && unheldVPs.length > 0) {
    primaryTarget = { x: unheldVPs[0].gx, y: unheldVPs[0].gy };
    const flankVP = unheldVPs[1] ?? unheldVPs[0];
    flankTarget = { x: flankVP.gx, y: flankVP.gy };
  } else if (unheldSectors.length > 0 && ownHeldSectors < 5) {
    primaryTarget = { x: unheldSectors[0].gx + 0.5, y: unheldSectors[0].gy + 0.5 };
    flankTarget = fallbackHostileBase;
  } else {
    primaryTarget = fallbackHostileBase;
    flankTarget = visibleHostileUnits[0]
      ? { x: visibleHostileUnits[0].x, y: visibleHostileUnits[0].y }
      : fallbackHostileBase;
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
    (u) =>
      u.kind === 'mechanized' ||
      u.kind === 'medium_tank' ||
      u.kind === 'air_recon' ||
      u.kind === 'fighter' ||
      u.kind === 'dive_bomber'
  );
  const mainLine = remainingIdle.filter(
    (u) =>
      u.kind !== 'mechanized' &&
      u.kind !== 'medium_tank' &&
      u.kind !== 'air_recon' &&
      u.kind !== 'fighter' &&
      u.kind !== 'dive_bomber'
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
    const fx = Math.max(3, Math.min(state.width - 4, flankTarget.x + swing));
    const fy = Math.max(3, Math.min(state.height - 4, flankTarget.y - Math.sign(swing) * 3));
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

/**
 * Zero-Cheat Real-Time Tactical AI Opponent (Slot 1 — Primary Enemy).
 */
export function runTacticalAI(state: TacticalState): void {
  const difficulty: TacticalAiDifficulty = state.config.aiDifficulty ?? 'commander';
  const slot1 = getSlotRuntime(state, 1);
  const allianceTeam = slot1?.allianceTeam ?? 2;
  const factionId = slot1?.factionId ?? state.config.enemyFaction;
  const popCap = slot1?.popCap ?? 24;
  runSlotAIInternal(
    state,
    1,
    'enemy',
    allianceTeam,
    factionId,
    difficulty,
    state.enemyMemory,
    popCap
  );
}

/**
 * Zero-Cheat Multi-Faction Tactical AI for Slots 2..7 (Allied Teammates, Multi-Team Enemies, or 8-Player FFA).
 */
export function runTacticalSlotAI(state: TacticalState, slot: TacticalSlotRuntime): void {
  if (slot.isHuman || slot.eliminated) return;
  const humanAlliance = state.slots?.[0]?.allianceTeam ?? 1;
  const team: TacticalTeam = slot.allianceTeam === humanAlliance ? 'player' : 'enemy';
  runSlotAIInternal(
    state,
    slot.slotId,
    team,
    slot.allianceTeam,
    slot.factionId,
    slot.aiDifficulty,
    slot.aiMemory,
    slot.popCap
  );
}
