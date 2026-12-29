# RRR-RTS — FuyukiVerse 1935: The Promise of Heartland

Always-on engineering, design, lore, and release guardrails for **FuyukiVerse 1935: The Promise of Heartland** (codename **RRR-RTS**).

## 1. Project Identity & Live Endpoints

- **Repository**: `fuyukawa-mitsuki/fuyukiverse-heartland-rts` (default branch: `main`, local path: `/home/antigravity/fuyukawa-mitsuki/fuyukiverse-heartland-rts`)
- **Live Web (GitHub Pages)**: `https://fuyukawa-mitsuki.github.io/fuyukiverse-heartland-rts/`
- **Signed Offline Android APK**: `https://github.com/fuyukawa-mitsuki/fuyukiverse-heartland-rts/releases/latest/download/FuyukiVerse-1935-latest.apk` (`com.fuyukiverse.heartland1935`)
- **Canonical World Scale**: **54 playable nations** (all unlocked), **1,787 Voronoi provinces**, **6 alliance blocs** (`ATO`, `IFN`, `EURASIAN_UNION`, `TREATY_OF_ROME`, `AUF`, `NON_ALIGNED`), **8 Great Powers** with bespoke art kits (`DEU`, `GBR`, `RUS`, `JPN`, `USA`, `FRA`, `ITA`, `CHI`).
- **Scheduled Automation Notice**: Do **not** cancel or disturb the Stage 2 6-hour AI art scheduled trigger (`c2460787-50ca-57ff-b9d4-0a17bd3f98f9`).

## 2. RRR-RTS Skill Routing Table

Load the matching `rrr-rts-*` skill before making non-trivial edits in its domain:

| Task Domain | Skill Name |
| :--- | :--- |
| App architecture, Vite/PixiJS/Zustand/Capacitor, saves, performance | `rrr-rts-dev` |
| Swiss-Editorial UI styling, mobile/tablet UX (`1024×600`), EN/TH i18n, GDD | `rrr-rts-design-ui` |
| Grand Strategy OOB/supply/combat math, 2D Isometric PixiJS RTS mechanics | `rrr-rts-gameplay-iso` |
| FuyukiVerse 1935 canon, 54 ISO-3 codes, blocs, characters, Shinsekai lore | `rrr-rts-lore-canon` |
| Google Sheets sync (Military Equipment / Politics) & Voronoi map regeneration | `rrr-rts-data-sync` |
| Faction WebP sprites, 8 Great Powers prompts, 54-nation inheritance, FV-GAME Drive | `rrr-rts-art-pipeline` |
| Annihilation Hub campaigns (`3×5` missions), Skirmish victory modes, 1935 events | `rrr-rts-campaign-author` |
| Build, Android APK parity, Vitest 4-tier E2E, DevTools audit, CI release watch | `rrr-rts-release-qa` |

## 3. Non-Negotiable Engineering Invariants

1. **Relative Asset Paths Only**: Always reference static assets with `./sprites/...`, `./brand/...`, `./icons/...`, `./banners/...`, or `./assets/...` (never root-absolute `/sprites/...` or `/assets/...`). Root-absolute paths break both GitHub Pages subpath hosting (`/fuyukiverse-heartland-rts/`) and Capacitor Android WebView (`capacitor://localhost`).
2. **Initial Web Bundle Budget (`< 300 KB`)**: Never eagerly import `generatedProvinces.json` or `worldMap.ts` in landing/title/menu routes. Keep static summary counters in `src/data/worldStats.ts` (zero heavy JSON imports) and keep static sprite/brand art in `public/sprites/` and `public/brand/`.
3. **60 FPS Strategic SVG Map**: Never add `<clipPath>` or per-frame React state re-renders inside the 1,787-province SVG renderer (`src/renderers/StrategicMapRenderer.ts`). Batch static geometry and pan/zoom via CSS/SVG transforms.
4. **Zero-Leak PixiJS 8 Tactical Engine**: Pool particles/projectiles/floating damage markers in `src/renderers/IsometricBattleRenderer.ts` and explicitly `.destroy()` textures/containers on battle teardown.
5. **Swiss-Editorial UI Discipline**: Use the canonical tokens in `src/index.css` (`#F4F2EC` paper, `#FAFAF7` surface, `#E8E4DA` muted, `#111111` ink, `#D92B2B` signal red, `#1B3B6F` strategic blue). Reject neon gradients, glassmorphism, or dark generic sci-fi UI. Keep all bottom controls safely playable on `1024×600` tablets and notched Android screens using `.pb-safe` / `100dvh`.
6. **Mode 01 vs Mode 02 Balance Separation**:
   - **Mode 01 (Grand Strategy)**: Strictly reflects canonical 1935 asymmetric military sizes (`1–12` frontier corps, `187` Day-1 corps, reserve manpower bonus, motorized supply, coastal naval gunfire support `+0–15%`, proportional tactical casualty carryback).
   - **Mode 02 (Annihilation Skirmish)**: Strictly preserves fair `1:1` starting forces regardless of nation rank, unless a Story Campaign mission explicitly defines asymmetric forces in `src/data/annihilationCampaigns.ts`.
7. **Save Compatibility**: Maintain backward compatibility with `saveService.ts` v2 `CompactArmyTuple` serialization; never break loading older v1/v2 save blobs.
8. **Bilingual Parity (EN + TH)**: Every player-facing string, nation name, event, and campaign briefing must provide `{ en, th }` via `BilingualText` (`src/data/i18n.ts`, `strategicI18n.ts`, `tacticalI18n.ts`, `thaiNationNames.ts`).
9. **Sheets Quota Guard**: Never rely on `gsheets readonly info` when bulk-reading canonical spreadsheets (prone to HTTP 429 shared read quota). Export via `gdrive readonly export <FILE_ID> ... --format xlsx` and parse locally with Python.
10. **Strict Secret & Git Hygiene**: Never commit `*.jks`, `*.keystore`, `android/local.properties`, or transient `.agents/teamwork/` logs. Signing secrets live exclusively in GitHub Actions Secrets.

## 4. Mandatory Pre-Release Verification Gate

Before pushing code changes to `main`:
1. Run `npm run typecheck`, `npm test`, and `npm run build` (or run `.agents/plugins/rrr-rts/skills/rrr-rts-release-qa/scripts/rrr-rts-qa-gate.sh`).
2. Keep `android/app/src/main/assets/public/` in parity when touching web assets (`npx cap sync android` or verify CI sync).
3. For UI/renderer changes, verify live at `1024×600` with zero console/page errors and smooth frame pacing.
4. Watch `.github/workflows/release-dual-platform.yml` on `main` to confirm both GitHub Pages and the signed Android APK publish cleanly.
