---
title: "Reception Phonics Explorer — System Design & Architecture"
abstract: "Current design of Reception Phonics Explorer. §1 covers the teaching rules: no spoilers, fix it now, 3-in-a-row mastery and fluency timing. §2 is the system diagram. §3 covers each subsystem: curriculum data, the progress store, the practice tabs and code layout, the multi-voice audio pipeline, the handwriting font and worksheets, and the privacy and deployment boundary. Read the matching §3 subsection before changing that code."
date: 2026-11-29
version: "2.5 (plain-language rewrite · per-tab view modules · Font v9.1)"
status: "active"
live_url: "https://reception-phonics.pages.dev"
keywords: [architecture, phonics, uls, reception, pedagogy, audio_dsp, typography, pwa, cloudflare_pages]
---

# Reception Phonics Explorer — System Design & Architecture

## 1. Purpose and teaching rules

Reception Phonics Explorer has two parts:
- a fully static web app (PWA) that works offline and is designed for iPad;
- a printable A4 worksheet generator.

It follows the UK DfE-validated *Unlocking Letters and Sounds* (ULS) programme for Reception, Phases 2–4. It adds mouth-position diagrams and minimal pairs for learners whose first language (L1) is Mandarin.

The teaching rules follow the motto *慢练 · 快改 · 精确规范化并强化*: practise slowly, correct quickly, make it precise and reinforce it.

1. **No spoilers.**
   - The child attempts each item before any audio or picture gives the answer away. This applies to sounds, words, alien words, tricky words, spelling tiles and dictated letters.
   - Hints (`💡 Help`) come in stages, only on request.
   - A hinted answer is recorded with `usedHint: true` and never counts toward unassisted mastery.
2. **Fix it now.** After a miss or a timeout, the child cannot move on until they give the correct answer once:
   - `👆 TAP TO FIX` on choice cards;
   - `✅ Repeated Correctly → Next` on oral cards;
   - correcting the wrong tiles in Build;
   - `🔧 Rewrite Now` in Write → Dictate.
3. **Mastery means 3 in a row.**
   - An item becomes `mastered` only after `MASTERY_STREAK = 3` consecutive unassisted correct answers.
   - A hinted answer leaves `streak` unchanged.
   - A miss resets `streak = 0` and queues the item to come back after 2 and after 5 more cards (`retestQueues`).
4. **Accurate first, then fast.**
   - Reaction time is tracked as a moving average (EMA: `avgMs`, `bestMs`) against `FLUENT_MS = 2200 ms`.
   - An item answered correctly but slower than 2.2 s (`> 2.2s`) needs a fluency sprint.
   - An item is automatic when `streak >= 3 && avgMs <= 2200 ms`.

---

## 2. System overview

```mermaid
flowchart LR
    subgraph Authoring["Build and authoring scripts (Python .venv)"]
        Curr["scripts/build_curriculum_data.py"] --> Data["data/*.json<br/>49 GPCs · 371 Words<br/>61 Aliens · 30 Pairs · 32 CEWs"]
        AudioPipe["scripts/build_audio_uk.py<br/>+ normalize_audio_loudness.py"] --> Audio["app/audio/<br/>3,707 MP3s @ -15.5 dBFS"]
        FontPipe["scripts/generate_precursive_font.py<br/>Hobby splines v9.1"] --> Fonts["app/fonts/<br/>UKPreCursive.ttf<br/>UKCursiveJoined.ttf"]
        WSExport["scripts/export_worksheets_pdf.py<br/>headless Chrome, A4"] --> PDFs["worksheets/01..05*.pdf"]
    end

    subgraph Runtime["Static web app (app/)"]
        UI["app/index.html + styles.css<br/>one-screen iPad layout"]
        AppJS["app/src/app.js (core) +<br/>app/src/views/*.js<br/>7 tabs + 5-min daily drill"]
        StoreJS["app/src/store.js<br/>3 in a row · +2/+5 retest · timing"]
        AudioJS["app/src/audio.js<br/>Web Audio + seqAudio + cancelSequence<br/>+ IndexedDB family voices"]
        HWJS["app/src/handwriting.js + mouth_svg.js"]
        SW["app/sw.js<br/>offline, cache-first"]
        WSHTML["app/worksheet.html + src/worksheet.js<br/>solid 4-line print guides"]
    end

    subgraph Hosting["Hosting and local dev"]
        Serve["scripts/serve.py<br/>local + LAN (app/ + /data/)"]
        Dist["scripts/build_dist.py<br/>-> dist/ + privacy gate"]
        CF["Cloudflare Pages<br/>reception-phonics.pages.dev"]
    end

    Data --> AppJS
    Data --> WSHTML
    Audio --> AudioJS
    Fonts --> UI
    Fonts --> WSHTML
    WSHTML --> WSExport
    UI --> AppJS --> StoreJS
    AppJS --> AudioJS
    AppJS --> HWJS
    AppJS -.-> SW
    Dist --> CF
```

