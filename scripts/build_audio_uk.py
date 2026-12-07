#!/usr/bin/env python3
"""
Pre-render multi-voice British English (en-GB) MP3 audio assets using a hybrid pipeline:
  - Microsoft Edge Neural British voices (en-GB Sonia, Maisie, Ryan, Thomas) for
    all non-homograph real words & CEWs (authentic UK stress, e.g. 'one'=/wʌn/)
    PLUS clean boundary-extracted voiceless fricatives & stop bursts (zero 'uh' schwa).
  - Kokoro-82M ONNX (is_phonemes=True) for homographs ('bow', 'wind'), all 61
    orthotactic alien words, voiced continuant triples, and British vowel nuclei.
Stores 96kbps mono MP3s inside app/audio/<voice>/.

Usage:
  .venv/bin/python scripts/build_audio_uk.py
  .venv/bin/python scripts/build_audio_uk.py --voices bf_emma,bm_george --limit 20
"""

from __future__ import annotations

import argparse
import asyncio
import json
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import edge_tts
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

from normalize_audio_loudness import write_normalized_mp3

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
AUDIO_DIR = ROOT / "app" / "audio"
MODEL_ONNX = ROOT / "models" / "kokoro-v1.0.onnx"
MODEL_VOICES = ROOT / "models" / "voices-v1.0.bin"

# Voice registry: the single place voices are defined. build_manifest() publishes it (minus the
# kokoro_* synthesis keys) to app/audio/manifest.json, which the other scripts and the tests read;
# a unit test checks app/src/audio.js and the app/index.html voice picker against that manifest.
# Order matters: it is the Auto-Mix rotation order (audio.js GLOBAL_VOICES).
VOICE_REGISTRY: list[dict[str, Any]] = [
    {"id": "uk_human", "label": "UK Teacher (Real Human Voice)", "region": "UK", "edge_voice": "buzzphonics-human", "phonemes_only": True, "word_fallback": "bf_emma"},
    {"id": "bf_emma", "label": "UK Voice 1 (Female · Sonia)", "region": "UK", "edge_voice": "en-GB-SoniaNeural", "kokoro_voice": "bf_emma"},
    {"id": "bf_alice", "label": "UK Voice 2 (Female · Maisie)", "region": "UK", "edge_voice": "en-GB-MaisieNeural", "kokoro_voice": "bf_alice"},
    {"id": "bm_george", "label": "UK Voice 3 (Male · Ryan)", "region": "UK", "edge_voice": "en-GB-RyanNeural", "kokoro_voice": "bm_george"},
    {"id": "bm_daniel", "label": "UK Voice 4 (Male · Thomas)", "region": "UK", "edge_voice": "en-GB-ThomasNeural", "kokoro_voice": "bm_daniel"},
    {"id": "us_jenny", "label": "US Voice 1 (American Female · Jenny)", "region": "US", "edge_voice": "en-US-JennyNeural", "kokoro_voice": "af_heart", "kokoro_lang": "en-us"},
    {"id": "us_guy", "label": "US Voice 2 (American Male · Guy)", "region": "US", "edge_voice": "en-US-GuyNeural", "kokoro_voice": "am_adam", "kokoro_lang": "en-us"},
    {"id": "au_natasha", "label": "AU Voice (Australian · Natasha)", "region": "AU", "edge_voice": "en-AU-NatashaNeural", "kokoro_voice": "bf_isabella"},
]
DEFAULT_VOICES = [v["id"] for v in VOICE_REGISTRY]
NEURAL_VOICES = [v["id"] for v in VOICE_REGISTRY if not v.get("phonemes_only")]
EDGE_VOICE_MAP = {v["id"]: v["edge_voice"] for v in VOICE_REGISTRY if not v.get("phonemes_only")}
KOKORO_VOICE_MAP = {v["id"]: v["kokoro_voice"] for v in VOICE_REGISTRY if "kokoro_voice" in v}
KOKORO_LANG_MAP = {v["id"]: v["kokoro_lang"] for v in VOICE_REGISTRY if "kokoro_lang" in v}

BUZZPHONICS_DIR = ROOT / "models" / "buzzphonics"
BUZZPHONICS_HP_DIR = ROOT / "models" / "buzzphonics_hp"
BUZZPHONICS_BASE_URL = "https://raw.githubusercontent.com/hellodeborahuk/buzzphonics/main/public/sounds/"

# Maps every ULS Reception phoneme (+ variants) to its verified MIT-licensed UK human recording
BUZZPHONICS_MAP = {
    "s": "s", "ss": "s",
    "a": "a", "t": "t", "p": "p", "i": "i", "n": "n", "m": "m", "d": "d", "g": "g", "o": "o",
    "c": "c", "k": "c", "ck": "c",
    "e": "e", "u": "u", "r": "r", "h": "h", "b": "b",
    "f": "f", "ff": "f", "l": "l", "ll": "l",
    "j": "j", "v": "v", "w": "w", "x": "x", "y": "y",
    "z": "z", "zz": "z", "qu": "qu",
    "ch": "ch", "sh": "sh",
    "th": "th", "th_unvoiced": "th",
    "ng": "ng", "ai": "ai", "ee": "ee", "igh": "igh", "oa": "oa",
    "oo": "ooo", "oo_long": "ooo", "oo_short": "oo",
    "ar": "ar", "or": "or", "ur": "ur", "ow": "ow", "oi": "oi",
    "ear": "ear", "air": "air", "ure": "ure", "er": "er",
}

# Buzzphonics human stems that are naturally clean (zero FFT hollowing!) vs stems needing post-release tail taper
BUZZPHONICS_CLEAN_STEMS = {
    "a", "e", "i", "o", "u", "oo", "ooo", "ai", "ee", "igh", "oa", "ar", "or", "ur",
    "ow", "oi", "ear", "air", "ure", "er",
    "s", "sh", "f", "th", "m", "n", "ng", "l", "v", "z", "t", "h", "ch", "x", "qu", "y", "r",
}
BUZZPHONICS_TAPER_MS = {
    "b": (88.0, 95.0),
    "d": (88.0, 95.0),
    "g": (88.0, 95.0),
    "j": (128.0, 95.0),
    "p": (95.0, 95.0),
    "c": (88.0, 95.0),
    "w": (125.0, 95.0),
}

