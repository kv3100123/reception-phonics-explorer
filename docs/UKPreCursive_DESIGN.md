---
title: "UK Pre-Cursive — Font Design Document"
version: "9.1"
date: 2026-11-29
status: "active"
files:
  generator: scripts/generate_precursive_font.py
  fonts: [app/fonts/UKPreCursive.ttf, app/fonts/UKCursiveJoined.ttf]
  specimens: [docs/font/UKPreCursive_v9_specimen.png]
---

# UK Pre-Cursive — Font Design Document

> **v9.1 Tuning Note (2026-11-29)**: Calibrated further against UK Reception `ck e u r / to into` pre-cursive proportions while keeping **all vertical 4-line guide metrics identical** (`XH = 360`, ascender `583`, `t = 552`, descender `-250`, `hhea/OS2` `680 / -290`): calmer near-upright posture (`SLANT = 0.045`, ~2.6°), crisper stroke (`R = 25.0`, `50 UPM = 0.139 xh` for airier counters), shorter stem-hugging concave lead-ins (`lead_dx` factor `0.62`, `ENTRY_STEM` 76°), tidier rounded exits (`stem_exit = 108`, `bowl_exit = 104`), and refined `c, k, e, u, r, t, o, n` skeletons.

This font is the handwriting model for the phonics app and the printable worksheets. It is drawn to
match standard UK Reception pre-cursive school script, so what a learner traces at home matches
classroom phonics sheets.

![Specimen](font/UKPreCursive_v9_specimen.png)

---

## 1. What the school uses (the reference)

### 1.1 Which font it is

The school's home-learning PDFs record the fonts they use:

| Reference Sheet | Embedded font | Used for |
|---|---|---|
| Phase 3 W3–W4 reference | `CCWCursiveWriting23` | the large model letters (`ch sh th ng`, `ai ee igh oa`, `was you`) |
| Phase 3 W4 reference | `XCCWJoined23a` | the small pre-cursive instruction text |
| Earlier sheets | (none) | cursive letters are pasted pictures, not font text |

"CCW Cursive Writing" was sold through cursivewriting.org, which now redirects to Linkpen
Handwriting Fonts. Linkpen's own upgrade table says *Cursive 23 → Linkpen 9b*. Linkpen 9b's published
feature list matches the school sheets on every point we could check (table in §1.3).

**We do not copy any commercial font.** UK Pre-Cursive is drawn from scratch:
we measured UK Reception pre-cursive *proportions and letter features* (heights, weight, slant, where lead-ins and
exits start and end, which letters have loops) and drew our own skeletons to those numbers. No outlines
were extracted, traced or overlaid.

### 1.2 Target Pre-Cursive Proportions

Measured on 4× reference renders (1 x-height = 158 px).
All values are in **x-heights (xh)**.

| Property | Reference | UK Pre-Cursive v9 |
|---|---|---|
| Ascender (b d h k l) | 1.62 xh | 1.62 xh (583 units) |
| `t` height | ≈ 1.55 xh | 1.53 xh (552) |
| Descender (g j p q y) | 0.70 xh | 0.69 xh (−250) |
| Stroke weight | 0.165 xh (monoline, round ends) | 0.158 xh (57 units, round pen) |
| Slant | ≈ 5° | 5.1° (shear 0.09) |
| i/j dot | centre 1.30 xh, ⌀ 1.2 × stroke | centre 1.30 xh, ⌀ 1.22 × stroke |
| Lead-in start | on the baseline, almost flat | on the baseline, 8° |
| Lead-in meets the letter | stem/bowl side at ≈ 0.45–0.55 xh | 0.48 xh |
| Exit tip | 0.20–0.22 xh, rising ≈ 35° | 0.21 xh, 36° |
| `o w v r` exit | short bar on the top line | bar at x-height − 14 units |
| Gap between letters | overlapping to ≈ 0.12 xh apart | ≈ 0.01 xh (just touching) |

Word widths (ink extent in xh), school / ours:

| ai | ee | igh | oa | was | you | ch | sh | th | ng | c | h | s | o | w | y | u |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2.41 / 2.63 | 2.26 / 2.43 | 3.68 / 4.08 | 3.27 / 2.92 | 5.27 / 4.68 | 4.99 / 4.34 | 3.34 / 3.12 | 3.47 / 3.14 | 2.94 / 2.68 | 3.30 / 3.08 | 1.48 / 1.44 | 1.74 / 1.69 | 1.61 / 1.46 | 1.63 / 1.49 | 1.94 / 1.79 | 1.47 / 1.41 | 1.72 / 1.64 |

