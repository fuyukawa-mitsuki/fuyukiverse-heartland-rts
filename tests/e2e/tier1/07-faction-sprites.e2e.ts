import fs from 'node:fs';
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { repoPath } from '../helpers/testUtils';
import {
  BUILDING_SPRITE_SLUGS,
  MAJOR_ART_FACTIONS,
  UNIT_SPRITE_SLUGS,
  getAllFactionSpritePaths,
} from '../../../src/data/factionSprites';

function isValidWebp(absPath: string): boolean {
  if (!fs.existsSync(absPath)) return false;
  const buf = fs.readFileSync(absPath);
  if (buf.length < 16) return false;
  return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
}

function sha256(absPath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex');
}

describe('Tier 1.7 — Major Faction Unique Units & Buildings Sprite Assets', () => {
  it('stores all 96 valid WebP faction sprites in public/sprites/factions/ with distinct visuals per Great Power', () => {
    const allPaths = getAllFactionSpritePaths();
    expect(allPaths).toHaveLength(96);

    for (const rel of allPaths) {
      const abs = repoPath('public', rel);
      expect(isValidWebp(abs), `Missing or invalid WebP sprite public/${rel}`).toBe(true);
    }

    // Verify all 8 Great Powers have visually distinct files (unique SHA-256) for EVERY unit & building
    for (const slug of Object.values(UNIT_SPRITE_SLUGS)) {
      const hashes = new Set(
        MAJOR_ART_FACTIONS.map((fac) => sha256(repoPath('public/sprites/factions', fac.toLowerCase(), `unit_${slug}.webp`)))
      );
      expect(hashes.size, `All 8 Great Powers must have distinct unit_${slug} sprites`).toBe(8);
    }
    for (const slug of Object.values(BUILDING_SPRITE_SLUGS)) {
      const hashes = new Set(
        MAJOR_ART_FACTIONS.map((fac) => sha256(repoPath('public/sprites/factions', fac.toLowerCase(), `bld_${slug}.webp`)))
      );
      expect(hashes.size, `All 8 Great Powers must have distinct bld_${slug} sprites`).toBe(8);
    }
  });

  it('wires on-demand multi-faction texture resolution in IsometricBattleRenderer and UI previews across HUD, NationSelect & HomePage', () => {
    const rendererSrc = fs.readFileSync(repoPath('src/renderers/IsometricBattleRenderer.ts'), 'utf8');
    expect(rendererSrc).toContain('loadSpritesForFactions');
    expect(rendererSrc).toContain('resolveBuildingTexture');
    expect(rendererSrc).toContain('resolveUnitTexture');
    expect(rendererSrc).toContain('b.factionId');
    expect(rendererSrc).toContain('u.factionId');

    const tacSrc = fs.readFileSync(repoPath('src/components/TacticalView.tsx'), 'utf8');
    expect(tacSrc).toContain('getUnitSpriteUrl');
    expect(tacSrc).toContain('getBuildingSpriteUrl');

    const nationSrc = fs.readFileSync(repoPath('src/components/NationSelect.tsx'), 'utf8');
    expect(nationSrc).toContain('getUnitSpriteUrl');
    expect(nationSrc).toContain('getBuildingSpriteUrl');

    const homeSrc = fs.readFileSync(repoPath('src/components/HomePage.tsx'), 'utf8');
    expect(homeSrc).toContain('MAJOR_ART_FACTIONS');
    expect(homeSrc).toContain('getUnitSpriteUrl');
    expect(homeSrc).toContain('getBuildingSpriteUrl');
  });
});
