import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export interface PngInfo {
  exists: boolean;
  validSignature: boolean;
  validIhdr: boolean;
  width: number;
  height: number;
  byteLength: number;
  sha256Prefix16: string;
}

export interface IcoInfo {
  exists: boolean;
  valid: boolean;
  imageCount: number;
  byteLength: number;
}

export interface SvgInfo {
  exists: boolean;
  valid: boolean;
  hasViewBox: boolean;
  hasVectorPrimitives: boolean;
  hasExternalCdnRef: boolean;
  raw: string;
  byteLength: number;
}

export interface SplashSpec {
  relPath: string;
  width: number;
  height: number;
  oldCapacitorSha256Prefix16: string;
}

export interface MipmapSpec {
  relPath: string;
  width: number;
  height: number;
  oldPlaceholderSha256Prefix16?: string;
}

export const REQUIRED_SPRITE_FILES: readonly string[] = [
  'bld_hq.png',
  'bld_barracks.png',
  'bld_foundry.png',
  'bld_artillery.png',
  'bld_bunker.png',
  'bld_depot.png',
  'unit_infantry.png',
  'unit_anti_tank.png',
  'unit_mechanized.png',
  'unit_tank.png',
  'unit_artillery.png',
  'unit_air.png',
] as const;

export const BASELINE_CAPACITOR_SPLASH_SPECS: readonly SplashSpec[] = [
  { relPath: 'android/app/src/main/res/drawable/splash.png', width: 480, height: 320, oldCapacitorSha256Prefix16: '5cf98b4451bd99b2' },
  { relPath: 'android/app/src/main/res/drawable-land-mdpi/splash.png', width: 480, height: 320, oldCapacitorSha256Prefix16: '5cf98b4451bd99b2' },
  { relPath: 'android/app/src/main/res/drawable-land-hdpi/splash.png', width: 800, height: 480, oldCapacitorSha256Prefix16: '08cc34ad7713fe7e' },
  { relPath: 'android/app/src/main/res/drawable-land-xhdpi/splash.png', width: 1280, height: 720, oldCapacitorSha256Prefix16: '22f87e1e3bc89aa0' },
  { relPath: 'android/app/src/main/res/drawable-land-xxhdpi/splash.png', width: 1600, height: 960, oldCapacitorSha256Prefix16: '42aa26392546fcde' },
  { relPath: 'android/app/src/main/res/drawable-land-xxxhdpi/splash.png', width: 1920, height: 1280, oldCapacitorSha256Prefix16: '60393ce8636fd263' },
  { relPath: 'android/app/src/main/res/drawable-port-mdpi/splash.png', width: 320, height: 480, oldCapacitorSha256Prefix16: '07fa579e1c83e04b' },
  { relPath: 'android/app/src/main/res/drawable-port-hdpi/splash.png', width: 480, height: 800, oldCapacitorSha256Prefix16: 'c5015f4ba3628392' },
  { relPath: 'android/app/src/main/res/drawable-port-xhdpi/splash.png', width: 720, height: 1280, oldCapacitorSha256Prefix16: 'b73049cb37fe76d6' },
  { relPath: 'android/app/src/main/res/drawable-port-xxhdpi/splash.png', width: 960, height: 1600, oldCapacitorSha256Prefix16: '0c7f1212f25b7b90' },
  { relPath: 'android/app/src/main/res/drawable-port-xxxhdpi/splash.png', width: 1280, height: 1920, oldCapacitorSha256Prefix16: '3db071a03b2f8ffe' },
] as const;

export const ANDROID_MIPMAP_SPECS: readonly MipmapSpec[] = [
  { relPath: 'android/app/src/main/res/mipmap-mdpi/ic_launcher.png', width: 48, height: 48, oldPlaceholderSha256Prefix16: 'a4bd5629026744d1' },
  { relPath: 'android/app/src/main/res/mipmap-mdpi/ic_launcher_round.png', width: 48, height: 48 },
  { relPath: 'android/app/src/main/res/mipmap-mdpi/ic_launcher_foreground.png', width: 108, height: 108, oldPlaceholderSha256Prefix16: '0130f24f4ec31361' },
  { relPath: 'android/app/src/main/res/mipmap-hdpi/ic_launcher.png', width: 72, height: 72 },
  { relPath: 'android/app/src/main/res/mipmap-hdpi/ic_launcher_round.png', width: 72, height: 72 },
  { relPath: 'android/app/src/main/res/mipmap-hdpi/ic_launcher_foreground.png', width: 162, height: 162 },
  { relPath: 'android/app/src/main/res/mipmap-xhdpi/ic_launcher.png', width: 96, height: 96 },
  { relPath: 'android/app/src/main/res/mipmap-xhdpi/ic_launcher_round.png', width: 96, height: 96 },
  { relPath: 'android/app/src/main/res/mipmap-xhdpi/ic_launcher_foreground.png', width: 216, height: 216 },
  { relPath: 'android/app/src/main/res/mipmap-xxhdpi/ic_launcher.png', width: 144, height: 144 },
  { relPath: 'android/app/src/main/res/mipmap-xxhdpi/ic_launcher_round.png', width: 144, height: 144 },
  { relPath: 'android/app/src/main/res/mipmap-xxhdpi/ic_launcher_foreground.png', width: 324, height: 324 },
  { relPath: 'android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png', width: 192, height: 192, oldPlaceholderSha256Prefix16: '6d2169a1937b9250' },
  { relPath: 'android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png', width: 192, height: 192 },
  { relPath: 'android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png', width: 432, height: 432, oldPlaceholderSha256Prefix16: '42e470563a81b356' },
] as const;