Mean ratio 0.95; every word within ±13 %. The school's spacing varies pair by pair (`ai`, `ee`, `igh`
overlap, `ch` has a gap), so with one uniform rule some pairs come out a little wider and some a
little narrower.

### 1.3 Letter features (school ⇄ Linkpen 9b list ⇄ ours)

| Feature | School PDFs | Ours |
|---|---|---|
| Lead-ins on every lower-case letter | yes | yes |
| Tail loops on g j y | yes (round teardrop, ends just past the stem) | yes |
| Top loops on b d h k l | no | no |
| `b` closed with an out-flick | yes | yes |
| `f` looped at top and bottom | yes | yes |
| `k` with a loop | yes | yes |
| `o` with a top out-flick (σ) | yes | yes |
| `p` closed with an out-flick | yes | yes |
| `q` straight descender | yes ("quit") | yes |
| `s` with an out-flick | yes | yes |
| `v` pointed, flick at the top | yes | yes |
| `w` rounded bottoms, flick at the top | yes (font text "was") | yes |
| `x`, `z` straight, no out-flick | yes | yes |
| Capitals | plain print | plain print |

(Side-by-side reference comparison image is archived locally under gitignored `inputs/font_refs/`.)

---

## 2. Metrics

UPM 1000. "Ink" = outer edge of the stroke; "centre-line" = the pen path (ink − pen radius).

```
 ink y
  583  ─────────────── sky line        (ascender  b d f h k l)
  552                  t top
  468       ●          i / j dot centre
  360  ─────────────── grass top       (x-height)
    0  ═══════════════ grass baseline  (letters sit here)
 -250  ─────────────── ground line     (descender f g j p q y)
 hhea / OS2: ascent 680, descent −290, line gap 0, sxHeight 360, sCapHeight 560
```

### 2.1 Fitting the 4-line guides to the font

Both the worksheet boxes and the app's Write canvas centre one line of text in a box of height H,
with `line-height: 1` and font size F. With ascent 680 / descent 290 the baseline sits at

    baseline = (H − F)/2 + 0.695·F + translateY

and any font height h (in units) sits at `baseline − (h/1000)·F`.

| Where | F / H | baseline | x-height | sky (583) | ground (−250) |
|---|---|---|---|---|---|
| Worksheet `.hw-line-box` (19.5 mm and 17.5 mm boxes) | 0.691 | 66.3 % | 41.4 % | 26.05 % | 83.55 % |
| App Write canvas (`.write-canvas-shell.script-school`) | ≈ 0.675 | 65.4 % | 41.1 % | 26.0 % | 82.2 % |

The worksheet lines are solid `<i class="hw-guide">` rectangles, not a CSS gradient. Chrome prints
multi-stop hard gradients as shadings that Apple's PDF engine (Preview, iPad) draws wrongly: three of
the four lines disappeared. If the metrics change, recompute the percentages with the formula above.
Comments in `app/worksheet.css` and `app/styles.css` point back here.

---

## 3. Construction

### 3.1 Skeletons and Hobby splines

Each letter is one or more strokes; each stroke is a short list of **knots** `(x, y, direction°)`.
The curve between knots is Hobby's spline (the METAFONT/MetaPost algorithm, tension 1). Knots with
explicit tangents give calm, natural curves from a handful of numbers, so a letter is readable as a
recipe, e.g. the `n` arch: *leave the stem at (0, 196) heading 72°, top at (124, x-height) heading 0°,
come down at (248, 238) heading −90°.*

Body coordinates are upright. The 5.1° slant is a shear `x' = x + 0.09·y` applied when the stroke is
inked, so it stays consistent everywhere and joins at the same height stay aligned.

### 3.2 Pen

A round pen of radius 28.5 sweeps the curve (union of small capsules). This is monoline with round
ends, like the school font. Where a stroke ends *inside* another stroke (a lead-in arriving at a stem,
an arch leaving a stem, a bowl closing into its stem) the pen is tapered to 80 % over the last
30–60 units, so junctions never form dark blobs. Polygons are converted to TrueType quadratic contours
with sharp turns kept as corners.

### 3.3 Lead-ins, exits and spacing (the pre-cursive system)

Every lower-case letter = **lead-in + body + exit**.

* **Lead-in** starts on the baseline at x = 34 (cap bottom on the line), heading 8°, and rises as a
  concave curve to the letter's *entry knot*. Its horizontal run is `0.95·Δy + 12`, capped at 235
  (v x z use 175 so their lead-ins stay steep, as on the school sheets).
  * stems (i j l t n m h r u y p b k w): touches the stem's left side at 0.48 xh, heading 62°.
    The stem itself starts with a round end at the top — no pointed retrace.
  * bowls (a c d g o q): touches the bowl's left side at mid-height, tangent (92°).
  * `e`, `f`: the lead-in flows straight on into the crossbar / the up-stroke of the top loop.
  * `s`: rises to the s's upper-left, tangent.
  * `v x z`: rises to the top-left corner of the first stroke.
