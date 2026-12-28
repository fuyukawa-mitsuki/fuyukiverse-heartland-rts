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

export function isTileCover(state: TacticalState, x: number, y: number): boolean {
  const gx = Math.max(0, Math.min(state.width - 1, Math.round(x)));
  const gy = Math.max(0, Math.min(state.height - 1, Math.round(y)));
  const tile = state.tiles[gy * state.width + gx];
  return tile === 'forest' || tile === 'ruins';
}

export function isTileWalkable(state: TacticalState, gx: number, gy: number): boolean {
  if (gx < 0 || gx >= state.width || gy < 0 || gy >= state.height) return false;
  const tile = state.tiles[gy * state.width + gx];
  if (tile === 'rock' || tile === 'water') return false;
  for (const b of state.buildings) {
    const fp = BUILDING_BLUEPRINTS[b.kind].footprint;
    if (gx >= b.gx && gx < b.gx + fp && gy >= b.gy && gy < b.gy + fp) {
      return false;
    }
  }
  return true;
}

export function canPlaceBuilding(
  state: TacticalState,
  team: TacticalTeam,
  kind: BuildingKind,
  gx: number,
  gy: number
): boolean {
  const bp = BUILDING_BLUEPRINTS[kind];
  const req = team === 'player' ? state.playerRequisition : state.enemyRequisition;
  if (req < bp.cost) return false;

  for (let dy = 0; dy < bp.footprint; dy++) {
    for (let dx = 0; dx < bp.footprint; dx++) {
      const tx = gx + dx;
      const ty = gy + dy;
      if (tx < 1 || tx >= state.width - 1 || ty < 1 || ty >= state.height - 1) return false;
      const tile = state.tiles[ty * state.width + tx];
      if (tile === 'rock' || tile === 'water') return false;
      if (!isTileWalkable(state, tx, ty)) return false;
    }
  }

  // Must be within 14 tiles of an existing friendly building
  const hasNearbyFriendly = state.buildings.some(
    (b) => b.team === team && Math.hypot(b.gx - gx, b.gy - gy) <= 14
  );
  return hasNearbyFriendly;
}

