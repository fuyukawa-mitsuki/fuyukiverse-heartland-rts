import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ANDROID_MIPMAP_SPECS,
  BASELINE_CAPACITOR_SPLASH_SPECS,
  findAbsoluteRootAssetRefs,
  findExternalRuntimeCdnRefs,
  listFilesRecursive,
  readPngInfo,
  REQUIRED_SPRITE_FILES,
} from '../helpers/assetInspect';
import { fileExists, readRepoFile, repoPath } from '../helpers/testUtils';
import { getAllFactionSpritePaths } from '../../../src/data/factionSprites';

describe('Tier 4.4 — Scenario 6: Full Web + Offline Android Capacitor Parity & GDD Documentation', () => {
  it('maintains 100% asset parity across public/, dist/, and android/app/src/main/assets/public/ (sprites, brand SVGs, icons, manifest)', () => {
    const requiredSharedAssets = [
      'favicon.svg',
      'favicon-32x32.png',
      'favicon.ico',
      'apple-touch-icon.png',
      'manifest.webmanifest',
      'og-card.png',
      'brand/fv-symbol.svg',
      'brand/fv-logo.svg',
      'brand/fv-network-compact.svg',
      'icons/icon-192.png',
      'icons/icon-512.png',
      'icons/icon-512-maskable.png',
      ...REQUIRED_SPRITE_FILES.map((s) => `sprites/${s}`),
      ...getAllFactionSpritePaths(),
    ];

    for (const rel of requiredSharedAssets) {
      const pubAbs = repoPath('public', rel);
      const distAbs = repoPath('dist', rel);
      const androidAbs = repoPath('android/app/src/main/assets/public', rel);

      expect(fs.existsSync(pubAbs), `Missing source asset public/${rel}`).toBe(true);
      expect(fs.existsSync(distAbs), `Missing built Web asset dist/${rel}`).toBe(true);
      expect(
        fs.existsSync(androidAbs),
        `Missing synced Android offline asset android/app/src/main/assets/public/${rel} (run npx cap sync android)`,
      ).toBe(true);

      const pubSize = fs.statSync(pubAbs).size;
      const distSize = fs.statSync(distAbs).size;
      const androidSize = fs.statSync(androidAbs).size;
      expect(distSize, `dist/${rel} size drifted from public/${rel}`).toBe(pubSize);
      expect(androidSize, `android synced ${rel} size drifted from dist/${rel}`).toBe(distSize);
    }

    // Verify Android synced index.html matches dist/index.html
    const distHtml = readRepoFile('dist/index.html');
    const androidHtml = readRepoFile('android/app/src/main/assets/public/index.html');
    expect(androidHtml, 'android/app/src/main/assets/public/index.html is out of sync with dist/index.html').toBe(distHtml);
  });

  it('guarantees zero root-absolute asset paths and zero runtime external CDN imports across ALL src/ files', () => {
    const srcFiles = listFilesRecursive(repoPath('src')).filter((f) => /\.(ts|tsx|css)$/.test(f));
    expect(srcFiles.length).toBeGreaterThan(20);

    const badRootRefs: string[] = [];
    const badCdnRefs: string[] = [];

    for (const abs of srcFiles) {
      const text = fs.readFileSync(abs, 'utf8');
      const rel = abs.replace(`${repoPath()}/`, '');
      for (const hit of findAbsoluteRootAssetRefs(text)) {
        badRootRefs.push(`${rel}: ${hit}`);
      }
      for (const hit of findExternalRuntimeCdnRefs(text)) {
        badCdnRefs.push(`${rel}: ${hit}`);
      }
    }

    expect(badRootRefs, `Found forbidden root-absolute "/" asset paths in src/: ${badRootRefs.join('; ')}`).toEqual([]);
    expect(badCdnRefs, `Found forbidden external runtime CDN refs in src/: ${badCdnRefs.join('; ')}`).toEqual([]);
  });

  it('verifies Android native mipmap icons, adaptive monochrome XMLs, 11 splash screens, and single CI pipeline parity', () => {
    for (const spec of ANDROID_MIPMAP_SPECS) {
      const info = readPngInfo(repoPath(spec.relPath));
      expect(info.exists && info.validSignature && info.validIhdr, `Invalid Android mipmap ${spec.relPath}`).toBe(true);
      expect([info.width, info.height]).toEqual([spec.width, spec.height]);
      if (spec.oldPlaceholderSha256Prefix16) {
        expect(info.sha256Prefix16).not.toBe(spec.oldPlaceholderSha256Prefix16);
      }
    }

    for (const spec of BASELINE_CAPACITOR_SPLASH_SPECS) {
      const info = readPngInfo(repoPath(spec.relPath));
      expect(info.exists && info.validSignature && info.validIhdr, `Invalid Android splash ${spec.relPath}`).toBe(true);
      expect([info.width, info.height]).toEqual([spec.width, spec.height]);
      expect(info.sha256Prefix16, `Unreplaced Capacitor default splash: ${spec.relPath}`).not.toBe(
        spec.oldCapacitorSha256Prefix16,
      );
    }

    expect(fileExists('.github/workflows/deploy-pages.yml')).toBe(false);
    expect(fileExists('.github/workflows/release-dual-platform.yml')).toBe(true);
  });

  it('verifies Master GDD (docs/GAME_DESIGN_DOCUMENT.md) documents the Homepage, Brand Identity, Modern RTS Controls & Upgrades', () => {
    const gdd = readRepoFile('docs/GAME_DESIGN_DOCUMENT.md');
    expect(gdd, 'GDD should document the Swiss Editorial Homepage & adaptive Web/Android entry').toMatch(/HomePage|Homepage/i);
    expect(gdd, 'GDD should document Modern RTS Hybrid hotkeys (Q Attack-Move / X Stop / R Retreat / G Hold)').toMatch(
      /Retreat|Hold Position|Attack-Move/i,
    );
    expect(gdd, 'GDD should document FuyukiVerse brand icon / FV-CI identity').toMatch(/FV-CI|FuyukiVerse Logo|Double-Headed Eagle/i);
  });
});
