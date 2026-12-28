import { getAppBuildNumber, getAppVersion } from './platformService';

export const GITHUB_REPO = 'fuyukawa-mitsuki/fuyukiverse-heartland-rts';
export const PREFERRED_APK_ASSET_NAME = 'FuyukiVerse-1935-latest.apk';
export const LATEST_APK_DOWNLOAD_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/${PREFERRED_APK_ASSET_NAME}`;
export const LATEST_RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

export interface ReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  currentBuild: number;
  latestVersion: string;
  latestBuild: number;
  downloadUrl: string;
  releaseUrl: string;
}

/**
 * Parses the first semantic version tuple [major, minor, patch] from a version/tag/title string.
 * Returns [0, 0, 0] if no valid semver tuple is present.
 */
export function parseSemver(version: string): [number, number, number] {
  if (!version) return [0, 0, 0];
  const match = version.match(/(?:^|[^0-9])v?(\d+)\.(\d+)\.(\d+)(?:[^0-9]|$)/i);
  if (!match) return [0, 0, 0];
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (!Number.isFinite(major) || !Number.isFinite(minor) || !Number.isFinite(patch)) {
    return [0, 0, 0];
  }
  return [major, minor, patch];
}

function compareSemverTuples(
  a: [number, number, number],
  b: [number, number, number],
): number {
  if (a[0] !== b[0]) return a[0] > b[0] ? 1 : -1;
  if (a[1] !== b[1]) return a[1] > b[1] ? 1 : -1;
  if (a[2] !== b[2]) return a[2] > b[2] ? 1 : -1;
  return 0;
}

/**
 * Compares two semantic version strings (e.g. "1.2.50" vs "2.0.1").
 * Returns -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareSemver(a: string, b: string): number {
  return compareSemverTuples(parseSemver(a), parseSemver(b));
}

function isNonZeroSemver(tuple: [number, number, number]): boolean {
  return tuple[0] > 0 || tuple[1] > 0 || tuple[2] > 0;
}

/**
 * Extracts numeric build number from release title/tag/body such as:
 * - "v1.2.42" -> 42
 * - "FuyukiVerse 1935 v1.2.15 (Build 15)" -> 15
 */
export function parseBuildNumber(text: string): number {
  if (!text) return 0;
  const buildMatch = text.match(/build\s*#?(\d+)/i);
  if (buildMatch) return Number(buildMatch[1]);
  const semverPatch = text.match(/v?\d+\.\d+\.(\d+)/i);
  if (semverPatch) return Number(semverPatch[1]);
  return 0;
}

/**
 * Legacy build-number-only comparison retained for backwards compatibility.
 */
export function isNewerBuild(currentBuild: number, latestBuild: number): boolean {
  return Number.isFinite(latestBuild) && latestBuild > 0 && latestBuild > currentBuild;
}

/**
 * Full [major, minor, patch] semantic version + build-number comparison.
 * Correctly handles major/minor rollovers where build numbers reset (e.g. 2.0.1 build 1 > 1.2.50 build 50).
 */
export function isNewerVersion(
  remoteVersion: string,
  remoteBuild: number,
  currentVersion: string,
  currentBuild: number,
): boolean {
  const remoteTuple = parseSemver(remoteVersion);
  const currentTuple = parseSemver(currentVersion);
  const hasRemoteSemver = isNonZeroSemver(remoteTuple);
  const hasCurrentSemver = isNonZeroSemver(currentTuple);

  if (hasRemoteSemver && hasCurrentSemver) {
    const cmp = compareSemverTuples(remoteTuple, currentTuple);
    if (cmp !== 0) return cmp > 0;
    return isNewerBuild(currentBuild, remoteBuild);
  }

  if (hasRemoteSemver && !hasCurrentSemver) {
    return true;
  }

  return isNewerBuild(currentBuild, remoteBuild);
}

/**
 * Selects the best APK asset from a GitHub Release asset list:
 * 1. Prefer asset explicitly named `FuyukiVerse-1935-latest.apk` (case-insensitive).
 * 2. Otherwise pick the `.apk` asset with the highest parsed semver `[major, minor, patch]`.
 * 3. Fall back to the first `.apk` asset if none contain a semver string.
 */
export function selectBestApkAsset(assets?: ReleaseAsset[]): ReleaseAsset | undefined {
  if (!Array.isArray(assets) || assets.length === 0) return undefined;

  const apkAssets = assets.filter((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk'));
  if (apkAssets.length === 0) return undefined;

  const preferred = apkAssets.find(
    (a) => a.name!.toLowerCase() === PREFERRED_APK_ASSET_NAME.toLowerCase(),
  );
  if (preferred) return preferred;

  let bestSemverAsset: ReleaseAsset | undefined;
  let bestSemverTuple: [number, number, number] = [0, 0, 0];

  for (const asset of apkAssets) {
    const tuple = parseSemver(asset.name ?? '');
    if (isNonZeroSemver(tuple)) {
      if (!bestSemverAsset || compareSemverTuples(tuple, bestSemverTuple) > 0) {
        bestSemverAsset = asset;
        bestSemverTuple = tuple;
      }
    }
  }

  return bestSemverAsset ?? apkAssets[0];
}

/**
 * Non-blocking GitHub Releases check for Android APK updates.
 * Silently returns null if offline, timed out, malformed, or rate-limited so offline gameplay never fails.
 */
export async function checkForAndroidUpdate(timeoutMs = 5000): Promise<UpdateCheckResult | null> {
  if (typeof fetch === 'undefined') return null;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(LATEST_RELEASE_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const raw: unknown = await res.json();
    if (!raw || typeof raw !== 'object') return null;

    const data = raw as {
      name?: string;
      tag_name?: string;
      body?: string;
      html_url?: string;
      assets?: ReleaseAsset[];
    };

    const metaText = `${data.name ?? ''} ${data.tag_name ?? ''} ${data.body ?? ''}`;
    const latestBuild = parseBuildNumber(metaText);
    const versionMatch = metaText.match(/(?:^|[^0-9])v?(\d+\.\d+\.\d+)(?:[^0-9]|$)/i);
    const latestVersion = versionMatch ? versionMatch[1] : data.tag_name || 'latest';

    const apkAsset = selectBestApkAsset(data.assets);
    const downloadUrl = apkAsset?.browser_download_url || LATEST_APK_DOWNLOAD_URL;

    const currentBuild = getAppBuildNumber();
    const currentVersion = getAppVersion();

    return {
      hasUpdate: isNewerVersion(latestVersion, latestBuild, currentVersion, currentBuild),
      currentVersion,
      currentBuild,
      latestVersion,
      latestBuild,
      downloadUrl,
      releaseUrl: data.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`,
    };
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}
