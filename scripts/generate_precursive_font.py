#!/usr/bin/env python3
"""
UK Pre-Cursive font generator  (v9.1 "Reception pre-cursive model")
==================================================================

Builds two original fonts from ONE set of hand-designed letter skeletons:

  app/fonts/UKPreCursive.ttf     Reception pre-cursive (default for the app and
                                 worksheets): every letter has a lead-in and
                                 an exit, letters stand alone, no joining.
  app/fonts/UKCursiveJoined.ttf  the same letters joined with OpenType `calt`
                                 (for later, when joined writing is taught).

The design model, measurements and per-letter decisions are documented in
docs/UKPreCursive_DESIGN.md. Read that first; this file follows the same
section order.

    1. Metrics           — every number is derived from the x-height (XH).
    2. Spline engine     — Hobby/METAFONT splines through (x, y, direction) knots.
    3. Pen               — round monoline pen (school style), optional tapering.
    4. Lead-ins & exits  — the pre-cursive "entry / exit" system.
    5. Letter skeletons  — one recipe per lower-case letter.
    6. Capitals, digits, punctuation.
    7. Outline -> TrueType, OpenType `calt`, font assembly.

Usage:
    .venv/bin/python scripts/generate_precursive_font.py            # both fonts
    .venv/bin/python scripts/generate_precursive_font.py --out-dir /tmp/x
"""

from __future__ import annotations

import argparse
import cmath
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent.parent
FONT_DIR = ROOT / "app" / "fonts"
VERSION = "9.1"

# ═════════════════════════════════════════════════════════════════════════════
# 1. METRICS  (font units, UPM 1000; "ink" = outer edge, "centre-line" = pen path)
#    Proportions measured from the school's own pre-cursive text (T1_W2 ck/e/u/r
#    to/into & T2_W3/W4 home-learning PDFs): ascender 1.62 xh, descender 0.70 xh,
#    crisp airy stroke 0.14 xh, calm near-upright slant ~2.6°, compact concave
#    stem-hugging lead-in, tidy upturned exit flick at 0.19 xh.
# ═════════════════════════════════════════════════════════════════════════════
UPM = 1000
XH = 360.0                    # x-height (ink) — kept identical for 4-line guides!
R = 25.0                      # pen radius -> stroke 50 = 0.139 xh (crisp, open counters)
YB = R                        # baseline centre-line        (ink 0)
YX = XH - R                   # x-height centre-line        (ink 360)
YM = (YB + YX) / 2            # middle of the x-height band
YA = 583.0 - R                # ascender centre-line        (ink 583 = 1.62 xh)
YT = 552.0 - R                # t is a little shorter than b d h k l
YD = -250.0 + R               # descender centre-line       (ink -250 = 0.70 xh)
YC = 560.0 - R                # capitals / digits           (ink 560)
Y_DOT = 1.30 * XH             # dot centre 1.30 xh (468)
R_DOT = 1.24 * R
SLANT = 0.045                 # calm, near-upright British pre-cursive (~2.6°)

# Pre-cursive entry/exit system (design space, before slant)
LEAD_START = (20.0, YB, 4.0)  # lead-in starts ON the baseline, short & calm
Y_MERGE = 0.44 * XH           # lead-in rises steeply to touch stem/bowl cleanly
Y_EXIT = 0.19 * XH            # tidy compact exit tip height (centre-line)
A_EXIT = 38.0                 # crisp upturned exit direction (deg)
Y_TOP = YX - 8.0              # high washing-line bar of o r v w

# Spacing (pre-cursive): calm poised rhythm matching school 'to' / 'into' / 'ck'
OVERLAP = -18.0

Knot = Tuple[float, ...]       # (x, y, dir_deg | None [, tension])
Pt = Tuple[float, float]


# ═════════════════════════════════════════════════════════════════════════════
# 2. SPLINE ENGINE — Hobby's algorithm (as in METAFONT/MetaPost) with explicit
#    tangent directions at every knot. Few knots + tangents = calm, natural curves.
# ═════════════════════════════════════════════════════════════════════════════
def _hobby_ctrl(z0: complex, d0: complex, z1: complex, d1: complex, t0: float, t1: float):
    chord = z1 - z0
    L = abs(chord)
    if L < 1e-9:
        return z0, z1
    u = chord / L
    th = cmath.phase(d0 / u)
    ph = cmath.phase(u / d1)
    st, ct, sp, cp = math.sin(th), math.cos(th), math.sin(ph), math.cos(ph)
    a = math.sqrt(2.0) * (st - sp / 16.0) * (sp - st / 16.0) * (ct - cp)
    c = (3.0 - math.sqrt(5.0)) / 2.0
    rho = (2.0 + a) / (1.0 + (1.0 - c) * ct + c * cp)
    sig = (2.0 - a) / (1.0 + (1.0 - c) * cp + c * ct)
    return z0 + d0 * L * rho / (3.0 * t0), z1 - d1 * L * sig / (3.0 * t1)


