import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(__dirname, '../..');
const PLUGIN_ROOT = path.join(REPO_ROOT, '.agents', 'plugins', 'rrr-rts');
const SKILLS_ROOT = path.join(PLUGIN_ROOT, 'skills');

const EXPECTED_SKILLS = [
  'rrr-rts-dev',
  'rrr-rts-design-ui',
  'rrr-rts-gameplay-iso',
  'rrr-rts-lore-canon',
  'rrr-rts-data-sync',
  'rrr-rts-art-pipeline',
  'rrr-rts-campaign-author',
  'rrr-rts-release-qa',
] as const;

const EXPECTED_BUNDLED_FILES = [
  'rrr-rts-design-ui/references/swiss-tokens-and-layout.md',
  'rrr-rts-gameplay-iso/references/combat-and-iso-math.md',
  'rrr-rts-lore-canon/references/iso-nations-and-blocs.md',
  'rrr-rts-campaign-author/references/campaign-schema-and-balance.md',
  'rrr-rts-data-sync/scripts/rrr-rts-sheet-export.py',
  'rrr-rts-art-pipeline/scripts/rrr-rts-art-audit.py',
  'rrr-rts-release-qa/scripts/rrr-rts-qa-gate.sh',
] as const;

function parseFrontmatter(content: string): Record<string, string> {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const result: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const key = line.slice(0, idx).trim();
      const value = line.slice(idx + 1).trim();
      result[key] = value;
    }
  }
  return result;
}

describe('RRR-RTS Antigravity Plugin & Skills Bundle', () => {
  it('declares a valid plugin.json manifest with RRR-RTS display name', () => {
    const manifestPath = path.join(PLUGIN_ROOT, 'plugin.json');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    expect(manifest.name).toBe('RRR-RTS');
    expect(manifest.repository?.url).toContain('fuyukiverse-heartland-rts');
    expect(manifest.homepage).toMatch(/^https:\/\//);
  });

  it('ships consolidated rules/AGENTS.md strictly under the 24,000 byte limit', () => {
    const rulesPath = path.join(PLUGIN_ROOT, 'rules', 'AGENTS.md');
    expect(fs.existsSync(rulesPath)).toBe(true);
    const stat = fs.statSync(rulesPath);
    expect(stat.size).toBeGreaterThan(500);
    expect(stat.size).toBeLessThanOrEqual(24_000);
    const content = fs.readFileSync(rulesPath, 'utf-8');
    for (const skill of EXPECTED_SKILLS) {
      expect(content).toContain(skill);
    }
  });

  it('contains all 8 rrr-rts-* skills with compliant YAML frontmatter and RRR-RTS headings', () => {
    const actualDirs = fs
      .readdirSync(SKILLS_ROOT, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();

    expect(actualDirs).toEqual([...EXPECTED_SKILLS].sort());

    for (const skillName of EXPECTED_SKILLS) {
      const skillFile = path.join(SKILLS_ROOT, skillName, 'SKILL.md');
      expect(fs.existsSync(skillFile), `Missing ${skillFile}`).toBe(true);
      const text = fs.readFileSync(skillFile, 'utf-8');
      const fm = parseFrontmatter(text);

      expect(fm.name).toBe(skillName);
      expect(fm.name).toMatch(/^rrr-rts-[a-z0-9-]+$/);
      expect(fm.description).toBeTruthy();
      expect(fm.description.length).toBeGreaterThan(40);
      expect(text).toContain('# RRR-RTS:');
    }
  });

  it('bundles all referenced documentation files and executable helper scripts', () => {
    for (const rel of EXPECTED_BUNDLED_FILES) {
      const full = path.join(SKILLS_ROOT, rel);
      expect(fs.existsSync(full), `Missing bundled resource: ${rel}`).toBe(true);
      const text = fs.readFileSync(full, 'utf-8');
      expect(text.trim().length).toBeGreaterThan(100);
      if (rel.includes('/scripts/')) {
        expect(text.startsWith('#!/usr/bin/env ')).toBe(true);
      }
    }
  });

  it('updates .gitignore to track .agents/plugins/ while ignoring transient .agents/* scratch folders', () => {
    const gitignore = fs.readFileSync(path.join(REPO_ROOT, '.gitignore'), 'utf-8');
    expect(gitignore).toContain('.agents/*');
    expect(gitignore).toContain('!.agents/plugins/');
    expect(gitignore).not.toMatch(/^\.agents\/$/m);
  });
});
