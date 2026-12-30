import { afterEach, describe, expect, it, vi } from 'vitest';
import { runTacticalAI } from '../../../src/engine/tactical/tacticalAI';
import {
  assignControlGroup,
  createInitialTacticalState,
  orderUnitsGuard,
  orderUnitsMove,
  orderUnitsPatrol,
  selectControlGroup,
  setTacticalFormation,
  setTacticalSpeed,
  startFieldUpgrade,
  tickTactical,
} from '../../../src/engine/tactical/tacticalEngine';
import {
  listTacticalSaves,
  loadTacticalBattle,
  quickLoadTacticalBattle,
  quickSaveTacticalBattle,
  saveTacticalBattle,
} from '../../../src/services/tacticalSaveService';
import type { ExtendedTacticalBattleConfig } from '../helpers/testUtils';
import { safeImportSrc, stubBrowserGlobals } from '../helpers/testUtils';

describe('Tier 3.4 — Full RTS Completion Lifecycle (Commands, Upgrades, Zero-Cheat AI, Save/Load, Accessibility, Victory)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('completes a full start-to-finish match with Patrol/Guard/Formations, Field Upgrades, Tactical Save/Load, Accessibility persistence, and Victory', async () => {
    const { storage } = stubBrowserGlobals({ initialHash: '#home' });
    vi.resetModules();

    // 1. Configure Accessibility settings & verify localStorage persistence
    const storeMod = await safeImportSrc<{
      useGameStore: {
        getState: () => Record<string, unknown>;
      };
    }>('src/store/gameStore.ts');
    expect(storeMod).not.toBeNull();
    const getStore = () => storeMod!.useGameStore.getState();

    (getStore().setPanSpeed as (v: number) => void)(1.5);
    (getStore().setHealthBarMode as (m: string) => void)('damaged');
    (getStore().setColorblindPalette as (b: boolean) => void)(true);

    expect(getStore().panSpeed).toBe(1.5);
    expect(getStore().healthBarMode).toBe('damaged');
    expect(getStore().colorblindPalette).toBe(true);
    expect(storage.getItem('fv_settings_v1')).toContain('"colorblindPalette":true');

    // 2. Launch Annihilation Victory Tower Skirmish via store
    const startSkirmish = getStore().startSkirmishBattle as (
      p: string,
      e: string,
      b: string,
      opts?: Record<string, unknown>
    ) => void;
    startSkirmish('DEU', 'RUS', 'plains', {
      aiDifficulty: 'commander',
      mapPreset: 'standard',
      victoryMode: 'victory_tower',
    });
    expect(getStore().screen).toBe('tactical');
    const cfg = getStore().activeTacticalConfig as ExtendedTacticalBattleConfig;
    expect(cfg).not.toBeNull();

    // 3. Issue Formations, Patrol, Guard, Control Group 7, Speed 2x, and Field Upgrade
    const st = createInitialTacticalState(cfg);
    st.playerMunitions = 200;
    st.playerFuel = 120;
    setTacticalFormation(st, 'wedge');
    setTacticalSpeed(st, 2);

    const pUnits = st.units.filter((u) => u.team === 'player');
    expect(pUnits.length).toBeGreaterThanOrEqual(4);
    pUnits[0].selected = true;
    pUnits[1].selected = true;
    expect(assignControlGroup(st, 7)).toBe(2);
    expect(selectControlGroup(st, 7).count).toBe(2);

    expect(orderUnitsPatrol(st, [pUnits[0].id], 18, 22)).toBe(1);
    expect(orderUnitsGuard(st, [pUnits[1].id], { entityId: pUnits[0].id, x: pUnits[0].x, y: pUnits[0].y })).toBe(1);
    expect(startFieldUpgrade(st, 'player', 'infantry_weapons')).toBe(true);

    // Run 6 real seconds (12 game seconds at 2x speed) so upgrade finishes and AI acts
    for (let i = 0; i < 120; i++) {
      tickTactical(st, 0.05);
      if (i % 10 === 0) runTacticalAI(st);
    }
    expect(st.playerUpgrades).toContain('infantry_weapons');

    // 4. Mid-Battle Quick-Save (F5) + Slot 2 Save + Resume via store
    expect(quickSaveTacticalBattle(st).ok).toBe(true);
    expect(saveTacticalBattle(st, 'slot_2', 'Mid-Battle Wedge Push').ok).toBe(true);
    expect(listTacticalSaves().length).toBe(2);

    const resumedSlot = loadTacticalBattle('slot_2');
    expect(resumedSlot).not.toBeNull();
    const quickSlot = quickLoadTacticalBattle();
    expect(quickSlot).not.toBeNull();

    const resumeFn = getStore().resumeSavedTacticalBattle as (s: typeof st) => void;
    resumeFn(resumedSlot!.state);
    expect(getStore().screen).toBe('tactical');
    expect(getStore().pendingLoadedTacticalState).not.toBeNull();

    // 5. Capture all 3 Victory Towers on restored state and verify clean victory completion
    const restored = resumedSlot!.state;
    restored.units = restored.units.filter((u) => u.team === 'player');
    for (const vp of restored.victoryPoints) {
      vp.owner = 'player';
      vp.captureProgress = 100;
    }
    // Move units toward center and bleed enemy tickets to 0
    orderUnitsMove(
      restored,
      restored.units.map((u) => u.id),
      20,
      20,
      true
    );
    restored.enemyTickets = 12;
    for (let i = 0; i < 120; i++) {
      tickTactical(restored, 0.05);
      if (restored.winner) break;
    }
    expect(restored.winner).toBe('player');
  });
});