def hobby(knots: Sequence[Knot], n: int = 48) -> List[Pt]:
    """Sample a smooth open path through knots (x, y, dir_deg|None[, tension])."""
    zs = [complex(k[0], k[1]) for k in knots]
    m = len(zs)
    if m == 1:
        return [(zs[0].real, zs[0].imag)]
    dirs: List[complex] = []
    for i, k in enumerate(knots):
        d = k[2] if len(k) > 2 else None
        if d is None:
            if i == 0:
                v = zs[1] - zs[0]
            elif i == m - 1:
                v = zs[-1] - zs[-2]
            else:
                v = (zs[i + 1] - zs[i]) / max(abs(zs[i + 1] - zs[i]), 1e-9) + \
                    (zs[i] - zs[i - 1]) / max(abs(zs[i] - zs[i - 1]), 1e-9)
            dirs.append(v / abs(v))
        else:
            dirs.append(cmath.exp(1j * math.radians(d)))
    tens = [(k[3] if len(k) > 3 else 1.0) for k in knots]
    out: List[Pt] = []
    ts = np.linspace(0.0, 1.0, n)
    for i in range(m - 1):
        c1, c2 = _hobby_ctrl(zs[i], dirs[i], zs[i + 1], dirs[i + 1], tens[i], tens[i + 1])
        p0, p3 = zs[i], zs[i + 1]
        mt = 1 - ts
        pts = mt ** 3 * p0 + 3 * mt ** 2 * ts * c1 + 3 * mt * ts ** 2 * c2 + ts ** 3 * p3
        seg = [(z.real, z.imag) for z in pts]
        out.extend(seg if i == 0 else seg[1:])
    return out


def shift(knots: Sequence[Knot], dx: float) -> List[Knot]:
    return [(k[0] + dx,) + tuple(k[1:]) for k in knots]


def widen(knots: Sequence[Knot], k: float) -> List[Knot]:
    """Scale knots horizontally by k, mapping tangent directions consistently."""
    out = []
    for kn in knots:
        d = kn[2] if len(kn) > 2 else None
        if d is not None:
            r = math.radians(d)
            d = math.degrees(math.atan2(math.sin(r), k * math.cos(r)))
        out.append((kn[0] * k, kn[1], d) + tuple(kn[3:]))
    return out


# ═════════════════════════════════════════════════════════════════════════════
# 3. PEN — round monoline nib. Optional tapering where a stroke ends inside
#    another stroke, so junctions never form dark blobs.
# ═════════════════════════════════════════════════════════════════════════════
def _resample(pts: Sequence[Pt], step: float = 5.0) -> np.ndarray:
    arr = np.asarray(pts, dtype=float)
    if len(arr) < 2:
        return arr
    d = np.hypot(*np.diff(arr, axis=0).T)
    arr = arr[np.concatenate(([True], d > 1e-6))]
    if len(arr) < 2:
        return arr
    d = np.hypot(*np.diff(arr, axis=0).T)
    s = np.concatenate(([0.0], np.cumsum(d)))
    n = max(4, int(math.ceil(s[-1] / step)) + 1)
    sn = np.linspace(0.0, s[-1], n)
    return np.column_stack((np.interp(sn, s, arr[:, 0]), np.interp(sn, s, arr[:, 1])))


def ink(pts: Sequence[Pt], taper_start: float = 0.0, taper_end: float = 0.0,
        taper_to: float = 0.80, radius: float = R, slant: float = SLANT) -> Polygon:
    """Ink a centre-line with the round pen, after applying the slant shear."""
    arr = _resample([(x + slant * y, y) for x, y in pts])
    if len(arr) == 1:
        return Point(arr[0]).buffer(radius, quad_segs=24)
    n = len(arr)
    s = np.concatenate(([0.0], np.cumsum(np.hypot(*np.diff(arr, axis=0).T))))
    total = max(s[-1], 1e-6)
    ratio = np.ones(n)
    for length, from_start in ((taper_start, True), (taper_end, False)):
        if length > 0:
            t = np.clip((s if from_start else total - s) / length, 0, 1)
            ratio *= taper_to + (1 - taper_to) * (t * t * (3 - 2 * t))
    rad = radius * ratio
    pieces = []
    for i in range(n - 1):
        p0, p1 = arr[i], arr[i + 1]
        v = p1 - p0
        L = math.hypot(*v)
        if L < 1e-9:
            continue
        nx, ny = -v[1] / L, v[0] / L
        q = Polygon([(p0[0] + nx * rad[i], p0[1] + ny * rad[i]),
                     (p1[0] + nx * rad[i + 1], p1[1] + ny * rad[i + 1]),
                     (p1[0] - nx * rad[i + 1], p1[1] - ny * rad[i + 1]),
                     (p0[0] - nx * rad[i], p0[1] - ny * rad[i])])
        if q.is_valid and q.area > 0:
            pieces.append(q)
    for i in range(n):
        pieces.append(Point(arr[i]).buffer(float(rad[i]), quad_segs=24 if i in (0, n - 1) else 8))
    return unary_union(pieces).buffer(0.3, quad_segs=8).buffer(-0.3, quad_segs=8)


def dot(x: float, y: float = Y_DOT) -> Polygon:
    return Point(x + SLANT * y, y).buffer(R_DOT, quad_segs=24)


