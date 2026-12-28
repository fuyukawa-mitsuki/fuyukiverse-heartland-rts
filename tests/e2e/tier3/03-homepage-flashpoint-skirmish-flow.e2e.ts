import { afterEach, describe, expect, it, vi } from 'vitest';
import { runTacticalAI } from '../../../src/engine/tactical/tacticalAI';
import {
  createInitialTacticalState,
  orderUnitsMove,
  queueUnitProduction,
  tickTactical,
} from '../../../src/engine/tactical/tacticalEngine';
import type { ExtendedTacticalBattleConfig } from '../helpers/testUtils';
import { safeImportSrc, stubBrowserGlobals } from '../helpers/testUtils';

describe('Tier 3.3 — Homepage Flashpoint Skirmish -> Tactical Match -> Return + Bilingual Persistence', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('runs Homepage 1-click Flashpoint Skirmish with Thai lang, Marshal AI & River Crossing preset then returns cleanly', async () => {
    const { storage } = stubBrowserGlobals({ initialHash: '#home' });
    vi.resetModules();

    // 1. Verify Thai localization for canonical 1935 Flashpoint factions
    const thaiMod = await safeImportSrc<{
      THAI_NATION_NAMES?: Record<string, { name: string; capital: string }>;
    }>('src/data/thaiNationNames.ts');
    expect(thaiMod?.THAI_NATION_NAMES, 'Missing THAI_NATION_NAMES dictionary').toBeDefined();
    for (const fid of ['RUS', 'MNG', 'GBR', 'HEJ', 'ITA', 'FRA']) {
      expect(thaiMod!.THAI_NATION_NAMES![fid]?.name, `Missing Thai name for flashpoint faction ${fid}`).toMatch(/[\u0E00-\u0E7F]/);
    }

    // 2. Boot gameStore on Homepage, switch to Thai, set AI difficulty = marshal
    const storeMod = await safeImportSrc<{
      useGameStore: {
        getState: () => Record<string, unknown>;
      };
    }>('src/store/gameStore.ts');
    expect(storeMod).not.toBeNull();
    const getStore = () => storeMod!.useGameStore.getState();

    (getStore().goToScreen as (s: string) => void)('home');
    expect(getStore().screen).toBe('home');

    (getStore().setLang as (l: 'en' | 'th') => void)('th');
    expect(getStore().lang).toBe('th');

    const setDiff = getStore().setAiDifficulty as ((d: string) => void) | undefined;
    expect(typeof setDiff, 'gameStore must expose setAiDifficulty').toBe('function');
    setDiff!('marshal');
    expect(getStore().aiDifficulty).toBe('marshal');

    // 3. Launch 1-click Flashpoint Skirmish (Ulaanbaatar Steppe / River Crossing: RUS vs MNG)
    const startFlashpoint = getStore().startQuickFlashpoint as ((cfg: Record<string, unknown>) => void) | undefined;
    expect(typeof startFlashpoint, 'gameStore must expose startQuickFlashpoint(cfg)').toBe('function');

    startFlashpoint!({
      playerFaction: 'RUS',
      enemyFaction: 'MNG',
      biome: 'steppe',
      mapPreset: 'river_crossing',
      aiDifficulty: 'marshal',
      titleEn: 'Ulaanbaatar Front',
      titleTh: 'แนวรบอูลานบาตาร์',
      seed: 193588,
    });

    expect(getStore().screen, 'startQuickFlashpoint must transition to tactical screen').toBe('tactical');
    const cfg = getStore().activeTacticalConfig as ExtendedTacticalBattleConfig | null;
    expect(cfg).not.toBeNull();
    expect(cfg!.mode).toBe('skirmish');
    expect(cfg!.playerFaction).toBe('RUS');
    expect(cfg!.enemyFaction).toBe('MNG');
    expect(cfg!.mapPreset).toBe('river_crossing');
    expect(cfg!.aiDifficulty).toBe('marshal');

    // 4. Run 60 seconds of real live tactical combat on this Flashpoint Skirmish
    const state = createInitialTacticalState(cfg!);
    const waterTiles = state.tiles.filter((t) => t === 'water').length;
    expect(waterTiles, 'river_crossing Flashpoint must include water river tiles').toBeGreaterThanOrEqual(15);

    // Skirmish must keep all 6 units unlocked (no campaign tech-lock!)
    state.playerRequisition = 1500;
    const hq = state.buildings.find((b) => b.team === 'player' && b.kind === 'hq')!;
    expect(queueUnitProduction(state, hq.id, 'air_recon'), 'Quick Skirmish must keep air_recon unlocked').toBe(true);

    // Push player forces toward central VP
    const midVp = state.victoryPoints[1] ?? state.victoryPoints[0];
    orderUnitsMove(
      state,
      state.units.filter((u) => u.team === 'player').map((u) => u.id),
      midVp.gx,
      midVp.gy,
      true,
    );

    for (let step = 0; step < 240; step += 1) {
      if (step % 6 === 0) runTacticalAI(state);
      tickTactical(state, 0.25);
      if (state.winner) break;
    }

    expect(Number.isFinite(state.elapsedSec) && state.elapsedSec > 0).toBe(true);
    expect(state.units.every((u) => Number.isFinite(u.x) && Number.isFinite(u.y) && u.hp > 0)).toBe(true);

    // 5. Return to Homepage and verify bilingual lang persisted in localStorage across reload
    (getStore().goToScreen as (s: string) => void)('home');
    expect(getStore().screen).toBe('home');

    const persisted = JSON.parse(storage.getItem('fv_settings_v1') ?? '{}') as { lang?: string };
    expect(persisted.lang, 'Thai lang preference must persist in fv_settings_v1').toBe('th');

    vi.resetModules();
    const reloadedMod = await import('../../../src/store/gameStore');
    expect(reloadedMod.useGameStore.getState().lang).toBe('th');
  });
});
