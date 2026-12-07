#!/usr/bin/env python3
"""
Loudness-normalise the spoken-word clips (words / alien / cew) of every voice so the same word
sounds equally loud in every voice, and words sit at the same level as the human phonemes.

Why: build_audio_uk.py only peak-normalised word clips, so their loudness followed each word's
shape: the same word varied up to 7 dB between voices (Auto-Mix volume jumps), and one Ear-game
pair differed by 6 dB (a loudness cue). iPad Safari ignores <audio>.volume, so this cannot be
fixed at playback time — it has to be in the files.

Method (per clip):
  1. "active loudness" = RMS of the 20 ms frames within 40 dB of the clip's loudest frame
     (same measure as scripts/audit_audio_levels.py);
  2. gain to TARGET_DB (default −15.5 dBFS ≈ the human phonemes' −14.4 dBFS median, minus 1 dB);
  3. a transparent look-ahead peak limiter keeps peaks ≤ CEILING_DB (−1 dBFS); because limiting
     lowers loudness slightly, steps 2–3 are repeated twice;
  4. encode with lame at 128 kbps mono (one extra generation over the 96 kbps originals;
     inaudible on speech). LAME lowers active loudness by a steady ~0.45 dB, so each file is
     decoded again and, if it is more than 0.15 dB off target, re-encoded once from the
     float signal with that correction (never from the decoded MP3);
  5. a clip is only rewritten if it is more than 0.3 dB off target or its peak is over the ceiling,
     so running the script twice changes nothing.

Phoneme clips (the real UK teacher recordings) are not touched.

Usage:
  .venv/bin/python scripts/normalize_audio_loudness.py --dry-run     # report only
  .venv/bin/python scripts/normalize_audio_loudness.py               # rewrite clips in place
  .venv/bin/python scripts/normalize_audio_loudness.py --only words/wan.mp3,words/van.mp3
  .venv/bin/python scripts/normalize_audio_loudness.py --source-dir /path/to/original/app/audio
      (read the clips from untouched originals, write the results into app/audio)
"""

from __future__ import annotations

import argparse
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "app" / "audio"
VOICES = json.loads((AUDIO_DIR / "manifest.json").read_text(encoding="utf-8"))["neural_voices"]  # voice registry: scripts/build_audio_uk.py
CATEGORIES = ["words", "alien", "cew"]
TARGET_DB = -15.5
CEILING_DB = -1.0
MIN_CHANGE_DB = 0.3
BITRATE_KBPS = 128


