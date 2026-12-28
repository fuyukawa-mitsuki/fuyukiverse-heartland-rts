#!/usr/bin/env python3
"""
Idempotent Google Drive 2K Master Archival Sync for FuyukiVerse 1935.
Archives 2K masters into:
  FV-GAME (1jCdP_A1-WoUyW2o6AAOD3HhfcTSCtk_y) / FuyukiVerse_1935_2K_Art_Assets /
    ├── universal/
    ├── banners/
    └── factions/
        ├── DEU/ GBR/ RUS/ JPN/ USA/ FRA/ ITA/ CHI/

Usage:
  python3 scripts/sync_drive_2k.py --universal
  python3 scripts/sync_drive_2k.py --wave DEU --source-dir /tmp/wave_2k/DEU
"""

import argparse
import json
import subprocess
from pathlib import Path
from typing import Dict, List, Optional

REPO_ROOT = Path(__file__).resolve().parent.parent
HIGH_RES_DIR = REPO_ROOT / "assets" / "high-res"
ROOT_FOLDER_ID = "1jCdP_A1-WoUyW2o6AAOD3HhfcTSCtk_y"
ARCHIVE_SUBFOLDER_NAME = "FuyukiVerse_1935_2K_Art_Assets"
FACTIONS = ["DEU", "GBR", "RUS", "JPN", "USA", "FRA", "ITA", "CHI"]


def run_gdrive(args: List[str], parse_json: bool = False):
    cmd = ["gdrive"] + args + (["--json"] if parse_json else [])
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    if parse_json:
        return json.loads(res.stdout) if res.stdout.strip() else []
    return res.stdout.strip()


def list_children(folder_id: str) -> List[dict]:
    data = run_gdrive(["readonly", "ls", folder_id, "--max", "200"], parse_json=True)
    if isinstance(data, dict) and "files" in data:
        return data["files"]
    if isinstance(data, list):
        return data
    return []


def ensure_folder(parent_id: str, name: str) -> str:
    for item in list_children(parent_id):
        if item.get("name") == name and "folder" in str(item.get("mimeType", "")):
            return item["id"]
    run_gdrive(["mutate", "mkdir", name, "--parent", parent_id], parse_json=False)
    for item in list_children(parent_id):
        if item.get("name") == name and "folder" in str(item.get("mimeType", "")):
            return item["id"]
    raise RuntimeError(f"Failed to resolve created Drive folder '{name}' under {parent_id}")


def upload_or_update(folder_id: str, local_path: Path, existing_map: Dict[str, str]) -> str:
    fname = local_path.name
    if fname in existing_map:
        file_id = existing_map[fname]
        run_gdrive(["mutate", "update", file_id, str(local_path)], parse_json=False)
        print(f"  [UPDATED] {fname} ({file_id})")
        return file_id
    out = run_gdrive(["mutate", "upload", str(local_path), "--parent", folder_id], parse_json=False)
    print(f"  [UPLOADED] {fname} ({out.splitlines()[0] if out else 'ok'})")
    return out


def ensure_archive_tree() -> Dict[str, str]:
    archive_id = ensure_folder(ROOT_FOLDER_ID, ARCHIVE_SUBFOLDER_NAME)
    universal_id = ensure_folder(archive_id, "universal")
    banners_id = ensure_folder(archive_id, "banners")
    factions_root_id = ensure_folder(archive_id, "factions")
    tree = {
        "archive": archive_id,
        "universal": universal_id,
        "banners": banners_id,
        "factions": factions_root_id,
    }
    for fac in FACTIONS:
        tree[fac] = ensure_folder(factions_root_id, fac)
    return tree


def sync_universal(tree: Dict[str, str]):
    print(f"Syncing universal 2K masters to Drive folder {tree['universal']}...")
    univ_existing = {f["name"]: f["id"] for f in list_children(tree["universal"])}
    for sub in ("units", "buildings"):
        for p in sorted((HIGH_RES_DIR / sub).glob("*_2k.png")):
            upload_or_update(tree["universal"], p, univ_existing)

    print(f"Syncing 2K banners to Drive folder {tree['banners']}...")
    ban_existing = {f["name"]: f["id"] for f in list_children(tree["banners"])}
    for p in sorted((HIGH_RES_DIR / "banners").glob("*.png")):
        upload_or_update(tree["banners"], p, ban_existing)


def sync_wave(tree: Dict[str, str], faction_id: str, source_dir: Path):
    fac = faction_id.upper()
    if fac not in tree:
        raise ValueError(f"Unknown faction {fac}")
    fid = tree[fac]
    print(f"Syncing Stage 2 bespoke 2K masters for {fac} to Drive folder {fid}...")
    existing = {f["name"]: f["id"] for f in list_children(fid)}
    for p in sorted(source_dir.glob("*.png")):
        upload_or_update(fid, p, existing)


def write_index_doc(tree: Dict[str, str]):
    lines = [
        "# FuyukiVerse 1935 — Google Drive 2K Master Archive Index",
        "",
        f"- **Root Folder (`FV-GAME`)**: https://drive.google.com/drive/folders/{ROOT_FOLDER_ID}",
        f"- **2K Art Archive Subfolder**: https://drive.google.com/drive/folders/{tree['archive']}",
        f"- **Universal 2K Masters (24 PNGs)**: https://drive.google.com/drive/folders/{tree['universal']}",
        f"- **Key Art Banners (QHD 2560x1440)**: https://drive.google.com/drive/folders/{tree['banners']}",
        f"- **Great Power Factions Root**: https://drive.google.com/drive/folders/{tree['factions']}",
        "",
        "## Great Power 2K Subfolders (Stage 2 Bespoke AI Waves)",
        "",
        "| Faction | Google Drive Folder |",
        "| :--- | :--- |",
    ]
    for fac in FACTIONS:
        lines.append(f"| **{fac}** | https://drive.google.com/drive/folders/{tree[fac]} |")
    lines.append("")
    index_path = HIGH_RES_DIR / "DRIVE_ARCHIVE_INDEX.md"
    index_path.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote Drive archive index -> {index_path}")


def main():
    parser = argparse.ArgumentParser(description="Sync FuyukiVerse 2K art masters to Google Drive")
    parser.add_argument("--universal", action="store_true", help="Create Drive folder hierarchy & sync universal 2K masters + banners")
    parser.add_argument("--wave", metavar="FACTION_ID", help="Sync a Stage 2 faction wave's 2K PNG masters")
    parser.add_argument("--source-dir", type=Path, help="Local directory of Stage 2 2K PNGs to upload")
    args = parser.parse_args()

    tree = ensure_archive_tree()
    if args.universal:
        sync_universal(tree)
    if args.wave:
        if not args.source_dir:
            parser.error("--wave requires --source-dir")
        sync_wave(tree, args.wave, args.source_dir)
    write_index_doc(tree)


if __name__ == "__main__":
    main()
