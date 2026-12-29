# RRR-RTS Combat, OOB & 2D Isometric Math Reference

Exact constants and formulas verified against `src/data/factions.ts`, `src/engine/strategic/strategicEngine.ts`, `src/engine/tactical/tacticalTypes.ts`, and `src/engine/tactical/isoMath.ts`.

## 1. Strategic Layer Economy & 1935 Asymmetric OOB

### Construction & Recruitment Costs (`strategicEngine.ts`)
- **Factory**: `120` IC (max `8` per province)
- **Fort**: `90` IC (max `5` per province)
- **Airbase**: `140` IC
- **Recruit Infantry**: `70` IC, `60` MP, `15` Oil
- **Recruit Armor**: `140` IC, `45` MP, `55` Oil
- **Recruit Artillery**: `110` IC, `40` MP, `30` Oil
- **Reinforce**: `45` IC, `40` MP, `10` Oil
- **Lend-Lease Cooldown**: `30` days | **World Conquest Victory**: `55%` of provinces

### Canonical 1935 OOB Conversion (`factions.ts`)
- **Active Infantry & Specialized Forces**: Regular divisions (`12,000` troops/div) + specialized force conversion (e.g., `NPL` gets `2` Gurkha divisions from `24,000` specialized personnel); `PRY` and `ECU` get a `1`-militia floor so every nation starts playable.
- **Armor Battalions**: Scaled from exact `tanks` count (`0..2,080`; e.g., `CHI` has `2,080` tanks, `GBR` `840`, `RUS`/`DEU` `720`).
- **Artillery Regiments**: `rawTotalDivs >= 1 ? Math.max(1, Math.round(rawTotalDivs * (0.22 + motorizedSupply * 0.14))) : 0`.
- **Air Wings**: `aircraft > 0 ? Math.max(1, Math.round(aircraft / 50)) : 0`.
- **Multi-Corps Frontier Deployment**: `1` to `12` corps per nation (`187` total Day-1 corps across all 54 nations), positioned deterministically on capital + border/frontier provinces.
- **Reserve-Scaled Starting Manpower**: `reserveFactor = Math.log10(maxReserves / 20000 + 1)`; `startingManpower = Math.max(90, Math.round(95 + reserveFactor * 165 + (personnel / 1800000) * 280))`.
- **Canonical 1935 Day-1 Active Wars**: `PAL <-> HEJ` and `RUS <-> MNG`.
- **Special Alliance Rule**: `GBR` is simultaneously an `ATO` Great Power and allied to all `IFN` members (London HQ).

## 2. Tactical Unit Blueprints (`tacticalTypes.ts`)

| UnitKind | Cost (REQ) | Build (s) | HP | Speed | DMG | Range | CD (s) | Vision | Armor | Bonus Vs | Trained At |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `infantry` | 60 | 4.0 | 100 | 2.3 | 12 | 4.2 | 0.90 | 6 | light | — | `barracks` / `hq` |
| `anti_tank` | 95 | 5.5 | 90 | 1.9 | 28 | 5.5 | 1.50 | 6 | light | heavy | `barracks` |
| `mechanized` | 120 | 6.0 | 170 | 3.4 | 18 | 4.8 | 0.85 | 7 | light | light | `armor_foundry` |
| `medium_tank` | 185 | 8.0 | 310 | 2.4 | 36 | 5.6 | 1.70 | 7 | heavy | building | `armor_foundry` |
| `artillery` | 210 | 9.0 | 140 | 1.5 | 54 | 9.5 | 3.00 | 6 | light | building (splash `2.0`) | `artillery_battery` |
| `air_recon` | 230 | 8.0 | 190 | 4.5 | 32 | 5.2 | 1.20 | 10 | air | — (splash `1.2`) | `hq` |

## 3. Tactical Building Blueprints (`tacticalTypes.ts`)

| BuildingKind | Cost (REQ) | HP | Footprint | Vision | REQ/s | Weapon (DMG / Range / CD) | Trains |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `hq` | 400 | 1200 | 2×2 | 9 | +8 | 18 / 6.0 / 1.2s | `infantry`, `air_recon` |
| `supply_depot` | 130 | 420 | 1×1 | 5 | +12 | — | — |
| `barracks` | 160 | 520 | 2×2 | 6 | — | — | `infantry`, `anti_tank` |
| `armor_foundry` | 240 | 680 | 2×2 | 6 | — | — | `mechanized`, `medium_tank` |
| `artillery_battery` | 260 | 560 | 2×2 | 6 | — | — | `artillery` |
| `bunker` | 140 | 600 | 1×1 | 7 | — | 24 / 6.5 / 0.9s | — |

## 4. Tactical Depth & 2D Isometric Projection

- **Cover (`inCover`)**: Units standing on `forest`, `ruins`, `sandbags`, or `trench` receive `+30%` damage reduction.
- **Suppression**: `0..100`; at `>= 50`, movement slows by `45%` and fire rate slows by `30%`.
- **Veterancy (`vetRank 0..3`)**: `+10%` max HP and `+10%` damage per rank.
- **Isometric Math (`isoMath.ts`)**:
  - `gridToIso(gx, gy) = { x: (gx - gy) * 32, y: (gx + gy) * 16 }`
  - `isoToGrid(ix, iy) = { x: (ix / 32 + iy / 16) / 2, y: (iy / 16 - ix / 32) / 2 }`
  - `isoDepthKey(gx, gy, layerOffset = 0) = (gx + gy) * 100 + layerOffset`
- **Victory Tower Bleed (`victory_tower`)**: `1,000` starting VP per side across 3 towers; `1–1` tied control = `0` bleed; `2–1` majority = standard bleed; `3–0` total sweep = `-7.5 VP/s` bleed.
