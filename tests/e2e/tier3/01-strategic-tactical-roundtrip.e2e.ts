import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROVINCE_BY_ID } from '../../../src/data/worldMap';
import {
  orderArmyMove,
  setRelation,
  tickStrategic,
} from '../../../src/engine/strategic/strategicEngine';
import {
  createInitialTacticalState,
  orderUnitsMove,
  summarizeSurvivingForce,
  tickTactical,
} from '../../../src/engine/tactical/tacticalEngine';
import {
  listSaveSlots,
  parseCampaignJson,
  saveCampaignToSlot,
  serializeCampaignJson,
} from '../../../src/services/saveService';
import type { ExtendedTacticalBattleConfig } from '../helpers/testUtils';
import { safeImportSrc, stubBrowserGlobals } from '../helpers/testUtils';

describe('Tier 3.1 — Strategic <-> Tactical Cross-Layer Roundtrip + Save/Reload Lifecycle', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('propagates Strategic Tech/Character/Atomic/Vision into Tactical Battle, applies result + veterancy back, and round-trips Save -> Reload', async () => {
    stubBrowserGlobals();
    vi.resetModules();

    const storeMod = await safeImportSrc<{
      useGameStore: {
        getState: () => Record<string, unknown>;
      };
    }>('src/store/gameStore.ts');
    expect(storeMod).not.toBeNull();
    const getStore = () => storeMod!.useGameStore.getState();

    // 1. Start Grand Campaign as GBR (has Alan Turing visionBonus, Prometheus, etc.)
    (getStore().startGrandCampaign as (f: string) => void)('GBR');
    const st = getStore().strategic as ReturnType<
      typeof import('../../../src/engine/strategic/strategicEngine').createInitialStrategicState
    >;
    expect(st).not.toBeNull();
    expect(st.playerFaction).toBe('GBR');

    // Grant hard_4 (Atomic Ordinance) + land_2 (Medium Tank) and remove air_1 to verify Campaign tech-gating
    if (!st.factions.GBR.unlockedTechs.includes('hard_4')) {
      st.factions.GBR.unlockedTechs.push('hard_4');
    }
    if (!st.factions.GBR.unlockedTechs.includes('land_2')) {
      st.factions.GBR.unlockedTechs.push('land_2');
    }
    st.factions.GBR.unlockedTechs = st.factions.GBR.unlockedTechs.filter((t) => t !== 'air_1');

    // 2. Stage a direct border clash between GBR and ITA
    const gbrProv = Object.values(st.provinces).find((p) => {
      if (p.owner !== 'GBR') return false;
      const tpl = PROVINCE_BY_ID.get(p.id);
      return tpl ? [...tpl.neighbors, ...tpl.seaLinks].some((n) => st.provinces[n]?.owner === 'ITA') : false;
    });
    // Fallback: pick any GBR province and assign an adjacent neighbor to ITA
    const anchorProv = gbrProv ?? Object.values(st.provinces).find((p) => p.owner === 'GBR' && (PROVINCE_BY_ID.get(p.id)?.neighbors.length ?? 0) > 0)!;
    const targetProvId =
      [...(PROVINCE_BY_ID.get(anchorProv.id)?.neighbors ?? []), ...(PROVINCE_BY_ID.get(anchorProv.id)?.seaLinks ?? [])].find(
        (n) => st.provinces[n]?.owner === 'ITA',
      ) ?? PROVINCE_BY_ID.get(anchorProv.id)!.neighbors[0];
    st.provinces[targetProvId].owner = 'ITA';
    setRelation(st, 'GBR', 'ITA', 'war');

    const atkArmy = st.armies.find((a) => a.factionId === 'GBR')!;
    atkArmy.provinceId = anchorProv.id;
    atkArmy.targetProvinceId = null;
    atkArmy.infantry = 5;
    atkArmy.armor = 2;
    atkArmy.artillery = 1;

    expect(orderArmyMove(st, atkArmy.id, targetProvId)).toBe(true);
    for (let d = 0; d < 10; d += 1) {
      tickStrategic(st, 1);
      if (st.pendingBattle) break;
    }
    expect(st.pendingBattle, 'Marching into hostile ITA province must produce pendingBattle').not.toBeNull();

    // 3. Enter Isometric Tactical Battle and verify cross-layer propagation
    (getStore().enterPendingIsometricBattle as () => void)();
    const cfg = getStore().activeTacticalConfig as ExtendedTacticalBattleConfig | null;
    expect(cfg, 'enterPendingIsometricBattle must create activeTacticalConfig').not.toBeNull();
    expect(cfg!.mode).toBe('campaign');
    expect(cfg!.playerAtomicUnlocked, 'hard_4 tech must propagate playerAtomicUnlocked=true to tactical config').toBe(true);
    expect(
      cfg!.playerVisionBonus ?? 0,
      'Alan Turing / radar visionBonus must propagate playerVisionBonus > 0 to tactical config',
    ).toBeGreaterThan(0);
    expect(
      Array.isArray(cfg!.unlockedUnits) && cfg!.unlockedUnits.length > 0,
      'Campaign tactical config must pass unlockedUnits for tech-gating',
    ).toBe(true);

    // 4. Run real live tactical combat, promote surviving units to Vet II, and finish with player victory
    const tactState = createInitialTacticalState(cfg!);
    const playerUnits = tactState.units.filter((u) => u.team === 'player');
    expect(playerUnits.length).toBeGreaterThan(0);
    orderUnitsMove(
      tactState,
      playerUnits.map((u) => u.id),
      20,
      20,
      true,
    );
    for (let i = 0; i < 40; i += 1) tickTactical(tactState, 0.2);

    // Promote surviving player units to simulate veteran battle performance
    const alivePlayer = tactState.units.filter((u) => u.team === 'player');
    for (const u of alivePlayer) {
      u.vetRank = 2;
      u.xp = 300;
    }
    const playerRemaining = summarizeSurvivingForce(tactState, 'player');
    const survivingPlayerVetAvg =
      alivePlayer.length > 0 ? alivePlayer.reduce((s, u) => s + u.vetRank, 0) / alivePlayer.length : 0;

    // 5. Apply tactical outcome back to Strategic Campaign via applyTacticalResult
    const applyFn = getStore().applyTacticalResult as
      | ((res: {
          winner: 'player' | 'enemy';
          playerRemaining: { infantry: number; armor: number; artillery: number; airSupport: number };
          enemyRemaining: { infantry: number; armor: number; artillery: number; airSupport: number };
          survivingPlayerVetAvg?: number;
          survivingEnemyVetAvg?: number;
        }) => void)
      | undefined;
    expect(typeof applyFn, 'gameStore must expose applyTacticalResult() per PROJECT.md §3').toBe('function');

    applyFn!({
      winner: 'player',
      playerRemaining,
      enemyRemaining: { infantry: 0, armor: 0, artillery: 0, airSupport: 0 },
      survivingPlayerVetAvg,
      survivingEnemyVetAvg: 0,
    });

    const updatedStrat = getStore().strategic as typeof st;
    expect(updatedStrat.pendingBattle, 'pendingBattle must be cleared after applyTacticalResult').toBeNull();
    expect(updatedStrat.provinces[targetProvId].owner, 'Captured province must now belong to GBR').toBe('GBR');

    // Check veterancy/morale carryover on surviving strategic army
    const survivingArmy = updatedStrat.armies.find((a) => a.id === atkArmy.id) as
      | (typeof atkArmy & { veterancy?: number })
      | undefined;
    expect(survivingArmy).toBeDefined();
    expect(
      (survivingArmy!.veterancy ?? 0) > 0 || survivingArmy!.morale >= 90,
      'Surviving tactical veterans must boost strategic army veterancy or morale',
    ).toBe(true);

    // 6. Save -> Export JSON -> Import JSON -> Reload Campaign -> Continue
    const saved = saveCampaignToSlot('Roundtrip Save', updatedStrat);
    expect(saved).not.toBeNull();
    expect(listSaveSlots().length).toBeGreaterThanOrEqual(1);

    const exported = serializeCampaignJson(updatedStrat);
    const reimported = parseCampaignJson(exported);
    expect(reimported).not.toBeNull();

    (getStore().loadCampaignState as (s: typeof st) => void)(reimported!);
    const resumed = getStore().strategic as typeof st;
    expect(resumed.provinces[targetProvId].owner).toBe('GBR');
    expect(resumed.factions.GBR.unlockedTechs).toContain('hard_4');
    expect(resumed.day).toBe(updatedStrat.day);
  });
});
