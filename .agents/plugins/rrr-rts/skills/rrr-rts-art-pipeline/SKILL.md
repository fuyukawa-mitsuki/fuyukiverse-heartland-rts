---
name: rrr-rts-art-pipeline
description: Faction sprite pipeline (8 Great Powers x 12 WebP unit/building assets, 54-nation visual inheritance in src/data/factionSprites.ts, prompt authoring in scripts/faction_art_prompts.json, sprite processing in scripts/build_faction_sprites.py, and 2K Google Drive FV-GAME archival via scripts/sync_drive_2k.py) for FuyukiVerse 1935 (RRR-RTS). Use when generating, replacing, auditing, or syncing faction unit/building art. Don't use for UI CSS styling (use rrr-rts-design-ui) or PixiJS depth/combat rendering logic (use rrr-rts-gameplay-iso).
---

# RRR-RTS: Faction Art & 2K Drive Pipeline

Use this skill for all unit/building sprite authoring, 8-Great-Power visual differentiation, 54-nation inheritance mapping, and 2K Google Drive archival in **FuyukiVerse 1935**.

## 1. Asset Topology & Visual Inheritance

- **Universal Fallback Kit** (`12` PNGs): `public/sprites/{bld,unit}_*.png`
- **8 Great Powers Bespoke Kits** (`8 × 12 = 96` WebPs): `public/sprites/factions/{deu,gbr,rus,jpn,usa,fra,ita,chi}/`
  - **6 Buildings**: `bld_hq.webp`, `bld_depot.webp`, `bld_barracks.webp`, `bld_foundry.webp`, `bld_artillery.webp`, `bld_bunker.webp`
  - **6 Units**: `unit_infantry.webp`, `unit_anti_tank.webp`, `unit_mechanized.webp`, `unit_tank.webp`, `unit_artillery.webp`, `unit_air.webp`
- **54-Nation Inheritance (`src/data/factionSprites.ts`)**:
  - Every non-Great-Power nation inherits the historically/bloc-aligned Great Power art kit via `resolveFactionArtSet(factionId)` (with `universal` PNG fallback), while keeping unique Swiss-Editorial faction banners and tactical team rings.
- **Stage 1 vs Stage 2 Art**:
  - `FACTION_ART_METADATA[id].stage` upgrades from `'stage1_stylized'` → `'stage2_bespoke_2k'` once a Great Power's bespoke 2K wave lands.
  - **IMPORTANT**: Do NOT cancel or modify the scheduled Stage 2 6-hour AI art trigger (`c2460787-50ca-57ff-b9d4-0a17bd3f98f9`).

## 2. Pipeline Scripts

| Script | Responsibility |
| :--- | :--- |
| `scripts/faction_art_prompts.json` | Canonical 1935 art prompts for all 8 Great Powers × 12 classes (soldiers, AT crews, halftracks, tanks, howitzers, aircraft, and real architectural buildings — never flat boxes). |
| `scripts/build_faction_sprites.py` | Chroma/background removal, tight cropping, isometric grounding, WebP compression, and updating `public/sprites/factions/<iso>/`. |
| `scripts/sync_drive_2k.py` | Archives full-resolution 2K masters into Google Drive folder `FV-GAME` so the GitHub repo stays compact for fast Web + Android APK delivery. |
| `scripts/rrr-rts-art-audit.py` (bundled here) | Verifies all `96` Great Power WebPs + `12` universal PNGs exist, checks file sizes & non-zero dimensions, and verifies `factionSprites.ts` tests pass. |

## 3. Running the Bundled Sprite Audit

```bash
python3 .agents/plugins/rrr-rts/skills/rrr-rts-art-pipeline/scripts/rrr-rts-art-audit.py \
  --repo /home/antigravity/fuyukawa-mitsuki/fuyukiverse-heartland-rts
```

## 4. Art Quality & Delivery Rules

1. **Real 1935 Silhouettes**: Soldiers must show squads/rifles, tanks show turrets/tracks, artillery shows gun carriages, and buildings must look like real 1935 military architecture (Ruhr concrete citadels, Vickers tank works, Ural factories, imperial barracks) — never geometric boxes.
2. **Transparent Isometric Cutouts**: All runtime WebPs in `public/sprites/factions/` MUST have clean alpha transparency (no white/black/checkerboard halos) and reasonable WebP sizes (`< 250 KB` per sprite) to keep the offline Android APK lean (`~11–16 MB`).
3. **Sync Both Platforms**: After updating sprites in `public/sprites/`, run `npm run build` and `npx vitest run src/data/__tests__/factionSprites.test.ts` before committing.