* **Exit**
  * *baseline exit* (most letters): the last down-stroke makes a small round turn on the baseline and
    flicks up to (W, 0.21 xh) heading 36°;
  * *bowl exit* (b p s): leaves the bottom of the bowl along the baseline into the same flick;
  * *tail exit* (g j y): the loop's up-stroke crosses the stem just under the baseline and stops in a
    short flick at 0.13 xh;
  * *top exit* (o r v w): a short bar on the top line;
  * *none* (q x z).
* **Spacing.** The pre-cursive font has no joining rules. Each advance is set so that the next
  letter's lead-in starts just after the previous exit tip (`OVERLAP = −25`: the tip ends 25 units
  before the next glyph's origin, leaving ≈ 2 units of white between the two round ends). After a top
  exit the next lead-in starts directly under the bar's end. Letters therefore just touch or nearly
  touch, as on the school sheets.

### 3.4 The joined companion (`UKCursiveJoined.ttf`)

Same bodies, three forms per letter, chosen by OpenType `calt`:

| Form | Used after | Lead-in starts at |
|---|---|---|
| `x` (default) | start of word, capitals, q x z | baseline (as pre-cursive) |
| `x.join` | any baseline-exit letter | the previous exit tip (0, 0.21 xh, 36°) — the join is C1-continuous |
| `x.top` | o r v w | the top line (0, x-height − 14, 0°) |

