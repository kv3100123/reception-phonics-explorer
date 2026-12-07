---
title: "Reception Phonics Explorer — Operations & Deployment SOP"
abstract: "Step-by-step procedures for: local and iPad testing (SOP 1), the weekly ULS curriculum update (SOP 2), fixing word audio (SOP 3), rebuilding the handwriting font and PDFs (SOP 4), the pre-release check with scripts/check_all.py (SOP 5), and building and deploying dist/ to Cloudflare Pages (SOP 6). Start with the Rules section."
date: 2026-11-29
version: "2.2 (plain-language rewrite)"
status: "active"
live_url: "https://reception-phonics.pages.dev"
cloudflare_project: "reception-phonics"
keywords: [sop, deployment, cloudflare_pages, audio, font, worksheets, sw_cache, operations, privacy]
---

# Reception Phonics Explorer — Operations & Deployment SOP

## Rules

1. Run every script with `.venv/bin/python`.
2. **Never delete files.** Move old scripts and backups to `.trash/` (gitignored).
3. **Never commit or deploy `inputs/` or `.trash/`.** Local reference materials and family photos stay on your machine.
4. **Keep private details out of public files.** Never put these in `app/`, `data/`, `dist/` or committed docs:
   - school names or exact school calendar dates;
   - private teacher video links;
   - personal family references;
   - Cloudflare account IDs or tokens.

   `scripts/build_dist.py` enforces this automatically.
5. **Bump `CACHE_NAME` in `app/sw.js` before every deploy that changes a cached file.** Cached files are `app/src/*`, `app/styles.css`, `app/index.html`, `app/worksheet.*`, `app/fonts/*`, `app/audio/*` and `data/*`. This is the only place the version lives; the tests only check its format.

---

## SOP 1 — Local development and iPad testing over Wi-Fi

```bash
.venv/bin/python scripts/serve.py            # MacBook: http://localhost:8080 | iPad: http://<LAN-IP>:8080
.venv/bin/python scripts/serve.py --port 8765 --host 127.0.0.1   # this machine only
```
- `scripts/serve.py` uses only the Python standard library. It serves `app/` and maps `/data/*` to `data/*`.
- On iPad Safari, tap **`🔊`** in the top bar once if sound doesn't play, and make sure Silent Mode is off.

---

## SOP 2 — Weekly ULS curriculum update

When adding or advancing a week of Reception ULS material:
1. Gather any weekly curriculum updates into your local gitignored `inputs/` folder. Never copy private links, dates or Drive IDs into `data/curriculum_uls.json` or committed docs.
2. Update the public weekly progression in `scripts/build_curriculum_data.py`: `latest_school_week`, `school_words` and any new decodable words.
3. Rebuild the JSON and check decodability and example coverage:
   ```bash
   .venv/bin/python scripts/build_curriculum_data.py
   .venv/bin/python scripts/validate_curriculum.py
   .venv/bin/python scripts/check_overfitting.py
   ```
4. Generate MP3s for any new words, alien words or CEWs. Existing clips are skipped unless you pass `--force`.
   ```bash
   .venv/bin/python scripts/build_audio_uk.py
   .venv/bin/python scripts/verify_assets.py
   .venv/bin/python scripts/audit_audio_levels.py
   ```
5. If you add or rotate weekly PDFs, update `scripts/export_worksheets_pdf.py`, then re-export `worksheets/*.pdf`.
6. Update the expected `latest_school_week` / `school_words` assertions in `tests/test_system.py`.
7. Bump `CACHE_NAME` in `app/sw.js`, then run **SOP 5** and **SOP 6**.

---

## SOP 3 — Fixing word audio

**Never hand-edit MP3s or copy them into `app/audio/`.** Always go through `scripts/build_audio_uk.py`. That way every word clip is normalised to `-15.5 dBFS` with a `-1.0 dBFS` limiter and keeps its natural `120 ms` trailing decay.

To add, remove or relabel a voice, edit `VOICE_REGISTRY` in `scripts/build_audio_uk.py`; it writes `app/audio/manifest.json`. Then update `UK_VOICES` / `GLOBAL_VOICES` in `app/src/audio.js` and the voice picker in `app/index.html`. The unit tests fail if any of these disagree.

### Fixing a mispronounced or unclear word
1. **All 7 voices are wrong** (a homograph, a word read as letters, or a systematic Edge TTS error): add the word to `FORCE_IPA_REAL` in `scripts/build_audio_uk.py`, and check its IPA in `data/lexicon_decodable.json` or `data/minimal_pairs.json`.
2. **One voice is wrong** (for example a devoiced final stop in `bf_alice` or `bm_daniel`): add an entry to `VOICE_JOB_OVERRIDES` in `scripts/build_audio_uk.py`.
   - **Minimal-pair rule:** if you fix one word of an Ear minimal pair with Kokoro IPA, override **both** words of the pair in that voice at the same speed (`speed: 1.00`), so their timbre and length still match.
