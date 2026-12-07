#!/usr/bin/env python3
"""
Audit the sound design of every MP3 in app/audio/ (read-only).

Checks, per clip and across voices:
  * format        — sample rate / channels are uniform
  * clipping      — samples at |x| > 0.985, peak level
  * silence       — leading / trailing silence (latency before a sound starts)
  * loudness      — active RMS (dBFS, 20 ms frames within 40 dB of the clip's loudest frame)
  * consistency   — loudness spread of the SAME item across voices (Auto-Mix volume jumps),
                    per-voice median loudness, phoneme vs word loudness
  * durations     — clips far shorter / longer than the same item in other voices
                    (truncated words, spelled-out letters, extra words)
  * Ear-game cues — minimal pairs whose two words differ a lot in length or loudness in
                    the same voice (a child could pick the answer without hearing the sound)

Usage:
  .venv/bin/python scripts/audit_audio_levels.py            # summary + flagged items
  .venv/bin/python scripts/audit_audio_levels.py --json out.json

Thresholds are at the top of the file. Exit code is always 0 (informational).
"""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "app" / "audio"
DATA_DIR = ROOT / "data"

SPREAD_WARN_DB = 4.0        # same item, loudest vs quietest voice
VOICE_MEDIAN_WARN_DB = 2.0  # per-voice median word loudness vs overall median
LEAD_WARN_S = 0.10
TRAIL_WARN_S = 0.20
DUR_RATIO_WARN = 1.6        # clip vs median of the same item in other voices
PAIR_DUR_RATIO_WARN = 1.6   # minimal-pair words in the same voice
PAIR_DB_WARN = 4.0


