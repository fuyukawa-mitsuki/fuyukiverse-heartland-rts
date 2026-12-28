import { describe, it, expect } from 'vitest';
import { isNewerBuild, parseBuildNumber } from '../updateService';

describe('Dual-Platform Android Update Service', () => {
  it('parses build numbers from semver tags and release titles', () => {
    expect(parseBuildNumber('v1.2.14')).toBe(14);
    expect(parseBuildNumber('FuyukiVerse 1935 v1.2.27 (Build 27)')).toBe(27);
    expect(parseBuildNumber('latest')).toBe(0);
  });

  it('detects newer release builds accurately', () => {
    expect(isNewerBuild(5, 6)).toBe(true);
    expect(isNewerBuild(6, 6)).toBe(false);
    expect(isNewerBuild(10, 0)).toBe(false);
  });
});
