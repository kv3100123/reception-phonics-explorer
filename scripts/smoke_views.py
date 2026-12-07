#!/usr/bin/env python3
"""
View smoke test & UI regression fingerprint for Reception Phonics Explorer.

Drives local headless Google Chrome over the Chrome DevTools Protocol (Python stdlib only:
no Playwright/Selenium) through every tab and sub-mode at iPad (1024x768) and phone
(390x844) sizes. Each view is a fresh page load with Math.random seeded and localStorage
cleared, so it renders deterministically.

Invariants checked per view (exit 1 on failure):
  - zero JS exceptions, console errors, or failed resource loads
  - iPad: no vertical or horizontal overflow (1-screen layout); phone: no horizontal overflow
Fingerprint per view: sha256 of document.body HTML and of a PNG screenshot.

Usage:
  .venv/bin/python scripts/smoke_views.py                       # invariant gate
  .venv/bin/python scripts/smoke_views.py --save base.json      # + record fingerprints
  .venv/bin/python scripts/smoke_views.py --compare base.json   # + fail if any fingerprint changed
  .venv/bin/python scripts/smoke_views.py --shots DIR           # keep PNG + HTML per view
  .venv/bin/python scripts/smoke_views.py --app-dir dist         # test the shipped bundle (after build_dist.py)
Record with --save before a refactor that must not change the UI; run --compare after it.
"""

from __future__ import annotations

import argparse
import base64
import functools
import hashlib
import http.server
import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from scripts.serve import APP_DIR, PhonicsHandler  # noqa: E402

CHROME = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
VIEWPORTS = {"ipad": (1024, 768, False), "phone": (390, 844, True)}

M, B = '[data-mode="{}"]', "/"
VIEWS: list[tuple[str, str, list[str]]] = [
    ("sounds_flashcards", B, [M.format("sounds")]),
    ("sounds_quiz", B, [M.format("sounds"), '.sound-sub-btn[data-smode="quiz"]']),
    ("sounds_wall", B, [M.format("sounds"), '.sound-sub-btn[data-smode="wall"]']),
    ("blend_blind", B, [M.format("blend")]),
    ("blend_oral", B, [M.format("blend"), '.rung-btn[data-rung="0"]']),
    ("blend_train", B, [M.format("blend"), '.rung-btn[data-rung="1"]']),
    ("blend_chunk", B, [M.format("blend"), '.rung-btn[data-rung="2"]']),
    ("build", B, [M.format("build")]),
    ("pairs", B, [M.format("pairs")]),
    ("aliens", B, [M.format("aliens")]),
    ("tricky_flash", B, [M.format("tricky")]),
    ("tricky_quiz", B, [M.format("tricky"), '.tricky-mode-btn[data-tmode="quiz"]']),
    ("write_trace", B, [M.format("write")]),
    ("write_faint", B, [M.format("write"), '.write-lvl-btn[data-lvl="2"]']),
    ("write_blank", B, [M.format("write"), '.write-lvl-btn[data-lvl="3"]']),
    ("write_dictate", B, [M.format("write"), '.write-lvl-btn[data-lvl="4"]']),
    ("write_families", B, [M.format("write"), '.write-browse-btn[data-browse="family"]']),
    ("daily_drill", B, ["#dailyDrillBtn"]),
    ("parent_drawer", B, ["#parentToggleBtn"]),
    ("worksheet", "/worksheet.html", []),
]

# Long documents that scroll by design (exempt from the 1-screen vertical check).
SCROLLING_PAGES = {"worksheet"}
# Pre-existing layout issues found by the first run (2026-11-29). Reported as KNOWN, not FAIL,
# so the gate stays meaningful. Delete an entry once fixed: the gate then enforces it.
KNOWN_OVERFLOW: dict[str, str] = {}  # e.g. "ipad/sounds_wall": "reason" (both 2026-11-29 entries fixed)

# Runs before any page script: deterministic Math.random (mulberry32), clean storage,
# and frozen CSS animations so screenshots are stable.
PRELUDE = """
(() => {
  let s = 0x2f6b9e1d;
  Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}
  document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important;caret-color:transparent!important}";
    document.head.appendChild(st);
  });
})();
"""
SETTLE = "new Promise(r => document.fonts.ready.then(() => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => r(true))), 450)))"
READY = {
    "/": "document.readyState === 'complete' && !!document.querySelector('#stage') && document.querySelector('#stage').children.length > 0",
    "/worksheet.html": "document.readyState === 'complete'",
}
METRICS = "JSON.stringify({html: document.body.innerHTML, sh: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth, ih: innerHeight, iw: innerWidth})"


