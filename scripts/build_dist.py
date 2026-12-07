#!/usr/bin/env python3
"""
Build a clean, self-contained static site bundle in dist/ ready for Cloudflare Pages
(or Netlify Drop) Direct Upload.

What it does:
  1. Safely moves any previous dist/ aside? No — builds cleanly into dist/ by
     syncing app/ -> dist/ and data/ -> dist/data/ (skipping .DS_Store).
  2. Writes dist/_headers with PWA-safe cache rules:
       - /sw.js, /index.html, /worksheet.html, /manifest.json, /src/*, /data/*: no-cache
       - /audio/*, /fonts/*: public, max-age=31536000, immutable
  3. Verifies zero private files (inputs/, .trash/, models/) exist in dist/ and
     confirms core routes + every sw.js CORE_ASSETS file are present.
  4. Ships bundled while the source stays split (performance parity with the pre-split app):
       - app/src/views/*.js are inlined into dist/src/app.js (same module graph as before:
         app.js + 5 shared modules, no extra request round trips on a first visit);
       - app/worksheet.css and app/src/worksheet.js are inlined back into dist/worksheet.html
         (no render-blocking stylesheet request);
       - dist/sw.js precaches exactly the files that ship.

Usage:
  .venv/bin/python scripts/build_dist.py
"""

from __future__ import annotations

import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP_DIR = ROOT / "app"
DATA_DIR = ROOT / "data"
DIST_DIR = ROOT / "dist"

HEADERS_TXT = """# Cloudflare Pages / Netlify cache headers for Reception Phonics Explorer PWA
/sw.js
  Cache-Control: no-cache, no-store, must-revalidate

/index.html
  Cache-Control: no-cache

/worksheet.html
  Cache-Control: no-cache

/manifest.json
  Cache-Control: no-cache

/src/*
  Cache-Control: no-cache

/data/*
  Cache-Control: no-cache

/audio/*
  Cache-Control: public, max-age=31536000, immutable

/fonts/*
  Cache-Control: public, max-age=31536000, immutable
"""


# Source files that are inlined into other files in dist/ (see bundle_app / inline_worksheet).
INLINED = ("src/views/", "worksheet.css", "src/worksheet.js")
GENERATED = ("src/app.js", "worksheet.html", "sw.js")  # written by main() from the source versions
IMPORT_RE = re.compile(r'^import\s*\{([^}]*)\}\s*from\s*"([^"]+)";[ \t]*\n', re.M)


def bundle_app(src_dir: Path) -> str:
    """Return app.js with every ./views/*.js module inlined (imports merged, `export` dropped)."""
    app = (src_dir / "app.js").read_text(encoding="utf-8")
    merged: dict[str, list[str]] = {}

    def take_imports(text: str, rebase) -> str:
        for m in IMPORT_RE.finditer(text):
            path = rebase(m.group(2))
            if path.startswith("./views/"):
                continue
            bucket = merged.setdefault(path, [])
            bucket += [n.strip() for n in m.group(1).split(",") if n.strip() and n.strip() not in bucket]
        return IMPORT_RE.sub("", text)

    app_body = take_imports(app, lambda path: path)  # app.js imports first: original evaluation order
    views = []
    for vp in (m.group(2) for m in IMPORT_RE.finditer(app) if m.group(2).startswith("./views/")):
        body = take_imports((src_dir / vp).read_text(encoding="utf-8"), lambda path: "./" + path[3:] if path.startswith("../") else path)
        body = re.sub(r"^export const ", "const ", body, count=1, flags=re.M)
        if re.search(r"^export\b", body, re.M):
            raise ValueError(f"{vp}: only one `export const` per view module is supported")
        views.append(f"// ---- inlined from {vp} ----\n{body.strip()}\n")
    imports = "".join(f'import {{ {", ".join(names)} }} from "{path}";\n' for path, names in merged.items())
    bundle = imports + "\n" + "\n".join(views) + "\n" + app_body.lstrip("\n")
    names = re.findall(r"^(?:const|let|class|function)\s+(\w+)", bundle, re.M)
    if len(names) != len(set(names)):
        raise ValueError(f"duplicate top-level names in bundle: {sorted(n for n in set(names) if names.count(n) > 1)}")
    return bundle


def inline_worksheet(app_dir: Path) -> str:
    """Return worksheet.html with worksheet.css and src/worksheet.js inlined (as before the split)."""
    html = (app_dir / "worksheet.html").read_text(encoding="utf-8")
    css = (app_dir / "worksheet.css").read_text(encoding="utf-8").splitlines()
    js = (app_dir / "src" / "worksheet.js").read_text(encoding="utf-8").splitlines()
    while css and css[0].startswith("/*") and css[0].rstrip().endswith("*/"):
        css.pop(0)  # file-header comment
    while js and js[0].startswith("//"):
        js.pop(0)  # file-header comment
    js = [ln.replace('from "./', 'from "./src/') if ln.lstrip().startswith("import ") else ln for ln in js]
    style = "  <style>\n" + "".join(("    " + ln if ln.strip() else "") + "\n" for ln in css) + "  </style>"
    script = '  <script type="module">\n' + "".join(ln + "\n" for ln in js) + "  </script>"
    link_tag = '  <link rel="stylesheet" href="./worksheet.css" />'
    src_tag = '  <script type="module" src="./src/worksheet.js"></script>'
    if html.count(link_tag) != 1 or html.count(src_tag) != 1:
        raise ValueError("worksheet.html: expected exactly one worksheet.css link and one worksheet.js script tag")
    return html.replace(link_tag, style).replace(src_tag, script)


