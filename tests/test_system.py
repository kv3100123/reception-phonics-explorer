#!/usr/bin/env python3
"""Integration and HTTP serving tests for Reception Phonics Explorer."""

from __future__ import annotations

import functools
import http.server
import json
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path

from scripts.serve import PhonicsHandler

ROOT = Path(__file__).resolve().parent.parent
APP_DIR = ROOT / "app"

# Files the living docs name before they exist (plans). The doc test fails once one exists: drop it here then.
DOC_FUTURE_FILES = {
    "app/src/judge.js",  # docs/FUTURE_SPEAK_AND_JUDGE_PLAN.md
}


class PhonicsSystemTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        handler = functools.partial(PhonicsHandler, directory=str(APP_DIR))
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()

    def test_static_routes_served(self) -> None:
        routes = [
            "/",
            "/worksheet.html",
            "/styles.css",
            "/manifest.json",
            "/sw.js",
            "/icon.svg",
            "/src/app.js",
            "/src/audio.js",
            "/src/data.js",
            "/src/handwriting.js",
            "/src/mouth_svg.js",
            "/src/store.js",
            "/data/curriculum_uls.json",
            "/data/phonemes_l1_zh.json",
            "/data/lexicon_decodable.json",
            "/data/lexicon_alien.json",
            "/data/minimal_pairs.json",
            "/data/cew_tricky_words.json",
        ]
        for route in routes:
            with urllib.request.urlopen(f"http://127.0.0.1:{self.port}{route}") as resp:
                self.assertEqual(resp.status, 200, f"Route failed: {route}")
                body = resp.read()
                self.assertGreater(len(body), 0, f"Empty body: {route}")

    def test_data_integrity_and_blending_rungs(self) -> None:
        real_words = json.loads((ROOT / "data" / "lexicon_decodable.json").read_text(encoding="utf-8"))
        tiers = {w["blending_tier"] for w in real_words}
        self.assertTrue({"vc_bridge", "continuant_first", "stop_initial", "cluster"}.issubset(tiers))
        # Ensure Phase 2, 3, and 4 all have unlocked words
        phases = {w["unlock_phase"] for w in real_words}
        self.assertEqual(phases, {2, 3, 4})
        phonemes = json.loads((ROOT / "data" / "phonemes_l1_zh.json").read_text(encoding="utf-8"))
        mouth_js = (APP_DIR / "src" / "mouth_svg.js").read_text(encoding="utf-8")
        for p in phonemes:
            cue_id = p["mouth_cue_id"]
            self.assertIn(f"{cue_id}:", mouth_js, f"Missing scientific mouth cue in mouth_svg.js: {cue_id}")
            for req_key in ("gpc_kind", "homophone_group", "uls_word", "uls_emoji", "uls_action"):
                self.assertTrue(p.get(req_key), f"Missing {req_key} on phoneme {p['id']}")
        # Verify UK Reception ULS metadata & weekly core words exist in real_words (with zero private leaks)
        curriculum_raw = (ROOT / "data" / "curriculum_uls.json").read_text(encoding="utf-8")
        self.assertNotIn("loom.com", curriculum_raw.lower())
        self.assertNotIn("/users/", curriculum_raw.lower())
        curriculum = json.loads(curriculum_raw)
        self.assertEqual(curriculum.get("latest_school_week"), "p3_w5")
        real_set = {w["word"] for w in real_words}
        p3w5 = None
        for ph in curriculum["phases"]:
            for wk in ph["weeks"]:
                self.assertNotIn("school_date", wk)
                self.assertNotIn("formation_video", wk)
                for sw in wk.get("school_words", []):
                    self.assertIn(sw, real_set, f"Core word '{sw}' ({wk['id']}) missing from lexicon_decodable.json")
                if wk["id"] == "p3_w5":
                    p3w5 = wk
        self.assertIsNotNone(p3w5)
        self.assertEqual(p3w5["school_words"], ["moon", "boom", "book", "cook", "car", "harp", "fork", "torn", "curl", "turn"])
        self.assertTrue(p3w5.get("pronunciation_video", "").startswith("https://www.youtube.com/"))

    def test_html_dom_hooks_and_manifest(self) -> None:
        html = (APP_DIR / "index.html").read_text(encoding="utf-8")
        required_ids = [
            "weekSelector",
            "scopeSelector",
            "voiceSelector",
            "dailyDrillBtn",
            "starCounter",
            "soundTestBtn",
            "parentToggleBtn",
            "stage",
            "parentDrawer",
            "closeDrawerBtn",
            "parentDrawerBody",
            "drawerBackdrop",
            "parentMicroTip",
        ]
        for elem_id in required_ids:
            self.assertIn(f'id="{elem_id}"', html, f"Missing DOM id={elem_id}")
        self.assertIn('data-mode="write"', html, "Missing Write tab button in index.html")
        sw_js = (APP_DIR / "sw.js").read_text(encoding="utf-8")
        self.assertIn("/src/handwriting.js", sw_js)
        self.assertIn("/worksheet.html", sw_js)
        self.assertIn("/fonts/UKPreCursive.ttf", sw_js)
        self.assertIn("/fonts/UKCursiveJoined.ttf", sw_js)
        self.assertIn("/fonts/PlaywriteGBSGuides.ttf", sw_js)
        self.assertRegex(sw_js, r'const CACHE_NAME = "uls-phonics-v\d+";')  # version lives only in app/sw.js
        self.assertTrue((APP_DIR / "fonts" / "UKPreCursive.ttf").exists())
        self.assertTrue((APP_DIR / "fonts" / "UKCursiveJoined.ttf").exists())
        minimal_pairs = json.loads((ROOT / "data" / "minimal_pairs.json").read_text(encoding="utf-8"))
        self.assertEqual(len(minimal_pairs), 30)
        ws_html = (APP_DIR / "worksheet.html").read_text(encoding="utf-8")
        self.assertIn("wsShuffleBtn", ws_html)
        self.assertIn("wsResetBtn", ws_html)
        ws_pdfs = list((ROOT / "worksheets").glob("*.pdf"))
        self.assertGreaterEqual(len(ws_pdfs), 5)
        audio_manifest = json.loads((APP_DIR / "audio" / "manifest.json").read_text(encoding="utf-8"))
        for voice_opt in (*audio_manifest["active_voices"], "mix", "mix_global"):
            self.assertIn(f'value="{voice_opt}"', html, f"Missing voice option={voice_opt}")
        manifest = json.loads((APP_DIR / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["display"], "standalone")
        self.assertGreaterEqual(len(audio_manifest["active_voices"]), 8)

    def test_sw_precache_matches_files(self) -> None:
        """Every CORE_ASSETS entry exists, and every JS module is precached (offline-first install)."""
        sw_js = (APP_DIR / "sw.js").read_text(encoding="utf-8")
        block = re.search(r"const CORE_ASSETS = \[(.*?)\];", sw_js, re.S)
        self.assertIsNotNone(block, "CORE_ASSETS array not found in sw.js")
        assets = re.findall(r'"([^"]+)"', block.group(1))
        for url in assets:
            if url == "/":
                continue
            src = ROOT / "data" / url[len("/data/"):] if url.startswith("/data/") else APP_DIR / url.lstrip("/")
            self.assertTrue(src.is_file(), f"sw.js precaches missing file: {url}")
        for module in (APP_DIR / "src").rglob("*.js"):
            url = "/" + module.relative_to(APP_DIR).as_posix()
            self.assertIn(url, assets, f"{url} is not precached in sw.js CORE_ASSETS")

    def test_voice_registry_consistency(self) -> None:
        """app/audio/manifest.json (written from scripts/build_audio_uk.py VOICE_REGISTRY) drives every voice list."""
        man = json.loads((APP_DIR / "audio" / "manifest.json").read_text(encoding="utf-8"))
        ids = [v["id"] for v in man["voices"]]
        self.assertEqual(man["active_voices"], ids)
        self.assertEqual(man["neural_voices"], [v["id"] for v in man["voices"] if not v.get("phonemes_only")])
        audio_js = (APP_DIR / "src" / "audio.js").read_text(encoding="utf-8")
        def js_list(name: str) -> list[str]:
            m = re.search(rf"export const {name} = \[([^\]]*)\];", audio_js)
            self.assertIsNotNone(m, f"{name} not found in audio.js")
            return re.findall(r'"([^"]+)"', m.group(1))
        self.assertEqual(js_list("GLOBAL_VOICES"), ids, "audio.js GLOBAL_VOICES must match the manifest order")
        self.assertEqual(js_list("UK_VOICES"), [v["id"] for v in man["voices"] if v["region"] == "UK"])
        html = (APP_DIR / "index.html").read_text(encoding="utf-8")
        picker = re.findall(r'<option value="([^"]+)"', html.split('id="voiceSelector"', 1)[1].split("</select>", 1)[0])
        self.assertEqual(sorted(picker), sorted([*ids, "mix", "mix_global"]), "index.html voice picker out of sync")
        for v in man["neural_voices"]:
            for sub in ("words", "alien", "cew", "phonemes"):
                self.assertTrue((APP_DIR / "audio" / v / sub).is_dir(), f"missing app/audio/{v}/{sub}/")

    def test_dist_bundle_matches_pre_split_layout(self) -> None:
        """build_dist ships app.js with views inlined, worksheet CSS/JS inlined and a matching precache list."""
        from scripts import build_dist
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / "src"
            src.mkdir()
            for module in (APP_DIR / "src").glob("*.js"):
                if module.name not in ("app.js", "worksheet.js"):
                    shutil.copy(module, src)
            bundle = build_dist.bundle_app(APP_DIR / "src")
            self.assertNotRegex(bundle, r'from "\./views/')
            (src / "app.js").write_text(bundle, encoding="utf-8")
            jsc = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc")
            if jsc.exists():
                subprocess.run([str(jsc), "-m", str(src / "app.js")], check=True)
        page = build_dist.inline_worksheet(APP_DIR)
        self.assertNotIn("worksheet.css", page)
        self.assertNotIn('src="./src/worksheet.js"', page)
        self.assertIn('from "./src/data.js"', page)
        shipped = re.findall(r'"(/[^"]*)"', build_dist.shipped_sw(APP_DIR).split("CORE_ASSETS", 1)[1].split("];", 1)[0])
        self.assertFalse([u for u in shipped if u.startswith("/src/views/") or u in ("/worksheet.css", "/src/worksheet.js")])

    def test_curriculum_json_matches_generator(self) -> None:
        """data/*.json must be exactly what scripts/build_curriculum_data.py writes (never hand-edit the JSON)."""
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            (out / "scripts").mkdir()
            (out / "data").mkdir()
            shutil.copy(ROOT / "scripts" / "build_curriculum_data.py", out / "scripts")
            subprocess.run([sys.executable, str(out / "scripts" / "build_curriculum_data.py")], check=True, capture_output=True)
            generated = sorted(p.name for p in (out / "data").glob("*.json"))
            self.assertEqual(generated, sorted(p.name for p in (ROOT / "data").glob("*.json")))
            for name in generated:
                self.assertEqual(
                    (out / "data" / name).read_bytes(), (ROOT / "data" / name).read_bytes(),
                    f"data/{name} differs from build_curriculum_data.py output: edit the script, then rerun it",
                )

    def test_docs_reference_existing_files(self) -> None:
        """Every file path cited in the living docs exists (catches docs left stale by moves and renames)."""
        docs = [ROOT / "README.md", ROOT / "CLAUDE.md", *(ROOT / "docs").glob("*.md"), *(ROOT / ".ai").glob("*.md")]
        cited = re.compile(r"`([\w./-]+\.(?:py|js|mjs|json|md|html|css|ttf|pdf))`|\]\(([^)#\s]+)\)")
        bases = [ROOT / d for d in ("", "app", "app/src", "app/src/views", "app/fonts", "scripts", "data", "tests", ".ai", "docs")]
        missing = []
        for doc in docs:
            for m in cited.finditer(doc.read_text(encoding="utf-8")):
                ref = m.group(1) or m.group(2)
                ref = ref[1:] if ref.startswith("/") else ref  # URL route such as /sw.js -> app/sw.js
                if ref.startswith(("http:", "https:", "mailto:")) or ref in DOC_FUTURE_FILES:
                    continue
                if not any((base / ref).exists() for base in [doc.parent, *bases]):
                    missing.append(f"{doc.relative_to(ROOT)} -> {ref}")
        self.assertEqual(missing, [], "docs cite files that do not exist")
        built = [f for f in DOC_FUTURE_FILES if (ROOT / f).exists()]
        self.assertEqual(built, [], "these 'future' files now exist: remove them from DOC_FUTURE_FILES")

    def test_js_modules_and_store_variety(self) -> None:
        jsc = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc")
        if not jsc.exists():
            self.skipTest("JavaScriptCore CLI unavailable")
        for module in sorted((APP_DIR / "src").rglob("*.js")):
            subprocess.run([str(jsc), "-m", str(module)], check=True)
        subprocess.run([str(jsc), "-m", str(ROOT / "tests" / "js" / "units.mjs")], check=True)


if __name__ == "__main__":
    unittest.main()