---

## 3. Subsystems

### 3.1 Curriculum data (`data/*.json`)

- `scripts/build_curriculum_data.py` generates every file in `data/`. Never edit the JSON by hand: the unit test `test_curriculum_json_matches_generator` fails if the JSON and the script disagree.
- `scripts/validate_curriculum.py` and `scripts/check_overfitting.py` verify the data.
- Contents:
  - 49 Reception GPCs (grapheme–phoneme correspondences): `data/phonemes_l1_zh.json`.
  - 371 real words: `data/lexicon_decodable.json`. Every word can be decoded from the GPCs taught up to its week (100% cumulative decodability).
  - 61 alien (pseudo) words that follow English spelling patterns: `data/lexicon_alien.json`.
  - Every GPC has at least 6 example words, counting real and alien words.
  - 30 minimal pairs for Mandarin-L1 contrasts: `data/minimal_pairs.json`. The contrasts are `v/w`, `r/l`, `th/f`, `th/s`, `ch/sh`, short versus long vowels, final stops and clusters.
  - 32 common exception words (CEWs, "tricky words"): `data/cew_tricky_words.json`.
- `data/curriculum_uls.json` holds the weekly ULS progression: `school_term`, `school_words` and the public ULS pronunciation video. The default week is `p3_w4`.
- Private reference materials stay in the gitignored `inputs/` folder.

### 3.2 Progress store (`app/src/store.js`)

- Progress is saved only on the child's device (`localStorage`). Nothing is tracked in the cloud.
- Main exports: `MASTERY_STREAK = 3`, `FLUENT_MS = 2200`, `ProgressStore`.
- `pickNextItem()` picks the next item in this order:
  1. Items the parent pinned (`repeatWordSoon` / `repeatGpcSoon`).
  2. Retests that are due after 2 or 5 cards (`retestQueues[statsGroup]`, counted down on every pick).
  3. Otherwise, a weighted pick. Recently shown items cool down (`recentHistory`, so nothing repeats back to back), and less-mastered items are more likely (Leitner weighting).
- `getDrillTargets()` ranks items: `needs_practice` first, then `slow` (`> 2200 ms`), then `learning` (`streak < 3`).

### 3.3 Practice tabs and code layout (`app/src/app.js`, `app/src/views/*.js`, `app/styles.css`)

**Code layout**
- `app.js` holds the `PhonicsApp` core:
  - state, header controls, `render()` routing, history navigation, curriculum scope and parent micro-tips;
  - the helpers every tab uses: `_stopTimers`, `_startSpeedCountdown`, `_renderStreakPips`.
- Each tab's methods live in `app/src/views/`:
  - `drill`;
  - `sounds` (the tab shell), with `sounds_flashcards`, `sounds_quiz` and `sounds_wall` for its three sub-modes;
  - `blend`, `build`, `pairs` (the Ear tab), `aliens`, `tricky`, `write`;
  - `drawer` (the parent drawer).
- Each view file exports a plain object. `app.js` mixes them into `PhonicsApp.prototype` with `Object.assign`, so `this` is always the app instance.

**Layout rule**
- On iPad (1024×768, landscape, `768px` tall) every view fits on one screen with no page scrolling.
- Sounds → Wall is taller than the screen, so its tile grid and detail card scroll inside the page.
- `scripts/smoke_views.py` checks this for every view at iPad and phone sizes.

**Tabs** (UI label first, code name in brackets)
- **🎯 5m Drill (`drill`).** A guided daily routine in three stages, then a summary review:
  1. Slow & Exact: 4 cards.
  2. Weak-Spot Repair: up to 4 cards the child missed or was slow on.
  3. Fast Fluency Sprint: 6 timed cards.
