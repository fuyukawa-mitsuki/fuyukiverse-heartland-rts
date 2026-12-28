import { describe, expect, it } from 'vitest';
import {
  canPlaceBuilding,
  createInitialTacticalState,
  tickTactical,
  updateFogOfWar,
} from '../../../src/engine/tactical/tacticalEngine';
import { makeBattleConfig, makeBuilding, makeProjectile, readRepoFile } from '../helpers/testUtils';

describe('Tier 2.3 — Tactical RTS Boundary & Corner Cases', () => {
  it('never resurrects a dead unit via XP promotion from its own in-flight projectile (HIGH-05)', () => {
    const state = createInitialTacticalState(
      makeBattleConfig({
        playerStartingForce: { infantry: 1, armor: 0, artillery: 0, airSupport: 0 },
        enemyStartingForce: { infantry: 1, armor: 0, artillery: 0, airSupport: 0 },
      }),
    );
    const shooter = state.units.find((u) => u.team === 'player')!;
    const victim = state.units.find((u) => u.team === 'enemy')!;
    state.units = [shooter, victim];

    shooter.x = 18;
    shooter.y = 20;
    shooter.hp = 10;
    shooter.xp = 95; // 1 kill pushes past 100 XP threshold for Vet 1 promotion (+25% HP heal!)
    shooter.vetRank = 0;

    victim.x = 21;
    victim.y = 20;
    victim.hp = 10;

    // Two projectiles landing on the SAME tick:
    // 1. Enemy lethal projectile kills `shooter` first (hp -> -40)
    // 2. Shooter's own in-flight projectile then kills `victim` (would trigger awardUnitXp!)
    state.projectiles.push(
      makeProjectile({
        id: 'proj_kill_shooter',
        team: 'enemy',
        sourceUnitId: victim.id,
        x: shooter.x,
        y: shooter.y,
        targetX: shooter.x,
        targetY: shooter.y,
        damage: 50,
      }),
      makeProjectile({
        id: 'proj_shooter_in_flight',
        team: 'player',
        sourceUnitId: shooter.id,
        x: victim.x,
        y: victim.y,
        targetX: victim.x,
        targetY: victim.y,
        damage: 50,
      }),
    );

    tickTactical(state, 0.1);

    const zombie = state.units.find((u) => u.id === shooter.id);
    expect(zombie, 'Dead unit resurrected as zombie via in-flight projectile XP heal! (HIGH-05)').toBeUndefined();
  });

  it('neutralizes Victory Points at captureProgress === 0 and prevents air_recon from capturing VPs (MED-03)', () => {
    const state = createInitialTacticalState(
      makeBattleConfig({
        playerStartingForce: { infantry: 0, armor: 0, artillery: 0, airSupport: 1 },
        enemyStartingForce: { infantry: 1, armor: 0, artillery: 0, airSupport: 0 },
      }),
    );

    // 1. VP neutralization at 0
    const vp0 = state.victoryPoints[0];
    vp0.owner = 'player';
    vp0.captureProgress = 12;

    const enemyInf = state.units.find((u) => u.team === 'enemy' && u.kind === 'infantry')!;
    enemyInf.x = vp0.gx + 0.5;
    enemyInf.y = vp0.gy + 0.5;
    enemyInf.path = [];
    // Move air_recon away to VP1 for the second check
    const airUnit = state.units.find((u) => u.team === 'player' && u.kind === 'air_recon')!;
    const vp1 = state.victoryPoints[1];
    vp1.owner = null;
    vp1.captureProgress = 0;
    airUnit.x = vp1.gx + 0.5;
    airUnit.y = vp1.gy + 0.5;
    airUnit.path = [];

    // Tick ~2 seconds so enemy drains vp0 past 0 (to around -20, still well above -100)
    for (let i = 0; i < 12; i += 1) tickTactical(state, 0.2);

    expect(vp0.captureProgress).toBeLessThanOrEqual(0);
    expect(vp0.captureProgress).toBeGreaterThan(-100);
    expect(
      vp0.owner,
      `VP drained to ${vp0.captureProgress} must neutralize to null instead of staying 'player' until -100 (MED-03)`,
    ).toBeNull();

    // 2. air_recon hovering over neutral VP1 must not capture it
    expect(
      vp1.captureProgress,
      `air_recon aircraft must not capture ground Victory Points (progress=${vp1.captureProgress})`,
    ).toBe(0);
  });

  it('prevents single-bullet non-splash rifle projectiles from double-dipping adjacent units/buildings (MED-06)', () => {
    const state = createInitialTacticalState(
      makeBattleConfig({
        playerStartingForce: { infantry: 1, armor: 0, artillery: 0, airSupport: 0 },
        enemyStartingForce: { infantry: 2, armor: 0, artillery: 0, airSupport: 0 },
      }),
    );
    const shooter = state.units.find((u) => u.team === 'player')!;
    const enemies = state.units.filter((u) => u.team === 'enemy');
    const primary = enemies[0];
    const bystander = enemies[1];
    state.units = [shooter, primary, bystander];

    primary.x = 20;
    primary.y = 20;
    bystander.x = 20.55; // within legacy Math.max(0.7, 0) splash floor!
    bystander.y = 20;
    const primaryHpBefore = primary.hp;
    const bystanderHpBefore = bystander.hp;

    state.projectiles.push(
      makeProjectile({
        id: 'proj_rifle_single',
        team: 'player',
        sourceUnitId: shooter.id,
        x: primary.x,
        y: primary.y,
        targetX: primary.x,
        targetY: primary.y,
        damage: 25,
        suppressionAmount: 5,
        splashRadius: 0,
      }),
    );

    tickTactical(state, 0.1);

    expect(primary.hp).toBeLessThan(primaryHpBefore);
    expect(
      bystander.hp,
      'Single-bullet (splashRadius=0) shot must NOT deal AoE splash damage to an adjacent bystander (MED-06)',
    ).toBe(bystanderHpBefore);
  });

  it('prevents artillery from blindly auto-acquiring or firing at enemies hidden inside Fog of War (HIGH-09)', () => {
    const state = createInitialTacticalState(
      makeBattleConfig({
        playerStartingForce: { infantry: 0, armor: 0, artillery: 1, airSupport: 0 },
        enemyStartingForce: { infantry: 1, armor: 0, artillery: 0, airSupport: 0 },
      }),
    );
    // Strip buildings so only our artillery & enemy unit determine vision
    state.buildings = [];
    const arty = state.units.find((u) => u.team === 'player' && u.kind === 'artillery')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    state.units = [arty, enemy];

    arty.x = 12;
    arty.y = 20;
    // Distance = 8.0 tiles: INSIDE artillery range (9.5) but OUTSIDE artillery vision (6)
    enemy.x = 20;
    enemy.y = 20;
    enemy.cooldown = 999;

    state.fog.fill(0);
    updateFogOfWar(state);
    expect(state.fog[20 * state.width + 20], 'Enemy tile must be unexplored (fog === 0)').toBe(0);

    const enemyHpBefore = enemy.hp;
    for (let i = 0; i < 20; i += 1) tickTactical(state, 0.2);

    expect(arty.targetEntityId, 'Artillery must not auto-acquire an enemy hidden in Fog of War (HIGH-09)').toBeNull();
    expect(enemy.hp, 'Hidden enemy must not take blind artillery fire through Fog of War (HIGH-09)').toBe(enemyHpBefore);
  });

  it('rejects building placement over occupied unit tiles and forbids chaining off unfinished scaffolds (MED-05)', () => {
    const state = createInitialTacticalState(makeBattleConfig());
    state.playerRequisition = 1000;
    const hq = state.buildings.find((b) => b.team === 'player' && b.kind === 'hq')!;

    // Find a valid buildable tile near HQ first
    let validGx = -1;
    let validGy = -1;
    outer: for (let gy = Math.max(1, hq.gy - 6); gy <= Math.min(state.height - 3, hq.gy + 6); gy += 1) {
      for (let gx = Math.max(1, hq.gx - 6); gx <= Math.min(state.width - 3, hq.gx + 6); gx += 1) {
        if (canPlaceBuilding(state, 'player', 'bunker', gx, gy)) {
          validGx = gx;
          validGy = gy;
          break outer;
        }
      }
    }
    expect(validGx, 'Expected at least one valid buildable spot near HQ').toBeGreaterThanOrEqual(0);

    // 1. Place a ground unit directly inside that footprint -> canPlaceBuilding MUST return false
    const unit = state.units.find((u) => u.team === 'player' && u.kind !== 'air_recon')!;
    unit.x = validGx + 0.5;
    unit.y = validGy + 0.5;
    expect(
      canPlaceBuilding(state, 'player', 'bunker', validGx, validGy),
      'canPlaceBuilding must reject tiles occupied by ground units so units cannot be trapped inside buildings (MED-05)',
    ).toBe(false);

    // 2. Scaffold-chaining rejection: place an unfinished scaffold far from HQ & verify chaining next to it fails
    state.buildings.push(
      makeBuilding({
        id: 'scaffold_only_test',
        team: 'player',
        kind: 'bunker',
        gx: 20,
        gy: 20,
        hp: 50,
        maxHp: 300,
        buildProgress: 0.1, // unfinished scaffold!
      }),
    );
    for (let y = 18; y <= 24; y += 1) {
      for (let x = 18; x <= 24; x += 1) {
        state.tiles[y * state.width + x] = 'ground';
      }
    }
    // Move all units away from (22, 20)
    for (const u of state.units) {
      u.x = 5;
      u.y = 35;
    }
    expect(
      canPlaceBuilding(state, 'player', 'bunker', 22, 20),
      'canPlaceBuilding must forbid chaining new buildings off an unfinished (buildProgress < 1) scaffold (MED-05)',
    ).toBe(false);
  });

  it('preserves MVP unit identity & vetRank when another unit ties on kills (LOW-05)', () => {
    const state = createInitialTacticalState(
      makeBattleConfig({
        playerStartingForce: { infantry: 2, armor: 0, artillery: 0, airSupport: 0 },
        enemyStartingForce: { infantry: 2, armor: 0, artillery: 0, airSupport: 0 },
      }),
    );
    const [u1, u2] = state.units.filter((u) => u.team === 'player');
    const [e1, e2] = state.units.filter((u) => u.team === 'enemy');
    state.units = [u1, u2, e1, e2];

    u1.vetRank = 2;
    u1.kills = 0;
    u2.vetRank = 0;
    u2.kills = 0;
    e1.hp = 5;
    e2.hp = 5;

    // Tick 1: u1 (Vet 2) scores kill #1 -> becomes MVP with vetRank 2
    state.projectiles.push(
      makeProjectile({
        id: 'p_mvp_1',
        team: 'player',
        sourceUnitId: u1.id,
        x: e1.x,
        y: e1.y,
        targetX: e1.x,
        targetY: e1.y,
        damage: 50,
      }),
    );
    tickTactical(state, 0.1);
    expect(state.metrics.mvpUnit?.kills).toBe(1);
    expect(state.metrics.mvpUnit?.vetRank).toBe(2);

    // Tick 2: u2 (Vet 0) ties at 1 kill -> must NOT overwrite u1's vetRank=2 with 0!
    state.projectiles.push(
      makeProjectile({
        id: 'p_mvp_2',
        team: 'player',
        sourceUnitId: u2.id,
        x: e2.x,
        y: e2.y,
        targetX: e2.x,
        targetY: e2.y,
        damage: 50,
      }),
    );
    tickTactical(state, 0.1);
    expect(
      state.metrics.mvpUnit?.vetRank,
      'A different unit tying on kills must NOT overwrite the existing MVP unit vetRank (LOW-05)',
    ).toBe(2);
  });

  it('provides a Cancel / Resume Battle option on forced-retreat confirmation (HIGH-10)', () => {
    const aarSrc = readRepoFile('src/components/AfterActionModal.tsx');
    const tactSrc = readRepoFile('src/components/TacticalView.tsx');
    const hasCancelOnRetreat =
      /onCancel|onResume|cancelRetreat|resumeBattle|showRetreatConfirm/i.test(aarSrc) ||
      /onCancel|onResume|cancelRetreat|resumeBattle|showRetreatConfirm/i.test(tactSrc);

    expect(
      hasCancelOnRetreat,
      'Forced retreat must provide a Cancel / Resume Battle option so accidental clicks never instantly forfeit (HIGH-10)',
    ).toBe(true);
  });

  it('pauses active battles when SettingsDrawer or modals open and blocks hotkey bleed-through (MED-13)', () => {
    const tactSrc = readRepoFile('src/components/TacticalView.tsx');
    // Check that RAF loop / tick checks settingsOpen (or retreat modal) to pause
    expect(
      tactSrc,
      'TacticalView.tsx must pause battle simulation while settingsOpen or retreat modal is open (MED-13)',
    ).toMatch(/settingsOpen[\s\S]{0,200}tickTactical|paused[\s\S]{0,120}settingsOpen|settingsOpen\s*\|\|/);

    // Check that keydown handler early-returns when settingsOpen / modal is open
    expect(
      tactSrc,
      'TacticalView.tsx keydown handler must ignore hotkeys while settingsOpen / modals are open (MED-13)',
    ).toMatch(/if\s*\([^)]*settingsOpen[^)]*\)\s*return/);
  });
});
