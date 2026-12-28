import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  findAbsoluteRootAssetRefs,
  findExternalRuntimeCdnRefs,
  inspectSvg,
  isValidIco,
  readPngInfo,
  REQUIRED_SPRITE_FILES,
} from '../helpers/assetInspect';
import { readRepoFileSafe, repoPath } from '../helpers/testUtils';

describe('Tier 4.1 — Scenario 1: Built dist/ Artifact Smoke & Web Performance Budget', () => {
  it('verifies dist/index.html uses strictly relative ./ paths and zero external runtime CDN dependencies', () => {
    const html = readRepoFileSafe('dist/index.html');
    expect(html, 'Missing dist/index.html — run npm run build').not.toBeNull();

    expect(html).toContain('./favicon.svg');
    expect(html).toContain('./manifest.webmanifest');
    expect(html).toContain('./apple-touch-icon.png');
    expect(findAbsoluteRootAssetRefs(html!), 'dist/index.html contains forbidden root-absolute "/" asset paths').toEqual([]);
    expect(findExternalRuntimeCdnRefs(html!), 'dist/index.html contains forbidden external CDN links').toEqual([]);
  });

  it('verifies all FuyukiVerse brand SVGs, Web/PWA icons, OG card, and 12 WWII sprites are present and valid inside dist/', () => {
    // 1. Official FV-CI v1.1 brand SVGs
    for (const rel of [
      'dist/brand/fv-symbol.svg',
      'dist/brand/fv-logo.svg',
      'dist/brand/fv-network-compact.svg',
      'dist/favicon.svg',
    ]) {
      const svg = inspectSvg(repoPath(rel));
      expect(svg.exists, `Missing built SVG artifact ${rel}`).toBe(true);
      expect(svg.valid, `Invalid SVG artifact ${rel}`).toBe(true);
      expect(svg.hasExternalCdnRef, `External CDN ref inside ${rel}`).toBe(false);
    }

    // 2. Favicons, Apple Touch Icon, PWA Icons, OG Card
    expect(isValidIco(repoPath('dist/favicon.ico')).valid, 'Invalid or missing dist/favicon.ico').toBe(true);

    const pngChecks: Array<[string, number, number]> = [
      ['dist/favicon-32x32.png', 32, 32],
      ['dist/apple-touch-icon.png', 180, 180],
      ['dist/icons/icon-192.png', 192, 192],
      ['dist/icons/icon-512.png', 512, 512],
      ['dist/icons/icon-512-maskable.png', 512, 512],
      ['dist/og-card.png', 1200, 630],
    ];
    for (const [rel, w, h] of pngChecks) {
      const info = readPngInfo(repoPath(rel));
      expect(info.exists, `Missing built PNG artifact ${rel}`).toBe(true);
      expect(info.validSignature && info.validIhdr, `Corrupt PNG ${rel}`).toBe(true);
      expect([info.width, info.height], `Unexpected dimensions on ${rel}`).toEqual([w, h]);
    }

    // 3. Manifest references resolve cleanly inside dist/
    const manifestRaw = readRepoFileSafe('dist/manifest.webmanifest');
    expect(manifestRaw, 'Missing dist/manifest.webmanifest').not.toBeNull();
    const manifest = JSON.parse(manifestRaw!) as { icons?: Array<{ src: string }> };
    for (const icon of manifest.icons ?? []) {
      expect(icon.src.startsWith('./'), `dist manifest icon src "${icon.src}" must be relative`).toBe(true);
      const resolved = repoPath('dist', icon.src.replace(/^\.\//, ''));
      expect(fs.existsSync(resolved), `dist manifest icon missing on disk: ${icon.src}`).toBe(true);
    }

    // 4. All 12 WWII tactical sprites exist and are valid PNGs
    for (const sprite of REQUIRED_SPRITE_FILES) {
      const info = readPngInfo(repoPath('dist/sprites', sprite));
      expect(info.exists, `Missing built tactical sprite dist/sprites/${sprite}`).toBe(true);
      expect(info.validSignature && info.validIhdr, `Invalid PNG dist/sprites/${sprite}`).toBe(true);
      expect(info.width).toBeGreaterThan(32);
      expect(info.height).toBeGreaterThan(32);
    }
  });

  it('enforces < 300 KB initial entry JS, zero runtime world-atlas bloat, and separate lazy Strategic/Tactical chunks in dist/assets/', () => {
    const html = readRepoFileSafe('dist/index.html');
    expect(html).not.toBeNull();

    const scriptMatch = html!.match(/<script[^>]+type=["']module["'][^>]+src=["']\.\/(assets\/[^"']+\.js)["']/i);
    expect(scriptMatch, 'Could not locate initial entry <script> in dist/index.html').not.toBeNull();

    const entryPath = repoPath('dist', scriptMatch![1]);
    expect(fs.existsSync(entryPath), `Entry JS chunk missing: ${scriptMatch![1]}`).toBe(true);

    const entryBytes = fs.statSync(entryPath).size;
    expect(
      entryBytes,
      `Initial entry JS (${scriptMatch![1]}) is ${(entryBytes / 1024).toFixed(1)} KB; must be < 300 KB (307,200 B)`,
    ).toBeLessThan(300 * 1024);

    // Ensure initial entry JS does not inline world-atlas 50m topology or full 1,787-province Voronoi geometry
    const entryContent = fs.readFileSync(entryPath, 'utf8');
    expect(entryContent, 'Initial entry JS must not bundle world-atlas topology').not.toContain('countries-50m');

    // Verify lazy chunks exist for Strategic / Tactical layers
    const jsAssets = fs.readdirSync(repoPath('dist/assets')).filter((f) => f.endsWith('.js'));
    expect(jsAssets.length, 'Expected code-split lazy JS chunks alongside entry chunk').toBeGreaterThanOrEqual(4);
    const totalAssetsDirHasHeavyChunks = jsAssets.some((f) => {
      if (path.basename(entryPath) === f) return false;
      return fs.statSync(repoPath('dist/assets', f)).size > 50 * 1024;
    });
    expect(
      totalAssetsDirHasHeavyChunks,
      'Expected heavy Strategic/Tactical/Pixi code to reside in separate async lazy chunks',
    ).toBe(true);
  });
});
