import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ANDROID_MIPMAP_SPECS,
  BASELINE_CAPACITOR_SPLASH_SPECS,
  findAbsoluteRootAssetRefs,
  findExternalRuntimeCdnRefs,
  inspectSvg,
  isValidIco,
  readPngInfo,
} from '../helpers/assetInspect';
import { fileExists, readRepoFile, readRepoFileSafe, repoPath } from '../helpers/testUtils';

describe('Tier 1.1 — FuyukiVerse Brand Identity, Web/PWA Icons & Android Mipmaps/Splash', () => {
  it('bundles official FV-CI v1.1 brand SVGs in public/brand/ with valid vector geometry and zero external CDN refs', () => {
    const symbol = inspectSvg(repoPath('public/brand/fv-symbol.svg'));
    const logo = inspectSvg(repoPath('public/brand/fv-logo.svg'));
    const seal = inspectSvg(repoPath('public/brand/fv-network-compact.svg'));

    expect(symbol.exists, 'Missing public/brand/fv-symbol.svg (FV-CI v1.1 Black Double-Headed Eagle)').toBe(true);
    expect(symbol.valid, 'public/brand/fv-symbol.svg must be a valid SVG with viewBox and vector primitives').toBe(true);
    expect(symbol.hasExternalCdnRef, 'fv-symbol.svg must not contain external HTTP/CDN references').toBe(false);

    expect(logo.exists, 'Missing public/brand/fv-logo.svg (FV-CI v1.1 Horizontal Lockup)').toBe(true);
    expect(logo.valid, 'public/brand/fv-logo.svg must be a valid SVG with viewBox and vector primitives').toBe(true);
    expect(logo.hasExternalCdnRef, 'fv-logo.svg must not contain external HTTP/CDN references').toBe(false);
    expect(logo.raw.toLowerCase(), 'fv-logo.svg should preserve official FV-CI Blue (#003882)').toContain('#003882');

    expect(seal.exists, 'Missing public/brand/fv-network-compact.svg (FV-CI v1.1 Endorsement Seal)').toBe(true);
    expect(seal.valid, 'public/brand/fv-network-compact.svg must be a valid SVG with viewBox and vector primitives').toBe(true);
    expect(seal.hasExternalCdnRef, 'fv-network-compact.svg must not contain external HTTP/CDN references').toBe(false);
    expect(seal.raw.toLowerCase(), 'fv-network-compact.svg should preserve official FV-CI Crimson (#840000)').toContain('#840000');
  });

  it('provides valid Web favicons (SVG, 32x32 PNG, ICO) and 180x180 Apple Touch Icon', () => {
    const svgFav = inspectSvg(repoPath('public/favicon.svg'));
    expect(svgFav.exists, 'Missing public/favicon.svg').toBe(true);
    expect(svgFav.valid, 'public/favicon.svg must be a valid SVG').toBe(true);
    expect(svgFav.hasExternalCdnRef, 'public/favicon.svg must have zero external refs').toBe(false);
    expect(svgFav.raw.toLowerCase(), 'public/favicon.svg should use Swiss paper background #f4f2ec').toContain('#f4f2ec');

    const png32 = readPngInfo(repoPath('public/favicon-32x32.png'));
    expect(png32.exists, 'Missing public/favicon-32x32.png').toBe(true);
    expect(png32.validSignature && png32.validIhdr, 'public/favicon-32x32.png must be a valid PNG').toBe(true);
    expect([png32.width, png32.height]).toEqual([32, 32]);

    const ico = isValidIco(repoPath('public/favicon.ico'));
    expect(ico.exists, 'Missing public/favicon.ico').toBe(true);
    expect(ico.valid, 'public/favicon.ico must have a valid ICO binary header').toBe(true);
    expect(ico.imageCount).toBeGreaterThanOrEqual(1);

    const apple = readPngInfo(repoPath('public/apple-touch-icon.png'));
    expect(apple.exists, 'Missing public/apple-touch-icon.png').toBe(true);
    expect(apple.validSignature && apple.validIhdr, 'public/apple-touch-icon.png must be a valid PNG').toBe(true);
    expect([apple.width, apple.height]).toEqual([180, 180]);
  });

  it('provides a valid relative-path PWA manifest.webmanifest and 192/512/maskable PNG icons', () => {
    const raw = readRepoFileSafe('public/manifest.webmanifest');
    expect(raw, 'Missing public/manifest.webmanifest').not.toBeNull();
    const manifest = JSON.parse(raw!) as {
      name?: string;
      short_name?: string;
      start_url?: string;
      scope?: string;
      display?: string;
      background_color?: string;
      theme_color?: string;
      icons?: Array<{ src: string; sizes: string; type?: string; purpose?: string }>;
    };

    expect(manifest.name?.toLowerCase()).toContain('fuyukiverse');
    expect(manifest.display).toBe('standalone');
    expect(manifest.background_color?.toUpperCase()).toBe('#F4F2EC');
    expect(manifest.start_url?.startsWith('./'), `manifest start_url must start with "./" (got ${manifest.start_url})`).toBe(true);
    expect(Array.isArray(manifest.icons) && manifest.icons.length >= 3, 'manifest must list >= 3 icons').toBe(true);

    for (const icon of manifest.icons ?? []) {
      expect(icon.src.startsWith('./'), `manifest icon src "${icon.src}" must use relative "./" path`).toBe(true);
    }

    const iconChecks: Array<[string, number, number]> = [
      ['public/icons/icon-192.png', 192, 192],
      ['public/icons/icon-512.png', 512, 512],
      ['public/icons/icon-512-maskable.png', 512, 512],
    ];
    for (const [rel, w, h] of iconChecks) {
      const info = readPngInfo(repoPath(rel));
      expect(info.exists, `Missing ${rel}`).toBe(true);
      expect(info.validSignature && info.validIhdr, `${rel} must be a valid PNG`).toBe(true);
      expect([info.width, info.height], `${rel} dimensions mismatch`).toEqual([w, h]);
    }
  });

  it('provides a 1200x630 OpenGraph preview card (public/og-card.png)', () => {
    const og = readPngInfo(repoPath('public/og-card.png'));
    expect(og.exists, 'Missing public/og-card.png').toBe(true);
    expect(og.validSignature && og.validIhdr, 'public/og-card.png must be a valid PNG').toBe(true);
    expect([og.width, og.height]).toEqual([1200, 630]);
  });

  it('wires index.html with relative ./ icon/manifest/OG tags, removes old inline red-square placeholder, and keeps zero CDN refs', () => {
    const html = readRepoFile('index.html');
    expect(html, 'index.html should reference ./favicon.svg').toContain('./favicon.svg');
    expect(html, 'index.html should reference ./apple-touch-icon.png').toContain('./apple-touch-icon.png');
    expect(html, 'index.html should reference ./manifest.webmanifest').toContain('./manifest.webmanifest');
    expect(html, 'index.html should declare theme-color meta tag').toMatch(/name=["']theme-color["']/i);
    expect(html, 'index.html should declare og:title meta tag').toMatch(/property=["']og:title["']/i);
    expect(html, 'index.html should declare og:image meta tag').toMatch(/property=["']og:image["']/i);
    expect(html, 'index.html must replace legacy inline data:image/svg+xml placeholder favicon').not.toContain('data:image/svg+xml');
    expect(findAbsoluteRootAssetRefs(html), 'index.html must never use root-absolute "/" asset paths').toEqual([]);
    expect(findExternalRuntimeCdnRefs(html), 'index.html must not load runtime external CDN scripts/fonts/stylesheets').toEqual([]);
  });

  it('replaces all 15 Android mipmap launcher PNGs with exact density dimensions (no old Swiss-block placeholders)', () => {
    for (const spec of ANDROID_MIPMAP_SPECS) {
      const info = readPngInfo(repoPath(spec.relPath));
      expect(info.exists, `Missing Android icon ${spec.relPath}`).toBe(true);
      expect(info.validSignature && info.validIhdr, `${spec.relPath} is not a valid PNG`).toBe(true);
      expect([info.width, info.height], `${spec.relPath} must be ${spec.width}x${spec.height}`).toEqual([spec.width, spec.height]);
      if (spec.oldPlaceholderSha256Prefix16) {
        expect(
          info.sha256Prefix16,
          `${spec.relPath} still matches old pre-upgrade placeholder hash ${spec.oldPlaceholderSha256Prefix16}`,
        ).not.toBe(spec.oldPlaceholderSha256Prefix16);
      }
    }
  });

  it('updates Android adaptive icon XMLs (<monochrome>, #F4F2EC background) and cleans default Android robot/grid drawables', () => {
    const bgXml = readRepoFile('android/app/src/main/res/values/ic_launcher_background.xml');
    expect(bgXml.toUpperCase(), 'ic_launcher_background.xml must use Swiss paper #F4F2EC').toContain('#F4F2EC');

    for (const xmlRel of [
      'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
    ]) {
      const xml = readRepoFile(xmlRel);
      expect(xml, `${xmlRel} must declare <monochrome> for Android 13+ themed icons`).toContain('<monochrome');
    }

    const oldBg = readRepoFileSafe('android/app/src/main/res/drawable/ic_launcher_background.xml');
    if (oldBg !== null) {
      expect(oldBg, 'drawable/ic_launcher_background.xml still contains default Android green #3DDC84 grid').not.toContain('#3DDC84');
    }

    const oldFg = readRepoFileSafe('android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml');
    if (oldFg !== null) {
      // Default Android template robot vector uses distinctive #1F000000 gradient + robot head paths
      expect(oldFg, 'drawable-v24/ic_launcher_foreground.xml still contains default Android robot template').not.toContain('#44000000');
    }
  });

  it('replaces ALL 11 Capacitor default splash.png files with branded Swiss FuyukiVerse splashes of exact dimensions', () => {
    for (const spec of BASELINE_CAPACITOR_SPLASH_SPECS) {
      const abs = repoPath(spec.relPath);
      expect(fs.existsSync(abs), `Missing Android splash ${spec.relPath}`).toBe(true);
      const info = readPngInfo(abs);
      expect(info.validSignature && info.validIhdr, `${spec.relPath} must be a valid PNG`).toBe(true);
      expect([info.width, info.height], `${spec.relPath} must keep exact ${spec.width}x${spec.height} dimensions`).toEqual([
        spec.width,
        spec.height,
      ]);
      expect(
        info.sha256Prefix16,
        `${spec.relPath} is STILL the default Capacitor blue splash (sha256 prefix ${spec.oldCapacitorSha256Prefix16})`,
      ).not.toBe(spec.oldCapacitorSha256Prefix16);
    }

    const capConfig = readRepoFile('capacitor.config.ts');
    expect(fileExists('capacitor.config.ts')).toBe(true);
    expect(capConfig.toUpperCase(), 'capacitor.config.ts should align Android background color with Swiss #F4F2EC or #111111').toMatch(
      /#F4F2EC|#111111/,
    );
  });
});