# Neural 4-Family Articulatory-Anchored carrier specs for all 7 Edge-TTS voices:
# (mode, carrier_word, extra_param)
SYNTH_PHONEME_SPECS: dict[str, tuple[str, str, float]] = {
    # Family A: Unvoiced fricatives (sustained via PSOLA to ~0.44s)
    "s": ("voiceless_coda", "hiss", 0.46),
    "ss": ("voiceless_coda", "hiss", 0.46),
    "sh": ("voiceless_coda", "shush", 0.46),
    "f": ("voiceless_onset", "fan", 0.42),
    "ff": ("voiceless_onset", "fan", 0.42),
    "th": ("voiceless_onset", "thin", 0.42),
    "th_unvoiced": ("voiceless_onset", "thin", 0.42),
    # Family B: Nasals, lateral, voiced fricatives & /r/
    "m": ("sonorant_coda", "hum", 0.46),
    "n": ("sonorant_coda", "sun", 0.46),
    "ng": ("sonorant_coda", "sing", 0.46),
    "l": ("sonorant_coda", "hill", 0.44),
    "ll": ("sonorant_coda", "hill", 0.44),
    "v": ("sonorant_coda", "have", 0.42),
    "z": ("sonorant_coda", "buzz", 0.44),
    "zz": ("sonorant_coda", "buzz", 0.44),
    "th_voiced": ("sonorant_coda", "breathe", 0.42),
    "r": ("voiced_onset", "red", 112.0),
    # Family C: Unvoiced stops, affricate, cluster, glottal
    "p": ("voiceless_stop", "cup", 0.21),
    "t": ("voiceless_stop", "sat", 0.21),
    "c": ("voiceless_stop", "kick", 0.22),
    "k": ("voiceless_stop", "kick", 0.22),
    "ck": ("voiceless_stop", "kick", 0.22),
    "ch": ("voiceless_stop", "rich", 0.25),
    "x": ("voiceless_stop", "box", 0.28),
    "h": ("initial_h", "hat", 0.24),
    # Family D: Voiced stops, voiced affricate & semivowel glides
    "b": ("onset_stop", "ba", 52.0),
    "d": ("onset_stop", "da", 52.0),
    "g": ("onset_stop", "ga", 52.0),
    "j": ("onset_affricate", "jam", 76.0),
    "w": ("voiced_onset", "woo", 110.0),
    "y": ("voiced_onset", "ye", 110.0),
    "qu": ("qu_blend", "woo", 110.0),
    # Family E: Long vowels, diphthongs & r-controlled (Edge -18% slow clear articulation, ZERO PSOLA)
    "ai": ("open_h", "hay", 0.44),
    "ee": ("open_raw", "ee", 0.44),
    "igh": ("open_raw", "eye", 0.44),
    "oa": ("open_raw", "oh", 0.44),
    "oo": ("open_h", "who", 0.44),
    "oo_long": ("open_h", "who", 0.44),
    "ar": ("open_raw", "are", 0.44),
    "or": ("open_raw", "or", 0.44),
    "ur": ("open_h", "her", 0.42),
    "ow": ("open_h", "how", 0.44),
    "oi": ("open_h", "hoy", 0.44),
    "ear": ("open_raw", "ear", 0.44),
    "air": ("open_raw", "air", 0.44),
    "ure": ("open_ure", "pure", 0.44),
    # Family F: Short lax vowels & schwa (brisk natural duration 0.22-0.28s)
    "a": ("initial_vowel", "at", 0.25),
    "e": ("initial_vowel", "ebb", 0.24),
    "i": ("initial_vowel", "it", 0.23),
    "o": ("initial_vowel", "odd", 0.24),
    "u": ("initial_vowel", "up", 0.24),
    "oo_short": ("medial_vowel", "hood", 0.23),
    "er": ("open_raw", "uh", 0.34),
}


# Words synthesised from their IPA with Kokoro instead of Edge-TTS text:
#   bow, wind  — homographs (IPA picks the phonics reading)
#   van, wan   — Ear-game v/w pair: Edge UK voices read "wan" ~2x longer than "van" (a length
#                cue that gives the answer away), so BOTH words come from the same engine
#   mog        — Edge UK voices read it as letters ("M-O-G")
# (audit 2026-11-28, docs/APP_AND_SOUND_AUDIT_2026-11-28.md)
FORCE_IPA_REAL = {"bow", "wind", "van", "wan", "mog"}

# Per-voice fixes: (voice, rel path) -> job fields to override.
#   bm_daniel cew/are — Edge "Thomas" says a clipped 0.16 s weak-form "uh"; use the full /ɑː/.
#   bm_daniel pig/pick — Edge "Thomas" devoices final /g/ in "pig" ("pick"); fix BOTH with natural-speed Kokoro.
#   bf_alice minimal-pair voiced stops & /r/ cluster — Edge "Maisie" devoices final /d, g/
#     ("pig"->"pick", "kid"->"kit", "bag"->"back", "led"->"let") and drops /r/ in "frog"->"fog".
#     Fix BOTH sides of each affected pair at natural speed (1.00) so duration & naturalness match.
# Per-voice Edge-TTS speaking rate for words / tricky words (default "-6%"). The Edge "Thomas"
# voice (bm_daniel) is much faster than the others: at -6% his short words lasted ~0.2 s
# ("be", "he", "ear", "kick"), ~40 % shorter than the other voices.
EDGE_RATE_OVERRIDES: dict[str, str] = {"bm_daniel": "-22%"}

