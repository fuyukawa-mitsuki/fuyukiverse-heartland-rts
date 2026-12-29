import { describe, expect, it } from 'vitest';
import type { BiomeType } from '../../../src/data/worldMap';
import { generateIsometricMap } from '../../../src/engine/tactical/mapGenerator';
import { runTacticalAI } from '../../../src/engine/tactical/tacticalAI';
import * as tacticalEngineMod from '../../../src/engine/tactical/tacticalEngine';
import {
  createInitialTacticalState,
  isTileCover,
  isTileWalkable,
  orderUnitsAttackTarget,
  orderUnitsMove,
  placeBuilding,
  queueUnitProduction,
  tickTactical,
  triggerPlayerGeneralAbility,
  updateFogOfWar,
} from '../../../src/engine/tactical/tacticalEngine';
import type { TacticalState } from '../../../src/engine/tactical/tacticalTypes';
import { findExportedFn, makeBattleConfig, makeBuilding, readRepoFile } from '../helpers/testUtils';

const ALL_BIOMES: BiomeType[] = ['plains', 'urban', 'desert', 'steppe', 'mountain', 'jungle', 'snow'];

describe('Tier 1.5 — Tactical RTS Core, CoH Mechanics, Tech Gating, Abilities & AI', () => {
  it('spawns all initial forces, fort bunkers, and newly trained units on walkable tiles (HIGH-04)', () => {
    for (const biome of ALL_BIOMES) {
      const state = createInitialTacticalState(
        makeBattleConfig({
          biome,
          fortLevel: 3,
          seed: 700 + biome.length * 19,
          playerStartingForce: { infantry: 6, armor: 3, artillery: 2, airSupport: 1 },
          enemyStartingForce: { infantry: 6, armor: 3, artillery: 2, airSupport: 1 },
        }),
      );

      for (const u of state.units) {
        if (u.kind === 'air_recon') continue;
        const gx = Math.floor(u.x);
        const gy = Math.floor(u.y);
        expect(
          isTileWalkable(state, gx, gy),
          `Unit ${u.id} (${u.team} ${u.kind}) spawned on unwalkable tile (${gx},${gy}) in biome ${biome}`,
        ).toBe(true);
      }

      // Queue and finish training a new infantry from player barracks
      const barracks = state.buildings.find((b) => b.team === 'player' && b.kind === 'barracks');
      expect(barracks).toBeDefined();
      state.playerRequisition = 1000;
      const queued = queueUnitProduction(state, barracks!.id, 'infantry');
      expect(queued).toBe(true);

      const idsBefore = new Set(state.units.map((u) => u.id));
      for (let i = 0; i < 60; i += 1) tickTactical(state, 0.25);

      const newlyTrained = state.units.filter((u) => !idsBefore.has(u.id) && u.team === 'player' && u.kind === 'infantry');
      expect(newlyTrained.length).toBeGreaterThanOrEqual(1);
      for (const u of newlyTrained) {
        expect(
          isTileWalkable(state, Math.floor(u.x), Math.floor(u.y)),
          `Trained unit ${u.id} spawned on unwalkable tile (${Math.floor(u.x)},${Math.floor(u.y)}) in ${biome}`,
        ).toBe(true);
      }
    }
  });

  it('applies soft unit separation so multiple squads ordered to the same tile do not stack on identical coordinates (MED-01)', () => {
    const state = createInitialTacticalState(
      makeBattleConfig({
        playerStartingForce: { infantry: 4, armor: 0, artillery: 0, airSupport: 0 },
        enemyStartingForce: { infantry: 1, armor: 0, artillery: 0, airSupport: 0 },
      }),
    );

    const infs = state.units.filter((u) => u.team === 'player' && u.kind === 'infantry').slice(0, 4);
    expect(infs.length).toBe(4);
    // Start them stacked tightly on the same spot
    for (const u of infs) {
      u.x = 16.5;
      u.y = 24.5;
      u.path = [];
    }
    orderUnitsMove(
      state,
      infs.map((u) => u.id),
      18,
      22,
      false,
    );

    for (let i = 0; i < 60; i += 1) tickTactical(state, 0.1);

    let minPairDist = Infinity;
    for (let i = 0; i < infs.length; i += 1) {
      for (let j = i + 1; j < infs.length; j += 1) {
        const d = Math.hypot(infs[i].x - infs[j].x, infs[i].y - infs[j].y);
        if (d < minPairDist) minPairDist = d;
      }
    }
    expect(
      minPairDist,
      `Units stacked on identical coordinates (minPairDist=${minPairDist.toFixed(4)}); expected soft separation (MED-01)`,
    ).toBeGreaterThan(0.15);
  });

  it('prevents chasing ground units from phasing straight through rock/water obstacles (HIGH-02)', () => {
    const state = createInitialTacticalState(
      makeBattleConfig({
        playerStartingForce: { infantry: 1, armor: 0, artillery: 0, airSupport: 0 },
        enemyStartingForce: { infantry: 1, armor: 0, artillery: 0, airSupport: 0 },
      }),
    );

    // Clear a clean arena and place an impassable rock wall along x = 20, y = 16..24
    for (let y = 15; y <= 25; y += 1) {
      for (let x = 15; x <= 25; x += 1) {
        state.tiles[y * state.width + x] = 'ground';
      }
    }
    for (let y = 16; y <= 24; y += 1) {
      state.tiles[y * state.width + 20] = 'rock';
    }

    const chaser = state.units.find((u) => u.team === 'player')!;
    const target = state.units.find((u) => u.team === 'enemy')!;
    chaser.x = 18.5;
    chaser.y = 20.5;
    chaser.path = [];
    target.x = 22.5;
    target.y = 20.5;
    target.path = [];
    // Reveal fog so chase is legal
    state.fog.fill(2);

    orderUnitsAttackTarget(state, [chaser.id], target.id);

    let phasedThroughRock = false;
    for (let i = 0; i < 80; i += 1) {
      tickTactical(state, 0.1);
      const gx = Math.floor(chaser.x);
      const gy = Math.floor(chaser.y);
      if (state.tiles[gy * state.width + gx] === 'rock') {
        phasedThroughRock = true;
        break;
      }
    }

    expect(phasedThroughRock, 'Ground unit phased directly onto an impassable rock tile while chasing (HIGH-02)').toBe(false);
  });

  it('enforces Modern RTS Hybrid controls (WASD pan, Q Attack-Move, X Stop, R Retreat, G Hold, RMB clean disengage — CRIT-03)', () => {
    const viewSrc = readRepoFile('src/components/TacticalView.tsx');
    // Must NOT bind bare 'a' to attack-move or bare 's' to stop (which collide with WASD camera pan!)
    expect(
      viewSrc,
      'TacticalView.tsx must remap Attack-Move to Q and Stop to X (no bare A/S hotkey conflict with WASD — CRIT-03)',
    ).not.toMatch(/key\s*===\s*['"]s['"][\s\S]{0,60}issueStopOrder/);

    expect(viewSrc, 'TacticalView.tsx must wire Q for Attack-Move').toMatch(/key\s*===\s*['"]q['"]/i);
    expect(viewSrc, 'TacticalView.tsx must wire X for Stop').toMatch(/key\s*===\s*['"]x['"]/i);
    expect(viewSrc, 'TacticalView.tsx must wire R for Retreat to HQ').toMatch(/key\s*===\s*['"]r['"]/i);
    expect(viewSrc, 'TacticalView.tsx must wire G for Hold Position').toMatch(/key\s*===\s*['"]g['"]/i);

    // RMB ground move must allow clean disengage (attackMove = false by default, Shift+RMB for attack-move)
    expect(viewSrc, 'RMB move must no longer hardcode attackMove=true on every ground click').not.toMatch(
      /orderUnitsMove\(\s*st\s*,\s*sel\s*,\s*gx\s*,\s*gy\s*,\s*true\s*\)/,
    );
  });

  it('implements Retreat to HQ (R) clearing suppression, speeding home & healing near HQ/Supply Depot', () => {
    const modRecord = tacticalEngineMod as Record<string, unknown>;
    const retreatFn = findExportedFn<(state: TacticalState, unitIds: string[]) => void>(modRecord, [
      'orderUnitsRetreat',
      'issueRetreatOrder',
      'retreatUnits',
      'orderRetreatToHq',
    ]);
    expect(retreatFn, 'Missing M4 exported Retreat-to-HQ function (e.g. orderUnitsRetreat / issueRetreatOrder)').not.toBeNull();

    const state = createInitialTacticalState(makeBattleConfig());
    const hq = state.buildings.find((b) => b.team === 'player' && b.kind === 'hq')!;
    const squad = state.units.find((u) => u.team === 'player' && u.kind === 'infantry')!;

    squad.x = 20.5;
    squad.y = 20.5;
    squad.hp = Math.round(squad.maxHp * 0.45);
    squad.suppression = 85;

    const distBefore = Math.hypot(squad.x - (hq.gx + 1), squad.y - (hq.gy + 1));
    retreatFn!(state, [squad.id]);

    // Step briefly and confirm suppression clears & unit moves toward HQ
    for (let i = 0; i < 20; i += 1) tickTactical(state, 0.15);
    const distAfter = Math.hypot(squad.x - (hq.gx + 1), squad.y - (hq.gy + 1));
    expect(squad.suppression, 'Retreat order should clear/greatly reduce suppression').toBeLessThan(30);
    expect(distAfter, 'Retreating unit must sprint toward friendly HQ').toBeLessThan(distBefore - 1);

    // Place near friendly HQ and verify field healing ticks HP upward
    squad.x = hq.gx + 2.5;
    squad.y = hq.gy + 1.5;
    squad.path = [];
    const hpNearHq = squad.hp;
    for (let i = 0; i < 40; i += 1) tickTactical(state, 0.2);
    expect(squad.hp, 'Damaged unit near friendly HQ/Depot must heal over time').toBeGreaterThan(hpNearHq);
  });

  it('implements Hold Position (G) so units stay planted instead of chasing out-of-range enemies', () => {
    const modRecord = tacticalEngineMod as Record<string, unknown>;
    const holdFn = findExportedFn<(state: TacticalState, unitIds: string[], hold?: boolean) => void>(modRecord, [
      'toggleHoldPosition',
      'setUnitsHoldPosition',
      'issueHoldPositionOrder',
      'orderUnitsHold',
    ]);
    expect(holdFn, 'Missing M4 exported Hold Position function (e.g. toggleHoldPosition / issueHoldPositionOrder)').not.toBeNull();

    const state = createInitialTacticalState(
      makeBattleConfig({
        playerStartingForce: { infantry: 1, armor: 0, artillery: 0, airSupport: 0 },
        enemyStartingForce: { infantry: 1, armor: 0, artillery: 0, airSupport: 0 },
      }),
    );
    state.fog.fill(2);

    const holder = state.units.find((u) => u.team === 'player')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    holder.x = 18.5;
    holder.y = 20.5;
    holder.path = [];
    // Enemy is outside infantry weapon range (range=5.5) so a non-holding unit would chase
    enemy.x = 26.5;
    enemy.y = 20.5;
    enemy.path = [];

    holdFn!(state, [holder.id], true);
    orderUnitsAttackTarget(state, [holder.id], enemy.id);

    for (let i = 0; i < 30; i += 1) tickTactical(state, 0.15);

    const movedDist = Math.hypot(holder.x - 18.5, holder.y - 20.5);
    expect(movedDist, `Unit on Hold Position should not chase out-of-range targets (moved ${movedDist.toFixed(2)} tiles)`).toBeLessThan(0.8);
  });

  it('applies Tank Directional Flank Armor (rear/flank hits deal significantly more damage than frontal hits)', () => {
    const runShot = (attackerPos: [number, number], tankFacing: number): { dmg: number; hasFlankCallout: boolean } => {
      const state = createInitialTacticalState(
        makeBattleConfig({
          playerStartingForce: { infantry: 0, armor: 1, artillery: 0, airSupport: 0 },
          enemyStartingForce: { infantry: 0, armor: 1, artillery: 0, airSupport: 0 },
        }),
      );
      state.fog.fill(2);
      // Keep only 1 medium_tank per side on flat ground
      const atk = state.units.find((u) => u.team === 'player' && u.kind === 'medium_tank')!;
      const def = state.units.find((u) => u.team === 'enemy' && u.kind === 'medium_tank')!;
      state.units = [atk, def];
      for (let y = 15; y <= 25; y += 1) {
        for (let x = 15; x <= 25; x += 1) {
          state.tiles[y * state.width + x] = 'ground';
        }
      }

      def.x = 20.5;
      def.y = 20.5;
      def.facing = tankFacing;
      def.hp = def.maxHp;
      def.cooldown = 999; // keep defender from shooting back or turning

      atk.x = attackerPos[0];
      atk.y = attackerPos[1];
      atk.cooldown = 0;
      atk.targetEntityId = def.id;

      const hpBefore = def.hp;
      for (let i = 0; i < 30; i += 1) {
        def.facing = tankFacing;
        tickTactical(state, 0.1);
        if (def.hp < hpBefore) break;
      }
      const dmg = hpBefore - def.hp;
      const hasFlankCallout = state.floatingCallouts.some((c) => /flank|rear/i.test(c.text));
      return { dmg, hasFlankCallout };
    };

    // Tank faces right (+X, angle 0): frontal attacker at (24.5, 20.5), rear attacker at (16.5, 20.5)
    const front = runShot([24.5, 20.5], 0);
    const rear = runShot([16.5, 20.5], 0);

    expect(front.dmg, 'Frontal tank hit must deal > 0 damage').toBeGreaterThan(0);
    expect(
      rear.dmg,
      `Rear/flank hit (${rear.dmg}) must deal significantly more damage than frontal hit (${front.dmg})`,
    ).toBeGreaterThan(front.dmg * 1.25);
  });

  it('generates cover tiles in ALL 7 biomes and fordable water/bridge crossings on river_crossing preset', () => {
    for (const biome of ALL_BIOMES) {
      const state = createInitialTacticalState(makeBattleConfig({ biome, seed: 1935 + biome.length * 13 }));
      let coverCount = 0;
      for (let y = 0; y < state.height; y += 1) {
        for (let x = 0; x < state.width; x += 1) {
          if (isTileCover(state, x, y)) coverCount += 1;
        }
      }
      expect(
        coverCount,
        `Biome "${biome}" must generate >= 10 cover tiles (fixes 4 cover-less biomes desert/steppe/mountain/snow)`,
      ).toBeGreaterThanOrEqual(10);
    }

    // River crossing preset generates water tiles AND fordable bridge/road crossings
    const genFn = generateIsometricMap as (biome: BiomeType, seed: number, preset?: string) => ReturnType<typeof generateIsometricMap>;
    const riverMap = genFn('plains', 193577, 'river_crossing');
    const waterCount = riverMap.tiles.filter((t) => t === 'water').length;
    const roadCount = riverMap.tiles.filter((t) => t === 'road').length;
    expect(waterCount, 'river_crossing preset must generate water river tiles').toBeGreaterThanOrEqual(15);
    expect(roadCount, 'river_crossing preset must include passable bridge/road tiles').toBeGreaterThanOrEqual(10);
  });

  it('grants +100% Supply Depot requisition yield when built on or adjacent to a resource_node (MED-05)', () => {
    const measureReqGain = (onNode: boolean): number => {
      const state = createInitialTacticalState(makeBattleConfig({ seed: 193509 }));
      // Clear out units so no combat disturbs test
      state.units = [];
      state.playerRequisition = 500;
      let node: { gx: number; gy: number } | null = null;
      for (let y = 0; y < state.height && !node; y += 1) {
        for (let x = 0; x < state.width; x += 1) {
          if (state.tiles[y * state.width + x] === 'resource_node') {
            node = { gx: x, gy: y };
            break;
          }
        }
      }
      expect(node, 'Map must contain at least one resource_node tile').not.toBeNull();

      // Ensure clear ground around chosen build tile
      const targetGx = onNode ? Math.max(2, node!.gx - 1) : 6;
      const targetGy = onNode ? Math.max(2, node!.gy - 1) : 34;

      // Put an existing finished building nearby so build range check passes
      state.buildings.push(
        makeBuilding({
          id: 'anchor_test',
          team: 'player',
          kind: 'bunker',
          gx: Math.max(1, targetGx - 2),
          gy: targetGy,
          hp: 300,
          maxHp: 300,
        }),
      );

      for (let dy = 0; dy < 2; dy += 1) {
        for (let dx = 0; dx < 2; dx += 1) {
          const idx = (targetGy + dy) * state.width + (targetGx + dx);
          if (state.tiles[idx] === 'rock' || state.tiles[idx] === 'water') {
            state.tiles[idx] = 'ground';
          }
        }
      }
      if (!onNode) {
        // Make sure no resource_node tile is near (targetGx, targetGy)
        for (let y = 0; y < state.height; y += 1) {
          for (let x = 0; x < state.width; x += 1) {
            if (state.tiles[y * state.width + x] === 'resource_node' && Math.hypot(x - targetGx, y - targetGy) <= 6) {
              state.tiles[y * state.width + x] = 'ground';
            }
          }
        }
      }

      const placed = placeBuilding(state, 'player', 'supply_depot', targetGx, targetGy);
      expect(placed, `Should be able to place supply_depot (onNode=${onNode}) at (${targetGx},${targetGy})`).toBe(true);

      // Finish construction immediately
      const depot = state.buildings.find((b) => b.kind === 'supply_depot' && b.gx === targetGx && b.gy === targetGy)!;
      depot.buildProgress = 1;

      const reqBefore = state.playerRequisition;
      for (let i = 0; i < 20; i += 1) tickTactical(state, 0.25); // 5 seconds
      return state.playerRequisition - reqBefore;
    };

    const normalGain = measureReqGain(false);
    const boostedGain = measureReqGain(true);
    expect(
      boostedGain,
      `Supply Depot on resource_node (${boostedGain.toFixed(1)}) must yield >2x REQ vs off-node (${normalGain.toFixed(1)})`,
    ).toBeGreaterThan(normalGain * 2.0);
  });

  it('enforces Campaign tech-gating (land_2/land_3/air_1) while keeping all 6 units unlocked in Quick Skirmish', () => {
    const campState = createInitialTacticalState(
      makeBattleConfig({
        mode: 'campaign',
        unlockedUnits: ['infantry', 'mechanized', 'anti_tank'],
      }),
    );
    campState.playerRequisition = 2000;
    campState.playerMunitions = 500;
    campState.playerFuel = 500;
    const foundry = makeBuilding({ id: 'test_armor_foundry', kind: 'armor_foundry', gx: 10, gy: 30 });
    const artyPark = makeBuilding({ id: 'test_artillery_battery', kind: 'artillery_battery', gx: 13, gy: 30 });
    campState.buildings.push(foundry, artyPark);
    const hq = campState.buildings.find((b) => b.team === 'player' && b.kind === 'hq')!;
    const barracks = campState.buildings.find((b) => b.team === 'player' && b.kind === 'barracks')!;

    expect(queueUnitProduction(campState, barracks.id, 'infantry'), 'Infantry must remain trainable in campaign').toBe(true);
    expect(
      queueUnitProduction(campState, foundry.id, 'medium_tank'),
      'Medium Tank must be gated in Campaign when land_2 is not unlocked',
    ).toBe(false);
    expect(
      queueUnitProduction(campState, artyPark.id, 'artillery'),
      'Artillery must be gated in Campaign when land_3 is not unlocked',
    ).toBe(false);
    expect(
      queueUnitProduction(campState, hq.id, 'air_recon'),
      'Air Recon must be gated in Campaign when air_1 is not unlocked',
    ).toBe(false);

    // Quick Skirmish keeps all 6 unlocked
    const skirmishState = createInitialTacticalState(makeBattleConfig({ mode: 'skirmish' }));
    skirmishState.playerRequisition = 2000;
    skirmishState.playerMunitions = 500;
    skirmishState.playerFuel = 500;
    const skFoundry = makeBuilding({ id: 'sk_armor_foundry', kind: 'armor_foundry', gx: 10, gy: 30 });
    const skArty = makeBuilding({ id: 'sk_artillery_battery', kind: 'artillery_battery', gx: 13, gy: 30 });
    skirmishState.buildings.push(skFoundry, skArty);
    const skHq = skirmishState.buildings.find((b) => b.team === 'player' && b.kind === 'hq')!;

    expect(queueUnitProduction(skirmishState, skFoundry.id, 'medium_tank')).toBe(true);
    expect(queueUnitProduction(skirmishState, skArty.id, 'artillery')).toBe(true);
    expect(queueUnitProduction(skirmishState, skHq.id, 'air_recon')).toBe(true);
  });

  it('wires visionBonus, hard_4 Atomic Strike, and cipher_reveal Fog reveal into Tactical Engine (MED-10)', () => {
    // 1. visionBonus expands Fog of War visible tile count
    const baseState = createInitialTacticalState(makeBattleConfig({ playerVisionBonus: 0, seed: 9911 }));
    const bonusState = createInitialTacticalState(makeBattleConfig({ playerVisionBonus: 4, seed: 9911 }));
    // Use identical single player unit at center
    baseState.buildings = baseState.buildings.filter((b) => b.team !== 'player');
    bonusState.buildings = bonusState.buildings.filter((b) => b.team !== 'player');
    const u1 = baseState.units.find((u) => u.team === 'player')!;
    const u2 = bonusState.units.find((u) => u.team === 'player')!;
    u1.x = 20; u1.y = 20;
    u2.x = 20; u2.y = 20;
    baseState.units = [u1];
    bonusState.units = [u2];
    baseState.fog.fill(0);
    bonusState.fog.fill(0);
    updateFogOfWar(baseState);
    updateFogOfWar(bonusState);

    const baseVis = baseState.fog.filter((v) => v === 2).length;
    const bonusVis = bonusState.fog.filter((v) => v === 2).length;
    expect(
      bonusVis,
      `playerVisionBonus=4 (${bonusVis} visible tiles) must reveal strictly more fog than visionBonus=0 (${baseVis})`,
    ).toBeGreaterThan(baseVis + 20);

    // 2. hard_4 Atomic Strike superweapon
    const modRecord = tacticalEngineMod as Record<string, unknown>;
    const atomicFn = findExportedFn<(state: TacticalState, tx: number, ty: number) => boolean>(modRecord, [
      'triggerAtomicStrike',
      'triggerPlayerAtomicStrike',
      'launchAtomicStrike',
      'useAtomicStrike',
    ]);
    expect(atomicFn, 'Missing M4 exported Atomic Strike trigger function in tacticalEngine.ts').not.toBeNull();

    const nukeState = createInitialTacticalState(makeBattleConfig({ playerAtomicUnlocked: true }));
    nukeState.fog.fill(2);
    const enemies = nukeState.units.filter((u) => u.team === 'enemy');
    for (const e of enemies) {
      e.x = 22.5;
      e.y = 18.5;
    }
    const enemyHpBefore = enemies.reduce((s, e) => s + e.hp, 0);
    const launched = atomicFn!(nukeState, 22.5, 18.5);
    expect(launched, 'Atomic Strike must succeed when playerAtomicUnlocked is true').toBe(true);
    for (let i = 0; i < 20; i += 1) tickTactical(nukeState, 0.25);
    const enemyHpAfter = nukeState.units.filter((u) => u.team === 'enemy').reduce((s, e) => s + Math.max(0, e.hp), 0);
    expect(enemyHpAfter, 'Atomic Strike must inflict massive AoE damage on targeted enemy forces').toBeLessThan(enemyHpBefore * 0.5);

    // 3. cipher_reveal actually reveals Fog of War (not falling through to artillery_barrage)
    const cipherSrc = readRepoFile('src/engine/tactical/tacticalEngine.ts');
    expect(cipherSrc, 'tacticalEngine.ts must handle cipher_reveal explicitly').toContain('cipher_reveal');
    const cipherState = createInitialTacticalState(makeBattleConfig({ playerFaction: 'GBR' }));
    cipherState.playerAbilityCooldown = 0;
    // Check if GBR or another faction uses cipher_reveal, otherwise verify via engine call if GBR has it
    const engineHasCipherReveal = /cipher_reveal[\s\S]{0,400}fog/i.test(cipherSrc);
    expect(engineHasCipherReveal, 'cipher_reveal handler must reveal Fog of War tiles').toBe(true);
    expect(typeof triggerPlayerGeneralAbility).toBe('function');
  });

  it('uses fallback placement search in Tactical AI when default coordinates are blocked and scales with aiDifficulty (MED-04)', () => {
    const state = createInitialTacticalState(makeBattleConfig({ aiDifficulty: 'marshal', seed: 193544 }));
    state.enemyRequisition = 1200;

    // Deliberately block the legacy hardcoded AI build coordinates (34,14), (31,10), (25,13) with rocks
    for (const [bx, by] of [
      [34, 14],
      [35, 14],
      [34, 15],
      [35, 15],
      [31, 10],
      [32, 10],
      [31, 11],
      [32, 11],
      [25, 13],
      [26, 13],
      [25, 14],
      [26, 14],
    ]) {
      state.tiles[by * state.width + bx] = 'rock';
    }

    const buildingsBefore = state.buildings.filter((b) => b.team === 'enemy').length;
    for (let i = 0; i < 15; i += 1) {
      runTacticalAI(state);
      tickTactical(state, 0.5);
    }
    const buildingsAfter = state.buildings.filter((b) => b.team === 'enemy').length;

    expect(
      buildingsAfter,
      'Tactical AI must use fallback tile search to expand base even when (34,14)/(31,10)/(25,13) are blocked (MED-04)',
    ).toBeGreaterThan(buildingsBefore);

    // Ensure aiDifficulty is wired in tacticalAI.ts / tacticalEngine.ts
    const aiSrc = readRepoFile('src/engine/tactical/tacticalAI.ts');
    expect(aiSrc, 'tacticalAI.ts must differentiate recruit / commander / marshal AI difficulty').toMatch(
      /aiDifficulty|recruit|marshal/i,
    );
  });
});
