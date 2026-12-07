#!/usr/bin/env python3
"""
One-command release gate for Reception Phonics Explorer.

Runs, in order: unit tests, the 5 data/audio gates, the headless-Chrome view smoke test,
and (with --dist) the dist/ build + privacy gate. Prints one PASS/FAIL table with each
check's key summary line; on failure, prints the tail of that check's output.

Usage:
  .venv/bin/python scripts/check_all.py            # everything except the dist/ build (~1.5 min)
  .venv/bin/python scripts/check_all.py --fast     # skip the smoke test (~15 s)
  .venv/bin/python scripts/check_all.py --dist     # + build dist/ (privacy gate) and smoke-test the shipped bundle
Exit code 0 only if every check passes.
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PY = sys.executable

# (name, command, regex picking the summary line; None = last non-empty line)
CHECKS: list[tuple[str, list[str], str | None]] = [
    ("unit tests", [PY, "-m", "unittest", "tests/test_system.py"], r"^Ran \d+ tests"),
    ("assets", [PY, "scripts/verify_assets.py"], None),
    ("curriculum", [PY, "scripts/validate_curriculum.py"], r"PASSED|FAIL"),
    ("overfitting", [PY, "scripts/check_overfitting.py"], None),
    ("phonemes", [PY, "scripts/audit_phonemes.py"], r"PHONEME AUDIT"),
    ("audio levels", [PY, "scripts/audit_audio_levels.py"], r"^clipped clips"),
    ("UI smoke", [PY, "scripts/smoke_views.py"], r"^Invariants"),
]
DIST = [
    ("dist + privacy", [PY, "scripts/build_dist.py"], None),
    ("UI smoke (dist)", [PY, "scripts/smoke_views.py", "--app-dir", "dist"], r"^Invariants"),  # the bundle that ships
]


def summary(output: str, pattern: str | None) -> str:
    lines = [ln.strip() for ln in output.splitlines() if ln.strip()]
    if pattern:
        hits = [ln for ln in lines if re.search(pattern, ln)]
        if hits:
            return hits[-1]
    return lines[-1] if lines else "(no output)"


def main() -> int:
    ap = argparse.ArgumentParser(description="Run every project check and print one summary table.")
    ap.add_argument("--fast", action="store_true", help="skip the headless-Chrome smoke test")
    ap.add_argument("--dist", action="store_true", help="also build dist/ and run the privacy gate")
    args = ap.parse_args()

    checks = [c for c in CHECKS if not (args.fast and c[0] == "UI smoke")] + (DIST if args.dist else [])
    results = []
    for name, cmd, pattern in checks:
        t0 = time.time()
        proc = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
        out = proc.stdout + proc.stderr
        ok = proc.returncode == 0
        results.append((name, ok, time.time() - t0, summary(out, pattern), out))
        print(f"{'PASS' if ok else 'FAIL'}  {name:15} {results[-1][2]:5.1f}s  {results[-1][3][:110]}", flush=True)

    failed = [r for r in results if not r[1]]
    for name, _, _, _, out in failed:
        print(f"\n--- {name}: last 25 lines ---")
        print("\n".join(out.rstrip().splitlines()[-25:]))
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed" + (f"; FAILED: {', '.join(r[0] for r in failed)}" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
