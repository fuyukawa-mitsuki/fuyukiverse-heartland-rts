import { describe, it, expect } from 'vitest';
import { findGridPath, gridToIso, isoToGrid } from '../isoMath';
import { generateIsometricMap } from '../mapGenerator';
import {
  assignControlGroup,
  canPlaceBuilding,
  createInitialTacticalState,
  findSafeSpawnPoint,
  isTileWalkable,
  isUnitUnlocked,
  issueStopOrder,
  orderUnitsHoldPosition,
  orderUnitsMove,
  orderUnitsRetreat,
  placeBuilding,
  queueUnitProduction,
  selectControlGroup,
  tickTactical,
  triggerPlayerAtomicStrike,
  triggerPlayerGeneralAbility,
  updateFogOfWar,
} from '../tacticalEngine';
import { TacticalBattleConfig } from '../tacticalTypes';
import { BiomeType } from '../../../data/worldMap';

const SAMPLE_CONFIG: TacticalBattleConfig = {
  mode: 'skirmish',
  provinceId: 'ulaanbaatar',
  provinceNameEn: 'Ulaanbaatar',
  provinceNameTh: 'อูลานบาตอร์',
  biome: 'steppe',
  playerFaction: 'CHI',
  enemyFaction: 'JPN',
  playerIsAttacker: true,
  playerStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 1 },
  enemyStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 1 },
  fortLevel: 1,
  playerAttackMult: 1.15,
  playerDefenseMult: 1.0,
  enemyAttackMult: 1.0,
  enemyDefenseMult: 1.0,
  seed: 1935,
};

