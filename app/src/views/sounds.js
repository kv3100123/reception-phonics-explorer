/**
 * Sounds tab shell: sub-mode bar, filtered GPC pool, ULS action card (shared by Flashcards and Wall).
 * Mixed into PhonicsApp.prototype by ../app.js, so `this` is the app instance.
 * Shared state, scope helpers, timers and streak pips live in ../app.js.
 */

export const SoundsView = {
  /* ==================== 1. SOUNDS: FLASHCARDS · BLIND QUIZ · WALL ==================== */
  _filteredSoundPool() {
    const scoped = this._scopedPhonemes();
    if (this.soundKindFilter === "single") {
      const singles = scoped.filter((p) => (p.gpc_kind || (p.grapheme.length === 1 ? "single" : "digraph")) === "single");
      return singles.length ? singles : scoped;
    }
    if (this.soundKindFilter === "combo") {
      const combos = scoped.filter((p) => (p.gpc_kind || (p.grapheme.length === 1 ? "single" : "digraph")) !== "single");
      return combos.length ? combos : scoped;
    }
    if (this.soundKindFilter === "needs_practice") {
      const weak = this.store.getDrillTargets(scoped, "id", "gpcStats");
      return weak.length ? weak : scoped;
    }
    return scoped;
  },

  _renderSounds(stage) {
    this._stopTimers();
    const scopedGpcs = this._scopedPhonemes();
    const summary = this.store.getProgressSummary(this._scopedRealWords(), scopedGpcs);
    const combosCount = scopedGpcs.filter((p) => p.grapheme.length > 1).length;
    const singlesCount = scopedGpcs.length - combosCount;
    const weakCount = this.store.getDrillTargets(scopedGpcs, "id", "gpcStats").length;

    const subModeBar = `
      <div class="sub-pills">
        <button class="pill-btn sound-sub-btn ${this.soundSubMode === "flashcards" ? "active" : ""}" data-smode="flashcards" type="button">🃏 Flashcards</button>
        <button class="pill-btn sound-sub-btn ${this.soundSubMode === "quiz" ? "active" : ""}" data-smode="quiz" type="button">🎯 Quiz</button>
        <button class="pill-btn sound-sub-btn ${this.soundSubMode === "wall" ? "active" : ""}" data-smode="wall" type="button">🧱 Wall</button>
      </div>
    `;

    const kindFilterBar = `
      <div class="sub-pills">
        <button class="pill-btn sound-kind-btn ${this.soundKindFilter === "all" ? "active" : ""}" data-kind="all" type="button">All (${scopedGpcs.length})</button>
        <button class="pill-btn sound-kind-btn ${this.soundKindFilter === "single" ? "active" : ""}" data-kind="single" type="button">Letters (${singlesCount})</button>
        <button class="pill-btn sound-kind-btn ${this.soundKindFilter === "combo" ? "active" : ""}" data-kind="combo" ${combosCount ? "" : "disabled"} type="button">Combos (${combosCount})</button>
        ${weakCount ? `<button class="pill-btn sound-kind-btn ${this.soundKindFilter === "needs_practice" ? "active" : ""}" data-kind="needs_practice" type="button">🔁 Retry (${weakCount})</button>` : ""}
      </div>
    `;

    if (this.soundSubMode === "flashcards") {
      this._renderSoundFlashcards(stage, subModeBar, kindFilterBar, summary);
    } else if (this.soundSubMode === "quiz") {
      this._renderSoundQuiz(stage, subModeBar, kindFilterBar, summary);
    } else {
      this._renderSoundWall(stage, subModeBar, summary);
    }

    stage.querySelectorAll(".sound-sub-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._stopTimers();
        this.soundSubMode = btn.dataset.smode;
        this.flashSpeedState = "idle";
        this.quizSpeedState = "idle";
        this.render();
      });
    });

    stage.querySelectorAll(".sound-kind-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._stopTimers();
        this.soundKindFilter = btn.dataset.kind;
        this.currentFlashGpc = null;
        this.flashRevealed = false;
        this.flashSpeedState = "idle";
        this.currentSoundQuiz = null;
        this.soundQuizPending = null;
        this.soundQuizResult = null;
        this.quizSpeedState = "idle";
        this.render();
      });
    });

    const openProgBtn = document.getElementById("openSoundProgressBtn");
    if (openProgBtn) openProgBtn.addEventListener("click", () => this._openDrawer());
  },

  _renderUlsActionCard(p) {
    if (Array.isArray(p.variants) && p.variants.length) {
      return `
        <div class="uls-action-box" style="flex-direction:column;align-items:stretch;gap:8px;">
          <div style="font-weight:800;font-size:0.9rem;color:#92400E;">📚 UK Reception ULS — Practice BOTH pronunciations:</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${p.variants
          .map(
            (v) => `<button class="word-chip variant-play-btn" data-var="${p.id}_${v.variant}" type="button" style="flex:1;min-width:190px;justify-content:flex-start;">
                  <span style="font-size:1.5rem;">${v.uls_emoji || "🔊"}</span>
                  <span style="text-align:left;"><b>${v.uls_word || v.variant}</b> (/${v.ipa}/)<br/><span style="font-size:0.78rem;color:var(--ink-muted);font-weight:600;">${v.uls_action || v.example}</span></span>
                </button>`
          )
          .join("")}
          </div>
        </div>`;
    }
    return `
      <div class="uls-action-box">
        <span class="uls-action-emoji">${p.uls_emoji || "🏫"}</span>
        <div>
          <div style="font-weight:800;color:var(--ink);">${p.uls_word || p.grapheme} <span style="color:var(--ink-muted);font-weight:700;">(/${p.ipa}/ · ${p.unlock_week.toUpperCase()})</span></div>
          <div style="font-size:0.9rem;color:var(--ink-muted);font-weight:700;margin-top:2px;">School action: ${p.uls_action || p.example_hint}</div>
        </div>
      </div>`;
  },
};
