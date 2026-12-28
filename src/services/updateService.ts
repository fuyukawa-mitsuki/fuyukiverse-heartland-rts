import { getAppBuildNumber, getAppVersion } from './platformService';

export const GITHUB_REPO = 'fuyukawa-mitsuki/fuyukiverse-heartland-rts';
export const LATEST_APK_DOWNLOAD_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/FuyukiVerse-1935-latest.apk`;
export const LATEST_RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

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
 * Extracts numeric build number from release title/tag/body such as:
 * - "v1.2.42" -> 42
 * - "FuyukiVerse 1935 v1.2.15 (Build 15)" -> 15
 */
export function parseBuildNumber(text: string): number {
  const buildMatch = text.match(/build\s*#?(\d+)/i);
  if (buildMatch) return Number(buildMatch[1]);
  const semverPatch = text.match(/v?\d+\.\d+\.(\d+)/i);
  if (semverPatch) return Number(semverPatch[1]);
  return 0;
}

export function isNewerBuild(currentBuild: number, latestBuild: number): boolean {
  return latestBuild > 0 && latestBuild > currentBuild;
}

/**
 * Non-blocking GitHub Releases check for Android APK updates.
 * Silently returns null if offline or rate-limited so offline gameplay never fails.
 */
export async function checkForAndroidUpdate(timeoutMs = 5000): Promise<UpdateCheckResult | null> {
  if (typeof fetch === 'undefined') return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(LATEST_RELEASE_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      name?: string;
      tag_name?: string;
      body?: string;
      html_url?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    const metaText = `${data.name ?? ''} ${data.tag_name ?? ''} ${data.body ?? ''}`;
    const latestBuild = parseBuildNumber(metaText);
    const versionMatch = metaText.match(/v?(\d+\.\d+\.\d+)/i);
    const latestVersion = versionMatch ? versionMatch[1] : data.tag_name || 'latest';

    const apkAsset = data.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));
    const downloadUrl = apkAsset?.browser_download_url || LATEST_APK_DOWNLOAD_URL;

    const currentBuild = getAppBuildNumber();
    const currentVersion = getAppVersion();

    return {
      hasUpdate: isNewerBuild(currentBuild, latestBuild),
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
    window.clearTimeout(timer);
  }
}
