---
name: rrr-rts-data-sync
description: Canonical 1935 Google Sheets sync (Military Equipment & Politics spreadsheets via gdrive xlsx export, bypassing Sheets API 429 limits) into src/data/sheetNations.ts and Voronoi world map regeneration via scripts/generateProvinces.mjs for FuyukiVerse 1935 (RRR-RTS). Use when updating nation stats, military sizes, borders, capitals, or regenerating the 1,787-province map. Don't use for narrative lore writing (use rrr-rts-lore-canon) or sprite generation (use rrr-rts-art-pipeline).
---

# RRR-RTS: 1935 Sheet & Voronoi Map Sync

Use this skill whenever syncing canonical 1935 data from Google Drive spreadsheets into `src/data/sheetNations.ts` / `src/data/factions.ts`, or regenerating the high-definition 1,787-province Voronoi world map.

## 1. Authoritative Spreadsheet Sources

| Dataset | Google Drive File ID | Key Tabs / Columns |
| :--- | :--- | :--- |
| **FuyukiVerse A003 Season 6 \| Entity Stats (Military)** | `1JcQFOYIrV3hh4otjmCAYIwX9Wwxd8827tpmMqC-g-fg` | `Military Equipment` (Rank `#1..#54`, Personnel, Divisions, Specialized Force, Max Reserves, Motorized Supply, Tanks, Navy Vessels, Aircraft, Army/Navy/Air PWR) |
| **FuyukiVerse A003 Season 6 \| Reference Politics** | `1Voc0Hb34jEWgQ-5ZeI8gwfcpH7sowtBPkZwzlfLJuDY` | `Politics` (Nation Name, Regime, Capital, Power Tier, Bloc) |

## 2. CRITICAL: Always Use `gdrive readonly export`, Never `gsheets` Bulk Reads

The shared `gsheets` API frequently hits `HTTP 429` read-quota limits on multi-tab workbooks. Always export the workbook to `.xlsx` using `gdrive` and parse locally with Python!

Use the bundled helper script [`scripts/rrr-rts-sheet-export.py`](scripts/rrr-rts-sheet-export.py):

```bash
# Export & summarize Military Equipment sheet and diff against src/data/sheetNations.ts
python3 .agents/plugins/rrr-rts/skills/rrr-rts-data-sync/scripts/rrr-rts-sheet-export.py \
  --file-id 1JcQFOYIrV3hh4otjmCAYIwX9Wwxd8827tpmMqC-g-fg \
  --repo /home/antigravity/fuyukawa-mitsuki/fuyukiverse-heartland-rts

# Or inspect an already-exported local .xlsx file without network calls
python3 .agents/plugins/rrr-rts/skills/rrr-rts-data-sync/scripts/rrr-rts-sheet-export.py \
  --xlsx /tmp/entity_stats.xlsx \
  --repo /home/antigravity/fuyukawa-mitsuki/fuyukiverse-heartland-rts
```

## 3. Updating `src/data/sheetNations.ts` & `src/data/factions.ts`

1. Keep all **54 canonical nations** intact and in deterministic tier order (`8` Great Powers, `12` Secondary Powers, `21` Major Powers, `13` Minor Powers).
2. Preserve exact ISO-3 keys (`DEU`, `GBR`, `RUS`, `JPN`, `USA`, `FRA`, `ITA`, `CHI`, `BNL`, `BRZ`, `HEJ`, `INC`, `PRY`, `ECU`, `NPL`, etc.).
3. Verify zero-army edge cases stay playable:
   - `PRY` and `ECU` (`armyDivisions: 0`, `specializedForce: 0`) receive the `1`-militia floor in `buildFaction()`.
   - `NPL` (`armyDivisions: 0`, `specializedForce: 24000`) converts its Gurkha specialized force into `2` active divisions.
4. Ensure every new or renamed nation has a matching entry in `src/data/thaiNationNames.ts` and `src/data/factionSprites.ts`.

## 4. Regenerating the 1,787-Province Voronoi World Map

Whenever capitals, nation coordinates, territorial weights, or coastline geometry change:

```bash
node scripts/generateProvinces.mjs
```

This script updates three generated files atomically:
- `src/data/generatedProvinces.json` (Voronoi province graph & adjacency/seaLinks)
- `src/data/bakedGeoPaths.json` (pre-baked SVG geometry paths — zero runtime `<clipPath>`)
- `src/data/worldStats.ts` (`PROVINCE_COUNT`, `TOTAL_NATIONS`, `FACTION_PROVINCE_COUNTS` — lightweight static metadata with zero JSON imports)

## 5. Mandatory Post-Sync Verification

```bash
npx vitest run src/data/mapConnectivity.test.ts src/services/saveService.test.ts
npm run typecheck
npm test
```
