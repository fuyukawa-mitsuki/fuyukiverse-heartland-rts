import { describe, expect, it } from 'vitest';
import {
  createInitialTacticalState,
  findSafeSpawnPoint,
  orderUnitsMove,
  tickTactical,
} from '../tacticalEngine';
import { runTacticalAI } from '../tacticalAI';
import { TacticalBattleConfig, UNIT_BLUEPRINTS, UnitKind } from '../tacticalTypes';

const BENCH_CFG: TacticalBattleConfig = {
  mode: 'skirmish',
  victoryMode: 'victory_tower',
  provinceId: 'kursk',
  provinceNameEn: 'Kursk Steppe',
  provinceNameTh: 'ทุ่งหญ้าคูร์สค์',
  biome: 'steppe',
  playerFaction: 'DEU',
  enemyFaction: 'RUS',
  playerIsAttacker: true,
  playerStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 0 },
  enemyStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 0 },
  fortLevel: 0,
  playerAttackMult: 1,
  playerDefenseMult: 1,
  enemyAttackMult: 1,
  enemyDefenseMult: 1,
  seed: 193544,
  aiDifficulty: 'marshal',
};

function spawnAdditionalUnits(
  st: ReturnType<typeof createInitialTacticalState>,
  team: 'player' | 'enemy',
  targetTotalPerTeam: number
) {
  const kinds: UnitKind[] = ['infantry', 'anti_tank', 'mechanized', 'medium_tank', 'artillery'];
  const baseX = team === 'player' ? 10 : 30;
  const baseY = team === 'player' ? 28 : 12;
  const factionId = team === 'player' ? st.config.playerFaction : st.config.enemyFaction;

  let current = st.units.filter((u) => u.team === team).length;
  let idx = 0;
  while (current < targetTotalPerTeam) {
    const kind = kinds[idx % kinds.length];
    const bp = UNIT_BLUEPRINTS[kind];
    const pt = findSafeSpawnPoint(st, baseX + ((idx % 6) - 3), baseY + (Math.floor(idx / 6) - 2), false);
    st.units.push({
      id: `bench_${team}_${st.nextId++}`,
      kind,
      team,
      factionId,
      x: pt.x,
      y: pt.y,
      hp: bp.maxHp,
      maxHp: bp.maxHp,
      cooldown: 0,
      path: [],
      targetEntityId: null,
      attackMoveTarget: null,
      selected: false,
      facing: team === 'player' ? -Math.PI / 4 : (3 * Math.PI) / 4,
      stance: 'normal',
      dead: false,
      repathCooldown: 0,
      suppression: 0,
      xp: 0,
      vetRank: 0,
      inCover: false,
      kills: 0,
      controlGroup: null,
      recoilTimer: 0,
      moveBobPhase: 0,
      patrolOrigin: null,
      patrolTarget: null,
      guardEntityId: null,
      guardAnchor: null,
    });
    current++;
    idx++;
  }
}

function runBattleBenchmark(totalTargetUnits: number, ticks = 300) {
  const st = createInitialTacticalState(BENCH_CFG);
  const perTeam = Math.floor(totalTargetUnits / 2);
  spawnAdditionalUnits(st, 'player', perTeam);
  spawnAdditionalUnits(st, 'enemy', perTeam);

  // Order both armies to clash in the center so spatial hash, A*, separation, and combat all run hot
  const playerIds = st.units.filter((u) => u.team === 'player').map((u) => u.id);
  const enemyIds = st.units.filter((u) => u.team === 'enemy').map((u) => u.id);
  orderUnitsMove(st, playerIds, 20, 20, true, 'wedge');
  orderUnitsMove(st, enemyIds, 20, 20, true, 'line');

  const timesMs: number[] = [];
  for (let i = 0; i < ticks; i++) {
    const t0 = performance.now();
    tickTactical(st, 0.05);
    if (i % 15 === 0) runTacticalAI(st);
    const elapsed = performance.now() - t0;
    timesMs.push(elapsed);
    if (st.winner) break;
  }

  timesMs.sort((a, b) => a - b);
  const p50 = timesMs[Math.floor(timesMs.length * 0.5)] ?? 0;
  const p95 = timesMs[Math.floor(timesMs.length * 0.95)] ?? 0;
  const max = timesMs[timesMs.length - 1] ?? 0;
  return { unitCount: playerIds.length + enemyIds.length, ticksExecuted: timesMs.length, p50, p95, max };
}

describe('Tactical Engine Performance Benchmarks (Small 20 / Medium 60 / Large 120+ Units)', () => {
  it('maintains sub-16.67ms 60 FPS tick budget across Small (20), Medium (60), and Large (120) battles', () => {
    const small = runBattleBenchmark(20, 300);
    const medium = runBattleBenchmark(60, 300);
    const large = runBattleBenchmark(120, 300);

    console.info(
      `[BENCHMARK] Small(${small.unitCount}u): p50=${small.p50.toFixed(3)}ms p95=${small.p95.toFixed(3)}ms max=${small.max.toFixed(3)}ms`
    );
    console.info(
      `[BENCHMARK] Medium(${medium.unitCount}u): p50=${medium.p50.toFixed(3)}ms p95=${medium.p95.toFixed(3)}ms max=${medium.max.toFixed(3)}ms`
    );
    console.info(
      `[BENCHMARK] Large(${large.unitCount}u): p50=${large.p50.toFixed(3)}ms p95=${large.p95.toFixed(3)}ms max=${large.max.toFixed(3)}ms`
    );

    expect(small.unitCount).toBeGreaterThanOrEqual(20);
    expect(medium.unitCount).toBeGreaterThanOrEqual(60);
    expect(large.unitCount).toBeGreaterThanOrEqual(120);

    // Must stay comfortably inside a 60 FPS (16.67ms) frame budget even at 120 active units
    expect(small.p95).toBeLessThan(8);
    expect(medium.p95).toBeLessThan(12);
    expect(large.p95).toBeLessThan(16.67);
  });

  it('maintains sub-16.67ms p95 tick budget on a 512x512 8-player multi-faction bridge battle', () => {
    const slots = (['GBR', 'FRA', 'USA', 'CAN', 'DEU', 'ITA', 'RUS', 'JPN'] as const).map(
      (factionId, i) => ({
        slotId: i,
        factionId,
        allianceTeam: i < 4 ? 1 : 2,
        isHuman: i === 0,
        aiDifficulty: 'commander' as const,
        color: '#1B3B6F',
      })
    );
    const st = createInitialTacticalState({
      ...BENCH_CFG,
      mapSize: 512,
      mapPreset: 'bridge_twin_spans',
      slots,
    });

    const timesMs: number[] = [];
    for (let i = 0; i < 160; i++) {
      const t0 = performance.now();
      tickTactical(st, 0.05);
      timesMs.push(performance.now() - t0);
      if (st.winner) break;
    }

    timesMs.sort((a, b) => a - b);
    const p50 = timesMs[Math.floor(timesMs.length * 0.5)] ?? 0;
    const p95 = timesMs[Math.floor(timesMs.length * 0.95)] ?? 0;
    const max = timesMs[timesMs.length - 1] ?? 0;

    console.info(
      `[BENCHMARK] 512x512 8P (${st.units.length}u, ${st.bridges?.length ?? 0} bridges): p50=${p50.toFixed(3)}ms p95=${p95.toFixed(3)}ms max=${max.toFixed(3)}ms`
    );

    expect(st.width).toBe(512);
    expect(st.slots?.length).toBe(8);
    expect(p95).toBeLessThan(16.67);
  });
});
