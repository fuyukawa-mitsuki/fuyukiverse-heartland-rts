import { afterEach, describe, expect, it, vi } from 'vitest';
import { readRepoFile, safeImportSrc, stubBrowserGlobals } from '../helpers/testUtils';

describe('Tier 1.6 — Graphics Memory Safety, Cartographic Overhaul & Web Audio 2.0 Lifecycle', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('eliminates per-frame PixiJS removeChildren() GPU leak via persistent pooled/keyed containers (CRIT-01)', () => {
    const src = readRepoFile('src/renderers/IsometricBattleRenderer.ts');

    // Must NOT call bare removeChildren() on entity/vp/callout layers every frame inside render()
    expect(
      src,
      'CRIT-01: IsometricBattleRenderer must not call bare this.entityLayer.removeChildren() without pooling/destruction',
    ).not.toMatch(/this\.entityLayer\.removeChildren\(\s*\)/);
    expect(
      src,
      'CRIT-01: IsometricBattleRenderer must not call bare this.vpLayer.removeChildren() without pooling/destruction',
    ).not.toMatch(/this\.vpLayer\.removeChildren\(\s*\)/);
    expect(
      src,
      'CRIT-01: IsometricBattleRenderer must not call bare this.calloutLayer.removeChildren() without pooling/destruction',
    ).not.toMatch(/this\.calloutLayer\.removeChildren\(\s*\)/);

    // Must maintain keyed Maps/pools for retained display objects
    expect(src, 'IsometricBattleRenderer should retain keyed DisplayObject Maps for units/buildings/VPs').toMatch(
      /new Map<string,\s*[^>]+>/,
    );
  });

  it('cleans all 5 window listeners in destroy(), clears keys on blur, gates init/render & normalizes/clamps camera (CRIT-02, HIGH-01, MED-07)', () => {
    const src = readRepoFile('src/renderers/IsometricBattleRenderer.ts');

    // CRIT-02: removeEventListener cleanup in destroy()
    expect(src, 'IsometricBattleRenderer must remove window event listeners in destroy() (CRIT-02)').toMatch(
      /removeEventListener/,
    );
    expect(src, 'IsometricBattleRenderer must clear keysDown on window blur (MED-07)').toMatch(/blur/);

    // HIGH-01: initialized gate & post-await destroyed cleanup
    expect(src, 'IsometricBattleRenderer must guard render() with an initialized flag (HIGH-01)').toMatch(/\binitialized\b/);
    expect(src, 'IsometricBattleRenderer must destroy app if destroyed during async init() (HIGH-01)').toMatch(
      /if\s*\(\s*this\.destroyed\s*\)[\s\S]{0,160}destroy/,
    );

    // MED-07: dt-normalized camera pan (not fixed 12px per frame) + camera clamping
    expect(src, 'IsometricBattleRenderer must not use raw frame-rate-dependent panSpeed = 12').not.toMatch(
      /const\s+panSpeed\s*=\s*12\s*;/,
    );
    expect(src, 'IsometricBattleRenderer must clamp camera pan coordinates (MED-07)').toMatch(/clamp|Math\.max\([\s\S]{0,60}Math\.min/);
  });

  it('fixes half-tile fog/ghost alignment (HIGH-03), uses offscreen blurred Fog texture & adds CoH VFX (Q5)', () => {
    const src = readRepoFile('src/renderers/IsometricBattleRenderer.ts');

    // HIGH-03: Fog and Placement Ghost must center on (gx + 0.5, gy + 0.5), NOT (gx, gy)
    expect(src, 'IsometricBattleRenderer should align tile diamonds to gx + 0.5, gy + 0.5').toMatch(
      /gridToIso\(\s*[^,)]+\+\s*0\.5\s*,\s*[^)]+\+\s*0\.5\s*\)/,
    );

    // Soft offscreen Fog texture (dirty-flagged instead of redrawing 1,600 polygons every frame)
    expect(src, 'IsometricBattleRenderer should render Fog via an offscreen canvas/texture with dirty tracking').toMatch(
      /fogCanvas|fogTexture|fogSprite|fogDirty/i,
    );

    // CoH VFX upgrades: VP radial capture arc, weapon range rings, tread/smoke/shockwave/recoil
    expect(src, 'IsometricBattleRenderer should render VP radial capture arc').toMatch(/\.arc\(|captureProgress/);
    expect(src, 'IsometricBattleRenderer should render weapon range rings').toMatch(/range/i);
    expect(src, 'IsometricBattleRenderer should include shockwave/smoke/tread/recoil VFX').toMatch(
      /shockwave|smoke|tread|recoil|propeller/i,
    );
  });

  it('fixes StrategicMapRenderer ownerHash 2-char collision and hashes blocId in bloc mode (CRIT-05)', () => {
    const src = readRepoFile('src/renderers/StrategicMapRenderer.ts');

    // Legacy bug specifically hashed only charCodeAt(0) and charCodeAt(1)
    const hasLegacyTwoCharBug =
      /own\.charCodeAt\(0\)\s*\*\s*31\s*\+\s*own\.charCodeAt\(1\)/.test(src) &&
      !/own\.charCodeAt\(2\)|for\s*\([^)]*own\.length/.test(src);
    expect(
      hasLegacyTwoCharBug,
      'CRIT-05: StrategicMapRenderer ownerHash still truncates to 2 chars (colliding IRQ/IRN, IND/INC, CHI/CHE/CHL)!',
    ).toBe(false);

    // Must incorporate blocId in hash/revision so invite_bloc repaints Bloc mode
    expect(
      src,
      'CRIT-05: StrategicMapRenderer must include faction blocId in owner/map hash so invite_bloc updates fills',
    ).toMatch(/blocId[\s\S]{0,120}hash|hash[\s\S]{0,200}blocId/i);
  });

  it('fixes StrategicMapRenderer sea-lane clipPath, camera clamp, Thai labels & adds 4th Supply/Frontlines mode (MED-07/08, LOW-04/06, Q5)', () => {
    const src = readRepoFile('src/renderers/StrategicMapRenderer.ts');

    // MED-08: sea-lane layer must NOT be placed inside clipped landGroup
    expect(src, 'MED-08: StrategicMapRenderer must render sea-lanes on an unclipped ocean/overlay layer').toMatch(
      /seaLaneLayer|oceanOverlay|routeLayer|seaOverlay/i,
    );

    // MED-08: highlightKey must track selectedArmy.provinceId
    expect(src, 'MED-08: highlightKey must include selectedArmy provinceId so highlights follow moved armies').toMatch(
      /selectedArmy\?\.provinceId|selArmy\?\.provinceId|army\.provinceId/,
    );

    // LOW-04: syncState must use `lang` (not ignored `_lang`) to localize labels in Thai
    expect(src, 'LOW-04: StrategicMapRenderer.syncState must not ignore _lang parameter').not.toMatch(
      /syncState\([^)]*_lang\s*:\s*Language/,
    );

    // Q5: 4th map mode ('supply' or 'frontlines') & Signal Red active war frontlines
    expect(src, 'StrategicMapRenderer must support 4th Supply/Frontlines map mode').toMatch(/'supply'|'frontlines'/);
    expect(src, 'StrategicMapRenderer must highlight active war frontlines in Signal Red #D92B2B').toMatch(/#D92B2B/i);
  });

  it('prevents mobile/tablet SVG GPU freezes (zero <clipPath> over 10k+ polygons, Hybrid Canvas fills + Vector SVG borders, RDP-simplified landmass)', () => {
    const src = readRepoFile('src/renderers/StrategicMapRenderer.ts');
    expect(src, 'StrategicMapRenderer must NOT use heavy SVG <clipPath> over province polygons on mobile GPUs').not.toContain(
      "svgEl('clipPath'"
    );
    expect(src, 'StrategicMapRenderer must use flat Even-Odd Inverse Ocean Mask').toContain("'fill-rule': 'evenodd'");
    expect(src, 'StrategicMapRenderer must rasterize 10k+ province fills on a Hybrid Canvas + crisp State SVG borders').toContain(
      'STATE_BORDERS_SVG_PATH'
    );
    expect(src, 'StrategicMapRenderer must avoid geometricPrecision Skia slowdown').not.toMatch(
      /shape-rendering['"]?\s*[:=]\s*['"]geometricPrecision/
    );

    const baked = JSON.parse(readRepoFile('src/data/bakedGeoPaths.json')) as { landmassSvgPath: string };
    const cmds = (baked.landmassSvgPath.match(/[MLZ]/g) ?? []).length;
    expect(cmds, `Simplified landmassSvgPath must stay <= 20,000 commands for tablet GPU safety (got ${cmds})`).toBeLessThanOrEqual(20000);
    expect(cmds, 'Simplified landmassSvgPath must retain crisp Natural Earth detail (>= 3,000 commands)').toBeGreaterThanOrEqual(3000);
  });

  it('implements the full Web Audio 2.0 contract in audioService.ts (PROJECT.md §4)', async () => {
    const { audioTracker } = stubBrowserGlobals();
    vi.resetModules();

    const mod = await safeImportSrc<{ audioService: Record<string, unknown> }>('src/services/audioService.ts');
    expect(mod?.audioService).toBeDefined();
    const audio = mod!.audioService;

    const requiredMethods = [
      'setMusicMode',
      'setBiomeAmbience',
      'playRadioAck',
      'playVpCapture',
      'playFlankHit',
      'playRetreatWhistle',
      'playWarHorn',
      'playAtomicDetonation',
    ];
    for (const m of requiredMethods) {
      expect(typeof audio[m], `audioService missing contracted Audio 2.0 method: ${m}()`).toBe('function');
    }

    (audio.setMuted as (m: boolean) => void)(false);
    (audio.unlock as () => void)();

    expect(() => (audio.setMusicMode as (m: string) => void)('homepage')).not.toThrow();
    expect(() => (audio.setMusicMode as (m: string) => void)('strategic')).not.toThrow();
    expect(() => (audio.setMusicMode as (m: string) => void)('tactical')).not.toThrow();
    expect(() => (audio.setBiomeAmbience as (b: string | null) => void)('snow')).not.toThrow();
    expect(() => (audio.setBiomeAmbience as (b: string | null) => void)(null)).not.toThrow();
    expect(() => (audio.playRadioAck as () => void)()).not.toThrow();
    expect(() => (audio.playVpCapture as (f: boolean) => void)(true)).not.toThrow();
    expect(() => (audio.playFlankHit as () => void)()).not.toThrow();
    expect(() => (audio.playRetreatWhistle as () => void)()).not.toThrow();
    expect(() => (audio.playWarHorn as () => void)()).not.toThrow();
    expect(() => (audio.playAtomicDetonation as () => void)()).not.toThrow();

    expect(audioTracker.instances.length, 'audioService must instantiate AudioContext on unlock').toBeGreaterThanOrEqual(1);
    (audio.setMuted as (m: boolean) => void)(true);
  });

  it('fixes audioService unmute-from-initial-mute and visibilitychange auto-suspend/resume (MED-11)', async () => {
    const { audioTracker, setDocumentHidden } = stubBrowserGlobals();
    vi.resetModules();

    const mod = await safeImportSrc<{
      audioService: {
        setMuted: (m: boolean) => void;
        unlock: () => void;
        playClick: () => void;
        isMuted: () => boolean;
      };
    }>('src/services/audioService.ts');
    const audio = mod!.audioService;

    // 1. Boot muted -> user gesture unlocks -> user unmutes later in Settings
    audio.setMuted(true);
    audio.unlock();
    audio.setMuted(false);
    audio.playClick();

    expect(
      audioTracker.instances.length,
      'MED-11: Unmuting after initial-mute boot must create/resume AudioContext instead of staying permanently silent!',
    ).toBeGreaterThanOrEqual(1);

    const ctx = audioTracker.instances[0];
    expect(ctx.state).toBe('running');

    // 2. Background tab / Android app pause via visibilitychange
    setDocumentHidden(true);
    expect(
      ctx.suspendCount,
      'MED-11: Document hidden (visibilitychange) must suspend AudioContext so backgrounded mobile app stops audio!',
    ).toBeGreaterThanOrEqual(1);

    // 3. Return to foreground
    setDocumentHidden(false);
    expect(ctx.resumeCount, 'Returning to foreground should resume AudioContext when unmuted').toBeGreaterThanOrEqual(1);

    audio.setMuted(true);
  });
});