def shipped_sw(app_dir: Path) -> str:
    """Return sw.js with inlined source files removed from CORE_ASSETS."""
    lines = (app_dir / "sw.js").read_text(encoding="utf-8").split("\n")
    return "\n".join(ln for ln in lines if not any(f'"/{rel}' in ln for rel in INLINED))


def sync_tree(src: Path, dst: Path, skip: tuple[str, ...] = ()) -> int:
    """Copy files from src into dst, skipping macOS junk (.DS_Store) and `skip` prefixes. Returns copied count."""
    copied = 0
    for p in src.rglob("*"):
        if p.name == ".DS_Store" or p.name.startswith("._"):
            continue
        rel = p.relative_to(src)
        if any(rel.as_posix() == s.rstrip("/") or rel.as_posix().startswith(s) for s in skip):
            continue
        target = dst / rel
        if p.is_dir():
            target.mkdir(parents=True, exist_ok=True)
        elif p.is_file():
            target.parent.mkdir(parents=True, exist_ok=True)
            if (
                not target.exists()
                or target.stat().st_size != p.stat().st_size
                or int(target.stat().st_mtime) != int(p.stat().st_mtime)
            ):
                shutil.copy2(p, target)
                copied += 1
    return copied


def main() -> int:
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    c_app = sync_tree(APP_DIR, DIST_DIR, skip=INLINED + GENERATED)
    c_data = sync_tree(DATA_DIR, DIST_DIR / "data")
    try:
        generated = {
            "src/app.js": bundle_app(APP_DIR / "src"),
            "worksheet.html": inline_worksheet(APP_DIR),
            "sw.js": shipped_sw(APP_DIR),
        }
    except ValueError as exc:
        print(f"ERROR: bundling failed: {exc}", file=sys.stderr)
        return 1
    for rel, text in generated.items():
        target = DIST_DIR / rel
        if not target.exists() or target.read_text(encoding="utf-8") != text:
            target.write_text(text, encoding="utf-8")
            c_app += 1
    # Inlined source files left in dist/ by older builds are moved aside (never shipped).
    for rel in INLINED:
        stale = DIST_DIR / rel.rstrip("/")
        if stale.exists():
            trash_dir = ROOT / ".trash" / "dist_stale"
            trash_dir.mkdir(parents=True, exist_ok=True)
            shutil.move(str(stale), str(trash_dir / f"{stale.name}.{int(stale.stat().st_mtime)}"))
    (DIST_DIR / "_headers").write_text(HEADERS_TXT, encoding="utf-8")

    # Safety & completeness assertions
    required = [
        DIST_DIR / "index.html",
        DIST_DIR / "worksheet.html",
        DIST_DIR / "sw.js",
        DIST_DIR / "manifest.json",
        DIST_DIR / "styles.css",
        DIST_DIR / "src" / "app.js",
        DIST_DIR / "src" / "audio.js",
        DIST_DIR / "src" / "store.js",
        DIST_DIR / "fonts" / "UKPreCursive.ttf",
        DIST_DIR / "fonts" / "UKCursiveJoined.ttf",
        DIST_DIR / "data" / "curriculum_uls.json",
        DIST_DIR / "data" / "lexicon_decodable.json",
        DIST_DIR / "data" / "minimal_pairs.json",
        DIST_DIR / "_headers",
    ]
    for req in required:
        if not req.exists():
            print(f"ERROR: missing required file in dist/: {req.relative_to(DIST_DIR)}", file=sys.stderr)
            return 1

    # Every file the service worker precaches must ship (a missing one breaks the offline install).
    core = re.search(r"const CORE_ASSETS = \[(.*?)\];", (DIST_DIR / "sw.js").read_text(encoding="utf-8"), re.S)
    if not core:
        print("ERROR: CORE_ASSETS not found in dist/sw.js", file=sys.stderr)
        return 1
    for url in re.findall(r'"([^"]+)"', core.group(1)):
        if url != "/" and not (DIST_DIR / url.lstrip("/")).is_file():
            print(f"ERROR: sw.js precaches {url} but it is missing from dist/", file=sys.stderr)
            return 1

    # Ensure zero private folders leaked into dist/
    for forbidden in ("inputs", ".trash", "models", "scripts", "tests", ".ai"):
        if (DIST_DIR / forbidden).exists():
            print(f"ERROR: forbidden folder in dist/: {forbidden}", file=sys.stderr)
            return 1

    # Privacy Leak Gate: fail build if local paths or private links exist in public dist/ text files
    text_exts = {".html", ".js", ".css", ".json", ".svg", ".txt"}
    strict_forbidden = ("loom.com", "/users/")
    for p in DIST_DIR.rglob("*"):
        if not p.is_file() or p.suffix.lower() not in text_exts:
            continue
        low = p.read_text(encoding="utf-8", errors="ignore").lower()
        for token in strict_forbidden:
            if token in low:
                print(f"ERROR: privacy token '{token}' leaked into dist/{p.relative_to(DIST_DIR)}", file=sys.stderr)
                return 1

    all_files = [p for p in DIST_DIR.rglob("*") if p.is_file()]
    mp3s = [p for p in all_files if p.suffix.lower() == ".mp3"]
    total_mb = sum(p.stat().st_size for p in all_files) / (1024 * 1024)
    ds_store = [p for p in all_files if p.name == ".DS_Store"]
    if ds_store:
        print(f"ERROR: found .DS_Store in dist/: {ds_store}", file=sys.stderr)
        return 1

    print(
        f"Built dist/ cleanly: {len(all_files)} files ({len(mp3s)} MP3s), "
        f"{total_mb:.1f} MB total (updated {c_app + c_data} files). Privacy check: PASS."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
