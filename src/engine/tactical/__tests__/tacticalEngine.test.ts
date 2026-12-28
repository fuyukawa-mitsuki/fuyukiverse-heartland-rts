import { describe, it, expect } from 'vitest';
import { findGridPath, gridToIso, isoToGrid } from '../isoMath';
import {
  assignControlGroup,
  createInitialTacticalState,
  issueStopOrder,
  orderUnitsMove,
  placeBuilding,
  queueUnitProduction,
  selectControlGroup,
  tickTactical,
  triggerPlayerGeneralAbility,
} from '../tacticalEngine';
import { TacticalBattleConfig } from '../tacticalTypes';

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

    // Place a Pillbox Bunker near player base -> starts under construction scaffolding (< 1)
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

  it('applies Company of Heroes-lite Cover (-30% damage), Suppression, 3-Rank Veterancy, and BattleMetrics', () => {
    const st = createInitialTacticalState(SAMPLE_CONFIG);
    const pInf = st.units.find((u) => u.team === 'player' && u.kind === 'infantry')!;
    const eInf = st.units.find((u) => u.team === 'enemy' && u.kind === 'infantry')!;

    // Place player infantry on a forest tile (cover) and enemy right next to it
    const gx = 15;
    const gy = 15;
    st.tiles[gy * st.width + gx] = 'forest';
    pInf.x = gx;
    pInf.y = gy;
    eInf.x = gx + 1.5;
    eInf.y = gy;
    eInf.hp = 10; // low HP so player kills it for XP + BattleMetrics

    // Inject an enemy projectile hitting pInf in cover (40 raw damage -> 28 in cover)
    const startHp = pInf.hp;
    st.projectiles.push({
      id: 'test_proj_cover',
      team: 'enemy',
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

    // Tick 1: Enemy projectile hits pInf in forest cover (40 raw dmg -> 28 dmg, 60 sup -> 36 sup)
    tickTactical(st, 0.05);
    expect(pInf.inCover).toBe(true);
    expect(startHp - pInf.hp).toBeCloseTo(28, 0);
    expect(pInf.suppression).toBeGreaterThan(20);
    expect(pInf.suppression).toBeLessThan(45);

    // Tick 2: Lethal player projectile hits eInf -> grants XP, promotes to Vet I (+10% maxHp + 25% heal), updates BattleMetrics
    pInf.xp = 80;
    const hpBeforeVet = pInf.hp;
    st.projectiles.push({
      id: 'test_proj_kill',
      team: 'player',
      sourceUnitId: pInf.id,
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
    expect(st.metrics.mvpUnit?.kills).toBe(1);
  });
});