def active_rms_db(x: np.ndarray, sr: int) -> float:
    fr = max(1, int(0.02 * sr))
    k = max(1, len(x) // fr)
    frames = x[: k * fr].reshape(k, fr) if len(x) >= fr else x.reshape(1, -1)
    db = 20 * np.log10(np.sqrt((frames ** 2).mean(axis=1) + 1e-12))
    act = np.nonzero(db > max(db.max() - 40, -60))[0]
    if not len(act):
        return -99.0
    return float(20 * np.log10(np.sqrt((frames[act] ** 2).mean()) + 1e-12))


def _moving(x: np.ndarray, n: int, fn) -> np.ndarray:
    pad = np.pad(x, (n, n), mode="edge")
    win = np.lib.stride_tricks.sliding_window_view(pad, 2 * n + 1)
    return fn(win, axis=1)


def limit_peaks(y: np.ndarray, sr: int, ceiling: float, lookahead_ms: float = 4.0) -> np.ndarray:
    """Look-ahead limiter: the gain dips smoothly over ±lookahead around any sample that would
    exceed the ceiling, so peaks are held without clicks or audible pumping on short speech."""
    need = np.minimum(1.0, ceiling / (np.abs(y) + 1e-12))
    if need.min() >= 1.0:
        return y
    n = max(1, int(sr * lookahead_ms / 1000))
    g = _moving(need, n, np.min)          # hold the lowest gain needed nearby
    g = _moving(g, n, np.mean)            # smooth into a ramp (stays <= need at the peak)
    out = y * g
    return np.clip(out, -ceiling, ceiling)


def normalize_clip(x: np.ndarray, sr: int, target_db: float = TARGET_DB, ceiling_db: float = CEILING_DB) -> np.ndarray:
    ceiling = 10 ** (ceiling_db / 20)
    y = x.astype(np.float64)
    for _ in range(3):
        cur = active_rms_db(y, sr)
        if cur <= -90:
            return y.astype(np.float32)
        y = limit_peaks(y * 10 ** ((target_db - cur) / 20), sr, ceiling)
    return y.astype(np.float32)


def encode_mp3(samples: np.ndarray, sr: int, out_path: Path, bitrate_kbps: int = BITRATE_KBPS) -> None:
    with tempfile.TemporaryDirectory() as td:
        wav = Path(td) / "x.wav"
        mp3 = Path(td) / "x.mp3"
        sf.write(str(wav), samples, sr, subtype="FLOAT")
        subprocess.run(["lame", "--silent", "-m", "m", "-b", str(bitrate_kbps), str(wav), str(mp3)], check=True)
        out_path.write_bytes(mp3.read_bytes())


def write_normalized_mp3(x: np.ndarray, sr: int, out_path: Path, target_db: float = TARGET_DB,
                         bitrate_kbps: int = BITRATE_KBPS) -> float:
    """Normalise, encode, re-measure the decoded MP3 and correct the encoder's loudness offset
    once. Returns the final measured active loudness (dBFS)."""
    ceiling = 10 ** (CEILING_DB / 20)
    y = normalize_clip(x, sr, target_db)
    measured = -99.0
    for _ in range(3):
        encode_mp3(y, sr, out_path, bitrate_kbps)
        z, _ = sf.read(str(out_path), dtype="float64", always_2d=True)
        measured = active_rms_db(z.mean(axis=1), sr)
        delta = target_db - measured
        if abs(delta) <= 0.15:
            break
        y = limit_peaks(y.astype(np.float64) * 10 ** (delta / 20), sr, ceiling).astype(np.float32)
    return measured


def process(path: Path, target_db: float, dry: bool, source: Path | None) -> tuple[str, float, float, bool]:
    src = source / path.relative_to(AUDIO_DIR) if source else path
    x, sr = sf.read(str(src), dtype="float64", always_2d=True)
    x = x.mean(axis=1)
    before = active_rms_db(x, sr)
    peak_db = 20 * np.log10(float(np.max(np.abs(x))) + 1e-12)
    # Rewrite only if it helps: too loud, peak over the ceiling, or too quiet AND there is
    # headroom left (clips already held at the ceiling by the limiter stay as they are, so a
    # second run never re-encodes them again).
    too_loud = before - target_db > MIN_CHANGE_DB
    too_quiet = target_db - before > MIN_CHANGE_DB and peak_db < CEILING_DB - 0.5
    changed = too_loud or too_quiet or peak_db > CEILING_DB + 0.1
    after = before
    if changed:
        if dry:
            after = active_rms_db(normalize_clip(x, sr, target_db).astype(np.float64), sr)
        else:
            after = write_normalized_mp3(x, sr, path, target_db)
    return str(path.relative_to(AUDIO_DIR)), before, after, changed


def main() -> int:
    ap = argparse.ArgumentParser(description="Loudness-normalise word / alien / cew clips.")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--target", type=float, default=TARGET_DB)
    ap.add_argument("--voices", default=",".join(VOICES))
    ap.add_argument("--only", default="", help="comma-separated rel paths, e.g. words/wan.mp3")
    ap.add_argument("--source-dir", type=Path, default=None,
                    help="read clips from this copy of app/audio (untouched originals) instead of in place")
    args = ap.parse_args()

    only = {s.strip() for s in args.only.split(",") if s.strip()}
    files = []
    for v in [s.strip() for s in args.voices.split(",") if s.strip()]:
        for c in CATEGORIES:
            for f in sorted((AUDIO_DIR / v / c).glob("*.mp3")):
                if only and f"{c}/{f.name}" not in only:
                    continue
                files.append(f)

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(lambda p: process(p, args.target, args.dry_run, args.source_dir), files))

    before = np.array([r[1] for r in results])
    after = np.array([r[2] for r in results])
    n_changed = sum(r[3] for r in results)
    verb = "would change" if args.dry_run else "rewrote"
    print(f"{len(results)} clips | {verb} {n_changed} | target {args.target} dBFS, ceiling {CEILING_DB} dBFS")
    if len(results):
        print(f"active loudness before: median {np.median(before):.1f}, range {before.min():.1f} .. {before.max():.1f}")
        print(f"active loudness after : median {np.median(after):.1f}, range {after.min():.1f} .. {after.max():.1f}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
