---
name: rrr-rts-release-qa
description: Dual-platform Web (GitHub Pages) + signed offline Android APK (Capacitor 9) verification, bundle budget checks, asset parity checks, Vitest 4-tier E2E execution, live 1024x600 Chrome DevTools FPS/error audit, and GitHub Actions release monitoring for FuyukiVerse 1935 (RRR-RTS). Use before every commit/release to main or when diagnosing CI, APK, or Web deployment issues. Don't use for writing gameplay features (use rrr-rts-dev or rrr-rts-gameplay-iso).
---

# RRR-RTS: Dual-Platform Release & 4-Tier QA

Use this skill before pushing changes to `main` or verifying any release of **FuyukiVerse 1935: The Promise of Heartland** across both **Web (GitHub Pages)** and **Android APK (Capacitor 9)**.

## 1. One-Command Local QA Gate

Run the bundled executable gate script [`scripts/rrr-rts-qa-gate.sh`](scripts/rrr-rts-qa-gate.sh) from the repository root:

```bash
bash .agents/plugins/rrr-rts/skills/rrr-rts-release-qa/scripts/rrr-rts-qa-gate.sh
```

What the gate verifies automatically:
1. **Security & Git Hygiene**: Confirms no `*.jks`, `*.keystore`, `android/local.properties`, or `.agents/teamwork/` files are tracked by Git.
2. **Relative Path Audit**: Scans `src/` for forbidden root-absolute `"/sprites/` or `"/assets/` strings that break GitHub Pages subpath & Capacitor Android WebView.
3. **Strict TypeScript Check**: `npm run typecheck` (`tsc --noEmit`).
4. **Full Unit + 4-Tier E2E Test Suite**: `npm test` (`vitest run`).
5. **Production Build & `< 300 KB` Initial JS Budget**: `npm run build` + verifies main entry chunk in `dist/assets/` stays under `300 KB` raw (and warns above `250 KB`).
6. **Plugin Integrity**: Verifies `.agents/plugins/rrr-rts/plugin.json` and `rules/AGENTS.md` (`<= 24,000` bytes).
7. **Optional Android Asset Parity Check**: Pass `--sync-android` to run `npx cap sync android` locally (CI also runs `npx cap sync android` automatically on every push to `main`).

## 2. Live Browser Verification (`1024×600` Chrome DevTools)

For any UI, SVG map, or PixiJS renderer change:
1. Start a temporary preview server: `npm run preview -- --port 5178 --host 127.0.0.1` (`IsDaemon: true`).
2. Use Chrome DevTools MCP (`new_page` → `resize_page(1024, 600)` → `navigate_page`):
   - Verify `HomePage` → `NationSelect` (54 nations + OOB badges) → `StrategicView` (1,787-province SVG pan/zoom at `55–60 FPS`, playable bottom dock) → `SkirmishSetup` / `TacticalView` (2D isometric PixiJS battle + Victory Towers / HUD).
   - Verify `list_console_messages` reports **zero errors** and zero failed (`>= 400`) network requests.
3. Kill the temporary preview daemon once verified.

## 3. Dual-Platform CI Release Pipeline (`.github/workflows/release-dual-platform.yml`)

Every push to `main` automatically runs **Dual-Platform Release (Web + Android APK)**:
1. `npm ci` → `npm run typecheck` → `npm test` → `npm run build`
2. Deploys `./dist` to `gh-pages` (`https://fuyukawa-mitsuki.github.io/fuyukiverse-heartland-rts/`)
3. Runs `npx cap sync android` + patches `cdvPluginPostBuildExtras` guard if present
4. Decodes `ANDROID_KEYSTORE_BASE64` in `$RUNNER_TEMP` and runs `./gradlew assembleRelease --no-daemon` (`versionName: 1.2.<run_number>`, `versionCode: <run_number>`)
5. Verifies APK signature via `apksigner verify --verbose`
6. Publishes `FuyukiVerse-1935-latest.apk` and `FuyukiVerse-1935-v1.2.<run_number>.apk` to GitHub Release `latest` (cleaning stale `.apk` assets first).

Monitor after pushing:
```bash
gh run list --workflow=release-dual-platform.yml --limit 3
gh run watch --exit-status
```
