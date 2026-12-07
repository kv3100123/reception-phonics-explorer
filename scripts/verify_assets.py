#!/usr/bin/env python3
"""
Verify that every audio asset required by the frontend exists across all 4 UK voices
and has non-zero file size.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
AUDIO_DIR = ROOT / "app" / "audio"
MANIFEST = json.loads((AUDIO_DIR / "manifest.json").read_text(encoding="utf-8"))  # voice registry: scripts/build_audio_uk.py
VOICES = MANIFEST["neural_voices"]
HUMAN_PHONEME_VOICES = [v["id"] for v in MANIFEST["voices"] if v.get("phonemes_only")]


def main() -> int:
    phonemes = json.loads((DATA_DIR / "phonemes_l1_zh.json").read_text(encoding="utf-8"))
    real_words = json.loads((DATA_DIR / "lexicon_decodable.json").read_text(encoding="utf-8"))
    alien_words = json.loads((DATA_DIR / "lexicon_alien.json").read_text(encoding="utf-8"))
    minimal_pairs = json.loads((DATA_DIR / "minimal_pairs.json").read_text(encoding="utf-8"))
    cews = json.loads((DATA_DIR / "cew_tricky_words.json").read_text(encoding="utf-8"))

    phoneme_rel: set[str] = set()
    for p in phonemes:
        phoneme_rel.add(f"phonemes/{p['id']}.mp3")
        for v in p.get("variants", []):
            phoneme_rel.add(f"phonemes/{p['id']}_{v['variant']}.mp3")

    expected_rel: set[str] = set(phoneme_rel)
    for w in real_words:
        expected_rel.add(f"words/{w['word']}.mp3")
    for mp in minimal_pairs:
        expected_rel.add(f"words/{mp['left']['word']}.mp3")
        expected_rel.add(f"words/{mp['right']['word']}.mp3")
    for w in alien_words:
        expected_rel.add(f"alien/{w['word']}.mp3")
    for c in cews:
        expected_rel.add(f"cew/{c['word']}.mp3")

    missing = []
    empty = []
    for voice in HUMAN_PHONEME_VOICES:
        for rel in sorted(phoneme_rel):
            path = AUDIO_DIR / voice / rel
            if not path.exists():
                missing.append(f"{voice}/{rel}")
            elif path.stat().st_size < 256:
                empty.append(f"{voice}/{rel}")

    for voice in VOICES:
        for rel in sorted(expected_rel):
            path = AUDIO_DIR / voice / rel
            if not path.exists():
                missing.append(f"{voice}/{rel}")
            elif path.stat().st_size < 256:
                empty.append(f"{voice}/{rel}")

    if missing or empty:
        print(f"AUDIO CHECK FAILED: missing={len(missing)}, empty={len(empty)}")
        for m in (missing + empty)[:15]:
            print("  -", m)
        return 1

    total = len(expected_rel) * len(VOICES) + len(phoneme_rel) * len(HUMAN_PHONEME_VOICES)
    print(f"AUDIO CHECK PASS: {len(expected_rel)} neural assets x {len(VOICES)} + {len(phoneme_rel)} real-human phonemes = {total} MP3 files.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