VOICE_JOB_OVERRIDES: dict[tuple[str, str], dict[str, Any]] = {
    ("bm_daniel", "cew/are.mp3"): {"engine": "kokoro", "text": "ˈɑː", "is_phonemes": True, "speed": 0.90},
    ("bm_daniel", "words/pig.mp3"): {"engine": "kokoro", "text": "pˈɪɡ", "is_phonemes": True, "speed": 1.00},
    ("bm_daniel", "words/pick.mp3"): {"engine": "kokoro", "text": "pˈɪk", "is_phonemes": True, "speed": 1.00},
    ("bf_alice", "words/pig.mp3"): {"engine": "kokoro", "text": "pˈɪɡ", "is_phonemes": True, "speed": 1.00},
    ("bf_alice", "words/pick.mp3"): {"engine": "kokoro", "text": "pˈɪk", "is_phonemes": True, "speed": 1.00},
    ("bf_alice", "words/kid.mp3"): {"engine": "kokoro", "text": "kˈɪd", "is_phonemes": True, "speed": 1.00},
    ("bf_alice", "words/kit.mp3"): {"engine": "kokoro", "text": "kˈɪt", "is_phonemes": True, "speed": 1.00},
    ("bf_alice", "words/bag.mp3"): {"engine": "kokoro", "text": "bˈaɡ", "is_phonemes": True, "speed": 1.00},
    ("bf_alice", "words/bad.mp3"): {"engine": "kokoro", "text": "bˈad", "is_phonemes": True, "speed": 1.00},
    ("bf_alice", "words/frog.mp3"): {"engine": "kokoro", "text": "fɹˈɒɡ", "is_phonemes": True, "speed": 1.00},
    ("bf_alice", "words/fog.mp3"): {"engine": "kokoro", "text": "fˈɒɡ", "is_phonemes": True, "speed": 1.00},
    ("bf_alice", "words/led.mp3"): {"engine": "kokoro", "text": "lˈɛd", "is_phonemes": True, "speed": 1.00},
    ("bf_alice", "words/red.mp3"): {"engine": "kokoro", "text": "ɹˈɛd", "is_phonemes": True, "speed": 1.00},
}

# Carrier words in Edge-TTS for pure zero-schwa stop bursts and voiceless fricatives
STOP_CARRIERS = {
    "t": "sat",
    "p": "cup",
    "c": "kick",
    "k": "kick",
    "ck": "kick",
    "b": "cub",
    "d": "bad",
    "g": "bag",
    "ch": "rich",
    "j": "badge",
    "x": "box",
}

FRICATIVE_CARRIERS = {
    "s": "bus",
    "ss": "bus",
    "f": "puff",
    "ff": "puff",
    "sh": "fish",
    "th": "tooth",
    "th_unvoiced": "tooth",
}

KOKORO_SUSTAINED_OR_VOWEL = {
    "a": ("ˈa", 0.28),
    "i": ("ˈɪ", 0.28),
    "o": ("ˈɒ", 0.28),
    "e": ("ˈɛ", 0.28),
    "u": ("ˈʌ", 0.28),
    "oo_short": ("ˈʊ", 0.28),
    "m": ("mmm", 0.42),
    "n": ("nnn", 0.42),
    "ng": ("ŋŋŋ", 0.40),
    "l": ("lll", 0.42),
    "ll": ("lll", 0.42),
    "r": ("ɹɹɹ", 0.40),
    "v": ("vvv", 0.42),
    "z": ("zzz", 0.42),
    "zz": ("zzz", 0.42),
    "th_voiced": ("ððð", 0.36),
    "w": ("www", 0.36),
    "y": ("jjj", 0.36),
    "ai": ("ˈeɪ", 0.48),
    "ee": ("ˈiː", 0.46),
    "igh": ("ˈaɪ", 0.48),
    "oa": ("ˈəʊ", 0.48),
    "oo": ("ˈuː", 0.46),
    "oo_long": ("ˈuː", 0.46),
    "ar": ("ˈɑː", 0.46),
    "or": ("ˈɔː", 0.46),
    "ur": ("ˈɜː", 0.46),
    "ow": ("ˈaʊ", 0.48),
    "oi": ("ˈɔɪ", 0.48),
    "ear": ("ˈiə", 0.48),
    "air": ("ˈeə", 0.48),
    "ure": ("ˈʊə", 0.48),
    "er": ("ˈə", 0.36),
}


def fft_band_scale(audio: np.ndarray, sr: int, bands: list[tuple[float, float, float]]) -> np.ndarray:
    """Scale specified frequency bands smoothly in the RFFT domain."""
    if audio.size == 0:
        return audio
    spec = np.fft.rfft(audio)
    freqs = np.fft.rfftfreq(len(audio), 1.0 / sr)
    gain = np.ones_like(freqs, dtype=np.float32)
    for f_lo, f_hi, scale in bands:
        mask = (freqs >= f_lo) & (freqs <= f_hi)
        gain[mask] *= scale
    if len(gain) > 10:
        kernel = np.hanning(7)
        kernel /= kernel.sum()
        gain = np.convolve(gain, kernel, mode="same")
    return np.fft.irfft(spec * gain, n=len(audio)).astype(np.float32)


def time_taper_buzzphonics(stem: str, utt: np.ndarray, sr: int) -> np.ndarray:
    """
    Preserve genuine clean human UK teacher recordings UN-NOTCHED, while cleanly tapering
    trailing 'uh' tails ONLY after the consonant burst/locus on the 7 stop/glide stems.
    """
    if stem in BUZZPHONICS_CLEAN_STEMS:
        if stem == "r" and len(utt) > int(0.50 * sr):
            out = utt[: int(0.50 * sr)].copy()
            fo = int(0.08 * sr)
            out[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)
            return out
        return utt

    if stem in BUZZPHONICS_TAPER_MS:
        hold_ms, fade_ms = BUZZPHONICS_TAPER_MS[stem]
        nz = np.where(np.abs(utt) > max(0.004, float(np.max(np.abs(utt))) * 0.08))[0]
        s0 = int(nz[0]) if nz.size else 0
        hold = min(len(utt), s0 + int(hold_ms * sr / 1000.0))
        fade = min(len(utt) - hold, int(fade_ms * sr / 1000.0))
        if fade < 8:
            return utt
        head = utt[:hold].copy()
        tail = utt[hold : hold + fade].copy()
        # Gently attenuate open-jaw vocalic band ONLY inside the fading tail, never touching release!
        tail = fft_band_scale(tail, sr, [(410.0, 880.0, 0.25)])
        tail *= 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, fade, dtype=np.float32)))
        return np.concatenate([head, tail]).astype(np.float32)
    return utt


def shape_clean_th_voiced(v_raw: np.ndarray, th_raw: np.ndarray, sr: int) -> np.ndarray:
    """Combine human UK voicebar (<360Hz from 'v') with human UK dental frication (>750Hz from 'th') for pure /ð/."""
    target_len = min(len(v_raw), len(th_raw), int(0.45 * sr))
    vb = fft_band_scale(v_raw[:target_len].copy(), sr, [(370.0, 12000.0, 0.0)])
    fric = fft_band_scale(th_raw[:target_len].copy(), sr, [(0.0, 740.0, 0.0)])
    vb_pk = float(np.max(np.abs(vb))) + 1e-9
    fr_pk = float(np.max(np.abs(fric))) + 1e-9
    return (0.58 * (vb / vb_pk) + 0.42 * (fric / fr_pk)).astype(np.float32)


