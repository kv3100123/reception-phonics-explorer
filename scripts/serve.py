#!/usr/bin/env python3
"""
Local & LAN-accessible HTTP server for Reception Phonics Explorer (MacBook + iPad Safari).
Serves app/ at / and data/ at /data/ on 0.0.0.0:<port>.

Usage:
  .venv/bin/python scripts/serve.py
  .venv/bin/python scripts/serve.py --port 8080
"""

from __future__ import annotations

import argparse
import functools
import http.server
import mimetypes
import socket
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP_DIR = ROOT / "app"
DATA_DIR = ROOT / "data"

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/manifest+json", ".json")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("audio/mpeg", ".mp3")


class PhonicsHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/data/"):
            rel = clean[len("/data/"):].lstrip("/")
            return str(DATA_DIR / rel)
        return super().translate_path(path)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def get_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve Reception Phonics Explorer for MacBook & iPad.")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()

    handler = functools.partial(PhonicsHandler, directory=str(APP_DIR))
    server = http.server.ThreadingHTTPServer((args.host, args.port), handler)
    lan_ip = get_lan_ip()
    print("=" * 60)
    print("  Reception Phonics Explorer (UK ULS) is LIVE!")
    print(f"  MacBook URL : http://localhost:{args.port}")
    print(f"  iPad Safari : http://{lan_ip}:{args.port}")
    print("  (Tip on iPad: Share -> Add to Home Screen for app mode)")
    print("=" * 60)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
        server.server_close()


if __name__ == "__main__":
    main()
