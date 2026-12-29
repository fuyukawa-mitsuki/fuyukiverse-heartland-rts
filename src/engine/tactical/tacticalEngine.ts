import { FACTIONS } from '../../data/factions';
import { findGridPath, Point2D } from './isoMath';
import { generateIsometricMap } from './mapGenerator';
import {
  BUILDING_BLUEPRINTS,
  BuildingKind,
  TacticalBattleConfig,
  TacticalBuilding,
  TacticalState,
  TacticalTeam,
  TacticalTickEvents,
  TacticalUnit,
  UNIT_BLUEPRINTS,
  UnitKind,
} from './tacticalTypes';
import { runTacticalAI } from './tacticalAI';

const VET_THRESHOLDS = [100, 260, 500] as const;

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function getBuildingCenter(b: TacticalBuilding): Point2D {
  const fp = BUILDING_BLUEPRINTS[b.kind].footprint;
  return { x: b.gx + fp * 0.5, y: b.gy + fp * 0.5 };
}

export function isTileCover(state: TacticalState, x: number, y: number): boolean {
  const gx = Math.max(0, Math.min(state.width - 1, Math.round(x)));
  const gy = Math.max(0, Math.min(state.height - 1, Math.round(y)));
  const tile = state.tiles[gy * state.width + gx];
  return tile === 'forest' || tile === 'ruins' || tile === 'sandbags' || tile === 'trench';
}

export function isTileWalkable(
  state: TacticalState,
  gx: number,
  gy: number,
  buildingsOverride?: TacticalBuilding[]
): boolean {
  if (gx < 0 || gx >= state.width || gy < 0 || gy >= state.height) return false;
  const tile = state.tiles[gy * state.width + gx];
  if (tile === 'rock' || tile === 'water') return false;
  const blds = buildingsOverride ?? state.buildings;
  for (const b of blds) {
    if (b.hp <= 0) continue;
    const fp = BUILDING_BLUEPRINTS[b.kind].footprint;
    if (gx >= b.gx && gx < b.gx + fp && gy >= b.gy && gy < b.gy + fp) {
      return false;
    }
  }
  return true;
}

/**
 * HIGH-04: Safe spiral spawn search so units never spawn inside HQ, Barracks, rocks, or deep water.
 */
export function findSafeSpawnPoint(
  state: Pick<TacticalState, 'width' | 'height' | 'tiles' | 'buildings' | 'units'>,
  preferX: number,
  preferY: number,
  isAir: boolean
): Point2D {
  const cx = Math.max(1, Math.min(state.width - 2, Math.round(preferX)));
  const cy = Math.max(1, Math.min(state.height - 2, Math.round(preferY)));
  if (isAir) {
    return { x: cx, y: cy };
  }

  const isOccupiedByUnit = (tx: number, ty: number) =>
    state.units.some((u) => u.hp > 0 && !u.dead && Math.hypot(u.x - tx, u.y - ty) < 0.65);

  let fallbackWalkable: Point2D | null = null;

  for (let r = 0; r <= 8; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (r > 0 && Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx < 1 || tx >= state.width - 1 || ty < 1 || ty >= state.height - 1) continue;
        if (!isTileWalkable(state as TacticalState, tx, ty)) continue;
        const pt = { x: tx + 0.45, y: ty + 0.45 };
        if (!fallbackWalkable) fallbackWalkable = pt;
        if (!isOccupiedByUnit(pt.x, pt.y)) {
          return pt;
        }
      }
    }
  }

  return fallbackWalkable ?? { x: cx + 0.45, y: cy + 0.45 };
}

export function getRequiredTechForUnit(kind: UnitKind): string | null {
  if (kind === 'medium_tank') return 'land_2';
  if (kind === 'artillery') return 'land_3';
  if (kind === 'air_recon') return 'air_1';
  return null;
}

export function isUnitUnlocked(state: TacticalState, team: TacticalTeam, kind: UnitKind): boolean {
  if (team !== 'player' || state.config.mode !== 'campaign' || !state.config.unlockedUnits) {
    return true;
  }
  const normalized = new Set<UnitKind>();
  for (const u of state.config.unlockedUnits) {
    if (u === 'at_gun') normalized.add('anti_tank');
    else if (u === 'light_tank') normalized.add('mechanized');
    else normalized.add(u);
  }
  return normalized.has(kind);
}

export function isEntityVisibleToTeam(
  state: TacticalState,
  viewerTeam: TacticalTeam,
  x: number,
  y: number,
  isBuilding = false
): boolean {
  const gx = Math.max(0, Math.min(state.width - 1, Math.round(x)));
  const gy = Math.max(0, Math.min(state.height - 1, Math.round(y)));

  if (viewerTeam === 'player') {
    if (state.cipherRevealTimer > 0) return true;
    const f = state.fog[gy * state.width + gx];
    return isBuilding ? f >= 1 : f === 2;
  }

  // Enemy vision check (prevents AI/enemy units from blind-firing outside their sight)
  const visionBonus = state.config.enemyVisionBonus ?? 0;
  for (const u of state.units) {
    if (u.team !== 'enemy' || u.hp <= 0 || u.dead) continue;
    const vis = UNIT_BLUEPRINTS[u.kind].vision + visionBonus;
    if (Math.hypot(u.x - x, u.y - y) <= vis) return true;
  }
  for (const b of state.buildings) {
    if (b.team !== 'enemy' || b.hp <= 0 || b.buildProgress < 1) continue;
    const c = getBuildingCenter(b);
    const vis = BUILDING_BLUEPRINTS[b.kind].vision + visionBonus;
    if (Math.hypot(c.x - x, c.y - y) <= vis) return true;
  }
  return false;
}

export function getGeneralAbilityMunitionsCost(factionId: string): number {
  const abType = FACTIONS[factionId]?.specialAbility.type;
  if (abType === 'artillery_barrage' || abType === 'air_strike') return 50;
  if (abType === 'cipher_reveal') return 25;
  return 35; // blitz_charge, fortify_line
}

export function canAffordCost(
  state: TacticalState,
  team: TacticalTeam,
  manpower: number,
  munitions = 0,
  fuel = 0
): boolean {
  if (team === 'player') {
    return (
      state.playerRequisition >= manpower &&
      state.playerMunitions >= munitions &&
      state.playerFuel >= fuel
    );
  }
  return (
    state.enemyRequisition >= manpower &&
    state.enemyMunitions >= munitions &&
    state.enemyFuel >= fuel
  );
}

function deductCost(
  state: TacticalState,
  team: TacticalTeam,
  manpower: number,
  munitions = 0,
  fuel = 0
): void {
  if (team === 'player') {
    state.playerRequisition = Math.max(0, state.playerRequisition - manpower);
    state.playerMunitions = Math.max(0, state.playerMunitions - munitions);
    state.playerFuel = Math.max(0, state.playerFuel - fuel);
  } else {
    state.enemyRequisition = Math.max(0, state.enemyRequisition - manpower);
    state.enemyMunitions = Math.max(0, state.enemyMunitions - munitions);
    state.enemyFuel = Math.max(0, state.enemyFuel - fuel);
  }
}

export function canPlaceBuilding(
  state: TacticalState,
  team: TacticalTeam,
  kind: BuildingKind,
  gx: number,
  gy: number
): boolean {
  const bp = BUILDING_BLUEPRINTS[kind];
  if (!canAffordCost(state, team, bp.cost, bp.munitionsCost, bp.fuelCost)) return false;

  for (let dy = 0; dy < bp.footprint; dy++) {
    for (let dx = 0; dx < bp.footprint; dx++) {
      const tx = gx + dx;
      const ty = gy + dy;
      if (tx < 1 || tx >= state.width - 1 || ty < 1 || ty >= state.height - 1) return false;
      const tile = state.tiles[ty * state.width + tx];
      if (tile === 'rock' || tile === 'water' || tile === 'river_ford' || tile === 'bridge') {
        return false;
      }
      if (!isTileWalkable(state, tx, ty)) return false;
    }
  }

  // MED-05: Prevent trapping ground units inside the proposed building footprint
  for (const u of state.units) {
    if (u.hp <= 0 || u.dead) continue;
    if (UNIT_BLUEPRINTS[u.kind].armorClass === 'air') continue;
    if (
      u.x >= gx - 0.35 &&
      u.x <= gx + bp.footprint + 0.35 &&
      u.y >= gy - 0.35 &&
      u.y <= gy + bp.footprint + 0.35
    ) {
      return false;
    }
  }

  const cx = gx + bp.footprint * 0.5;
  const cy = gy + bp.footprint * 0.5;

  // MED-05: Must be within 14 tiles of an existing COMPLETED friendly building (no scaffold chaining)
  const hasNearbyFriendly = state.buildings.some((b) => {
    if (b.team !== team || b.hp <= 0 || b.buildProgress < 1) return false;
    const c = getBuildingCenter(b);
    return Math.hypot(c.x - cx, c.y - cy) <= 14;
  });
  if (hasNearbyFriendly) return true;

  // CoH Observation Post / Forward Defense: allow Supply Depots & Bunkers near any owned Territory Sector
  if (kind === 'supply_depot' || kind === 'bunker') {
    return state.resourceSectors.some(
      (sec) => sec.owner === team && Math.hypot(sec.gx + 0.5 - cx, sec.gy + 0.5 - cy) <= 4.5
    );
  }
  return false;
}

function awardUnitXp(state: TacticalState, unit: TacticalUnit, amount: number): boolean {
  // HIGH-05: Never promote or heal a dead/dying unit (prevents zombie resurrection)
  if (unit.hp <= 0 || unit.dead) return false;

  unit.xp += amount;
  let promoted = false;
  while (unit.vetRank < 3 && unit.xp >= (VET_THRESHOLDS[unit.vetRank as 0 | 1 | 2] ?? Infinity)) {
    unit.vetRank = (unit.vetRank + 1) as 1 | 2 | 3;
    const baseMax = UNIT_BLUEPRINTS[unit.kind].maxHp;
    const newMax = Math.round(baseMax * (1 + unit.vetRank * 0.1));
    unit.maxHp = newMax;
    unit.hp = Math.min(newMax, unit.hp + newMax * 0.25);
    promoted = true;
    const roman = unit.vetRank === 1 ? 'I' : unit.vetRank === 2 ? 'II' : 'III';
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: unit.x,
      y: unit.y,
      text: `+VET ${roman}`,
      color: 0xf59e0b,
      life: 1.4,
      maxLife: 1.4,
    });
  }
  return promoted;
}