def psola_extend(seg: np.ndarray, sr: int, target_dur_s: float) -> np.ndarray:
    """
    Smoothly extend a steady-state phoneme core to target_dur_s using normalized
    autocorrelation pitch/phase alignment + raised-cosine OLA (zero loop click).
    """
    target_len = int(target_dur_s * sr)
    if len(seg) >= target_len or len(seg) < int(0.035 * sr):
        return seg
    m0, m1 = int(len(seg) * 0.16), int(len(seg) * 0.86)
    core = seg[m0:m1]
    suffix = seg[m1:]
    if len(core) < int(0.028 * sr):
        core = seg
        suffix = np.zeros(0, dtype=np.float32)
    cf = min(int(0.015 * sr), max(8, len(core) // 3))
    out = seg[:m1].copy().astype(np.float32)
    max_iters = 40
    it = 0
    while len(out) + len(suffix) < target_len and it < max_iters:
        it += 1
        tail = out[-cf:]
        best_off, best_c = 0, -1e18
        search_lim = min(int(0.012 * sr), max(1, len(core) - cf - 1))
        for off in range(0, search_lim, 2):
            cand = core[off : off + cf]
            c = float(np.dot(tail, cand)) / (float(np.linalg.norm(cand)) + 1e-9)
            if c > best_c:
                best_c, best_off = c, off
        ga = core[best_off:]
        fo = 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, cf, dtype=np.float32)))
        out[-cf:] = out[-cf:] * fo + ga[:cf] * (1.0 - fo)
        out = np.concatenate([out, ga[cf:]])
    out = np.concatenate([out[: max(0, target_len - len(suffix))], suffix])
    return out[:target_len].astype(np.float32)


