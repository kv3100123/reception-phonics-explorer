#!/usr/bin/env python3
"""
Cloudflare Pages Direct Upload Asset Uploader (Zero-Secret, Repeatable).

Uploads all static files from `dist/` to Cloudflare Pages' content-addressed
asset store using a short-lived `CF_UPLOAD_JWT` obtained via:
  GET /accounts/<ACCOUNT_ID>/pages/projects/<PROJECT>/upload-token

Keying scheme:
  Each file at `/<rel_path>` (excluding `_headers`, `_redirects`, `_routes.json`)
  is keyed by `sha256("/<rel_path>:<nonce>")[:32]`.
  Using a deterministic path+nonce key allows a Cloudflare MCP `execute` call
  to reconstruct the exact 3,732-entry deployment manifest in JavaScript via
  `crypto.subtle.digest("SHA-256", ...)` without passing a 250 KB JSON payload
  through LLM context.

Usage:
  1. Build fresh bundle:
       .venv/bin/python scripts/build_dist.py
  2. Obtain a short-lived upload JWT from Cloudflare API / MCP:
       GET /accounts/<ACCOUNT_ID>/pages/projects/reception-phonics/upload-token
  3. Upload missing assets & upsert all hashes:
       CF_UPLOAD_JWT="<jwt>" .venv/bin/python scripts/upload_cf_assets.py   # nonce defaults to sw.js vNN
  4. Finalize the deployment via Cloudflare API / MCP:
       POST /accounts/<ACCOUNT_ID>/pages/projects/reception-phonics/deployments
       with multipart fields: `manifest`, `_headers`, `branch`, `commit_hash`, `commit_message`.

Security:
  - Never hardcode or commit `CF_UPLOAD_JWT` or Cloudflare Account IDs.
  - Pass `CF_UPLOAD_JWT` strictly via environment variable.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import mimetypes
import os
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DIST = ROOT / "dist"

MIME_OVERRIDES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".mp3": "audio/mpeg",
    ".ttf": "font/ttf",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".txt": "text/plain; charset=utf-8",
}

SPECIAL_META_FILES = {"_headers", "_redirects", "_routes.json"}


def cf_post(url: str, jwt: str, payload: object, retries: int = 3) -> dict:
    data = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    for attempt in range(retries):
        req = urllib.request.Request(
            url,
            data=data,
            method="POST",
            headers={"Authorization": f"Bearer {jwt}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="replace")
            if attempt + 1 == retries:
                raise RuntimeError(f"HTTP {e.code} on {url}: {body[:500]}") from e
            time.sleep(1.5 * (attempt + 1))
        except Exception:
            if attempt + 1 == retries:
                raise
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError("Unreachable")


def main() -> int:
    ap = argparse.ArgumentParser(
        description="Upload dist/ static assets to Cloudflare Pages using CF_UPLOAD_JWT."
    )
    ap.add_argument(
        "--nonce",
        default=None,
        help="Deterministic cache-busting nonce (default: the vNN of CACHE_NAME in <dist>/sw.js).",
    )
    ap.add_argument(
        "--dist",
        type=Path,
        default=DEFAULT_DIST,
        help="Path to static build directory (default: dist/).",
    )
    ap.add_argument(
        "--workers",
        type=int,
        default=4,
        help="Parallel batch upload workers (default: 4).",
    )
    args = ap.parse_args()

    jwt = os.environ.get("CF_UPLOAD_JWT", "").strip()
    if not jwt:
        print("ERROR: CF_UPLOAD_JWT environment variable is not set.", file=sys.stderr)
        return 1
    if not args.dist.is_dir():
        print(f"ERROR: dist directory not found: {args.dist}", file=sys.stderr)
        return 1
    if args.nonce is None:
        m = re.search(r'CACHE_NAME = "uls-phonics-(v\d+)"', (args.dist / "sw.js").read_text(encoding="utf-8"))
        if not m:
            print("ERROR: --nonce not given and CACHE_NAME not found in dist/sw.js", file=sys.stderr)
            return 1
        args.nonce = m.group(1)

    t0 = time.time()
    entries: list[tuple[str, str, Path, str]] = []
    for p in sorted(args.dist.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(args.dist).as_posix()
        if rel in SPECIAL_META_FILES:
            continue
        path_key = "/" + rel
        h = hashlib.sha256(f"{path_key}:{args.nonce}".encode("utf-8")).hexdigest()[:32]
        ct = MIME_OVERRIDES.get(p.suffix.lower()) or mimetypes.guess_type(p.name)[0] or "application/octet-stream"
        entries.append((path_key, h, p, ct))

    all_hashes = [h for _, h, _, _ in entries]
    by_hash = {h: (p, ct) for _, h, p, ct in entries}

    # 1. Check which asset keys are missing from Cloudflare Pages asset storage
    missing_set: set[str] = set()
    for i in range(0, len(all_hashes), 1000):
        r = cf_post(
            "https://api.cloudflare.com/client/v4/pages/assets/check-missing",
            jwt,
            {"hashes": all_hashes[i : i + 1000]},
        )
        if not r.get("success"):
            raise RuntimeError(f"check-missing failed: {r}")
        missing_set.update(r.get("result", []))
    print(f"Nonce: {args.nonce} | Total assets: {len(entries)} | Missing: {len(missing_set)}")

    # 2. Batch-upload missing assets (<=120 items or <=8 MB per request)
    batches: list[list[str]] = []
    cur: list[str] = []
    cur_bytes = 0
    for h in sorted(missing_set):
        sz = by_hash[h][0].stat().st_size
        if cur and (len(cur) >= 120 or cur_bytes + sz > 8 * 1024 * 1024):
            batches.append(cur)
            cur, cur_bytes = [], 0
        cur.append(h)
        cur_bytes += sz
    if cur:
        batches.append(cur)

    def upload_batch(hashes: list[str]) -> int:
        items = [
            {
                "key": h,
                "value": base64.b64encode(by_hash[h][0].read_bytes()).decode("ascii"),
                "metadata": {"contentType": by_hash[h][1]},
                "base64": True,
            }
            for h in hashes
        ]
        r = cf_post("https://api.cloudflare.com/client/v4/pages/assets/upload", jwt, items)
        if not r.get("success"):
            raise RuntimeError(f"upload failed: {r}")
        return len(hashes)

    uploaded = 0
    if batches:
        with ThreadPoolExecutor(max_workers=args.workers) as ex:
            for fut in as_completed([ex.submit(upload_batch, b) for b in batches]):
                uploaded += fut.result()
    print(f"Uploaded {uploaded} assets in {time.time() - t0:.1f}s")

    # 3. Upsert all asset hashes to keep them pinned for deployment
    for i in range(0, len(all_hashes), 1000):
        r = cf_post(
            "https://api.cloudflare.com/client/v4/pages/assets/upsert-hashes",
            jwt,
            {"hashes": all_hashes[i : i + 1000]},
        )
        if not r.get("success"):
            raise RuntimeError(f"upsert-hashes failed: {r}")

    # 4. Print verification checksum & non-audio paths for JS manifest reconstruction
    non_audio = [k for k, _, _, _ in entries if not k.startswith("/audio/")]
    print("CHECK_INDEX_HASH:", hashlib.sha256(f"/index.html:{args.nonce}".encode()).hexdigest()[:32])
    print("NON_AUDIO_COUNT:", len(non_audio))
    print("NON_AUDIO_PATHS:", json.dumps(non_audio))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
