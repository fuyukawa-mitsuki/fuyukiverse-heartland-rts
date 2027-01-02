import { FACTIONS } from '../../data/factions';
import { buildMacroGrid, findGridPath, findHierarchicalPath, Point2D } from './isoMath';
import { generateIsometricMap, TILE_TO_CODE } from './mapGenerator';
import {
  BUILDING_BLUEPRINTS,
  BuildingKind,
  ControlGroupNumber,
  EnemyAiMemory,
  FIELD_UPGRADE_BLUEPRINTS,
  FieldUpgradeId,
  FormationKind,
  getUnitDomain,
  TacticalBattleConfig,
  TacticalBridge,
  TacticalBuilding,
  TacticalSlotConfig,
  TacticalSlotRuntime,
  TacticalSpeed,
  TacticalState,
  TacticalTeam,
  TacticalTickEvents,
  TacticalUnit,
  UNIT_BLUEPRINTS,
  UnitDomain,
  UnitKind,
} from './tacticalTypes';
import { runTacticalAI, runTacticalSlotAI } from './tacticalAI';

const VET_THRESHOLDS = [100, 260, 500] as const;

export const DEFAULT_SLOT_COLORS: readonly string[] = [
  '#1B3B6F', // Slot 0: Player Blueprint Blue
  '#D92B2B', // Slot 1: Enemy Signal Red
  '#0F766E', // Slot 2: Teal
  '#B45309', // Slot 3: Amber
  '#6D28D9', // Slot 4: Violet
  '#15803D', // Slot 5: Forest Green
  '#BE185D', // Slot 6: Crimson Rose
  '#334155', // Slot 7: Steel Slate
] as const;

