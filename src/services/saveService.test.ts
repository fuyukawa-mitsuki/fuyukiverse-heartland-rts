import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createInitialStrategicState } from '../engine/strategic/strategicEngine';
import type { StrategicState } from '../engine/strategic/types';

vi.mock('./platformService', () => ({
  isNativeAndroid: vi.fn(() => false),
}));

import { isNativeAndroid } from './platformService';
import {
  deleteSaveSlot,
  exportCampaignJsonFile,
  listSaveSlots,
  loadCampaignFromSlot,
  parseCampaignJson,
  saveCampaignToSlot,
  serializeCampaignJson,
} from './saveService';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: vi.fn((k: string) => (map.has(k) ? map.get(k)! : null)),
    setItem: vi.fn((k: string, v: string) => {
      map.set(k, String(v));
    }),
    removeItem: vi.fn((k: string) => {
      map.delete(k);
    }),
    clear: vi.fn(() => {
      map.clear();
    }),
    get length() {
      return map.size;
    },
    key: vi.fn((idx: number) => Array.from(map.keys())[idx] ?? null),
    _map: map,
  };
}

describe('saveService — Compact v2, Legacy Compatibility, Quota Safety & Export', () => {
  let storage: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.mocked(isNativeAndroid).mockReturnValue(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('achieves >= 4x size reduction vs raw StrategicState JSON with 100% lossless roundtrip', () => {
    const state = createInitialStrategicState('DEU');
    state.day = 127.5;
    state.speed = 2;
    state.nextId = 4321;
    state.factions.DEU.resources = { industry: 999, manpower: 888, oil: 777, politicalPower: 333 };
    state.factions.DEU.unlockedTechs = ['land_1', 'land_2', 'hard_1'];
    state.factions.DEU.activeResearch = { techId: 'land_3', progressDays: 19.5, totalDays: 60 };

    // Mutate several provinces
    const mutatedIds = Object.keys(state.provinces).slice(0, 12);
    for (let i = 0; i < mutatedIds.length; i++) {
      const p = state.provinces[mutatedIds[i]];
      p.owner = i % 2 === 0 ? 'DEU' : 'FRA';
      p.factories = (i % 5) + 1;
      p.forts = i % 4;
      p.hasAirbase = i % 3 === 0;
    }

    const rawBytes = JSON.stringify(state).length;
    const compactJson = serializeCampaignJson(state);
    const compactBytes = compactJson.length;

    expect(rawBytes / compactBytes).toBeGreaterThanOrEqual(4.0);

    const restored = parseCampaignJson(compactJson);
    expect(restored).not.toBeNull();
    expect(restored).toEqual(state);
  });

  it('reads legacy v1 wrapped saves AND raw full-object StrategicState JSON seamlessly', () => {
    const original = createInitialStrategicState('GBR');
    original.day = 55;
    original.factions.GBR.resources.politicalPower = 240;

    // Legacy v1 wrapped format
    const legacyV1 = JSON.stringify({
      format: 'fuyukiverse-heartland-rts-save',
      version: 1,
      exportedAt: '1935-02-25T00:00:00.000Z',
      state: original,
    });
    const fromV1 = parseCampaignJson(legacyV1);
    expect(fromV1).toEqual(original);

    // Raw full StrategicState object
    const fromRaw = parseCampaignJson(JSON.stringify(original));
    expect(fromRaw).toEqual(original);
  });

  it('saves, lists, loads (v2 + legacy v1), and deletes localStorage slots cleanly', () => {
    const state = createInitialStrategicState('JPN');
    state.day = 33;

    const saveRes = saveCampaignToSlot('Pacific Operation', state);
    expect(saveRes.ok).toBe(true);
    expect(saveRes.slot).not.toBeNull();
    expect(saveRes.slot?.name).toBe('Pacific Operation');

    const slots = listSaveSlots();
    expect(slots).toHaveLength(1);
    expect(slots[0].playerFaction).toBe('JPN');
    expect(slots[0].day).toBe(33);

    const loaded = loadCampaignFromSlot(slots[0].id);
    expect(loaded).toEqual(state);

    // Also verify legacy v1 slot already stored in localStorage loads cleanly
    const legacyState = createInitialStrategicState('ITA');
    legacyState.day = 18;
    storage.setItem(
      'fuyukiverse_heartland_saves_v1',
      JSON.stringify([
        {
          id: 'legacy_slot_1',
          name: 'Legacy Rome',
          savedAt: '2025-01-01T00:00:00.000Z',
          playerFaction: 'ITA',
          day: 18,
          state: legacyState,
        },
      ])
    );

    const legacySlots = listSaveSlots();
    expect(legacySlots).toHaveLength(1);
    expect(legacySlots[0].id).toBe('legacy_slot_1');
    expect(loadCampaignFromSlot('legacy_slot_1')).toEqual(legacyState);

    const delRes = deleteSaveSlot('legacy_slot_1');
    expect(delRes.ok).toBe(true);
    expect(listSaveSlots()).toHaveLength(0);
  });

  it('catches QuotaExceededError and SecurityError without throwing', () => {
    const state = createInitialStrategicState('RUS');
    const quotaErr = Object.assign(new Error('Storage quota exceeded'), {
      name: 'QuotaExceededError',
      code: 22,
    });
    storage.setItem.mockImplementationOnce(() => {
      throw quotaErr;
    });

    const res = saveCampaignToSlot('Oversized Slot', state);
    expect(res.ok).toBe(false);
    expect(res.quotaExceeded).toBe(true);
    expect(res.slot).toBeNull();
    expect(res.error).toBeTruthy();

    storage.getItem.mockImplementationOnce(() => {
      throw new Error('SecurityError');
    });
    expect(listSaveSlots()).toEqual([]);

    storage.setItem.mockImplementationOnce(() => {
      throw new Error('SecurityError');
    });
    const delRes = deleteSaveSlot('any_id');
    expect(delRes.ok).toBe(false);
  });

  it('deeply validates parseCampaignJson payloads and fills safe fallbacks for optional fields', () => {
    // Reject invalid / corrupted payloads
    expect(parseCampaignJson('')).toBeNull();
    expect(parseCampaignJson('not json')).toBeNull();
    expect(parseCampaignJson('null')).toBeNull();
    expect(parseCampaignJson('[]')).toBeNull();
    expect(parseCampaignJson('{}')).toBeNull();

    const base = createInitialStrategicState('FRA');

    // Missing factions[playerFaction] -> rejected
    const missingPlayerFaction: Partial<StrategicState> = {
      ...base,
      playerFaction: 'NON_EXISTENT',
    };
    expect(parseCampaignJson(JSON.stringify(missingPlayerFaction))).toBeNull();

    // Empty provinces -> rejected
    expect(parseCampaignJson(JSON.stringify({ ...base, provinces: {} }))).toBeNull();

    // Non-array armies -> rejected
    expect(parseCampaignJson(JSON.stringify({ ...base, armies: 'bad' }))).toBeNull();

    // Negative / NaN day -> rejected
    expect(parseCampaignJson(JSON.stringify({ ...base, day: -5 }))).toBeNull();

    // Partial save omitting optional fields -> hydrated cleanly with safe defaults
    const partialPayload = {
      day: 12,
      playerFaction: 'FRA',
      provinces: {
        paris: base.provinces.paris,
      },
      factions: {
        FRA: {
          id: 'FRA',
          blocId: 'ATO',
          resources: { industry: 100, manpower: 50, oil: 40, politicalPower: 20 },
        },
      },
      armies: [
        {
          id: 'a1',
          factionId: 'FRA',
          provinceId: 'paris',
          infantry: 3,
          armor: 1,
          artillery: 1,
          airSupport: 0,
        },
      ],
    };

    const hydrated = parseCampaignJson(JSON.stringify(partialPayload));
    expect(hydrated).not.toBeNull();
    expect(hydrated!.speed).toBe(1);
    expect(hydrated!.relations).toEqual({});
    expect(hydrated!.newsLog).toEqual([]);
    expect(hydrated!.triggeredEventIds).toEqual([]);
    expect(hydrated!.nextId).toBeGreaterThanOrEqual(1);
    expect(hydrated!.factions.FRA.unlockedTechs).toEqual([]);
    expect(hydrated!.factions.FRA.activeCharacterIds).toEqual([]);
    expect(hydrated!.armies[0].morale).toBe(100);
    expect(hydrated!.armies[0].targetProvinceId).toBeNull();
  });

  it('exportCampaignJsonFile on Web delays URL.revokeObjectURL by 1500ms', async () => {
    vi.useFakeTimers();
    const state = createInitialStrategicState('USA');
    state.day = 10;

    const createObjectURL = vi.fn(() => 'blob:heartland-test-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    const click = vi.fn();
    const remove = vi.fn();
    const fakeAnchor: Record<string, unknown> = {
      href: '',
      download: '',
      style: {},
      click,
      remove,
    };
    const appendChild = vi.fn();
    vi.stubGlobal('document', {
      createElement: vi.fn(() => fakeAnchor),
      body: { appendChild },
    });

    const res = await exportCampaignJsonFile(state, 'custom_save.json');
    expect(res).toEqual({ ok: true, method: 'download', filename: 'custom_save.json' });
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect(fakeAnchor.download).toBe('custom_save.json');

    // Must NOT revoke synchronously or before 1500ms
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1400);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    // Revokes at 1500ms
    vi.advanceTimersByTime(100);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:heartland-test-url');
  });

  it('exportCampaignJsonFile on Native Android uses navigator.share and falls back to clipboard / textarea', async () => {
    vi.mocked(isNativeAndroid).mockReturnValue(true);
    const state = createInitialStrategicState('GBR');

    // 1. navigator.share succeeds
    const shareMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { share: shareMock });
    const shareRes = await exportCampaignJsonFile(state, 'gbr.json');
    expect(shareRes).toEqual({ ok: true, method: 'share', filename: 'gbr.json' });
    expect(shareMock).toHaveBeenCalledTimes(1);

    // 2. navigator.share fails -> falls back to navigator.clipboard.writeText
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {
      share: vi.fn().mockRejectedValue(new Error('Share unavailable')),
      clipboard: { writeText },
    });
    const clipRes = await exportCampaignJsonFile(state, 'gbr_clip.json');
    expect(clipRes).toEqual({ ok: true, method: 'clipboard', filename: 'gbr_clip.json' });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(parseCampaignJson(writeText.mock.calls[0][0])).toEqual(state);

    // 3. No share or clipboard -> falls back to hidden textarea execCommand('copy')
    vi.stubGlobal('navigator', {});
    const fakeTa = {
      value: '',
      style: {},
      setAttribute: vi.fn(),
      focus: vi.fn(),
      select: vi.fn(),
      remove: vi.fn(),
    };
    const execCommand = vi.fn(() => true);
    vi.stubGlobal('document', {
      createElement: vi.fn(() => fakeTa),
      body: { appendChild: vi.fn() },
      execCommand,
    });
    const taRes = await exportCampaignJsonFile(state, 'gbr_ta.json');
    expect(taRes).toEqual({ ok: true, method: 'clipboard', filename: 'gbr_ta.json' });
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(parseCampaignJson(fakeTa.value)).toEqual(state);
  });
});
