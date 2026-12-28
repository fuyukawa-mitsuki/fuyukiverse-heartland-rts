import { describe, expect, it } from 'vitest';
import { ALL_FACTION_IDS } from '../factions';
import {
  BUILDING_SPRITE_SLUGS,
  FACTION_ART_METADATA,
  MAJOR_ART_FACTIONS,
  UNIT_SPRITE_SLUGS,
  getAllFactionSpritePaths,
  getBuildingSpriteUrl,
  getFactionBuildingLabel,
  getFactionUnitLabel,
  getUnitSpriteUrl,
  isMajorArtFaction,
  resolveFactionArtSet,
} from '../factionSprites';
import { BuildingKind, UnitKind } from '../../engine/tactical/tacticalTypes';

const ALL_UNITS = Object.keys(UNIT_SPRITE_SLUGS) as UnitKind[];
const ALL_BUILDINGS = Object.keys(BUILDING_SPRITE_SLUGS) as BuildingKind[];

describe('factionSprites registry & 54-nation inheritance', () => {
  it('assigns every one of the 8 Great Powers its own unique art set and metadata', () => {
    expect(MAJOR_ART_FACTIONS).toHaveLength(8);
    const resolved = new Set(MAJOR_ART_FACTIONS.map((id) => resolveFactionArtSet(id)));
    expect(resolved.size).toBe(8);

    for (const fac of MAJOR_ART_FACTIONS) {
      expect(isMajorArtFaction(fac)).toBe(true);
      expect(resolveFactionArtSet(fac)).toBe(fac);
      expect(FACTION_ART_METADATA[fac]).toBeDefined();
      expect(FACTION_ART_METADATA[fac].unitLabels.medium_tank.en.length).toBeGreaterThan(2);
      expect(FACTION_ART_METADATA[fac].buildingLabels.hq.en.length).toBeGreaterThan(2);
    }
  });

  it('produces 96 distinct relative sprite URLs across all 8 Great Powers (6 units + 6 buildings each)', () => {
    const urls = new Set<string>();
    for (const fac of MAJOR_ART_FACTIONS) {
      for (const uk of ALL_UNITS) {
        const u = getUnitSpriteUrl(fac, uk);
        expect(u.startsWith('./sprites/factions/')).toBe(true);
        expect(u.endsWith('.webp')).toBe(true);
        urls.add(u);
      }
      for (const bk of ALL_BUILDINGS) {
        const b = getBuildingSpriteUrl(fac, bk);
        expect(b.startsWith('./sprites/factions/')).toBe(true);
        expect(b.endsWith('.webp')).toBe(true);
        urls.add(b);
      }
    }
    expect(urls.size).toBe(96);
    expect(getAllFactionSpritePaths()).toHaveLength(96);
  });

  it('resolves all 54 playable nations deterministically via cultural/bloc inheritance', () => {
    expect(ALL_FACTION_IDS.length).toBe(54);
    for (const fid of ALL_FACTION_IDS) {
      const artSet = resolveFactionArtSet(fid);
      expect(artSet).not.toBe('universal');
      expect(MAJOR_ART_FACTIONS).toContain(artSet);
      expect(getUnitSpriteUrl(fid, 'medium_tank').startsWith('./sprites/factions/')).toBe(true);
      expect(getBuildingSpriteUrl(fid, 'hq').startsWith('./sprites/factions/')).toBe(true);
      expect(getFactionUnitLabel(fid, 'infantry')).not.toBeNull();
      expect(getFactionBuildingLabel(fid, 'hq')).not.toBeNull();
    }
    // Spot-check key cultural inheritance pairs
    expect(resolveFactionArtSet('CAN')).toBe('GBR');
    expect(resolveFactionArtSet('AUS')).toBe('GBR');
    expect(resolveFactionArtSet('POL')).toBe('RUS');
    expect(resolveFactionArtSet('ESP')).toBe('ITA');
    expect(resolveFactionArtSet('MEX')).toBe('USA');
    expect(resolveFactionArtSet('BNL')).toBe('FRA');
    expect(resolveFactionArtSet('THA')).toBe('JPN');
  });

  it('falls back safely to universal PNG sprites for unknown faction IDs', () => {
    expect(resolveFactionArtSet('UNKNOWN_999')).toBe('universal');
    expect(getUnitSpriteUrl('UNKNOWN_999', 'medium_tank')).toBe('./sprites/unit_tank.png');
    expect(getBuildingSpriteUrl('UNKNOWN_999', 'hq')).toBe('./sprites/bld_hq.png');
  });
});
