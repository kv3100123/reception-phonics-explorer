/**
 * Build tab: silent spelling tiles.
 * Mixed into PhonicsApp.prototype by ../app.js, so `this` is the app instance.
 * Shared state, scope helpers, timers and streak pips live in ../app.js.
 */

export const BuildView = {
  /* ==================== 3. WORD BUILDER (SILENT SEGMENTING ELKONIN BOXES + FIX-IT-NOW) ==================== */
  _setupBuildWord(direction = 1) {
    const resetBuildFlags = () => {
      this.buildFeedback = null;
      this.buildHelpUsed = false;
      this.buildFixMode = false;
      this.buildFixedDone = false;
      this.cardShownMs = Date.now();
    };
    if (direction < 0) {
      const prev = this._prevNav("build");
      if (prev) {
        this.currentWord = prev.wordObj;
        this.buildSlots = Array(prev.wordObj.gpc_segments.length).fill(null);
        this.buildTiles = prev.tiles;
        resetBuildFlags();
        this.audio.pickSessionVoice();
        return;
      }
    }
    const existing = direction > 0 ? this._nextExistingNav("build") : null;
    if (existing) {
      this.currentWord = existing.wordObj;
      this.buildSlots = Array(existing.wordObj.gpc_segments.length).fill(null);
      this.buildTiles = existing.tiles;
      resetBuildFlags();
      this.audio.pickSessionVoice();
      return;
    }
    let pool = this._scopedRealWords().filter((w) => w.gpc_segments.length >= 2);
    if (!pool.length) pool = this._scopedRealWords();
    this.currentWord = this.store.pickNextItem(pool, "word", "wordStats", this.currentWord?.word);
    const segs = this.currentWord.gpc_segments;
    this.buildSlots = Array(segs.length).fill(null);
    resetBuildFlags();
    const needExtras = segs.length >= 6 ? 3 : 4;
    const learnedGpcs = this._learnedPhonemesUpToSelectedWeek()
      .map((p) => p.id)
      .filter((g) => !segs.includes(g));
    const weekGpcs = this._scopedPhonemes()
      .map((p) => p.id)
      .filter((g) => !segs.includes(g));
    // In week_only mode, mix 1-2 target-week distractors with learned earlier sounds so
    // the tile bank always includes both confusable week digraphs AND learned consonants.
    const extras = [];
    const usedExtra = new Set();
    const pickFrom = (arr, limit) => {
      const shuffled = [...arr].sort(() => Math.random() - 0.5);
      for (const g of shuffled) {
        if (extras.length >= limit) break;
        if (!usedExtra.has(g)) {
          usedExtra.add(g);
          extras.push(g);
        }
      }
    };
    if (this.store.state.scopeMode === "week_only" && weekGpcs.length) {
      pickFrom(weekGpcs, Math.min(2, needExtras));
      const earlier = learnedGpcs.filter((g) => !usedExtra.has(g) && !weekGpcs.includes(g));
      pickFrom(earlier, needExtras);
    }
    pickFrom(learnedGpcs, needExtras);
    this.buildTiles = [...segs, ...extras].sort(() => Math.random() - 0.5);
    this._pushNav("build", { wordObj: this.currentWord, tiles: this.buildTiles });
    this.audio.pickSessionVoice();
  },

  _renderBuild(stage) {
    this._stopTimers();
    if (!this.currentWord || !this.buildSlots.length) this._setupBuildWord();
    const w = this.currentWord;
    const st = this.store.getWordStatus(w.word);
    const audioSegs = this._wordAudioSegments(w);
    const usedTileIndices = new Set(
      this.buildSlots.filter((s) => s && typeof s === "object").map((s) => s.tileIdx)
    );
    const solved = this.buildFeedback === "ok" || this.buildFixedDone;

    stage.innerHTML = `
      <div class="blend-card">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:center;">
          ${this.buildHelpUsed || solved ? `<span style="font-size:2.6rem;line-height:1;">${w.emoji}</span>` : ""}
          <button id="playBuildWordBtn" class="btn-primary" type="button">🔊 Hear Word</button>
          ${!solved
            ? `<button id="buildHelpBtn" class="btn-secondary" type="button">${this.buildHelpUsed ? "🐢 Hear Segments Again" : "💡 Help (Picture + Segments)"}</button>`
            : ""
          }
        </div>
        <div style="font-weight:800;color:var(--ink-muted);font-size:0.88rem;">
          ${solved
            ? "Awesome segmenting!"
            : this.buildFixMode
              ? "🔧 FIX IT NOW: Tap any red box to remove it, choose the right sound, then tap ✓ Check!"
              : "Segment the word in your head and tap tiles silently (no tile spoilers!)"
          }
        </div>
        <div class="elkonin-row">
          ${this.buildSlots
        .map(
          (slot, idx) => {
            const val = slot ? slot.gpc : null;
            const postCls = (this.buildFeedback || this.buildFixMode) && val
              ? (val === w.gpc_segments[idx] ? "elkonin-ok" : "elkonin-wrong")
              : "";
            return `<button class="elkonin-slot ${val ? "filled" : ""} ${postCls}" data-slot="${idx}" type="button">${val || ""}</button>`;
          }
        )
        .join("")}
        </div>
        <div class="tile-bank">
          ${this.buildTiles
        .map((t, idx) => {
          const isUsed = usedTileIndices.has(idx);
          return `<button class="builder-tile ${isUsed ? "used" : ""}" data-tile-idx="${idx}" data-gpc="${t}" ${isUsed || solved ? "disabled" : ""} type="button">${t}</button>`;
        })
        .join("")}
        </div>
        ${solved
        ? `${this._renderStreakPips(st)}
            <div class="feedback-banner ok">
              <span class="verdict-stamp">✅</span>
              <span>${this.buildFixedDone ? `FIXED! "${w.word}" (${w.gpc_segments.join(" · ")}) — scheduled for +2 &amp; +5 review!` : `YES! "${w.word}" (${w.gpc_segments.join(" · ")})${this.buildHelpUsed ? " (with help)" : ""}`}</span>
            </div>`
        : this.buildFixMode
          ? `<div class="feedback-banner fixit">
                <span class="verdict-stamp">🔧</span>
                <span>Not quite yet — tap the red box(es) to fix your spelling, then tap ✓ Check!</span>
              </div>`
          : ""
      }
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
          <button id="prevBuildBtn" class="btn-secondary" ${this._canPrevNav("build") ? "" : "disabled"} type="button">←</button>
          ${!solved
            ? `<button id="checkBuildBtn" class="btn-success" ${this.buildSlots.includes(null) ? "disabled" : ""} type="button">✓ Check</button>
               <button id="clearBuildBtn" class="btn-secondary" type="button">↺ Clear</button>`
            : `<button id="nextBuildBtn" class="btn-primary" type="button">Next Word →</button>`
          }
        </div>
      </div>
    `;

    const evaluateBuild = () => {
      const placed = this.buildSlots.map((s) => (s ? s.gpc : ""));
      const ok = placed.join("") === w.word && placed.every((x, i) => x === w.gpc_segments[i]);
      if (ok) {
        if (this.buildFixMode) {
          this.buildFixedDone = true;
          this.buildFeedback = "ok";
        } else {
          const elapsedMs = Date.now() - this.cardShownMs;
          this.buildFeedback = "ok";
          this.store.recordWord(w.word, true, { usedHint: this.buildHelpUsed, reactionMs: this.buildHelpUsed ? null : elapsedMs });
        }
        setTimeout(() => this.audio.playWord(w.word, "real"), 260);
      } else {
        if (!this.buildFixMode) {
          this.store.recordWord(w.word, false);
        }
        this.buildFixMode = true;
        this.buildFeedback = "retry";
        this.audio.playSegmented(audioSegs, { gapSec: 0.3 });
      }
      this.render();
    };

    document.getElementById("playBuildWordBtn").addEventListener("click", () => this.audio.playWord(w.word, "real"));
    const buildHelpBtn = document.getElementById("buildHelpBtn");
    if (buildHelpBtn) {
      buildHelpBtn.addEventListener("click", () => {
        this.buildHelpUsed = true;
        this.audio.playSegmented(audioSegs, { gapSec: 0.3 });
        this.render();
      });
    }

    stage.querySelectorAll(".builder-tile").forEach((btn) => {
      btn.addEventListener("click", () => {
        const g = btn.dataset.gpc;
        const tileIdx = Number(btn.dataset.tileIdx);
        if (usedTileIndices.has(tileIdx) || solved) return;
        const emptyIdx = this.buildSlots.findIndex((s) => s === null);
        // Silent tile tap by design — prevents sound-fishing!
        if (emptyIdx !== -1) {
          this.buildSlots[emptyIdx] = { gpc: g, tileIdx };
          this.buildFeedback = null;
          this.render();
        }
      });
    });

    stage.querySelectorAll(".elkonin-slot").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (solved) return;
        const idx = Number(btn.dataset.slot);
        if (this.buildSlots[idx] !== null) {
          this.buildSlots[idx] = null;
          this.buildFeedback = null;
          this.render();
        }
      });
    });

    const checkBtn = document.getElementById("checkBuildBtn");
    if (checkBtn) checkBtn.addEventListener("click", evaluateBuild);

    const clearBtn = document.getElementById("clearBuildBtn");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        this.buildSlots = Array(w.gpc_segments.length).fill(null);
        this.buildFeedback = null;
        this.render();
      });
    }

    document.getElementById("prevBuildBtn").addEventListener("click", () => {
      this._setupBuildWord(-1);
      this.render();
    });

    const nextBuildBtn = document.getElementById("nextBuildBtn");
    if (nextBuildBtn) {
      nextBuildBtn.addEventListener("click", () => {
        this._setupBuildWord(1);
        this.render();
      });
    }
  },
};