function addScorchDecal(state: TacticalState, x: number, y: number, radius: number): void {
  state.scorchDecals.push({
    id: `sc_${state.nextId++}`,
    x,
    y,
    radius,
    alpha: 0.55,
  });
  if (state.scorchDecals.length > 64) {
    state.scorchDecals.shift();
  }
}

export function createInitialTacticalState(config: TacticalBattleConfig): TacticalState {
  const effectiveSeed = config.mapSeed ?? config.seed;
  const map = generateIsometricMap(config.biome, effectiveSeed, config.mapPreset ?? 'standard');
  let nextId = 1;

  const makeBuilding = (
    team: TacticalTeam,
    kind: BuildingKind,
    gx: number,
    gy: number
  ): TacticalBuilding => {
    const bp = BUILDING_BLUEPRINTS[kind];
    const factionId = team === 'player' ? config.playerFaction : config.enemyFaction;
    return {
      id: `bld_${nextId++}`,
      team,
      factionId,
      kind,
      gx,
      gy,
      hp: bp.maxHp,
      maxHp: bp.maxHp,
      cooldown: 0,
      queue: [],
      rallyPoint: {
        x: Math.max(2, Math.min(map.width - 3, team === 'player' ? gx + 4 : gx - 4)),
        y: Math.max(2, Math.min(map.height - 3, team === 'player' ? gy - 3 : gy + 3)),
      },
      selected: false,
      buildProgress: 1,
    };
  };

  const makeUnit = (team: TacticalTeam, kind: UnitKind, x: number, y: number): TacticalUnit => {
    const bp = UNIT_BLUEPRINTS[kind];
    const factionId = team === 'player' ? config.playerFaction : config.enemyFaction;
    const rawVet = team === 'player' ? (config.playerStartVetBonus ?? 0) : (config.enemyStartVetBonus ?? 0);
    const vetRank = Math.max(0, Math.min(3, Math.floor(rawVet))) as 0 | 1 | 2 | 3;
    const maxHp = Math.round(bp.maxHp * (1 + vetRank * 0.1));
    const startXp = vetRank === 0 ? 0 : VET_THRESHOLDS[(vetRank - 1) as 0 | 1 | 2];

    return {
      id: `unit_${nextId++}`,
      team,
      factionId,
      kind,
      x,
      y,
      hp: maxHp,
      maxHp,
      cooldown: 0,
      path: [],
      targetEntityId: null,
      attackMoveTarget: null,
      selected: false,
      facing: team === 'player' ? -Math.PI / 4 : (3 * Math.PI) / 4,
      stance: 'normal',
      dead: false,
      repathCooldown: 0,
      suppression: 0,
      xp: startXp,
      vetRank,
      inCover: false,
      kills: 0,
      controlGroup: null,
      recoilTimer: 0,
      moveBobPhase: (nextId * 0.7) % (Math.PI * 2),
    };
  };

  const buildings: TacticalBuilding[] = [
    // Player base (bottom-left) — HQ + Barracks only; build Supply Caches on captured Territory Sectors!
    makeBuilding('player', 'hq', 4, 33),
    makeBuilding('player', 'barracks', 9, 31),
    // Enemy base (top-right)
    makeBuilding('enemy', 'hq', 33, 5),
    makeBuilding('enemy', 'barracks', 29, 7),
  ];

  // Defender gets defensive pillbox bunkers based on province fortLevel
  const defenderTeam: TacticalTeam = config.playerIsAttacker ? 'enemy' : 'player';
  const fortCount = Math.min(3, Math.max(0, config.fortLevel));
  const bunkerCoords =
    defenderTeam === 'enemy'
      ? [
          [26, 11],
          [28, 13],
          [24, 9],
        ]
      : [
          [13, 28],
          [11, 26],
          [15, 30],
        ];
  for (let i = 0; i < fortCount; i++) {
    buildings.push(makeBuilding(defenderTeam, 'bunker', bunkerCoords[i][0], bunkerCoords[i][1]));
  }

  // Spawn handcrafted campaign mission bonus structures (e.g., sabotage Foundries / Batteries)
  if (config.enemyBonusBuildings && config.enemyBonusBuildings.length > 0) {
    for (const eb of config.enemyBonusBuildings) {
      buildings.push(makeBuilding('enemy', eb.kind, eb.gx, eb.gy));
    }
  }

  const units: TacticalUnit[] = [];
  const tempSpawnCtx = {
    width: map.width,
    height: map.height,
    tiles: map.tiles,
    buildings,
    units,
  };

  // Spawn expeditionary forces safely using spiral search (HIGH-04)
  const spawnForce = (
    team: TacticalTeam,
    force: { infantry: number; armor: number; artillery: number; airSupport: number },
    baseX: number,
    baseY: number
  ) => {
    let idx = 0;
    const place = (kind: UnitKind) => {
      const col = idx % 5;
      const row = Math.floor(idx / 5);
      const prefX = Math.max(2, Math.min(37, baseX + col * 1.3));
      const prefY = Math.max(2, Math.min(37, baseY - row * 1.3));
      const safe = findSafeSpawnPoint(tempSpawnCtx, prefX, prefY, UNIT_BLUEPRINTS[kind].armorClass === 'air');
      units.push(makeUnit(team, kind, safe.x, safe.y));
      idx++;
    };

    const infCount = force.infantry > 0 ? Math.min(14, Math.max(1, force.infantry)) : 0;
    const armCount = Math.max(0, Math.min(8, force.armor));
    const artCount = Math.max(0, Math.min(4, force.artillery));
    const airCount = Math.max(0, Math.min(3, force.airSupport));

    for (let i = 0; i < infCount; i++) place(i >= 4 && i % 4 === 0 ? 'anti_tank' : 'infantry');
    for (let i = 0; i < armCount; i++) place(i % 2 === 0 ? 'medium_tank' : 'mechanized');
    for (let i = 0; i < artCount; i++) place('artillery');
    for (let i = 0; i < airCount; i++) place('air_recon');
  };

  spawnForce('player', config.playerStartingForce, 8, 29);
  spawnForce('enemy', config.enemyStartingForce, 27, 11);

  const victoryMode =
    config.victoryMode ?? (config.mode === 'skirmish' ? 'victory_tower' : 'legacy_hybrid');
  const usesVictoryTowers =
    victoryMode === 'victory_tower' || victoryMode === 'legacy_hybrid' || victoryMode === 'hold_the_line';

  const reqBonus = config.startingReqBonus ?? 0;
  const startTickets =
    config.startingTickets ?? (victoryMode === 'victory_tower' ? 1000 : 300);

  const targetKinds = config.targetBuildingKinds ?? ['armor_foundry', 'artillery_battery'];
  const initialTargetStructures =
    victoryMode === 'destroy_structures'
      ? buildings.filter((b) => b.team === 'enemy' && targetKinds.includes(b.kind)).length
      : 0;

  const hqBp = BUILDING_BLUEPRINTS.hq;
  const playerMotorMult = config.playerReqIncomeMult ?? 1.0;
  const enemyMotorMult = config.enemyReqIncomeMult ?? 1.0;

  const state: TacticalState = {
    config,
    victoryMode,
    vpBleedRatePlayer: 0,
    vpBleedRateEnemy: 0,
    initialTargetStructures,
    width: map.width,
    height: map.height,
    tiles: map.tiles,
    fog: new Uint8Array(map.width * map.height),
    fogUpdateAccum: 0,
    fogVersion: 0,
    elapsedSec: 0,
    paused: false,
    playerRequisition: config.playerStartingReq ?? 320 + reqBonus,
    enemyRequisition: config.enemyStartingReq ?? 300 + reqBonus,
    playerMunitions: 80 + Math.round(reqBonus * 0.25),
    enemyMunitions: 80 + Math.round(reqBonus * 0.25),
    playerFuel: 35 + Math.round(reqBonus * 0.15),
    enemyFuel: 35 + Math.round(reqBonus * 0.15),
    playerIncome: {
      manpower: (hqBp.requisitionPerSec ?? 3) * playerMotorMult,
      munitions: (hqBp.munitionsPerSec ?? 0.35) * playerMotorMult,
      fuel: (hqBp.fuelPerSec ?? 0.2) * playerMotorMult,
    },
    enemyIncome: {
      manpower: (hqBp.requisitionPerSec ?? 3) * enemyMotorMult,
      munitions: (hqBp.munitionsPerSec ?? 0.35) * enemyMotorMult,
      fuel: (hqBp.fuelPerSec ?? 0.2) * enemyMotorMult,
    },
    playerTickets: startTickets,
    enemyTickets: startTickets,
    maxPlayerTickets: startTickets,
    maxEnemyTickets: startTickets,
    playerAbilityCooldown: 5,
    playerBlitzTimer: 0,
    cipherRevealTimer: 0,
    playerAtomicUsed: false,
    atomicTargeting: false,
    pendingAtomicStrike: null,
    units,
    buildings,
    victoryPoints: usesVictoryTowers ? map.victoryPoints : [],
    resourceSectors: map.resourceSectors,
    projectiles: [],
    particles: [],
    muzzleFlashes: [],
    scorchDecals: [],
    treadTracks: [],
    floatingCallouts: [],
    cameraShake: 0,
    metrics: {
      playerUnitsLost: 0,
      enemyUnitsLost: 0,
      playerBuildingsLost: 0,
      enemyBuildingsLost: 0,
      damageDealt: 0,
      mvpUnitId: null,
      mvpUnit: null,
    },
    buildPlacementKind: null,
    abilityTargeting: false,
    winner: null,
    nextId,
  };

  for (const u of state.units) {
    u.inCover = UNIT_BLUEPRINTS[u.kind].armorClass !== 'air' && isTileCover(state, u.x, u.y);
  }
  updateFogOfWar(state);
  return state;
}