# ═════════════════════════════════════════════════════════════════════════════
# 4. LEAD-INS & EXITS
#    Every lower-case letter = lead-in + body + exit.
#      lead-in : starts on the baseline, rises as a concave curve and touches the
#                letter's first stroke (stem side or bowl side) at ~0.48 xh.
#      exit    : leaves the last down-stroke with a small round turn on the
#                baseline and flicks up to (W, Y_EXIT) heading A_EXIT.
#    The joined font re-uses the same bodies; only the lead-in start changes
#    (it begins at the previous letter's exit tip, or on the washing line).
# ═════════════════════════════════════════════════════════════════════════════
def stem_exit(x: float, y_from: float = 0.30 * XH, width: float = 98.0, turn: float = 38.0) -> Tuple[List[Knot], float]:
    """Down-stroke at x -> tidy compact rounded turn on the baseline -> dainty exit flick."""
    w = x + width
    return [(x, y_from, -90), (x + turn, YB, 0), (w, Y_EXIT, A_EXIT)], w


def bowl_exit(x_from: float, length: float = 104.0) -> Tuple[List[Knot], float]:
    """Exit leaving the bottom of a bowl (b, p, s)."""
    w = x_from + length
    return [(x_from, YB, 0), (w, Y_EXIT, A_EXIT)], w


def desc_loop(x: float, top: float = YX, joined: bool = False) -> Tuple[List[Knot], float]:
    """g j y: straight drop, round teardrop loop to the left; the up-stroke
    crosses the stem just under the baseline and stops in a short flick."""
    if joined:
        w = x + 76.0
        return [(x, top, -90), (x, -70.0, -90), (x - 56.0, YD, 180), (x - 114.0, -140.0, 84),
                (x - 12.0, -6.0, 36), (w, Y_EXIT, A_EXIT)], w
    w = x + 60.0
    return [(x, top, -90), (x, -70.0, -90), (x - 56.0, YD, 180), (x - 114.0, -140.0, 84),
            (x - 12.0, -6.0, 36), (w, 0.13 * XH, 30)], w


@dataclass
class Letter:
    """A lower-case recipe in body coordinates (before offset & slant).

    entry      : knot where the lead-in arrives (x, y, dir); optional 4th value =
                 horizontal run of the lead-in (default: lead_dx()).
    top_entry  : knot where a washing-line join arrives (joined font only);
                 optional 4th value = horizontal run of that join.
    lead_body  : True when the lead-in flows straight into strokes[0] (e, f).
    exit       : 'base' (flick at Y_EXIT), 'top' (washing line), or 'none'.
    W          : x of the exit tip (or of the last ink centre for exit='none').
    """
    strokes: List[Tuple[List[Knot], dict]]
    entry: Knot
    top_entry: Knot
    W: float
    exit: str = "base"
    lead_body: bool = False
    dots: List[Pt] = field(default_factory=list)


def _S(knots, **kw):
    return (list(knots), kw)


def lead_dx(sy: float, ey: float) -> float:
    """Compact concave stem-hugging lead-in run (matches school ck/e/u/r/to/into!)."""
    return min(176.0, max(44.0, 0.62 * (ey - sy) + 12.0))


# ═════════════════════════════════════════════════════════════════════════════
# 5. LOWER-CASE SKELETONS  (body x = 0 at the letter's entry stroke / bowl edge)
# ═════════════════════════════════════════════════════════════════════════════
RX_A = 115.0       # bowl half-width of a d g q (width 230 = 0.64 xh)
RX_O = 122.0       # o: graceful upright oval matching b/a/d (width 244 = 0.68 xh)
ARCH = 198.0       # n h: slim upright arch matching school 'they' / 'ch' / 'th'
ARCH_M = 176.0     # m: compact balanced double arch
U_W = 196.0        # u y: upright cup harmonized with n/h
ENTRY_STEM = (0.0, Y_MERGE, 76.0)        # concave hook rising steeply into stem
ENTRY_BOWL = (0.0, YM - 8.0, 88.0)       # concave hook hugging bowl's left flank


def bowl_ad(xs: float, rx: float = RX_A) -> List[Knot]:
    """a d g q bowl, anticlockwise from the stem; its right side IS the stem."""
    cx = xs - rx
    return [(xs - 4.0, YX - 26.0, 140), (cx + 6.0, YX, 180), (0.0, YM - 6.0, 270),
            (cx + 2.0, YB, 0), (xs - 2.0, 122.0, 78)]


def oval(cx: float, rx: float) -> List[Knot]:
    return [(cx, YX, 180), (cx - rx, YM, 270), (cx, YB, 0), (cx + rx, YM, 90), (cx, YX, 180)]