function createEmptyObservedKinds(): Record<UnitKind, number> {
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

export function getAdaptivePopCap(slotCount: number): number {
  if (slotCount <= 2) return 24;
  if (slotCount <= 4) return 18;
  if (slotCount <= 6) return 14;
  return 12;
}

export function getEntityAllianceTeam(entity: { team: TacticalTeam; allianceTeam?: number }): number {
  if (typeof entity.allianceTeam === 'number') return entity.allianceTeam;
  return entity.team === 'player' ? 1 : 2;
}

export function areEntitiesHostile(
  a: { team: TacticalTeam; allianceTeam?: number },
  b: { team: TacticalTeam; allianceTeam?: number }
): boolean {
  return getEntityAllianceTeam(a) !== getEntityAllianceTeam(b);
}

export function getSlotRuntime(state: TacticalState, slotId: number): TacticalSlotRuntime | undefined {
  return state.slots?.find((s) => s.slotId === slotId);
}

export function getBridgeCenter(bridge: TacticalBridge): Point2D {
  if (bridge.tiles.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const t of bridge.tiles) {
    sx += t.x;
    sy += t.y;
  }
  return { x: sx / bridge.tiles.length, y: sy / bridge.tiles.length };
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function hasFieldUpgrade(state: TacticalState, team: TacticalTeam, upgradeId: FieldUpgradeId): boolean {
  const list = team === 'player' ? state.playerUpgrades : state.enemyUpgrades;
  return Array.isArray(list) && list.includes(upgradeId);
}

export function getUnitEffectiveVision(state: TacticalState, team: TacticalTeam, kind: UnitKind): number {
  const base = UNIT_BLUEPRINTS[kind].vision;
  const cfgBonus = team === 'player' ? (state.config.playerVisionBonus ?? 0) : (state.config.enemyVisionBonus ?? 0);
  const opticsBonus = hasFieldUpgrade(state, team, 'forward_optics') ? 2 : 0;
  return base + cfgBonus + opticsBonus;
}

export function getUnitEffectiveRange(state: TacticalState, team: TacticalTeam, kind: UnitKind): number {
  const base = UNIT_BLUEPRINTS[kind].range;
  if ((kind === 'anti_tank' || kind === 'artillery' || kind === 'monitor') && hasFieldUpgrade(state, team, 'forward_optics')) {
    return base * 1.15;
  }
  return base;
}

export function rebuildWalkabilityCache(state: TacticalState): Uint8Array {
  const total = state.width * state.height;
  let cache = state.walkabilityCache;
  if (!cache || cache.length !== total) {
    cache = new Uint8Array(total);
    state.walkabilityCache = cache;
  }
  let navalCache = state.navalWalkabilityCache;
  if (!navalCache || navalCache.length !== total) {
    navalCache = new Uint8Array(total);
    state.navalWalkabilityCache = navalCache;
  }

  for (let i = 0; i < total; i++) {
    const tile = state.tiles[i];
    cache[i] = tile === 'rock' || tile === 'water' ? 0 : 1;
    // Naval vessels navigate deep water and can pass beneath bridges!
    navalCache[i] = tile === 'water' || tile === 'bridge' ? 1 : 0;
  }
  for (const b of state.buildings) {
    if (b.hp <= 0) continue;
    const fp = BUILDING_BLUEPRINTS[b.kind].footprint;
    for (let dy = 0; dy < fp; dy++) {
      const ty = b.gy + dy;
      if (ty < 0 || ty >= state.height) continue;
      for (let dx = 0; dx < fp; dx++) {
        const tx = b.gx + dx;
        if (tx < 0 || tx >= state.width) continue;
        cache[ty * state.width + tx] = 0;
      }
    }
  }

  if (state.width > 64 || state.height > 64) {
    const landMacro = buildMacroGrid(cache, state.width, state.height);
    const navalMacro = buildMacroGrid(navalCache, state.width, state.height);
    state.macroWalkability = landMacro.grid;
    state.macroNavalWalkability = navalMacro.grid;
    state.macroWidth = landMacro.macroW;
    state.macroHeight = landMacro.macroH;
  }

  state.walkabilityDirty = false;
  return cache;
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
  if (!buildingsOverride) {
    const cache =
      !state.walkabilityCache || state.walkabilityDirty || state.walkabilityCache.length !== state.width * state.height
        ? rebuildWalkabilityCache(state)
        : state.walkabilityCache;
    return cache[gy * state.width + gx] === 1;
  }
  const tile = state.tiles[gy * state.width + gx];
  if (tile === 'rock' || tile === 'water') return false;
  for (const b of buildingsOverride) {
    if (b.hp <= 0) continue;
    const fp = BUILDING_BLUEPRINTS[b.kind].footprint;
    if (gx >= b.gx && gx < b.gx + fp && gy >= b.gy && gy < b.gy + fp) {
      return false;
    }
  }
  return true;
}

export function isTileNavigableForDomain(
  state: TacticalState,
  gx: number,
  gy: number,
  domain: UnitDomain
): boolean {
  if (gx < 0 || gx >= state.width || gy < 0 || gy >= state.height) return false;
  if (domain === 'air') return true;
  if (!state.walkabilityCache || !state.navalWalkabilityCache || state.walkabilityDirty) {
    rebuildWalkabilityCache(state);
  }
  const idx = gy * state.width + gx;
  return domain === 'naval' ? state.navalWalkabilityCache![idx] === 1 : state.walkabilityCache![idx] === 1;
}

export function findPathForDomain(
  state: TacticalState,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  domain: UnitDomain
): Point2D[] {
  const clampedGoal = {
    x: Math.max(1, Math.min(state.width - 2, goalX)),
    y: Math.max(1, Math.min(state.height - 2, goalY)),
  };
  if (domain === 'air') {
    return [clampedGoal];
  }
  if (!state.walkabilityCache || !state.navalWalkabilityCache || state.walkabilityDirty) {
    rebuildWalkabilityCache(state);
  }
  const walkMask = domain === 'naval' ? state.navalWalkabilityCache! : state.walkabilityCache!;
  const macroMask = domain === 'naval' ? state.macroNavalWalkability : state.macroWalkability;
  if (state.width > 64 && macroMask && state.macroWidth && state.macroHeight) {
    return findHierarchicalPath(
      startX,
      startY,
      clampedGoal.x,
      clampedGoal.y,
      state.width,
      state.height,
      walkMask,
      macroMask,
      state.macroWidth,
      state.macroHeight
    );
  }
  return findGridPath(
    startX,
    startY,
    clampedGoal.x,
    clampedGoal.y,
    state.width,
    state.height,
    (x, y) => walkMask[y * state.width + x] === 1
  );
}

/**
 * HIGH-04: Safe spiral spawn search so units never spawn inside HQ, Barracks, rocks, or deep water
 * (and Naval vessels spawn cleanly onto adjacent deep water tiles!).
 */
export function findSafeSpawnPoint(
  state: Pick<TacticalState, 'width' | 'height' | 'tiles' | 'buildings' | 'units'>,
  preferX: number,
  preferY: number,
  isAir: boolean,
  domain: UnitDomain = isAir ? 'air' : 'land'
): Point2D {
  const cx = Math.max(1, Math.min(state.width - 2, Math.round(preferX)));
  const cy = Math.max(1, Math.min(state.height - 2, Math.round(preferY)));
  if (isAir || domain === 'air') {
    return { x: cx, y: cy };
  }

  const isOccupiedByUnit = (tx: number, ty: number) =>
    state.units.some((u) => u.hp > 0 && !u.dead && Math.hypot(u.x - tx, u.y - ty) < 0.65);

  const maxRad = domain === 'naval' ? 18 : 8;
  let fallbackWalkable: Point2D | null = null;

  for (let r = 0; r <= maxRad; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (r > 0 && Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx < 1 || tx >= state.width - 1 || ty < 1 || ty >= state.height - 1) continue;
        const tile = state.tiles[ty * state.width + tx];
        const valid =
          domain === 'naval'
            ? tile === 'water'
            : isTileWalkable(state as TacticalState, tx, ty);
        if (!valid) continue;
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
  isBuilding = false,
  viewerAllianceTeam?: number
): boolean {
  const gx = Math.max(0, Math.min(state.width - 1, Math.round(x)));
  const gy = Math.max(0, Math.min(state.height - 1, Math.round(y)));

  if (viewerTeam === 'player' && (viewerAllianceTeam === undefined || viewerAllianceTeam === 1)) {
    if (state.cipherRevealTimer > 0) return true;
    const f = state.fog[gy * state.width + gx];
    return isBuilding ? f >= 1 : f === 2;
  }

  const targetAlliance = viewerAllianceTeam ?? 2;
  const visionBonus = state.config.enemyVisionBonus ?? 0;
  const opticsBonus = hasFieldUpgrade(state, 'enemy', 'forward_optics') ? 2 : 0;
  for (const u of state.units) {
    if (getEntityAllianceTeam(u) !== targetAlliance || u.hp <= 0 || u.dead) continue;
    const vis = UNIT_BLUEPRINTS[u.kind].vision + visionBonus + opticsBonus;
    if (Math.hypot(u.x - x, u.y - y) <= vis) return true;
  }
  for (const b of state.buildings) {
    if (getEntityAllianceTeam(b) !== targetAlliance || b.hp <= 0 || b.buildProgress < 1) continue;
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
  fuel = 0,
  slotId?: number
): boolean {
  if (typeof slotId === 'number' && slotId > 1) {
    const slot = getSlotRuntime(state, slotId);
    if (slot) {
      return (
        slot.resources.manpower >= manpower &&
        slot.resources.munitions >= munitions &&
        slot.resources.fuel >= fuel
      );
    }
  }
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
  fuel = 0,
  slotId?: number
): void {
  if (typeof slotId === 'number' && slotId > 1) {
    const slot = getSlotRuntime(state, slotId);
    if (slot) {
      slot.resources.manpower = Math.max(0, slot.resources.manpower - manpower);
      slot.resources.munitions = Math.max(0, slot.resources.munitions - munitions);
      slot.resources.fuel = Math.max(0, slot.resources.fuel - fuel);
      return;
    }
  }
  if (team === 'player') {
    state.playerRequisition = Math.max(0, state.playerRequisition - manpower);
    state.playerMunitions = Math.max(0, state.playerMunitions - munitions);
    state.playerFuel = Math.max(0, state.playerFuel - fuel);
    const s0 = getSlotRuntime(state, 0);
    if (s0) {
      s0.resources.manpower = state.playerRequisition;
      s0.resources.munitions = state.playerMunitions;
      s0.resources.fuel = state.playerFuel;
    }
  } else {
    state.enemyRequisition = Math.max(0, state.enemyRequisition - manpower);
    state.enemyMunitions = Math.max(0, state.enemyMunitions - munitions);
    state.enemyFuel = Math.max(0, state.enemyFuel - fuel);
    const s1 = getSlotRuntime(state, 1);
    if (s1) {
      s1.resources.manpower = state.enemyRequisition;
      s1.resources.munitions = state.enemyMunitions;
      s1.resources.fuel = state.enemyFuel;
    }
  }
}

export function isCoastalFootprint(
  state: TacticalState,
  gx: number,
  gy: number,
  footprint: number
): boolean {
  for (let dy = -2; dy <= footprint + 1; dy++) {
    for (let dx = -2; dx <= footprint + 1; dx++) {
      const tx = gx + dx;
      const ty = gy + dy;
      if (tx < 0 || tx >= state.width || ty < 0 || ty >= state.height) continue;
      if (state.tiles[ty * state.width + tx] === 'water') {
        return true;
      }
    }
  }
  return false;
}

export function canPlaceBuilding(
  state: TacticalState,
  team: TacticalTeam,
  kind: BuildingKind,
  gx: number,
  gy: number,
  slotId?: number
): boolean {
  const bp = BUILDING_BLUEPRINTS[kind];
  if (!canAffordCost(state, team, bp.cost, bp.munitionsCost, bp.fuelCost, slotId)) return false;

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

  // Naval Pier requires adjacent navigable water within 2 tiles of its shoreline footprint
  if (bp.coastalOnly && !isCoastalFootprint(state, gx, gy, bp.footprint)) {
    return false;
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

  // MED-05: Must be within build radius of an existing COMPLETED friendly building (larger radius on 128..512 maps)
  const buildRadius = bp.coastalOnly ? Math.max(22, state.width * 0.22) : state.width > 64 ? 18 : 14;
  const hasNearbyFriendly = state.buildings.some((b) => {
    if (b.hp <= 0 || b.buildProgress < 1) return false;
    if (typeof slotId === 'number') {
      if ((b.ownerSlotId ?? (b.team === 'player' ? 0 : 1)) !== slotId) return false;
    } else if (b.team !== team) {
      return false;
    }
    const c = getBuildingCenter(b);
    return Math.hypot(c.x - cx, c.y - cy) <= buildRadius;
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
  const mapSize = config.mapSize ?? 40;
  const slotConfigs: TacticalSlotConfig[] =
    config.slots && config.slots.length >= 2
      ? config.slots.slice(0, 8)
      : [
          {
            slotId: 0,
            factionId: config.playerFaction,
            allianceTeam: 1,
            isHuman: true,
            aiDifficulty: config.aiDifficulty ?? 'commander',
            color: DEFAULT_SLOT_COLORS[0],
            startingForce: config.playerStartingForce,
          },
          {
            slotId: 1,
            factionId: config.enemyFaction,
            allianceTeam: 2,
            isHuman: false,
            aiDifficulty: config.aiDifficulty ?? 'commander',
            color: DEFAULT_SLOT_COLORS[1],
            startingForce: config.enemyStartingForce,
          },
        ];

  const humanAlliance = slotConfigs[0]?.allianceTeam ?? 1;
  const map = generateIsometricMap(
    config.biome,
    effectiveSeed,
    config.mapPreset ?? 'standard',
    mapSize,
    slotConfigs.length
  );
  let nextId = 1;

  const makeBuilding = (
    team: TacticalTeam,
    kind: BuildingKind,
    gx: number,
    gy: number,
    slotCfg?: TacticalSlotConfig
  ): TacticalBuilding => {
    const bp = BUILDING_BLUEPRINTS[kind];
    const ownerSlotId = slotCfg?.slotId ?? (team === 'player' ? 0 : 1);
    const allianceTeam = slotCfg?.allianceTeam ?? (team === 'player' ? humanAlliance : 2);
    const factionId = slotCfg?.factionId ?? (team === 'player' ? config.playerFaction : config.enemyFaction);
    const midX = map.width * 0.5;
    const midY = map.height * 0.5;
    const rdx = gx < midX ? 4 : -4;
    const rdy = gy < midY ? 3 : -3;
    return {
      id: `bld_${nextId++}`,
      team,
      ownerSlotId,
      allianceTeam,
      factionId,
      kind,
      gx: Math.max(2, Math.min(map.width - 4, Math.round(gx))),
      gy: Math.max(2, Math.min(map.height - 4, Math.round(gy))),
      hp: bp.maxHp,
      maxHp: bp.maxHp,
      cooldown: 0,
      queue: [],
      rallyPoint: {
        x: Math.max(2, Math.min(map.width - 3, Math.round(gx + rdx))),
        y: Math.max(2, Math.min(map.height - 3, Math.round(gy + rdy))),
      },
      selected: false,
      buildProgress: 1,
    };
  };

  const makeUnit = (
    team: TacticalTeam,
    kind: UnitKind,
    x: number,
    y: number,
    slotCfg?: TacticalSlotConfig
  ): TacticalUnit => {
    const bp = UNIT_BLUEPRINTS[kind];
    const ownerSlotId = slotCfg?.slotId ?? (team === 'player' ? 0 : 1);
    const allianceTeam = slotCfg?.allianceTeam ?? (team === 'player' ? humanAlliance : 2);
    const factionId = slotCfg?.factionId ?? (team === 'player' ? config.playerFaction : config.enemyFaction);
    const rawVet = team === 'player' ? (config.playerStartVetBonus ?? 0) : (config.enemyStartVetBonus ?? 0);
    const vetRank = Math.max(0, Math.min(3, Math.floor(rawVet))) as 0 | 1 | 2 | 3;
    const maxHp = Math.round(bp.maxHp * (1 + vetRank * 0.1));
    const startXp = vetRank === 0 ? 0 : VET_THRESHOLDS[(vetRank - 1) as 0 | 1 | 2];
    const initFacing = team === 'player' ? -Math.PI / 4 : (3 * Math.PI) / 4;

    return {
      id: `unit_${nextId++}`,
      team,
      ownerSlotId,
      allianceTeam,
      factionId,
      kind,
      x,
      y,
      hp: maxHp,
      maxHp,
      cooldown: 0,
      path: [],
      targetEntityId: null,
      targetBridgeId: null,
      repairBridgeId: null,
      attackMoveTarget: null,
      selected: false,
      facing: initFacing,
      smoothHeading: initFacing,
      vx: 0,
      vy: 0,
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

  const buildings: TacticalBuilding[] = [];
  const mid = map.width * 0.5;

  // Place HQ + Barracks for every active slot (2..8 players)
  for (let i = 0; i < slotConfigs.length; i++) {
    const sc = slotConfigs[i];
    const team: TacticalTeam = sc.allianceTeam === humanAlliance ? 'player' : 'enemy';
    if (map.width === 40 && slotConfigs.length === 2) {
      if (i === 0) {
        buildings.push(makeBuilding('player', 'hq', 4, 33, sc));
        buildings.push(makeBuilding('player', 'barracks', 9, 31, sc));
      } else {
        buildings.push(makeBuilding('enemy', 'hq', 33, 5, sc));
        buildings.push(makeBuilding('enemy', 'barracks', 29, 7, sc));
      }
    } else {
      const sp = map.spawnZones[i] ?? { x: 6, y: map.height - 7 };
      const dx = sp.x < mid ? 4 : -4;
      const dy = sp.y < mid ? 3 : -3;
      buildings.push(makeBuilding(team, 'hq', sp.x, sp.y, sc));
      buildings.push(makeBuilding(team, 'barracks', sp.x + dx, sp.y + dy, sc));
    }
  }

  // Defender gets defensive pillbox bunkers based on province fortLevel (+ campaign consequence delta)
  const consequenceMods = config.consequenceMods;
  const defenderTeam: TacticalTeam = config.playerIsAttacker ? 'enemy' : 'player';
  const rawFort = config.fortLevel + (defenderTeam === 'enemy' ? (consequenceMods?.enemyFortDelta ?? 0) : 0);
  const fortCount = Math.min(4, Math.max(0, rawFort));
  const defSpawn =
    map.width === 40 && slotConfigs.length === 2
      ? defenderTeam === 'enemy'
        ? { x: 33, y: 5 }
        : { x: 4, y: 33 }
      : defenderTeam === 'enemy'
        ? map.spawnZones[1] ?? { x: map.width - 8, y: 7 }
        : map.spawnZones[0] ?? { x: 6, y: map.height - 8 };
  const dirToCenterX = defSpawn.x < mid ? 1 : -1;
  const dirToCenterY = defSpawn.y < mid ? 1 : -1;
  const bunkerCoords =
    map.width === 40 && slotConfigs.length === 2
      ? defenderTeam === 'enemy'
        ? [
            [26, 11],
            [28, 13],
            [24, 9],
            [25, 14],
          ]
        : [
            [13, 28],
            [11, 26],
            [15, 30],
            [14, 25],
          ]
      : [
          [defSpawn.x + dirToCenterX * 7, defSpawn.y + dirToCenterY * 6],
          [defSpawn.x + dirToCenterX * 5, defSpawn.y + dirToCenterY * 8],
          [defSpawn.x + dirToCenterX * 9, defSpawn.y + dirToCenterY * 4],
          [defSpawn.x + dirToCenterX * 8, defSpawn.y + dirToCenterY * 8],
        ];
  const defSlot = defenderTeam === 'player' ? slotConfigs[0] : slotConfigs[1];
  for (let i = 0; i < fortCount; i++) {
    const [bx, by] = bunkerCoords[i % bunkerCoords.length];
    buildings.push(makeBuilding(defenderTeam, 'bunker', bx, by, defSlot));
  }

  // Spawn handcrafted campaign mission bonus structures (scaled proportionally if map > 40)
  if (config.enemyBonusBuildings && config.enemyBonusBuildings.length > 0) {
    const scaleRatio = map.width / 40;
    for (const eb of config.enemyBonusBuildings) {
      buildings.push(
        makeBuilding(
          'enemy',
          eb.kind,
          Math.round(eb.gx * scaleRatio),
          Math.round(eb.gy * scaleRatio),
          slotConfigs[1]
        )
      );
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

  // Spawn expeditionary forces safely using spiral search (HIGH-04) for all 2..8 slots
  const spawnForce = (
    team: TacticalTeam,
    force: { infantry: number; armor: number; artillery: number; airSupport: number; naval?: number },
    baseX: number,
    baseY: number,
    slotCfg: TacticalSlotConfig
  ) => {
    let idx = 0;
    const place = (kind: UnitKind) => {
      const domain = getUnitDomain(kind);
      const col = idx % 5;
      const row = Math.floor(idx / 5);
      const prefX = Math.max(2, Math.min(map.width - 3, baseX + col * 1.3));
      const prefY = Math.max(2, Math.min(map.height - 3, baseY - row * 1.3));
      const safe = findSafeSpawnPoint(tempSpawnCtx, prefX, prefY, domain === 'air', domain);
      units.push(makeUnit(team, kind, safe.x, safe.y, slotCfg));
      idx++;
    };

    const infCount = force.infantry > 0 ? Math.min(14, Math.max(1, force.infantry)) : 0;
    const armCount = Math.max(0, Math.min(8, force.armor));
    const artCount = Math.max(0, Math.min(4, force.artillery));
    const airCount = Math.max(0, Math.min(3, force.airSupport));
    const navalCount = Math.max(0, Math.min(3, force.naval ?? 0));

    for (let i = 0; i < infCount; i++) place(i >= 4 && i % 4 === 0 ? 'anti_tank' : 'infantry');
    for (let i = 0; i < armCount; i++) place(i % 2 === 0 ? 'medium_tank' : 'mechanized');
    for (let i = 0; i < artCount; i++) place('artillery');
    for (let i = 0; i < airCount; i++) place(i === 0 ? 'air_recon' : i === 1 ? 'fighter' : 'dive_bomber');
    for (let i = 0; i < navalCount; i++) place(i === 0 ? 'gunboat' : 'monitor');
  };

  for (let i = 0; i < slotConfigs.length; i++) {
    const sc = slotConfigs[i];
    const team: TacticalTeam = sc.allianceTeam === humanAlliance ? 'player' : 'enemy';
    const baseForce =
      sc.startingForce ??
      (i === 0 ? config.playerStartingForce : config.enemyStartingForce);
    const boostedForce =
      i === 0 && consequenceMods
        ? {
            infantry: baseForce.infantry + (consequenceMods.extraInfantry ?? 0),
            armor: baseForce.armor + (consequenceMods.extraArmor ?? 0),
            artillery: baseForce.artillery,
            airSupport: baseForce.airSupport + (consequenceMods.extraAir ?? 0),
            naval: (baseForce.naval ?? 0) + (consequenceMods.extraNaval ?? 0),
          }
        : baseForce;

    if (map.width === 40 && slotConfigs.length === 2) {
      spawnForce(team, boostedForce, i === 0 ? 8 : 27, i === 0 ? 29 : 11, sc);
    } else {
      const sp = map.spawnZones[i] ?? { x: 8, y: map.height - 10 };
      const offX = sp.x < mid ? 4 : -5;
      const offY = sp.y < mid ? 4 : -5;
      spawnForce(team, boostedForce, sp.x + offX, sp.y + offY, sc);
    }
  }

  // Apply campaign consequence pre-damaged bridge modifier if active
  if (consequenceMods?.bridgePreDamaged && map.bridges.length > 0) {
    const b0 = map.bridges[0];
    b0.hp = Math.round(b0.maxHp * 0.45);
    b0.state = 'damaged';
  }

  const victoryMode =
    config.victoryMode ?? (config.mode === 'skirmish' ? 'victory_tower' : 'legacy_hybrid');
  const usesVictoryTowers =
    victoryMode === 'victory_tower' || victoryMode === 'legacy_hybrid' || victoryMode === 'hold_the_line';

  const reqBonus = (config.startingReqBonus ?? 0) + (consequenceMods?.reqBonus ?? 0);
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
  const popCap = getAdaptivePopCap(slotConfigs.length);

  const pStartReq = (config.playerStartingReq ?? 320 + reqBonus);
  const eStartReq = (config.enemyStartingReq ?? 300 + (config.startingReqBonus ?? 0));
  const pStartMun = 80 + Math.round(reqBonus * 0.25) + (consequenceMods?.munitionsBonus ?? 0);
  const eStartMun = 80 + Math.round((config.startingReqBonus ?? 0) * 0.25);
  const pStartFuel = 35 + Math.round(reqBonus * 0.15) + (consequenceMods?.fuelBonus ?? 0);
  const eStartFuel = 35 + Math.round((config.startingReqBonus ?? 0) * 0.15);

  const slots: TacticalSlotRuntime[] = slotConfigs.map((sc, idx) => {
    const isP = idx === 0;
    const mMult = isP ? playerMotorMult : enemyMotorMult;
    const cadence = sc.aiDifficulty === 'recruit' ? 3.0 : sc.aiDifficulty === 'marshal' ? 0.9 : 1.5;
    return {
      slotId: sc.slotId,
      factionId: sc.factionId,
      allianceTeam: sc.allianceTeam,
      isHuman: sc.isHuman,
      aiDifficulty: sc.aiDifficulty,
      color: sc.color || DEFAULT_SLOT_COLORS[idx % DEFAULT_SLOT_COLORS.length],
      eliminated: false,
      resources: {
        manpower: isP ? pStartReq : eStartReq,
        munitions: isP ? pStartMun : eStartMun,
        fuel: isP ? pStartFuel : eStartFuel,
      },
      income: {
        manpower: (hqBp.requisitionPerSec ?? 3) * mMult,
        munitions: (hqBp.munitionsPerSec ?? 0.35) * mMult,
        fuel: (hqBp.fuelPerSec ?? 0.2) * mMult,
      },
      upgrades: [],
      activeUpgrade: null,
      abilityCooldown: isP ? 5 : 18,
      blitzTimer: 0,
      aiMemory: {
        lastSeenPlayerPos: null,
        observedPlayerKinds: createEmptyObservedKinds(),
        underAttackPos: null,
        underAttackTimer: 0,
        scoutCursor: idx,
        nextThinkSec: cadence + idx * 0.35,
      },
      popCap,
      tickets: startTickets,
      maxTickets: startTickets,
    };
  });

  const state: TacticalState = {
    config,
    victoryMode,
    vpBleedRatePlayer: 0,
    vpBleedRateEnemy: 0,
    initialTargetStructures,
    width: map.width,
    height: map.height,
    tiles: map.tiles,
    tileCodes: map.tileCodes,
    fog: new Uint8Array(map.width * map.height),
    fogUpdateAccum: 0,
    fogVersion: 0,
    visibleTileIndices: new Int32Array(Math.min(map.width * map.height, 16384)),
    visibleTileCount: 0,
    elapsedSec: 0,
    paused: false,
    gameSpeed: 1,
    formation: 'line',
    slots,
    aiSlotCursor: 0,
    bridges: map.bridges,
    selectedBridgeId: null,
    playerRequisition: pStartReq,
    enemyRequisition: eStartReq,
    playerMunitions: pStartMun,
    enemyMunitions: eStartMun,
    playerFuel: pStartFuel,
    enemyFuel: eStartFuel,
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
    playerUpgrades: [],
    enemyUpgrades: [],
    playerActiveUpgrade: null,
    enemyActiveUpgrade: null,
    playerTickets: startTickets,
    enemyTickets: startTickets,
    maxPlayerTickets: startTickets,
    maxEnemyTickets: startTickets,
    playerAbilityCooldown: 5,
    playerBlitzTimer: 0,
    enemyAbilityCooldown: 18,
    enemyBlitzTimer: 0,
    cipherRevealTimer: 0,
    playerAtomicUsed: false,
    atomicTargeting: false,
    pendingAtomicStrike: null,
    enemyMemory: {
      lastSeenPlayerPos: null,
      observedPlayerKinds: createEmptyObservedKinds(),
      underAttackPos: null,
      underAttackTimer: 0,
      scoutCursor: 0,
      nextThinkSec:
        config.aiDifficulty === 'recruit' ? 3.0 : config.aiDifficulty === 'marshal' ? 0.9 : 1.5,
    },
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
    winnerSlotId: null,
    winnerAllianceTeam: null,
    nextId,
    walkabilityDirty: true,
    terrainVersion: 1,
  };

  rebuildWalkabilityCache(state);
  for (const u of state.units) {
    const dom = getUnitDomain(u.kind);
    u.inCover = dom === 'land' && isTileCover(state, u.x, u.y);
  }
  updateFogOfWar(state);
  return state;
}

export function setTacticalFormation(state: TacticalState, formation: FormationKind): void {
  state.formation = formation;
}

export function setTacticalSpeed(state: TacticalState, speed: TacticalSpeed): void {
  state.gameSpeed = speed;
}

export function startFieldUpgrade(
  state: TacticalState,
  team: TacticalTeam,
  upgradeId: FieldUpgradeId
): boolean {
  const bp = FIELD_UPGRADE_BLUEPRINTS[upgradeId];
  if (!bp) return false;
  const completed = team === 'player' ? state.playerUpgrades : state.enemyUpgrades;
  const active = team === 'player' ? state.playerActiveUpgrade : state.enemyActiveUpgrade;
  if (completed.includes(upgradeId) || active !== null) return false;

  const hasReadyHQ = state.buildings.some(
    (b) => b.team === team && b.kind === 'hq' && b.hp > 0 && b.buildProgress >= 1
  );
  if (!hasReadyHQ) return false;

  if (!canAffordCost(state, team, 0, bp.munitionsCost, bp.fuelCost)) return false;
  deductCost(state, team, 0, bp.munitionsCost, bp.fuelCost);

  const research = {
    upgradeId,
    remainingSec: bp.researchTimeSec,
    totalSec: bp.researchTimeSec,
  };
  if (team === 'player') {
    state.playerActiveUpgrade = research;
  } else {
    state.enemyActiveUpgrade = research;
  }
  return true;
}

export function placeBuilding(
  state: TacticalState,
  team: TacticalTeam,
  kind: BuildingKind,
  gx: number,
  gy: number,
  slotId?: number
): boolean {
  if (!canPlaceBuilding(state, team, kind, gx, gy, slotId)) return false;
  const bp = BUILDING_BLUEPRINTS[kind];
  deductCost(state, team, bp.cost, bp.munitionsCost, bp.fuelCost, slotId);

  const fortMult = hasFieldUpgrade(state, team, 'field_fortifications') ? 1.35 : 1.0;
  const maxHp = Math.round(bp.maxHp * fortMult);
  const resolvedSlotId = typeof slotId === 'number' ? slotId : team === 'player' ? 0 : 1;
  const slotRt = getSlotRuntime(state, resolvedSlotId);
  const factionId =
    slotRt?.factionId ?? (team === 'player' ? state.config.playerFaction : state.config.enemyFaction);
  const allianceTeam = slotRt?.allianceTeam ?? (team === 'player' ? 1 : 2);
  const midX = state.width * 0.5;
  const midY = state.height * 0.5;
  state.buildings.push({
    id: `bld_${state.nextId++}`,
    team,
    ownerSlotId: resolvedSlotId,
    allianceTeam,
    factionId,
    kind,
    gx,
    gy,
    hp: Math.round(maxHp * 0.25),
    maxHp,
    cooldown: 0,
    queue: [],
    rallyPoint: {
      x: Math.max(2, Math.min(state.width - 2, gx + (gx < midX ? 3 : -3))),
      y: Math.max(2, Math.min(state.height - 2, gy + (gy < midY ? 3 : -3))),
    },
    selected: false,
    buildProgress: 0.05,
  });

  state.walkabilityDirty = true;
  if (team === 'player' && resolvedSlotId === 0) {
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

  const ownerSlotId = bld.ownerSlotId ?? (bld.team === 'player' ? 0 : 1);
  const slotRt = getSlotRuntime(state, ownerSlotId);
  if (slotRt) {
    const aliveSlotUnits = state.units.filter(
      (u) => !u.dead && u.hp > 0 && (u.ownerSlotId ?? (u.team === 'player' ? 0 : 1)) === ownerSlotId
    ).length;
    const queuedSlotUnits = state.buildings
      .filter((b) => b.hp > 0 && (b.ownerSlotId ?? (b.team === 'player' ? 0 : 1)) === ownerSlotId)
      .reduce((acc, b) => acc + b.queue.length, 0);
    if (aliveSlotUnits + queuedSlotUnits >= slotRt.popCap) return false;
  }

  const ubp = UNIT_BLUEPRINTS[unitKind];
  if (!canAffordCost(state, bld.team, ubp.cost, ubp.munitionsCost, ubp.fuelCost, ownerSlotId)) return false;

  deductCost(state, bld.team, ubp.cost, ubp.munitionsCost, ubp.fuelCost, ownerSlotId);

  bld.queue.push({
    unitKind,
    remainingSec: ubp.buildTime,
    totalSec: ubp.buildTime,
  });
  return true;
}

const FORMATION_ROLE_RANK: Record<UnitKind, number> = {
  medium_tank: 0,
  monitor: 0,
  mechanized: 1,
  gunboat: 1,
  infantry: 2,
  anti_tank: 3,
  artillery: 4,
  air_recon: 5,
  fighter: 5,
  dive_bomber: 6,
};

/**
 * Computes heading-aligned tactical formation destination coordinates for a squad.
 * Heavy armor leads front ranks; infantry forms the middle; AT & artillery trail safely behind.
 */
export function computeFormationSlots(
  state: TacticalState,
  units: TacticalUnit[],
  targetX: number,
  targetY: number,
  formation: FormationKind
): Map<string, Point2D> {
  const slots = new Map<string, Point2D>();
  const tx = Math.max(1, Math.min(state.width - 2, targetX));
  const ty = Math.max(1, Math.min(state.height - 2, targetY));

  if (units.length === 0) return slots;
  if (units.length === 1) {
    slots.set(units[0].id, { x: tx, y: ty });
    return slots;
  }

  let cx = 0;
  let cy = 0;
  for (const u of units) {
    cx += u.x;
    cy += u.y;
  }
  cx /= units.length;
  cy /= units.length;

  let fwdX = tx - cx;
  let fwdY = ty - cy;
  const fLen = Math.hypot(fwdX, fwdY);
  if (fLen < 0.01) {
    fwdX = 0.7071;
    fwdY = -0.7071;
  } else {
    fwdX /= fLen;
    fwdY /= fLen;
  }
  const rightX = -fwdY;
  const rightY = fwdX;

  const sorted = [...units].sort((a, b) => FORMATION_ROLE_RANK[a.kind] - FORMATION_ROLE_RANK[b.kind]);
  const n = sorted.length;
  const spacing = 1.25;

  for (let i = 0; i < n; i++) {
    const u = sorted[i];
    let localRight = 0;
    let localFwd = 0;

    if (formation === 'line') {
      const cols = Math.min(6, Math.max(2, Math.ceil(n / 2)));
      const row = Math.floor(i / cols);
      const col = i % cols;
      const rowCount = Math.min(cols, n - row * cols);
      localRight = (col - (rowCount - 1) / 2) * spacing;
      localFwd = (0.5 - row) * spacing;
    } else if (formation === 'wedge') {
      if (i === 0) {
        localRight = 0;
        localFwd = spacing * 0.9;
      } else {
        const rank = Math.ceil(i / 2);
        const side = i % 2 === 1 ? -1 : 1;
        localRight = side * rank * spacing * 0.85;
        localFwd = (0.9 - rank * 0.9) * spacing;
      }
    } else if (formation === 'column') {
      const cols = 2;
      const row = Math.floor(i / cols);
      const col = i % cols;
      localRight = (col - 0.5) * spacing * 0.95;
      localFwd = (1 - row) * spacing * 0.95;
    } else {
      // 'box' perimeter/grid formation
      const cols = Math.ceil(Math.sqrt(n));
      const rows = Math.ceil(n / cols);
      const row = Math.floor(i / cols);
      const col = i % cols;
      localRight = (col - (cols - 1) / 2) * spacing;
      localFwd = ((rows - 1) / 2 - row) * spacing;
    }

    const rawX = Math.max(1, Math.min(state.width - 2, tx + rightX * localRight + fwdX * localFwd));
    const rawY = Math.max(1, Math.min(state.height - 2, ty + rightY * localRight + fwdY * localFwd));
    const domain = getUnitDomain(u.kind);

    if (domain === 'air' || isTileNavigableForDomain(state, Math.round(rawX), Math.round(rawY), domain)) {
      slots.set(u.id, { x: rawX, y: rawY });
    } else {
      const safe = findSafeSpawnPoint(state, rawX, rawY, false, domain);
      slots.set(u.id, safe);
    }
  }

  return slots;
}

export function orderUnitsMove(
  state: TacticalState,
  unitIds: string[],
  targetX: number,
  targetY: number,
  attackMove = true,
  formationOverride?: FormationKind
): void {
  const activeUnits = unitIds
    .map((uid) => state.units.find((unit) => unit.id === uid && unit.hp > 0 && !unit.dead))
    .filter((u): u is TacticalUnit => Boolean(u));
  if (activeUnits.length === 0) return;

  const formation = formationOverride ?? state.formation ?? 'line';
  const slots = computeFormationSlots(state, activeUnits, targetX, targetY, formation);

  for (const u of activeUnits) {
    const dest = slots.get(u.id) ?? {
      x: Math.max(1, Math.min(state.width - 2, targetX)),
      y: Math.max(1, Math.min(state.height - 2, targetY)),
    };

    u.stance = 'normal';
    u.targetEntityId = null;
    u.targetBridgeId = null;
    u.repairBridgeId = null;
    u.patrolOrigin = null;
    u.patrolTarget = null;
    u.guardEntityId = null;
    u.guardAnchor = null;
    u.attackMoveTarget = attackMove ? { x: dest.x, y: dest.y } : null;

    u.path = findPathForDomain(state, u.x, u.y, dest.x, dest.y, getUnitDomain(u.kind));
  }
}

export function orderUnitsPatrol(
  state: TacticalState,
  unitIds: string[],
  targetX: number,
  targetY: number
): number {
  const activeUnits = unitIds
    .map((uid) => state.units.find((unit) => unit.id === uid && unit.hp > 0 && !unit.dead))
    .filter((u): u is TacticalUnit => Boolean(u));
  if (activeUnits.length === 0) return 0;

  const slots = computeFormationSlots(state, activeUnits, targetX, targetY, state.formation ?? 'line');
  let count = 0;

  for (const u of activeUnits) {
    const dest = slots.get(u.id) ?? {
      x: Math.max(1, Math.min(state.width - 2, targetX)),
      y: Math.max(1, Math.min(state.height - 2, targetY)),
    };
    u.stance = 'patrol';
    u.targetEntityId = null;
    u.targetBridgeId = null;
    u.repairBridgeId = null;
    u.guardEntityId = null;
    u.guardAnchor = null;
    u.patrolOrigin = { x: u.x, y: u.y };
    u.patrolTarget = { x: dest.x, y: dest.y };
    u.patrolLeg = 'to_target';
    u.attackMoveTarget = { x: dest.x, y: dest.y };

    u.path = findPathForDomain(state, u.x, u.y, dest.x, dest.y, getUnitDomain(u.kind));
    count++;
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: u.x,
      y: u.y,
      text: 'PATROL',
      color: 0x14b8a6,
      life: 0.9,
      maxLife: 0.9,
    });
  }
  return count;
}

export function orderUnitsGuard(
  state: TacticalState,
  unitIds: string[],
  target: { entityId?: string; x?: number; y?: number }
): number {
  const activeUnits = unitIds
    .map((uid) => state.units.find((unit) => unit.id === uid && unit.hp > 0 && !unit.dead))
    .filter((u): u is TacticalUnit => Boolean(u));
  if (activeUnits.length === 0) return 0;

  let anchor: Point2D | null = null;
  let entityId: string | null = null;

  if (target.entityId) {
    const tu = state.units.find((u) => u.id === target.entityId && u.hp > 0 && !u.dead);
    if (tu) {
      entityId = tu.id;
      anchor = { x: tu.x, y: tu.y };
    } else {
      const tb = state.buildings.find((b) => b.id === target.entityId && b.hp > 0);
      if (tb) {
        entityId = tb.id;
        anchor = getBuildingCenter(tb);
      }
    }
  }
  if (!anchor && typeof target.x === 'number' && typeof target.y === 'number') {
    anchor = {
      x: Math.max(1, Math.min(state.width - 2, target.x)),
      y: Math.max(1, Math.min(state.height - 2, target.y)),
    };
  }
  if (!anchor) return 0;

  const slots = computeFormationSlots(state, activeUnits, anchor.x, anchor.y, 'box');
  let count = 0;

  for (const u of activeUnits) {
    if (entityId === u.id) continue;
    const dest = slots.get(u.id) ?? anchor;
    u.stance = 'guard';
    u.targetEntityId = null;
    u.targetBridgeId = null;
    u.repairBridgeId = null;
    u.patrolOrigin = null;
    u.patrolTarget = null;
    u.guardEntityId = entityId;
    u.guardAnchor = { x: anchor.x, y: anchor.y };
    u.attackMoveTarget = { x: dest.x, y: dest.y };

    u.path = findPathForDomain(state, u.x, u.y, dest.x, dest.y, getUnitDomain(u.kind));
    count++;
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: u.x,
      y: u.y,
      text: 'GUARD',
      color: 0xf59e0b,
      life: 0.9,
      maxLife: 0.9,
    });
  }
  return count;
}

export function issueStopOrder(state: TacticalState, unitIds: string[]): void {
  for (const uid of unitIds) {
    const u = state.units.find((unit) => unit.id === uid && unit.hp > 0 && !unit.dead);
    if (!u) continue;
    u.stance = 'normal';
    u.path = [];
    u.targetEntityId = null;
    u.targetBridgeId = null;
    u.repairBridgeId = null;
    u.attackMoveTarget = null;
    u.patrolOrigin = null;
    u.patrolTarget = null;
    u.guardEntityId = null;
    u.guardAnchor = null;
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
    u.targetBridgeId = null;
    u.repairBridgeId = null;
    u.attackMoveTarget = null;
    u.patrolOrigin = null;
    u.patrolTarget = null;
    u.guardEntityId = null;
    u.guardAnchor = null;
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
    const uSlot = u.ownerSlotId ?? (u.team === 'player' ? 0 : 1);
    const hq =
      state.buildings.find(
        (b) => (b.ownerSlotId ?? (b.team === 'player' ? 0 : 1)) === uSlot && b.kind === 'hq' && b.hp > 0
      ) ??
      state.buildings.find((b) => b.team === u.team && b.kind === 'hq' && b.hp > 0) ??
      state.buildings.find((b) => b.team === u.team && b.kind === 'supply_depot' && b.hp > 0);
    const destPref = hq
      ? { x: getBuildingCenter(hq).x + (u.team === 'player' ? 2 : -2), y: getBuildingCenter(hq).y + (u.team === 'player' ? -2 : 2) }
      : u.team === 'player'
        ? { x: 6, y: state.height - 7 }
        : { x: state.width - 7, y: 6 };

    const domain = getUnitDomain(u.kind);
    const safeDest = findSafeSpawnPoint(state, destPref.x, destPref.y, domain === 'air', domain);
    u.stance = 'retreat';
    u.targetEntityId = null;
    u.targetBridgeId = null;
    u.repairBridgeId = null;
    u.attackMoveTarget = null;
    u.patrolOrigin = null;
    u.patrolTarget = null;
    u.guardEntityId = null;
    u.guardAnchor = null;
    u.suppression = 0;

    u.path = findPathForDomain(state, u.x, u.y, safeDest.x, safeDest.y, domain);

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

export function assignControlGroup(state: TacticalState, group: ControlGroupNumber): number {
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

export function selectControlGroup(
  state: TacticalState,
  group: ControlGroupNumber
): { count: number; centroid: Point2D | null } {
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
    if (u.stance === 'retreat' || u.stance === 'patrol' || u.stance === 'guard') {
      u.stance = 'normal';
    }
    u.patrolOrigin = null;
    u.patrolTarget = null;
    u.guardEntityId = null;
    u.guardAnchor = null;
    u.targetEntityId = targetEntityId;
    u.targetBridgeId = null;
    u.repairBridgeId = null;
    u.attackMoveTarget = null;
    u.path = [];
    u.repathCooldown = 0;
  }
}

/**
 * Applies damage directly to a destructible bridge. At 0 HP the span collapses into water,
 * sinking any ground units standing on it and forcing land traffic to reroute!
 */
export function damageBridge(
  state: TacticalState,
  bridgeId: string,
  damage: number,
  events?: TacticalTickEvents
): boolean {
  const bridge = state.bridges?.find((b) => b.id === bridgeId);
  if (!bridge || bridge.state === 'destroyed' || damage <= 0) return false;

  bridge.hp = Math.max(0, bridge.hp - damage);
  if (bridge.hp <= 0) {
    bridge.state = 'destroyed';
    bridge.repairProgress = 0;
    bridge.repairingSlotId = null;

    const spanSet = new Set<number>();
    const waterCode = TILE_TO_CODE.water;
    for (const pt of bridge.tiles) {
      const idx = pt.y * state.width + pt.x;
      spanSet.add(idx);
      if (idx >= 0 && idx < state.tiles.length) {
        state.tiles[idx] = 'water';
        if (state.tileCodes) state.tileCodes[idx] = waterCode;
      }
    }

    // Sink any land unit currently standing on the collapsed span!
    for (const u of state.units) {
      if (u.hp <= 0 || u.dead) continue;
      if (getUnitDomain(u.kind) !== 'land') continue;
      const ux = Math.max(0, Math.min(state.width - 1, Math.round(u.x)));
      const uy = Math.max(0, Math.min(state.height - 1, Math.round(u.y)));
      if (spanSet.has(uy * state.width + ux)) {
        u.hp = 0;
        u.dead = true;
        state.floatingCallouts.push({
          id: `fc_${state.nextId++}`,
          x: u.x,
          y: u.y,
          text: 'SUNK!',
          color: 0x38bdf8,
          life: 1.5,
          maxLife: 1.5,
        });
      } else if (u.path.length > 0) {
        // Clear active paths that pass through the collapsed bridge so units reroute cleanly
        const crosses = u.path.some((wp) => spanSet.has(Math.round(wp.y) * state.width + Math.round(wp.x)));
        if (crosses) {
          u.path = [];
          u.repathCooldown = 0;
        }
      }
    }

    const bc = getBridgeCenter(bridge);
    state.cameraShake = Math.min(14, state.cameraShake + 8.5);
    addScorchDecal(state, bc.x, bc.y, 2.2);
    state.particles.push(
      {
        id: `pt_${state.nextId++}`,
        x: bc.x,
        y: bc.y,
        radius: 0.4,
        maxRadius: 3.4,
        life: 0.9,
        maxLife: 0.9,
        color: 0xf97316,
        isShockwave: true,
      },
      {
        id: `pt_${state.nextId++}`,
        x: bc.x,
        y: bc.y,
        radius: 0.3,
        maxRadius: 2.6,
        life: 0.75,
        maxLife: 0.75,
        color: 0x38bdf8,
      }
    );
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: bc.x,
      y: bc.y,
      text: 'BRIDGE COLLAPSED!',
      color: 0xef4444,
      life: 2.2,
      maxLife: 2.2,
    });

    state.walkabilityDirty = true;
    state.terrainVersion = (state.terrainVersion ?? 1) + 1;
    rebuildWalkabilityCache(state);
    if (events) {
      events.explosionSfx = true;
      events.heavyExplosions += 2;
      events.bridgeCollapsed = (events.bridgeCollapsed ?? 0) + 1;
    }
    return true;
  }

  if (bridge.hp < bridge.maxHp * 0.65 && bridge.state === 'intact') {
    bridge.state = 'damaged';
  }
  return true;
}

/**
 * Infantry Demolition Charge (D, 25 Munitions): blows a bridge span immediately when infantry is on the bank/span.
 */
export function demolishBridgeCharge(
  state: TacticalState,
  unitIds: string[],
  bridgeId: string
): boolean {
  const bridge = state.bridges?.find((b) => b.id === bridgeId);
  if (!bridge || bridge.state === 'destroyed') return false;

  const sapper = unitIds
    .map((id) => state.units.find((u) => u.id === id && u.hp > 0 && !u.dead && u.kind === 'infantry'))
    .find((u): u is TacticalUnit => {
      if (!u) return false;
      const bc = getBridgeCenter(bridge);
      if (Math.hypot(u.x - bc.x, u.y - bc.y) <= 5.5) return true;
      return bridge.bankTiles.some((bt) => Math.hypot(u.x - bt.x, u.y - bt.y) <= 3.5);
    });
  if (!sapper) return false;

  const slotId = sapper.ownerSlotId ?? (sapper.team === 'player' ? 0 : 1);
  if (!canAffordCost(state, sapper.team, 0, 25, 0, slotId)) return false;
  deductCost(state, sapper.team, 0, 25, 0, slotId);
  return damageBridge(state, bridgeId, 650);
}

/**
 * Orders units (Artillery, Tanks, Dive Bombers, Monitors, Infantry) to bombard a bridge span.
 */
export function orderUnitsAttackBridge(
  state: TacticalState,
  unitIds: string[],
  bridgeId: string
): number {
  const bridge = state.bridges?.find((b) => b.id === bridgeId);
  if (!bridge || bridge.state === 'destroyed') return 0;
  let count = 0;
  for (const uid of unitIds) {
    const u = state.units.find((unit) => unit.id === uid && unit.hp > 0 && !unit.dead);
    if (!u) continue;
    u.stance = 'normal';
    u.targetEntityId = null;
    u.repairBridgeId = null;
    u.targetBridgeId = bridgeId;
    u.attackMoveTarget = null;
    u.path = [];
    u.repathCooldown = 0;
    count++;
  }
  return count;
}

/**
 * Orders Infantry/Engineers to move to the nearest riverbank of a destroyed or damaged bridge and rebuild it (12s, 35 Munitions).
 */
export function orderUnitsRepairBridge(
  state: TacticalState,
  unitIds: string[],
  bridgeId: string
): number {
  const bridge = state.bridges?.find((b) => b.id === bridgeId);
  if (!bridge || bridge.state === 'intact') return 0;
  let count = 0;
  for (const uid of unitIds) {
    const u = state.units.find((unit) => unit.id === uid && unit.hp > 0 && !unit.dead && unit.kind === 'infantry');
    if (!u) continue;
    const nearestBank =
      [...bridge.bankTiles].sort(
        (a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y)
      )[0] ?? getBridgeCenter(bridge);
    u.stance = 'normal';
    u.targetEntityId = null;
    u.targetBridgeId = null;
    u.repairBridgeId = bridgeId;
    u.attackMoveTarget = null;
    u.path = findPathForDomain(state, u.x, u.y, nearestBank.x, nearestBank.y, 'land');
    count++;
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: u.x,
      y: u.y,
      text: 'REBUILD BRIDGE',
      color: 0x14b8a6,
      life: 1.0,
      maxLife: 1.0,
    });
  }
  return count;
}

export function triggerTeamGeneralAbility(
  state: TacticalState,
  team: TacticalTeam,
  targetX: number,
  targetY: number
): boolean {
  const cooldown = team === 'player' ? state.playerAbilityCooldown : state.enemyAbilityCooldown;
  if (cooldown > 0) return false;

  const factionId = team === 'player' ? state.config.playerFaction : state.config.enemyFaction;
  const munitionsCost = getGeneralAbilityMunitionsCost(factionId);
  const currentMunitions = team === 'player' ? state.playerMunitions : state.enemyMunitions;
  if (currentMunitions < munitionsCost) return false;

  const fac = FACTIONS[factionId];
  const ab = fac.specialAbility;
  const cdMult = hasFieldUpgrade(state, team, 'fire_control') ? 0.85 : 1.0;

  deductCost(state, team, 0, munitionsCost, 0);
  if (team === 'player') {
    state.playerAbilityCooldown = Math.round(ab.cooldownSec * cdMult);
    state.abilityTargeting = false;
  } else {
    state.enemyAbilityCooldown = Math.round(ab.cooldownSec * cdMult);
  }

  const enemyTeam: TacticalTeam = team === 'player' ? 'enemy' : 'player';

  if (ab.type === 'cipher_reveal') {
    if (team === 'player') {
      state.cipherRevealTimer = 14;
      updateFogOfWar(state);
    } else {
      // Enemy decrypts player movements & focuses last known player centroid
      const pUnits = state.units.filter((u) => u.team === 'player' && u.hp > 0 && !u.dead);
      if (pUnits.length > 0) {
        state.enemyMemory.lastSeenPlayerPos = { x: pUnits[0].x, y: pUnits[0].y };
      }
    }
    state.particles.push({
      id: `pt_${state.nextId++}`,
      x: targetX,
      y: targetY,
      radius: 0.8,
      maxRadius: 10,
      life: 1.2,
      maxLife: 1.2,
      color: team === 'player' ? 0x38bdf8 : 0xef4444,
      isShockwave: true,
    });
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: targetX,
      y: targetY,
      text: team === 'player' ? 'CIPHER RECON' : 'ENEMY RECON!',
      color: team === 'player' ? 0x38bdf8 : 0xef4444,
      life: 1.6,
      maxLife: 1.6,
    });
    return true;
  }

  if (ab.type === 'blitz_charge') {
    if (team === 'player') state.playerBlitzTimer = 12;
    else state.enemyBlitzTimer = 12;
    for (const u of state.units) {
      if (u.team === team) u.suppression = 0;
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
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: targetX,
      y: targetY,
      text: team === 'player' ? 'BLITZ CHARGE!' : 'ENEMY BLITZ!',
      color: 0xf59e0b,
      life: 1.4,
      maxLife: 1.4,
    });
    return true;
  }

  if (ab.type === 'fortify_line') {
    for (const u of state.units) {
      if (u.team === team && u.hp > 0 && !u.dead) {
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
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: targetX,
      y: targetY,
      text: team === 'player' ? 'FORTIFY LINE!' : 'ENEMY FORTIFY!',
      color: 0x38bdf8,
      life: 1.4,
      maxLife: 1.4,
    });
    return true;
  }

  // artillery_barrage or air_strike -> AoE damage + suppression + craters + heavy screen shake
  const radius = ab.type === 'air_strike' ? 4.2 : 4.8;
  const baseDmg = ab.type === 'air_strike' ? 145 : 120;
  const dmg = baseDmg * (hasFieldUpgrade(state, team, 'fire_control') ? 1.15 : 1.0);

  for (const u of state.units) {
    if (u.team === enemyTeam && u.hp > 0 && !u.dead && Math.hypot(u.x - targetX, u.y - targetY) <= radius) {
      const dealt = u.inCover ? dmg * 0.7 : dmg;
      u.hp -= dealt;
      if (u.hp <= 0) u.dead = true;
      if (team === 'player') state.metrics.damageDealt += dealt;
      u.suppression = Math.min(100, u.suppression + 65);
    }
  }
  for (const b of state.buildings) {
    const bc = getBuildingCenter(b);
    const bHalf = BUILDING_BLUEPRINTS[b.kind].footprint * 0.5;
    if (b.team === enemyTeam && b.hp > 0 && Math.hypot(bc.x - targetX, bc.y - targetY) <= radius + bHalf) {
      const dealt = dmg * 1.25;
      b.hp -= dealt;
      if (team === 'player') {
        state.metrics.damageDealt += dealt;
        state.enemyMemory.underAttackPos = bc;
        state.enemyMemory.underAttackTimer = 10;
      }
    }
  }

  state.cameraShake = Math.min(14, state.cameraShake + 11);
  if (team === 'enemy') {
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: targetX,
      y: targetY,
      text: ab.type === 'air_strike' ? 'ENEMY AIR STRIKE!' : 'ENEMY BARRAGE!',
      color: 0xef4444,
      life: 1.8,
      maxLife: 1.8,
    });
  }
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

export function triggerPlayerGeneralAbility(state: TacticalState, targetX: number, targetY: number): boolean {
  return triggerTeamGeneralAbility(state, 'player', targetX, targetY);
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
  const total = state.width * state.height;
  if (state.cipherRevealTimer > 0) {
    state.fog.fill(2);
    state.visibleTileCount = -1; // mark full-scan needed on next non-cipher tick
    state.fogVersion++;
    return;
  }

  // Incremental dirty-list clear: demotes ONLY previously visible tiles (O(visible) instead of O(W*H)!)
  if (state.visibleTileIndices && typeof state.visibleTileCount === 'number' && state.visibleTileCount >= 0) {
    const arr = state.visibleTileIndices;
    const cnt = state.visibleTileCount;
    for (let i = 0; i < cnt; i++) {
      const idx = arr[i];
      if (state.fog[idx] === 2) state.fog[idx] = 1;
    }
    state.visibleTileCount = 0;
  } else {
    for (let i = 0; i < total; i++) {
      if (state.fog[i] === 2) state.fog[i] = 1;
    }
    if (!state.visibleTileIndices) {
      state.visibleTileIndices = new Int32Array(Math.min(total, 16384));
    }
    state.visibleTileCount = 0;
  }

  const visionBonus = state.config.playerVisionBonus ?? 0;
  const opticsBonus = hasFieldUpgrade(state, 'player', 'forward_optics') ? 2 : 0;

  let visArr = state.visibleTileIndices!;
  let visCount = 0;

  const reveal = (cx: number, cy: number, radius: number) => {
    const r = radius + visionBonus;
    const r2 = r * r;
    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(state.width - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(state.height - 1, Math.ceil(cy + r));
    for (let y = minY; y <= maxY; y++) {
      const row = y * state.width;
      const dy = y - cy;
      const dy2 = dy * dy;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy2 <= r2) {
          const idx = row + x;
          if (state.fog[idx] !== 2) {
            state.fog[idx] = 2;
            if (visCount >= visArr.length) {
              const grown = new Int32Array(Math.min(total, visArr.length * 2));
              grown.set(visArr);
              visArr = grown;
              state.visibleTileIndices = visArr;
            }
            visArr[visCount++] = idx;
          }
        }
      }
    }
  };

  for (const u of state.units) {
    if (u.team === 'player' && u.hp > 0 && !u.dead) {
      reveal(u.x, u.y, UNIT_BLUEPRINTS[u.kind].vision + opticsBonus);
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
  state.visibleTileCount = visCount;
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

// Sparse spatial hash grid (cellSize = 8 tiles) for O(N) rebuild & O(1) neighbor queries even on 512x512 maps!
const SPATIAL_CELL_SIZE = 8;
const _spatialMap = new Map<number, TacticalUnit[]>();
const _spatialActiveKeys: number[] = [];
let _spatialCols = 0;
let _spatialRows = 0;

function rebuildSpatialGrid(state: TacticalState): void {
  const cols = Math.ceil(state.width / SPATIAL_CELL_SIZE);
  const rows = Math.ceil(state.height / SPATIAL_CELL_SIZE);
  _spatialCols = cols;
  _spatialRows = rows;

  for (let i = 0; i < _spatialActiveKeys.length; i++) {
    const bucket = _spatialMap.get(_spatialActiveKeys[i]);
    if (bucket) bucket.length = 0;
  }
  _spatialActiveKeys.length = 0;

  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    if (u.hp <= 0 || u.dead) continue;
    const cx = Math.max(0, Math.min(cols - 1, Math.floor(u.x / SPATIAL_CELL_SIZE)));
    const cy = Math.max(0, Math.min(rows - 1, Math.floor(u.y / SPATIAL_CELL_SIZE)));
    const key = cy * cols + cx;
    let bucket = _spatialMap.get(key);
    if (!bucket) {
      bucket = [];
      _spatialMap.set(key, bucket);
    }
    if (bucket.length === 0) {
      _spatialActiveKeys.push(key);
    }
    bucket.push(u);
  }
}

function completeFieldUpgrade(
  state: TacticalState,
  team: TacticalTeam,
  upgradeId: FieldUpgradeId,
  events: TacticalTickEvents
): void {
  const list = team === 'player' ? state.playerUpgrades : state.enemyUpgrades;
  if (!list.includes(upgradeId)) {
    list.push(upgradeId);
  }
  if (team === 'player') {
    events.upgradeComplete = true;
    const hq = state.buildings.find((b) => b.team === 'player' && b.kind === 'hq' && b.hp > 0);
    const pos = hq ? getBuildingCenter(hq) : { x: 6, y: 33 };
    state.floatingCallouts.push({
      id: `fc_${state.nextId++}`,
      x: pos.x,
      y: pos.y,
      text: `UPGRADE: ${FIELD_UPGRADE_BLUEPRINTS[upgradeId].name.en.toUpperCase()}`,
      color: 0x38bdf8,
      life: 2.0,
      maxLife: 2.0,
    });
  }

  if (upgradeId === 'composite_armor') {
    for (const u of state.units) {
      if (u.team !== team || u.hp <= 0 || u.dead) continue;
      if (u.kind === 'medium_tank' || u.kind === 'mechanized') {
        const oldMax = u.maxHp;
        const newMax = Math.round(oldMax * 1.22);
        u.maxHp = newMax;
        u.hp = Math.min(newMax, u.hp + (newMax - oldMax));
      }
    }
  } else if (upgradeId === 'field_fortifications') {
    for (const b of state.buildings) {
      if (b.team !== team || b.hp <= 0) continue;
      const oldMax = b.maxHp;
      const newMax = Math.round(oldMax * 1.35);
      b.maxHp = newMax;
      b.hp = Math.min(newMax, b.hp + (newMax - oldMax));
    }
  } else if (upgradeId === 'forward_optics' && team === 'player') {
    updateFogOfWar(state);
  }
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
    upgradeComplete: false,
    enemyAbilityTriggered: false,
    flankHit: false,
    vpCaptured: [],
    sectorCaptured: [],
    atomicDetonated: false,
    combatIntensity: 0,
  };
  if (state.paused || state.winner || dt <= 0) return events;

  const speed = state.gameSpeed ?? 1;
  const scaledDt = Math.min(0.25, dt * speed);
  const maxSub = 0.05;
  let remaining = scaledDt;

  while (remaining > 1e-6 && !state.winner) {
    const step = remaining > maxSub ? maxSub : remaining;
    remaining -= step;
    stepTacticalSingle(state, step, events);
  }

  return events;
}

function stepTacticalSingle(state: TacticalState, step: number, events: TacticalTickEvents): void {
  state.elapsedSec += step;
  if (state.playerAbilityCooldown > 0) state.playerAbilityCooldown = Math.max(0, state.playerAbilityCooldown - step);
  if (state.enemyAbilityCooldown > 0) state.enemyAbilityCooldown = Math.max(0, state.enemyAbilityCooldown - step);
  if (state.playerBlitzTimer > 0) state.playerBlitzTimer = Math.max(0, state.playerBlitzTimer - step);
  if (state.enemyBlitzTimer > 0) state.enemyBlitzTimer = Math.max(0, state.enemyBlitzTimer - step);
  if (state.cameraShake > 0) state.cameraShake = Math.max(0, state.cameraShake - 24 * step);
  if (state.enemyMemory && state.enemyMemory.underAttackTimer > 0) {
    state.enemyMemory.underAttackTimer = Math.max(0, state.enemyMemory.underAttackTimer - step);
    if (state.enemyMemory.underAttackTimer === 0) {
      state.enemyMemory.underAttackPos = null;
    }
  }

  if (state.cipherRevealTimer > 0) {
    const prev = state.cipherRevealTimer;
    state.cipherRevealTimer = Math.max(0, state.cipherRevealTimer - step);
    if (prev > 0 && state.cipherRevealTimer === 0) {
      updateFogOfWar(state);
    }
  }

  // Advance active Field Doctrine Research per team
  if (state.playerActiveUpgrade) {
    state.playerActiveUpgrade.remainingSec -= step;
    if (state.playerActiveUpgrade.remainingSec <= 0) {
      const doneId = state.playerActiveUpgrade.upgradeId;
      state.playerActiveUpgrade = null;
      completeFieldUpgrade(state, 'player', doneId, events);
    }
  }
  if (state.enemyActiveUpgrade) {
    state.enemyActiveUpgrade.remainingSec -= step;
    if (state.enemyActiveUpgrade.remainingSec <= 0) {
      const doneId = state.enemyActiveUpgrade.upgradeId;
      state.enemyActiveUpgrade = null;
      completeFieldUpgrade(state, 'enemy', doneId, events);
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
          if (strike.team === 'player') {
            state.metrics.damageDealt += dealt;
            if (state.enemyMemory) {
              state.enemyMemory.underAttackPos = bc;
              state.enemyMemory.underAttackTimer = 12;
            }
          }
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
  const pLogisticsMult = hasFieldUpgrade(state, 'player', 'field_logistics') ? 1.18 : 1.0;
  const eLogisticsMult = hasFieldUpgrade(state, 'enemy', 'field_logistics') ? 1.18 : 1.0;
  const pRate = { manpower: 0, munitions: 0, fuel: 0 };
  const eRate = { manpower: 0, munitions: 0, fuel: 0 };

  // Build spatial grid once per sub-step for fast unit targeting & separation
  rebuildSpatialGrid(state);

  // 1. Building construction scaffolding, minimal base trickle, production queues & turrets
  for (const b of state.buildings) {
    if (b.hp <= 0) continue;
    const bp = BUILDING_BLUEPRINTS[b.kind];

    if (b.buildProgress < 1) {
      const prev = b.buildProgress;
      const baseBuildDuration = b.kind === 'bunker' || b.kind === 'supply_depot' ? 4.2 : 5.5;
      const buildSpeedMult = hasFieldUpgrade(state, b.team, 'field_fortifications') ? 1.3 : 1.0;
      b.buildProgress = Math.min(1, b.buildProgress + (step * buildSpeedMult) / baseBuildDuration);
      const hpGain = (b.buildProgress - prev) * b.maxHp * 0.75;
      b.hp = Math.min(b.maxHp, b.hp + hpGain);
      if (b.buildProgress >= 1 && b.team === 'player') {
        events.buildComplete = true;
      }
      continue;
    }

    const motorMult = b.team === 'player' ? pMotorMult : eMotorMult;
    const targetRate = b.team === 'player' ? pRate : eRate;
    const bSlotId = b.ownerSlotId ?? (b.team === 'player' ? 0 : 1);
    const bSlot = bSlotId > 1 ? getSlotRuntime(state, bSlotId) : undefined;
    if (bp.requisitionPerSec) {
      // Supply Depot on/adjacent to a resource_node acts as a Resource Extraction Cache (+7x depot MP vs off-node staging!)
      const nodeMult =
        b.kind === 'supply_depot' && isSupplyDepotOnResourceNode(state, b) ? 7.0 : 1.0;
      const mpGain = bp.requisitionPerSec * nodeMult * motorMult;
      if (bSlot) {
        bSlot.resources.manpower += mpGain * step;
      } else {
        targetRate.manpower += mpGain;
      }
    }
    if (bp.munitionsPerSec) {
      const mGain = bp.munitionsPerSec * motorMult;
      if (bSlot) bSlot.resources.munitions += mGain * step;
      else targetRate.munitions += mGain;
    }
    if (bp.fuelPerSec) {
      const fGain = bp.fuelPerSec * motorMult;
      if (bSlot) bSlot.resources.fuel += fGain * step;
      else targetRate.fuel += fGain;
    }

    if (b.queue.length > 0) {
      const current = b.queue[0];
      current.remainingSec -= step;
      if (current.remainingSec <= 0) {
        b.queue.shift();
        const bc = getBuildingCenter(b);
        const ubp = UNIT_BLUEPRINTS[current.unitKind];
        const uDomain = ubp.domain;
        // HIGH-04: Safe spiral spawn search (naval units spawn into adjacent deep water!)
        const safe = findSafeSpawnPoint(
          state,
          bc.x + (b.team === 'player' ? 1.8 : -1.8),
          bc.y + (b.team === 'player' ? -1.8 : 1.8),
          uDomain === 'air',
          uDomain
        );
        const armorHpMult =
          (current.unitKind === 'medium_tank' || current.unitKind === 'mechanized') &&
          hasFieldUpgrade(state, b.team, 'composite_armor')
            ? 1.22
            : 1.0;
        const unitMaxHp = Math.round(ubp.maxHp * armorHpMult);
        const initFacing = b.team === 'player' ? -Math.PI / 4 : (3 * Math.PI) / 4;
        const newUnit: TacticalUnit = {
          id: `unit_${state.nextId++}`,
          team: b.team,
          ownerSlotId: bSlotId,
          allianceTeam: getEntityAllianceTeam(b),
          factionId: b.factionId,
          kind: current.unitKind,
          x: safe.x,
          y: safe.y,
          hp: unitMaxHp,
          maxHp: unitMaxHp,
          cooldown: 0,
          path: [],
          targetEntityId: null,
          targetBridgeId: null,
          repairBridgeId: null,
          attackMoveTarget: uDomain === 'naval' ? null : { ...b.rallyPoint },
          selected: false,
          facing: initFacing,
          smoothHeading: initFacing,
          vx: 0,
          vy: 0,
          stance: 'normal',
          dead: false,
          repathCooldown: 0,
          suppression: 0,
          xp: 0,
          vetRank: 0,
          inCover: uDomain === 'land' && isTileCover(state, safe.x, safe.y),
          kills: 0,
          controlGroup: null,
          recoilTimer: 0,
          moveBobPhase: 0,
        };
        state.units.push(newUnit);
        if (uDomain !== 'naval') {
          orderUnitsMove(state, [newUnit.id], b.rallyPoint.x, b.rallyPoint.y, true);
        }
        if (b.team === 'player' && bSlotId === 0) events.unitReady = true;
      }
    }

    // Defensive turret fire (HQ & Bunkers) — MED-06 accurate center + HIGH-09 vision check + multi-alliance hostility
    if (bp.attackDamage && bp.attackRange && bp.attackCooldown) {
      b.cooldown = Math.max(0, b.cooldown - step);
      if (b.cooldown <= 0) {
        const bc = getBuildingCenter(b);
        const bAlliance = getEntityAllianceTeam(b);
        const enemyUnit = state.units.find(
          (u) =>
            areEntitiesHostile(b, u) &&
            u.hp > 0 &&
            !u.dead &&
            Math.hypot(u.x - bc.x, u.y - bc.y) <= bp.attackRange! &&
            isEntityVisibleToTeam(state, b.team, u.x, u.y, false, bAlliance)
        );
        if (enemyUnit) {
          b.cooldown = bp.attackCooldown;
          events.firedSfx = true;
          events.firedKinds.push('bunker');
          const bunkerDpsMult =
            b.kind === 'bunker' && hasFieldUpgrade(state, b.team, 'field_fortifications') ? 1.25 : 1.0;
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
            ownerSlotId: bSlotId,
            allianceTeam: bAlliance,
            targetEntityId: enemyUnit.id,
            weaponKind: 'bunker',
            fromX: bc.x,
            fromY: bc.y,
            x: bc.x,
            y: bc.y,
            targetX: enemyUnit.x,
            targetY: enemyUnit.y,
            speed: 15,
            damage: bp.attackDamage * bunkerDpsMult,
            splashRadius: 0.45,
            suppressionAmount: 24,
            color: b.team === 'player' ? 0xfbbf24 : 0xf87171,
          });
        }
      }
    }
  }

  // 1a. Destructible Bridge Repair Ticking (Infantry/Engineers on riverbank rebuild over 12s, 35 Munitions)
  if (state.bridges && state.bridges.length > 0) {
    for (const bridge of state.bridges) {
      if (bridge.state === 'intact') continue;
      // Find alive unsuppressed infantry actively ordered to repair this bridge and standing on either riverbank
      const engineers = state.units.filter((u) => {
        if (u.hp <= 0 || u.dead || u.kind !== 'infantry' || u.suppression >= 60) return false;
        if (u.repairBridgeId !== bridge.id) return false;
        return bridge.bankTiles.some((bt) => Math.hypot(u.x - bt.x, u.y - bt.y) <= 3.2);
      });
      if (engineers.length === 0) continue;

      const lead = engineers[0];
      const leadSlotId = lead.ownerSlotId ?? (lead.team === 'player' ? 0 : 1);
      if (bridge.state === 'destroyed') {
        if (!canAffordCost(state, lead.team, 0, 35, 0, leadSlotId)) continue;
        deductCost(state, lead.team, 0, 35, 0, leadSlotId);
        bridge.state = 'repairing';
        bridge.repairingSlotId = leadSlotId;
        bridge.repairProgress = 0.01;
      } else if (bridge.state === 'damaged') {
        // Free field patching for damaged-but-intact bridges
        bridge.hp = Math.min(bridge.maxHp, bridge.hp + 65 * step * engineers.length);
        if (bridge.hp >= bridge.maxHp) {
          bridge.state = 'intact';
          for (const eng of engineers) eng.repairBridgeId = null;
        }
        continue;
      }

      if (bridge.state === 'repairing') {
        const speedBonus = 1 + Math.min(2, engineers.length - 1) * 0.45;
        bridge.repairProgress = Math.min(1, bridge.repairProgress + (step * speedBonus) / 12);
        if (bridge.repairProgress >= 1) {
          bridge.state = 'intact';
          bridge.hp = bridge.maxHp;
          bridge.repairProgress = 0;
          bridge.repairingSlotId = null;
          const brCode = TILE_TO_CODE.bridge;
          for (const pt of bridge.tiles) {
            const idx = pt.y * state.width + pt.x;
            if (idx >= 0 && idx < state.tiles.length) {
              state.tiles[idx] = 'bridge';
              if (state.tileCodes) state.tileCodes[idx] = brCode;
            }
          }
          for (const eng of engineers) eng.repairBridgeId = null;
          state.walkabilityDirty = true;
          state.terrainVersion = (state.terrainVersion ?? 1) + 1;
          rebuildWalkabilityCache(state);
          const bc = getBridgeCenter(bridge);
          state.floatingCallouts.push({
            id: `fc_${state.nextId++}`,
            x: bc.x,
            y: bc.y,
            text: 'BRIDGE REBUILT!',
            color: 0x10b981,
            life: 2.0,
            maxLife: 2.0,
          });
          events.buildComplete = true;
          events.bridgeRepaired = (events.bridgeRepaired ?? 0) + 1;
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
      if (u.hp <= 0 || u.dead || u.stance === 'retreat' || getUnitDomain(u.kind) === 'air') continue;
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
      const motorMult = sec.owner === 'player' ? pMotorMult * pLogisticsMult : eMotorMult * eLogisticsMult;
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
      if (u.hp <= 0 || u.dead || u.stance === 'retreat' || getUnitDomain(u.kind) === 'air') continue;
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

  // Apply live territory + base resource flow for this tick (and sync primary slots 0 & 1)
  state.playerIncome = pRate;
  state.enemyIncome = eRate;
  state.playerRequisition += pRate.manpower * step;
  state.playerMunitions += pRate.munitions * step;
  state.playerFuel += pRate.fuel * step;
  state.enemyRequisition += eRate.manpower * step;
  state.enemyMunitions += eRate.munitions * step;
  state.enemyFuel += eRate.fuel * step;
  if (state.slots && state.slots.length >= 2) {
    state.slots[0].resources.manpower = state.playerRequisition;
    state.slots[0].resources.munitions = state.playerMunitions;
    state.slots[0].resources.fuel = state.playerFuel;
    state.slots[0].income = { ...pRate };
    state.slots[1].resources.manpower = state.enemyRequisition;
    state.slots[1].resources.munitions = state.enemyMunitions;
    state.slots[1].resources.fuel = state.enemyFuel;
    state.slots[1].income = { ...eRate };
  }

  // CoH Deliberate Pacing: -40% VP ticket bleed rate for dramatic tactical comebacks
  state.vpBleedRatePlayer = 0;
  state.vpBleedRateEnemy = 0;
  if (state.victoryMode === 'victory_tower') {
    const diff = playerVPs - enemyVPs;
    const absDiff = Math.abs(diff);
    const bleedRate = absDiff === 0 ? 0 : absDiff === 1 ? 1.2 : absDiff === 2 ? 2.5 : 4.5;
    if (diff > 0) {
      state.vpBleedRateEnemy = bleedRate;
      state.enemyTickets = Math.max(0, state.enemyTickets - bleedRate * step);
    } else if (diff < 0) {
      state.vpBleedRatePlayer = bleedRate;
      state.playerTickets = Math.max(0, state.playerTickets - bleedRate * step);
    }
  } else if (state.victoryMode === 'legacy_hybrid') {
    if (playerVPs > enemyVPs) {
      const bleedRate = (playerVPs - enemyVPs) * 1.45;
      state.vpBleedRateEnemy = bleedRate;
      state.enemyTickets = Math.max(0, state.enemyTickets - bleedRate * step);
    } else if (enemyVPs > playerVPs) {
      const bleedRate = (enemyVPs - playerVPs) * 1.45;
      state.vpBleedRatePlayer = bleedRate;
      state.playerTickets = Math.max(0, state.playerTickets - bleedRate * step);
    }
  }

  // 3. Unit cover, HQ/Depot auto-heal, suppression decay, targeting, movement & combat
  let activeEngagements = 0;
  for (const u of state.units) {
    if (u.hp <= 0 || u.dead) continue;
    const bp = UNIT_BLUEPRINTS[u.kind];
    const uDomain = bp.domain;
    const isAir = uDomain === 'air';
    const uAlliance = getEntityAllianceTeam(u);
    const effectiveRange = getUnitEffectiveRange(state, u.team, u.kind);
    u.cooldown = Math.max(0, u.cooldown - step);
    u.recoilTimer = Math.max(0, u.recoilTimer - step);
    if (u.repathCooldown && u.repathCooldown > 0) {
      u.repathCooldown = Math.max(0, u.repathCooldown - step);
    }

    // Smooth visual heading damping (prevents snappy/jittery turns)
    if (typeof u.smoothHeading !== 'number') {
      u.smoothHeading = u.facing;
    } else {
      const diffA = normalizeAngle(u.facing - u.smoothHeading);
      u.smoothHeading = normalizeAngle(u.smoothHeading + diffA * Math.min(1, step * 9));
    }

    // Cover & suppression decay (ground units only)
    u.inCover = uDomain === 'land' && isTileCover(state, u.x, u.y);
    if (u.suppression > 0) {
      u.suppression = Math.max(0, u.suppression - 18 * step);
    }

    // Auto-heal near friendly completed HQ, Supply Depot, or Naval Pier (for ships)
    let nearHealBase = false;
    for (const b of state.buildings) {
      if (areEntitiesHostile(b, u) || b.hp <= 0 || b.buildProgress < 1) continue;
      if (uDomain === 'naval') {
        if (b.kind !== 'naval_pier') continue;
      } else if (b.kind !== 'hq' && b.kind !== 'supply_depot') {
        continue;
      }
      const bc = getBuildingCenter(b);
      const healRadius = b.kind === 'hq' ? 4.2 : b.kind === 'naval_pier' ? 4.8 : 2.8;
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
    const infWeaponsRofMult =
      (u.kind === 'infantry' || u.kind === 'anti_tank') && hasFieldUpgrade(state, u.team, 'infantry_weapons')
        ? 0.8
        : 1.0;
    const suppressionRofMult = (isSuppressed ? 1.43 : 1.0) * infWeaponsRofMult;

    // Terrain speed modifiers (river_ford slows ground units, roads/bridges boost)
    const curGx = Math.max(0, Math.min(state.width - 1, Math.round(u.x)));
    const curGy = Math.max(0, Math.min(state.height - 1, Math.round(u.y)));
    const curTile = state.tiles[curGy * state.width + curGx];
    const terrainSpeedMult = isAir || uDomain === 'naval'
      ? 1.0
      : curTile === 'river_ford'
        ? 0.72
        : curTile === 'road' || curTile === 'bridge'
          ? 1.12
          : 1.0;

    const vetDmgMult = 1 + u.vetRank * 0.1;
    const teamBlitzActive = u.team === 'player' ? state.playerBlitzTimer > 0 : state.enemyBlitzTimer > 0;
    const fireControlMult =
      (u.kind === 'artillery' ||
        u.kind === 'air_recon' ||
        u.kind === 'dive_bomber' ||
        u.kind === 'monitor') &&
      hasFieldUpgrade(state, u.team, 'fire_control')
        ? 1.22
        : 1.0;
    const retreatSpeedMult = u.stance === 'retreat' ? 1.35 : 1.0;
    const speedMult =
      (teamBlitzActive ? 1.45 : 1.0) *
      suppressionSpeedMult *
      terrainSpeedMult *
      retreatSpeedMult;
    const atkMult =
      (u.team === 'player' ? state.config.playerAttackMult : state.config.enemyAttackMult) *
      (teamBlitzActive ? 1.3 : 1.0) *
      vetDmgMult *
      fireControlMult;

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

    // Keep Guard anchor synchronized with guarded friendly unit/building
    if (u.stance === 'guard') {
      if (u.guardEntityId) {
        const gUnit = state.units.find((e) => e.id === u.guardEntityId && e.hp > 0 && !e.dead);
        if (gUnit) {
          u.guardAnchor = { x: gUnit.x, y: gUnit.y };
        } else {
          const gBld = state.buildings.find((b) => b.id === u.guardEntityId && b.hp > 0);
          if (gBld) {
            u.guardAnchor = getBuildingCenter(gBld);
          } else {
            u.guardEntityId = null;
          }
        }
      }
      if (u.guardAnchor && Math.hypot(u.x - u.guardAnchor.x, u.y - u.guardAnchor.y) > 5.8) {
        u.targetEntityId = null;
        u.attackMoveTarget = { ...u.guardAnchor };
        if (u.path.length === 0) {
          u.path = findPathForDomain(state, u.x, u.y, u.guardAnchor.x, u.guardAnchor.y, uDomain);
        }
      }
    }

    // Acquire or validate target (unit, building, or destructible bridge!)
    let targetPos: Point2D | null = null;
    let targetKind: 'unit' | 'building' | 'bridge' | null = null;
    let targetBuildingExtraRange = 0;

    if (u.targetBridgeId) {
      const tBridge = state.bridges?.find((br) => br.id === u.targetBridgeId && br.state !== 'destroyed');
      if (tBridge) {
        targetPos = getBridgeCenter(tBridge);
        targetKind = 'bridge';
        targetBuildingExtraRange = 1.6;
      } else {
        u.targetBridgeId = null;
      }
    }

    if (!targetPos && u.targetEntityId) {
      const tu = state.units.find((e) => e.id === u.targetEntityId && e.hp > 0 && !e.dead);
      if (tu && areEntitiesHostile(u, tu)) {
        const dist = Math.hypot(tu.x - u.x, tu.y - u.y);
        const visible = isEntityVisibleToTeam(state, u.team, tu.x, tu.y, false, uAlliance);
        const outOfHoldRange = u.stance === 'hold' && dist > effectiveRange;
        const outOfGuardRange =
          u.stance === 'guard' &&
          u.guardAnchor !== null &&
          u.guardAnchor !== undefined &&
          Math.hypot(tu.x - u.guardAnchor.x, tu.y - u.guardAnchor.y) > effectiveRange + 4.5;
        const outOfLeash = u.attackMoveTarget !== null && dist > effectiveRange + 4.5;
        if (!visible || outOfHoldRange || outOfGuardRange || outOfLeash) {
          u.targetEntityId = null;
        } else {
          targetPos = { x: tu.x, y: tu.y };
          targetKind = 'unit';
        }
      } else {
        const tb = state.buildings.find((e) => e.id === u.targetEntityId && e.hp > 0);
        if (tb && areEntitiesHostile(u, tb)) {
          const bc = getBuildingCenter(tb);
          const bHalf = BUILDING_BLUEPRINTS[tb.kind].footprint * 0.5;
          const dist = Math.hypot(bc.x - u.x, bc.y - u.y);
          const outOfHoldRange = u.stance === 'hold' && dist > effectiveRange + bHalf;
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

    // Auto-acquire nearby VISIBLE hostile entity via sparse spatial hash grid (threat-weighted scoring!)
    if (
      !targetPos &&
      !u.repairBridgeId &&
      (u.path.length === 0 ||
        u.attackMoveTarget !== null ||
        u.stance === 'hold' ||
        u.stance === 'patrol' ||
        u.stance === 'guard')
    ) {
      const scanRadius = u.stance === 'hold' ? effectiveRange : effectiveRange + 2.5;
      let bestScore = Infinity;
      let bestId: string | null = null;
      let bestP: Point2D | null = null;
      let bestK: 'unit' | 'building' | null = null;
      let bestExtra = 0;

      const minCx = Math.max(0, Math.floor((u.x - scanRadius) / SPATIAL_CELL_SIZE));
      const maxCx = Math.min(_spatialCols - 1, Math.floor((u.x + scanRadius) / SPATIAL_CELL_SIZE));
      const minCy = Math.max(0, Math.floor((u.y - scanRadius) / SPATIAL_CELL_SIZE));
      const maxCy = Math.min(_spatialRows - 1, Math.floor((u.y + scanRadius) / SPATIAL_CELL_SIZE));

      for (let cy = minCy; cy <= maxCy; cy++) {
        for (let cx = minCx; cx <= maxCx; cx++) {
          const bucket = _spatialMap.get(cy * _spatialCols + cx);
          if (!bucket || bucket.length === 0) continue;
          for (let bi = 0; bi < bucket.length; bi++) {
            const other = bucket[bi];
            if (!areEntitiesHostile(u, other) || other.hp <= 0 || other.dead) continue;
            const d = Math.hypot(other.x - u.x, other.y - u.y);
            if (d >= scanRadius) continue;
            if (
              u.stance === 'guard' &&
              u.guardAnchor &&
              Math.hypot(other.x - u.guardAnchor.x, other.y - u.guardAnchor.y) > effectiveRange + 4.5
            ) {
              continue;
            }
            if (!isEntityVisibleToTeam(state, u.team, other.x, other.y, false, uAlliance)) continue;

            const obp = UNIT_BLUEPRINTS[other.kind];
            const counterBonus =
              bp.bonusVs && (bp.bonusVs === obp.armorClass || (bp.bonusVs === 'air' && obp.domain === 'air'))
                ? -1.8
                : 0;
            const woundedBonus = other.hp / other.maxHp < 0.4 ? -0.6 : 0;
            const score = d + counterBonus + woundedBonus;
            if (score < bestScore) {
              bestScore = score;
              bestId = other.id;
              bestP = { x: other.x, y: other.y };
              bestK = 'unit';
              bestExtra = 0;
            }
          }
        }
      }

      if (!bestId) {
        let bestBldDist = scanRadius;
        for (const b of state.buildings) {
          if (!areEntitiesHostile(u, b) || b.hp <= 0) continue;
          const bc = getBuildingCenter(b);
          const bHalf = BUILDING_BLUEPRINTS[b.kind].footprint * 0.5;
          const d = Math.hypot(bc.x - u.x, bc.y - u.y) - bHalf;
          if (d < bestBldDist && isEntityVisibleToTeam(state, u.team, bc.x, bc.y, true, uAlliance)) {
            bestBldDist = d;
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
    if (targetPos && Math.hypot(targetPos.x - u.x, targetPos.y - u.y) <= effectiveRange + targetBuildingExtraRange) {
      activeEngagements++;
      if (u.cooldown <= 0) {
        u.facing = Math.atan2(targetPos.y - u.y, targetPos.x - u.x);
        u.cooldown = bp.fireCooldown * suppressionRofMult;
        u.recoilTimer =
          u.kind === 'medium_tank' || u.kind === 'artillery' || u.kind === 'monitor' ? 0.2 : 0.1;
        events.firedSfx = true;
        events.firedKinds.push(u.kind);

        const baseSupp =
          u.kind === 'mechanized' || u.kind === 'gunboat'
            ? 24
            : u.kind === 'artillery' || u.kind === 'monitor' || u.kind === 'dive_bomber'
              ? 36
              : u.kind === 'medium_tank'
                ? 20
                : u.kind === 'infantry'
                  ? 10
                  : 8;
        const suppAmt =
          (u.kind === 'infantry' || u.kind === 'anti_tank') && hasFieldUpgrade(state, u.team, 'infantry_weapons')
            ? Math.round(baseSupp * 1.25)
            : baseSupp;

        state.muzzleFlashes.push({
          id: `mf_${state.nextId++}`,
          x: u.x,
          y: u.y,
          angle: u.facing,
          life: u.kind === 'medium_tank' || u.kind === 'artillery' || u.kind === 'monitor' ? 0.16 : 0.1,
          maxLife: u.kind === 'medium_tank' || u.kind === 'artillery' || u.kind === 'monitor' ? 0.16 : 0.1,
          size: u.kind === 'artillery' || u.kind === 'monitor' ? 1.5 : u.kind === 'medium_tank' ? 1.3 : 0.85,
        });

        const isHeavyShell = u.kind === 'artillery' || u.kind === 'monitor' || u.kind === 'dive_bomber';
        state.projectiles.push({
          id: `proj_${state.nextId++}`,
          team: u.team,
          ownerSlotId: u.ownerSlotId,
          allianceTeam: uAlliance,
          sourceUnitId: u.id,
          targetEntityId: targetKind === 'bridge' ? undefined : (u.targetEntityId ?? undefined),
          targetBridgeId: targetKind === 'bridge' ? u.targetBridgeId : undefined,
          weaponKind: u.kind,
          fromX: u.x,
          fromY: u.y,
          x: u.x,
          y: u.y,
          targetX: targetPos.x,
          targetY: targetPos.y,
          speed: u.kind === 'artillery' || u.kind === 'monitor' ? 9.5 : 16,
          damage: bp.damage * atkMult,
          splashRadius: bp.splashRadius ?? 0.5,
          suppressionAmount: suppAmt,
          bonusVs: bp.bonusVs,
          color: isHeavyShell ? 0xf97316 : u.team === 'player' ? 0xfef08a : 0xfca5a5,
          isArcing: u.kind === 'artillery' || u.kind === 'monitor',
        });
      }
      continue;
    }

    // Hold Position units NEVER move/chase
    if (u.stance === 'hold') {
      continue;
    }

    // Patrol leg looping when clear of targets
    if (!targetPos && u.stance === 'patrol' && u.patrolOrigin && u.patrolTarget && u.path.length === 0) {
      const activeDest = u.patrolLeg === 'to_origin' ? u.patrolOrigin : u.patrolTarget;
      const distToLeg = Math.hypot(activeDest.x - u.x, activeDest.y - u.y);
      if (distToLeg <= 1.4) {
        u.patrolLeg = u.patrolLeg === 'to_origin' ? 'to_target' : 'to_origin';
      }
      const nextDest = u.patrolLeg === 'to_origin' ? u.patrolOrigin : u.patrolTarget;
      u.attackMoveTarget = { ...nextDest };
      u.path = findPathForDomain(state, u.x, u.y, nextDest.x, nextDest.y, uDomain);
    } else if (!targetPos && u.stance === 'guard' && u.guardAnchor && u.path.length === 0) {
      const distToAnchor = Math.hypot(u.guardAnchor.x - u.x, u.guardAnchor.y - u.y);
      if (distToAnchor > 2.2) {
        u.attackMoveTarget = { ...u.guardAnchor };
        u.path = findPathForDomain(state, u.x, u.y, u.guardAnchor.x, u.guardAnchor.y, uDomain);
      }
    } else if (!targetPos && u.attackMoveTarget && u.path.length === 0) {
      const distToGoal = Math.hypot(u.attackMoveTarget.x - u.x, u.attackMoveTarget.y - u.y);
      if (distToGoal > 1.2) {
        u.path = findPathForDomain(state, u.x, u.y, u.attackMoveTarget.x, u.attackMoveTarget.y, uDomain);
      } else {
        u.attackMoveTarget = null;
      }
    }

    // HIGH-02: Chasing target respects terrain/building/water walkability via Hierarchical A*
    if (targetPos && targetKind) {
      if (isAir) {
        const dx = targetPos.x - u.x;
        const dy = targetPos.y - u.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.1) {
          const moveDist = Math.min(dist, bp.speed * speedMult * step);
          u.vx = (dx / dist) * (moveDist / step);
          u.vy = (dy / dist) * (moveDist / step);
          u.x += (dx / dist) * moveDist;
          u.y += (dy / dist) * moveDist;
          u.facing = Math.atan2(dy, dx);
          u.moveBobPhase += step * 11;
        }
        continue;
      }

      if (u.path.length === 0 || !u.repathCooldown || u.repathCooldown <= 0) {
        u.path = findPathForDomain(state, u.x, u.y, targetPos.x, targetPos.y, uDomain);
        u.repathCooldown = 0.75;
      }
    }

    // Follow path waypoints (with domain-aware walkability safety check & incremental coarse-waypoint refinement)
    if (u.path.length > 0) {
      const next = u.path[0];
      const dx = next.x - u.x;
      const dy = next.y - u.y;
      const dist = Math.hypot(dx, dy);

      // If next waypoint is a distant coarse macro anchor (> 20 tiles away), refine locally with exact A*
      if (!isAir && dist > 20 && (!u.repathCooldown || u.repathCooldown <= 0)) {
        const finalGoal = u.path[u.path.length - 1];
        u.path = findPathForDomain(state, u.x, u.y, finalGoal.x, finalGoal.y, uDomain);
        u.repathCooldown = 0.8;
        continue;
      }

      const moveDist = bp.speed * speedMult * step;
      const nx = dist <= moveDist ? next.x : u.x + (dx / dist) * moveDist;
      const ny = dist <= moveDist ? next.y : u.y + (dy / dist) * moveDist;

      if (!isAir && !isTileNavigableForDomain(state, Math.floor(nx), Math.floor(ny), uDomain)) {
        const finalGoal = u.path[u.path.length - 1];
        u.path = findPathForDomain(state, u.x, u.y, finalGoal.x, finalGoal.y, uDomain);
        u.repathCooldown = 0.5;
      } else {
        const prevX = u.x;
        const prevY = u.y;
        u.x = nx;
        u.y = ny;
        u.vx = (u.x - prevX) / Math.max(0.001, step);
        u.vy = (u.y - prevY) / Math.max(0.001, step);
        if (dist <= moveDist) {
          u.path.shift();
        }
        if (dist > 0.01) {
          u.facing = Math.atan2(dy, dx);
        }
        u.moveBobPhase += step * 9.5;

        // Subtle tank/mechanized tread tracks
        if (
          (u.kind === 'medium_tank' || u.kind === 'mechanized') &&
          Math.hypot(u.x - prevX, u.y - prevY) > 0.01 &&
          Math.floor(u.moveBobPhase) !== Math.floor(u.moveBobPhase - step * 9.5)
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
    } else {
      u.vx = 0;
      u.vy = 0;
    }
  }

  // MED-01 + M5: Sparse spatial-hash soft unit separation steering (O(N) local neighbor lookup)
  rebuildSpatialGrid(state);
  const minSep = 0.72;
  const sepStrength = 1.65;
  for (let i = 0; i < state.units.length; i++) {
    const a = state.units[i];
    if (a.hp <= 0 || a.dead) continue;
    const aDom = getUnitDomain(a.kind);
    let pushX = 0;
    let pushY = 0;

    const acx = Math.max(0, Math.min(_spatialCols - 1, Math.floor(a.x / SPATIAL_CELL_SIZE)));
    const acy = Math.max(0, Math.min(_spatialRows - 1, Math.floor(a.y / SPATIAL_CELL_SIZE)));
    const minCx = Math.max(0, acx - 1);
    const maxCx = Math.min(_spatialCols - 1, acx + 1);
    const minCy = Math.max(0, acy - 1);
    const maxCy = Math.min(_spatialRows - 1, acy + 1);

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = _spatialMap.get(cy * _spatialCols + cx);
        if (!bucket || bucket.length === 0) continue;
        for (let bi = 0; bi < bucket.length; bi++) {
          const b = bucket[bi];
          if (a === b || b.hp <= 0 || b.dead) continue;
          if (aDom !== getUnitDomain(b.kind)) continue;

          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < minSep) {
            if (dist < 0.001) {
              const angle = (i * 2.39996) % (Math.PI * 2);
              pushX += Math.cos(angle) * minSep;
              pushY += Math.sin(angle) * minSep;
            } else {
              const factor = (minSep - dist) / minSep;
              pushX += (dx / dist) * factor;
              pushY += (dy / dist) * factor;
            }
          }
        }
      }
    }

    if (pushX !== 0 || pushY !== 0) {
      const mag = Math.hypot(pushX, pushY);
      const disp = Math.min(0.45, mag * sepStrength * step);
      const nx = Math.max(1, Math.min(state.width - 2, a.x + (pushX / mag) * disp));
      const ny = Math.max(1, Math.min(state.height - 2, a.y + (pushY / mag) * disp));
      if (aDom === 'air' || isTileNavigableForDomain(state, Math.floor(nx), Math.floor(ny), aDom)) {
        a.x = nx;
        a.y = ny;
      }
    }
  }

  // 4. Advance projectiles & resolve hits (cover, flank armor, suppression, naval/air/bridge bonuses, XP, craters)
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

      // Bridge direct / splash impact resolution!
      if (state.bridges && state.bridges.length > 0) {
        if (p.targetBridgeId) {
          const bridgeMult =
            p.bonusVs === 'bridge' || p.weaponKind === 'dive_bomber' || p.weaponKind === 'monitor'
              ? 1.6
              : p.weaponKind === 'artillery' || p.weaponKind === 'medium_tank'
                ? 1.35
                : 0.75;
          damageBridge(state, p.targetBridgeId, p.damage * bridgeMult, events);
        } else if (isAreaSplash) {
          for (const br of state.bridges) {
            if (br.state === 'destroyed') continue;
            const bc = getBridgeCenter(br);
            if (Math.hypot(bc.x - p.targetX, bc.y - p.targetY) <= splash + 2.0) {
              const bridgeMult = p.bonusVs === 'bridge' ? 1.4 : 0.8;
              damageBridge(state, br.id, p.damage * bridgeMult, events);
            }
          }
        }
      }

      // MED-06: Single-target weapons hit at most ONE target (prevents rifle splash double-dip)
      let hitUnits: TacticalUnit[] = [];
      if (isAreaSplash) {
        hitUnits = state.units.filter(
          (u) =>
            areEntitiesHostile(p, u) &&
            u.hp > 0 &&
            !u.dead &&
            Math.hypot(u.x - p.targetX, u.y - p.targetY) <= splash
        );
      } else {
        let singleTarget: TacticalUnit | undefined;
        if (p.targetEntityId) {
          const explicit = state.units.find(
            (u) => u.id === p.targetEntityId && areEntitiesHostile(p, u) && u.hp > 0 && !u.dead
          );
          if (explicit && Math.hypot(explicit.x - p.targetX, explicit.y - p.targetY) <= 1.2) {
            singleTarget = explicit;
          }
        }
        if (!singleTarget && !p.targetBridgeId) {
          let bestD = 0.9;
          for (const u of state.units) {
            if (!areEntitiesHostile(p, u) || u.hp <= 0 || u.dead) continue;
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
        let bonus = 1.0;
        if (p.bonusVs === 'air' && ubp.domain === 'air') {
          bonus = 1.8; // Fighter Interceptor +80% vs Aircraft!
        } else if (p.weaponKind === 'dive_bomber' && ubp.armorClass === 'heavy') {
          bonus = 1.6; // Dive Bomber +60% vs Heavy Armor!
        } else if (p.bonusVs && p.bonusVs === ubp.armorClass) {
          bonus = 1.5;
        }
        const coverMult = u.inCover ? 0.7 : 1.0;
        const retreatDmgMult = u.stance === 'retreat' ? 0.65 : 1.0;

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
      if (!p.targetBridgeId && (isAreaSplash || hitUnits.length === 0)) {
        for (const b of state.buildings) {
          if (!areEntitiesHostile(p, b) || b.hp <= 0) continue;
          const bc = getBuildingCenter(b);
          const bHalf = BUILDING_BLUEPRINTS[b.kind].footprint * 0.5;
          if (Math.hypot(bc.x - p.targetX, bc.y - p.targetY) <= splash + bHalf) {
            const bonus =
              p.bonusVs === 'building' || p.bonusVs === 'bridge' || p.weaponKind === 'dive_bomber'
                ? 1.5
                : 1.0;
            const dealt = (p.damage * bonus) / Math.max(0.5, defMult);
            const prevHp = b.hp;
            b.hp -= dealt;
            if (p.team === 'player') {
              state.metrics.damageDealt += dealt;
              if (b.team === 'enemy' && state.enemyMemory) {
                state.enemyMemory.underAttackPos = bc;
                state.enemyMemory.underAttackTimer = 10;
              }
            }
            if (shooter && shooter.hp > 0 && !shooter.dead) {
              const razed = prevHp > 0 && b.hp <= 0;
              const promoted = awardUnitXp(state, shooter, dealt * 0.35 + (razed ? 90 : 0));
              if (promoted && shooter.team === 'player') events.vetUp = true;
            }
            if (!isAreaSplash) break;
          }
        }
      }

      const isHeavyBlast =
        p.splashRadius >= 1.2 ||
        p.weaponKind === 'medium_tank' ||
        p.weaponKind === 'artillery' ||
        p.weaponKind === 'monitor' ||
        p.weaponKind === 'dive_bomber';
      if (isHeavyBlast) {
        events.explosionSfx = true;
        events.heavyExplosions++;
        addScorchDecal(state, p.targetX, p.targetY, p.weaponKind === 'artillery' || p.weaponKind === 'monitor' ? 1.2 : 0.8);
        state.cameraShake = Math.min(10, state.cameraShake + (p.weaponKind === 'artillery' || p.weaponKind === 'monitor' ? 4.2 : 2.2));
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
    if (deadBuildings.length > 0) {
      state.walkabilityDirty = true;
    }
  }

  // In-place compaction of particles, muzzle flashes, floating callouts, tread tracks (zero extra GC arrays)
  let writeIdx = 0;
  for (let i = 0; i < state.particles.length; i++) {
    const pt = state.particles[i];
    pt.life -= step;
    if (pt.life > 0) {
      pt.radius = pt.maxRadius * (1 - pt.life / pt.maxLife);
      state.particles[writeIdx++] = pt;
    }
  }
  state.particles.length = writeIdx;

  writeIdx = 0;
  for (let i = 0; i < state.muzzleFlashes.length; i++) {
    const mf = state.muzzleFlashes[i];
    mf.life -= step;
    if (mf.life > 0) state.muzzleFlashes[writeIdx++] = mf;
  }
  state.muzzleFlashes.length = writeIdx;

  writeIdx = 0;
  for (let i = 0; i < state.floatingCallouts.length; i++) {
    const fc = state.floatingCallouts[i];
    fc.life -= step;
    if (fc.life > 0) state.floatingCallouts[writeIdx++] = fc;
  }
  state.floatingCallouts.length = writeIdx;

  writeIdx = 0;
  for (let i = 0; i < state.treadTracks.length; i++) {
    const tr = state.treadTracks[i];
    tr.alpha -= step * 0.04;
    if (tr.alpha > 0.02) state.treadTracks[writeIdx++] = tr;
  }
  state.treadTracks.length = writeIdx;

  // HIGH-09: Update Fog of War every 0.2s (uses incremental dirty-list O(visible)!)
  state.fogUpdateAccum += step;
  if (state.fogUpdateAccum >= 0.2) {
    state.fogUpdateAccum -= 0.2;
    updateFogOfWar(state);
  }

  // 6. Run Zero-Cheat Tactical AI — staggered across active AI slots (max 1 AI slot thinks per tick slice!)
  const aiInterval =
    state.config.aiDifficulty === 'recruit'
      ? 3.0
      : state.config.aiDifficulty === 'marshal'
        ? 0.9
        : 1.5;
  if (!state.enemyMemory) {
    state.enemyMemory = {
      lastSeenPlayerPos: null,
      observedPlayerKinds: createEmptyObservedKinds(),
      underAttackPos: null,
      underAttackTimer: 0,
      scoutCursor: 0,
      nextThinkSec: aiInterval,
    };
  }

  if (state.slots && state.slots.length > 2) {
    // Staggered round-robin across slots 1..N-1 (max 1 AI slot executes per simulation step!)
    const aiSlots = state.slots.filter((s) => !s.isHuman && !s.eliminated);
    if (aiSlots.length > 0) {
      const idx = (state.aiSlotCursor ?? 0) % aiSlots.length;
      const chosenSlot = aiSlots[idx];
      if (state.elapsedSec >= chosenSlot.aiMemory.nextThinkSec) {
        const slotCadence =
          chosenSlot.aiDifficulty === 'recruit' ? 3.0 : chosenSlot.aiDifficulty === 'marshal' ? 0.9 : 1.5;
        chosenSlot.aiMemory.nextThinkSec = state.elapsedSec + slotCadence;
        state.aiSlotCursor = (idx + 1) % aiSlots.length;
        const prevEnemyCd = state.enemyAbilityCooldown;
        if (chosenSlot.slotId === 1) {
          runTacticalAI(state);
        } else {
          runTacticalSlotAI(state, chosenSlot);
        }
        if (state.enemyAbilityCooldown > prevEnemyCd) {
          events.enemyAbilityTriggered = true;
        }
      }
    }
  } else if (state.elapsedSec >= state.enemyMemory.nextThinkSec) {
    state.enemyMemory.nextThinkSec = state.elapsedSec + aiInterval;
    const prevEnemyCd = state.enemyAbilityCooldown;
    runTacticalAI(state);
    if (state.enemyAbilityCooldown > prevEnemyCd) {
      events.enemyAbilityTriggered = true;
    }
  }

  // Update per-slot elimination status for 2..8 player games
  if (state.slots && state.slots.length > 0) {
    for (const sl of state.slots) {
      if (sl.eliminated) continue;
      const hasBld = state.buildings.some(
        (b) => (b.ownerSlotId ?? (b.team === 'player' ? 0 : 1)) === sl.slotId && b.hp > 0
      );
      const hasUnit = state.units.some(
        (u) => (u.ownerSlotId ?? (u.team === 'player' ? 0 : 1)) === sl.slotId && u.hp > 0 && !u.dead
      );
      if (!hasBld && !hasUnit) {
        sl.eliminated = true;
      }
    }
  }

  // 7. Victory / Defeat checks per state.victoryMode (supports 1v1, 2v2..4v4 Teams & 8-Player FFA!)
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
      if (state.enemyTickets <= 0 || enemyWiped) {
        state.winner = 'player';
        state.winnerAllianceTeam = state.slots?.[0]?.allianceTeam ?? 1;
      } else if (state.playerTickets <= 0 || playerWiped) {
        state.winner = 'enemy';
      }
      break;
    }
    case 'annihilation': {
      if (enemyWiped) {
        state.winner = 'player';
        state.winnerAllianceTeam = state.slots?.[0]?.allianceTeam ?? 1;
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

  events.combatIntensity = Math.max(
    events.combatIntensity,
    Math.min(1, (activeEngagements + state.projectiles.length * 0.4) / 8)
  );
}

export function summarizeSurvivingForce(state: TacticalState, team: TacticalTeam) {
  const counts = { infantry: 0, armor: 0, artillery: 0, airSupport: 0 };
  for (const u of state.units) {
    if (u.team !== team || u.hp <= 0 || u.dead) continue;
    if (u.kind === 'infantry' || u.kind === 'anti_tank') counts.infantry++;
    else if (u.kind === 'medium_tank' || u.kind === 'mechanized') counts.armor++;
    else if (u.kind === 'artillery' || u.kind === 'monitor') counts.artillery++;
    else if (u.kind === 'air_recon' || u.kind === 'fighter' || u.kind === 'dive_bomber') counts.airSupport++;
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