def trim_and_normalize(
    samples: np.ndarray,
    sr: int,
    threshold_db: float = -42.0,
    max_duration_s: float | None = None,
    pad_ms: int = 24,
    pad_end_ms: int | None = None,
    target_peak: float = 0.88,
    target_rms: float | None = None,
    fade_out_ms: int = 26,
) -> np.ndarray:
    """Trim leading/trailing silence, keep natural tail decay (pad_end_ms), apply smooth fade & normalize."""
    if samples.size == 0:
        return samples
    audio = samples.astype(np.float32)
    peak = float(np.max(np.abs(audio)))
    if peak < 1e-6:
        return audio

    thresh = peak * (10.0 ** (threshold_db / 20.0))
    active = np.where(np.abs(audio) >= thresh)[0]
    if active.size > 0:
        pad_start = int(sr * pad_ms / 1000.0)
        pad_end = int(sr * (pad_end_ms if pad_end_ms is not None else pad_ms) / 1000.0)
        start = max(0, int(active[0]) - pad_start)
        end = int(active[-1]) + pad_end
        if end <= len(audio):
            audio = audio[start:end]
        else:
            # Preserve all natural room decay to the end of the synth buffer, then append clean silence
            extra = np.zeros(end - len(audio), dtype=np.float32)
            audio = np.concatenate([audio[start:], extra])

    if max_duration_s is not None:
        max_len = int(sr * max_duration_s)
        if len(audio) > max_len:
            audio = audio[:max_len]

    fade_in = min(int(sr * 0.010), len(audio) // 4)
    fade_out = min(int(sr * (fade_out_ms / 1000.0)), max(2, len(audio) // 3))
    if fade_in > 1:
        audio[:fade_in] *= np.linspace(0.0, 1.0, fade_in, dtype=np.float32)
    if fade_out > 1:
        audio[-fade_out:] *= np.linspace(1.0, 0.0, fade_out, dtype=np.float32)

    if target_rms is not None:
        cur_rms = float(np.sqrt(np.mean(audio**2)))
        if cur_rms > 1e-6:
            scale = target_rms / cur_rms
            # Prevent clipping peaks while balancing perceptual loudness
            new_peak = float(np.max(np.abs(audio))) * scale
            if new_peak > target_peak:
                scale = target_peak / (float(np.max(np.abs(audio))) + 1e-9)
            audio = audio * scale
    else:
        new_peak = float(np.max(np.abs(audio)))
        if new_peak > 1e-6:
            audio = audio * (target_peak / new_peak)
    return audio.astype(np.float32)


def _voiced_f1_curve(a: np.ndarray, sr: int, f_lo: float = 140.0, f_hi: float = 1100.0) -> tuple[np.ndarray, np.ndarray, int]:
    """Compute low vocalic energy & total energy per 4ms hop over 16ms Hann windows."""
    win, hop = int(0.016 * sr), int(0.004 * sr)
    n = max(1, (len(a) - win) // hop)
    lo_e = np.zeros(n, dtype=np.float64)
    tot_e = np.zeros(n, dtype=np.float64)
    hann = np.hanning(win)
    freqs = np.fft.rfftfreq(win, 1.0 / sr)
    mask = (freqs >= f_lo) & (freqs <= f_hi)
    for idx in range(n):
        seg = a[idx * hop : idx * hop + win] * hann
        mag = np.abs(np.fft.rfft(seg)) ** 2
        tot_e[idx] = float(np.sum(mag)) + 1e-12
        lo_e[idx] = float(np.sum(mag[mask]))
    return lo_e, tot_e, hop


def extract_synth_phoneme(
    pkey: str,
    mode: str,
    pcm: np.ndarray,
    sr: int,
    extra: float,
    qu_k_pcm: np.ndarray | None = None,
) -> np.ndarray:
    """
    4-Family Articulatory-Anchored Extractor producing crystal-clear, speaker-matched
    synthetic phonemes from carrier words across all 7 regional Edge-TTS voices.
    """
    nz = np.where(np.abs(pcm) > 0.001)[0]
    a = pcm[nz[0] : nz[-1] + 1] if nz.size else pcm

    if mode == "voiceless_coda":
        lo_e, tot_e, hop = _voiced_f1_curve(a, sr, 80.0, 950.0)
        lo_r = lo_e / tot_e
        v_idx = np.where((lo_r > 0.14) & (np.arange(len(lo_r)) < len(lo_r) - 5))[0]
        cut = (int(v_idx[-1]) + 4) * hop if v_idx.size else int(len(a) * 0.55)
        hp_hz = 480.0 if pkey == "sh" else 220.0
        coda = fft_band_scale(a[min(cut, max(0, len(a) - int(0.05 * sr))) :].copy(), sr, [(0.0, hp_hz, 0.0)])
        return psola_extend(coda, sr, extra)

    if mode == "voiceless_onset":
        nz_on = np.where(np.abs(pcm) > 0.0004)[0]
        a_on = pcm[nz_on[0] : nz_on[-1] + 1] if nz_on.size else pcm
        lo_e, tot_e, hop = _voiced_f1_curve(a_on, sr, 150.0, 1000.0)
        ratios = lo_e / tot_e
        mx = float(np.max(lo_e)) + 1e-12
        v_idx = np.where((lo_e > mx * 0.08) & (ratios > 0.14))[0]
        cut = max(int(0.05 * sr), (int(v_idx[0]) - 2) * hop) if v_idx.size else int(0.11 * sr)
        onset = fft_band_scale(a_on[:cut].copy(), sr, [(0.0, 200.0, 0.0)])
        return psola_extend(onset, sr, extra)

    if mode == "sonorant_coda":
        lo_e, _, hop = _voiced_f1_curve(a, sr, 400.0, 2400.0)
        mx = float(np.max(lo_e)) + 1e-12
        active = np.where((lo_e >= mx * 0.14) & (np.arange(len(lo_e)) < int(len(lo_e) * 0.78)))[0]
        cut = (int(active[-1]) + 7) * hop if active.size else int(len(a) * 0.58)
        coda = a[min(cut, max(0, len(a) - int(0.07 * sr))) :].copy()
        s_rms = float(np.sqrt(np.mean(coda**2))) + 1e-9
        lim = s_rms * 3.8
        coda = (lim * np.tanh(coda / lim)).astype(np.float32)
        return psola_extend(coda, sr, extra)

    if mode == "voiceless_stop":
        win, hop = int(0.010 * sr), int(0.004 * sr)
        rms = np.array([float(np.sqrt(np.mean(a[i : i + win] ** 2))) for i in range(0, max(1, len(a) - win), hop)])
        if rms.size > 6:
            lo_i = int(len(rms) * 0.35)
            hi_i = max(lo_i + 2, int(len(rms) * 0.85))
            gap = lo_i + int(np.argmin(rms[lo_i:hi_i]))
            rel = gap
            floor = max(0.0025, float(rms[gap]) * 2.8)
            while rel < len(rms) - 1 and rms[rel] <= floor:
                rel += 1
            burst = a[max(0, rel * hop - int(0.004 * sr)) :]
        else:
            burst = a
        # Strip sub-180Hz vocalic rumble / pop thump from unvoiced stop bursts (c/k/p/t/ch/x)
        burst = fft_band_scale(burst, sr, [(0.0, 180.0, 0.0)])
        # Gently soft-limit extreme 1ms transient spikes so burst tail loudness remains clear
        b_rms = float(np.sqrt(np.mean(burst**2))) + 1e-9
        lim = b_rms * 3.6
        burst = (lim * np.tanh(burst / lim)).astype(np.float32)
        return burst

    if mode == "initial_h":
        lo_e, tot_e, hop = _voiced_f1_curve(a, sr, 150.0, 1000.0)
        ratios = lo_e / tot_e
        mx = float(np.max(lo_e)) + 1e-12
        v_idx = np.where((lo_e > mx * 0.14) & (ratios > 0.20))[0]
        cut = max(int(0.06 * sr), (int(v_idx[0]) - 2) * hop) if v_idx.size else int(0.10 * sr)
        h_seg = fft_band_scale(a[:cut].copy(), sr, [(0.0, 160.0, 0.0)])
        return psola_extend(h_seg, sr, extra)

    if mode in {"onset_stop", "onset_affricate"}:
        win = int(0.006 * sr)
        env = np.array([float(np.max(np.abs(a[i : i + win]))) for i in range(0, min(max(1, len(a) - win), int(0.20 * sr)), 48)])
        pk = float(np.max(env)) if env.size else 0.0
        burst_idx = int(np.where(env >= pk * 0.24)[0][0]) * 48 if (env.size and pk > 0) else 0
        start = max(0, burst_idx - (int(0.025 * sr) if mode == "onset_affricate" else int(0.006 * sr)))
        hold = min(len(a), burst_idx + int(extra * sr / 1000.0))
        fade = min(len(a) - hold, int(0.090 * sr))
        seg = a[start : hold + fade].copy()
        t_start = max(1, hold - start)
        if len(seg) > t_start + 2:
            seg[t_start:] *= 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, len(seg) - t_start, dtype=np.float32)))
        return seg

    if mode == "voiced_onset":
        # Natural slow-articulated (-18%) CV glide/continuant onset + long cosine fade (no PSOLA sawtooth!)
        keep_n = min(len(a), int((extra + 75.0) * sr / 1000.0))
        seg = a[:keep_n].copy()
        fo = min(int(0.070 * sr), len(seg) // 2)
        if fo > 2:
            seg[-fo:] *= 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, fo, dtype=np.float32)))
        return seg

    if mode == "qu_blend":
        k_part = extract_synth_phoneme("k", "voiceless_stop", qu_k_pcm if qu_k_pcm is not None else a, sr, 0.11)[: int(0.085 * sr)]
        w_part = extract_synth_phoneme("w", "voiced_onset", a, sr, 105.0)
        k_n = k_part / (float(np.max(np.abs(k_part))) + 1e-9) * 0.72
        w_n = w_part / (float(np.max(np.abs(w_part))) + 1e-9) * 0.85
        return np.concatenate([k_n, w_n]).astype(np.float32)

    if mode in {"open_h", "open_post_f", "open_ure"}:
        lo_e, tot_e, hop = _voiced_f1_curve(a, sr, 150.0, 1100.0)
        ratios = lo_e / tot_e
        mx = float(np.max(lo_e)) + 1e-12
        v_idx = np.where((lo_e > mx * 0.22) & (ratios > 0.25))[0]
        if mode == "open_ure":
            s_idx = int(v_idx[0]) * hop if v_idx.size else int(0.06 * sr)
        else:
            s_idx = (int(v_idx[0]) * hop + int(0.012 * sr)) if v_idx.size else int(0.05 * sr)
        seg = a[min(s_idx, max(0, len(a) - int(0.18 * sr))) :].copy()
        fi = min(int(0.015 * sr), len(seg) // 6)
        if fi > 2:
            seg[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)
        return psola_extend(seg, sr, 0.28) if len(seg) < int(0.24 * sr) else seg

    if mode == "open_raw":
        seg = a.copy()
        fi = min(int(0.018 * sr), len(seg) // 6)
        if fi > 2:
            seg[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)
        seg = seg[: int(max(extra + 0.12, 0.54) * sr)]
        return psola_extend(seg, sr, 0.28) if len(seg) < int(0.24 * sr) else seg

    if mode == "initial_vowel":
        lo_e, _, hop = _voiced_f1_curve(a, sr, 120.0, 1200.0)
        mx = float(np.max(lo_e)) + 1e-12
        pk = int(np.argmax(lo_e))
        after = np.where(lo_e[pk:] < mx * 0.22)[0]
        e_f = (pk + int(after[0]) - 2) if after.size else int(len(lo_e) * 0.65)
        s_idx = int(np.where(lo_e > mx * 0.10)[0][0]) * hop if np.any(lo_e > mx * 0.10) else 0
        v_core = a[s_idx : max(s_idx + int(0.11 * sr), e_f * hop)]
        return v_core if len(v_core) >= int(0.20 * sr) else psola_extend(v_core, sr, extra)

    if mode == "medial_vowel":
        lo_e, _, hop = _voiced_f1_curve(a, sr, 150.0, 1100.0)
        mx = float(np.max(lo_e)) + 1e-12
        pk = int(np.argmax(lo_e))
        before = np.where(lo_e[:pk] < mx * 0.22)[0]
        s_f = int(before[-1]) + 2 if before.size else int(pk * 0.45)
        after = np.where(lo_e[pk:] < mx * 0.22)[0]
        e_f = (pk + int(after[0]) - 2) if after.size else min(len(lo_e) - 1, pk + 12)
        v_core = a[s_f * hop : max((s_f + 12) * hop, e_f * hop)]
        return v_core if len(v_core) >= int(0.20 * sr) else psola_extend(v_core, sr, extra)

    return a


async def synthesize_edge_pcm(text: str, edge_voice: str, rate: str = "-6%") -> tuple[np.ndarray, int]:
    """Fetch Edge-TTS UK speech and decode cleanly to 24kHz mono float32 PCM."""
    last_err: Exception | None = None
    for attempt in range(3):
        try:
            comm = edge_tts.Communicate(text, edge_voice, rate=rate)
            with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as m, tempfile.NamedTemporaryFile(
                suffix=".wav", delete=False
            ) as w:
                mp3_p, wav_p = Path(m.name), Path(w.name)
            try:
                await comm.save(str(mp3_p))
                subprocess.run(
                    [
                        "ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3_p),
                        "-af", "highpass=f=85", "-ar", "24000", "-ac", "1", str(wav_p),
                    ],
                    check=True,
                )
                data, sr = sf.read(str(wav_p), dtype="float32")
                return data, int(sr)
            finally:
                mp3_p.unlink(missing_ok=True)
                wav_p.unlink(missing_ok=True)
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            await asyncio.sleep(0.5 * (attempt + 1))
    raise RuntimeError(f"Edge-TTS failed for '{text}' ({edge_voice}): {last_err}")


def ensure_buzzphonics_wav(stem: str) -> tuple[np.ndarray, int]:
    """Load (and download/highpass-clean if missing) verified UK Reception human phoneme WAV."""
    BUZZPHONICS_DIR.mkdir(parents=True, exist_ok=True)
    BUZZPHONICS_HP_DIR.mkdir(parents=True, exist_ok=True)
    hp_wav = BUZZPHONICS_HP_DIR / f"{stem}.wav"
    if not hp_wav.exists():
        raw_m4a = BUZZPHONICS_DIR / f"{stem}.m4a"
        if not raw_m4a.exists():
            import urllib.request

            urllib.request.urlretrieve(BUZZPHONICS_BASE_URL + f"{stem}.m4a", raw_m4a)
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error", "-i", str(raw_m4a),
                "-af", "highpass=f=85", "-ar", "24000", "-ac", "1", str(hp_wav),
            ],
            check=True,
        )
    data, sr = sf.read(str(hp_wav), dtype="float32")
    return peak_block_trim(data, int(sr)), int(sr)