def letter(ch: str, joined: bool = False) -> Letter:
    S = _S
    if ch == "c":    # "Around the curl to sit on the line" (crisp oval C matching school 'ck'/'ch'/'car')
        rx = 112.0
        cx = rx
        W = 2 * rx + 20.0
        k = [(cx + 80.0, YX - 28.0, 126), (cx + 44.0, YX - 3.0, 158), (cx, YX, 180),
             (0.0, YM - 4.0, 270), (cx + 2.0, YB, 0), (cx + 68.0, YB + 16.0, 24), (W, Y_EXIT, A_EXIT)]
        return Letter([S(k)], ENTRY_BOWL, (cx - 26.0, YX, 0, cx - 26.0 + 46.0), W)

    if ch == "a":    # "Around, up, down and flick"
        xs = 2 * RX_A
        e, W = stem_exit(xs)
        return Letter([S(bowl_ad(xs), taper_end=40.0), S([(xs, YX, -90)] + e)],
                      ENTRY_BOWL, (RX_A - 20.0, YX, 0, RX_A - 20.0 + 48.0), W)

    if ch == "d":    # "Around, all the way up to the sky, down and flick"
        xs = 2 * RX_A
        e, W = stem_exit(xs)
        return Letter([S(bowl_ad(xs), taper_end=40.0), S([(xs, YA, -90)] + e)],
                      ENTRY_BOWL, (RX_A - 20.0, YX, 0, RX_A - 20.0 + 48.0), W)

    if ch == "o":    # "Around all the way and flick at the top" (graceful oval harmonized with a/b)
        cx = RX_O
        W = 2 * RX_O + 30.0
        return Letter([S(oval(cx, RX_O)),
                       S([(cx + 12.0, YX, 0), (cx + 84.0, Y_TOP - 5.0, -6), (W, Y_TOP, 6)], taper_start=28.0)],
                      ENTRY_BOWL, (cx - 26.0, YX, 0, cx - 26.0 + 44.0), W, exit="top")

    if ch == "g":    # "Around, up, all the way down underground and give it a tail"
        xs = 2 * RX_A
        k, W = desc_loop(xs, joined=joined)
        return Letter([S(bowl_ad(xs), taper_end=40.0), S(k)], ENTRY_BOWL, (RX_A - 20.0, YX, 0, RX_A - 20.0 + 48.0), W)

    if ch == "q":    # "Around, up, all the way down underground"
        xs = 2 * RX_A
        return Letter([S(bowl_ad(xs), taper_end=40.0), S([(xs, YX, -90), (xs, YD, -90)])],
                      ENTRY_BOWL, (RX_A - 20.0, YX, 0, RX_A - 20.0 + 48.0), xs, exit="none")

    if ch == "e":    # Upright, open, airy eye (matches school 'e' in 'ck e u r'!)
        body = widen([(0.0, 96.0, 32), (146.0, 198.0, 44), (174.0, 266.0, 96), (102.0, YX, 180),
                      (-4.0, 178.0, 268), (102.0, YB, 0), (222.0, Y_EXIT, A_EXIT)], 1.05)
        body[-1] = (body[-1][0], Y_EXIT, A_EXIT)
        W = body[-1][0]
        return Letter([S(body)], (0.0, 96.0, 32, 76.0), (0.0, 96.0, 32, 118.0), W, lead_body=True)

    if ch == "s":    # "Up and over, slither around the other way"
        k = 1.45
        e, W = bowl_exit(92.0 * k, 120.0)
        body = widen([(124.0, YX - 44.0, 104), (66.0, YX, 180), (6.0, 266.0, 268), (72.0, 194.0, -18),
                      (142.0, 108.0, 270), (72.0, YB, 180), (4.0, 58.0, 132)], k)
        return Letter([S(body), S(e, taper_start=40.0)], (6.0 * k, 248.0, 82), (50.0 * k, YX, 0, 50.0 * k + 44.0), W)

    if ch == "f":    # looped ascender and looped descender; lead-in flows into the top loop
        W = 120.0
        body = [(12.0, 128.0, 62), (92.0, 404.0, 86), (52.0, YA, 180), (4.0, 452.0, 262),
                (0.0, 200.0, -90), (0.0, -70.0, -90), (-62.0, YD, 180), (-126.0, -140.0, 84),
                (-14.0, -6.0, 36), (W, Y_EXIT, A_EXIT)]
        f_entry = (12.0, 128.0, 62, 92.0) if joined else (12.0, 128.0, 62)
        return Letter([S(body)], f_entry, (0.0, 430.0, 90), W, lead_body=True)

    if ch in "ijlt":
        top = {"i": YX, "j": YX, "l": YA, "t": YT}[ch]
        dots = [(0.0, Y_DOT)] if ch in "ij" else []
        if ch == "j":
            k, W = desc_loop(0.0, top, joined=joined)
            strokes = [S(k)]
        else:
            e, W = stem_exit(0.0, width=116.0, turn=48.0) if ch == "t" else stem_exit(0.0)
            strokes = [S([(0.0, top, -90)] + e)]
        if ch == "t":    # generous balanced crossbar right at x-height (matches 'they' / 'th')
            strokes.append(S([(-88.0, YX - 5.0, 0), (108.0, YX - 5.0, 0)]))
        top_entry = (0.0, YX, 38) if ch in "ij" else (0.0, 430.0, 90)
        return Letter(strokes, ENTRY_STEM, top_entry, W, dots=dots)

    if ch in "nmhr":
        top = YA if ch == "h" else YX
        strokes = [S([(0.0, top, -90), (0.0, YB, -90)])]
        if ch == "r":    # crisp horizontal wave arm ending high on washing line (matches school 'r')
            W = 152.0
            strokes.append(S([(0.0, 206.0, 78), (62.0, YX, 4), (W, Y_TOP, 8)], taper_start=52.0))
            return Letter(strokes, ENTRY_STEM, (0.0, YX, 38), W, exit="top")
        arches = [0.0] + ([ARCH_M] if ch == "m" else [])
        width = ARCH_M if ch == "m" else ARCH
        W = 0.0
        for i, x0 in enumerate(arches):
            x1 = x0 + width
            if i == len(arches) - 1:
                e, W = stem_exit(x1)
                tail = [(x1, 238.0, -90)] + e
            else:
                tail = [(x1, 238.0, -90), (x1, YB, -90)]
            strokes.append(S([(x0, 196.0, 72), (x0 + width * 0.5, YX, 0)] + tail, taper_start=60.0))
        top_entry = (0.0, 430.0, 90) if ch == "h" else (0.0, YX, 38)
        return Letter(strokes, ENTRY_STEM, top_entry, W)

    if ch in "uy":   # left stroke curls up into the right stem; right stem from the top
        left = [(0.0, YX, -90), (0.0, 136.0, -90), (U_W * 0.48, YB, 0), (U_W - 6.0, 140.0, 80),
                (U_W, 210.0, 90)]
        if ch == "u":
            e, W = stem_exit(U_W)
            right = [(U_W, YX, -90)] + e
        else:
            right, W = desc_loop(U_W, joined=joined)
        return Letter([S(left, taper_end=40.0), S(right)], ENTRY_STEM, (0.0, YX, 38), W)

    if ch == "b":    # closed full round bowl harmonized with o/a/d + out-flick along baseline
        e, W = bowl_exit(122.0, 134.0)
        return Letter([S([(0.0, YA, -90), (0.0, YB + 16.0, -90)]),
                       S([(0.0, 196.0, 74), (124.0, YX, 0), (236.0, YM, -90), (122.0, YB, 180), (2.0, 62.0, 114)],
                         taper_start=60.0, taper_end=30.0),
                       S(e, taper_start=40.0)], ENTRY_STEM, (0.0, 430.0, 90), W)

    if ch == "p":    # straight descender; full round bowl harmonized with b/o + out-flick
        e, W = bowl_exit(122.0, 134.0)
        return Letter([S([(0.0, YX, -90), (0.0, YD, -90)]),
                       S([(0.0, 196.0, 74), (124.0, YX, 0), (236.0, YM, -90), (122.0, YB, 180), (2.0, 62.0, 114)],
                         taper_start=60.0, taper_end=30.0),
                       S(e, taper_start=40.0)], ENTRY_STEM, (0.0, YX, 38), W)

    if ch == "k":    # tall upright stem, open round loop at x-height, graceful leg & compact flick (matches 'ck')
        W = 242.0
        return Letter([S([(0.0, YA, -90), (0.0, YB, -90)]),
                       S([(0.0, 146.0, 72), (96.0, YX, 0), (160.0, 268.0, -96), (98.0, 192.0, 198),
                          (12.0, 180.0, 180)], taper_start=52.0),
                       S([(12.0, 180.0, -14), (96.0, 138.0, -54), (140.0, 54.0, -72), (178.0, YB, 0),
                          (W, Y_EXIT, A_EXIT)])], ENTRY_STEM, (0.0, 430.0, 90), W)

    if ch == "v":    # pointed, straight arms, flick out at the top
        W = 258.0
        return Letter([S([(0.0, YX, -73), (96.0, YB, -73)]),
                       S([(96.0, YB, 73), (180.0, 268.0, 76), (204.0, YX - 2.0, 14), (W, Y_TOP, -4)])],
                      (0.0, YX, 76, 175.0), (0.0, YX, 30), W, exit="top")

    if ch == "w":    # curved (rounded) bottoms, centre peak to the top, flick out at the top
        mid, right = 176.0, 348.0
        W = right + 66.0
        return Letter([S([(0.0, YX, -90), (0.0, 140.0, -90), (mid / 2, YB, 0), (mid, 136.0, 88),
                          (mid, YX - 8.0, 90)]),
                       S([(mid, YX - 8.0, -90), (mid, 136.0, -90), (mid + (right - mid) / 2, YB, 0),
                          (right, 136.0, 88), (right + 4.0, 276.0, 84), (right + 24.0, YX - 2.0, 14),
                          (W, Y_TOP, -4)])],
                      ENTRY_STEM, (0.0, YX, 38), W, exit="top")

    if ch == "x":    # two straight diagonals, no out-flick
        W = 196.0
        return Letter([S([(0.0, YX, -58), (W, YB, -58)]), S([(W, YX, -122), (0.0, YB, -122)])],
                      (0.0, YX, 76, 175.0), (0.0, YX, 30), W, exit="none")

    if ch == "z":    # straight z, no out-flick
        W = 204.0
        return Letter([S([(0.0, YX, 0), (190.0, YX, 0)]), S([(190.0, YX, 238), (0.0, YB, 238)]),
                       S([(0.0, YB, 0), (W, YB, 0)])],
                      (0.0, YX, 76, 175.0), (0.0, YX, 0), W, exit="none")

    raise KeyError(ch)


