---
title: "Future Reference Plan: Say & Check (Speak, Record & Judge Phoneme Mode)"
abstract: "Deferred technical blueprint (Task T15, On Hold) for an offline in-browser WebAudio Articulatory-Acoustic & Spectral Envelope Phoneme Judge (app/src/judge.js) with zero heavy model overhead (<5 ms CPU), anti-'uh' schwa detection, child-pitch-warped Mel envelope matching, and optional local HTTPS serving for iPad Safari getUserMedia."
date: 2026-11-15
keywords: [speak_and_judge, webaudio_dsp, anti_schwa, child_pitch_normalization, deferred_plan, t15]
status: "draft"
---

# Implementation Plan (ON HOLD / Future Reference): "Say & Check" (Speak, Record & Judge Mode)

> [!NOTE]
> Preserved for future implementation (`Task T15`). Held per owner instruction on 2026-11-15 so we first build and verify the studio-standard multi-voice synthetic letter sounds (`Task T16`).

## 1. Feasibility & Computational Resource Investigation

**Yes, it is 100% possible — and requires almost ZERO computational resources (`< 5 ms` per recording, `0 MB` extra model downloads, `< 1%` CPU) when engineered with Articulatory-Acoustic DSP rather than heavy speech-to-text models.**

| Approach | Compute & RAM Cost | Accuracy on Isolated Phonics Letters (`s`, `p`, `t`, `b`, `sh`, `a`) | Works Offline in Browser? | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Option A: In-Browser Acoustic & Spectral Envelope Judge (WebAudio DSP)** | **`< 5 ms` CPU, `0 MB` model, `0` battery drain** | **High** — directly measures pure-sound rules (no trailing `"uh"` schwa, bouncy vs. stretchy duration, voicing buzz, sibilance/frication, and pitch-normalized spectral match against our verified UK phoneme audio) | **Yes (100% in JS)** | **Recommended Core Engine** |
| **Option B: Heavy Speech-to-Text (Whisper / Web Speech API)** | `300–1500 MB` RAM, high CPU/GPU | **Poor on single letters** — Whisper is trained on whole words/sentences; its VAD drops short puffs (`p, t, k`) as noise or hallucinates words (`"Thank you"`, `"So"`) | No | **Do NOT use for isolated letters** |
| **Option C: Hybrid (Option A in-browser for all 49 GPCs + Optional M4 Pro Server Endpoint for Whole Words)** | `< 5 ms` on iPad/Mac browser; optional `< 40 ms` on Apple M4 Pro (48 GB RAM) | **High for both letters & words** | Yes (graceful fallback) | **Optional Extension** |

> [!WARNING]
> **iPad Safari Microphone Security Requirement (`HTTPS` vs `HTTP`)**:
> On iPad Safari over Wi-Fi (`http://192.168.1.203:8080`), iOS blocks `navigator.mediaDevices.getUserMedia` over plain `http://` LAN addresses unless served over **`https://`** (e.g. `scripts/serve.py --https`). On MacBook `http://localhost:8080`, `getUserMedia` works immediately.

## 2. How the "Say & Check" Judge Works (`app/src/judge.js`)
1. **Voice Activity & Signal Check**: Silence trimmer + RMS floor check (`peak < 0.015` -> *"Speak a little louder"*).
2. **Anti-`"Uh"` Schwa Detector (Consonants)**: Inspects second half (`H2`) in $420\text{–}880\text{ Hz}$; catches `"p-uh"`, `"b-uh"`, `"s-uh"`.
3. **Manner of Articulation (Bouncy vs. Stretchy)**: Compact burst duration vs. sustained phonation (`>= 0.22s`).
4. **Voicing & Child-Pitch-Normalized Spectral Match**: Checks voicebar (`100–420 Hz`), high-frequency frication (`> 1400 Hz`), and frequency-warped 12-band Mel envelope similarity against reference `/audio/<voice>/phonemes/<gpc>.mp3` + always plays side-by-side `👧 You -> 🇬🇧 UK Teacher` comparison.
