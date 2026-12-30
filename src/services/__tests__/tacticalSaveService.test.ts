import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createInitialTacticalState,
  orderUnitsPatrol,
  setTacticalFormation,
  setTacticalSpeed,
  startFieldUpgrade,
  tickTactical,
} from '../../engine/tactical/tacticalEngine';
import { TacticalBattleConfig } from '../../engine/tactical/tacticalTypes';
import {
  deleteTacticalSave,
  listTacticalSaves,
  loadTacticalBattle,
  parseTacticalSaveJson,
  quickLoadTacticalBattle,
  quickSaveTacticalBattle,
  saveTacticalBattle,
} from '../tacticalSaveService';

const SAVE_TEST_CFG: TacticalBattleConfig = {
  mode: 'skirmish',
  victoryMode: 'annihilation',
  provinceId: 'tokyo',
  provinceNameEn: 'Tokyo',
  provinceNameTh: 'โตเกียว',
  biome: 'urban',
  playerFaction: 'JPN',
  enemyFaction: 'USA',
  playerIsAttacker: true,
  playerStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 0 },
  enemyStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 0 },
  fortLevel: 0,
  playerAttackMult: 1,
  playerDefenseMult: 1,
  enemyAttackMult: 1,
  enemyDefenseMult: 1,
  seed: 193599,
};

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    get length() {
      return store.size;
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
  };
}

describe('Mid-Battle Tactical Save / Load Service (5 Slots + F5/F9 Quick-Save)', () => {
  beforeEach(() => {
    const storage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });
    vi.stubGlobal('localStorage', storage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('round-trips full TacticalState including RLE fog, patrol stance, formation, speed, and active upgrades', () => {
    const st = createInitialTacticalState(SAVE_TEST_CFG);
    st.playerMunitions = 200;
    st.playerFuel = 150;
    setTacticalFormation(st, 'wedge');
    setTacticalSpeed(st, 1.5);
    startFieldUpgrade(st, 'player', 'infantry_weapons');

    const unit = st.units.find((u) => u.team === 'player')!;
    orderUnitsPatrol(st, [unit.id], 20, 20);
    tickTactical(st, 0.2);

    const fogSnapshot = Array.from(st.fog);
    const saveRes = quickSaveTacticalBattle(st);
    expect(saveRes.ok).toBe(true);
    expect(saveRes.meta?.isQuickSave).toBe(true);

    const loaded = quickLoadTacticalBattle();
    expect(loaded).not.toBeNull();
    expect(loaded!.state.formation).toBe('wedge');
    expect(loaded!.state.gameSpeed).toBe(1.5);
    expect(loaded!.state.playerActiveUpgrade?.upgradeId).toBe('infantry_weapons');
    expect(Array.from(loaded!.state.fog)).toEqual(fogSnapshot);

    const loadedUnit = loaded!.state.units.find((u) => u.id === unit.id)!;
    expect(loadedUnit.stance).toBe('patrol');
    expect(loadedUnit.patrolTarget).not.toBeNull();

    // Ensure loaded state simulates cleanly with lazy walkability cache rebuild
    expect(() => tickTactical(loaded!.state, 0.1)).not.toThrow();
  });

  it('supports 5 named save slots plus quick-save and clean slot deletion', () => {
    const st = createInitialTacticalState(SAVE_TEST_CFG);
    expect(quickSaveTacticalBattle(st).ok).toBe(true);
    for (let i = 1; i <= 5; i++) {
      const res = saveTacticalBattle(st, `slot_${i}`, `Operation ${i}`);
      expect(res.ok).toBe(true);
    }

    const list = listTacticalSaves();
    expect(list.length).toBe(6); // quick + 5 slots
    expect(list[0].id).toBe('quick');

    expect(loadTacticalBattle('slot_3')?.name).toBe('Operation 3');
    expect(deleteTacticalSave('slot_3')).toBe(true);
    expect(loadTacticalBattle('slot_3')).toBeNull();
    expect(listTacticalSaves().length).toBe(5);
  });

  it('rejects corrupt JSON safely and handles QuotaExceededError gracefully', () => {
    expect(parseTacticalSaveJson('not-valid-json')).toBeNull();
    expect(parseTacticalSaveJson(JSON.stringify({ format: 'wrong' }))).toBeNull();

    const st = createInitialTacticalState(SAVE_TEST_CFG);
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => null,
        setItem: () => {
          const err = new Error('QuotaExceededError');
          err.name = 'QuotaExceededError';
          throw err;
        },
        removeItem: () => {},
      },
    });

    const failRes = saveTacticalBattle(st, 'slot_1');
    expect(failRes.ok).toBe(false);
    expect(failRes.quotaExceeded).toBe(true);
  });
});