export function placeBuilding(
  state: TacticalState,
  team: TacticalTeam,
  kind: BuildingKind,
  gx: number,
  gy: number
): boolean {
  if (!canPlaceBuilding(state, team, kind, gx, gy)) return false;
  const bp = BUILDING_BLUEPRINTS[kind];
  deductCost(state, team, bp.cost, bp.munitionsCost, bp.fuelCost);

  const factionId = team === 'player' ? state.config.playerFaction : state.config.enemyFaction;
  state.buildings.push({
    id: `bld_${state.nextId++}`,
    team,
    factionId,
    kind,
    gx,
    gy,
    hp: Math.round(bp.maxHp * 0.25),
    maxHp: bp.maxHp,
    cooldown: 0,
    queue: [],
    rallyPoint: {
      x: Math.max(2, Math.min(state.width - 2, team === 'player' ? gx + 3 : gx - 3)),
      y: Math.max(2, Math.min(state.height - 2, team === 'player' ? gy - 3 : gy + 3)),
    },
    selected: false,
    buildProgress: 0.05,
  });

  if (team === 'player') {
    state.buildPlacementKind = null;
  }
  updateFogOfWar(state);
  return true;
}

export function queueUnitProduction(state: TacticalState, buildingId: string, unitKind: UnitKind): boolean {
  const bld = state.buildings.find((b) => b.id === buildingId);
  if (!bld || bld.buildProgress < 1 || bld.hp <= 0) return false;
  const bbp = BUILDING_BLUEPRINTS[bld.kind];
  if (!bbp.trainableUnits.includes(unitKind) || bld.queue.length >= 5) return false;

  // Campaign Tech-Gating check
  if (!isUnitUnlocked(state, bld.team, unitKind)) return false;

  const ubp = UNIT_BLUEPRINTS[unitKind];
  if (!canAffordCost(state, bld.team, ubp.cost, ubp.munitionsCost, ubp.fuelCost)) return false;

  deductCost(state, bld.team, ubp.cost, ubp.munitionsCost, ubp.fuelCost);

  bld.queue.push({
    unitKind,
    remainingSec: ubp.buildTime,
    totalSec: ubp.buildTime,
  });
  return true;
}

export function orderUnitsMove(
  state: TacticalState,
  unitIds: string[],
  targetX: number,
  targetY: number,
  attackMove = true
): void {
  const tx = Math.max(1, Math.min(state.width - 2, targetX));
  const ty = Math.max(1, Math.min(state.height - 2, targetY));

  unitIds.forEach((uid, idx) => {
    const u = state.units.find((unit) => unit.id === uid && unit.hp > 0 && !unit.dead);
    if (!u) return;
    const angle = (idx / Math.max(1, unitIds.length)) * Math.PI * 2;
    const spread = unitIds.length > 1 ? 0.9 : 0;
    const gx = Math.max(1, Math.min(state.width - 2, tx + Math.cos(angle) * spread));
    const gy = Math.max(1, Math.min(state.height - 2, ty + Math.sin(angle) * spread));

    u.stance = 'normal';
    u.targetEntityId = null;
    u.attackMoveTarget = attackMove ? { x: gx, y: gy } : null;
    if (UNIT_BLUEPRINTS[u.kind].armorClass === 'air') {
      u.path = [{ x: gx, y: gy }];
    } else {
      u.path = findGridPath(u.x, u.y, gx, gy, state.width, state.height, (x, y) => isTileWalkable(state, x, y));
    }
  });
}

export function issueStopOrder(state: TacticalState, unitIds: string[]): void {
  for (const uid of unitIds) {
    const u = state.units.find((unit) => unit.id === uid && unit.hp > 0 && !unit.dead);
    if (!u) continue;
    u.stance = 'normal';
    u.path = [];
    u.targetEntityId = null;
    u.attackMoveTarget = null;
  }
}

export function orderUnitsHoldPosition(state: TacticalState, unitIds: string[], hold = true): number {
  let count = 0;
  for (const uid of unitIds) {
    const u = state.units.find((unit) => unit.id === uid && unit.hp > 0 && !unit.dead);
    if (!u) continue;
    u.stance = hold ? 'hold' : 'normal';
    u.path = [];
    u.targetEntityId = null;
    u.attackMoveTarget = null;
    count++;
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: u.x,
      y: u.y,
      text: hold ? 'HOLD' : 'FREE',
      color: 0x38bdf8,
      life: 0.9,
      maxLife: 0.9,
    });
  }
  return count;
}

export function toggleHoldPosition(state: TacticalState, unitIds: string[], hold?: boolean): number {
  if (typeof hold === 'boolean') {
    return orderUnitsHoldPosition(state, unitIds, hold);
  }
  const anyNotHold = unitIds.some((uid) => {
    const u = state.units.find((unit) => unit.id === uid && unit.hp > 0 && !unit.dead);
    return u && u.stance !== 'hold';
  });
  return orderUnitsHoldPosition(state, unitIds, anyNotHold);
}

export function orderUnitsRetreat(state: TacticalState, unitIds: string[]): number {
  let count = 0;
  for (const uid of unitIds) {
    const u = state.units.find((unit) => unit.id === uid && unit.hp > 0 && !unit.dead);
    if (!u) continue;

    const hq =
      state.buildings.find((b) => b.team === u.team && b.kind === 'hq' && b.hp > 0) ??
      state.buildings.find((b) => b.team === u.team && b.kind === 'supply_depot' && b.hp > 0);
    const destPref = hq
      ? { x: getBuildingCenter(hq).x + (u.team === 'player' ? 2 : -2), y: getBuildingCenter(hq).y + (u.team === 'player' ? -2 : 2) }
      : u.team === 'player'
        ? { x: 6, y: 33 }
        : { x: 33, y: 6 };

    const safeDest = findSafeSpawnPoint(state, destPref.x, destPref.y, UNIT_BLUEPRINTS[u.kind].armorClass === 'air');
    u.stance = 'retreat';
    u.targetEntityId = null;
    u.attackMoveTarget = null;
    u.suppression = 0;

    if (UNIT_BLUEPRINTS[u.kind].armorClass === 'air') {
      u.path = [safeDest];
    } else {
      u.path = findGridPath(u.x, u.y, safeDest.x, safeDest.y, state.width, state.height, (x, y) =>
        isTileWalkable(state, x, y)
      );
    }

    count++;
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: u.x,
      y: u.y,
      text: 'RETREAT!',
      color: 0xf59e0b,
      life: 1.1,
      maxLife: 1.1,
    });
  }
  return count;
}

export function assignControlGroup(state: TacticalState, group: 1 | 2 | 3 | 4): number {
  const selected = state.units.filter((u) => u.team === 'player' && u.selected && u.hp > 0 && !u.dead);
  if (selected.length === 0) return 0;
  for (const u of state.units) {
    if (u.team === 'player' && u.controlGroup === group) {
      u.controlGroup = null;
    }
  }
  for (const u of selected) {
    u.controlGroup = group;
  }
  return selected.length;
}

export function selectControlGroup(state: TacticalState, group: 1 | 2 | 3 | 4): { count: number; centroid: Point2D | null } {
  const members = state.units.filter((u) => u.team === 'player' && u.controlGroup === group && u.hp > 0 && !u.dead);
  if (members.length === 0) return { count: 0, centroid: null };
  for (const b of state.buildings) b.selected = false;
  for (const u of state.units) u.selected = u.team === 'player' && u.controlGroup === group;

  let sx = 0;
  let sy = 0;
  for (const u of members) {
    sx += u.x;
    sy += u.y;
  }
  return { count: members.length, centroid: { x: sx / members.length, y: sy / members.length } };
}

export function orderUnitsAttackTarget(state: TacticalState, unitIds: string[], targetEntityId: string): void {
  for (const uid of unitIds) {
    const u = state.units.find((unit) => unit.id === uid && unit.hp > 0 && !unit.dead);
    if (!u) continue;
    if (u.stance === 'retreat') u.stance = 'normal';
    u.targetEntityId = targetEntityId;
    u.attackMoveTarget = null;
    u.path = [];
    u.repathCooldown = 0;
  }
}

