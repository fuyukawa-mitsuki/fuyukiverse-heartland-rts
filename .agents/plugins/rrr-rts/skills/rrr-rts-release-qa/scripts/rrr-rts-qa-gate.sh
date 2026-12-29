#!/usr/bin/env bash
set -euo pipefail

# RRR-RTS Pre-Release Dual-Platform QA Gate
# Usage: bash .agents/plugins/rrr-rts/skills/rrr-rts-release-qa/scripts/rrr-rts-qa-gate.sh [--cap-sync]

RUN_CAP_SYNC=false
for arg in "$@"; do
  case "$arg" in
    --cap-sync|--sync-android) RUN_CAP_SYNC=true ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

echo "=== [1/7] Security & Git Hygiene Check ==="
BAD_TRACKED=$(git ls-files | grep -E '(\.(jks|keystore)$|^android/local\.properties$|^\.agents/teamwork/)' || true)
if [[ -n "$BAD_TRACKED" ]]; then
  echo "[FAIL] Forbidden secret/scratch files tracked in git:" >&2
  echo "$BAD_TRACKED" >&2
  exit 1
fi
echo "[PASS] Zero tracked keystores, local.properties, or teamwork logs."

echo "=== [2/7] Relative Asset Path Check ==="
ABS_ASSET_HITS=$(grep -rnE "['\"]/(sprites|brand|icons|banners|assets)/" src/ || true)
if [[ -n "$ABS_ASSET_HITS" ]]; then
  echo "[FAIL] Forbidden root-absolute asset path(s) found in src/ (must use ./):" >&2
  echo "$ABS_ASSET_HITS" >&2
  exit 1
fi
echo "[PASS] All src/ asset references use relative ./ paths."

echo "=== [3/7] TypeScript Typecheck ==="
npm run typecheck

echo "=== [4/7] Production Build & Initial Entry Bundle Budget (< 300 KB) ==="
npm run build
ENTRY_JS=$(find dist/assets -maxdepth 1 -name 'index-*.js' | head -n 1 || true)
if [[ -z "$ENTRY_JS" ]]; then
  echo "[FAIL] Could not locate main index-*.js bundle in dist/assets/" >&2
  exit 1
fi
ENTRY_BYTES=$(wc -c < "$ENTRY_JS")
ENTRY_KB=$(( (ENTRY_BYTES + 1023) / 1024 ))
echo "  Main entry bundle: $ENTRY_JS (${ENTRY_KB} KB raw)"
if (( ENTRY_BYTES > 307200 )); then
  echo "[FAIL] Initial JS entry bundle exceeds 300 KB budget (${ENTRY_KB} KB > 300 KB)!" >&2
  exit 1
fi
echo "[PASS] Initial JS entry bundle within 300 KB budget."

echo "=== [5/7] Local Android Web Asset Parity Mirror ==="
ANDROID_PUBLIC="android/app/src/main/assets/public"
if [[ "$RUN_CAP_SYNC" == "true" ]]; then
  npx cap sync android
elif [[ -d "android/app/src/main/assets" ]]; then
  rm -rf "$ANDROID_PUBLIC"
  mkdir -p "$ANDROID_PUBLIC"
  cp -a dist/. "$ANDROID_PUBLIC/"
  echo "[PASS] Mirrored dist/ -> $ANDROID_PUBLIC/ for Tier-4 parity check."
fi

echo "=== [6/7] Vitest Unit + 4-Tier E2E Suite ==="
npm test
if [[ -f "tests/e2e/vitest.e2e.config.ts" ]]; then
  npx vitest run --config tests/e2e/vitest.e2e.config.ts
fi

echo "=== [7/7] RRR-RTS Plugin Size & Manifest Check ==="
PLUGIN_DIR=".agents/plugins/rrr-rts"
if [[ -f "$PLUGIN_DIR/rules/AGENTS.md" ]]; then
  RULES_BYTES=$(wc -c < "$PLUGIN_DIR/rules/AGENTS.md")
  echo "  rules/AGENTS.md size: ${RULES_BYTES} / 24000 bytes"
  if (( RULES_BYTES > 24000 )); then
    echo "[FAIL] rules/AGENTS.md exceeds Antigravity 24,000 byte limit!" >&2
    exit 1
  fi
fi

echo "=== [ALL 7 GATES PASSED] RRR-RTS is ready for dual-platform release! ==="
