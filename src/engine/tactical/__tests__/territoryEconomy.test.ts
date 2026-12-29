import { describe, expect, it } from 'vitest';
import {
  canPlaceBuilding,
  createInitialTacticalState,
  getGeneralAbilityMunitionsCost,
  placeBuilding,
  queueUnitProduction,
  tickTactical,
  triggerPlayerGeneralAbility,
} from '../tacticalEngine';
import { runTacticalAI } from '../tacticalAI';
import { generateIsometricMap } from '../mapGenerator';
import { TacticalBattleConfig, TacticalMapPresetKind } from '../tacticalTypes';

const BASE_CONFIG: TacticalBattleConfig = {
  mode: 'skirmish',
  victoryMode: 'victory_tower',
  provinceId: 'berlin',
  provinceNameEn: 'Berlin',
  provinceNameTh: 'เบอร์ลิน',
  biome: 'plains',
  playerFaction: 'DEU',
  enemyFaction: 'GBR',
  playerIsAttacker: true,
  playerStartingForce: { infantry: 4, armor: 1, artillery: 0, airSupport: 0 },
  enemyStartingForce: { infantry: 4, armor: 1, artillery: 0, airSupport: 0 },
  fortLevel: 0,
  playerAttackMult: 1,
  playerDefenseMult: 1,
  enemyAttackMult: 1,
  enemyDefenseMult: 1,
  seed: 193501,
};

describe('Company of Heroes-Inspired 3-Resource Territory Economy (MP / AMMO / FUEL)', () => {
  it('generates 8 symmetric capturable Fuel, Munitions, and Manpower territory sectors across all 5 presets', () => {
    const presets: TacticalMapPresetKind[] = [
      'standard',
      'river_crossing',
      'urban_fortress',
      'open_steppe',
      'mountain_pass',
    ];
    for (const preset of presets) {
      const m = generateIsometricMap('plains', 1935, preset);
      expect(m.resourceSectors.length).toBe(8);
      expect(m.resourceSectors.filter((s) => s.kind === 'fuel').length).toBe(3);
      expect(m.resourceSectors.filter((s) => s.kind === 'munitions').length).toBe(3);
      expect(m.resourceSectors.filter((s) => s.kind === 'manpower').length).toBe(2);
      // Every sector starts neutral so players must capture territory instead of waiting in base
      for (const s of m.resourceSectors) {
        expect(s.owner).toBeNull();
        expect(m.tiles[s.gy * m.width + s.gx]).toBe('resource_node');
      }
    }
  });

  it('keeps base passive trickle minimal and surges Fuel/Munitions/Manpower income when squads capture territory sectors', () => {
    const st = createInitialTacticalState(BASE_CONFIG);
    // Clear enemy units so combat does not interfere
    st.units = st.units.filter((u) => u.team === 'player');
    const squad = st.units.find((u) => u.kind === 'infantry')!;

    // 1. Sitting in base yields only minimal HQ trickle (no free tank/artillery fuel spam)
    tickTactical(st, 0.1);
    const baseMpRate = st.playerIncome.manpower;
    const baseAmmoRate = st.playerIncome.munitions;
    const baseFuelRate = st.playerIncome.fuel;
    expect(baseMpRate).toBeCloseTo(3.0, 1);
    expect(baseAmmoRate).toBeLessThan(0.5);
    expect(baseFuelRate).toBeLessThan(0.3);

    // 2. Move squad onto a Fuel sector and hold until captured
    const fuelSec = st.resourceSectors.find((s) => s.kind === 'fuel')!;
    squad.x = fuelSec.gx + 0.5;
    squad.y = fuelSec.gy + 0.5;
    squad.path = [];

    let capturedEvent = false;
    for (let i = 0; i < 60; i++) {
      const ev = tickTactical(st, 0.1);
      if (ev.sectorCaptured.some((c) => c.team === 'player' && c.kind === 'fuel')) {
        capturedEvent = true;
      }
    }
    expect(capturedEvent).toBe(true);
    expect(fuelSec.owner).toBe('player');
    expect(st.playerIncome.fuel).toBeGreaterThan(baseFuelRate + 2.0);

    // 3. Build a Supply Outpost / Cache right beside the captured Fuel sector (+65% sector yield!)
    st.playerRequisition = 500;
    const cacheGx = fuelSec.gx + 1;
    const cacheGy = fuelSec.gy;
    // Move squad slightly aside so footprint is clear
    squad.x = fuelSec.gx - 1.5;
    squad.y = fuelSec.gy;
    expect(canPlaceBuilding(st, 'player', 'supply_depot', cacheGx, cacheGy)).toBe(true);
    expect(placeBuilding(st, 'player', 'supply_depot', cacheGx, cacheGy)).toBe(true);
    const depot = st.buildings.find((b) => b.kind === 'supply_depot' && b.gx === cacheGx)!;
    depot.buildProgress = 1;

    const fuelRateBeforeCache = st.playerIncome.fuel;
    tickTactical(st, 0.1);
    expect(fuelSec.cachedByTeam).toBe('player');
    expect(st.playerIncome.fuel).toBeGreaterThan(fuelRateBeforeCache + 1.5);
  });

  it('enforces Fuel gating on armor/motor pool and Munitions gating on artillery/general abilities', () => {
    const st = createInitialTacticalState(BASE_CONFIG);
    st.playerRequisition = 1000;

    // Zero out Fuel -> cannot build Armor Motor Pool even with 1000 Manpower!
    st.playerFuel = 10;
    expect(canPlaceBuilding(st, 'player', 'armor_foundry', 12, 31)).toBe(false);

    // Grant Fuel -> can build Armor Motor Pool and queue Medium Tank
    st.playerFuel = 100;
    st.playerMunitions = 50;
    expect(placeBuilding(st, 'player', 'armor_foundry', 12, 31)).toBe(true);
    const foundry = st.buildings.find((b) => b.team === 'player' && b.kind === 'armor_foundry')!;
    foundry.buildProgress = 1;
    expect(st.playerFuel).toBe(65); // 100 - 35

    expect(queueUnitProduction(st, foundry.id, 'medium_tank')).toBe(true);
    expect(st.playerFuel).toBe(10); // 65 - 55
    // Second tank blocked by insufficient Fuel
    expect(queueUnitProduction(st, foundry.id, 'medium_tank')).toBe(false);

    // General ability strictly requires Munitions
    const abCost = getGeneralAbilityMunitionsCost(st.config.playerFaction);
    st.playerAbilityCooldown = 0;
    st.playerMunitions = abCost - 5;
    expect(triggerPlayerGeneralAbility(st, 20, 20)).toBe(false);
    st.playerMunitions = abCost + 10;
    expect(triggerPlayerGeneralAbility(st, 20, 20)).toBe(true);
    expect(st.playerMunitions).toBe(10);
  });

  it('dispatches Tactical AI squads to capture territory sectors for Fuel and Munitions', () => {
    const st = createInitialTacticalState({
      ...BASE_CONFIG,
      aiDifficulty: 'commander',
    });
    // Clear player units far away so AI focuses purely on opening territory capture
    st.units = st.units.filter((u) => u.team === 'enemy');

    for (let i = 0; i < 200; i++) {
      tickTactical(st, 0.1);
      if (i % 15 === 0) runTacticalAI(st);
    }

    const aiCaptured = st.resourceSectors.filter((s) => s.owner === 'enemy').length;
    expect(aiCaptured).toBeGreaterThanOrEqual(1);
    expect(st.enemyIncome.manpower + st.enemyIncome.fuel + st.enemyIncome.munitions).toBeGreaterThan(4.5);
  });
});
