#!/usr/bin/env python3
"""Audit per-GPC exemplar diversity (anti-overfitting verification)."""

from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"


def main() -> int:
    phonemes = json.loads((DATA_DIR / "phonemes_l1_zh.json").read_text(encoding="utf-8"))
    real_words = json.loads((DATA_DIR / "lexicon_decodable.json").read_text(encoding="utf-8"))
    alien_words = json.loads((DATA_DIR / "lexicon_alien.json").read_text(encoding="utf-8"))

    counts: dict[str, dict[str, int]] = defaultdict(lambda: {"real": 0, "alien": 0})
    positions: dict[str, set[str]] = defaultdict(set)

    for w in real_words:
        segs = w["gpc_segments"]
        for i, g in enumerate(segs):
            counts[g]["real"] += 1
            positions[g].add("init" if i == 0 else ("final" if i == len(segs) - 1 else "mid"))

    for w in alien_words:
        segs = w["gpc_segments"]
        for i, g in enumerate(segs):
            counts[g]["alien"] += 1
            positions[g].add("init" if i == 0 else ("final" if i == len(segs) - 1 else "mid"))

    low = []
    for p in phonemes:
        g = p["id"]
        total = counts[g]["real"] + counts[g]["alien"]
        if total < 6:
            low.append((g, counts[g]["real"], counts[g]["alien"], sorted(positions[g])))
    if low:
        print("FAIL: GPCs below 6 total exemplars:", low)
        return 1

    min_g = min(phonemes, key=lambda p: counts[p["id"]]["real"] + counts[p["id"]]["alien"])
    mg = min_g["id"]
    print(
        f"Anti-overfitting audit PASS: all {len(phonemes)} GPCs have >=6 exemplars "
        f"(minimum: '{mg}' = {counts[mg]['real']} real + {counts[mg]['alien']} alien)."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