3. Rebuild only the affected clips (takes about 1–3 seconds):
   ```bash
   .venv/bin/python scripts/build_audio_uk.py --voices bf_alice --only words/pig.mp3,words/pick.mp3 --force
   ```
4. Check the audio:
   ```bash
   .venv/bin/python scripts/verify_assets.py
   .venv/bin/python scripts/audit_audio_levels.py                 # must show 0 clipped and Ear-game cues "none"
   .venv/bin/python scripts/normalize_audio_loudness.py --dry-run # must show about 0-1 changes
   ```
   - To normalise to a new target, pass `--source-dir` with the original files. Don't re-run `normalize_audio_loudness.py` on MP3s that are already normalised: each re-encode loses quality.
   - Never change the `uk_human` single-sound recordings without the owner's approval.
   - Any new playback method in `app/src/audio.js` must call `this.cancelSequence()` first, and pass `{ base, track: true }` for scheduled sequences.

---

## SOP 4 — Rebuilding the handwriting font and printable worksheets

**Never hand-edit `.ttf` files.** Edit `scripts/generate_precursive_font.py` instead (see `docs/UKPreCursive_DESIGN.md`).
1. Keep `UKPreCursive.ttf` **unjoined** (single-letter pre-cursive, no `calt` joins). School-matched joined digraphs/words (with break letters `q, x, z` kept unjoined per school PDFs) belong in `UKCursiveJoined.ttf`, which is used by the Write tab and printable worksheets (`script-school`).
2. Keep the vertical metrics: `UPM=1000`, `XH=360`, ascender `583`, `t=552`, descender `-250`, `hhea/OS2` `680 / -290`. If any of them change, refit the guide-line percentages in:
   - `app/worksheet.css` (`.hw-line-box.box-school`);
   - `app/styles.css` (`.write-canvas-shell.script-school`).
3. Keep the printed 4-line guides as **solid `<i class="hw-guide">` rectangles**, built by `app/src/worksheet.js`. Never use CSS gradients: Apple Preview drops multi-stop gradient lines in PDFs.
4. Rebuild the fonts and re-export all 5 A4 PDFs:
   ```bash
   .venv/bin/python scripts/generate_precursive_font.py
   .venv/bin/python scripts/export_worksheets_pdf.py
   ```
5. Open `worksheets/01_P3_W4_*.pdf` and `worksheets/02_P3_W3_*.pdf` and check:
   - tall letters touch the blue sky line;
   - the x-height sits between the green grass lines;
   - tails touch the orange ground line.

---

## SOP 5 — Pre-release check (before every deploy)

1. Bump `CACHE_NAME` in `app/sw.js` (`uls-phonics-vNN` → `vNN+1`).
   - The upload nonce defaults to this version.
   - A new file under `app/src/` must also be added to `CORE_ASSETS`; the unit tests and `build_dist.py` fail otherwise.
2. Run every check and build `dist/` (about 1 minute):
   ```bash
   .venv/bin/python scripts/check_all.py --dist
   ```
   - It runs the unit tests, the 5 data/audio gates, the UI smoke test, and the `dist/` build with the privacy gate.
   - It prints one PASS/FAIL table and shows the last lines of output for any failing check.
   - The list of checks is `CHECKS` in `scripts/check_all.py`.
3. For a refactor that must not change the UI, run `smoke_views.py --save /tmp/base.json` before the change and `--compare /tmp/base.json` after it. This compares HTML and screenshot fingerprints.
4. Expected results:
   - all unit tests OK, and every smoke view passes;
   - 3,721 MP3s (scales automatically when weekly words are added);
   - 100% decodability;
   - 0 clipped clips;
   - Ear-game cues `none`.

---

## SOP 6 — Building `dist/` and deploying to Cloudflare Pages

- **Live URL:** `https://reception-phonics.pages.dev`
- **Cloudflare project:** `reception-phonics`. Get `<CLOUDFLARE_ACCOUNT_ID>` when needed with `cloudflare_cloudflare:whoami`.

### Step 1: Build the static bundle (`dist/`)
```bash
.venv/bin/python scripts/build_dist.py
```
What it does:
- copies `app/` to `dist/` and `data/` to `dist/data/`, skipping `.DS_Store`;
- writes `dist/_headers`: `sw.js` gets `no-cache, no-store, must-revalidate`, and `audio/*` and `fonts/*` get `public, max-age=31536000, immutable`;
- moves stale old font files out of `dist/`;
- ships bundled: it inlines `app/src/views/*.js` into `dist/src/app.js` and the worksheet CSS/JS into `dist/worksheet.html`, and drops those source files from the shipped `sw.js` precache list. This keeps the deployed request graph, and so first-visit load time, the same as before the source was split.