export function triggerPlayerGeneralAbility(state: TacticalState, targetX: number, targetY: number): boolean {
  if (state.playerAbilityCooldown > 0) return false;
  const munitionsCost = getGeneralAbilityMunitionsCost(state.config.playerFaction);
  if (state.playerMunitions < munitionsCost) return false;
  const fac = FACTIONS[state.config.playerFaction];
  const ab = fac.specialAbility;
  state.playerMunitions = Math.max(0, state.playerMunitions - munitionsCost);
  state.playerAbilityCooldown = ab.cooldownSec;
  state.abilityTargeting = false;

  if (ab.type === 'cipher_reveal') {
    state.cipherRevealTimer = 14;
    updateFogOfWar(state);
    state.particles.push({
      id: `pt_${state.nextId++}`,
      x: targetX,
      y: targetY,
      radius: 0.8,
      maxRadius: 10,
      life: 1.2,
      maxLife: 1.2,
      color: 0x38bdf8,
      isShockwave: true,
    });
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: targetX,
      y: targetY,
      text: 'CIPHER RECON',
      color: 0x38bdf8,
      life: 1.6,
      maxLife: 1.6,
    });
    return true;
  }

  if (ab.type === 'blitz_charge') {
    state.playerBlitzTimer = 12;
    for (const u of state.units) {
      if (u.team === 'player') u.suppression = 0;
    }
    state.particles.push({
      id: `pt_${state.nextId++}`,
      x: targetX,
      y: targetY,
      radius: 0.4,
      maxRadius: 4.5,
      life: 0.9,
      maxLife: 0.9,
      color: 0xf59e0b,
      isShockwave: true,
    });
    return true;
  }

  if (ab.type === 'fortify_line') {
    for (const u of state.units) {
      if (u.team === 'player' && u.hp > 0 && !u.dead) {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.45);
        u.suppression = 0;
      }
    }
    state.particles.push({
      id: `pt_${state.nextId++}`,
      x: targetX,
      y: targetY,
      radius: 0.5,
      maxRadius: 5,
      life: 1.0,
      maxLife: 1.0,
      color: 0x38bdf8,
      isShockwave: true,
    });
    return true;
  }

  // artillery_barrage or air_strike -> AoE damage + suppression + craters + heavy screen shake
  const radius = ab.type === 'air_strike' ? 4.2 : 4.8;
  const dmg = ab.type === 'air_strike' ? 145 : 120;

  for (const u of state.units) {
    if (u.team === 'enemy' && u.hp > 0 && !u.dead && Math.hypot(u.x - targetX, u.y - targetY) <= radius) {
      const dealt = u.inCover ? dmg * 0.7 : dmg;
      u.hp -= dealt;
      if (u.hp <= 0) u.dead = true;
      state.metrics.damageDealt += dealt;
      u.suppression = Math.min(100, u.suppression + 65);
    }
  }
  for (const b of state.buildings) {
    const bc = getBuildingCenter(b);
    const bHalf = BUILDING_BLUEPRINTS[b.kind].footprint * 0.5;
    if (b.team === 'enemy' && b.hp > 0 && Math.hypot(bc.x - targetX, bc.y - targetY) <= radius + bHalf) {
      const dealt = dmg * 1.25;
      b.hp -= dealt;
      state.metrics.damageDealt += dealt;
    }
  }

  state.cameraShake = Math.min(14, state.cameraShake + 11);
  for (let i = 0; i < 5; i++) {
    const ox = Math.cos(i * 1.3) * radius * 0.45;
    const oy = Math.sin(i * 1.3) * radius * 0.45;
    addScorchDecal(state, targetX + ox, targetY + oy, 1.35);
    state.particles.push({
      id: `pt_${state.nextId++}`,
      x: targetX + ox,
      y: targetY + oy,
      radius: 0.3,
      maxRadius: 2.6,
      life: 0.85,
      maxLife: 0.85,
      color: ab.type === 'air_strike' ? 0xf97316 : 0xef4444,
      isShockwave: i === 0,
    });
  }
  return true;
}

/**
 * hard_4 Atomic Strike: one-time tactical superweapon with 3s countdown warning & massive shockwave.
 */
export function triggerPlayerAtomicStrike(state: TacticalState, targetX: number, targetY: number): boolean {
  if (!state.config.playerAtomicUnlocked || state.playerAtomicUsed || state.pendingAtomicStrike) {
    return false;
  }
  const tx = Math.max(2, Math.min(state.width - 3, targetX));
  const ty = Math.max(2, Math.min(state.height - 3, targetY));

  state.playerAtomicUsed = true;
  state.atomicTargeting = false;
  state.pendingAtomicStrike = {
    x: tx,
    y: ty,
    countdown: 1.5,
    maxCountdown: 1.5,
    team: 'player',
  };
  state.floatingCallouts.push({
    id: `fc_${state.nextId++}`,
    x: tx,
    y: ty,
    text: 'ATOMIC INBOUND!',
    color: 0xef4444,
    life: 2.8,
    maxLife: 2.8,
  });
  return true;
}

export function updateFogOfWar(state: TacticalState): void {
  if (state.cipherRevealTimer > 0) {
    state.fog.fill(2);
    state.fogVersion++;
    return;
  }

  for (let i = 0; i < state.fog.length; i++) {
    if (state.fog[i] === 2) state.fog[i] = 1;
  }

  const visionBonus = state.config.playerVisionBonus ?? 0;

  const reveal = (cx: number, cy: number, radius: number) => {
    const r = radius + visionBonus;
    const r2 = r * r;
    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(state.width - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(state.height - 1, Math.ceil(cy + r));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r2) {
          state.fog[y * state.width + x] = 2;
        }
      }
    }
  };

  for (const u of state.units) {
    if (u.team === 'player' && u.hp > 0 && !u.dead) {
      reveal(u.x, u.y, UNIT_BLUEPRINTS[u.kind].vision);
    }
  }
  for (const b of state.buildings) {
    if (b.team === 'player' && b.hp > 0) {
      const c = getBuildingCenter(b);
      reveal(c.x, c.y, BUILDING_BLUEPRINTS[b.kind].vision);
    }
  }
  for (const sec of state.resourceSectors) {
    if (sec.owner === 'player') {
      reveal(sec.gx + 0.5, sec.gy + 0.5, 4.2);
    }
  }
  state.fogVersion++;
}

function isSupplyDepotOnResourceNode(state: TacticalState, b: TacticalBuilding): boolean {
  const fp = BUILDING_BLUEPRINTS[b.kind].footprint;
  for (let dy = -1; dy <= fp; dy++) {
    for (let dx = -1; dx <= fp; dx++) {
      const tx = b.gx + dx;
      const ty = b.gy + dy;
      if (tx >= 0 && tx < state.width && ty >= 0 && ty < state.height) {
        if (state.tiles[ty * state.width + tx] === 'resource_node') return true;
      }
    }
  }
  return false;
}