export function sha256Prefix(filePath: string, length = 16): string {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, length);
}

export function readPngInfo(filePath: string): PngInfo {
  if (!fs.existsSync(filePath)) {
    return {
      exists: false,
      validSignature: false,
      validIhdr: false,
      width: 0,
      height: 0,
      byteLength: 0,
      sha256Prefix16: '',
    };
  }
  const buf = fs.readFileSync(filePath);
  const sha256Prefix16 = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
  if (buf.length < 24) {
    return {
      exists: true,
      validSignature: false,
      validIhdr: false,
      width: 0,
      height: 0,
      byteLength: buf.length,
      sha256Prefix16,
    };
  }
  const validSignature = buf.subarray(0, 8).equals(PNG_SIGNATURE);
  const validIhdr = buf.subarray(12, 16).toString('ascii') === 'IHDR';
  const width = validIhdr ? buf.readUInt32BE(16) : 0;
  const height = validIhdr ? buf.readUInt32BE(20) : 0;
  return {
    exists: true,
    validSignature,
    validIhdr,
    width,
    height,
    byteLength: buf.length,
    sha256Prefix16,
  };
}

export function isValidIco(filePath: string): IcoInfo {
  if (!fs.existsSync(filePath)) {
    return { exists: false, valid: false, imageCount: 0, byteLength: 0 };
  }
  const buf = fs.readFileSync(filePath);
  if (buf.length < 6) {
    return { exists: true, valid: false, imageCount: 0, byteLength: buf.length };
  }
  const reserved = buf.readUInt16LE(0);
  const type = buf.readUInt16LE(2);
  const imageCount = buf.readUInt16LE(4);
  return {
    exists: true,
    valid: reserved === 0 && type === 1 && imageCount >= 1,
    imageCount,
    byteLength: buf.length,
  };
}

export function inspectSvg(filePath: string): SvgInfo {
  if (!fs.existsSync(filePath)) {
    return {
      exists: false,
      valid: false,
      hasViewBox: false,
      hasVectorPrimitives: false,
      hasExternalCdnRef: false,
      raw: '',
      byteLength: 0,
    };
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const hasSvgTag = /<svg[\s>]/i.test(raw) && /<\/svg>/i.test(raw);
  const hasViewBox = /\bviewBox\s*=\s*["'][^"']+["']/i.test(raw);
  const hasVectorPrimitives = /<(path|polygon|polyline|rect|circle|ellipse|line|g)\b/i.test(raw);
  // Ignore XML namespace URIs (xmlns="http://www.w3.org/2000/svg" etc.)
  const strippedXmlns = raw.replace(/\bxmlns(?::[a-z0-9_-]+)?\s*=\s*["'][^"']+["']/gi, '');
  const hasExternalCdnRef = /https?:\/\//i.test(strippedXmlns);
  return {
    exists: true,
    valid: hasSvgTag && hasViewBox && hasVectorPrimitives,
    hasViewBox,
    hasVectorPrimitives,
    hasExternalCdnRef,
    raw,
    byteLength: Buffer.byteLength(raw, 'utf8'),
  };
}

/**
 * Finds root-absolute asset paths (e.g. href="/favicon.svg", src="/sprites/...", src="/assets/...")
 * which break on GitHub Pages subpaths and offline Android Capacitor WebViews.
 */
export function findAbsoluteRootAssetRefs(content: string): string[] {
  const matches: string[] = [];
  const attrRegex = /\b(?:href|src|content)\s*=\s*["'](\/(?!\/)[^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = attrRegex.exec(content)) !== null) {
    const val = m[1];
    if (
      /^\/(favicon|apple-touch-icon|manifest\.webmanifest|og-card|icons\/|brand\/|sprites\/|assets\/)/i.test(val)
    ) {
      matches.push(val);
    }
  }
  return matches;
}

/**
 * Detects runtime external CDN dependencies (Google Fonts, unpkg, jsdelivr, cdnjs, external scripts/stylesheets).
 * Intentionally allows canonical og:image / og:url / GitHub release download links in <a> tags.
 */
export function findExternalRuntimeCdnRefs(content: string): string[] {
  const bad: string[] = [];
  const patterns: RegExp[] = [
    /https?:\/\/fonts\.googleapis\.com[^\s"'<>)]*/gi,
    /https?:\/\/fonts\.gstatic\.com[^\s"'<>)]*/gi,
    /https?:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)[^\s"'<>)]*/gi,
    /<script[^>]+src\s*=\s*["']https?:\/\/[^"']+["']/gi,
    /<link[^>]+rel\s*=\s*["']stylesheet["'][^>]+href\s*=\s*["']https?:\/\/[^"']+["']/gi,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(content)) !== null) {
      bad.push(m[0]);
    }
  }
  return bad;
}

export function listFilesRecursive(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full));
    } else {
      results.push(full);
    }
  }
  return results;
}