function awardUnitXp(state: TacticalState, unit: TacticalUnit, amount: number): boolean {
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
  const map = generateIsometricMap(config.biome, config.seed);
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
      rallyPoint: { x: team === 'player' ? gx + 4 : gx - 4, y: team === 'player' ? gy - 3 : gy + 3 },
      selected: false,
      buildProgress: 1,
    };
  };

  const makeUnit = (team: TacticalTeam, kind: UnitKind, x: number, y: number): TacticalUnit => {
    const bp = UNIT_BLUEPRINTS[kind];
    const factionId = team === 'player' ? config.playerFaction : config.enemyFaction;
    return {
      id: `unit_${nextId++}`,
      team,
      factionId,
      kind,
      x,
      y,
      hp: bp.maxHp,
      maxHp: bp.maxHp,
      cooldown: 0,
      path: [],
      targetEntityId: null,
      attackMoveTarget: null,
      selected: false,
      facing: team === 'player' ? -Math.PI / 4 : (3 * Math.PI) / 4,
      suppression: 0,
      xp: 0,
      vetRank: 0,
      inCover: false,
      kills: 0,
      controlGroup: null,
      recoilTimer: 0,
      moveBobPhase: (nextId * 0.7) % (Math.PI * 2),
    };
  };

  const buildings: TacticalBuilding[] = [
    // Player base (bottom-left)
    makeBuilding('player', 'hq', 5, 33),
    makeBuilding('player', 'barracks', 9, 31),
    makeBuilding('player', 'supply_depot', 9, 34),
    // Enemy base (top-right)
    makeBuilding('enemy', 'hq', 33, 5),
    makeBuilding('enemy', 'barracks', 29, 7),
    makeBuilding('enemy', 'supply_depot', 30, 5),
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

  // Spawn expeditionary forces from Strategic ArmyGroup composition
  const units: TacticalUnit[] = [];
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
      const ux = Math.max(2, Math.min(37, baseX + col * 1.3));
      const uy = Math.max(2, Math.min(37, baseY - row * 1.3));
      units.push(makeUnit(team, kind, ux, uy));
      idx++;
    };

    const infCount = Math.max(2, Math.min(8, force.infantry));
    const armCount = Math.min(4, force.armor);
    const artCount = Math.min(3, force.artillery);
    const airCount = Math.min(2, force.airSupport);

    for (let i = 0; i < infCount; i++) place(i % 4 === 3 ? 'anti_tank' : 'infantry');
    for (let i = 0; i < armCount; i++) place(i % 2 === 0 ? 'medium_tank' : 'mechanized');
    for (let i = 0; i < artCount; i++) place('artillery');
    for (let i = 0; i < airCount; i++) place('air_recon');
  };

  spawnForce('player', config.playerStartingForce, 8, 30);
  spawnForce('enemy', config.enemyStartingForce, 27, 11);

  const state: TacticalState = {
    config,
    width: map.width,
    height: map.height,
    tiles: map.tiles,
    fog: new Uint8Array(map.width * map.height),
    elapsedSec: 0,
    paused: false,
    playerRequisition: 360,
    enemyRequisition: 340,
    playerTickets: 300,
    enemyTickets: 300,
    playerAbilityCooldown: 5,
    playerBlitzTimer: 0,
    units,
    buildings,
    victoryPoints: map.victoryPoints,
    projectiles: [],
    particles: [],
    muzzleFlashes: [],
    scorchDecals: [],
    floatingCallouts: [],
    cameraShake: 0,
    metrics: {
      playerUnitsLost: 0,
      enemyUnitsLost: 0,
      playerBuildingsLost: 0,
      enemyBuildingsLost: 0,
      damageDealt: 0,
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
  if (team === 'player') state.playerRequisition -= bp.cost;
  else state.enemyRequisition -= bp.cost;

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
  if (!bld || bld.buildProgress < 1) return false;
  const bbp = BUILDING_BLUEPRINTS[bld.kind];
  if (!bbp.trainableUnits.includes(unitKind) || bld.queue.length >= 5) return false;

  const ubp = UNIT_BLUEPRINTS[unitKind];
  const req = bld.team === 'player' ? state.playerRequisition : state.enemyRequisition;
  if (req < ubp.cost) return false;

  if (bld.team === 'player') state.playerRequisition -= ubp.cost;
  else state.enemyRequisition -= ubp.cost;

  bld.queue.push({
    unitKind,
    remainingSec: ubp.buildTime,
    totalSec: ubp.buildTime,
  });
  return true;
}

export function orderUnitsMove(state: TacticalState, unitIds: string[], targetX: number, targetY: number, attackMove = true): void {
  const tx = Math.max(1, Math.min(state.width - 2, targetX));
  const ty = Math.max(1, Math.min(state.height - 2, targetY));

  unitIds.forEach((uid, idx) => {
    const u = state.units.find((unit) => unit.id === uid);
    if (!u) return;
    const angle = (idx / Math.max(1, unitIds.length)) * Math.PI * 2;
    const spread = unitIds.length > 1 ? 0.9 : 0;
    const gx = Math.max(1, Math.min(state.width - 2, tx + Math.cos(angle) * spread));
    const gy = Math.max(1, Math.min(state.height - 2, ty + Math.sin(angle) * spread));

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
    const u = state.units.find((unit) => unit.id === uid);
    if (!u) continue;
    u.path = [];
    u.targetEntityId = null;
    u.attackMoveTarget = null;
  }
}

export function assignControlGroup(state: TacticalState, group: 1 | 2 | 3 | 4): number {
  const selected = state.units.filter((u) => u.team === 'player' && u.selected);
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
  const members = state.units.filter((u) => u.team === 'player' && u.controlGroup === group);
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
    const u = state.units.find((unit) => unit.id === uid);
    if (!u) continue;
    u.targetEntityId = targetEntityId;
    u.attackMoveTarget = null;
  }
}

export function triggerPlayerGeneralAbility(state: TacticalState, targetX: number, targetY: number): boolean {
  if (state.playerAbilityCooldown > 0) return false;
  const fac = FACTIONS[state.config.playerFaction];
  const ab = fac.specialAbility;
  state.playerAbilityCooldown = ab.cooldownSec;
  state.abilityTargeting = false;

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
    });
    return true;
  }

  if (ab.type === 'fortify_line') {
    for (const u of state.units) {
      if (u.team === 'player') {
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
    });
    return true;
  }

  // artillery_barrage or air_strike -> AoE damage + suppression + craters + heavy screen shake
  const radius = ab.type === 'air_strike' ? 4.2 : 4.8;
  const dmg = ab.type === 'air_strike' ? 145 : 120;

  for (const u of state.units) {
    if (u.team === 'enemy' && Math.hypot(u.x - targetX, u.y - targetY) <= radius) {
      const dealt = u.inCover ? dmg * 0.7 : dmg;
      u.hp -= dealt;
      state.metrics.damageDealt += dealt;
      u.suppression = Math.min(100, u.suppression + 65);
    }
  }
  for (const b of state.buildings) {
    if (b.team === 'enemy' && Math.hypot(b.gx - targetX, b.gy - targetY) <= radius + 1) {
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
    });
  }
  return true;
}