def peak_block_trim(samples: np.ndarray, sr: int) -> np.ndarray:
    """Isolate the full natural human utterance while skipping only recorder start/stop clicks."""
    win, hop = int(0.020 * sr), int(0.005 * sr)
    if len(samples) <= int(0.30 * sr):
        return samples
    rms = np.array([float(np.sqrt(np.mean(samples[i : i + win] ** 2))) for i in range(0, len(samples) - win, hop)])
    if rms.size == 0:
        return samples
    i0 = int(0.14 / 0.005)
    i1 = max(i0 + 1, len(rms) - int(0.08 / 0.005))
    pk = i0 + int(np.argmax(rms[i0:i1]))
    thr = max(0.0008, float(rms[pk]) * 0.025)  # -32 dB preserves full consonant attack and release tail
    max_gap_frames = int(0.10 / 0.005)  # allow up to 100ms internal closure (e.g. /k/+/w/ in 'qu', /k/+/s/ in 'x')
    l = pk
    gap = 0
    while l > i0:
        l -= 1
        if rms[l] >= thr:
            gap = 0
        else:
            gap += 1
            if gap > max_gap_frames:
                l += gap
                break
    r = pk
    gap = 0
    while r < i1:
        r += 1
        if rms[r] >= thr:
            gap = 0
        else:
            gap += 1
            if gap > max_gap_frames:
                r -= gap
                break
    start = max(int(0.14 * sr), l * hop - int(0.025 * sr))
    end = min(len(samples) - int(0.04 * sr), r * hop + win + int(0.035 * sr))
    return samples[start:end]