It fails the build if:
- any private folder (`inputs/`, `.trash/`, `models/`) is in `dist/`;
- the **privacy gate** finds private text in any public text file;
- a file listed in `CORE_ASSETS` in `sw.js` is missing from `dist/`.

Expected output: `Built dist/ cleanly: <N> files (<M> MP3s), ~34 MB total. Privacy check: PASS.`

### Step 2: Publish `dist/` (pick one option)

#### Option A — Agent deploy through the Cloudflare MCP plugin (about 15 s)
Use this when the `cloudflare` plugin is signed in (`cloudflare_cloudflare:whoami`). Plugin MCP servers load when a session starts: after enabling the plugin, start a new agent session.
1. Request a short-lived Direct Upload JWT with `cloudflare_cloudflare:execute`:
   `GET /accounts/<CLOUDFLARE_ACCOUNT_ID>/pages/projects/reception-phonics/upload-token`
2. Run the uploader [`scripts/upload_cf_assets.py`](../scripts/upload_cf_assets.py), passing the JWT only through the environment:
   ```bash
   CF_UPLOAD_JWT="<short-lived-jwt>" .venv/bin/python scripts/upload_cf_assets.py
   ```
   - Each file is keyed as `sha256("/" + rel + ":" + nonce)[:32]`.
   - The `--nonce` defaults to the `CACHE_NAME` version in `sw.js` and is printed as `Nonce:`. Keys depend on path and nonce, not on content, so the nonce must change on every deploy.
   - The script calls `check-missing`, uploads only the missing files in batches (`<= 120` files / `<= 8 MB`), calls `upsert-hashes`, and prints `CHECK_INDEX_HASH` and `NON_AUDIO_PATHS`.
3. Rebuild the same manifest inside `cloudflare_cloudflare:execute` with `crypto.subtle.digest("SHA-256", ...)`, then call `POST /accounts/<CLOUDFLARE_ACCOUNT_ID>/pages/projects/reception-phonics/deployments` with multipart fields `manifest`, `_headers`, `branch="main"`, `commit_hash` and `commit_message`.

#### Option B — Cloudflare dashboard (not usable for this site)
The dashboard's drag-and-drop upload accepts at most 1,000 files, and `dist/` has about 3,700 (almost all MP3s). Use Option A or C. Source: [Cloudflare Pages Direct Upload docs](https://developers.cloudflare.com/pages/get-started/direct-upload/), checked 2026-11-29.

#### Option C — Wrangler CLI (needs Node.js ≥ 22.18)
```bash
npx wrangler login        # once per machine: sign in to Cloudflare in the browser
npx wrangler pages deploy dist --project-name=reception-phonics
```
- This route shipped v33 on 2026-11-29 (deployment `145cbe4a-ea5c-4e15-a1bc-556c842181ff`), with Node v26 installed through Homebrew at `/opt/homebrew/bin/node`.
- Wrangler writes a `.wrangler/` folder whose cache holds the Cloudflare account ID. It is gitignored; never commit it.

### Step 3: Check the live site
Confirm HTTP 200 and the right `Cache-Control` headers:
```bash
.venv/bin/python - <<'PY'
import urllib.request
base = "https://reception-phonics.pages.dev"
hdrs = {"User-Agent": "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)"}
for p in ["/", "/worksheet.html", "/sw.js", "/src/app.js", "/data/curriculum_uls.json",
          "/fonts/UKPreCursive.ttf", "/audio/bf_emma/words/pig.mp3"]:
    req = urllib.request.Request(base + p, headers=hdrs)
    with urllib.request.urlopen(req, timeout=15) as r:
        assert r.status == 200 and len(r.read()) > 0
        print(r.status, r.headers.get("Cache-Control"), p)
PY
```

### Step 4: Updating the iPad, and reach
- **First time on iPad:** open `https://reception-phonics.pages.dev` in iPad Safari → **Share → Add to Home Screen**.
- **After an update:** close and reopen the Home Screen app, or pull to refresh once in Safari.
  - `/sw.js` is served with `no-cache, no-store, must-revalidate` and `CACHE_NAME` was bumped.
  - So Safari fetches the new service worker, activates it with `skipWaiting()`, and deletes the old cache automatically.
- **Reach:** Cloudflare Pages serves `reception-phonics.pages.dev` over HTTPS/HTTP3 from 330+ edge locations (UK, Europe, North America, APAC, HK/TW), with no bandwidth limit on the free plan. If the app is ever needed in mainland China without a VPN, attach a custom domain under Cloudflare Pages → **Custom Domains**; no code changes are needed.
