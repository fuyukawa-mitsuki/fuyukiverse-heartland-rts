#!/usr/bin/env python3
"""
RRR-RTS Helper: Audit all 8 Great Powers (96 WebP sprites) + 12 universal PNG fallbacks
for existence, non-empty payloads, and WebP size budget compliance.
"""

import argparse
import sys
from pathlib import Path

MAJOR_FACTIONS = ["deu", "gbr", "rus", "jpn", "usa", "fra", "ita", "chi"]
ASSET_SLUGS = [
    "bld_hq",
    "bld_depot",
    "bld_barracks",
    "bld_foundry",
    "bld_artillery",
    "bld_bunker",
    "unit_infantry",
    "unit_anti_tank",
    "unit_mechanized",
    "unit_tank",
    "unit_artillery",
    "unit_air",
]
MAX_SPRITE_KB = 350.0


def main() -> int:
    parser = argparse.ArgumentParser(description="RRR-RTS Faction Sprite Asset Auditor")
    parser.add_argument("--repo", default=".", help="Path to fuyukiverse-heartland-rts repository root")
    args = parser.parse_args()

    repo = Path(args.repo).resolve()
    sprites_dir = repo / "public" / "sprites"
    missing: list[str] = []
    oversized: list[tuple[str, float]] = []
    total_bytes = 0

    # 1. Universal PNG fallbacks
    for slug in ASSET_SLUGS:
        p = sprites_dir / f"{slug}.png"
        if not p.exists() or p.stat().st_size == 0:
            missing.append(str(p.relative_to(repo)))
        else:
            total_bytes += p.stat().st_size

    # 2. 8 Great Power WebP sets
    faction_totals: dict[str, tuple[int, int]] = {}
    for fac in MAJOR_FACTIONS:
        present = 0
        fac_bytes = 0
        for slug in ASSET_SLUGS:
            p = sprites_dir / "factions" / fac / f"{slug}.webp"
            if not p.exists() or p.stat().st_size == 0:
                missing.append(str(p.relative_to(repo)))
            else:
                sz = p.stat().st_size
                present += 1
                fac_bytes += sz
                total_bytes += sz
                kb = sz / 1024.0
                if kb > MAX_SPRITE_KB:
                    oversized.append((str(p.relative_to(repo)), kb))
        faction_totals[fac.upper()] = (present, fac_bytes)

    print("[RRR-RTS Art Audit] Sprite Coverage Summary:")
    for fac, (present, b) in faction_totals.items():
        print(f"  {fac}: {present}/{len(ASSET_SLUGS)} WebPs ({b / 1024:.1f} KB)")
    print(f"  Total sprite payload (96 WebPs + 12 universal PNGs): {total_bytes / (1024 * 1024):.2f} MB")

    if oversized:
        print(f"[WARN] {len(oversized)} sprite(s) exceed {MAX_SPRITE_KB:.0f} KB:")
        for rel, kb in oversized:
            print(f"    - {rel}: {kb:.1f} KB")

    if missing:
        print(f"[FAIL] Missing {len(missing)} required sprite file(s):", file=sys.stderr)
        for rel in missing:
            print(f"    - {rel}", file=sys.stderr)
        return 1

    print("[PASS] All 108 required sprites (12 universal + 96 Great Power WebPs) verified.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
