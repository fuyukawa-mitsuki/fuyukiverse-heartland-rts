import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../factions';
import { SHEET_NATIONS } from '../sheetNations';
import { CHANGELOG_ENTRIES, getResolvedChangelog } from '../changelog';
import { getAppBuildDate, getAppVersion } from '../../services/platformService';

describe('Canonical AUF Bloc Alignment & Clickable Changelog', () => {
  it('assigns Thailand (THA), Indochina (INC), and Iran (IRN) to Asian United Front (AUF) alongside JPN & MNG', () => {
    const aufExpected = ['JPN', 'MNG', 'THA', 'INC', 'IRN'] as const;
    for (const id of aufExpected) {
      expect(FACTIONS[id]).toBeDefined();
      expect(FACTIONS[id].blocId).toBe('AUF');
      const sheetRow = SHEET_NATIONS.find((n) => n.id === id);
      expect(sheetRow?.blocId).toBe('AUF');
    }
  });

  it('provides a complete bilingual changelog from v1.0.0 through the active build with valid ISO release dates', () => {
    const version = getAppVersion();
    const buildDate = getAppBuildDate();
    expect(buildDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const resolved = getResolvedChangelog(version, buildDate);
    expect(resolved.length).toBeGreaterThanOrEqual(CHANGELOG_ENTRIES.length);
    expect(resolved.some((e) => e.version === '1.0.0')).toBe(true);
    expect(resolved[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    for (const entry of resolved) {
      expect(entry.version).toMatch(/^\d+\.\d+\.\d+/);
      expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(entry.codename.en.length).toBeGreaterThan(3);
      expect(entry.codename.th.length).toBeGreaterThan(3);
      expect(entry.highlights.en.length).toBeGreaterThan(0);
      expect(entry.highlights.th.length).toBeGreaterThan(0);
    }
  });
});
