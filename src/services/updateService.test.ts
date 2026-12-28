import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LATEST_APK_DOWNLOAD_URL,
  checkForAndroidUpdate,
  isNewerBuild,
  isNewerVersion,
  parseBuildNumber,
  parseSemver,
  selectBestApkAsset,
} from './updateService';
import * as platformService from './platformService';

describe('updateService — semver, build parsing, asset selection & fetch resilience', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('parseSemver', () => {
    it('extracts [major, minor, patch] from clean tags and release titles', () => {
      expect(parseSemver('1.2.42')).toEqual([1, 2, 42]);
      expect(parseSemver('v2.0.1')).toEqual([2, 0, 1]);
      expect(parseSemver('FuyukiVerse 1935 v1.12.7 (Build 7)')).toEqual([1, 12, 7]);
      expect(parseSemver('FuyukiVerse-1935-v3.4.5.apk')).toEqual([3, 4, 5]);
    });

    it('returns [0, 0, 0] for malformed or missing semver strings', () => {
      expect(parseSemver('')).toEqual([0, 0, 0]);
      expect(parseSemver('latest')).toEqual([0, 0, 0]);
      expect(parseSemver('v1.2')).toEqual([0, 0, 0]);
      expect(parseSemver('not-a-version')).toEqual([0, 0, 0]);
    });
  });

  describe('parseBuildNumber & isNewerBuild (backwards compatibility)', () => {
    it('parses build numbers from titles, tags, and falls back to 0', () => {
      expect(parseBuildNumber('v1.2.14')).toBe(14);
      expect(parseBuildNumber('FuyukiVerse 1935 v1.2.27 (Build 27)')).toBe(27);
      expect(parseBuildNumber('Build #108')).toBe(108);
      expect(parseBuildNumber('latest')).toBe(0);
      expect(parseBuildNumber('')).toBe(0);
    });

    it('compares numeric build numbers safely', () => {
      expect(isNewerBuild(5, 6)).toBe(true);
      expect(isNewerBuild(6, 6)).toBe(false);
      expect(isNewerBuild(10, 0)).toBe(false);
      expect(isNewerBuild(10, 9)).toBe(false);
    });
  });

  describe('isNewerVersion', () => {
    it('detects major and minor semver rollovers even when build number resets', () => {
      expect(isNewerVersion('2.0.1', 1, '1.2.50', 50)).toBe(true);
      expect(isNewerVersion('1.3.0', 1, '1.2.50', 50)).toBe(true);
      expect(isNewerVersion('v2.0.0', 0, '1.9.99', 99)).toBe(true);
    });

    it('detects patch updates and same-semver higher build numbers', () => {
      expect(isNewerVersion('1.2.16', 16, '1.2.15', 15)).toBe(true);
      expect(isNewerVersion('1.2.15', 16, '1.2.15', 15)).toBe(true);
    });

    it('returns false for equal or older versions even if remote build is higher', () => {
      expect(isNewerVersion('1.2.15', 15, '1.2.15', 15)).toBe(false);
      expect(isNewerVersion('1.2.14', 99, '1.2.15', 15)).toBe(false);
      expect(isNewerVersion('1.1.99', 99, '2.0.1', 1)).toBe(false);
    });

    it('handles malformed version strings by falling back cleanly', () => {
      expect(isNewerVersion('latest', 20, '1.2.15', 15)).toBe(true);
      expect(isNewerVersion('latest', 15, '1.2.15', 15)).toBe(false);
      expect(isNewerVersion('latest', 0, '1.2.15', 15)).toBe(false);
      expect(isNewerVersion('1.2.15', 15, 'unknown', 0)).toBe(true);
      expect(isNewerVersion('bad', 0, 'bad', 0)).toBe(false);
    });
  });

  describe('selectBestApkAsset', () => {
    it('prefers FuyukiVerse-1935-latest.apk case-insensitively over older or versioned APKs', () => {
      const assets = [
        { name: 'FuyukiVerse-1935-v1.2.10.apk', browser_download_url: 'https://example.com/v1.2.10.apk' },
        { name: 'checksums.txt', browser_download_url: 'https://example.com/checksums.txt' },
        { name: 'fuyukiverse-1935-LATEST.apk', browser_download_url: 'https://example.com/latest.apk' },
        { name: 'FuyukiVerse-1935-v1.2.99.apk', browser_download_url: 'https://example.com/v1.2.99.apk' },
      ];
      expect(selectBestApkAsset(assets)?.browser_download_url).toBe('https://example.com/latest.apk');
    });

    it('picks the highest semver .apk asset when FuyukiVerse-1935-latest.apk is absent', () => {
      const assets = [
        { name: 'FuyukiVerse-1935-v1.2.9.apk', browser_download_url: 'https://example.com/v1.2.9.apk' },
        { name: 'FuyukiVerse-1935-v2.0.1.apk', browser_download_url: 'https://example.com/v2.0.1.apk' },
        { name: 'FuyukiVerse-1935-v1.12.50.apk', browser_download_url: 'https://example.com/v1.12.50.apk' },
      ];
      expect(selectBestApkAsset(assets)?.browser_download_url).toBe('https://example.com/v2.0.1.apk');
    });

    it('falls back to the first .apk asset when none contain semver', () => {
      const assets = [
        { name: 'README.md', browser_download_url: 'https://example.com/readme' },
        { name: 'heartland-release.apk', browser_download_url: 'https://example.com/first.apk' },
        { name: 'heartland-debug.apk', browser_download_url: 'https://example.com/second.apk' },
      ];
      expect(selectBestApkAsset(assets)?.browser_download_url).toBe('https://example.com/first.apk');
    });

    it('returns undefined when assets are missing or contain no .apk files', () => {
      expect(selectBestApkAsset(undefined)).toBeUndefined();
      expect(selectBestApkAsset([])).toBeUndefined();
      expect(selectBestApkAsset([{ name: 'notes.txt', browser_download_url: 'https://example.com/notes.txt' }])).toBeUndefined();
    });
  });

  describe('checkForAndroidUpdate', () => {
    it('detects semver rollover updates and selects FuyukiVerse-1935-latest.apk', async () => {
      vi.spyOn(platformService, 'getAppVersion').mockReturnValue('1.2.50');
      vi.spyOn(platformService, 'getAppBuildNumber').mockReturnValue(50);

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({
            name: 'FuyukiVerse 1935 v2.0.1 (Build 1)',
            tag_name: 'latest',
            html_url: 'https://github.com/fuyukawa-mitsuki/fuyukiverse-heartland-rts/releases/tag/latest',
            assets: [
              { name: 'FuyukiVerse-1935-v1.2.10.apk', browser_download_url: 'https://example.com/old.apk' },
              { name: 'FuyukiVerse-1935-latest.apk', browser_download_url: 'https://example.com/latest.apk' },
            ],
          }),
        }),
      );

      const result = await checkForAndroidUpdate();
      expect(result).not.toBeNull();
      expect(result?.hasUpdate).toBe(true);
      expect(result?.latestVersion).toBe('2.0.1');
      expect(result?.latestBuild).toBe(1);
      expect(result?.downloadUrl).toBe('https://example.com/latest.apk');
    });

    it('falls back to LATEST_APK_DOWNLOAD_URL when release has no APK assets', async () => {
      vi.spyOn(platformService, 'getAppVersion').mockReturnValue('1.2.10');
      vi.spyOn(platformService, 'getAppBuildNumber').mockReturnValue(10);

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({
            name: 'FuyukiVerse 1935 v1.2.10 (Build 10)',
            tag_name: 'latest',
            assets: [],
          }),
        }),
      );

      const result = await checkForAndroidUpdate();
      expect(result?.hasUpdate).toBe(false);
      expect(result?.downloadUrl).toBe(LATEST_APK_DOWNLOAD_URL);
    });

    it('returns null cleanly on HTTP errors, malformed JSON, and network rejections', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }));
      expect(await checkForAndroidUpdate()).toBeNull();

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => {
            throw new SyntaxError('Unexpected token');
          },
        }),
      );
      expect(await checkForAndroidUpdate()).toBeNull();

      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
      expect(await checkForAndroidUpdate()).toBeNull();
    });

    it('returns null cleanly when request times out and aborts', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((_url: string, init?: { signal?: AbortSignal }) => {
          return new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('The operation was aborted.', 'AbortError'));
            });
          });
        }),
      );

      expect(await checkForAndroidUpdate(20)).toBeNull();
    });
  });
});