export function updateFogOfWar(state: TacticalState): void {
  for (let i = 0; i < state.fog.length; i++) {
    if (state.fog[i] === 2) state.fog[i] = 1;
  }

  const reveal = (cx: number, cy: number, radius: number) => {
    const r2 = radius * radius;
    const minX = Math.max(0, Math.floor(cx - radius));
    const maxX = Math.min(state.width - 1, Math.ceil(cx + radius));
    const minY = Math.max(0, Math.floor(cy - radius));
    const maxY = Math.min(state.height - 1, Math.ceil(cy + radius));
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
    if (u.team === 'player') reveal(u.x, u.y, UNIT_BLUEPRINTS[u.kind].vision);
  }
  for (const b of state.buildings) {
    if (b.team === 'player') reveal(b.gx + 0.5, b.gy + 0.5, BUILDING_BLUEPRINTS[b.kind].vision);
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
    combatIntensity: 0,
  };
  if (state.paused || state.winner || dt <= 0) return events;

  const step = Math.min(0.1, dt);
  state.elapsedSec += step;
  if (state.playerAbilityCooldown > 0) state.playerAbilityCooldown = Math.max(0, state.playerAbilityCooldown - step);
  if (state.playerBlitzTimer > 0) state.playerBlitzTimer = Math.max(0, state.playerBlitzTimer - step);
  if (state.cameraShake > 0) state.cameraShake = Math.max(0, state.cameraShake - 24 * step);

  // 1. Building construction scaffolding, requisition income, production queues & turrets
  for (const b of state.buildings) {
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

    if (bp.requisitionPerSec) {
      if (b.team === 'player') state.playerRequisition += bp.requisitionPerSec * step;
      else state.enemyRequisition += bp.requisitionPerSec * step;
    }

    if (b.queue.length > 0) {
      const current = b.queue[0];
      current.remainingSec -= step;
      if (current.remainingSec <= 0) {
        b.queue.shift();
        const spawnX = Math.max(1, Math.min(state.width - 2, b.gx + (b.team === 'player' ? 2.2 : -1.2)));
        const spawnY = Math.max(1, Math.min(state.height - 2, b.gy + (b.team === 'player' ? -1.2 : 2.2)));
        const ubp = UNIT_BLUEPRINTS[current.unitKind];
        const newUnit: TacticalUnit = {
          id: `unit_${state.nextId++}`,
          team: b.team,
          factionId: b.factionId,
          kind: current.unitKind,
          x: spawnX,
          y: spawnY,
          hp: ubp.maxHp,
          maxHp: ubp.maxHp,
          cooldown: 0,
          path: [],
          targetEntityId: null,
          attackMoveTarget: { ...b.rallyPoint },
          selected: false,
          facing: b.team === 'player' ? -Math.PI / 4 : (3 * Math.PI) / 4,
          suppression: 0,
          xp: 0,
          vetRank: 0,
          inCover: ubp.armorClass !== 'air' && isTileCover(state, spawnX, spawnY),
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

    // Defensive turret fire (HQ & Bunkers)
    if (bp.attackDamage && bp.attackRange && bp.attackCooldown) {
      b.cooldown = Math.max(0, b.cooldown - step);
      if (b.cooldown <= 0) {
        const enemyUnit = state.units.find(
          (u) => u.team !== b.team && Math.hypot(u.x - b.gx, u.y - b.gy) <= bp.attackRange!
        );
        if (enemyUnit) {
          b.cooldown = bp.attackCooldown;
          events.firedSfx = true;
          events.firedKinds.push('bunker');
          const angle = Math.atan2(enemyUnit.y - (b.gy + 0.5), enemyUnit.x - (b.gx + 0.5));
          state.muzzleFlashes.push({
            id: `mf_${state.nextId++}`,
            x: b.gx + 0.5,
            y: b.gy + 0.5,
            angle,
            life: 0.12,
            maxLife: 0.12,
            size: 1.0,
          });
          state.projectiles.push({
            id: `proj_${state.nextId++}`,
            team: b.team,
            weaponKind: 'bunker',
            fromX: b.gx + 0.5,
            fromY: b.gy + 0.5,
            x: b.gx + 0.5,
            y: b.gy + 0.5,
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

  // 2. Victory Point capture & ticket bleed
  let playerVPs = 0;
  let enemyVPs = 0;
  for (const vp of state.victoryPoints) {
    let pNear = 0;
    let eNear = 0;
    for (const u of state.units) {
      if (Math.hypot(u.x - vp.gx, u.y - vp.gy) <= 3.2) {
        if (u.team === 'player') pNear++;
        else eNear++;
      }
    }
    if (pNear > eNear) vp.captureProgress = Math.min(100, vp.captureProgress + 22 * step);
    else if (eNear > pNear) vp.captureProgress = Math.max(-100, vp.captureProgress - 22 * step);

    if (vp.captureProgress >= 100) vp.owner = 'player';
    else if (vp.captureProgress <= -100) vp.owner = 'enemy';

    if (vp.owner === 'player') {
      playerVPs++;
      state.playerRequisition += 3.5 * step;
    } else if (vp.owner === 'enemy') {
      enemyVPs++;
      state.enemyRequisition += 3.5 * step;
    }
  }
  if (playerVPs > enemyVPs) state.enemyTickets = Math.max(0, state.enemyTickets - (playerVPs - enemyVPs) * 2.4 * step);
  if (enemyVPs > playerVPs) state.playerTickets = Math.max(0, state.playerTickets - (enemyVPs - playerVPs) * 2.4 * step);

  // 3. Unit cover, suppression decay, AI targeting, movement & combat
  let activeEngagements = 0;
  for (const u of state.units) {
    const bp = UNIT_BLUEPRINTS[u.kind];
    u.cooldown = Math.max(0, u.cooldown - step);
    u.recoilTimer = Math.max(0, u.recoilTimer - step);

    // Cover & suppression decay
    u.inCover = bp.armorClass !== 'air' && isTileCover(state, u.x, u.y);
    if (u.suppression > 0) {
      u.suppression = Math.max(0, u.suppression - 18 * step);
    }

    const isSuppressed =
      (u.kind === 'infantry' || u.kind === 'anti_tank') && u.suppression >= 50;
    const suppressionSpeedMult = isSuppressed ? 0.55 : 1.0; // -45% movement
    const suppressionRofMult = isSuppressed ? 1.43 : 1.0; // -30% fire rate (~1 / 0.7)

    const vetDmgMult = 1 + u.vetRank * 0.1;
    const speedMult =
      (u.team === 'player' && state.playerBlitzTimer > 0 ? 1.45 : 1.0) * suppressionSpeedMult;
    const atkMult =
      (u.team === 'player'
        ? state.config.playerAttackMult * (state.playerBlitzTimer > 0 ? 1.3 : 1.0)
        : state.config.enemyAttackMult) * vetDmgMult;

    // Acquire or validate target
    let targetPos: Point2D | null = null;
    let targetKind: 'unit' | 'building' | null = null;

    if (u.targetEntityId) {
      const tu = state.units.find((e) => e.id === u.targetEntityId && e.hp > 0);
      if (tu) {
        targetPos = { x: tu.x, y: tu.y };
        targetKind = 'unit';
      } else {
        const tb = state.buildings.find((e) => e.id === u.targetEntityId && e.hp > 0);
        if (tb) {
          targetPos = { x: tb.gx + 0.5, y: tb.gy + 0.5 };
          targetKind = 'building';
        } else {
          u.targetEntityId = null;
        }
      }
    }

    // Auto-acquire nearby enemy if idle or attack-moving
    if (!targetPos && (u.path.length === 0 || u.attackMoveTarget !== null)) {
      let bestDist = bp.range + 2.5;
      let bestId: string | null = null;
      let bestP: Point2D | null = null;
      let bestK: 'unit' | 'building' | null = null;

      for (const other of state.units) {
        if (other.team === u.team || other.hp <= 0) continue;
        const d = Math.hypot(other.x - u.x, other.y - u.y);
        if (d < bestDist) {
          bestDist = d;
          bestId = other.id;
          bestP = { x: other.x, y: other.y };
          bestK = 'unit';
        }
      }
      if (!bestId) {
        for (const b of state.buildings) {
          if (b.team === u.team || b.hp <= 0) continue;
          const d = Math.hypot(b.gx + 0.5 - u.x, b.gy + 0.5 - u.y);
          if (d < bestDist) {
            bestDist = d;
            bestId = b.id;
            bestP = { x: b.gx + 0.5, y: b.gy + 0.5 };
            bestK = 'building';
          }
        }
      }
      if (bestId && bestP) {
        u.targetEntityId = bestId;
        targetPos = bestP;
        targetKind = bestK;
      }
    }

    // Fire if in range
    if (targetPos && Math.hypot(targetPos.x - u.x, targetPos.y - u.y) <= bp.range) {
      activeEngagements++;
      u.facing = Math.atan2(targetPos.y - u.y, targetPos.x - u.x);
      if (u.cooldown <= 0) {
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

    // Chase explicit target if out of range
    if (targetPos && u.path.length === 0 && targetKind) {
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

    // Follow path waypoints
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
      u.moveBobPhase += step * 11;
    }
  }

  // 4. Advance projectiles & resolve hits (cover, suppression, XP, craters, shake)
  const survivingProj = [];
  for (const p of state.projectiles) {
    const dx = p.targetX - p.x;
    const dy = p.targetY - p.y;
    const dist = Math.hypot(dx, dy);
    const move = p.speed * step;
    if (dist <= move) {
      const defMult = p.team === 'player' ? state.config.enemyDefenseMult : state.config.playerDefenseMult;
      const splash = Math.max(0.7, p.splashRadius);
      const shooter = p.sourceUnitId ? state.units.find((s) => s.id === p.sourceUnitId) : undefined;

      for (const u of state.units) {
        if (u.team === p.team || u.hp <= 0) continue;
        if (Math.hypot(u.x - p.targetX, u.y - p.targetY) <= splash) {
          const ubp = UNIT_BLUEPRINTS[u.kind];
          const bonus = p.bonusVs && p.bonusVs === ubp.armorClass ? 1.5 : 1.0;
          const coverMult = u.inCover ? 0.7 : 1.0; // +30% damage reduction in cover
          const dealt = ((p.damage * bonus) / Math.max(0.5, defMult)) * coverMult;
          const prevHp = u.hp;
          u.hp -= dealt;

          // Suppression intake on infantry/AT
          if (u.kind === 'infantry' || u.kind === 'anti_tank') {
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
          if (shooter) {
            const killed = prevHp > 0 && u.hp <= 0;
            if (killed) {
              shooter.kills++;
              if (
                shooter.team === 'player' &&
                (!state.metrics.mvpUnit || shooter.kills > state.metrics.mvpUnit.kills)
              ) {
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
                if (state.metrics.mvpUnit && shooter.kills >= state.metrics.mvpUnit.kills) {
                  state.metrics.mvpUnit.vetRank = shooter.vetRank;
                }
              }
            }
          }
        }
      }

      for (const b of state.buildings) {
        if (b.team === p.team || b.hp <= 0) continue;
        if (Math.hypot(b.gx + 0.5 - p.targetX, b.gy + 0.5 - p.targetY) <= splash + 0.8) {
          const bonus = p.bonusVs === 'building' ? 1.4 : 1.0;
          const dealt = (p.damage * bonus) / Math.max(0.5, defMult);
          const prevHp = b.hp;
          b.hp -= dealt;
          if (p.team === 'player') state.metrics.damageDealt += dealt;
          if (shooter) {
            const razed = prevHp > 0 && b.hp <= 0;
            const promoted = awardUnitXp(state, shooter, dealt * 0.35 + (razed ? 90 : 0));
            if (promoted && shooter.team === 'player') events.vetUp = true;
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
      });
    } else {
      p.x += (dx / dist) * move;
      p.y += (dy / dist) * move;
      survivingProj.push(p);
    }
  }
  state.projectiles = survivingProj;

  // 5. Cleanup destroyed entities (track metrics, spawn scorch craters & heavy shake)
  const deadUnits = state.units.filter((u) => u.hp <= 0);
  const deadBuildings = state.buildings.filter((b) => b.hp <= 0);

  for (const du of deadUnits) {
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
    });
  }

  for (const db of deadBuildings) {
    if (db.team === 'player') state.metrics.playerBuildingsLost++;
    else state.metrics.enemyBuildingsLost++;
    addScorchDecal(state, db.gx + 0.5, db.gy + 0.5, 1.7);
    state.cameraShake = Math.min(14, state.cameraShake + 7.5);
    events.heavyExplosions++;
    state.particles.push({
      id: `pt_${state.nextId++}`,
      x: db.gx + 0.5,
      y: db.gy + 0.5,
      radius: 0.4,
      maxRadius: 2.8,
      life: 0.85,
      maxLife: 0.85,
      color: 0xef4444,
    });
  }

  if (deadUnits.length > 0 || deadBuildings.length > 0) {
    events.explosionSfx = true;
    state.units = state.units.filter((u) => u.hp > 0);
    state.buildings = state.buildings.filter((b) => b.hp > 0);
  }

  // Tick particles, muzzle flashes, floating callouts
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

  // 6. Run Enemy Tactical AI every ~1.5s
  if (Math.floor(state.elapsedSec / 1.5) > Math.floor((state.elapsedSec - step) / 1.5)) {
    runTacticalAI(state);
    updateFogOfWar(state);
  }

  // 7. Victory / Defeat checks
  const playerHasHQ = state.buildings.some((b) => b.team === 'player' && b.kind === 'hq');
  const enemyHasHQ = state.buildings.some((b) => b.team === 'enemy' && b.kind === 'hq');

  if (!enemyHasHQ || state.enemyTickets <= 0) {
    state.winner = 'player';
  } else if (!playerHasHQ || state.playerTickets <= 0) {
    state.winner = 'enemy';
  }

  events.combatIntensity = Math.min(1, (activeEngagements + state.projectiles.length * 0.4) / 8);
  return events;
}

export function summarizeSurvivingForce(state: TacticalState, team: TacticalTeam) {
  const counts = { infantry: 0, armor: 0, artillery: 0, airSupport: 0 };
  for (const u of state.units) {
    if (u.team !== team) continue;
    if (u.kind === 'infantry' || u.kind === 'anti_tank') counts.infantry++;
    else if (u.kind === 'medium_tank' || u.kind === 'mechanized') counts.armor++;
    else if (u.kind === 'artillery') counts.artillery++;
    else if (u.kind === 'air_recon') counts.airSupport++;
  }
  return counts;
}
