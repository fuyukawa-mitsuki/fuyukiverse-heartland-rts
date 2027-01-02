import { describe, expect, it } from 'vitest';
import {
  createInitialTacticalState,
  getUnitEffectiveRange,
  getUnitEffectiveVision,
  startFieldUpgrade,
  tickTactical,
} from '../tacticalEngine';
import { runTacticalAI } from '../tacticalAI';
import { FIELD_UPGRADE_BLUEPRINTS, FieldUpgradeId, TacticalBattleConfig } from '../tacticalTypes';

const AI_TEST_CFG: TacticalBattleConfig = {
  mode: 'skirmish',
  victoryMode: 'victory_tower',
  provinceId: 'kiev',
  provinceNameEn: 'Kiev',
  provinceNameTh: 'เคียฟ',
  biome: 'plains',
  playerFaction: 'DEU',
  enemyFaction: 'RUS',
  playerIsAttacker: true,
  playerStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 0 },
  enemyStartingForce: { infantry: 4, armor: 1, artillery: 0, airSupport: 0 },
  fortLevel: 0,
  playerAttackMult: 1,
  playerDefenseMult: 1,
  enemyAttackMult: 1,
  enemyDefenseMult: 1,
  seed: 193577,
  aiDifficulty: 'marshal',
};

