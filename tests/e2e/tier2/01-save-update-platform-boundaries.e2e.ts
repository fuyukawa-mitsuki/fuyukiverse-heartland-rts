import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialStrategicState, tickStrategic } from '../../../src/engine/strategic/strategicEngine';
import {
  deleteSaveSlot,
  listSaveSlots,
  parseCampaignJson,
  saveCampaignToSlot,
  serializeCampaignJson,
} from '../../../src/services/saveService';
import { checkForAndroidUpdate } from '../../../src/services/updateService';
import { readRepoFile, stubBrowserGlobals } from '../helpers/testUtils';

describe('Tier 2.1 — Save, Update & Platform Boundary Cases', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('rejects corrupt/partial campaign JSON cleanly without throwing and restores valid legacy saves (HIGH-12)', () => {
    expect(parseCampaignJson('')).toBeNull();
    expect(parseCampaignJson('{not-json')).toBeNull();
    expect(parseCampaignJson('{}')).toBeNull();
    expect(parseCampaignJson(JSON.stringify({ day: 5, playerFaction: 'GBR' }))).toBeNull();
    // Missing playerFaction inside factions map (partial JSON crash vector from HIGH-12)
    expect(
      parseCampaignJson(
        JSON.stringify({
          day: 5,
          playerFaction: 'GBR',
          provinces: { london: { id: 'london', owner: 'GBR' } },
          factions: {},
          armies: [],
        }),
      ),
    ).toBeNull();
    // Missing relations / non-array armies
    expect(
      parseCampaignJson(
        JSON.stringify({
          day: 5,
          playerFaction: 'GBR',
          provinces: { london: { id: 'london', owner: 'GBR' } },
          factions: { GBR: { id: 'GBR', blocId: 'ATO', resources: { industry: 100, manpower: 100, oil: 100, politicalPower: 100 }, unlockedTechs: [], activeResearch: null, activeCharacterIds: [] } },
          armies: 'invalid',
        }),
      ),
    ).toBeNull();

    // Valid legacy full-format JSON save MUST still import cleanly
    const legacy = createInitialStrategicState('FRA');
    tickStrategic(legacy, 2);
    const legacyRaw = JSON.stringify(legacy);
    const restoredLegacy = parseCampaignJson(legacyRaw);
    expect(restoredLegacy, 'Legacy full-format StrategicState JSON must still be parseable').not.toBeNull();
    expect(restoredLegacy!.playerFaction).toBe('FRA');
    expect(restoredLegacy!.day).toBe(legacy.day);
  });

  it('handles localStorage QuotaExceededError gracefully in saveCampaignToSlot without uncaught exceptions (HIGH-12)', () => {
    // Enforce a tiny 4 KB quota so setItem throws QuotaExceededError
    const { storage } = stubBrowserGlobals({ quotaBytes: 4096 });
    const state = createInitialStrategicState('GBR');

    let threw = false;
    let result: unknown;
    try {
      result = saveCampaignToSlot('Quota Test Slot', state);
    } catch {
      threw = true;
    }

    expect(
      threw,
      'saveCampaignToSlot MUST catch localStorage QuotaExceededError instead of crashing the app (HIGH-12)',
    ).toBe(false);
    // Verify storage was not left corrupted and listSaveSlots still works
    expect(Array.isArray(listSaveSlots())).toBe(true);
    expect(storage.getUsedBytes()).toBeLessThanOrEqual(4096);
    expect(result === null || typeof result === 'object').toBe(true);
  });

  it('deletes save slots cleanly and survives storage errors in deleteSaveSlot (HIGH-12)', () => {
    const { storage } = stubBrowserGlobals();
    const state = createInitialStrategicState('USA');
    const saved = saveCampaignToSlot('Slot Alpha', state);
    expect(saved).not.toBeNull();
    const slotId = (saved as { id?: string; slot?: { id: string } }).id ?? (saved as { slot?: { id: string } }).slot?.id;
    expect(slotId).toBeTruthy();

    expect(listSaveSlots().length).toBe(1);
    deleteSaveSlot(slotId!);
    expect(listSaveSlots().length).toBe(0);

    // Even if storage rejects writes, deleteSaveSlot must not throw uncaught
    storage.setQuotaBytes(0);
    expect(() => deleteSaveSlot('nonexistent')).not.toThrow();

    // Also verify serializeCampaignJson handles special characters / fresh state
    const json = serializeCampaignJson(state);
    expect(json.length).toBeGreaterThan(100);
  });

  it('handles updateService semver downgrades, equal versions, and HTTP/network failures cleanly (HIGH-11)', async () => {
    stubBrowserGlobals();

    // Equal version & build => hasUpdate === false
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          tag_name: 'v1.2.1',
          name: 'FuyukiVerse 1935 v1.2.1 (Build 1)',
          html_url: 'https://github.com/fuyukawa-mitsuki/fuyukiverse-heartland-rts/releases/tag/latest',
          assets: [
            {
              name: 'FuyukiVerse-1935-latest.apk',
              browser_download_url: 'https://example.invalid/FuyukiVerse-1935-latest.apk',
            },
          ],
        }),
      })),
    );
    const same = await checkForAndroidUpdate(2000);
    expect(same).not.toBeNull();
    expect(same!.hasUpdate).toBe(false);

    // Older semver (v1.1.9) with higher build number (Build 99) must NOT falsely prompt downgrade
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          tag_name: 'v1.1.9',
          name: 'FuyukiVerse 1935 v1.1.9 (Build 99)',
          html_url: 'https://github.com/fuyukawa-mitsuki/fuyukiverse-heartland-rts/releases/tag/latest',
          assets: [
            {
              name: 'FuyukiVerse-1935-latest.apk',
              browser_download_url: 'https://example.invalid/FuyukiVerse-1935-latest.apk',
            },
          ],
        }),
      })),
    );
    const older = await checkForAndroidUpdate(2000);
    expect(older).not.toBeNull();
    expect(older!.hasUpdate, 'Older semver v1.1.9 must not be considered newer than v1.2.1').toBe(false);

    // HTTP 500 or rejected fetch => null without throwing
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })));
    expect(await checkForAndroidUpdate(2000)).toBeNull();

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('offline');
    }));
    expect(await checkForAndroidUpdate(2000)).toBeNull();
  });

  it('guards platformService backButton listener against async StrictMode race and provides safe external URL open (HIGH-13)', () => {
    const src = readRepoFile('src/services/platformService.ts');
    // Must track cancellation/disposal so unmounting before addListener resolves removes the handle immediately
    expect(
      src,
      'platformService.ts must track cancelled/disposed flag inside initNativeAndroidShell to prevent backButton listener leak (HIGH-13)',
    ).toMatch(/cancelled|disposed|aborted|active/i);

    // External URL opener should handle Android WebView fallback (anchor click or Browser/location) instead of bare window.open only
    expect(
      src,
      'platformService.ts openExternalUrl should include anchor fallback or Capacitor Browser support for Android APK downloads',
    ).toMatch(/createElement\(['"]a['"]\)|Browser\.open|location\.href/);
  });

  it('applies global env(safe-area-inset-*) and 100dvh mobile layout boundaries across CSS & views (HIGH-13, MED-12)', () => {
    const css = readRepoFile('src/index.css');
    expect(css, 'src/index.css must define global env(safe-area-inset-top/bottom/left/right) utilities (HIGH-13)').toContain(
      'safe-area-inset',
    );

    const stratView = readRepoFile('src/components/StrategicView.tsx');
    expect(stratView, 'StrategicView.tsx must use dvh instead of 100vh/52vh (MED-12)').not.toMatch(/\b(100|52)vh\b/);

    const skirmish = readRepoFile('src/components/SkirmishSetup.tsx');
    expect(
      skirmish,
      'SkirmishSetup.tsx must not clip top on short landscape phones via overflow-y-auto + items-center (MED-12)',
    ).not.toMatch(/overflow-y-auto[^\n"]*items-center|items-center[^\n"]*overflow-y-auto/);

    const tactical = readRepoFile('src/components/TacticalView.tsx');
    // VP ticket bar must remain visible on <640px mobile phones (not hidden sm:flex on the main VP bar)
    expect(
      tactical,
      'TacticalView.tsx must keep VP ticket bar visible on mobile portrait viewports instead of hiding it with hidden sm:flex (MED-12)',
    ).not.toMatch(/hidden\s+sm:flex[\s\S]{0,120}playerTickets/);
  });
});
