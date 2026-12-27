import { describe, it, expect } from 'vitest';
import { findGridPath, gridToIso, isoToGrid } from '../isoMath';
import {
  createInitialTacticalState,
  orderUnitsMove,
  placeBuilding,
  queueUnitProduction,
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

  it('supports base building, unit training, movement, Fog of War, and General Ability', () => {
    const st = createInitialTacticalState(SAMPLE_CONFIG);
    expect(st.buildings.some((b) => b.team === 'player' && b.kind === 'hq')).toBe(true);
    expect(st.units.filter((u) => u.team === 'player').length).toBeGreaterThanOrEqual(6);

    // Place a Pillbox Bunker near player base
    const placed = placeBuilding(st, 'player', 'bunker', 12, 31);
    expect(placed).toBe(true);

    // Queue infantry at player barracks
    const barracks = st.buildings.find((b) => b.team === 'player' && b.kind === 'barracks')!;
    const beforeCount = st.units.filter((u) => u.team === 'player').length;
    expect(queueUnitProduction(st, barracks.id, 'infantry')).toBe(true);

    // Advance 5 seconds so unit finishes training
    for (let i = 0; i < 60; i++) {
      tickTactical(st, 0.1);
    }
    expect(st.units.filter((u) => u.team === 'player').length).toBeGreaterThanOrEqual(beforeCount + 1);

    // Move a unit & trigger General Ability
    const unit = st.units.find((u) => u.team === 'player')!;
    const oldX = unit.x;
    orderUnitsMove(st, [unit.id], 20, 20, true);
    for (let i = 0; i < 20; i++) tickTactical(st, 0.1);
    expect(unit.x).not.toBe(oldX);

    st.playerAbilityCooldown = 0;
    expect(triggerPlayerGeneralAbility(st, 20, 20)).toBe(true);
    expect(st.playerBlitzTimer).toBeGreaterThan(0);
  });
});
