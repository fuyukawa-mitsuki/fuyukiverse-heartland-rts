import { afterEach, describe, expect, it, vi } from 'vitest';
import { ALL_FACTION_IDS, FACTIONS } from '../../../src/data/factions';
import {
  fileExists,
  readRepoFile,
  readRepoFileSafe,
  safeImportSrc,
  stubBrowserGlobals,
} from '../helpers/testUtils';

const THAI_CHAR_RE = /[\u0E00-\u0E7F]/;

describe('Tier 1.3 — Swiss Editorial Homepage, Dual-Entry Routing, Store Contracts & EN/TH Parity', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('implements Swiss Editorial HomePage.tsx with FuyukiVerse lockups, 1935 Conrad/Mackinder lore, 5 Blocs, Sprites & Flashpoint CTAs', () => {
    const src = readRepoFileSafe('src/components/HomePage.tsx');
    expect(src, 'Missing M5 deliverable src/components/HomePage.tsx').not.toBeNull();

    // Official relative FuyukiVerse brand assets
    expect(src, 'HomePage.tsx must render ./brand/fv-logo.svg').toContain('./brand/fv-logo.svg');
    expect(src, 'HomePage.tsx must render ./brand/fv-network-compact.svg').toContain('./brand/fv-network-compact.svg');
    // Swiss International Typographic tokens
    expect(src).toMatch(/#F4F2EC|swiss-paper/i);
    expect(src).toMatch(/#D92B2B|swiss-red/i);
    // Uses local sprites (zero Pixi/50m bloat)
    expect(src, 'HomePage.tsx should showcase local ./sprites/ visuals').toContain('./sprites/');
    expect(src, 'HomePage.tsx must not eagerly import pixi.js').not.toMatch(/from\s+['"]pixi\.js['"]/);
    expect(src, 'HomePage.tsx must not eagerly import worldMap/generatedProvinces').not.toMatch(/generatedProvinces|worldMap/);
    // Canonical 1935 Lore + Flashpoint quick skirmish wiring
    expect(src, 'HomePage.tsx should reference Conrad / Mackinder / Heartland lore or i18n keys').toMatch(
      /Conrad|Mackinder|Heartland|startQuickFlashpoint|flashpoint/i,
    );
  });

  it('implements adaptive Web/Android routing, React.lazy splitting, hash routing & modal-first Back confirmation in App.tsx', () => {
    const appSrc = readRepoFile('src/App.tsx');
    expect(appSrc, 'App.tsx must use React.lazy for code splitting').toMatch(/React\.lazy|\blazy\s*\(/);
    expect(appSrc, 'App.tsx must wrap lazy routes in Suspense').toContain('Suspense');
    expect(appSrc, 'App.tsx must adapt entry based on isNativeAndroid()').toContain('isNativeAndroid');
    expect(appSrc, 'App.tsx must support hash routing (#home / #play)').toMatch(/location\.hash|hashchange/i);
    expect(appSrc, 'App.tsx must route to HomePage when screen === "home"').toContain('HomePage');
    // Modal-first Back handling (HIGH-10)
    expect(appSrc, 'App.tsx must guard hardware Back / open modals before exiting active game').toMatch(
      /fieldManualOpen|settingsOpen|confirm|pending|modal/i,
    );
  });

  it('provides offline FieldManualModal.tsx for Android APK and integrates FuyukiVerse Logo in TitleScreen & DispatchCurtain', () => {
    const manual = readRepoFileSafe('src/components/FieldManualModal.tsx');
    expect(manual, 'Missing M5 deliverable src/components/FieldManualModal.tsx').not.toBeNull();
    expect(manual, 'FieldManualModal.tsx must not rely on external CDN resources').not.toMatch(/fonts\.googleapis|unpkg\.com|cdn\.jsdelivr/);

    const title = readRepoFile('src/components/TitleScreen.tsx');
    expect(title, 'TitleScreen.tsx must render FuyukiVerse brand SVG (./brand/fv-symbol.svg or ./brand/fv-logo.svg)').toMatch(
      /\.\/brand\/fv-(symbol|logo)\.svg/,
    );
    expect(title, 'TitleScreen.tsx should expose Field Manual / About trigger').toMatch(/FieldManual|setFieldManualOpen|fieldManual/i);

    const curtain = readRepoFile('src/components/DispatchCurtain.tsx');
    expect(curtain, 'DispatchCurtain.tsx must display FuyukiVerse symbol/logo').toMatch(/\.\/brand\/fv-(symbol|logo)\.svg/);
  });

  it('localizes ALL 54 canonical nation names and capitals into genuine Thai script via thaiNationNames.ts & factions.ts', async () => {
    const thaiMod = await safeImportSrc<{
      THAI_NATION_NAMES?: Record<string, { name: string; capital: string }>;
    }>('src/data/thaiNationNames.ts');

    expect(thaiMod, 'Missing M3 contract module src/data/thaiNationNames.ts').not.toBeNull();
    expect(thaiMod!.THAI_NATION_NAMES, 'thaiNationNames.ts must export THAI_NATION_NAMES').toBeDefined();

    const map = thaiMod!.THAI_NATION_NAMES!;
    const missingIds: string[] = [];
    const nonThaiNames: string[] = [];
    const nonThaiCapitals: string[] = [];

    for (const id of ALL_FACTION_IDS) {
      const entry = map[id];
      if (!entry) {
        missingIds.push(id);
        continue;
      }
      if (!THAI_CHAR_RE.test(entry.name)) nonThaiNames.push(`${id}:${entry.name}`);
      if (!THAI_CHAR_RE.test(entry.capital)) nonThaiCapitals.push(`${id}:${entry.capital}`);
    }

    expect(missingIds, `THAI_NATION_NAMES missing faction IDs: ${missingIds.join(', ')}`).toEqual([]);
    expect(nonThaiNames, `THAI_NATION_NAMES has non-Thai nation names: ${nonThaiNames.slice(0, 5).join(', ')}`).toEqual([]);
    expect(nonThaiCapitals, `THAI_NATION_NAMES has non-Thai capitals: ${nonThaiCapitals.slice(0, 5).join(', ')}`).toEqual([]);

    // Verify FACTIONS registry actually wires Thai names instead of duplicating English
    let wiredThaiCount = 0;
    for (const id of ALL_FACTION_IDS) {
      const f = FACTIONS[id];
      if (THAI_CHAR_RE.test(f.name.th) && THAI_CHAR_RE.test(f.capitalName.th)) {
        wiredThaiCount += 1;
      }
    }
    expect(wiredThaiCount, 'All 54 FACTIONS entries must wire localized Thai name.th & capitalName.th').toBe(54);
  });

  it('provides modular bilingual dictionaries (strategicI18n.ts, tacticalI18n.ts, i18n.ts) with EN/TH parity', async () => {
    const stratI18n = await safeImportSrc<{
      STRATEGIC_I18N?: { en: Record<string, string>; th: Record<string, string> };
    }>('src/data/strategicI18n.ts');
    expect(stratI18n?.STRATEGIC_I18N, 'Missing STRATEGIC_I18N in src/data/strategicI18n.ts').toBeDefined();
    const stratEnKeys = Object.keys(stratI18n!.STRATEGIC_I18N!.en);
    const stratThKeys = Object.keys(stratI18n!.STRATEGIC_I18N!.th);
    expect(stratEnKeys.length).toBeGreaterThanOrEqual(8);
    expect(stratThKeys.sort()).toEqual(stratEnKeys.sort());
    expect(Object.values(stratI18n!.STRATEGIC_I18N!.th).some((v) => THAI_CHAR_RE.test(v))).toBe(true);

    const tactI18n = await safeImportSrc<{
      TACTICAL_I18N?: { en: Record<string, string>; th: Record<string, string> };
    }>('src/data/tacticalI18n.ts');
    expect(tactI18n?.TACTICAL_I18N, 'Missing TACTICAL_I18N in src/data/tacticalI18n.ts').toBeDefined();
    const tactEnKeys = Object.keys(tactI18n!.TACTICAL_I18N!.en);
    const tactThKeys = Object.keys(tactI18n!.TACTICAL_I18N!.th);
    expect(tactEnKeys.length).toBeGreaterThanOrEqual(8);
    expect(tactThKeys.sort()).toEqual(tactEnKeys.sort());
    expect(Object.values(tactI18n!.TACTICAL_I18N!.th).some((v) => THAI_CHAR_RE.test(v))).toBe(true);

    const i18nSrc = readRepoFile('src/data/i18n.ts');
    expect(i18nSrc, 'i18n.ts should integrate strategicI18n & tacticalI18n').toMatch(/strategicI18n|tacticalI18n/);
  });

  it('fulfills gameStore.ts M2/M5 contract (home screen, aiDifficulty, fieldManualOpen, startQuickFlashpoint, applyTacticalResult)', async () => {
    stubBrowserGlobals();
    const storeMod = await safeImportSrc<{
      useGameStore: {
        getState: () => Record<string, unknown>;
        setState: (partial: Record<string, unknown>) => void;
      };
    }>('src/store/gameStore.ts');
    expect(storeMod).not.toBeNull();
    const st = storeMod!.useGameStore.getState();

    expect(['recruit', 'commander', 'marshal'], 'gameStore must expose aiDifficulty').toContain(st.aiDifficulty);
    expect(typeof st.setAiDifficulty, 'gameStore must expose setAiDifficulty').toBe('function');
    expect(typeof st.fieldManualOpen, 'gameStore must expose fieldManualOpen boolean').toBe('boolean');
    expect(typeof st.setFieldManualOpen, 'gameStore must expose setFieldManualOpen').toBe('function');
    expect(typeof st.startQuickFlashpoint, 'gameStore must expose startQuickFlashpoint').toBe('function');
    expect(typeof st.applyTacticalResult, 'gameStore must expose applyTacticalResult').toBe('function');

    // Exercise state mutations
    (st.setAiDifficulty as (d: string) => void)('marshal');
    expect(storeMod!.useGameStore.getState().aiDifficulty).toBe('marshal');

    (st.setFieldManualOpen as (o: boolean) => void)(true);
    expect(storeMod!.useGameStore.getState().fieldManualOpen).toBe(true);
    (st.setFieldManualOpen as (o: boolean) => void)(false);

    (st.goToScreen as (s: string) => void)('home');
    expect(storeMod!.useGameStore.getState().screen).toBe('home');
  });

  it('persists lang preference inside fv_settings_v1 in localStorage across reload (LOW-03)', async () => {
    const { storage } = stubBrowserGlobals();
    vi.resetModules();

    const mod1 = await import('../../../src/store/gameStore');
    mod1.useGameStore.getState().setLang('th');

    const persistedRaw = storage.getItem('fv_settings_v1');
    expect(persistedRaw, 'fv_settings_v1 must be written to localStorage when setLang() is called').not.toBeNull();
    const parsed = JSON.parse(persistedRaw!) as { lang?: string };
    expect(parsed.lang, 'fv_settings_v1 must persist lang: "th"').toBe('th');

    // Reload module cleanly while keeping the same localStorage
    vi.resetModules();
    const mod2 = await import('../../../src/store/gameStore');
    expect(mod2.useGameStore.getState().lang, 'Reloaded gameStore must restore persisted lang: "th"').toBe('th');
    expect(fileExists('src/store/gameStore.ts')).toBe(true);
  });
});