LOWER = [chr(c) for c in range(ord("a"), ord("z") + 1)]
TOP_EXIT = [c for c in LOWER if letter(c).exit == "top"]       # o r v w
NO_EXIT = [c for c in LOWER if letter(c).exit == "none"]       # q x z


def build_lower(ch: str, mode: str, joined: bool) -> Tuple[List[Polygon], float]:
    """mode: 'init' (lead-in from the baseline), 'join' (from the previous exit
    tip) or 'top' (from the washing line). Returns (polygons, advance)."""
    L = letter(ch, joined=joined)
    if mode == "top":
        dx = L.top_entry[3] if len(L.top_entry) > 3 else 84.0
        off = dx - L.top_entry[0]
        lead = [(0.0, Y_TOP, 0.0), (L.top_entry[0] + off, L.top_entry[1], L.top_entry[2])]
        lead_kw = {"taper_end": 30.0}
    else:
        sx, sy, sd = LEAD_START if mode == "init" else (0.0, Y_EXIT, A_EXIT)
        dx = L.entry[3] if len(L.entry) > 3 else lead_dx(sy, L.entry[1])
        off = sx + dx - L.entry[0]
        lead = [(sx, sy, sd), (L.entry[0] + off, L.entry[1], L.entry[2])]
        lead_kw = {} if L.lead_body else {"taper_end": 34.0}

    polys: List[Polygon] = []
    strokes = [(shift(k, off), kw) for k, kw in L.strokes]
    if L.lead_body and mode != "top":
        k0, kw0 = strokes[0]
        strokes[0] = (lead[:1] + k0, kw0)
    else:
        polys.append(ink(hobby(lead), **lead_kw))
    for k, kw in strokes:
        polys.append(ink(hobby(k), **kw))
    for (x, y) in L.dots:
        polys.append(dot(x + off, y))

    W = L.W + off
    if L.exit == "none":
        adv = W + R + 2.0
    elif joined:
        adv = W
    elif L.exit == "top":
        adv = W - LEAD_START[0] + 10.0
    else:
        adv = W - OVERLAP
    return polys, adv


