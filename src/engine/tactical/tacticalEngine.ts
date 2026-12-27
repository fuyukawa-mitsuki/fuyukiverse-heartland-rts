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
  TacticalUnit,
  UNIT_BLUEPRINTS,
  UnitKind,
} from './tacticalTypes';
import { runTacticalAI } from './tacticalAI';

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
    buildPlacementKind: null,
    abilityTargeting: false,
    winner: null,
    nextId,
  };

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
    hp: bp.maxHp,
    maxHp: bp.maxHp,
    cooldown: 0,
    queue: [],
    rallyPoint: {
      x: Math.max(2, Math.min(state.width - 2, team === 'player' ? gx + 3 : gx - 3)),
      y: Math.max(2, Math.min(state.height - 2, team === 'player' ? gy - 3 : gy + 3)),
    },
    selected: false,
  });

  if (team === 'player') {
    state.buildPlacementKind = null;
  }
  updateFogOfWar(state);
  return true;
}

export function queueUnitProduction(state: TacticalState, buildingId: string, unitKind: UnitKind): boolean {
  const bld = state.buildings.find((b) => b.id === buildingId);
  if (!bld) return false;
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
    // Slight spread formation around target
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

  // artillery_barrage or air_strike -> AoE damage at targetX, targetY
  const radius = ab.type === 'air_strike' ? 4.2 : 4.8;
  const dmg = ab.type === 'air_strike' ? 145 : 120;

  for (const u of state.units) {
    if (u.team === 'enemy' && Math.hypot(u.x - targetX, u.y - targetY) <= radius) {
      u.hp -= dmg;
    }
  }
  for (const b of state.buildings) {
    if (b.team === 'enemy' && Math.hypot(b.gx - targetX, b.gy - targetY) <= radius + 1) {
      b.hp -= dmg * 1.25;
    }
  }

  for (let i = 0; i < 5; i++) {
    const ox = (Math.cos(i * 1.3) * radius) * 0.45;
    const oy = (Math.sin(i * 1.3) * radius) * 0.45;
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
  // Downgrade visible (2) -> explored shroud (1)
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

export function tickTactical(state: TacticalState, dt: number): { firedSfx: boolean; explosionSfx: boolean } {
  let firedSfx = false;
  let explosionSfx = false;
  if (state.paused || state.winner || dt <= 0) return { firedSfx, explosionSfx };

  const step = Math.min(0.1, dt);
  state.elapsedSec += step;
  if (state.playerAbilityCooldown > 0) state.playerAbilityCooldown = Math.max(0, state.playerAbilityCooldown - step);
  if (state.playerBlitzTimer > 0) state.playerBlitzTimer = Math.max(0, state.playerBlitzTimer - step);

  // 1. Requisition income & building production + turrets
  for (const b of state.buildings) {
    const bp = BUILDING_BLUEPRINTS[b.kind];
    if (bp.requisitionPerSec) {
      if (b.team === 'player') state.playerRequisition += bp.requisitionPerSec * step;
      else state.enemyRequisition += bp.requisitionPerSec * step;
    }

    // Production queue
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
        };
        state.units.push(newUnit);
        orderUnitsMove(state, [newUnit.id], b.rallyPoint.x, b.rallyPoint.y, true);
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
          firedSfx = true;
          state.projectiles.push({
            id: `proj_${state.nextId++}`,
            team: b.team,
            fromX: b.gx + 0.5,
            fromY: b.gy + 0.5,
            x: b.gx + 0.5,
            y: b.gy + 0.5,
            targetX: enemyUnit.x,
            targetY: enemyUnit.y,
            speed: 14,
            damage: bp.attackDamage,
            splashRadius: 0.4,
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

  // 3. Unit AI, movement, and combat
  for (const u of state.units) {
    const bp = UNIT_BLUEPRINTS[u.kind];
    u.cooldown = Math.max(0, u.cooldown - step);

    const speedMult = u.team === 'player' && state.playerBlitzTimer > 0 ? 1.45 : 1.0;
    const atkMult =
      u.team === 'player'
        ? state.config.playerAttackMult * (state.playerBlitzTimer > 0 ? 1.3 : 1.0)
        : state.config.enemyAttackMult;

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
    if (!targetPos) {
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
      u.facing = Math.atan2(targetPos.y - u.y, targetPos.x - u.x);
      if (u.cooldown <= 0) {
        u.cooldown = bp.fireCooldown;
        firedSfx = true;
        state.projectiles.push({
          id: `proj_${state.nextId++}`,
          team: u.team,
          fromX: u.x,
          fromY: u.y,
          x: u.x,
          y: u.y,
          targetX: targetPos.x,
          targetY: targetPos.y,
          speed: u.kind === 'artillery' ? 9.5 : 15,
          damage: bp.damage * atkMult,
          splashRadius: bp.splashRadius ?? 0.5,
          bonusVs: bp.bonusVs,
          color: u.kind === 'artillery' ? 0xf97316 : u.team === 'player' ? 0xfef08a : 0xfca5a5,
        });
      }
      continue; // Hold firing position while engaging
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
    }
  }

  // 4. Advance projectiles & resolve hits
  const survivingProj = [];
  for (const p of state.projectiles) {
    const dx = p.targetX - p.x;
    const dy = p.targetY - p.y;
    const dist = Math.hypot(dx, dy);
    const move = p.speed * step;
    if (dist <= move) {
      // Impact!
      const defMult = p.team === 'player' ? state.config.enemyDefenseMult : state.config.playerDefenseMult;
      const splash = Math.max(0.7, p.splashRadius);
      for (const u of state.units) {
        if (u.team === p.team) continue;
        if (Math.hypot(u.x - p.targetX, u.y - p.targetY) <= splash) {
          const ubp = UNIT_BLUEPRINTS[u.kind];
          const bonus = p.bonusVs && p.bonusVs === ubp.armorClass ? 1.5 : 1.0;
          u.hp -= (p.damage * bonus) / Math.max(0.5, defMult);
        }
      }
      for (const b of state.buildings) {
        if (b.team === p.team) continue;
        if (Math.hypot(b.gx + 0.5 - p.targetX, b.gy + 0.5 - p.targetY) <= splash + 0.8) {
          const bonus = p.bonusVs === 'building' ? 1.4 : 1.0;
          b.hp -= (p.damage * bonus) / Math.max(0.5, defMult);
        }
      }
      if (p.splashRadius >= 1.0) explosionSfx = true;
      state.particles.push({
        id: `pt_${state.nextId++}`,
        x: p.targetX,
        y: p.targetY,
        radius: 0.2,
        maxRadius: Math.max(0.8, p.splashRadius * 0.9),
        life: 0.4,
        maxLife: 0.4,
        color: p.color,
      });
    } else {
      p.x += (dx / dist) * move;
      p.y += (dy / dist) * move;
      survivingProj.push(p);
    }
  }
  state.projectiles = survivingProj;

  // 5. Cleanup destroyed entities & tick particles
  const beforeU = state.units.length;
  const beforeB = state.buildings.length;
  state.units = state.units.filter((u) => u.hp > 0);
  state.buildings = state.buildings.filter((b) => b.hp > 0);
  if (state.units.length < beforeU || state.buildings.length < beforeB) {
    explosionSfx = true;
  }

  state.particles = state.particles
    .map((pt) => ({
      ...pt,
      life: pt.life - step,
      radius: pt.maxRadius * (1 - Math.max(0, pt.life - step) / pt.maxLife),
    }))
    .filter((pt) => pt.life > 0);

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

  return { firedSfx, explosionSfx };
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
