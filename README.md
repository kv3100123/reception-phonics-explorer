---
title: "Reception Phonics Explorer — UK ULS"
abstract: "iPad-first phonics web app (PWA) and printable A4 UK pre-cursive worksheets for UK Reception, following Unlocking Letters and Sounds Phases 2–4, deployed on Cloudflare Pages. Covers how to use it, run it locally, check and deploy it, and where the detailed docs are."
date: 2026-11-29
keywords: [phonics, unlocking_letters_and_sounds, reception, ipad_pwa, precursive_font, mandarin_l1, cloudflare_pages]
status: "active"
live_url: "https://reception-phonics.pages.dev"
---

# Reception Phonics Explorer · UK ULS

Reception Phonics Explorer has two parts:
- an iPad-first phonics web app (PWA) for UK Reception;
- printable A4 handwriting worksheets.

It follows *Unlocking Letters and Sounds* Phases 2–4, with extra support for Mandarin-speaking learners: mouth-position diagrams and minimal pairs.

## Use it

- App: **https://reception-phonics.pages.dev**
- Worksheets: **https://reception-phonics.pages.dev/worksheet.html**
- On iPad, open the app in Safari and tap **Share → Add to Home Screen**. This gives you:
  - full-screen mode;
  - offline use;
  - microphone access for the Family Voice Studio, which needs HTTPS.
- Privacy: everything runs in the browser. Progress and family recordings stay on the device (`localStorage`, `IndexedDB`), and nothing is sent to a server.

## What it does

- Seven practice tabs (Sounds, Blend, Build, Ear, Aliens, Tricky, Write) and a 5-minute daily drill.
- No answer is shown before the child tries. Hints are counted separately, and a miss must be corrected before moving on.
- An item counts as mastered after 3 unassisted correct answers in a row. Missed items come back after 2 and 5 cards.
- Single sounds are real UK teacher recordings. Words use 7 neural voices, all at the same loudness.
- Handwriting uses an original UK pre-cursive font on 4-line guides, on screen and as A4 PDFs in `worksheets/`.

Details are in [docs/DESIGN_AND_ARCHITECTURE.md](docs/DESIGN_AND_ARCHITECTURE.md).

## Run it locally

```bash
python3 scripts/serve.py
```
- It serves http://localhost:8080 and prints a LAN address for the iPad.
- It needs only the Python standard library.

To fine-tune the font, curriculum, or audio (`scripts/generate_precursive_font.py`, `scripts/build_audio_uk.py`), install the optional build dependencies:

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

## Check and deploy

```bash
python3 scripts/check_all.py --dist
```
- This runs all tests and checks, then builds `dist/` with the privacy check.
- To deploy, follow SOP 6 in [docs/OPERATIONS_AND_DEPLOYMENT_SOP.md](docs/OPERATIONS_AND_DEPLOYMENT_SOP.md).

## Documentation

- Design and architecture: [docs/DESIGN_AND_ARCHITECTURE.md](docs/DESIGN_AND_ARCHITECTURE.md)
- Operations and deployment: [docs/OPERATIONS_AND_DEPLOYMENT_SOP.md](docs/OPERATIONS_AND_DEPLOYMENT_SOP.md)
- Handwriting font (`UKPreCursive.ttf` v9.1): [docs/UKPreCursive_DESIGN.md](docs/UKPreCursive_DESIGN.md)
- Roadmap (Speak & Judge): [docs/FUTURE_SPEAK_AND_JUDGE_PLAN.md](docs/FUTURE_SPEAK_AND_JUDGE_PLAN.md)
- Guide for coding agents: [CLAUDE.md](CLAUDE.md)

## License & Third-Party Assets

- **Code, documentation, and original fonts (`UKPreCursive.ttf`, `UKCursiveJoined.ttf`)**: [MIT License](LICENSE).
- **`app/audio/uk_human/`**: Real UK teacher phoneme recordings from [Buzzphonics](https://github.com/buzzphonics) (MIT License).
- **Neural voice word audio (`app/audio/bf_*`, `bm_*`, `us_*`, `au_*`)**: Pre-generated using Microsoft Edge TTS (`edge-tts`) for out-of-the-box convenience; subject to Microsoft's terms of use and can be regenerated locally via `scripts/build_audio_uk.py`.
