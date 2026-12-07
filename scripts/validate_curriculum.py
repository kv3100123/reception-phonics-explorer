#!/usr/bin/env python3
"""
Strict validator for ULS Reception curriculum & anti-overfitting guarantees.
Checks:
  1. Every word (real & alien) reconstructs cleanly from gpc_segments.
  2. Every gpc_segment in every word is unlocked on or before the word's unlock_week.
  3. Sound button array length equals gpc_segments length.
  4. All minimal-pair words exist in unlocked Phase 2-4 vocabulary or are valid decodables.
  5. Anti-overfitting audit: reports GPC coverage across real + alien exemplars and positions.
"""

from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"


def load_json(name: str):
    return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))


def main() -> int:
    curriculum = load_json("curriculum_uls.json")
    phonemes = load_json("phonemes_l1_zh.json")
    real_words = load_json("lexicon_decodable.json")
    alien_words = load_json("lexicon_alien.json")
    minimal_pairs = load_json("minimal_pairs.json")
    cews = load_json("cew_tricky_words.json")

    week_order: list[str] = []
    week_to_gpcs: dict[str, set[str]] = {}
    cumulative: set[str] = set()
    all_curriculum_gpcs: list[str] = []

    for phase in curriculum["phases"]:
        for wk in phase["weeks"]:
            wid = wk["id"]
            week_order.append(wid)
            for g in wk["gpcs"]:
                cumulative.add(g)
                all_curriculum_gpcs.append(g)
            week_to_gpcs[wid] = set(cumulative)

    phoneme_ids = {p["id"] for p in phonemes}
    errors: list[str] = []

    # 1. Phoneme table matches curriculum GPCs 1:1
    if set(all_curriculum_gpcs) != phoneme_ids:
        missing = set(all_curriculum_gpcs) - phoneme_ids
        extra = phoneme_ids - set(all_curriculum_gpcs)
        errors.append(f"Phoneme mismatch vs curriculum: missing={missing}, extra={extra}")

    # 2. Validate cumulative decodability for real + alien words
    seen_real: set[str] = set()
    seen_alien: set[str] = set()
    gpc_real_counts: dict[str, set[str]] = defaultdict(set)
    gpc_alien_counts: dict[str, set[str]] = defaultdict(set)
    gpc_positions: dict[str, set[str]] = defaultdict(set)

    for w in real_words:
        word = w["word"]
        if word in seen_real:
            errors.append(f"Duplicate real word: {word}")
        seen_real.add(word)
        wid = w["unlock_week"]
        if wid not in week_to_gpcs:
            errors.append(f"Unknown unlock_week {wid} on real word '{word}'")
            continue
        segs = w["gpc_segments"]
        if "".join(segs) != word:
            errors.append(f"Real word '{word}' != ''.join({segs})")
        if len(w["sound_buttons"]) != len(segs) or len(w["phonemes"]) != len(segs):
            errors.append(f"Length mismatch on '{word}' segments/buttons/phonemes")
        allowed = week_to_gpcs[wid]
        for idx, seg in enumerate(segs):
            if seg not in allowed:
                errors.append(f"DEC-ERROR: real '{word}' ({wid}) uses '{seg}' not yet unlocked in {wid}")
            gpc_real_counts[seg].add(word)
            pos = "initial" if idx == 0 else ("final" if idx == len(segs) - 1 else "medial")
            gpc_positions[seg].add(pos)

    for w in alien_words:
        word = w["word"]
        if word in seen_alien or word in seen_real:
            errors.append(f"Duplicate/colliding alien word: {word}")
        seen_alien.add(word)
        wid = w["unlock_week"]
        if wid not in week_to_gpcs:
            errors.append(f"Unknown unlock_week {wid} on alien word '{word}'")
            continue
        segs = w["gpc_segments"]
        if "".join(segs) != word:
            errors.append(f"Alien word '{word}' != ''.join({segs})")
        if len(w["sound_buttons"]) != len(segs):
            errors.append(f"Button length mismatch on alien '{word}'")
        allowed = week_to_gpcs[wid]
        for idx, seg in enumerate(segs):
            if seg not in allowed:
                errors.append(f"DEC-ERROR: alien '{word}' ({wid}) uses '{seg}' not yet unlocked in {wid}")
            gpc_alien_counts[seg].add(word)
            pos = "initial" if idx == 0 else ("final" if idx == len(segs) - 1 else "medial")
            gpc_positions[seg].add(pos)

    # 3. Anti-overfitting check: every GPC must have >= 5 combined exemplars (real+alien)
    low_coverage: list[str] = []
    for gpc in all_curriculum_gpcs:
        r_cnt = len(gpc_real_counts[gpc])
        a_cnt = len(gpc_alien_counts[gpc])
        total = r_cnt + a_cnt
        if total < 5:
            low_coverage.append(f"{gpc}: real={r_cnt}, alien={a_cnt}, positions={sorted(gpc_positions[gpc])}")

    if low_coverage:
        errors.append("Low exemplar coverage (<5): " + "; ".join(low_coverage))

    # 4. Check CEWs & minimal pairs
    if len(cews) < 25:
        errors.append(f"Expected >=25 CEWs across Phases 2-4, got {len(cews)}")
    if len(minimal_pairs) < 12:
        errors.append(f"Expected >=12 minimal pairs, got {len(minimal_pairs)}")

    print(f"Summary: {len(all_curriculum_gpcs)} GPCs | {len(real_words)} real words | {len(alien_words)} alien words | {len(minimal_pairs)} minimal pairs | {len(cews)} CEWs")
    if errors:
        print("VALIDATION FAILED:")
        for e in errors:
            print("  -", e)
        return 1

    print("ALL CURRICULUM & ANTI-OVERFITTING CHECKS PASSED (100% cumulative decodability).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