def encode_mp3(wav_samples: np.ndarray, sr: int, out_path: Path, bitrate_kbps: int = 96) -> None:
    """Write temporary WAV and transcode cleanly to mono MP3 via lame."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        sf.write(str(tmp_path), wav_samples, sr)
        subprocess.run(
            ["lame", "--silent", "-m", "m", "-b", str(bitrate_kbps), str(tmp_path), str(out_path)],
            check=True,
        )
    finally:
        tmp_path.unlink(missing_ok=True)


def collect_jobs() -> list[dict[str, Any]]:
    """Collect unique audio items across phonemes, real words, alien words, CEWs, and minimal pairs."""
    phonemes = json.loads((DATA_DIR / "phonemes_l1_zh.json").read_text(encoding="utf-8"))
    real_words = json.loads((DATA_DIR / "lexicon_decodable.json").read_text(encoding="utf-8"))
    alien_words = json.loads((DATA_DIR / "lexicon_alien.json").read_text(encoding="utf-8"))
    minimal_pairs = json.loads((DATA_DIR / "minimal_pairs.json").read_text(encoding="utf-8"))
    cews = json.loads((DATA_DIR / "cew_tricky_words.json").read_text(encoding="utf-8"))

    jobs: dict[str, dict[str, Any]] = {}

    UNVOICED_PHONEMES = {"s", "ss", "sh", "f", "ff", "th", "th_unvoiced", "p", "t", "c", "k", "ck", "ch", "x", "h"}
    VOICED_CONS_PHONEMES = {"m", "n", "ng", "l", "ll", "v", "z", "zz", "th_voiced", "r", "b", "d", "g", "j", "w", "y", "qu"}

    # 1. Pure UK Reception phonemes (+ variants for th and oo):
    #    Use preserved MIT Buzzphonics Real Human UK Teacher recordings cleanly across all voices
    #    (37 stems completely un-notched; 7 stop/glide stems gently post-release tail-tapered),
    #    while all 7 neural voices remain active for whole words, alien words, and CEWs.
    def add_phoneme_job(key: str, rel: str, pkey: str) -> None:
        if pkey in UNVOICED_PHONEMES:
            t_rms, t_peak = 0.145, 0.86
        elif pkey in VOICED_CONS_PHONEMES:
            t_rms, t_peak = 0.195, 0.86
        else:
            t_rms, t_peak = 0.215, 0.88

        stem = BUZZPHONICS_MAP.get(pkey)
        jobs[key] = {
            "rel": rel,
            "engine": "human_phoneme" if stem else "human_th_voiced",
            "pkey": pkey,
            "stem": stem,
            "max_dur": None,
            "target_rms": t_rms,
            "target_peak": t_peak,
            "fade_out_ms": 28,
            "bitrate_kbps": 128,
        }

    for p in phonemes:
        pid = p["id"]
        if "variants" in p:
            for v in p["variants"]:
                var_key = f"{pid}_{v['variant']}"
                add_phoneme_job(f"phoneme_{var_key}", f"phonemes/{var_key}.mp3", var_key)
        add_phoneme_job(f"phoneme_{pid}", f"phonemes/{pid}.mp3", pid)

    # 2. Real decodable words (Edge-TTS UK neural voices for fullness/stress; Kokoro IPA for homographs/critical pairs)
    for w in real_words:
        word = w["word"]
        use_ipa = word in FORCE_IPA_REAL
        is_stop_end = word.endswith(("p", "t", "k", "ck", "b", "d", "g"))
        jobs[f"real_{word}"] = {
            "rel": f"words/{word}.mp3",
            "engine": "kokoro" if use_ipa else "edge_word",
            "text": w["kokoro_ipa"] if use_ipa else word,
            "is_phonemes": use_ipa,
            "speed": 0.90,
            "rate": "-6%",
            "max_dur": None,
            "threshold_db": -44.0,
            "pad_end_ms": 120,
            "fade_out_ms": 28,
        }

    # 3. Minimal pair extra words (Edge-TTS UK neural voices except homographs/critical pairs)
    for mp in minimal_pairs:
        for side in ("left", "right"):
            item = mp[side]
            word = item["word"]
            if f"real_{word}" not in jobs:
                use_ipa = word in FORCE_IPA_REAL
                jobs[f"real_{word}"] = {
                    "rel": f"words/{word}.mp3",
                    "engine": "kokoro" if use_ipa else "edge_word",
                    "text": item["ipa"] if use_ipa else word,
                    "is_phonemes": use_ipa,
                    "speed": 0.90,
                    "rate": "-6%",
                    "max_dur": None,
                    "threshold_db": -44.0,
                    "pad_end_ms": 120,
                    "fade_out_ms": 28,
                }

    # 4. Orthotactic alien words (Kokoro IPA guarantees strict non-word GPC fidelity)
    for w in alien_words:
        word = w["word"]
        jobs[f"alien_{word}"] = {
            "rel": f"alien/{word}.mp3",
            "engine": "kokoro",
            "text": w["kokoro_ipa"],
            "is_phonemes": True,
            "speed": 0.88,
            "max_dur": None,
        }

    # 5. Common Exception Words (Edge-TTS UK guarantees natural 'one'=/wʌn/, stressed short words)
    for c in cews:
        word = c["word"]
        jobs[f"cew_{word}"] = {
            "rel": f"cew/{word}.mp3",
            "engine": "edge_word",
            "text": word,
            "rate": "-6%",
            "max_dur": None,
        }

    return list(jobs.values())


async def fetch_edge_jobs_for_voice(
    voice: str, edge_jobs: list[dict[str, Any]], audio_dir: Path, force: bool
) -> dict[tuple[str, str], tuple[np.ndarray, int]]:
    """Fetch all required Edge-TTS PCM waveforms concurrently for one neural voice."""
    edge_voice = EDGE_VOICE_MAP[voice]
    sem = asyncio.Semaphore(10)
    results: dict[tuple[str, str], tuple[np.ndarray, int]] = {}
    unique_requests: set[tuple[str, str]] = set()

    for j in edge_jobs:
        out_path = audio_dir / voice / j["rel"]
        if out_path.exists() and not force:
            continue
        req_key = (j["text"], j.get("rate", "-6%"))
        unique_requests.add(req_key)
        if j.get("mode") == "qu_blend":
            unique_requests.add(("kick", j.get("rate", "-8%")))

    async def worker(text: str, rate: str) -> None:
        async with sem:
            pcm, sr = await synthesize_edge_pcm(text, edge_voice, rate=rate)
            results[(text, rate)] = (pcm, sr)

    await asyncio.gather(*(worker(t, r) for t, r in sorted(unique_requests)))
    return results


def build_manifest(total_items_per_voice: int) -> dict[str, Any]:
    """Build manifest.json describing preserved real-human and all 7 neural voices."""
    return {
        "voices": [{k: v for k, v in e.items() if not k.startswith("kokoro_")} for e in VOICE_REGISTRY],
        "active_voices": DEFAULT_VOICES,
        "neural_voices": NEURAL_VOICES,
        "total_items_per_voice": total_items_per_voice,
        "bitrate_kbps": 96,
        "phoneme_bitrate_kbps": 128,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build multi-voice UK audio assets (Real Human UK + 4-Family Synthetic Neural + Kokoro-82M).")
    parser.add_argument("--voices", default=",".join(DEFAULT_VOICES), help="Comma-separated voice IDs")
    parser.add_argument("--limit", type=int, default=0, help="Optional max items per voice for testing")
    parser.add_argument("--force", action="store_true", help="Regenerate existing MP3 files")
    parser.add_argument("--phonemes-only", action="store_true", help="Only rebuild phonemes/*.mp3")
    parser.add_argument("--update-manifest", action="store_true", help="Write manifest.json even with --phonemes-only")
    parser.add_argument("--only", default="", help="Comma-separated rel paths to (re)build, e.g. words/wan.mp3,cew/are.mp3")
    args = parser.parse_args()

    voices = [v.strip() for v in args.voices.split(",") if v.strip()]
    all_jobs = collect_jobs()
    jobs = [j for j in all_jobs if j["rel"].startswith("phonemes/")] if args.phonemes_only else all_jobs
    only = {r.strip() for r in args.only.split(",") if r.strip()}
    if only:
        jobs = [j for j in jobs if j["rel"] in only]
    if args.limit > 0:
        jobs = jobs[: args.limit]

    edge_jobs = [j for j in jobs if j["engine"] in {"edge_word", "synth_phoneme"}]
    print(f"Hybrid Audio Pipeline | Voices: {voices} | Items/voice: {len(jobs)} (edge={len(edge_jobs)})")
    needs_kokoro = any(j["engine"] == "kokoro" for j in jobs) or any(
        ov.get("engine") == "kokoro" and v in voices and any(j["rel"] == rel for j in jobs)
        for (v, rel), ov in VOICE_JOB_OVERRIDES.items()
    )
    kokoro = Kokoro(str(MODEL_ONNX), str(MODEL_VOICES)) if needs_kokoro else None
    buzz_cache: dict[str, tuple[np.ndarray, int]] = {}

    t0 = time.time()
    generated = 0
    skipped = 0

    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = []
        for voice in voices:
            if voice == "uk_human":
                voice_jobs = [j for j in jobs if j["engine"] in {"human_phoneme", "human_th_voiced"}]
                edge_cache: dict[tuple[str, str], tuple[np.ndarray, int]] = {}
            else:
                voice_jobs = [
                    {
                        **j,
                        **({"rate": EDGE_RATE_OVERRIDES[voice]}
                           if j["engine"] == "edge_word" and voice in EDGE_RATE_OVERRIDES else {}),
                        **VOICE_JOB_OVERRIDES.get((voice, j["rel"]), {}),
                    }
                    for j in jobs
                ]
                v_edge_jobs = [j for j in voice_jobs if j["engine"] == "edge_word"]
                edge_cache = asyncio.run(fetch_edge_jobs_for_voice(voice, v_edge_jobs, AUDIO_DIR, args.force)) if v_edge_jobs else {}

            for job in voice_jobs:
                out_path = AUDIO_DIR / voice / job["rel"]
                if out_path.exists() and not args.force:
                    skipped += 1
                    continue

                eng = job["engine"]
                if eng == "human_phoneme":
                    stem = job["stem"]
                    if stem not in buzz_cache:
                        buzz_cache[stem] = ensure_buzzphonics_wav(stem)
                    raw_samples, sr = buzz_cache[stem]
                    samples = time_taper_buzzphonics(stem, raw_samples, sr)
                elif eng == "human_th_voiced":
                    for s_key in ("v", "th"):
                        if s_key not in buzz_cache:
                            buzz_cache[s_key] = ensure_buzzphonics_wav(s_key)
                    v_pcm, sr = buzz_cache["v"]
                    th_pcm, _ = buzz_cache["th"]
                    samples = shape_clean_th_voiced(v_pcm, th_pcm, sr)
                elif eng == "kokoro":
                    assert kokoro is not None
                    samples, sr = kokoro.create(
                        job["text"],
                        voice=KOKORO_VOICE_MAP.get(voice, voice),
                        speed=job["speed"],
                        lang=KOKORO_LANG_MAP.get(voice, "en-gb"),
                        is_phonemes=job["is_phonemes"],
                    )
                else:
                    pcm, sr = edge_cache[(job["text"], job.get("rate", "-6%"))]
                    samples = pcm

                clean = trim_and_normalize(
                    samples,
                    sr,
                    threshold_db=job.get("threshold_db", -42.0),
                    max_duration_s=job["max_dur"],
                    pad_ms=28,
                    pad_end_ms=job.get("pad_end_ms"),
                    target_peak=job.get("target_peak", 0.88),
                    target_rms=job.get("target_rms"),
                    fade_out_ms=job.get("fade_out_ms", 24),
                )
                if job["rel"].startswith("phonemes/"):
                    futures.append(pool.submit(encode_mp3, clean, sr, out_path, job.get("bitrate_kbps", 128)))
                else:
                    # Equal loudness across voices and words (peak-only normalisation left up to
                    # 7 dB differences between voices for the same word). See
                    # scripts/normalize_audio_loudness.py.
                    out_path.parent.mkdir(parents=True, exist_ok=True)
                    futures.append(pool.submit(write_normalized_mp3, clean, sr, out_path))
                generated += 1

        for fut in futures:
            fut.result()

    if not args.phonemes_only or args.update_manifest:
        manifest = build_manifest(len(all_jobs))
        (AUDIO_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    elapsed = time.time() - t0
    print(f"Audio pipeline complete in {elapsed:.1f}s | generated={generated}, skipped={skipped}")


if __name__ == "__main__":
    main()