describe('2D Isometric Tactical Base-Building Engine', () => {
  it('accurately round-trips grid <-> isometric coordinates', () => {
    const iso = gridToIso(14.5, 22.25);
    const back = isoToGrid(iso.x, iso.y);
    expect(back.x).toBeCloseTo(14.5, 5);
    expect(back.y).toBeCloseTo(22.25, 5);
  });

  it('routes A* paths around blocked tiles', () => {
    const blocked = new Set(['5,4', '5,5', '5,6']);
    const path = findGridPath(3, 5, 8, 5, 15, 15, (x, y) => !blocked.has(`${x},${y}`));
    expect(path.length).toBeGreaterThan(0);
    expect(path[path.length - 1]).toEqual({ x: 8, y: 5 });
    for (const p of path) {
      expect(blocked.has(`${p.x},${p.y}`)).toBe(false);
    }
  });

  it('supports base building with construction scaffolding, unit training, movement, Fog of War, and General Ability', () => {
    const st = createInitialTacticalState(SAMPLE_CONFIG);
    expect(st.buildings.some((b) => b.team === 'player' && b.kind === 'hq')).toBe(true);
    expect(st.units.filter((u) => u.team === 'player').length).toBeGreaterThanOrEqual(6);

    // Find an empty walkable tile near player base for a Pillbox Bunker
    const placed = placeBuilding(st, 'player', 'bunker', 12, 31);
    expect(placed).toBe(true);
    const bunker = st.buildings.find((b) => b.team === 'player' && b.kind === 'bunker' && b.gx === 12)!;
    expect(bunker.buildProgress).toBeLessThan(1);

    // Queue infantry at player barracks
    const barracks = st.buildings.find((b) => b.team === 'player' && b.kind === 'barracks')!;
    const beforeCount = st.units.filter((u) => u.team === 'player').length;
    expect(queueUnitProduction(st, barracks.id, 'infantry')).toBe(true);

    // Advance 6 seconds so unit finishes training AND bunker completes scaffolding
    for (let i = 0; i < 60; i++) {
      tickTactical(st, 0.1);
    }
    expect(bunker.buildProgress).toBe(1);
    expect(st.units.filter((u) => u.team === 'player').length).toBeGreaterThanOrEqual(beforeCount + 1);

    // Move a unit, stop it, and test control groups
    const unit = st.units.find((u) => u.team === 'player')!;
    const oldX = unit.x;
    orderUnitsMove(st, [unit.id], 20, 20, true);
    for (let i = 0; i < 20; i++) tickTactical(st, 0.1);
    expect(unit.x).not.toBe(oldX);
    issueStopOrder(st, [unit.id]);
    expect(unit.path.length).toBe(0);

    unit.selected = true;
    expect(assignControlGroup(st, 1)).toBe(1);
    unit.selected = false;
    expect(selectControlGroup(st, 1).count).toBe(1);
    expect(unit.selected).toBe(true);

    st.playerAbilityCooldown = 0;
    expect(triggerPlayerGeneralAbility(st, 20, 20)).toBe(true);
    expect(st.playerBlitzTimer).toBeGreaterThan(0);
  });

  it('applies Company of Heroes-lite Cover (-30% damage), Suppression, 3-Rank Veterancy, and BattleMetrics (LOW-05)', () => {
    const st = createInitialTacticalState(SAMPLE_CONFIG);
    const pInf = st.units.find((u) => u.team === 'player' && u.kind === 'infantry')!;
    const eInf = st.units.find((u) => u.team === 'enemy' && u.kind === 'infantry')!;

    const gx = 15;
    const gy = 15;
    st.tiles[gy * st.width + gx] = 'forest';
    pInf.x = gx;
    pInf.y = gy;
    eInf.x = gx + 1.5;
    eInf.y = gy;
    eInf.hp = 10;

    const startHp = pInf.hp;
    st.projectiles.push({
      id: 'test_proj_cover',
      team: 'enemy',
      targetEntityId: pInf.id,
      weaponKind: 'mechanized',
      fromX: eInf.x,
      fromY: eInf.y,
      x: pInf.x,
      y: pInf.y,
      targetX: pInf.x,
      targetY: pInf.y,
      speed: 20,
      damage: 40,
      splashRadius: 0.5,
      suppressionAmount: 60,
      color: 0xfca5a5,
    });

    tickTactical(st, 0.05);
    expect(pInf.inCover).toBe(true);
    expect(startHp - pInf.hp).toBeCloseTo(28, 0);
    expect(pInf.suppression).toBeGreaterThan(20);
    expect(pInf.suppression).toBeLessThan(45);

    pInf.xp = 80;
    const hpBeforeVet = pInf.hp;
    st.projectiles.push({
      id: 'test_proj_kill',
      team: 'player',
      sourceUnitId: pInf.id,
      targetEntityId: eInf.id,
      weaponKind: 'medium_tank',
      fromX: pInf.x,
      fromY: pInf.y,
      x: eInf.x,
      y: eInf.y,
      targetX: eInf.x,
      targetY: eInf.y,
      speed: 20,
      damage: 50,
      splashRadius: 0.5,
      suppressionAmount: 10,
      color: 0xfef08a,
    });
    tickTactical(st, 0.05);

    expect(pInf.vetRank).toBe(1);
    expect(pInf.hp).toBeGreaterThan(hpBeforeVet);
    expect(pInf.kills).toBe(1);
    expect(st.metrics.enemyUnitsLost).toBeGreaterThanOrEqual(1);
    expect(st.metrics.mvpUnitId).toBe(pInf.id);
    expect(st.metrics.mvpUnit?.kills).toBe(1);
  });

  it('prevents zombie unit resurrection via XP promotion when shooter is dead (HIGH-05)', () => {
    const st = createInitialTacticalState(SAMPLE_CONFIG);
    const pInf = st.units.find((u) => u.team === 'player' && u.kind === 'infantry')!;
    const eInf = st.units.find((u) => u.team === 'enemy' && u.kind === 'infantry')!;

    pInf.xp = 95;
    pInf.hp = 0;
    pInf.dead = true;
    eInf.hp = 5;

    st.projectiles.push({
      id: 'zombie_test_proj',
      team: 'player',
      sourceUnitId: pInf.id,
      targetEntityId: eInf.id,
      weaponKind: 'infantry',
      fromX: pInf.x,
      fromY: pInf.y,
      x: eInf.x,
      y: eInf.y,
      targetX: eInf.x,
      targetY: eInf.y,
      speed: 20,
      damage: 40,
      splashRadius: 0.5,
      suppressionAmount: 5,
      color: 0xfef08a,
    });

    tickTactical(st, 0.05);
    // Dead shooter must NOT be promoted or healed back to life and must be cleaned up
    expect(st.units.some((u) => u.id === pInf.id)).toBe(false);
    expect(pInf.hp).toBeLessThanOrEqual(0);
  });

  it('applies soft unit separation steering so stacked squads spread apart (MED-01)', () => {
    const st = createInitialTacticalState(SAMPLE_CONFIG);
    const pUnits = st.units.filter((u) => u.team === 'player' && u.kind === 'infantry');
    expect(pUnits.length).toBeGreaterThanOrEqual(2);
    const [u1, u2] = pUnits;
    // Place both units at exact same walkable coordinates
    st.tiles[20 * st.width + 20] = 'ground';
    u1.x = 20;
    u1.y = 20;
    u2.x = 20;
    u2.y = 20;
    u1.path = [];
    u2.path = [];

    for (let i = 0; i < 10; i++) {
      tickTactical(st, 0.05);
    }
    const dist = Math.hypot(u1.x - u2.x, u1.y - u2.y);
    expect(dist).toBeGreaterThan(0.15);
  });

  it('supports Retreat to HQ (R) with speed boost, damage reduction, and HQ auto-healing', () => {
    const st = createInitialTacticalState(SAMPLE_CONFIG);
    const pInf = st.units.find((u) => u.team === 'player' && u.kind === 'infantry')!;
    pInf.x = 20;
    pInf.y = 20;
    pInf.hp = 50;
    pInf.suppression = 80;

    expect(orderUnitsRetreat(st, [pInf.id])).toBe(1);
    expect(pInf.stance).toBe('retreat');
    expect(pInf.suppression).toBe(0);
    expect(pInf.path.length).toBeGreaterThan(0);

    // Incoming damage while retreating is reduced by 35% (40 -> 26)
    st.tiles[20 * st.width + 20] = 'ground';
    st.projectiles.push({
      id: 'retreat_dmg',
      team: 'enemy',
      targetEntityId: pInf.id,
      weaponKind: 'infantry',
      fromX: 22,
      fromY: 20,
      x: pInf.x,
      y: pInf.y,
      targetX: pInf.x,
      targetY: pInf.y,
      speed: 20,
      damage: 40,
      splashRadius: 0.5,
      suppressionAmount: 50,
      color: 0xfca5a5,
    });
    tickTactical(st, 0.05);
    expect(50 - pInf.hp).toBeCloseTo(26, 0);
    expect(pInf.suppression).toBe(0); // Retreat immune to pinning

    // Place near player HQ (5,33 -> center 6,34) and verify auto-heal + stance reset
    pInf.x = 6.5;
    pInf.y = 33.5;
    const hpBeforeHeal = pInf.hp;
    for (let i = 0; i < 10; i++) tickTactical(st, 0.1);
    expect(pInf.stance).toBe('normal');
    expect(pInf.hp).toBeGreaterThan(hpBeforeHeal);
  });

  it('supports Hold Position (G) firing in range without chasing out-of-range enemies', () => {
    const st = createInitialTacticalState(SAMPLE_CONFIG);
    const pInf = st.units.find((u) => u.team === 'player' && u.kind === 'infantry')!;
    const eInf = st.units.find((u) => u.team === 'enemy' && u.kind === 'infantry')!;

    pInf.x = 18;
    pInf.y = 18;
    eInf.x = 24; // 6 tiles away (> 4.2 rifle range)
    eInf.y = 18;
    updateFogOfWar(st);

    expect(orderUnitsHoldPosition(st, [pInf.id])).toBe(1);
    expect(pInf.stance).toBe('hold');

    for (let i = 0; i < 10; i++) tickTactical(st, 0.1);
    // Must not have chased toward eInf
    expect(Math.hypot(pInf.x - 18, pInf.y - 18)).toBeLessThan(0.5);
  });

  it('applies Tank Directional Flank Armor (+40% damage on side/rear hits + FLANK! callout)', () => {
    const st = createInitialTacticalState(SAMPLE_CONFIG);
    const tank = st.units.find((u) => u.team === 'enemy' && u.kind === 'medium_tank')!;
    tank.x = 20;
    tank.y = 20;
    tank.facing = 0; // Facing East (+X)
    st.tiles[20 * st.width + 20] = 'ground';

    // 1. Frontal hit from East (25, 20) -> normal 50 dmg
    const hp0 = tank.hp;
    st.projectiles.push({
      id: 'front_shot',
      team: 'player',
      targetEntityId: tank.id,
      weaponKind: 'medium_tank',
      fromX: 25,
      fromY: 20,
      x: tank.x,
      y: tank.y,
      targetX: tank.x,
      targetY: tank.y,
      speed: 20,
      damage: 50,
      splashRadius: 0.5,
      suppressionAmount: 0,
      color: 0xfef08a,
    });
    const evFront = tickTactical(st, 0.05);
    const frontDmg = hp0 - tank.hp;
    expect(evFront.flankHit).toBe(false);
    expect(frontDmg).toBeCloseTo(50, 0);

    // 2. Rear flank hit from West (15, 20) -> +40% = 70 dmg + FLANK!
    const hp1 = tank.hp;
    st.projectiles.push({
      id: 'rear_shot',
      team: 'player',
      targetEntityId: tank.id,
      weaponKind: 'medium_tank',
      fromX: 15,
      fromY: 20,
      x: tank.x,
      y: tank.y,
      targetX: tank.x,
      targetY: tank.y,
      speed: 20,
      damage: 50,
      splashRadius: 0.5,
      suppressionAmount: 0,
      color: 0xfef08a,
    });
    const evFlank = tickTactical(st, 0.05);
    const flankDmg = hp1 - tank.hp;
    expect(evFlank.flankHit).toBe(true);
    expect(flankDmg).toBeCloseTo(70, 0);
    expect(st.floatingCallouts.some((fc) => fc.text === 'FLANK!')).toBe(true);
  });

  it('uses safe spiral spawn so units never spawn inside HQ, Barracks, or rocks (HIGH-04)', () => {
    const st = createInitialTacticalState(SAMPLE_CONFIG);
    const hq = st.buildings.find((b) => b.team === 'player' && b.kind === 'hq')!;
    const safe = findSafeSpawnPoint(st, hq.gx, hq.gy, false);
    expect(isTileWalkable(st, Math.round(safe.x), Math.round(safe.y))).toBe(true);

    // Every initial ground unit must be on a walkable tile
    for (const u of st.units) {
      if (u.kind === 'air_recon') continue;
      expect(isTileWalkable(st, Math.round(u.x), Math.round(u.y))).toBe(true);
    }
  });

  it('cleanly neutralizes Victory Point ownership at 0 before flipping (MED-03)', () => {
    const st = createInitialTacticalState(SAMPLE_CONFIG);
    const vp = st.victoryPoints[0];
    vp.owner = 'player';
    vp.captureProgress = 10;

    // Move an enemy unit onto VP and clear player units away
    for (const u of st.units) {
      if (u.team === 'player') {
        u.x = 2;
        u.y = 37;
      }
    }
    const eInf = st.units.find((u) => u.team === 'enemy' && u.kind === 'infantry')!;
    eInf.x = vp.gx;
    eInf.y = vp.gy;

    // Tick 1 second -> captureProgress drops by 22 -> -12, owner MUST neutralize to null!
    for (let i = 0; i < 10; i++) tickTactical(st, 0.1);
    expect(vp.captureProgress).toBeLessThanOrEqual(0);
    expect(vp.owner).toBeNull();
  });

  it('enforces Campaign tech-gating on unit production while keeping Skirmish unlocked', () => {
    const campCfg: TacticalBattleConfig = {
      ...SAMPLE_CONFIG,
      mode: 'campaign',
      unlockedUnits: ['infantry', 'anti_tank', 'mechanized'],
    };
    const st = createInitialTacticalState(campCfg);
    expect(isUnitUnlocked(st, 'player', 'infantry')).toBe(true);
    expect(isUnitUnlocked(st, 'player', 'medium_tank')).toBe(false);
    expect(isUnitUnlocked(st, 'player', 'artillery')).toBe(false);
    expect(isUnitUnlocked(st, 'player', 'air_recon')).toBe(false);

    const hq = st.buildings.find((b) => b.team === 'player' && b.kind === 'hq')!;
    st.playerRequisition = 1000;
    expect(queueUnitProduction(st, hq.id, 'air_recon')).toBe(false);
    expect(queueUnitProduction(st, hq.id, 'infantry')).toBe(true);

    // Skirmish unlocks all 6
    const skSt = createInitialTacticalState(SAMPLE_CONFIG);
    expect(isUnitUnlocked(skSt, 'player', 'medium_tank')).toBe(true);
    expect(isUnitUnlocked(skSt, 'player', 'artillery')).toBe(true);
    expect(isUnitUnlocked(skSt, 'player', 'air_recon')).toBe(true);
  });

  it('fires hard_4 Atomic Strike once with countdown warning and massive detonation', () => {
    const atomicCfg: TacticalBattleConfig = {
      ...SAMPLE_CONFIG,
      playerAtomicUnlocked: true,
    };
    const st = createInitialTacticalState(atomicCfg);
    const eInf = st.units.find((u) => u.team === 'enemy')!;
    eInf.x = 20;
    eInf.y = 20;

    expect(triggerPlayerAtomicStrike(st, 20, 20)).toBe(true);
    expect(st.pendingAtomicStrike).not.toBeNull();
    // Cannot fire twice
    expect(triggerPlayerAtomicStrike(st, 20, 20)).toBe(false);

    let detonated = false;
    for (let i = 0; i < 35; i++) {
      const ev = tickTactical(st, 0.1);
      if (ev.atomicDetonated) detonated = true;
    }
    expect(detonated).toBe(true);
    expect(st.pendingAtomicStrike).toBeNull();
    expect(st.units.some((u) => u.id === eInf.id)).toBe(false);
  });

  it('prevents building on top of units or chaining scaffolds, and grants +100% resource_node depot yield (MED-05)', () => {
    const st = createInitialTacticalState(SAMPLE_CONFIG);
    st.playerRequisition = 1000;
    const pInf = st.units.find((u) => u.team === 'player' && u.kind === 'infantry')!;
    pInf.x = 12;
    pInf.y = 31;
    // Cannot trap unit inside building
    expect(canPlaceBuilding(st, 'player', 'bunker', 12, 31)).toBe(false);

    // Minimal base HQ trickle (3.0 MP/s) without a captured sector or resource_node cache
    const reqBefore = st.playerRequisition;
    tickTactical(st, 0.1);
    const baseGain = st.playerRequisition - reqBefore;
    expect(baseGain).toBeCloseTo(0.3, 1);

    // Building a completed Supply Depot on/adjacent to a resource_node boosts MP yield by +7/s
    const nodeSec = st.resourceSectors[0];
    st.buildings.push({
      id: 'test_node_depot',
      team: 'player',
      factionId: 'CHI',
      kind: 'supply_depot',
      gx: nodeSec.gx,
      gy: nodeSec.gy,
      hp: 440,
      maxHp: 440,
      cooldown: 0,
      queue: [],
      rallyPoint: { x: 20, y: 20 },
      selected: false,
      buildProgress: 1,
    });
    const reqBeforeBoost = st.playerRequisition;
    tickTactical(st, 0.1);
    const boostedGain = st.playerRequisition - reqBeforeBoost;
    expect(boostedGain).toBeGreaterThan(baseGain + 0.5);
  });

  it('generates river_crossing preset with water, bridge, and river_ford tiles + cover in all 7 biomes', () => {
    const riverMap = generateIsometricMap('plains', 1935, 'river_crossing');
    expect(riverMap.tiles.includes('water')).toBe(true);
    expect(riverMap.tiles.includes('bridge')).toBe(true);
    expect(riverMap.tiles.includes('river_ford')).toBe(true);

    const biomes: BiomeType[] = ['plains', 'urban', 'steppe', 'desert', 'mountain', 'jungle', 'snow'];
    const coverKinds = new Set(['forest', 'ruins', 'sandbags', 'trench']);
    for (const b of biomes) {
      const m = generateIsometricMap(b, 1935, 'standard');
      const coverCount = m.tiles.filter((t) => coverKinds.has(t)).length;
      expect(coverCount).toBeGreaterThan(10);
    }
  });
});