- **🔊 Sounds (`sounds`).**
  - Flashcards: blind reveal, reaction timing, fix it now, `●○○` streak pips and a `🔥 Weak` filter.
  - Quiz: listen and tap the matching sound, with `👆 TAP TO FIX`.
  - Wall: tap any sound to hear it and see its mouth diagram.
- **🚂 Blend (`blend`).**
  - Opens on `🎯 Blind`: a plain word card, hints in two stages (`💡 Help 1/2`), `⚡ Speed` mode and fix it now.
  - Easier rungs: `0 · Ear` (oral blending robot), `1 · Train` and `2 · Chunk`.
  - `1 · Train` is a 66 px tall drag rail (`#trainSlider`) built on Pointer Events (`touch-action: none`, `setPointerCapture`). It reacts instantly to a tap or a swipe. It records whether audio helped (`blendAudioHelped`), so reading without audio still earns `⭐ Got It! (x/3)`.
- **🧱 Build (`build`).**
  - Letter tiles are silent, so the child cannot find the answer by listening.
  - `💡 Help (Picture + Segments)` is available on request.
  - Wrong boxes must be fixed before moving on.
- **👂 Ear (`pairs`).**
  - 30 minimal pairs. Each card shows an emoji and the printed word (`cat`/`cap`, `pig`/`pick`), so the link between sound and spelling is unambiguous.
  - Cards stay silent until `✓ Check`.
  - `🐢 Slow` / `⚡ Speed` modes, and fix it now.
- **👾 Aliens (`aliens`) and ⭐ Tricky (`tricky`).**
  - Aliens: no-spoiler decoding. Tricky: `Sight Flash` by default.
  - Both have `⚡ Speed`, `🔥 Weak` and fix it now.
- **✍️ Write (`write`).**
  - Four levels: `Trace`, `Faint`, `Blank` and `🎧 Dictate`.
  - Dictate runs in this order:
    1. Blank 4-line guides are shown.
    2. The pure sound plays.
    3. The child writes from memory.
    4. `👁️ Overlay Check` lays translucent green `UKPreCursive` over the child's ink.
    5. The result is `⭐ Neat!` or `🔧 Rewrite Now`.
  - A check needs real ink: `totalInkPx >= 45`.
- **⚙️ Parent drawer (`drawer`).**
  - Week, scope and voice pickers, and this week's core words.
  - Diagnostics: `3/3 Mastered`, `⚡ Fluent`, `🐢 Slow`, `🔥 Needs Fix-It`.
  - One-tap `🔥 Drill Weak Sounds/Words`.
  - Word Navigator, the two-view mouth diagram (`mouth_svg.js`) and the tripod grip guide.
  - Family Voice Studio: `Mum`, `Dad` and `Extra Teacher` recordings, saved in `IndexedDB`.

### 3.4 Audio (`app/src/audio.js`, `scripts/build_audio_uk.py`)

**Voices**
- Voices are defined once, in `VOICE_REGISTRY` in `scripts/build_audio_uk.py`. That script writes `app/audio/manifest.json`, which the other scripts and the tests read.
- The test `test_voice_registry_consistency` checks that `app/src/audio.js` and the `app/index.html` voice picker match the manifest.

**Files**
- 3,707 MP3 files, 24 kHz mono, 128 kbps.
- Single sounds: 53 pure recordings by a real UK teacher, with no added schwa (`uk_human`, from the MIT-licensed Buzzphonics set).
  - Neural TTS never changes them.
  - All 8 voices use the same 53 files.
  - Family recordings in `IndexedDB` are extra: Auto-Mix rotates them in without replacing `uk_human`.
- Words: 3,283 word, alien-word and CEW clips in 7 neural voices (`bf_emma`, `bf_alice`, `bm_george`, `bm_daniel`, `us_jenny`, `us_guy`, `au_natasha`).
  - Edge neural TTS provides natural speech.
  - Kokoro-82M (ONNX) with IPA overrides (`FORCE_IPA_REAL`, `VOICE_JOB_OVERRIDES`) fixes homographs, alien words and sensitive Ear pairs: `van/wan`, `pig/pick` in `bm_daniel` and `bf_alice`, `kid/kit`, `bag/bad`, `frog/fog`, `led/red`.

