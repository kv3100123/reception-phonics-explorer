# Reception Phonics Explorer — agent map

Static, zero-dependency iPad PWA (UK *Unlocking Letters and Sounds* Phases 2–4) plus printable A4 worksheets. There is no bundler: native ES modules are served from `app/`, and `data/` is served at `/data/`. Live at https://reception-phonics.pages.dev (Cloudflare Pages).

## Where to edit

| Change | Edit | Notes |
|---|---|---|
| One tab's UI or behaviour | `app/src/views/<tab>.js` | `sounds` (tab shell; sub-modes in `sounds_flashcards`, `sounds_quiz`, `sounds_wall`), `blend`, `build`, `pairs` (= Ear tab), `aliens`, `tricky`, `write`, `drill` (🎯 5m Drill), `drawer` (Parent drawer). Plain objects mixed into `PhonicsApp.prototype`, so `this` is the app. |
| App state, header controls, tab routing (`render`), history nav, scope filters, parent micro-tips, shared helpers | `app/src/app.js` | All state fields are declared in the `constructor`. |
| Mastery / streak / retest / telemetry | `app/src/store.js` | `MASTERY_STREAK=3` and `FLUENT_MS=2200` are tested invariants. |
| Audio playback, voices, Family Voice Studio | `app/src/audio.js` | |
| Handwriting guides, trace scoring | `app/src/handwriting.js` | |
| Mouth diagrams | `app/src/mouth_svg.js` | |
| Styles | `app/styles.css` | |
| Curriculum, words, aliens, minimal pairs, tricky words | `scripts/build_curriculum_data.py`, then run it | Never hand-edit `data/*.json`: they are generated from the script. |
| Word / alien / CEW audio | `scripts/build_audio_uk.py`, `scripts/normalize_audio_loudness.py` | SOP 3 |
| Add, remove or relabel a voice | `VOICE_REGISTRY` in `scripts/build_audio_uk.py` (it writes `app/audio/manifest.json`), then `app/src/audio.js` (`UK_VOICES`/`GLOBAL_VOICES`) and the `app/index.html` voice picker | Other scripts read the manifest; a unit test flags any list out of sync. |
| Pre-cursive font, worksheets, PDFs | `scripts/generate_precursive_font.py`, `app/worksheet.html` (markup) + `app/src/worksheet.js` (logic) + `app/worksheet.css`, `scripts/export_worksheets_pdf.py` | SOP 4 |
| Offline precache list, release version | `app/sw.js` | `CACHE_NAME` is the only place the version lives. |

## Commands (prefix with `.venv/bin/python`)

- Serve locally: `scripts/serve.py` (http://localhost:8080; prints a LAN URL for the iPad)
- **All checks, one table: `scripts/check_all.py`.** `--fast` skips the 1-min UI smoke test; `--dist` also builds `dist/` with the privacy gate (run this before every deploy). The individual checks it runs are listed in `CHECKS` at the top of the script.
- UI refactor that must not change the UI: `scripts/smoke_views.py --save base.json` before, `--compare base.json` after.
- Deploy: SOP 6 in `docs/OPERATIONS_AND_DEPLOYMENT_SOP.md`

## Invariants

- Every release: bump `CACHE_NAME` in `app/sw.js`. The service worker is cache-first, so without a bump iPads keep the old code. The upload nonce defaults to this version.
- Any new file under `app/src/` must be added to `CORE_ASSETS` in `app/sw.js`; the tests and `build_dist.py` fail otherwise.
- Source is split, shipped bundled: `build_dist.py` inlines `views/*.js` into `dist/src/app.js` and the worksheet CSS/JS into `dist/worksheet.html`, so the deployed request graph and load time match the pre-split app. Keep each view module to a single `export const XView = {…}`; the bundler relies on it.
- Layout: one screen at 1024×768 (iPad) with no page scroll, and no horizontal scroll at 390×844. `smoke_views.py` enforces this; known exceptions are in its `KNOWN_OVERFLOW`.
- Pedagogy: zero-spoiler defaults; staged `💡 Help` never counts as unassisted; Fix-It-Now after every miss. See `docs/DESIGN_AND_ARCHITECTURE.md` §1.
- Privacy: no school, location or personal strings in `app/` or `data/` (`build_dist.py` gate). `inputs/` is private and never shipped.
- Never delete files; move them to `.trash/`.

## Do not read unless the task needs it

Large, generated, or private: `app/audio/` (3.7k MP3s), `models/`, `.venv/`, `dist/`, `inputs/`, `.trash/`, `worksheets/*.pdf`.

## Docs

- Design: `docs/DESIGN_AND_ARCHITECTURE.md`
- Operations and deploy: `docs/OPERATIONS_AND_DEPLOYMENT_SOP.md`
- Font: `docs/UKPreCursive_DESIGN.md`
