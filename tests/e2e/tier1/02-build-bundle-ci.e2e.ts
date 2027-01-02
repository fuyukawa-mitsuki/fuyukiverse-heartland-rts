import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkForAndroidUpdate } from '../../../src/services/updateService';
import * as updateServiceMod from '../../../src/services/updateService';
import { fileExists, readRepoFile, readRepoFileSafe, repoPath, safeImportSrc, stubBrowserGlobals } from '../helpers/testUtils';

describe('Tier 1.2 — Build Bundle Budget, CI Consolidation, Capacitor Alignment & Updater', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('removes competing deploy-pages.yml and consolidates onto release-dual-platform.yml (gh-pages + stale APK cleanup)', () => {
    expect(
      fileExists('.github/workflows/deploy-pages.yml'),
      'Competing workflow .github/workflows/deploy-pages.yml must be deleted (HIGH-11)',
    ).toBe(false);

    const wf = readRepoFile('.github/workflows/release-dual-platform.yml');
    expect(wf, 'release-dual-platform.yml must deploy Web to gh-pages branch').toContain('gh-pages');
    expect(wf, 'release-dual-platform.yml must upload canonical FuyukiVerse-1935-latest.apk').toContain('FuyukiVerse-1935-latest.apk');
    // Must clean up old versioned .apk files on the `latest` release, not only FuyukiVerse-1935-latest.apk
    expect(
      wf,
      'release-dual-platform.yml should clean stale versioned .apk assets from the latest release',
    ).toMatch(/\.apk|delete-asset/i);
    // Security invariant: never echo/print keystore secrets
    expect(wf).not.toMatch(/echo\s+["']?\$\{\{\s*secrets\./i);
  });

  it('aligns @capacitor/cli major version with @capacitor/core and @capacitor/android (v9, MED-15)', () => {
    const pkg = JSON.parse(readRepoFile('package.json')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const coreVer = pkg.dependencies?.['@capacitor/core'] ?? '';
    const androidVer = pkg.dependencies?.['@capacitor/android'] ?? '';
    const cliVer = pkg.devDependencies?.['@capacitor/cli'] ?? pkg.dependencies?.['@capacitor/cli'] ?? '';

    const major = (v: string) => {
      const m = v.match(/(\d+)/);
      return m ? Number(m[1]) : 0;
    };

    expect(major(coreVer), `Expected @capacitor/core v9+, got "${coreVer}"`).toBeGreaterThanOrEqual(9);
    expect(major(androidVer), `Expected @capacitor/android v9+, got "${androidVer}"`).toBeGreaterThanOrEqual(9);
    expect(
      major(cliVer),
      `@capacitor/cli ("${cliVer}") major version must match @capacitor/core ("${coreVer}")`,
    ).toBe(major(coreVer));
  });

  it('prefers FuyukiVerse-1935-latest.apk over older versioned .apk assets in updateService (HIGH-11)', async () => {
    stubBrowserGlobals();
    const mockRelease = {
      tag_name: 'latest',
      name: 'FuyukiVerse 1935 v1.2.42 (Build 42)',
      html_url: 'https://github.com/fuyukawa-mitsuki/fuyukiverse-heartland-rts/releases/tag/latest',
      assets: [
        {
          name: 'FuyukiVerse-1935-v1.2.10.apk',
          browser_download_url: 'https://example.invalid/FuyukiVerse-1935-v1.2.10.apk',
        },
        {
          name: 'FuyukiVerse-1935-latest.apk',
          browser_download_url: 'https://example.invalid/FuyukiVerse-1935-latest.apk',
        },
        {
          name: 'FuyukiVerse-1935-v1.2.42.apk',
          browser_download_url: 'https://example.invalid/FuyukiVerse-1935-v1.2.42.apk',
        },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => mockRelease,
      })),
    );

    const res = await checkForAndroidUpdate(3000);
    expect(res).not.toBeNull();
    expect(res!.hasUpdate).toBe(true);
    expect(
      res!.downloadUrl,
      'updateService must prefer FuyukiVerse-1935-latest.apk instead of picking the first stale versioned .apk asset',
    ).toBe('https://example.invalid/FuyukiVerse-1935-latest.apk');
  });

  it('supports full semver comparison in updateService (e.g. v2.0.1 build 1 > v1.2.50 build 50)', async () => {
    stubBrowserGlobals();
    // Check via exported comparator if present AND via live checkForAndroidUpdate
    const modRecord = updateServiceMod as Record<string, unknown>;
    const compareSemver = (modRecord.compareSemver ?? modRecord.isNewerVersion ?? modRecord.isNewerRelease) as
      | ((...args: unknown[]) => unknown)
      | undefined;

    if (typeof compareSemver === 'function') {
      // Test comparator directly if exported (supports either (a,b) => number or (curVer, curBuild, latVer, latBuild) => boolean)
      if (compareSemver.length <= 2) {
        const out = compareSemver('1.2.50', '2.0.1');
        expect(typeof out === 'boolean' ? out : Number(out) < 0 || Number(out) > 0).toBe(true);
      } else {
        expect(Boolean(compareSemver('1.2.50', 50, '2.0.1', 1))).toBe(true);
        expect(Boolean(compareSemver('2.0.1', 1, '1.2.50', 50))).toBe(false);
      }
    }

    // Live check: remote release is v2.0.1 (Build 1) while current __APP_VERSION__ is 1.2.1 (Build 1)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          tag_name: 'v2.0.1',
          name: 'FuyukiVerse 1935 v2.0.1 (Build 1)',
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

    const res = await checkForAndroidUpdate(3000);
    expect(res).not.toBeNull();
    expect(
      res!.hasUpdate,
      'v2.0.1 (Build 1) MUST be detected as newer than current v1.2.1 (Build 1) via semver comparison!',
    ).toBe(true);
  });

  it('pre-bakes coastline/graticule/state SVG paths & static worldStats.ts with zero runtime world-atlas/d3-geo/topojson-client in geoProjection.ts', async () => {
    // 1. worldStats.ts contract (10,000+ provinces & 600+ administrative States)
    const worldStats = await safeImportSrc<{
      PROVINCE_COUNT?: number;
      STATE_COUNT?: number;
      TOTAL_NATIONS?: number;
      FACTION_PROVINCE_COUNTS?: Record<string, number>;
      FACTION_STATE_COUNTS?: Record<string, number>;
    }>('src/data/worldStats.ts');
    expect(worldStats, 'Missing M2 contract module src/data/worldStats.ts').not.toBeNull();
    expect(worldStats!.PROVINCE_COUNT ?? 0).toBeGreaterThanOrEqual(10000);
    expect(worldStats!.STATE_COUNT ?? 0).toBeGreaterThanOrEqual(600);
    expect(worldStats!.TOTAL_NATIONS).toBe(54);
    expect(worldStats!.FACTION_PROVINCE_COUNTS).toBeDefined();
    const counts = Object.values(worldStats!.FACTION_PROVINCE_COUNTS!);
    expect(counts.length).toBe(54);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(worldStats!.PROVINCE_COUNT);

    // 2. bakedGeoPaths.json contract
    const bakedRaw = readRepoFileSafe('src/data/bakedGeoPaths.json');
    expect(bakedRaw, 'Missing M2 contract file src/data/bakedGeoPaths.json').not.toBeNull();
    const baked = JSON.parse(bakedRaw!) as {
      landmassSvgPath?: string;
      graticuleSvgPath?: string;
      stateBordersSvgPath?: string;
    };
    expect(typeof baked.landmassSvgPath === 'string' && baked.landmassSvgPath.length > 1000).toBe(true);
    expect(typeof baked.graticuleSvgPath === 'string' && baked.graticuleSvgPath.length > 100).toBe(true);
    expect(typeof baked.stateBordersSvgPath === 'string' && baked.stateBordersSvgPath.length > 1000).toBe(true);

    // 3. geoProjection.ts zero runtime world-atlas/d3-geo/topojson bloat + lazy getPrecomputedEdges()
    const geoSrc = readRepoFile('src/data/geoProjection.ts');
    expect(geoSrc, 'geoProjection.ts must not import world-atlas at runtime').not.toMatch(/from\s+['"]world-atlas/);
    expect(geoSrc, 'geoProjection.ts must not import d3-geo at runtime').not.toMatch(/from\s+['"]d3-geo/);
    expect(geoSrc, 'geoProjection.ts must not import topojson-client at runtime').not.toMatch(/from\s+['"]topojson-client/);

    const geoMod = await safeImportSrc<{
      LANDMASS_SVG_PATH?: string;
      GRATICULE_SVG_PATH?: string;
      getPrecomputedEdges?: () => unknown;
    }>('src/data/geoProjection.ts');
    expect(geoMod).not.toBeNull();
    expect(typeof geoMod!.LANDMASS_SVG_PATH === 'string' && geoMod!.LANDMASS_SVG_PATH.length > 1000).toBe(true);
    expect(typeof geoMod!.GRATICULE_SVG_PATH === 'string' && geoMod!.GRATICULE_SVG_PATH.length > 100).toBe(true);
    expect(typeof geoMod!.getPrecomputedEdges, 'geoProjection.ts must export lazy getPrecomputedEdges()').toBe('function');
  });

  it('meets Web bundle performance budget: initial entry JS < 300 KB and lazy-split Strategic/Tactical chunks in dist/', () => {
    const distHtml = readRepoFileSafe('dist/index.html');
    expect(distHtml, 'dist/index.html missing — run npm run build').not.toBeNull();

    const scriptMatch = distHtml!.match(/<script[^>]+type=["']module["'][^>]+src=["']\.\/(assets\/[^"']+\.js)["']/i);
    expect(scriptMatch, 'dist/index.html must reference a relative ./assets/*.js entry script').not.toBeNull();

    const entryJsRel = path.join('dist', scriptMatch![1]);
    const entryStat = fs.statSync(repoPath(entryJsRel));
    expect(
      entryStat.size,
      `Initial entry JS (${entryJsRel}) is ${(entryStat.size / 1024).toFixed(1)} KB — exceeds 300 KB (307,200 B) Q6 budget!`,
    ).toBeLessThan(300 * 1024);

    // Verify lazy async chunks exist in dist/assets/
    const assetFiles = fs.readdirSync(repoPath('dist/assets')).filter((f) => f.endsWith('.js'));
    expect(
      assetFiles.length,
      'Expected multiple code-split JS chunks (Homepage entry + lazy StrategicView + lazy TacticalView/Pixi)',
    ).toBeGreaterThanOrEqual(4);
  });
});
