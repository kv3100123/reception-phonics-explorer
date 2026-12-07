// Printable A4 worksheet logic for app/worksheet.html (styles in app/worksheet.css).
// Moved verbatim from the page's inline <script>; the 4-space indent is kept so every
// template literal, and therefore the generated worksheet HTML, stays byte-identical.
    import { loadAllData, isWeekInScope } from "./data.js";
    import { HANDWRITING_FAMILIES, LETTER_GUIDES } from "./handwriting.js";

    /**
     * Render an authentic TypeTogether Playwrite England Guides handwriting row:
     *   - Solid black model
     *   - Light gray traceable copies in the exact UK primary school font
     *   - Continuous 4-line blank writing space using non-breaking spaces in Playwrite Guides
     */
    function renderUkHandwritingRow(text, style, { traceCopies = 2, compact = false } = {}) {
      const cls = style === "joined" ? "script-joined" : style === "semi" ? "script-semi" : "script-school";
      const sep = "\u00A0\u00A0\u00A0";
      const traces = Array.from({ length: traceCopies }, () => `${sep}${text}`).join("");
      return `
        <div class="hw-line-box ${compact ? "compact" : ""} ${cls === "script-school" ? "box-school" : ""}">
          <i class="hw-guide band1"></i><i class="hw-guide band2"></i><i class="hw-guide band3"></i>
          <i class="hw-guide sky"></i><i class="hw-guide grass1"></i><i class="hw-guide grass2"></i><i class="hw-guide ground"></i>
          <div class="hw-line-text ${cls}"><span class="hw-model">${text}</span><span class="hw-trace">${traces}</span></div>
        </div>
      `;
    }

    function renderSoundButtonWord(w) {
      return `
        <div class="sb-segments">
          ${w.gpc_segments
            .map(
              (seg, i) => `
              <div class="sb-seg">
                <span class="sb-letter">${seg}</span>
                ${w.sound_buttons[i] === "dash" ? '<span class="sb-dash"></span>' : '<span class="sb-dot"></span>'}
              </div>`
            )
            .join("")}
        </div>`;
    }

    function shuffleArray(arr) {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }

    function buildWeeklySheet(data, weekId, style, randomized = false) {
      const wk = data.weekMeta[weekId] || data.weekMeta["p3_w5"];
      const rawGpcs = (wk.gpcs || []).map((id) => data.phonemeMap[id]).filter(Boolean);
      const weekGpcs = randomized ? shuffleArray(rawGpcs) : rawGpcs;
      const rawCews = (wk.cew_read || []).map((wd) => data.cews.find((c) => c.word === wd)).filter(Boolean);
      const weekCews = randomized ? shuffleArray(rawCews) : rawCews;

      const schoolSet = new Set(wk.school_words || []);
      const wkWords = data.realWords.filter((w) => w.unlock_week === wk.id);
      const orderedWords = randomized
        ? shuffleArray(wkWords)
        : [
            ...wkWords.filter((w) => schoolSet.has(w.word)),
            ...wkWords.filter((w) => !schoolSet.has(w.word)),
          ];
      const traceWords = orderedWords.filter((w) => w.word.length <= 6).slice(0, 6);

      const usedEm = new Set();
      const spellWords = [];
      for (const w of orderedWords) {
        if (spellWords.length >= 4) break;
        if (w.gpc_segments.length < 2 || w.gpc_segments.length > 4 || usedEm.has(w.emoji)) continue;
        usedEm.add(w.emoji);
        spellWords.push(w);
      }

      const styleTag =
        style === "joined"
          ? "UK Joined Cursive (Playwrite GB J)"
          : style === "semi"
            ? "UK Print + Flick (Playwrite GB S)"
            : "UK Reception Pre-Cursive (UKPreCursive)";

      const page1 = `
        <section class="a4-page">
          <header class="sheet-header">
            <div>
              <h1 class="sheet-title">${wk.label} · Phonics &amp; UK Cursive Sheet</h1>
              <p class="sheet-subtitle">UK Reception (ULS)${wk.school_term ? ` · ${wk.school_term}` : ""} · ${styleTag} · Page 1 of 2</p>
            </div>
            <div class="name-date-box">
              <span>Name: <span class="blank-line"></span></span>
              <span>Date: <span class="blank-line" style="min-width:18mm;"></span></span>
            </div>
          </header>

          ${weekGpcs.length
            ? `<div class="section-bar">
                <h2>1. Say the Pure Sound, Trace &amp; Write on UK 4-Line Guides</h2>
                <span>Trace the light grey letters, then write on the blank line</span>
              </div>
              <div class="trace-rows">
                ${weekGpcs
                  .map((p) => `
                    <div class="trace-row-card">
                      <div class="trace-row-meta">
                        <div class="trace-row-label"><span>${p.grapheme}</span> <span style="font-size:11pt;">${p.uls_emoji || ""}</span></div>
                        <div class="trace-row-patter"><b>${p.uls_word || ""}</b> — ${p.uls_action || ""}</div>
                      </div>
                      ${renderUkHandwritingRow(p.grapheme, style, { traceCopies: p.grapheme.length > 2 ? 2 : 3, compact: true })}
                    </div>`)
                  .join("")}
              </div>`
            : ""
          }

          ${weekCews.length
            ? `<div class="section-bar">
                <h2>2. Common Exception ("Tricky") Words — Read, Trace &amp; Copy</h2>
                <span>Sight-read without sounding out!</span>
              </div>
              <div class="trace-rows">
                ${weekCews
                  .map((c) => `
                    <div class="trace-row-card">
                      <div class="trace-row-meta">
                        <div class="trace-row-label"><span>⭐ ${c.word}</span></div>
                        <div class="trace-row-patter">${c.note}</div>
                      </div>
                      ${renderUkHandwritingRow(c.word, style, { traceCopies: 2, compact: true })}
                    </div>`)
                  .join("")}
              </div>`
            : ""
          }

          <div class="section-bar">
            <h2>${weekCews.length ? "3" : "2"}. Say the Picture, Segment &amp; Write in Sound Boxes</h2>
            <span>One sound per box (● = 1 letter · ▬ = 2–3 letters)</span>
          </div>
          <div class="elkonin-sheet-grid">
            ${spellWords
              .map(
                (w) => `
                <div class="elkonin-sheet-card">
                  <div style="display:flex;align-items:center;gap:2.5mm;">
                    <span class="elkonin-sheet-emoji">${w.emoji}</span>
                    <span style="font-size:7.5pt;color:#94A3B8;font-weight:700;">(${w.gpc_segments.length} sounds)</span>
                  </div>
                  <div class="elkonin-sheet-boxes">
                    ${w.sound_buttons
                      .map((sb) => `<div class="elkonin-box-cell ${sb === "dash" ? "wide" : ""}">${sb === "dash" ? '<span class="sb-dash"></span>' : '<span class="sb-dot"></span>'}</div>`)
                      .join("")}
                  </div>
                </div>`
              )
              .join("")}
          </div>

          <footer class="sheet-footer">
            <span>Reception Phonics Explorer · UK ULS (${wk.id.toUpperCase()})</span>
            <span>${styleTag} · Pure sounds (no '-uh')</span>
          </footer>
        </section>`;

      const page2 = `
        <section class="a4-page">
          <header class="sheet-header">
            <div>
              <h1 class="sheet-title">${wk.label} · Decodable Word Practice Sheet</h1>
              <p class="sheet-subtitle">Tap each sound button (● / ▬), blend smoothly, tick ☐, then trace &amp; write in UK Cursive · Page 2 of 2</p>
            </div>
            <div class="name-date-box">
              <span>Score: ____ / ${traceWords.length}</span>
            </div>
          </header>

          <div class="section-bar">
            <h2>Decode First (Zero Picture Spoilers!), Then Trace &amp; Write Each Word</h2>
            <span>${wk.school_words?.length ? `Core words: ${wk.school_words.slice(0, 6).join(", ")}` : wk.focus}</span>
          </div>

          <div class="word-practice-grid">
            ${traceWords
              .map(
                (w) => `
                <div class="word-practice-row">
                  <div class="sb-word-box">${renderSoundButtonWord(w)}</div>
                  ${renderUkHandwritingRow(w.word, style, { traceCopies: 1 })}
                  <div class="tick-box">
                    <span class="tick-square"></span>
                    <span>Read</span>
                  </div>
                </div>`
              )
              .join("")}
          </div>

          <div class="section-bar">
            <h2>Bonus Reading Challenge · Extra ${wk.label} Words</h2>
            <span>Tick ☐ each word your child blends independently!</span>
          </div>
          <div class="fluency-grid">
            ${orderedWords
              .slice(traceWords.length, traceWords.length + 8)
              .map(
                (w) => `
                <div class="fluency-card">
                  <div class="fluency-top-row"><span>${w.unlock_week.toUpperCase()}</span><span class="tick-square" style="width:4.8mm;height:4.8mm;"></span></div>
                  ${renderSoundButtonWord(w)}
                </div>`
              )
              .join("")}
          </div>

          <footer class="sheet-footer">
            <span>Reception Phonics Explorer · UK ULS (${wk.id.toUpperCase()})</span>
            <span>BBC posture · Dynamic Tripod Grip · Sound out left-to-right!</span>
          </footer>
        </section>`;

      return page1 + page2;
    }

    function buildFluencySheet(data, weekId, randomized = false) {
      const wk = data.weekMeta[weekId] || data.weekMeta["p3_w5"];
      const scopedReal = data.realWords.filter((w) =>
        isWeekInScope(w.unlock_week, wk.id, "cumulative", data.weekOrder)
      );
      const scopedAliens = data.alienWords.filter((w) =>
        isWeekInScope(w.unlock_week, wk.id, "cumulative", data.weekOrder)
      );
      const scopedCews = data.cews.filter((c) =>
        isWeekInScope(c.unlock_week, wk.id, "cumulative", data.weekOrder)
      );

      let pickedReal = [];
      if (randomized) {
        pickedReal = shuffleArray(scopedReal).slice(0, 20);
      } else {
        const revReal = [...scopedReal].reverse();
        const seenGpc = new Set();
        for (const w of revReal) {
          if (pickedReal.length >= 20) break;
          const primary = w.gpc_segments.find((g) => g.length > 1) || w.gpc_segments[0];
          if (!seenGpc.has(primary) || pickedReal.length >= 12) {
            seenGpc.add(primary);
            pickedReal.push(w);
          }
        }
      }
      const pickedAliens = (randomized ? shuffleArray(scopedAliens) : [...scopedAliens].reverse()).slice(0, 8);
      const pickedCews = (randomized ? shuffleArray(scopedCews) : [...scopedCews].reverse()).slice(0, 8);

      return `
        <section class="a4-page">
          <header class="sheet-header">
            <div>
              <h1 class="sheet-title">Cumulative Reading Fluency &amp; Alien Check (Up to ${wk.label})</h1>
              <p class="sheet-subtitle">Zero picture spoilers · Sound out ● / ▬ and blend aloud · Tick ☐ each mastered word</p>
            </div>
            <div class="name-date-box">
              <span>Name: <span class="blank-line"></span></span>
              <span>Date: <span class="blank-line" style="min-width:18mm;"></span></span>
            </div>
          </header>

          <div class="section-bar">
            <h2>1. Real Decodable Words (20 Mixed Words — No Guessing!)</h2>
            <span>Covers cumulative sounds up to ${wk.label}</span>
          </div>
          <div class="fluency-grid">
            ${pickedReal
              .map(
                (w) => `
                <div class="fluency-card">
                  <div class="fluency-top-row"><span>${w.unlock_week.toUpperCase()}</span><span class="tick-square" style="width:4.8mm;height:4.8mm;"></span></div>
                  ${renderSoundButtonWord(w)}
                </div>`
              )
              .join("")}
          </div>

          <div class="section-bar">
            <h2>2. 🛸 Alien Words Check (UK Phonics Screening Style — Pure Blending!)</h2>
            <span>Silly names have no meaning — purely test phonics decoding</span>
          </div>
          <div class="fluency-grid">
            ${pickedAliens
              .map(
                (w) => `
                <div class="fluency-card alien">
                  <div class="fluency-top-row"><span>🛸 Alien</span><span class="tick-square" style="width:4.8mm;height:4.8mm;"></span></div>
                  ${renderSoundButtonWord(w)}
                </div>`
              )
              .join("")}
          </div>

          <div class="section-bar">
            <h2>3. ⭐ Tricky Words (CEWs) — Quick Sight-Read</h2>
            <span>Read whole word in under 2 seconds!</span>
          </div>
          <div class="fluency-grid">
            ${pickedCews
              .map(
                (c) => `
                <div class="fluency-card cew" style="min-height:15.5mm;">
                  <div class="fluency-top-row"><span>⭐ CEW</span><span class="tick-square" style="width:4.8mm;height:4.8mm;"></span></div>
                  <div style="font-size:15.5pt;font-weight:800;color:#92400E;">${c.word}</div>
                </div>`
              )
              .join("")}
          </div>

          <footer class="sheet-footer">
            <span>Reception Phonics Explorer · Anti-Overfitting Fluency Check</span>
            <span>Real: ___/20 · Aliens: ___/8 · Tricky: ___/${pickedCews.length}</span>
          </footer>
        </section>`;
    }

    function buildFamiliesPack(style) {
      const styleTag =
        style === "joined"
          ? "UK Joined Cursive (Playwrite GB J)"
          : style === "semi"
            ? "UK Print + Flick (Playwrite GB S)"
            : "UK Reception Pre-Cursive (UKPreCursive)";
      return HANDWRITING_FAMILIES.map(
        (fam, idx) => `
        <section class="a4-page">
          <header class="sheet-header">
            <div>
              <h1 class="sheet-title">${fam.emoji} ${fam.name} Family (${fam.letters.join("  ")})</h1>
              <p class="sheet-subtitle">UK Top-School Handwriting Pack · ${styleTag} · Page ${idx + 1} of 4</p>
            </div>
            <div class="name-date-box">
              <span>Name: <span class="blank-line"></span></span>
            </div>
          </header>

          <div class="section-bar">
            <h2>Movement Rule: ${fam.desc}</h2>
            <span>Trace grey letters first, then write neatly inside the 4 lines</span>
          </div>

          <div class="trace-rows" style="gap:${fam.letters.length >= 8 ? "1.6mm" : "3mm"};">
            ${fam.letters
              .map((ch) => {
                const def = LETTER_GUIDES[ch];
                return `
                <div class="trace-row-card" style="padding:${fam.letters.length >= 8 ? "1.1mm 2.2mm" : "2mm 2.5mm"};">
                  <div class="trace-row-meta">
                    <div class="trace-row-label"><span>${ch}</span></div>
                    <div class="trace-row-patter">“${def ? def.patter : ""}”</div>
                  </div>
                  ${renderUkHandwritingRow(ch, style, { traceCopies: 3, compact: fam.letters.length >= 8 })}
                </div>`;
              })
              .join("")}
          </div>

          <footer class="sheet-footer">
            <span>${fam.zhName} · ${fam.zhTip}</span>
          </footer>
        </section>`
      ).join("");
    }

    function buildFlashcardsSheet(data, weekId, randomized = false) {
      const wk = data.weekMeta[weekId] || data.weekMeta["p3_w5"];
      const scoped = data.phonemes.filter((p) =>
        isWeekInScope(p.unlock_week, wk.id, "phase_all", data.weekOrder)
      );
      const baseList = scoped.length ? scoped : data.phonemes;
      const list = randomized ? shuffleArray(baseList) : baseList;
      const perPage = 12;
      const pages = [];
      for (let i = 0; i < list.length; i += perPage) {
        const chunk = list.slice(i, i + perPage);
        pages.push(`
          <section class="a4-page">
            <header class="sheet-header">
              <div>
                <h1 class="sheet-title">✂️ Cut-Out Zero-Spoiler Sound Flashcards (Phase ${wk.phase})</h1>
                <p class="sheet-subtitle">Lowercase only (matching UK Reception sound cards) · Cut along dashed lines · Page ${Math.floor(i / perPage) + 1} of ${Math.ceil(list.length / perPage)}</p>
              </div>
            </header>
            <div class="flashcard-cut-grid">
              ${chunk
                .map(
                  (p) => `
                  <div class="flashcard-cut-cell">
                    <div class="flashcard-cut-big">${p.grapheme}</div>
                    <div class="flashcard-cut-note">${p.unlock_week.toUpperCase()}${Array.isArray(p.variants) && p.variants.length > 1 ? " · 2 sounds!" : p.grapheme.length > 1 ? ` · ${p.grapheme.length} letters = 1 sound` : ""}</div>
                  </div>`
                )
                .join("")}
            </div>
            <footer class="sheet-footer">
              <span>Zero-Spoiler Flashcard Drill: Show card silently → child produces pure sound → check!</span>
              <span>Reception Phonics Explorer · UK ULS</span>
            </footer>
          </section>`);
      }
      return pages.join("");
    }

    async function init() {
      const data = await loadAllData();
      const params = new URLSearchParams(window.location.search);
      const typeSel = document.getElementById("wsTypeSel");
      const weekSel = document.getElementById("wsWeekSel");
      const styleSel = document.getElementById("wsStyleSel");
      const weekWrap = document.getElementById("wsWeekWrap");
      const root = document.getElementById("sheetsRoot");

      for (const ph of data.curriculum.phases) {
        const grp = document.createElement("optgroup");
        grp.label = ph.title;
        for (const wk of ph.weeks) {
          const opt = document.createElement("option");
          opt.value = wk.id;
          opt.textContent = wk.label;
          grp.appendChild(opt);
        }
        weekSel.appendChild(grp);
      }

      const rawStyle = params.get("style");
      typeSel.value = params.get("type") || "weekly";
      weekSel.value = params.get("week") || data.curriculum.latest_school_week || "p3_w5";
      styleSel.value = rawStyle === "joined" || rawStyle === "semi" ? rawStyle : "school";

      let randomized = params.get("random") === "1";

      const render = () => {
        const t = typeSel.value;
        const w = weekSel.value;
        const s = styleSel.value;
        weekWrap.style.display = t === "families" ? "none" : "inline-flex";
        if (t === "weekly") root.innerHTML = buildWeeklySheet(data, w, s, randomized);
        else if (t === "fluency") root.innerHTML = buildFluencySheet(data, w, randomized);
        else if (t === "families") root.innerHTML = buildFamiliesPack(s);
        else if (t === "flashcards") root.innerHTML = buildFlashcardsSheet(data, w, randomized);
        document.body.dataset.wsReady = "1";
      };

      // Wait for local Playwrite UK fonts to finish loading before rendering/printing
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      typeSel.addEventListener("change", () => { randomized = false; render(); });
      weekSel.addEventListener("change", () => { randomized = false; render(); });
      styleSel.addEventListener("change", render);
      document.getElementById("wsShuffleBtn").addEventListener("click", () => { randomized = true; render(); });
      document.getElementById("wsResetBtn").addEventListener("click", () => { randomized = false; render(); });
      document.getElementById("wsPrintBtn").addEventListener("click", () => window.print());
      render();
    }

    init().catch((err) => {
      document.getElementById("sheetsRoot").innerHTML = `<p style="color:#b91c1c;font-weight:800;">Failed to load worksheet: ${err.message}</p>`;
    });