def measure(path: Path) -> dict:
    x, sr = sf.read(str(path), always_2d=True)
    ch = x.shape[1]
    x = x.mean(axis=1)
    n = len(x)
    fr = max(1, int(0.02 * sr))
    k = max(1, n // fr)
    frames = x[: k * fr].reshape(k, fr) if n >= fr else x.reshape(1, -1)
    db = 20 * np.log10(np.sqrt((frames ** 2).mean(axis=1) + 1e-12))
    thr = max(db.max() - 40, -60)
    act = np.nonzero(db > thr)[0]
    rms = 20 * np.log10(np.sqrt((frames[act] ** 2).mean()) + 1e-12) if len(act) else -99.0
    return {
        "sr": sr, "ch": ch, "dur": n / sr,
        "peak_db": 20 * np.log10(float(np.max(np.abs(x))) + 1e-12) if n else -99.0,
        "rms_db": float(rms),
        "lead": act[0] * 0.02 if len(act) else n / sr,
        "trail": (k - 1 - act[-1]) * 0.02 if len(act) else n / sr,
        "clip": int(np.sum(np.abs(x) > 0.985)),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", type=Path, help="write per-clip measurements to this file")
    args = ap.parse_args()

    rows = []
    for f in sorted(AUDIO_DIR.rglob("*.mp3")):
        parts = f.relative_to(AUDIO_DIR).parts
        if len(parts) < 3:
            continue
        r = measure(f)
        r.update(path="/".join(parts), voice=parts[0], cat=parts[1], name=f.stem)
        rows.append(r)
    if args.json:
        args.json.write_text(json.dumps(rows, indent=0))

    print(f"{len(rows)} clips in {AUDIO_DIR.relative_to(ROOT)}")
    fmts = {(r["sr"], r["ch"]) for r in rows}
    print(f"formats (sample rate, channels): {sorted(fmts)}")
    clipped = [r["path"] for r in rows if r["clip"] > 0]
    print(f"clipped clips: {len(clipped)}  | loudest peak: {max(r['peak_db'] for r in rows):.2f} dBFS")
    slow = [r["path"] for r in rows if r["lead"] > LEAD_WARN_S]
    tail = [r["path"] for r in rows if r["trail"] > TRAIL_WARN_S]
    print(f"leading silence > {LEAD_WARN_S}s: {len(slow)} | trailing silence > {TRAIL_WARN_S}s: {len(tail)}")

    # loudness per voice / category
    groups = defaultdict(list)
    for r in rows:
        groups[(r["voice"], r["cat"])].append(r["rms_db"])
    words_all = [r["rms_db"] for r in rows if r["cat"] == "words"]
    overall = float(np.median(words_all)) if words_all else 0.0
    print(f"\nmedian active loudness of word clips: {overall:.1f} dBFS")
    for (v, c), vals in sorted(groups.items()):
        flag = "  <-- quieter/louder than the others" if c == "words" and abs(np.median(vals) - overall) > VOICE_MEDIAN_WARN_DB else ""
        print(f"  {v:11s} {c:9s} n={len(vals):4d} median {np.median(vals):6.1f}  range {min(vals):6.1f} .. {max(vals):6.1f}{flag}")

    # same item across voices
    by = defaultdict(dict)
    dur = defaultdict(dict)
    for r in rows:
        if r["voice"] == "uk_human":
            continue
        by[(r["cat"], r["name"])][r["voice"]] = r["rms_db"]
        dur[(r["cat"], r["name"])][r["voice"]] = r["dur"]
    spreads = sorted(((max(d.values()) - min(d.values()), k) for k, d in by.items() if len(d) > 1), reverse=True)
    sv = [s for s, _ in spreads]
    n_warn = sum(1 for s in sv if s > SPREAD_WARN_DB)
    print(f"\ncross-voice loudness spread of the same item: median {np.median(sv):.1f} dB, "
          f"p95 {np.percentile(sv, 95):.1f} dB, max {sv[0]:.1f} dB; {n_warn} items > {SPREAD_WARN_DB} dB")
    for s, k in spreads[:5]:
        print(f"  {s:4.1f} dB  {k[0]}/{k[1]}")

    # duration outliers
    print(f"\nduration outliers (vs same item in other voices, ratio > {DUR_RATIO_WARN} or < {1 / DUR_RATIO_WARN:.2f}):")
    n_out = 0
    for k, d in sorted(dur.items()):
        if k[0] == "phonemes":
            continue
        for v, du in d.items():
            others = [o for vv, o in d.items() if vv != v]
            if not others:
                continue
            m = float(np.median(others))
            ratio = du / m if m else 1.0
            if ratio > DUR_RATIO_WARN or ratio < 1 / DUR_RATIO_WARN:
                n_out += 1
                print(f"  {v}/{k[0]}/{k[1]}.mp3  {du:.2f}s vs {m:.2f}s (x{ratio:.2f})")
    if not n_out:
        print("  none")

    # minimal-pair cues
    mp_path = DATA_DIR / "minimal_pairs.json"
    if mp_path.exists():
        pairs = json.loads(mp_path.read_text(encoding="utf-8"))
        pairs = pairs if isinstance(pairs, list) else pairs.get("pairs", [])
        info = {(r["voice"], r["name"]): r for r in rows if r["cat"] == "words"}
        print(f"\nEar-game minimal pairs where length or loudness could give the answer away:")
        n_cue = 0
        for p in pairs:
            a, b = p["left"]["word"], p["right"]["word"]
            for v in sorted({r["voice"] for r in rows if r["voice"] != "uk_human"}):
                ra, rb = info.get((v, a)), info.get((v, b))
                if not ra or not rb:
                    continue
                q = max(ra["dur"], rb["dur"]) / max(1e-6, min(ra["dur"], rb["dur"]))
                dl = ra["rms_db"] - rb["rms_db"]
                if q > PAIR_DUR_RATIO_WARN or abs(dl) > PAIR_DB_WARN:
                    n_cue += 1
                    print(f"  {a}/{b} in {v}: {ra['dur']:.2f}s vs {rb['dur']:.2f}s, {dl:+.1f} dB")
        if not n_cue:
            print("  none")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