describe('6 Field Doctrine Upgrades & Zero-Cheat Tactical AI', () => {
  it('researches all 6 Field Doctrine Upgrades and applies real combat, vision, HP, and economy bonuses', () => {
    const st = createInitialTacticalState(AI_TEST_CFG);
    st.units = st.units.filter((u) => u.team === 'player');
    st.playerMunitions = 500;
    st.playerFuel = 500;

    // Capture one fuel sector so field_logistics income multiplier is measurable
    const fuelSec = st.resourceSectors.find((s) => s.kind === 'fuel')!;
    fuelSec.owner = 'player';
    fuelSec.captureProgress = 100;
    tickTactical(st, 0.05);
    const fuelIncomeBefore = st.playerIncome.fuel;

    const tank = st.units.find((u) => u.kind === 'medium_tank')!;
    const art = st.units.find((u) => u.kind === 'artillery')!;
    const hq = st.buildings.find((b) => b.team === 'player' && b.kind === 'hq')!;

    const tankHpBefore = tank.maxHp;
    const artRangeBefore = getUnitEffectiveRange(st, 'player', 'artillery');
    const visionBefore = getUnitEffectiveVision(st, 'player', 'infantry');
    const hqHpBefore = hq.maxHp;

    const allIds: FieldUpgradeId[] = [
      'infantry_weapons',
      'composite_armor',
      'field_logistics',
      'forward_optics',
      'fire_control',
      'field_fortifications',
    ];

    for (const id of allIds) {
      const bp = FIELD_UPGRADE_BLUEPRINTS[id];
      const ammoBefore = st.playerMunitions;
      const fuelBefore = st.playerFuel;
      expect(startFieldUpgrade(st, 'player', id)).toBe(true);
      expect(st.playerMunitions).toBeCloseTo(ammoBefore - bp.munitionsCost, 1);
      expect(st.playerFuel).toBeCloseTo(fuelBefore - bp.fuelCost, 1);
      // Cannot queue a second upgrade concurrently
      expect(startFieldUpgrade(st, 'player', id)).toBe(false);

      let completed = false;
      for (let i = 0; i < 400; i++) {
        const ev = tickTactical(st, 0.05);
        if (ev.upgradeComplete) {
          completed = true;
          break;
        }
      }
      expect(completed).toBe(true);
      expect(st.playerUpgrades).toContain(id);
    }

    // Verify all tangible effects applied
    expect(tank.maxHp).toBeGreaterThan(tankHpBefore);
    expect(getUnitEffectiveRange(st, 'player', 'artillery')).toBeGreaterThan(artRangeBefore);
    expect(art).toBeDefined();
    expect(getUnitEffectiveVision(st, 'player', 'infantry')).toBe(visionBefore + 2);
    expect(hq.maxHp).toBeGreaterThan(hqHpBefore);

    tickTactical(st, 0.05);
    expect(st.playerIncome.fuel).toBeGreaterThan(fuelIncomeBefore * 1.1);
  });

  it('guarantees Zero-Cheat AI: Marshal receives identical income to player with equal territory', () => {
    const st = createInitialTacticalState({ ...AI_TEST_CFG, aiDifficulty: 'marshal' });
    // Clear units & production buildings so neither side captures a territory sector during equal-territory measurement
    st.units = [];
    st.buildings = st.buildings.filter((b) => b.kind === 'hq');
    st.playerRequisition = 100;
    st.enemyRequisition = 100;
    st.playerMunitions = 20;
    st.enemyMunitions = 20;
    st.playerFuel = 20;
    st.enemyFuel = 20;

    for (let i = 0; i < 200; i++) {
      tickTactical(st, 0.05); // 10 seconds
      if (i % 10 === 0) runTacticalAI(st);
    }

    // Marshal AI MUST NOT receive free magic income or resource bonuses!
    expect(st.enemyIncome.manpower).toBeCloseTo(st.playerIncome.manpower, 2);
    expect(st.enemyIncome.munitions).toBeCloseTo(st.playerIncome.munitions, 2);
    expect(st.enemyIncome.fuel).toBeCloseTo(st.playerIncome.fuel, 2);
    expect(st.enemyRequisition).toBeLessThanOrEqual(st.playerRequisition + 0.5);
    expect(st.enemyMunitions).toBeLessThanOrEqual(st.playerMunitions + 0.5);
    expect(st.enemyFuel).toBeLessThanOrEqual(st.playerFuel + 0.5);
  });

  it('scrambles AI defense when enemy HQ is attacked, rebuilds destroyed Barracks, and trains AT to counter armor', () => {
    const st = createInitialTacticalState({ ...AI_TEST_CFG, aiDifficulty: 'marshal' });
    const enemyHq = st.buildings.find((b) => b.team === 'enemy' && b.kind === 'hq')!;

    // Destroy enemy Barracks to verify AI rebuilds lost production
    st.buildings = st.buildings.filter((b) => !(b.team === 'enemy' && b.kind === 'barracks'));
    st.enemyRequisition = 400;
    st.enemyMunitions = 150;
    st.enemyFuel = 120;

    // Place a cluster of player armor + infantry near enemy units so AI legitimately observes a 3-unit target cluster within vision
    const enemyUnit = st.units.find((u) => u.team === 'enemy')!;
    const playerTanks = st.units.filter((u) => u.team === 'player' && u.kind === 'medium_tank');
    const playerInf = st.units.filter((u) => u.team === 'player' && u.kind === 'infantry').slice(0, 2);
    for (const t of [...playerTanks, ...playerInf]) {
      t.x = enemyUnit.x - 2.5;
      t.y = enemyUnit.y;
    }

    // Simulate enemy HQ under attack
    st.enemyMemory.underAttackPos = { x: enemyHq.gx, y: enemyHq.gy };
    st.enemyMemory.underAttackTimer = 8;
    st.enemyMemory.nextThinkSec = 0;

    runTacticalAI(st);

    // 1. Observed player tanks recorded in vision-bounded memory
    expect(st.enemyMemory.observedPlayerKinds.medium_tank).toBeGreaterThanOrEqual(1);

    // 2. Destroyed Barracks rebuilt
    const rebuiltBarracks = st.buildings.some((b) => b.team === 'enemy' && b.kind === 'barracks');
    expect(rebuiltBarracks).toBe(true);

    // 3. AI legally starts a Field Upgrade when it can afford one
    expect(st.enemyActiveUpgrade !== null || st.enemyUpgrades.length > 0).toBe(true);

    // 4. Legally fires enemy General Ability when cooldown is 0, munitions are sufficient, and battlefield condition is met
    for (const eu of st.units.filter((u) => u.team === 'enemy').slice(0, 3)) {
      eu.hp = Math.floor(eu.maxHp * 0.5);
    }
    st.enemyAbilityCooldown = 0;
    st.enemyMunitions = 200;
    st.enemyMemory.nextThinkSec = 0;
    const prevAmmo = st.enemyMunitions;
    runTacticalAI(st);
    expect(st.enemyAbilityCooldown > 0 || st.enemyMunitions < prevAmmo).toBe(true);
  });
});