class CDP:
    """Minimal Chrome DevTools Protocol client over a stdlib WebSocket (text frames only)."""

    def __init__(self, ws_url: str) -> None:
        u = urllib.parse.urlparse(ws_url)
        self.sock = socket.create_connection((u.hostname, u.port), timeout=60)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall(
            (f"GET {u.path} HTTP/1.1\r\nHost: {u.hostname}:{u.port}\r\nUpgrade: websocket\r\n"
             f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode()
        )
        self.buf = bytearray()
        while b"\r\n\r\n" not in self.buf:
            self.buf += self.sock.recv(4096)
        head, _, rest = bytes(self.buf).partition(b"\r\n\r\n")
        if b" 101 " not in head.split(b"\r\n", 1)[0]:
            raise ConnectionError(f"WebSocket upgrade failed: {head[:200]!r}")
        self.buf = bytearray(rest)
        self.next_id = 0
        self.events: list[dict] = []

    def _send(self, payload: bytes, opcode: int = 0x1) -> None:
        n, mask = len(payload), os.urandom(4)
        head = bytearray([0x80 | opcode])
        if n < 126:
            head.append(0x80 | n)
        elif n < 65536:
            head += bytes([0x80 | 126]) + struct.pack(">H", n)
        else:
            head += bytes([0x80 | 127]) + struct.pack(">Q", n)
        self.sock.sendall(bytes(head) + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(payload)))

    def _exact(self, n: int) -> bytes:
        while len(self.buf) < n:
            chunk = self.sock.recv(1 << 20)
            if not chunk:
                raise ConnectionError("CDP socket closed")
            self.buf += chunk
        out = bytes(self.buf[:n])
        del self.buf[:n]
        return out

    def _recv(self) -> dict:
        parts: list[bytes] = []
        while True:
            b0, b1 = self._exact(2)
            n = b1 & 0x7F
            if n == 126:
                n = struct.unpack(">H", self._exact(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._exact(8))[0]
            mask = self._exact(4) if b1 & 0x80 else None
            data = self._exact(n)
            if mask:
                data = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
            op = b0 & 0x0F
            if op == 0x9:
                self._send(data, 0xA)
                continue
            if op == 0x8:
                raise ConnectionError("CDP socket closed by browser")
            parts.append(data)
            if b0 & 0x80:
                return json.loads(b"".join(parts))

    def call(self, method: str, **params) -> dict:
        self.next_id += 1
        self._send(json.dumps({"id": self.next_id, "method": method, "params": params}).encode())
        while True:
            msg = self._recv()
            if msg.get("id") == self.next_id:
                if "error" in msg:
                    raise RuntimeError(f"{method}: {msg['error']}")
                return msg.get("result", {})
            if "method" in msg:
                self.events.append(msg)

    def js(self, expr: str, await_promise: bool = False):
        r = self.call("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=await_promise)
        if "exceptionDetails" in r:
            raise RuntimeError(f"JS failed: {r['exceptionDetails'].get('text')} :: {expr[:80]}")
        return r["result"].get("value")


def page_errors(events: list[dict]) -> list[str]:
    errs = []
    for e in events:
        m, p = e["method"], e.get("params", {})
        if m == "Runtime.exceptionThrown":
            d = p.get("exceptionDetails", {})
            errs.append("exception: " + (d.get("exception", {}).get("description") or d.get("text", "?")).splitlines()[0])
        elif m == "Runtime.consoleAPICalled" and p.get("type") in ("error", "assert"):
            errs.append("console.error: " + " ".join(str(a.get("value", a.get("description", ""))) for a in p.get("args", [])))
        elif m == "Log.entryAdded" and p.get("entry", {}).get("level") == "error":
            ent = p["entry"]
            if ent.get("url", "").endswith("/favicon.ico"):  # browser auto-request; worksheet.html has no icon link
                continue
            errs.append(f"log: {ent.get('text', '')} {ent.get('url', '')}".strip())
    return errs


def start_server(app_dir: Path = APP_DIR) -> tuple[http.server.ThreadingHTTPServer, int]:
    class Quiet(PhonicsHandler):
        def log_message(self, *args) -> None:  # keep test output clean
            pass

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(app_dir)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


def start_chrome(profile: str) -> tuple[subprocess.Popen, CDP]:
    proc = subprocess.Popen(
        [str(CHROME), "--headless=new", "--remote-debugging-port=0", f"--user-data-dir={profile}",
         "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--mute-audio",
         "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars", "about:blank"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    port_file = Path(profile) / "DevToolsActivePort"
    for _ in range(150):
        if port_file.exists() and port_file.read_text().strip():
            break
        time.sleep(0.1)
    port = int(port_file.read_text().split()[0])
    targets = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list", timeout=10).read())
    page = next(t for t in targets if t.get("type") == "page")
    return proc, CDP(page["webSocketDebuggerUrl"])


def run_view(cdp: CDP, base: str, vp: str, name: str, path: str, clicks: list[str], shots: Path | None) -> dict:
    cdp.events.clear()
    cdp.call("Page.navigate", url=base + path)
    deadline = time.time() + 20
    while not cdp.js(READY[path]):
        if time.time() > deadline:
            raise TimeoutError(f"{vp}/{name}: page never became ready")
        time.sleep(0.1)
    cdp.js(SETTLE, await_promise=True)
    errors: list[str] = []
    for sel in clicks:
        if not cdp.js(f"(() => {{ const el = document.querySelector({json.dumps(sel)}); if (!el) return false; el.click(); return true; }})()"):
            errors.append(f"selector not found: {sel}")
        cdp.js(SETTLE, await_promise=True)
    m = json.loads(cdp.js(METRICS))
    png = base64.b64decode(cdp.call("Page.captureScreenshot", format="png")["data"])
    errors += page_errors(cdp.events)
    w, h, mobile = VIEWPORTS[vp]
    overflow = m["sw"] > m["iw"] or (not mobile and name not in SCROLLING_PAGES and m["sh"] > m["ih"])
    if shots:
        (shots / f"{vp}__{name}.png").write_bytes(png)
        (shots / f"{vp}__{name}.html").write_text(m["html"], encoding="utf-8")
    return {
        "html_sha": hashlib.sha256(m["html"].encode()).hexdigest()[:16],
        "png_sha": hashlib.sha256(png).hexdigest()[:16],
        "scroll": f"{m['sw']}x{m['sh']} in {m['iw']}x{m['ih']}",
        "overflow": overflow,
        "errors": errors,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Headless view smoke test & UI fingerprint.")
    ap.add_argument("--save", type=Path, help="write fingerprints to this JSON file")
    ap.add_argument("--compare", type=Path, help="compare fingerprints against this JSON file")
    ap.add_argument("--shots", type=Path, help="directory to keep PNG + HTML per view")
    ap.add_argument("--only", help="comma-separated view names to run (default: all)")
    ap.add_argument("--app-dir", type=Path, default=APP_DIR, help="directory to serve at / (default: app/; use dist to test the build)")
    args = ap.parse_args()
    if not CHROME.exists():
        print(f"ERROR: Google Chrome not found at {CHROME}", file=sys.stderr)
        return 2
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    only = set(args.only.split(",")) if args.only else None

    app_dir = args.app_dir if args.app_dir.is_absolute() else ROOT / args.app_dir
    if not (app_dir / "index.html").exists():
        print(f"ERROR: no index.html in {app_dir}", file=sys.stderr)
        return 2
    srv, port = start_server(app_dir)
    profile = tempfile.mkdtemp(prefix="smoke-chrome-")
    proc, cdp = start_chrome(profile)
    results: dict[str, dict] = {}
    try:
        for dom in ("Page", "Runtime", "Log"):
            cdp.call(f"{dom}.enable")
        cdp.call("Page.addScriptToEvaluateOnNewDocument", source=PRELUDE)
        for vp, (w, h, mobile) in VIEWPORTS.items():
            cdp.call("Emulation.setDeviceMetricsOverride", width=w, height=h, deviceScaleFactor=1, mobile=mobile)
            for name, path, clicks in VIEWS:
                if only and name not in only:
                    continue
                r = run_view(cdp, f"http://127.0.0.1:{port}", vp, name, path, clicks, args.shots)
                results[f"{vp}/{name}"] = r
                known = f"{vp}/{name}" in KNOWN_OVERFLOW and not r["errors"]
                flag = "FAIL" if (r["errors"] or r["overflow"]) and not known else ("KNOWN" if r["overflow"] else "ok  ")
                print(f"{flag:5} {vp:5} {name:18} {r['scroll']:24} html={r['html_sha']} png={r['png_sha']}")
                for e in r["errors"]:
                    print(f"       {e[:160]}")
    finally:
        try:
            cdp.call("Browser.close")
        except Exception:
            pass
        proc.terminate()
        proc.wait(timeout=10)
        srv.shutdown()
        shutil.rmtree(profile, ignore_errors=True)

    failed = [k for k, r in results.items() if r["errors"] or (r["overflow"] and k not in KNOWN_OVERFLOW)]
    status = 0 if not failed else 1
    known = [f"{k} ({KNOWN_OVERFLOW[k]})" for k, r in results.items() if r["overflow"] and k in KNOWN_OVERFLOW]
    print(f"\nInvariants: {len(results) - len(failed)}/{len(results)} views pass" + (f" | FAIL: {', '.join(failed)}" if failed else ""))
    if known:
        print("Known pre-existing issues: " + "; ".join(known))
    if args.save:
        args.save.write_text(json.dumps(results, indent=1, sort_keys=True) + "\n", encoding="utf-8")
        print(f"Saved fingerprints: {args.save}")
    if args.compare:
        base = json.loads(args.compare.read_text(encoding="utf-8"))
        changed = [
            f"{k} ({'/'.join(f for f in ('html_sha', 'png_sha') if base[k][f] != results[k][f])})"
            for k in base if k in results and (base[k]["html_sha"], base[k]["png_sha"]) != (results[k]["html_sha"], results[k]["png_sha"])
        ]
        missing = [k for k in base if k not in results and not only]
        print(f"Fingerprint compare: {len(base) - len(changed) - len(missing)}/{len(base)} identical"
              + (f" | CHANGED: {', '.join(changed)}" if changed else "") + (f" | MISSING: {', '.join(missing)}" if missing else ""))
        if changed or missing:
            status = 1
    return status


if __name__ == "__main__":
    sys.exit(main())