# ═════════════════════════════════════════════════════════════════════════════
# 6. CAPITALS, DIGITS, PUNCTUATION — simple print forms (school uses print capitals)
# ═════════════════════════════════════════════════════════════════════════════
def caps_digits_punct() -> Dict[str, Tuple[List[Polygon], float]]:
    G: Dict[str, Tuple[List[Polygon], float]] = {}
    sb = 64.0
    T, B, M = YC, YB, (YC + YB) / 2

    def add(ch, strokes, width, dots_=()):
        k = 1.10 if ch.isalpha() else (1.04 if ch.isdigit() else 1.0)
        polys = [ink(hobby([(kn[0] * k + sb,) + tuple(kn[1:]) for kn in st])) for st in strokes]
        polys += [dot(x * k + sb, y) for x, y in dots_]
        G[ch] = (polys, width * k + 2 * sb)

    L = lambda *p: [(x, y, None) for x, y in p]

    def lines(*pts):
        return [L(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]

    add("A", lines((0, B), (150, T), (300, B)) + [L((58, 200), (242, 200))], 300)
    add("B", [L((0, T), (0, B)), [(0, T, 0), (118, T, 0), (196, 420, -90), (112, 290, 180), (0, 290, 180)],
              [(0, 290, 0), (134, 290, 0), (222, 156, -90), (130, B, 180), (0, B, 180)]], 222)
    add("C", [[(288, 460, 122), (170, T, 180), (12, M, 270), (170, B, 0), (292, 120, 62)]], 300)
    add("D", [L((0, T), (0, B)), [(0, T, 0), (100, T, 0), (262, M, -90), (100, B, 180), (0, B, 180)]], 262)
    add("E", [L((0, T), (0, B)), L((0, T), (226, T)), L((0, 288), (190, 288)), L((0, B), (234, B))], 234)
    add("F", [L((0, T), (0, B)), L((0, T), (226, T)), L((0, 288), (190, 288))], 226)
    add("G", [[(288, 460, 122), (170, T, 180), (12, M, 270), (170, B, 0), (292, 140, 90), (292, 256, 90)],
              L((176, 256), (292, 256))], 300)
    add("H", [L((0, T), (0, B)), L((262, T), (262, B)), L((0, 290), (262, 290))], 262)
    add("I", [L((70, T), (70, B)), L((0, T), (140, T)), L((0, B), (140, B))], 140)
    add("J", [L((60, T), (220, T)), [(160, T, -90), (160, 150, -90), (82, B, 180), (0, 110, 110)]], 220)
    add("K", [L((0, T), (0, B)), L((240, T), (0, 230)), L((86, 306), (250, B))], 250)
    add("L", [L((0, T), (0, B)), L((0, B), (220, B))], 220)
    add("M", lines((0, B), (0, T), (166, 176), (332, T), (332, B)), 332)
    add("N", lines((0, B), (0, T), (268, B), (268, T)), 268)
    add("O", [[(162, T, 180), (0, M, 270), (162, B, 0), (324, M, 90), (162, T, 180)]], 324)
    add("P", [L((0, T), (0, B)), [(0, T, 0), (126, T, 0), (214, 408, -90), (126, 276, 180), (0, 276, 180)]], 214)
    add("Q", [[(162, T, 180), (0, M, 270), (162, B, 0), (324, M, 90), (162, T, 180)], L((190, 140), (330, B - 10))], 330)
    add("R", [L((0, T), (0, B)), [(0, T, 0), (126, T, 0), (214, 408, -90), (126, 276, 180), (0, 276, 180)],
              L((112, 276), (240, B))], 240)
    add("S", [[(238, 470, 128), (128, T, 180), (16, 426, 270), (124, 292, -18), (240, 156, 270), (124, B, 180),
               (0, 100, 122)]], 240)
    add("T", [L((0, T), (290, T)), L((145, T), (145, B))], 290)
    add("U", [[(0, T, -90), (0, 180, -90), (134, B, 0), (268, 180, 90), (268, T, 90)]], 268)
    add("V", lines((0, T), (146, B), (292, T)), 292)
    add("W", lines((0, T), (104, B), (208, 400), (312, B), (416, T)), 416)
    add("X", [L((0, T), (270, B)), L((270, T), (0, B))], 270)
    add("Y", [L((0, T), (138, 286)), L((276, T), (138, 286)), L((138, 286), (138, B))], 276)
    add("Z", lines((0, T), (256, T), (0, B), (264, B)), 264)

    add("0", [[(140, T, 180), (0, M, 270), (140, B, 0), (280, M, 90), (140, T, 180)]], 280)
    add("1", [L((20, 446), (130, T)), L((130, T), (130, B))], 180)
    add("2", [[(10, 426, 74), (128, T, 0), (236, 426, -90), (150, 246, -138), (6, B, -132)], L((6, B), (256, B))], 256)
    add("3", [[(14, 466, 62), (124, T, 0), (224, 436, -90), (100, 306, 180)],
              [(100, 306, 0), (240, 168, -90), (122, B, 180), (0, 94, 122)]], 240)
    add("4", lines((196, B), (196, T), (0, 184), (276, 184)), 276)
    add("5", [L((232, T), (40, T)), L((40, T), (26, 318)),
              [(26, 318, 32), (132, 346, 0), (244, 188, -90), (124, B, 180), (0, 92, 122)]], 244)
    add("6", [[(222, 530, 150), (54, 386, 250), (16, 176, 275), (134, B, 0), (252, 162, 90), (134, 306, 180),
               (20, 186, 262)]], 252)
    add("7", lines((0, T), (256, T), (88, B)), 256)
    add("8", [[(134, 298, -32), (250, 160, -90), (134, B, 180), (18, 160, 90), (134, 298, 32), (232, 428, 90),
               (134, T, 180), (36, 428, 270), (134, 298, -32)]], 268)
    add("9", [[(244, 428, 95), (128, T, 180), (12, 424, 270), (124, 294, 0), (244, 412, 90)], L((244, 432), (244, B))], 256)

    add(".", [], 20, dots_=[(10, YB + 6)])
    add(",", [[(14, YB + 10, -95), (-8, -90, -125)]], 30)
    add("!", [L((20, T), (20, 190))], 40, dots_=[(20, YB + 6)])
    add("?", [[(0, 460, 72), (106, T, 0), (206, 440, -90), (108, 294, 230), (100, 192, -90)]], 206, dots_=[(100, YB + 6)])
    add("'", [L((10, T + 10), (0, 420))], 20)
    add("’", [[(14, T + 10, -95), (-6, 420, -125)]], 24)
    add('"', [L((10, T + 10), (0, 420)), L((90, T + 10), (80, 420))], 100)
    add("-", [L((0, 190), (150, 190))], 150)
    add("–", [L((0, 190), (240, 190))], 240)
    add(":", [], 20, dots_=[(10, YB + 6), (10, 300)])
    add(";", [[(14, YB + 10, -95), (-8, -90, -125)]], 30, dots_=[(14, 300)])
    add("(", [[(110, T + 20, 236), (14, 200, 270), (110, -150, 304)]], 110)
    add(")", [[(0, T + 20, -56), (96, 200, -90), (0, -150, -124)]], 110)
    add("/", [L((0, -100), (220, T + 20))], 220)
    add("+", [L((0, 210), (220, 210)), L((110, 100), (110, 320))], 220)
    add("=", [L((0, 256), (220, 256)), L((0, 150), (220, 150))], 220)
    add("&", [[(270, B, 230), (60, 322, 120), (110, T, 0), (170, 462, -90), (60, 352, 230), (6, 138, -90),
               (110, B, 0), (220, 128, 70), (240, 226, 80)]], 270)
    return G


# ═════════════════════════════════════════════════════════════════════════════
# 7. OUTLINES -> TRUETYPE, OPENTYPE calt, FONT ASSEMBLY
# ═════════════════════════════════════════════════════════════════════════════
def _signed_area(ring):
    return 0.5 * sum(ring[i][0] * ring[(i + 1) % len(ring)][1] - ring[(i + 1) % len(ring)][0] * ring[i][1]
                     for i in range(len(ring)))


def _draw_ring(pen: TTGlyphPen, coords, clockwise: bool) -> None:
    """Simplified polygon ring -> TrueType quadratic contour (sharp turns kept as
    on-curve corners, everything else as implied-on-curve smooth runs)."""
    pts = list(LineString(coords).simplify(0.9, preserve_topology=False).coords)
    if len(pts) >= 2 and pts[0] == pts[-1]:
        pts = pts[:-1]
    ring: List[Tuple[int, int]] = []
    for x, y in pts:
        p = (int(round(x)), int(round(y)))
        if not ring or p != ring[-1]:
            ring.append(p)
    if len(ring) >= 2 and ring[0] == ring[-1]:
        ring.pop()
    if len(ring) < 3:
        return
    if (_signed_area(ring) < 0) != clockwise:
        ring.reverse()
    n = len(ring)
    corner = []
    for i in range(n):
        a, b, c = ring[i - 1], ring[i], ring[(i + 1) % n]
        v1 = (b[0] - a[0], b[1] - a[1])
        v2 = (c[0] - b[0], c[1] - b[1])
        l1, l2 = math.hypot(*v1), math.hypot(*v2)
        if l1 < 1e-6 or l2 < 1e-6:
            corner.append(True)
            continue
        cosang = max(-1.0, min(1.0, (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2)))
        corner.append(math.degrees(math.acos(cosang)) > 38.0 or l1 > 40.0 or l2 > 40.0)
    if not any(corner):
        pen.qCurveTo(*ring, None)
        pen.closePath()
        return
    k = corner.index(True)
    ring, corner = ring[k:] + ring[:k], corner[k:] + corner[:k]
    pen.moveTo(ring[0])
    i = 1
    while i < n:
        if corner[i]:
            pen.lineTo(ring[i])
            i += 1
        else:
            offs = []
            while i < n and not corner[i]:
                offs.append(ring[i])
                i += 1
            pen.qCurveTo(*offs, ring[i % n])
            i += 1
    pen.closePath()


def to_glyph(polys: Sequence[Polygon]):
    pen = TTGlyphPen(None)
    if not polys:
        return pen.glyph(), 0
    merged = unary_union(polys).buffer(0)
    geoms = list(merged.geoms) if isinstance(merged, MultiPolygon) else [merged]
    for g in geoms:
        if g.is_empty or not isinstance(g, Polygon):
            continue
        _draw_ring(pen, list(g.exterior.coords), clockwise=True)
        for h in g.interiors:
            _draw_ring(pen, list(h.coords), clockwise=False)
    return pen.glyph(), int(round(merged.bounds[0]))


def calt_fea() -> str:
    """Joined font only: choose each letter's lead-in from what precedes it."""
    base = [c for c in LOWER if c not in TOP_EXIT and c not in NO_EXIT]
    allf = lambda cs: " ".join(f"{c} {c}.join {c}.top" for c in cs)
    return f"""
languagesystem DFLT dflt;
languagesystem latn dflt;
@lc_init = [{' '.join(LOWER)}];
@lc_join = [{' '.join(c + '.join' for c in LOWER)}];
@lc_top  = [{' '.join(c + '.top' for c in LOWER)}];
@base_exit = [{allf(base)}];
@top_exit  = [{allf(TOP_EXIT)}];
feature calt {{
  lookup cursive_joins {{
    sub @top_exit @lc_init' by @lc_top;
    sub @base_exit @lc_init' by @lc_join;
  }} cursive_joins;
}} calt;
"""


def build_font(out_path: Path, joined: bool) -> None:
    order = [".notdef", "space"]
    cmap: Dict[int, str] = {32: "space", 0xA0: "space"}
    glyf, hmtx = {}, {}
    box = Polygon([(60, 0), (60, 560), (420, 560), (420, 0)]).difference(
        Polygon([(110, 50), (110, 510), (370, 510), (370, 50)]))
    glyf[".notdef"], _ = to_glyph([box])
    hmtx[".notdef"] = (480, 60)
    glyf["space"] = TTGlyphPen(None).glyph()
    hmtx["space"] = (320, 0)

    modes = (("init", ""), ("join", ".join"), ("top", ".top")) if joined else (("init", ""),)
    for ch in LOWER:
        cmap[ord(ch)] = ch
        for mode, suf in modes:
            name = ch + suf
            order.append(name)
            polys, adv = build_lower(ch, mode, joined)
            glyf[name], lsb = to_glyph(polys)
            hmtx[name] = (int(round(adv)), lsb)

    for ch, (polys, adv) in caps_digits_punct().items():
        name = ch if ch.isalnum() else f"uni{ord(ch):04X}"
        order.append(name)
        cmap[ord(ch)] = name
        glyf[name], lsb = to_glyph(polys)
        hmtx[name] = (int(round(adv)), lsb)

    family = "UK Cursive Joined" if joined else "UK PreCursive"
    ps = "UKCursiveJoined-Regular" if joined else "UKPreCursive-Regular"
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics(hmtx)
    fb.setupHorizontalHeader(ascent=680, descent=-290)
    fb.setupNameTable({
        "familyName": family,
        "styleName": "Regular",
        "uniqueFontIdentifier": f"{ps}-v{VERSION}",
        "fullName": f"{family} Regular",
        "version": f"Version {VERSION}",
        "psName": ps,
        "description": "Original UK pre-cursive teaching font (Hobby-spline skeletons, round pen). "
                       "See docs/UKPreCursive_DESIGN.md.",
    })
    fb.setupOS2(sTypoAscender=680, sTypoDescender=-290, sTypoLineGap=0, usWinAscent=680, usWinDescent=290,
                sxHeight=360, sCapHeight=560)
    fb.setupPost()
    if joined:
        addOpenTypeFeaturesFromString(fb.font, calt_fea())
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fb.save(str(out_path))
    print(f"Generated {out_path} ({out_path.stat().st_size:,} bytes, {len(order)} glyphs, v{VERSION})")


def main() -> None:
    ap = argparse.ArgumentParser(description="Build UKPreCursive.ttf and UKCursiveJoined.ttf")
    ap.add_argument("--out-dir", type=Path, default=FONT_DIR)
    args = ap.parse_args()
    build_font(args.out_dir / "UKPreCursive.ttf", joined=False)
    build_font(args.out_dir / "UKCursiveJoined.ttf", joined=True)


if __name__ == "__main__":
    main()