export function tickTactical(state: TacticalState, dt: number): TacticalTickEvents {
  const events: TacticalTickEvents = {
    firedSfx: false,
    explosionSfx: false,
    firedKinds: [],
    lightExplosions: 0,
    heavyExplosions: 0,
    unitReady: false,
    buildComplete: false,
    vetUp: false,
    flankHit: false,
    vpCaptured: [],
    sectorCaptured: [],
    atomicDetonated: false,
    combatIntensity: 0,
  };
  if (state.paused || state.winner || dt <= 0) return events;

  const step = Math.min(0.1, dt);
  state.elapsedSec += step;
  if (state.playerAbilityCooldown > 0) state.playerAbilityCooldown = Math.max(0, state.playerAbilityCooldown - step);
  if (state.playerBlitzTimer > 0) state.playerBlitzTimer = Math.max(0, state.playerBlitzTimer - step);
  if (state.cameraShake > 0) state.cameraShake = Math.max(0, state.cameraShake - 24 * step);

  if (state.cipherRevealTimer > 0) {
    const prev = state.cipherRevealTimer;
    state.cipherRevealTimer = Math.max(0, state.cipherRevealTimer - step);
    if (prev > 0 && state.cipherRevealTimer === 0) {
      updateFogOfWar(state);
    }
  }

  // Pending Atomic Strike countdown & detonation
  if (state.pendingAtomicStrike) {
    state.pendingAtomicStrike.countdown -= step;
    if (state.pendingAtomicStrike.countdown <= 0) {
      const strike = state.pendingAtomicStrike;
      state.pendingAtomicStrike = null;
      const blastRadius = 8.5;
      const unitDmg = 650;
      const bldDmg = 900;

      for (const u of state.units) {
        if (u.team === strike.team || u.hp <= 0 || u.dead) continue;
        const d = Math.hypot(u.x - strike.x, u.y - strike.y);
        if (d <= blastRadius) {
          const falloff = 1 - (d / blastRadius) * 0.4;
          const dealt = unitDmg * falloff;
          u.hp -= dealt;
          if (u.hp <= 0) u.dead = true;
          if (strike.team === 'player') state.metrics.damageDealt += dealt;
        }
      }
      for (const b of state.buildings) {
        if (b.team === strike.team || b.hp <= 0) continue;
        const bc = getBuildingCenter(b);
        const d = Math.hypot(bc.x - strike.x, bc.y - strike.y);
        if (d <= blastRadius + 1) {
          const falloff = 1 - (d / (blastRadius + 1)) * 0.35;
          const dealt = bldDmg * falloff;
          b.hp -= dealt;
          if (strike.team === 'player') state.metrics.damageDealt += dealt;
        }
      }

      addScorchDecal(state, strike.x, strike.y, 4.0);
      state.particles.push(
        {
          id: `pt_${state.nextId++}`,
          x: strike.x,
          y: strike.y,
          radius: 0.6,
          maxRadius: 9.5,
          life: 1.6,
          maxLife: 1.6,
          color: 0xfef08a,
          isShockwave: true,
        },
        {
          id: `pt_${state.nextId++}`,
          x: strike.x,
          y: strike.y,
          radius: 0.4,
          maxRadius: 6.2,
          life: 1.3,
          maxLife: 1.3,
          color: 0xf97316,
        }
      );
      state.cameraShake = 18;
      events.atomicDetonated = true;
      events.explosionSfx = true;
      events.heavyExplosions += 3;
    }
  }

  const pMotorMult = state.config.playerReqIncomeMult ?? 1.0;
  const eMotorMult = state.config.enemyReqIncomeMult ?? 1.0;
  const pRate = { manpower: 0, munitions: 0, fuel: 0 };
  const eRate = { manpower: 0, munitions: 0, fuel: 0 };

  // 1. Building construction scaffolding, minimal base trickle, production queues & turrets
  for (const b of state.buildings) {
    if (b.hp <= 0) continue;
    const bp = BUILDING_BLUEPRINTS[b.kind];

    if (b.buildProgress < 1) {
      const prev = b.buildProgress;
      const buildDuration = b.kind === 'bunker' || b.kind === 'supply_depot' ? 4.2 : 5.5;
      b.buildProgress = Math.min(1, b.buildProgress + step / buildDuration);
      const hpGain = (b.buildProgress - prev) * bp.maxHp * 0.75;
      b.hp = Math.min(b.maxHp, b.hp + hpGain);
      if (b.buildProgress >= 1 && b.team === 'player') {
        events.buildComplete = true;
      }
      continue;
    }

    const motorMult = b.team === 'player' ? pMotorMult : eMotorMult;
    const targetRate = b.team === 'player' ? pRate : eRate;
    if (bp.requisitionPerSec) {
      // Supply Depot on/adjacent to a resource_node acts as a Resource Extraction Cache (+7x depot MP vs off-node staging!)
      const nodeMult =
        b.kind === 'supply_depot' && isSupplyDepotOnResourceNode(state, b) ? 7.0 : 1.0;
      targetRate.manpower += bp.requisitionPerSec * nodeMult * motorMult;
    }
    if (bp.munitionsPerSec) {
      targetRate.munitions += bp.munitionsPerSec * motorMult;
    }
    if (bp.fuelPerSec) {
      targetRate.fuel += bp.fuelPerSec * motorMult;
    }

    if (b.queue.length > 0) {
      const current = b.queue[0];
      current.remainingSec -= step;
      if (current.remainingSec <= 0) {
        b.queue.shift();
        const bc = getBuildingCenter(b);
        const ubp = UNIT_BLUEPRINTS[current.unitKind];
        // HIGH-04: Safe spiral spawn search
        const safe = findSafeSpawnPoint(
          state,
          bc.x + (b.team === 'player' ? 1.8 : -1.8),
          bc.y + (b.team === 'player' ? -1.8 : 1.8),
          ubp.armorClass === 'air'
        );
        const newUnit: TacticalUnit = {
          id: `unit_${state.nextId++}`,
          team: b.team,
          factionId: b.factionId,
          kind: current.unitKind,
          x: safe.x,
          y: safe.y,
          hp: ubp.maxHp,
          maxHp: ubp.maxHp,
          cooldown: 0,
          path: [],
          targetEntityId: null,
          attackMoveTarget: { ...b.rallyPoint },
          selected: false,
          facing: b.team === 'player' ? -Math.PI / 4 : (3 * Math.PI) / 4,
          stance: 'normal',
          dead: false,
          repathCooldown: 0,
          suppression: 0,
          xp: 0,
          vetRank: 0,
          inCover: ubp.armorClass !== 'air' && isTileCover(state, safe.x, safe.y),
          kills: 0,
          controlGroup: null,
          recoilTimer: 0,
          moveBobPhase: 0,
        };
        state.units.push(newUnit);
        orderUnitsMove(state, [newUnit.id], b.rallyPoint.x, b.rallyPoint.y, true);
        if (b.team === 'player') events.unitReady = true;
      }
    }

    // Defensive turret fire (HQ & Bunkers) — MED-06 accurate center + HIGH-09 vision check
    if (bp.attackDamage && bp.attackRange && bp.attackCooldown) {
      b.cooldown = Math.max(0, b.cooldown - step);
      if (b.cooldown <= 0) {
        const bc = getBuildingCenter(b);
        const enemyUnit = state.units.find(
          (u) =>
            u.team !== b.team &&
            u.hp > 0 &&
            !u.dead &&
            Math.hypot(u.x - bc.x, u.y - bc.y) <= bp.attackRange! &&
            isEntityVisibleToTeam(state, b.team, u.x, u.y, false)
        );
        if (enemyUnit) {
          b.cooldown = bp.attackCooldown;
          events.firedSfx = true;
          events.firedKinds.push('bunker');
          const angle = Math.atan2(enemyUnit.y - bc.y, enemyUnit.x - bc.x);
          state.muzzleFlashes.push({
            id: `mf_${state.nextId++}`,
            x: bc.x,
            y: bc.y,
            angle,
            life: 0.12,
            maxLife: 0.12,
            size: 1.0,
          });
          state.projectiles.push({
            id: `proj_${state.nextId++}`,
            team: b.team,
            targetEntityId: enemyUnit.id,
            weaponKind: 'bunker',
            fromX: bc.x,
            fromY: bc.y,
            x: bc.x,
            y: bc.y,
            targetX: enemyUnit.x,
            targetY: enemyUnit.y,
            speed: 15,
            damage: bp.attackDamage,
            splashRadius: 0.45,
            suppressionAmount: 24,
            color: b.team === 'player' ? 0xfbbf24 : 0xf87171,
          });
        }
      }
    }
  }

  // 1b. Company of Heroes-style Territory Resource Sector Capture & Gathering (MP / AMMO / FUEL)
  let anySectorOwnershipChanged = false;
  for (const sec of state.resourceSectors) {
    let pNear = 0;
    let eNear = 0;
    for (const u of state.units) {
      if (u.hp <= 0 || u.dead || u.stance === 'retreat' || u.kind === 'air_recon') continue;
      if (Math.hypot(u.x - (sec.gx + 0.5), u.y - (sec.gy + 0.5)) <= 3.3) {
        if (u.team === 'player') pNear++;
        else eNear++;
      }
    }
    if (pNear > eNear) {
      sec.captureProgress = Math.min(100, sec.captureProgress + (24 + Math.min(2, pNear - 1) * 6) * step);
    } else if (eNear > pNear) {
      sec.captureProgress = Math.max(-100, sec.captureProgress - (24 + Math.min(2, eNear - 1) * 6) * step);
    }

    if (sec.owner === 'player' && sec.captureProgress <= 0) {
      sec.owner = null;
      anySectorOwnershipChanged = true;
    } else if (sec.owner === 'enemy' && sec.captureProgress >= 0) {
      sec.owner = null;
      anySectorOwnershipChanged = true;
    }

    if (sec.captureProgress >= 100 && sec.owner !== 'player') {
      sec.owner = 'player';
      anySectorOwnershipChanged = true;
      events.sectorCaptured.push({ team: 'player', kind: sec.kind });
      state.floatingCallouts.push({
        id: `fc_${state.nextId++}`,
        x: sec.gx + 0.5,
        y: sec.gy + 0.5,
        text: sec.kind === 'fuel' ? '+FUEL SECTOR!' : sec.kind === 'munitions' ? '+AMMO SECTOR!' : '+MP SECTOR!',
        color: sec.kind === 'fuel' ? 0x14b8a6 : sec.kind === 'munitions' ? 0xf59e0b : 0x38bdf8,
        life: 1.8,
        maxLife: 1.8,
      });
    } else if (sec.captureProgress <= -100 && sec.owner !== 'enemy') {
      sec.owner = 'enemy';
      anySectorOwnershipChanged = true;
      events.sectorCaptured.push({ team: 'enemy', kind: sec.kind });
    }

    // Check if a completed friendly Supply Depot fortifies this captured sector into a Resource Cache (+65% yield)
    sec.cachedByTeam = null;
    if (sec.owner) {
      const hasCache = state.buildings.some((b) => {
        if (b.team !== sec.owner || b.kind !== 'supply_depot' || b.hp <= 0 || b.buildProgress < 1) return false;
        const bc = getBuildingCenter(b);
        return Math.hypot(bc.x - (sec.gx + 0.5), bc.y - (sec.gy + 0.5)) <= 3.6;
      });
      if (hasCache) sec.cachedByTeam = sec.owner;

      const cacheMult = hasCache ? 1.65 : 1.0;
      const motorMult = sec.owner === 'player' ? pMotorMult : eMotorMult;
      const targetRate = sec.owner === 'player' ? pRate : eRate;
      targetRate.manpower += sec.manpowerPerSec * cacheMult * motorMult;
      targetRate.munitions += sec.munitionsPerSec * cacheMult * motorMult;
      targetRate.fuel += sec.fuelPerSec * cacheMult * motorMult;
    }
  }
  if (anySectorOwnershipChanged) {
    updateFogOfWar(state);
  }

  // 2. Victory Point capture & ticket bleed (MED-03: neutralize cleanly at 0 before flipping)
  let playerVPs = 0;
  let enemyVPs = 0;
  for (const vp of state.victoryPoints) {
    let pNear = 0;
    let eNear = 0;
    for (const u of state.units) {
      if (u.hp <= 0 || u.dead || u.stance === 'retreat' || u.kind === 'air_recon') continue;
      if (Math.hypot(u.x - vp.gx, u.y - vp.gy) <= 3.2) {
        if (u.team === 'player') pNear++;
        else eNear++;
      }
    }
    if (pNear > eNear) vp.captureProgress = Math.min(100, vp.captureProgress + 22 * step);
    else if (eNear > pNear) vp.captureProgress = Math.max(-100, vp.captureProgress - 22 * step);

    // MED-03: Clean neutralization when crossing 0
    if (vp.owner === 'player' && vp.captureProgress <= 0) {
      vp.owner = null;
    } else if (vp.owner === 'enemy' && vp.captureProgress >= 0) {
      vp.owner = null;
    }

    if (vp.captureProgress >= 100 && vp.owner !== 'player') {
      vp.owner = 'player';
      events.vpCaptured.push('player');
    } else if (vp.captureProgress <= -100 && vp.owner !== 'enemy') {
      vp.owner = 'enemy';
      events.vpCaptured.push('enemy');
    }

    if (vp.owner === 'player') {
      playerVPs++;
      pRate.manpower += 1.2 * pMotorMult;
      pRate.munitions += 0.5 * pMotorMult;
    } else if (vp.owner === 'enemy') {
      enemyVPs++;
      eRate.manpower += 1.2 * eMotorMult;
      eRate.munitions += 0.5 * eMotorMult;
    }
  }

  // Apply live territory + base resource flow for this tick
  state.playerIncome = pRate;
  state.enemyIncome = eRate;
  state.playerRequisition += pRate.manpower * step;
  state.playerMunitions += pRate.munitions * step;
  state.playerFuel += pRate.fuel * step;
  state.enemyRequisition += eRate.manpower * step;
  state.enemyMunitions += eRate.munitions * step;
  state.enemyFuel += eRate.fuel * step;
  state.vpBleedRatePlayer = 0;
  state.vpBleedRateEnemy = 0;
  if (state.victoryMode === 'victory_tower') {
    const diff = playerVPs - enemyVPs;
    const absDiff = Math.abs(diff);
    // 1-1 stalemate (diff === 0) => 0/s; majority drains enemy; all 3 towers (3-0) => 7.5/s (no instant win)
    const bleedRate = absDiff === 0 ? 0 : absDiff === 1 ? 2.0 : absDiff === 2 ? 4.2 : 7.5;
    if (diff > 0) {
      state.vpBleedRateEnemy = bleedRate;
      state.enemyTickets = Math.max(0, state.enemyTickets - bleedRate * step);
    } else if (diff < 0) {
      state.vpBleedRatePlayer = bleedRate;
      state.playerTickets = Math.max(0, state.playerTickets - bleedRate * step);
    }
  } else if (state.victoryMode === 'legacy_hybrid') {
    if (playerVPs > enemyVPs) {
      const bleedRate = (playerVPs - enemyVPs) * 2.4;
      state.vpBleedRateEnemy = bleedRate;
      state.enemyTickets = Math.max(0, state.enemyTickets - bleedRate * step);
    } else if (enemyVPs > playerVPs) {
      const bleedRate = (enemyVPs - playerVPs) * 2.4;
      state.vpBleedRatePlayer = bleedRate;
      state.playerTickets = Math.max(0, state.playerTickets - bleedRate * step);
    }
  }

  // 3. Unit cover, HQ/Depot auto-heal, suppression decay, targeting, movement & combat
  let activeEngagements = 0;
  for (const u of state.units) {
    if (u.hp <= 0 || u.dead) continue;
    const bp = UNIT_BLUEPRINTS[u.kind];
    const isAir = bp.armorClass === 'air';
    u.cooldown = Math.max(0, u.cooldown - step);
    u.recoilTimer = Math.max(0, u.recoilTimer - step);
    if (u.repathCooldown && u.repathCooldown > 0) {
      u.repathCooldown = Math.max(0, u.repathCooldown - step);
    }

    // Cover & suppression decay
    u.inCover = !isAir && isTileCover(state, u.x, u.y);
    if (u.suppression > 0) {
      u.suppression = Math.max(0, u.suppression - 18 * step);
    }

    // Auto-heal near friendly completed HQ or Supply Depot + finish retreat upon arrival
    let nearHealBase = false;
    for (const b of state.buildings) {
      if (b.team !== u.team || b.hp <= 0 || b.buildProgress < 1) continue;
      if (b.kind !== 'hq' && b.kind !== 'supply_depot') continue;
      const bc = getBuildingCenter(b);
      const healRadius = b.kind === 'hq' ? 4.2 : 2.8;
      if (Math.hypot(u.x - bc.x, u.y - bc.y) <= healRadius) {
        nearHealBase = true;
        break;
      }
    }
    if (nearHealBase) {
      if (u.stance === 'retreat') {
        u.stance = 'normal';
        u.path = [];
      }
      if (u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + Math.max(8, u.maxHp * 0.06) * step);
      }
    }

    const isSuppressed =
      (u.kind === 'infantry' || u.kind === 'anti_tank') && u.suppression >= 50;
    const suppressionSpeedMult = isSuppressed ? 0.55 : 1.0; // -45% movement
    const suppressionRofMult = isSuppressed ? 1.43 : 1.0; // -30% fire rate

    // Terrain speed modifiers (river_ford slows ground units, roads/bridges boost)
    const curGx = Math.max(0, Math.min(state.width - 1, Math.round(u.x)));
    const curGy = Math.max(0, Math.min(state.height - 1, Math.round(u.y)));
    const curTile = state.tiles[curGy * state.width + curGx];
    const terrainSpeedMult = isAir
      ? 1.0
      : curTile === 'river_ford'
        ? 0.72
        : curTile === 'road' || curTile === 'bridge'
          ? 1.12
          : 1.0;

    const vetDmgMult = 1 + u.vetRank * 0.1;
    const retreatSpeedMult = u.stance === 'retreat' ? 1.35 : 1.0;
    const speedMult =
      (u.team === 'player' && state.playerBlitzTimer > 0 ? 1.45 : 1.0) *
      suppressionSpeedMult *
      terrainSpeedMult *
      retreatSpeedMult;
    const atkMult =
      (u.team === 'player'
        ? state.config.playerAttackMult * (state.playerBlitzTimer > 0 ? 1.3 : 1.0)
        : state.config.enemyAttackMult) * vetDmgMult;

    // Retreating units ignore combat and sprint straight along path to HQ
    if (u.stance === 'retreat') {
      if (u.path.length > 0) {
        const next = u.path[0];
        const dx = next.x - u.x;
        const dy = next.y - u.y;
        const dist = Math.hypot(dx, dy);
        const moveDist = bp.speed * speedMult * step;
        if (dist <= moveDist) {
          u.x = next.x;
          u.y = next.y;
          u.path.shift();
        } else {
          u.x += (dx / dist) * moveDist;
          u.y += (dy / dist) * moveDist;
          u.facing = Math.atan2(dy, dx);
        }
        u.moveBobPhase += step * 14;
      } else {
        u.stance = 'normal';
      }
      continue;
    }

    // Acquire or validate target
    let targetPos: Point2D | null = null;
    let targetKind: 'unit' | 'building' | null = null;
    let targetBuildingExtraRange = 0;

    if (u.targetEntityId) {
      const tu = state.units.find((e) => e.id === u.targetEntityId && e.hp > 0 && !e.dead);
      if (tu) {
        const dist = Math.hypot(tu.x - u.x, tu.y - u.y);
        const visible = isEntityVisibleToTeam(state, u.team, tu.x, tu.y, false);
        // HIGH-09: drop unrevealed fogged units; MED-02: drop out-of-leash targets on attack-move or hold
        const outOfHoldRange = u.stance === 'hold' && dist > bp.range;
        const outOfLeash = u.attackMoveTarget !== null && dist > bp.range + 4.5;
        if (!visible || outOfHoldRange || outOfLeash) {
          u.targetEntityId = null;
        } else {
          targetPos = { x: tu.x, y: tu.y };
          targetKind = 'unit';
        }
      } else {
        const tb = state.buildings.find((e) => e.id === u.targetEntityId && e.hp > 0);
        if (tb) {
          const bc = getBuildingCenter(tb);
          const bHalf = BUILDING_BLUEPRINTS[tb.kind].footprint * 0.5;
          const dist = Math.hypot(bc.x - u.x, bc.y - u.y);
          const outOfHoldRange = u.stance === 'hold' && dist > bp.range + bHalf;
          if (outOfHoldRange) {
            u.targetEntityId = null;
          } else {
            targetPos = bc;
            targetKind = 'building';
            targetBuildingExtraRange = bHalf;
          }
        } else {
          u.targetEntityId = null;
        }
      }
    }

    // Auto-acquire nearby VISIBLE enemy if idle, holding position, or attack-moving (HIGH-09)
    if (!targetPos && (u.path.length === 0 || u.attackMoveTarget !== null || u.stance === 'hold')) {
      let bestDist = u.stance === 'hold' ? bp.range : bp.range + 2.5;
      let bestId: string | null = null;
      let bestP: Point2D | null = null;
      let bestK: 'unit' | 'building' | null = null;
      let bestExtra = 0;

      for (const other of state.units) {
        if (other.team === u.team || other.hp <= 0 || other.dead) continue;
        const d = Math.hypot(other.x - u.x, other.y - u.y);
        if (d < bestDist && isEntityVisibleToTeam(state, u.team, other.x, other.y, false)) {
          bestDist = d;
          bestId = other.id;
          bestP = { x: other.x, y: other.y };
          bestK = 'unit';
          bestExtra = 0;
        }
      }
      if (!bestId) {
        for (const b of state.buildings) {
          if (b.team === u.team || b.hp <= 0) continue;
          const bc = getBuildingCenter(b);
          const bHalf = BUILDING_BLUEPRINTS[b.kind].footprint * 0.5;
          const d = Math.hypot(bc.x - u.x, bc.y - u.y) - bHalf;
          if (d < bestDist && isEntityVisibleToTeam(state, u.team, bc.x, bc.y, true)) {
            bestDist = d;
            bestId = b.id;
            bestP = bc;
            bestK = 'building';
            bestExtra = bHalf;
          }
        }
      }
      if (bestId && bestP) {
        u.targetEntityId = bestId;
        targetPos = bestP;
        targetKind = bestK;
        targetBuildingExtraRange = bestExtra;
      }
    }

    // Fire if in range
    if (targetPos && Math.hypot(targetPos.x - u.x, targetPos.y - u.y) <= bp.range + targetBuildingExtraRange) {
      activeEngagements++;
      if (u.cooldown <= 0) {
        u.facing = Math.atan2(targetPos.y - u.y, targetPos.x - u.x);
        u.cooldown = bp.fireCooldown * suppressionRofMult;
        u.recoilTimer = u.kind === 'medium_tank' || u.kind === 'artillery' ? 0.2 : 0.1;
        events.firedSfx = true;
        events.firedKinds.push(u.kind);

        const suppAmt =
          u.kind === 'mechanized'
            ? 24
            : u.kind === 'artillery'
              ? 36
              : u.kind === 'medium_tank'
                ? 20
                : u.kind === 'infantry'
                  ? 10
                  : 8;

        state.muzzleFlashes.push({
          id: `mf_${state.nextId++}`,
          x: u.x,
          y: u.y,
          angle: u.facing,
          life: u.kind === 'medium_tank' || u.kind === 'artillery' ? 0.16 : 0.1,
          maxLife: u.kind === 'medium_tank' || u.kind === 'artillery' ? 0.16 : 0.1,
          size: u.kind === 'artillery' ? 1.5 : u.kind === 'medium_tank' ? 1.3 : 0.85,
        });

        state.projectiles.push({
          id: `proj_${state.nextId++}`,
          team: u.team,
          sourceUnitId: u.id,
          targetEntityId: u.targetEntityId ?? undefined,
          weaponKind: u.kind,
          fromX: u.x,
          fromY: u.y,
          x: u.x,
          y: u.y,
          targetX: targetPos.x,
          targetY: targetPos.y,
          speed: u.kind === 'artillery' ? 9.5 : 16,
          damage: bp.damage * atkMult,
          splashRadius: bp.splashRadius ?? 0.5,
          suppressionAmount: suppAmt,
          bonusVs: bp.bonusVs,
          color: u.kind === 'artillery' ? 0xf97316 : u.team === 'player' ? 0xfef08a : 0xfca5a5,
          isArcing: u.kind === 'artillery',
        });
      }
      continue;
    }

    // Hold Position units NEVER move/chase
    if (u.stance === 'hold') {
      continue;
    }

    // MED-02: Attack-move resumes toward destination after clearing enemies
    if (!targetPos && u.attackMoveTarget && u.path.length === 0) {
      const distToGoal = Math.hypot(u.attackMoveTarget.x - u.x, u.attackMoveTarget.y - u.y);
      if (distToGoal > 1.2) {
        if (isAir) {
          u.path = [{ ...u.attackMoveTarget }];
        } else {
          u.path = findGridPath(
            u.x,
            u.y,
            u.attackMoveTarget.x,
            u.attackMoveTarget.y,
            state.width,
            state.height,
            (x, y) => isTileWalkable(state, x, y)
          );
        }
      } else {
        u.attackMoveTarget = null;
      }
    }

    // HIGH-02: Chasing target respects terrain/building walkability via A* pathing instead of phasing through
    if (targetPos && targetKind) {
      if (isAir) {
        const dx = targetPos.x - u.x;
        const dy = targetPos.y - u.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.1) {
          const moveDist = Math.min(dist, bp.speed * speedMult * step);
          u.x += (dx / dist) * moveDist;
          u.y += (dy / dist) * moveDist;
          u.facing = Math.atan2(dy, dx);
          u.moveBobPhase += step * 11;
        }
        continue;
      }

      if (u.path.length === 0 || !u.repathCooldown || u.repathCooldown <= 0) {
        u.path = findGridPath(
          u.x,
          u.y,
          targetPos.x,
          targetPos.y,
          state.width,
          state.height,
          (x, y) => isTileWalkable(state, x, y)
        );
        u.repathCooldown = 0.6;
      }
    }

    // Follow path waypoints (with walkability safety check for ground units)
    if (u.path.length > 0) {
      const next = u.path[0];
      const dx = next.x - u.x;
      const dy = next.y - u.y;
      const dist = Math.hypot(dx, dy);
      const moveDist = bp.speed * speedMult * step;
      const nx = dist <= moveDist ? next.x : u.x + (dx / dist) * moveDist;
      const ny = dist <= moveDist ? next.y : u.y + (dy / dist) * moveDist;

      if (!isAir && !isTileWalkable(state, Math.floor(nx), Math.floor(ny))) {
        // Obstacle appeared (e.g., new building) — recompute path cleanly
        const finalGoal = u.path[u.path.length - 1];
        u.path = findGridPath(u.x, u.y, finalGoal.x, finalGoal.y, state.width, state.height, (x, y) =>
          isTileWalkable(state, x, y)
        );
      } else {
        const prevX = u.x;
        const prevY = u.y;
        u.x = nx;
        u.y = ny;
        if (dist <= moveDist) {
          u.path.shift();
        }
        if (dist > 0.01) {
          u.facing = Math.atan2(dy, dx);
        }
        u.moveBobPhase += step * 11;

        // Subtle tank/mechanized tread tracks
        if (
          (u.kind === 'medium_tank' || u.kind === 'mechanized') &&
          Math.hypot(u.x - prevX, u.y - prevY) > 0.01 &&
          Math.floor(u.moveBobPhase) !== Math.floor(u.moveBobPhase - step * 11)
        ) {
          state.treadTracks.push({
            id: `tr_${state.nextId++}`,
            x: u.x,
            y: u.y,
            angle: u.facing,
            alpha: 0.32,
          });
          if (state.treadTracks.length > 48) {
            state.treadTracks.shift();
          }
        }
      }
    }
  }

  // MED-01: Soft unit separation steering force so squads don't stack into a single pixel blob
  const minSep = 0.72;
  const sepStrength = 1.65;
  for (let i = 0; i < state.units.length; i++) {
    const a = state.units[i];
    if (a.hp <= 0 || a.dead) continue;
    const aAir = UNIT_BLUEPRINTS[a.kind].armorClass === 'air';
    let pushX = 0;
    let pushY = 0;

    for (let j = 0; j < state.units.length; j++) {
      if (i === j) continue;
      const b = state.units[j];
      if (b.hp <= 0 || b.dead) continue;
      const bAir = UNIT_BLUEPRINTS[b.kind].armorClass === 'air';
      if (aAir !== bAir) continue;

      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dist = Math.hypot(dx, dy);
      if (dist < minSep) {
        if (dist < 0.001) {
          // Deterministic tie-breaker when overlapping at exact same point
          const angle = ((i * 2.39996) % (Math.PI * 2));
          pushX += Math.cos(angle) * minSep;
          pushY += Math.sin(angle) * minSep;
        } else {
          const factor = (minSep - dist) / minSep;
          pushX += (dx / dist) * factor;
          pushY += (dy / dist) * factor;
        }
      }
    }

    if (pushX !== 0 || pushY !== 0) {
      const mag = Math.hypot(pushX, pushY);
      const disp = Math.min(0.45, mag * sepStrength * step);
      const nx = Math.max(1, Math.min(state.width - 2, a.x + (pushX / mag) * disp));
      const ny = Math.max(1, Math.min(state.height - 2, a.y + (pushY / mag) * disp));
      if (aAir || isTileWalkable(state, Math.floor(nx), Math.floor(ny))) {
        a.x = nx;
        a.y = ny;
      }
    }
  }

  // 4. Advance projectiles & resolve hits (cover, flank armor, suppression, XP, craters, shake)
  const survivingProj = [];
  for (const p of state.projectiles) {
    const dx = p.targetX - p.x;
    const dy = p.targetY - p.y;
    const dist = Math.hypot(dx, dy);
    const move = p.speed * step;
    if (dist <= move) {
      const defMult = p.team === 'player' ? state.config.enemyDefenseMult : state.config.playerDefenseMult;
      const isAreaSplash = p.splashRadius >= 1.0;
      const splash = Math.max(0.7, p.splashRadius);
      const shooter = p.sourceUnitId
        ? state.units.find((s) => s.id === p.sourceUnitId && s.hp > 0 && !s.dead)
        : undefined;

      // MED-06: Single-target weapons hit at most ONE target (prevents rifle splash double-dip)
      let hitUnits: TacticalUnit[] = [];
      if (isAreaSplash) {
        hitUnits = state.units.filter(
          (u) =>
            u.team !== p.team &&
            u.hp > 0 &&
            !u.dead &&
            Math.hypot(u.x - p.targetX, u.y - p.targetY) <= splash
        );
      } else {
        let singleTarget: TacticalUnit | undefined;
        if (p.targetEntityId) {
          const explicit = state.units.find(
            (u) => u.id === p.targetEntityId && u.team !== p.team && u.hp > 0 && !u.dead
          );
          if (explicit && Math.hypot(explicit.x - p.targetX, explicit.y - p.targetY) <= 1.2) {
            singleTarget = explicit;
          }
        }
        if (!singleTarget) {
          let bestD = 0.9;
          for (const u of state.units) {
            if (u.team === p.team || u.hp <= 0 || u.dead) continue;
            const d = Math.hypot(u.x - p.targetX, u.y - p.targetY);
            if (d <= bestD) {
              bestD = d;
              singleTarget = u;
            }
          }
        }
        if (singleTarget) hitUnits = [singleTarget];
      }

      for (const u of hitUnits) {
        const ubp = UNIT_BLUEPRINTS[u.kind];
        const bonus = p.bonusVs && p.bonusVs === ubp.armorClass ? 1.5 : 1.0;
        const coverMult = u.inCover ? 0.7 : 1.0; // +30% damage reduction in cover
        const retreatDmgMult = u.stance === 'retreat' ? 0.65 : 1.0; // -35% damage while retreating

        // Tank Directional Flank Armor: side/rear arc hits on armored vehicles deal +40% damage
        let flankMult = 1.0;
        if (u.kind === 'medium_tank' || u.kind === 'mechanized') {
          const incomingAngle = Math.atan2(p.fromY - u.y, p.fromX - u.x);
          const angleDiff = Math.abs(normalizeAngle(incomingAngle - u.facing));
          if (angleDiff > Math.PI / 3) {
            flankMult = 1.4;
            events.flankHit = true;
            state.floatingCallouts.push({
              id: `fc_${state.nextId++}`,
              x: u.x,
              y: u.y,
              text: 'FLANK!',
              color: 0xef4444,
              life: 1.0,
              maxLife: 1.0,
            });
          }
        }

        const dealt =
          ((p.damage * bonus * flankMult) / Math.max(0.5, defMult)) * coverMult * retreatDmgMult;
        const prevHp = u.hp;
        u.hp -= dealt;
        if (u.hp <= 0) u.dead = true;

        // Suppression intake on infantry/AT (retreating squads are immune to pinning)
        if ((u.kind === 'infantry' || u.kind === 'anti_tank') && u.stance !== 'retreat') {
          const prevSup = u.suppression;
          const supGain = p.suppressionAmount * (u.inCover ? 0.6 : 1.0);
          u.suppression = Math.min(100, u.suppression + supGain);
          if (prevSup < 50 && u.suppression >= 50) {
            state.floatingCallouts.push({
              id: `fc_${state.nextId++}`,
              x: u.x,
              y: u.y,
              text: 'SUPPRESSED',
              color: 0xf97316,
              life: 1.0,
              maxLife: 1.0,
            });
          }
        }

        if (p.team === 'player') state.metrics.damageDealt += dealt;
        if (shooter && shooter.hp > 0 && !shooter.dead) {
          const killed = prevHp > 0 && u.hp <= 0;
          if (killed) {
            shooter.kills++;
            if (
              shooter.team === 'player' &&
              (!state.metrics.mvpUnit || shooter.kills > state.metrics.mvpUnit.kills)
            ) {
              state.metrics.mvpUnitId = shooter.id;
              state.metrics.mvpUnit = {
                kind: shooter.kind,
                kills: shooter.kills,
                vetRank: shooter.vetRank,
              };
            }
          }
          const promoted = awardUnitXp(state, shooter, dealt * 0.55 + (killed ? 65 : 0));
          if (promoted) {
            if (shooter.team === 'player') {
              events.vetUp = true;
              if (state.metrics.mvpUnit && state.metrics.mvpUnitId === shooter.id) {
                state.metrics.mvpUnit.vetRank = shooter.vetRank;
              }
            }
          }
        }
      }

      // Building hit resolution (MED-06 accurate 2x2 center + footprint half-size)
      if (isAreaSplash || hitUnits.length === 0) {
        for (const b of state.buildings) {
          if (b.team === p.team || b.hp <= 0) continue;
          const bc = getBuildingCenter(b);
          const bHalf = BUILDING_BLUEPRINTS[b.kind].footprint * 0.5;
          if (Math.hypot(bc.x - p.targetX, bc.y - p.targetY) <= splash + bHalf) {
            const bonus = p.bonusVs === 'building' ? 1.4 : 1.0;
            const dealt = (p.damage * bonus) / Math.max(0.5, defMult);
            const prevHp = b.hp;
            b.hp -= dealt;
            if (p.team === 'player') state.metrics.damageDealt += dealt;
            if (shooter && shooter.hp > 0 && !shooter.dead) {
              const razed = prevHp > 0 && b.hp <= 0;
              const promoted = awardUnitXp(state, shooter, dealt * 0.35 + (razed ? 90 : 0));
              if (promoted && shooter.team === 'player') events.vetUp = true;
            }
            if (!isAreaSplash) break;
          }
        }
      }

      const isHeavyBlast = p.splashRadius >= 1.2 || p.weaponKind === 'medium_tank' || p.weaponKind === 'artillery';
      if (isHeavyBlast) {
        events.explosionSfx = true;
        events.heavyExplosions++;
        addScorchDecal(state, p.targetX, p.targetY, p.weaponKind === 'artillery' ? 1.2 : 0.8);
        state.cameraShake = Math.min(10, state.cameraShake + (p.weaponKind === 'artillery' ? 4.2 : 2.2));
      } else if (p.splashRadius >= 0.9) {
        events.explosionSfx = true;
        events.lightExplosions++;
      }

      state.particles.push({
        id: `pt_${state.nextId++}`,
        x: p.targetX,
        y: p.targetY,
        radius: 0.2,
        maxRadius: Math.max(0.8, p.splashRadius * 0.95),
        life: 0.42,
        maxLife: 0.42,
        color: p.color,
        isShockwave: isHeavyBlast,
      });
    } else {
      p.x += (dx / dist) * move;
      p.y += (dy / dist) * move;
      survivingProj.push(p);
    }
  }
  state.projectiles = survivingProj;

  // 5. Cleanup destroyed entities (track metrics, spawn scorch craters & heavy shake)
  const deadUnits = state.units.filter((u) => u.hp <= 0 || u.dead);
  const deadBuildings = state.buildings.filter((b) => b.hp <= 0);

  for (const du of deadUnits) {
    du.dead = true;
    if (du.team === 'player') state.metrics.playerUnitsLost++;
    else state.metrics.enemyUnitsLost++;
    const isVehicle = UNIT_BLUEPRINTS[du.kind].armorClass !== 'light' || du.kind === 'artillery';
    if (isVehicle) {
      addScorchDecal(state, du.x, du.y, 1.0);
      state.cameraShake = Math.min(10, state.cameraShake + 3.0);
      events.heavyExplosions++;
    } else {
      events.lightExplosions++;
    }
    state.particles.push({
      id: `pt_${state.nextId++}`,
      x: du.x,
      y: du.y,
      radius: 0.25,
      maxRadius: isVehicle ? 1.8 : 1.0,
      life: 0.55,
      maxLife: 0.55,
      color: 0xf97316,
      isShockwave: isVehicle,
    });
  }

  for (const db of deadBuildings) {
    if (db.team === 'player') state.metrics.playerBuildingsLost++;
    else state.metrics.enemyBuildingsLost++;
    const bc = getBuildingCenter(db);
    addScorchDecal(state, bc.x, bc.y, 1.7);
    state.cameraShake = Math.min(14, state.cameraShake + 7.5);
    events.heavyExplosions++;
    state.particles.push({
      id: `pt_${state.nextId++}`,
      x: bc.x,
      y: bc.y,
      radius: 0.4,
      maxRadius: 2.8,
      life: 0.85,
      maxLife: 0.85,
      color: 0xef4444,
      isShockwave: true,
    });
  }

  if (deadUnits.length > 0 || deadBuildings.length > 0) {
    events.explosionSfx = true;
    state.units = state.units.filter((u) => u.hp > 0 && !u.dead);
    state.buildings = state.buildings.filter((b) => b.hp > 0);
  }

  // Tick particles, muzzle flashes, floating callouts, tread tracks
  state.particles = state.particles
    .map((pt) => ({
      ...pt,
      life: pt.life - step,
      radius: pt.maxRadius * (1 - Math.max(0, pt.life - step) / pt.maxLife),
    }))
    .filter((pt) => pt.life > 0);

  state.muzzleFlashes = state.muzzleFlashes
    .map((mf) => ({ ...mf, life: mf.life - step }))
    .filter((mf) => mf.life > 0);

  state.floatingCallouts = state.floatingCallouts
    .map((fc) => ({ ...fc, life: fc.life - step }))
    .filter((fc) => fc.life > 0);

  state.treadTracks = state.treadTracks
    .map((tr) => ({ ...tr, alpha: tr.alpha - step * 0.04 }))
    .filter((tr) => tr.alpha > 0.02);

  // HIGH-09: Update Fog of War every 0.2s
  state.fogUpdateAccum += step;
  if (state.fogUpdateAccum >= 0.2) {
    state.fogUpdateAccum -= 0.2;
    updateFogOfWar(state);
  }

  // 6. Run Enemy Tactical AI every ~1.5s
  if (Math.floor(state.elapsedSec / 1.5) > Math.floor((state.elapsedSec - step) / 1.5)) {
    runTacticalAI(state);
  }

  // 7. Victory / Defeat checks per state.victoryMode
  const playerBuildingsAlive = state.buildings.filter((b) => b.team === 'player' && b.hp > 0).length;
  const enemyBuildingsAlive = state.buildings.filter((b) => b.team === 'enemy' && b.hp > 0).length;
  const playerUnitsAlive = state.units.filter((u) => u.team === 'player' && u.hp > 0 && !u.dead).length;
  const enemyUnitsAlive = state.units.filter((u) => u.team === 'enemy' && u.hp > 0 && !u.dead).length;
  const playerHasHQ = state.buildings.some((b) => b.team === 'player' && b.kind === 'hq' && b.hp > 0);
  const enemyHasHQ = state.buildings.some((b) => b.team === 'enemy' && b.kind === 'hq' && b.hp > 0);
  const enemyWiped = enemyBuildingsAlive === 0 && enemyUnitsAlive === 0;
  const playerWiped = playerBuildingsAlive === 0 && playerUnitsAlive === 0;

  switch (state.victoryMode) {
    case 'victory_tower': {
      // Destroying HQ alone does NOT auto-win if enemy structures/units survive; 0 VP or 100% wipe ends match.
      if (state.enemyTickets <= 0 || enemyWiped) {
        state.winner = 'player';
      } else if (state.playerTickets <= 0 || playerWiped) {
        state.winner = 'enemy';
      }
      break;
    }
    case 'annihilation': {
      // Strict Fog-of-War Total Annihilation: must destroy 100% of enemy bases AND 100% of enemy units.
      if (enemyWiped) {
        state.winner = 'player';
      } else if (playerWiped) {
        state.winner = 'enemy';
      }
      break;
    }
    case 'destroy_hq': {
      if (!enemyHasHQ || enemyWiped) {
        state.winner = 'player';
      } else if (!playerHasHQ || playerWiped) {
        state.winner = 'enemy';
      }
      break;
    }
    case 'hold_the_line': {
      const surviveDuration = state.config.surviveDurationSec ?? 180;
      if ((state.elapsedSec >= surviveDuration && playerHasHQ) || enemyWiped) {
        state.winner = 'player';
      } else if (!playerHasHQ || playerWiped) {
        state.winner = 'enemy';
      }
      break;
    }
    case 'destroy_structures': {
      const targetKinds = state.config.targetBuildingKinds ?? ['armor_foundry', 'artillery_battery'];
      const remainingTargets = state.buildings.filter(
        (b) => b.team === 'enemy' && b.hp > 0 && targetKinds.includes(b.kind)
      ).length;
      if (remainingTargets === 0 || enemyWiped) {
        state.winner = 'player';
      } else if (!playerHasHQ || playerWiped) {
        state.winner = 'enemy';
      }
      break;
    }
    case 'legacy_hybrid':
    default: {
      if (!enemyHasHQ || state.enemyTickets <= 0) {
        state.winner = 'player';
      } else if (!playerHasHQ || state.playerTickets <= 0) {
        state.winner = 'enemy';
      }
      break;
    }
  }

  events.combatIntensity = Math.min(1, (activeEngagements + state.projectiles.length * 0.4) / 8);
  return events;
}

export function summarizeSurvivingForce(state: TacticalState, team: TacticalTeam) {
  const counts = { infantry: 0, armor: 0, artillery: 0, airSupport: 0 };
  for (const u of state.units) {
    if (u.team !== team || u.hp <= 0 || u.dead) continue;
    if (u.kind === 'infantry' || u.kind === 'anti_tank') counts.infantry++;
    else if (u.kind === 'medium_tank' || u.kind === 'mechanized') counts.armor++;
    else if (u.kind === 'artillery') counts.artillery++;
    else if (u.kind === 'air_recon') counts.airSupport++;
  }
  return counts;
}

export function computeAverageVeterancy(state: TacticalState, team: TacticalTeam): number {
  let sum = 0;
  let count = 0;
  for (const u of state.units) {
    if (u.team !== team || u.hp <= 0 || u.dead) continue;
    sum += u.vetRank;
    count++;
  }
  return count > 0 ? Math.round((sum / count) * 100) / 100 : 0;
}
