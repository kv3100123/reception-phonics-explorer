#!/usr/bin/env python3
"""
Export publication-grade printable A4 PDF worksheets from app/worksheet.html
using local Google Chrome headless (--print-to-pdf), guaranteeing 100% visual parity
with the app's UK Pre-Cursive vector paths and UK Reception ULS curriculum data.

Usage:
  .venv/bin/python scripts/export_worksheets_pdf.py
  .venv/bin/python scripts/export_worksheets_pdf.py --week p3_w5
"""

from __future__ import annotations

import argparse
import functools
import http.server
import subprocess
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP_DIR = ROOT / "app"
OUT_DIR = ROOT / "worksheets"
CHROME_BIN = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")

sys.path.insert(0, str(ROOT))
from scripts.serve import PhonicsHandler  # noqa: E402


DEFAULT_PACK = [
    ("01_P3_W5_This_Week_oo_ar_or_ur_Word_and_Writing_Sheet.pdf", "type=weekly&week=p3_w5&style=school"),
    ("02_P3_W4_Review_ai_ee_igh_oa_Word_and_Writing_Sheet.pdf", "type=weekly&week=p3_w4&style=school"),
    ("03_P3_W6_Next_Week_ow_oi_ear_air_Word_and_Writing_Sheet.pdf", "type=weekly&week=p3_w6&style=school"),
    ("04_P2_to_P3W5_Cumulative_Reading_and_Aliens_Sheet.pdf", "type=fluency&week=p3_w5&style=school"),
    ("05_UK_PreCursive_4_Letter_Families_Handwriting_Pack.pdf", "type=families&style=school"),
]


def render_pdf(port: int, query: str, out_path: Path) -> None:
    url = f"http://127.0.0.1:{port}/worksheet.html?{query}"
    cmd = [
        str(CHROME_BIN),
        "--headless=new",
        "--disable-gpu",
        "--no-pdf-header-footer",
        "--virtual-time-budget=4000",
        f"--print-to-pdf={out_path}",
        url,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if res.returncode != 0 or not out_path.exists() or out_path.stat().st_size < 1000:
        raise RuntimeError(f"Chrome PDF export failed for {out_path.name}: {res.stderr.strip()}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Export A4 phonics & UK pre-cursive PDF worksheets.")
    parser.add_argument("--week", help="Optional single week ID (e.g. p3_w6) to export weekly + fluency sheets.")
    parser.add_argument("--style", default="school", choices=["school", "semi", "joined"], help="UK handwriting script style.")
    args = parser.parse_args()

    if not CHROME_BIN.exists():
        print(f"ERROR: Google Chrome not found at {CHROME_BIN}. Open /worksheet.html in any browser to print A4 PDFs.")
        return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    handler = functools.partial(PhonicsHandler, directory=str(APP_DIR))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    try:
        jobs = (
            [
                (f"{args.week.upper()}_Word_and_Writing_Sheet_{args.style}.pdf", f"type=weekly&week={args.week}&style={args.style}"),
                (f"{args.week.upper()}_Cumulative_Reading_and_Aliens_Sheet.pdf", f"type=fluency&week={args.week}&style={args.style}"),
            ]
            if args.week
            else DEFAULT_PACK
        )
        for fname, query in jobs:
            out_path = OUT_DIR / fname
            render_pdf(port, query, out_path)
            size_kb = out_path.stat().st_size / 1024
            print(f"Exported {out_path.relative_to(ROOT)} ({size_kb:.1f} KB)")
    finally:
        server.shutdown()
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
