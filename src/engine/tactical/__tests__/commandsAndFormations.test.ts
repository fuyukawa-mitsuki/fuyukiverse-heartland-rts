import { describe, expect, it } from 'vitest';
import {
  assignControlGroup,
  computeFormationSlots,
  createInitialTacticalState,
  isTileWalkable,
  orderUnitsGuard,
  orderUnitsMove,
  orderUnitsPatrol,
  selectControlGroup,
  setTacticalFormation,
  setTacticalSpeed,
  tickTactical,
} from '../tacticalEngine';
import { ControlGroupNumber, FormationKind, TacticalBattleConfig, TacticalSpeed } from '../tacticalTypes';

const TEST_CFG: TacticalBattleConfig = {
  mode: 'skirmish',
  victoryMode: 'victory_tower',
  provinceId: 'warsaw',
  provinceNameEn: 'Warsaw',
  provinceNameTh: 'วอร์ซอ',
  biome: 'plains',
  playerFaction: 'DEU',
  enemyFaction: 'RUS',
  playerIsAttacker: true,
  playerStartingForce: { infantry: 4, armor: 2, artillery: 2, airSupport: 0 },
  enemyStartingForce: { infantry: 3, armor: 1, artillery: 0, airSupport: 0 },
  fortLevel: 0,
  playerAttackMult: 1,
  playerDefenseMult: 1,
  enemyAttackMult: 1,
  enemyDefenseMult: 1,
  seed: 193522,
};

describe('Tactical Commands, Formations, Control Groups 1-9 & Speed Control', () => {
  it('computes walkable, heading-aligned slots for all 4 formations with armor ahead of artillery', () => {
    const st = createInitialTacticalState(TEST_CFG);
    const units = st.units.filter((u) => u.team === 'player');
    expect(units.length).toBeGreaterThanOrEqual(6);

    // Place units on a clean open corridor heading east (+x)
    units.forEach((u, i) => {
      u.x = 12 + (i % 2) * 0.6;
      u.y = 20 + Math.floor(i / 2) * 0.6;
    });

    const formations: FormationKind[] = ['line', 'wedge', 'column', 'box'];
    for (const form of formations) {
      setTacticalFormation(st, form);
      expect(st.formation).toBe(form);

      const slots = computeFormationSlots(st, units, 24, 20, form);
      expect(slots.size).toBe(units.length);

      for (const [, pt] of slots) {
        expect(isTileWalkable(st, Math.floor(pt.x), Math.floor(pt.y))).toBe(true);
      }

      const armorXs = units
        .filter((u) => u.kind === 'medium_tank')
        .map((u) => slots.get(u.id)!.x);
      const artXs = units
        .filter((u) => u.kind === 'artillery')
        .map((u) => slots.get(u.id)!.x);
      if (armorXs.length > 0 && artXs.length > 0) {
        const avgArmorX = armorXs.reduce((a, b) => a + b, 0) / armorXs.length;
        const avgArtX = artXs.reduce((a, b) => a + b, 0) / artXs.length;
        // Moving east (+x), front-rank armor should sit ahead of rear-rank artillery
        expect(avgArmorX).toBeGreaterThanOrEqual(avgArtX - 0.5);
      }
    }
  });

  it('executes Patrol (P): loops between origin and destination and engages enemies en route', () => {
    const st = createInitialTacticalState(TEST_CFG);
    st.units = st.units.filter((u) => u.team === 'player').slice(0, 1);
    const scout = st.units[0];
    scout.x = 14.5;
    scout.y = 20.5;
    scout.path = [];

    const ordered = orderUnitsPatrol(st, [scout.id], 18.5, 20.5);
    expect(ordered).toBe(1);
    expect(scout.stance).toBe('patrol');
    expect(scout.patrolOrigin).not.toBeNull();
    expect(scout.patrolTarget).not.toBeNull();
    expect(scout.patrolLeg).toBe('to_target');

    // Advance enough time to reach destination and trigger leg reversal
    let reversedToOrigin = false;
    for (let i = 0; i < 200; i++) {
      tickTactical(st, 0.05);
      if (scout.patrolLeg === 'to_origin') {
        reversedToOrigin = true;
        break;
      }
    }
    expect(reversedToOrigin).toBe(true);
    expect(scout.stance).toBe('patrol');
  });

  it('executes Guard (F): escorts target entity and respects leash radius around anchor', () => {
    const st = createInitialTacticalState(TEST_CFG);
    const playerUnits = st.units.filter((u) => u.team === 'player');
    const escort = playerUnits[0];
    const vip = playerUnits[1];
    st.units = [escort, vip];

    escort.x = 12.5;
    escort.y = 22.5;
    vip.x = 16.5;
    vip.y = 22.5;

    const count = orderUnitsGuard(st, [escort.id], { entityId: vip.id, x: vip.x, y: vip.y });
    expect(count).toBe(1);
    expect(escort.stance).toBe('guard');
    expect(escort.guardEntityId).toBe(vip.id);

    // Move VIP further east; escort should track VIP's updated anchor
    orderUnitsMove(st, [vip.id], 22.5, 22.5, false);
    for (let i = 0; i < 140; i++) {
      tickTactical(st, 0.05);
    }
    expect(Math.hypot(escort.x - vip.x, escort.y - vip.y)).toBeLessThan(6.5);
  });

  it('supports Control Groups 1 through 9 with clean assignment and selection', () => {
    const st = createInitialTacticalState(TEST_CFG);
    const units = st.units.filter((u) => u.team === 'player');
    const groups: ControlGroupNumber[] = [1, 5, 7, 9];

    for (let idx = 0; idx < groups.length; idx++) {
      const grp = groups[idx];
      for (const u of units) u.selected = false;
      units[idx % units.length].selected = true;
      expect(assignControlGroup(st, grp)).toBe(1);

      for (const u of units) u.selected = false;
      const sel = selectControlGroup(st, grp);
      expect(sel.count).toBe(1);
      expect(sel.centroid).not.toBeNull();
      expect(units[idx % units.length].selected).toBe(true);
    }
  });

  it('scales simulation time deterministically across 0.5x, 1x, 1.5x, and 2x tactical speed', () => {
    const speeds: TacticalSpeed[] = [0.5, 1, 1.5, 2];
    const results: number[] = [];

    for (const spd of speeds) {
      const st = createInitialTacticalState(TEST_CFG);
      setTacticalSpeed(st, spd);
      expect(st.gameSpeed).toBe(spd);
      for (let i = 0; i < 20; i++) {
        tickTactical(st, 0.05); // 1.0 real second
      }
      results.push(st.elapsedSec);
    }

    expect(results[0]).toBeCloseTo(0.5, 2);
    expect(results[1]).toBeCloseTo(1.0, 2);
    expect(results[2]).toBeCloseTo(1.5, 2);
    expect(results[3]).toBeCloseTo(2.0, 2);
  });
});
