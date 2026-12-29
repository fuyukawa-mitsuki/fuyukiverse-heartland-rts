#!/usr/bin/env python3
"""
RRR-RTS Helper: Export & inspect FuyukiVerse 1935 Google Sheets via `gdrive readonly export`
(bypassing Google Sheets API 429 read quotas) and summarize coverage against src/data/sheetNations.ts.

Usage:
  python3 rrr-rts-sheet-export.py --file-id 1JcQFOYIrV3hh4otjmCAYIwX9Wwxd8827tpmMqC-g-fg --repo .
  python3 rrr-rts-sheet-export.py --xlsx /path/to/export.xlsx --repo .
"""

import argparse
import os
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
DEFAULT_MILITARY_SHEET_ID = "1JcQFOYIrV3hh4otjmCAYIwX9Wwxd8827tpmMqC-g-fg"


def parse_sheet_nations_ts(repo_root: Path) -> list[dict]:
    ts_path = repo_root / "src" / "data" / "sheetNations.ts"
    if not ts_path.exists():
        raise FileNotFoundError(f"Cannot find {ts_path}")
    text = ts_path.read_text(encoding="utf-8")
    nations = []
    pattern = re.compile(
        r"\{\s*id:\s*'([A-Z0-9_]+)',\s*nameEn:\s*'([^']+)',.*?militaryRank:\s*(\d+),.*?armyDivisions:\s*([0-9.]+),.*?tanks:\s*(\d+),\s*navyVessels:\s*(\d+),\s*aircraft:\s*(\d+)"
    )
    for m in pattern.finditer(text):
        nations.append(
            {
                "id": m.group(1),
                "nameEn": m.group(2),
                "rank": int(m.group(3)),
                "divs": float(m.group(4)),
                "tanks": int(m.group(5)),
                "navy": int(m.group(6)),
                "air": int(m.group(7)),
            }
        )
    return nations


def list_xlsx_sheets(xlsx_path: Path) -> list[tuple[str, int]]:
    results: list[tuple[str, int]] = []
    with zipfile.ZipFile(xlsx_path, "r") as zf:
        wb_xml = ET.fromstring(zf.read("xl/workbook.xml"))
        sheets = wb_xml.findall(".//m:sheets/m:sheet", NS)
        for idx, sh in enumerate(sheets, start=1):
            name = sh.attrib.get("name", f"Sheet{idx}")
            sheet_file = f"xl/worksheets/sheet{idx}.xml"
            row_count = 0
            if sheet_file in zf.namelist():
                sh_xml = ET.fromstring(zf.read(sheet_file))
                row_count = len(sh_xml.findall(".//m:sheetData/m:row", NS))
            results.append((name, row_count))
    return results


def export_via_gdrive(file_id: str, out_path: Path) -> None:
    cmd = ["gdrive", "readonly", "export", file_id, "--format", "xlsx", "--output", str(out_path)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"gdrive export failed ({proc.returncode}): {proc.stderr.strip() or proc.stdout.strip()}")


def main() -> int:
    parser = argparse.ArgumentParser(description="RRR-RTS 1935 Sheet Export & Audit Utility")
    parser.add_argument("--file-id", default="", help=f"Google Drive spreadsheet ID (default military: {DEFAULT_MILITARY_SHEET_ID})")
    parser.add_argument("--xlsx", default="", help="Path to an existing local .xlsx export")
    parser.add_argument("--repo", default=".", help="Path to fuyukiverse-heartland-rts repository root")
    args = parser.parse_args()

    repo_root = Path(args.repo).resolve()
    nations = parse_sheet_nations_ts(repo_root)
    print(f"[RRR-RTS Data Sync] Local src/data/sheetNations.ts: {len(nations)} nations parsed.")
    if nations:
        top5 = sorted(nations, key=lambda n: n["rank"])[:5]
        print("  Top 5 Military Ranks in codebase:")
        for n in top5:
            print(
                f"    #{n['rank']:>2} {n['id']} ({n['nameEn']}): "
                f"{n['divs']} divs | {n['tanks']} tanks | {n['navy']} ships | {n['air']} air"
            )

    xlsx_path: Path | None = Path(args.xlsx).resolve() if args.xlsx else None
    tmp_path: Path | None = None
    try:
        if not xlsx_path and args.file_id:
            fd, tmp_name = tempfile.mkstemp(prefix="rrr_rts_sheet_", suffix=".xlsx")
            os.close(fd)
            tmp_path = Path(tmp_name)
            print(f"[RRR-RTS Data Sync] Exporting Google Sheet {args.file_id} via gdrive readonly export...")
            export_via_gdrive(args.file_id, tmp_path)
            xlsx_path = tmp_path

        if xlsx_path:
            if not xlsx_path.exists():
                print(f"[ERROR] XLSX file not found: {xlsx_path}", file=sys.stderr)
                return 2
            sheets = list_xlsx_sheets(xlsx_path)
            print(f"[RRR-RTS Data Sync] Workbook {xlsx_path.name} contains {len(sheets)} sheet(s):")
            for name, rows in sheets:
                print(f"    - {name}: {rows} rows")
        else:
            print("[RRR-RTS Data Sync] Dry local check complete (pass --file-id or --xlsx to inspect remote workbook).")
    finally:
        if tmp_path and tmp_path.exists():
            tmp_path.unlink(missing_ok=True)

    return 0 if len(nations) == 54 else 1


if __name__ == "__main__":
    raise SystemExit(main())