Single letters render identically to `UKPreCursive.ttf`, while multi-letter digraphs/trigraphs (`ai`, `ee`, `igh`, `oa`, `oo`, `ar`, `or`, `ur`, etc.) and words join continuously via `calt` (with break letters `q`, `x`, `z` kept unjoined to match the school's PDFs). Wired into the app Write tab (`script-school`) and printable A4 worksheets.

---

## 4. Letter specification

Formation phrases are the school's ULS patter where it exists. Widths are centre-line body widths.

| Letter | Family | Formation (patter) | Lead-in meets | Exit | Shape notes |
|---|---|---|---|---|---|
| c | curly | Around the curl to sit on the line | bowl side | baseline flick from the bowl bottom | top end turns back down slightly; bowl half-width 114 |
| a | curly | Around, up, down and flick | bowl side | stem flick | bowl's right side is the stem; bowl half-width 114 |
| d | curly | Around, all the way up to the sky, down and flick | bowl side | stem flick | as `a`, stem to 583 |
| o | curly | Around all the way and flick at the top | bowl side | top bar | round: half-width 140, bar runs 24 past the bowl |
| g | curly | Around, up, all the way down underground and give it a tail | bowl side | tail | loop 126 wide, bottom at −250 |
| q | curly | Around, up, all the way down underground | bowl side | none | straight descender, round end |
| e | curly | Across and over, curl around to sit on the line | flows into crossbar | baseline flick | crossbar rises 30–40°; eye width ×1.22 |
| s | curly | Up and over, slither around the other way | upper-left, tangent | bowl exit | top end hooks down at the right; bottom curls up at the left; width ×1.45 |
| f | curly | (looped f) lead in, loop up to the sky, straight down underground, loop back to the line and flick | flows into top loop | baseline flick | top loop 92 wide, bottom loop as `g`; the lead-in and the exit cross the stem near the baseline |
| l | ladder | Start in the sky, straight down and flick | stem side | stem flick | |
| i | ladder | Short down, flick, lift and give it a dot | stem side | stem flick | dot at 1.30 xh |
| t | ladder | Down from near the sky and round, lift and across | stem side | stem flick | top 552; crossbar 10 under x-height, from −86 to +104 |
| u | ladder | Down, round, up, down and flick | stem side | stem flick | left stroke curls up into the right stem at 0.58 xh; stems 232 apart |
| j | ladder | Down underground, curve a tail, lift and dot | stem side | tail | |
| y | ladder | Down, round, up, all the way down underground and give it a tail | stem side | tail | `u` shape + tail |
| r | robot | Down, bounce back up and over | stem side | top bar | shoulder leaves the stem at 0.54 xh |
| n | robot | Down, bounce up, over, down and flick | stem side | stem flick | arch 248 wide, leaves the stem at 0.54 xh |
| m | robot | Down, bounce up, over, down, bounce up, over, down and flick | stem side | stem flick | two arches of 206 |
| h | robot | Start in the sky, straight down, bounce up, over, down and flick | stem side | stem flick | `n` arch on a 583 stem |
| b | robot | Start in the sky, straight down, bounce up and round | stem side | bowl exit | closed bowl 206 wide |
| p | robot | Down underground, bounce all the way up and round | stem side | bowl exit | stem from x-height to −250 |
| k | robot | Start in the sky, down, bounce to the middle, loop and kick | stem side | baseline flick | small loop at the x-height, leg kicks out from the stem |
| v | zigzag | Zig down to the grass, zag up and flick | top-left | top bar | pointed bottom, straight arms |
| w | zigzag | Down, up, down, up and flick | stem side | top bar | rounded bottoms (as the school's "was"), centre stroke to the top, 348 wide |
| x | zigzag | Diagonal down-right, lift, diagonal down-left | top-left | none | two straight diagonals, 196 wide |
| z | zigzag | Straight across, diagonal down-left, straight across | top-left | none | 204 wide, no tail |

Patter note: the school's ULS phrases for `f` ("…lift and across") and `q` ("…flick up") describe
print forms. The school's own font draws a looped `f` and a straight `q`, and so do we. The app's
pre-cursive phrases (`prePatter` in `app/src/handwriting.js`) for f and q were updated to match the
letters; the worksheet still prints the school's ULS phrase.

### Capitals, digits, punctuation

Simple print forms on a 560 cap height, same pen and slant, widened 10 % (capitals) / 4 % (digits)
for a rounder, friendlier look. Covered: A–Z, 0–9, `. , ! ? ' " ’ - – : ; ( ) / + = &` and space
(no-break space maps to space).

---

## 5. Files

| File | Role |
|---|---|
| `scripts/generate_precursive_font.py` | the generator; sections follow this document |
| `app/fonts/UKPreCursive.ttf` | unjoined pre-cursive reference font (no `calt`) |
| `app/fonts/UKCursiveJoined.ttf` | joined pre-cursive font (`calt`) used by the Write tab and worksheets (`script-school`) |
| `app/src/worksheet.js`, `app/worksheet.css` | 4-line guide rectangles (built in JS) and their font-fitted positions (CSS) |
| `app/styles.css`, `app/src/views/write.js` | Write canvas guide fitted to the font (`script-school`) |
| `app/src/handwriting.js` | formation phrases (f, q updated) |
| `docs/font/*.png` | specimen and school comparison |
| `.trash/` | previous generators and fonts (v7, v8) |

## 6. Build and check

```bash
.venv/bin/python scripts/generate_precursive_font.py      # writes both fonts to app/fonts/
.venv/bin/python scripts/export_worksheets_pdf.py         # re-exports worksheets/01..05
.venv/bin/python -m unittest -v tests/test_system.py      # 4 tests; bump CACHE_NAME in app/sw.js first
```

Checking a change:

1. Build to a scratch folder with `--out-dir`, render the same words as the school crops at the same
   x-height (font-size = x-height px / 0.36), and compare side by side.
2. Compare word widths with the table in §1.2 (target ratio 0.95–1.05).
3. Open the exported PDFs in Preview (Apple's engine, as on the iPad), not only in Chrome.

Tuning knobs (top of the generator): `R` (weight), `SLANT`, `Y_MERGE` (where lead-ins land),
`Y_EXIT`/`A_EXIT` (exit tip), `OVERLAP` (letter spacing), `RX_A`/`RX_O`/`ARCH`/`U_W` (widths).
Changing `YA` or `YD` means refitting the guide percentages (§2.1).

## 7. Known differences from the school's font

* Drawn independently, so it is close but not pixel-identical; the curves are our own.
* The school font's spacing varies pair by pair (some pairs touch, `ch` has a small gap). Ours uses
  one uniform rule.
* The `T1_W1–T2_W2` pictures (not font text) show a pointed `w` and some letters without lead-ins;
  we follow the real font text in T2_W3/T2_W4 (rounded `w`, lead-ins on every letter).
* Capitals and digits are not in the school samples; they are our own simple print forms.

## 8. Version history

| Version | Date | Change |
|---|---|---|
| v7 | 2026-11 | first generator (hand-tuned Béziers, joined) — replaced |
| v8 | 2026-11-28 | rewrite: Hobby splines, round pen, joined `calt`, worksheet guide fix |
| v9 | 2026-11-28 | "school model": proportions measured from the school PDFs; unjoined pre-cursive by default; lead-ins meet stems at half height; looped f, round g/j/y loops, straight q x z; heavier 0.158 xh stroke; descender −250; joined companion font; guides refitted |