**Loudness and trimming**
- Every word clip is normalised to an active (RMS) loudness of `-15.5 dBFS`, with a look-ahead limiter at `-1.0 dBFS` (`scripts/normalize_audio_loudness.py`). This is required because iPad Safari ignores `<audio>.volume`.
- Silence is trimmed differently at each end, so words never sound cut off:
  - `pad_ms = 28` at the start, so taps respond instantly;
  - `pad_end_ms = 120–135` at the end, with a `28 ms` fade-out.
  - Trailing silence stays under `TRAIL_WARN_S = 0.20s`.

**Playback (`app/src/audio.js`)**
- Every play path first calls `cancelSequence()`.
  - It stops scheduled Web Audio sources (`seqSources`), `<audio>` sequences and highlight timers, so blends never overlap.
  - It does not cut off quick single taps.
- Segmented blends (`playSegmented`) normally play through one dedicated `<audio>` element (`seqAudio`), which is more reliable on iOS Safari and with the silent switch.
- When a family recording is part of the sequence, the clips are scheduled with Web Audio instead. They share one time base, `ctx.currentTime + 0.04s` (`SEQ_LEAD_S`), so the first clip isn't clipped while the iPad audio wakes up.

### 3.5 Handwriting font and worksheets

Files: `scripts/generate_precursive_font.py`, `app/worksheet.html` (markup), `app/src/worksheet.js` (logic), `app/worksheet.css` (styles).

- `UKPreCursive.ttf` (v9.1, 81 glyphs) is an original **unjoined pre-cursive** font that follows UK Reception conventions.
  - It is drawn with Hobby/METAFONT splines.
  - Metrics: `UPM = 1000`, `XH = 360`, `R = 25.0`, `SLANT = 0.045`, ascender `583`, descender `-250`, `hhea/OS2` `680 / -290`.
- `UKCursiveJoined.ttf` (133 glyphs, OpenType `calt` joins) is generated alongside it, for Year 1–2 joined writing later.
- Full typography spec: [docs/UKPreCursive_DESIGN.md](./UKPreCursive_DESIGN.md).
- Print rule: the 4 guide lines are solid `<i class="hw-guide">` rectangles, never CSS `linear-gradient` backgrounds. Apple Preview and the iPad PDF engine drop hard multi-stop gradients.

### 3.6 Privacy and deployment

- These folders are listed in `.gitignore` and are never committed or deployed:
  - `inputs/`: private reference materials and local source assets;
  - `.trash/`: archived backups;
  - `models/`: local ONNX and Whisper weights;
  - `dist/`: build output.
- **Privacy gate.** `scripts/build_dist.py` scans every text file in `dist/`. It fails the build if it finds school-identifying terms, teacher Loom links or personal references.
- **Release bundle.**
  - `scripts/build_dist.py` copies `app/` and `data/` (to `dist/data/`) and writes `dist/_headers`.
  - The source is split for maintenance, but the shipped files keep the pre-split layout, so first-visit speed is unchanged:
    - `app/src/views/*.js` are inlined into `dist/src/app.js`, so the browser loads `app.js` plus the same 5 shared modules as before;
    - `app/worksheet.css` and `app/src/worksheet.js` are inlined into `dist/worksheet.html`, which is byte-identical to the pre-split page;
    - `dist/sw.js` precaches exactly the files that ship.
  - `scripts/check_all.py --dist` runs the UI smoke test on `dist/` as well, so the bundle itself is tested.
  - `scripts/upload_cf_assets.py` uploads the bundle to Cloudflare Pages (`https://reception-phonics.pages.dev`).
- **Offline cache (`app/sw.js`).**
  - The app uses a cache-first service worker.
  - `CACHE_NAME` in `app/sw.js` is the only place the release version lives.
  - Cloudflare `_headers` set `sw.js` to `no-cache, no-store, must-revalidate`, and `audio/*` and `fonts/*` to `public, max-age=31536000, immutable`.

---

## 4. Related documents

- Operations and deployment: [docs/OPERATIONS_AND_DEPLOYMENT_SOP.md](./OPERATIONS_AND_DEPLOYMENT_SOP.md)
- Handwriting font spec: [docs/UKPreCursive_DESIGN.md](./UKPreCursive_DESIGN.md)
- Roadmap (Speak & Judge): [docs/FUTURE_SPEAK_AND_JUDGE_PLAN.md](./FUTURE_SPEAK_AND_JUDGE_PLAN.md)
- Guide for coding agents: [CLAUDE.md](../CLAUDE.md)
