/**
 * Ear tab: Mandarin-L1 minimal-pair gym.
 * Mixed into PhonicsApp.prototype by ../app.js, so `this` is the app instance.
 * Shared state, scope helpers, timers and streak pips live in ../app.js.
 */

export const PairsView = {
  /* ==================== 4. MINIMAL-PAIR EAR GYM (PURE AUDITORY + FIX-IT-NOW + SPEED) ==================== */
  _setupPairRound(direction = 1) {
    const resetPairFlags = () => {
      this.pairPending = null;
      this.pairResult = null;
      this.pairFixMode = false;
      this.pairFixedDone = false;
      this.cardShownMs = Date.now();
    };
    if (direction < 0) {
      const prev = this._prevNav("pairs");
      if (prev) {
        this.currentPair = prev.pairObj;
        this.pairTargetSide = prev.targetSide;
        resetPairFlags();
        this.audio.pickSessionVoice();
        return;
      }
    }
    const existing = direction > 0 ? this._nextExistingNav("pairs") : null;
    if (existing) {
      this.currentPair = existing.pairObj;
      this.pairTargetSide = existing.targetSide;
      resetPairFlags();
      this.audio.pickSessionVoice();
      return;
    }
    const pool = this._scopedPairs();
    this.currentPair = this.store.pickNextItem(pool, "id", "pairStats", this.currentPair?.id);
    this.pairTargetSide = Math.random() < 0.5 ? "left" : "right";
    this._pushNav("pairs", { pairObj: this.currentPair, targetSide: this.pairTargetSide });
    resetPairFlags();
    this.audio.pickSessionVoice();
  },

  _renderPairs(stage) {
    this._stopTimers();
    if (!this.currentPair) this._setupPairRound();
    const mp = this.currentPair;
    const st = this.store.getPairStatus(mp.id);
    const targetWord = mp[this.pairTargetSide].word;
    const pairSolved = (this.pairResult && this.pairResult === this.pairTargetSide) || this.pairFixedDone;
    const cats = [
      { id: "all", label: `All (${this.data.minimalPairs.length})` },
      { id: "v_vs_w", label: "v/w" },
      { id: "r_vs_l", label: "r/l" },
      { id: "th_", label: "th/s/f" },
      { id: "s_vs_z", label: "s/z" },
      { id: "ch_vs_sh", label: "ch/sh" },
      { id: "final_", label: "Endings" },
      { id: "cluster_", label: "Clusters" },
    ];

    stage.innerHTML = `
      <div class="sound-toolbar">
        <div class="sub-pills">
          ${cats
        .map(
          (c) =>
            `<button class="pill-btn pair-cat-btn ${this.pairCategoryFilter === c.id ? "active" : ""}" data-cat="${c.id}" type="button">${c.label}</button>`
        )
        .join("")}
        </div>
        <div class="sub-pills">
          <button id="togglePairPaceBtn" class="pill-btn ${this.pairPace === "speed" ? "active" : ""}" type="button">${this.pairPace === "speed" ? `⚡ ${this.pairSpeedSec}s Speed` : "🐢 Slow"}</button>
        </div>
      </div>
      <div class="blend-card">
        ${this.pairPace === "speed" && !pairSolved && !this.pairFixMode
          ? `<div class="speed-hud"><div class="speed-hud-row"><span>⚡ Quick Ear</span><span id="speedTimerText">⏱️ ${this.pairSpeedSec}.0s</span></div><div class="timer-bar-track"><div id="speedTimerFill" class="timer-bar-fill" style="width:100%"></div></div></div>`
          : ""
        }
        <button id="playMysteryPairBtn" class="btn-primary" type="button">${pairSolved || this.pairFixMode ? `👂 ${mp.title}` : "👂 Listen &amp; Pick"}</button>
        <div class="picture-choice-grid">
          ${["left", "right"]
        .map((side) => {
          const item = mp[side];
          const isSelected = !this.pairResult && this.pairPending === side;
          const isCheckedCard = this.pairResult === side;
          const isTarget = side === this.pairTargetSide;
          let cls = "";
          let verdict = "";
          if (this.pairFixMode && !this.pairFixedDone) {
            if (isTarget) {
              cls = "fixit-target";
              verdict = `<span class="verdict-pill fix">👆 TAP TO FIX</span>`;
            } else if (isCheckedCard) {
              cls = "checked-wrong";
              verdict = `<span class="verdict-pill wrong">❌</span>`;
            }
          } else if (this.pairFixedDone && isTarget) {
            cls = "checked-correct";
            verdict = `<span class="verdict-pill ok">✅ FIXED!</span>`;
          } else if (isCheckedCard) {
            cls = isTarget ? "checked-correct" : "checked-wrong";
            verdict = `<span class="verdict-pill ${isTarget ? "ok" : "wrong"}">${isTarget ? "✅ YES!" : "❌"}</span>`;
          } else if (isSelected) {
            cls = "selected";
            verdict = `<span class="verdict-pill">Selected</span>`;
          }
          const disabled = this.pairFixMode && !this.pairFixedDone && !isTarget;
          // Show clear printed spelling alongside the picture (no spoiler — speaker randomly plays one of the two!)
          const labelHtml = `<span style="font-size:1.7rem;font-weight:800;">${item.word}</span>`;
          return `<button class="pic-choice-btn pair-pick-btn ${cls}" data-side="${side}" ${disabled ? "disabled" : ""} type="button">
                <span class="big-emoji">${item.emoji}</span>
                ${labelHtml}
                ${verdict}
              </button>`;
        })
        .join("")}
        </div>
        ${this.pairFixMode && !this.pairFixedDone
        ? `<div class="feedback-banner fixit">
                <span class="verdict-stamp">🔧</span>
                <span>FIX IT NOW: Speaker said "${targetWord}". Tap "${targetWord}" above to lock in the contrast!</span>
              </div>`
        : pairSolved
          ? `${this._renderStreakPips(st)}
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                <button class="btn-secondary compare-pair-btn" data-word="${mp.left.word}" type="button">🔊 ${mp.left.word}</button>
                <button class="btn-secondary compare-pair-btn" data-word="${mp.right.word}" type="button">🔊 ${mp.right.word}</button>
              </div>`
          : ""
      }
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
          <button id="prevPairBtn" class="btn-secondary" ${this._canPrevNav("pairs") ? "" : "disabled"} type="button">←</button>
          ${!pairSolved && !this.pairFixMode
            ? `<button id="checkPairBtn" class="btn-success" ${!this.pairPending ? "disabled" : ""} type="button">✓ Check</button>`
            : `<button id="nextPairBtn" class="btn-primary" ${this.pairFixMode && !this.pairFixedDone ? "disabled" : ""} type="button">Next Contrast →</button>`
          }
        </div>
      </div>
    `;

    if (this.pairPace === "speed" && !pairSolved && !this.pairFixMode) {
      this.audio.playWord(targetWord, "real");
      this._startSpeedCountdown(this.pairSpeedSec, () => {
        this.store.recordPair(mp.id, false);
        this.pairFixMode = true;
        this.pairFixedDone = false;
        this.audio.playWord(targetWord, "real");
        this.render();
      });
    }

    stage.querySelectorAll(".pair-cat-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._stopTimers();
        this.pairCategoryFilter = btn.dataset.cat;
        this._setupPairRound(1);
        this.render();
      });
    });

    document.getElementById("togglePairPaceBtn").addEventListener("click", () => {
      this._stopTimers();
      this.pairPace = this.pairPace === "speed" ? "relaxed" : "speed";
      this._setupPairRound(1);
      this.render();
    });

    document.getElementById("playMysteryPairBtn").addEventListener("click", () => {
      this.audio.playWord(targetWord, "real");
    });

    stage.querySelectorAll(".pair-pick-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this.pairFixMode && !this.pairFixedDone) {
          if (btn.dataset.side === this.pairTargetSide) {
            this.pairFixedDone = true;
            this.audio.playWord(targetWord, "real");
            this.render();
          }
          return;
        }
        if (this.pairResult) return;
        this.pairPending = btn.dataset.side;
        if (this.pairPace === "speed") {
          this._stopTimers();
          const elapsedMs = Date.now() - this.cardShownMs;
          this.pairResult = btn.dataset.side;
          const ok = this.pairResult === this.pairTargetSide;
          this.store.recordPair(mp.id, ok, { reactionMs: ok ? elapsedMs : null });
          if (!ok) {
            this.pairFixMode = true;
            this.pairFixedDone = false;
          }
          this.audio.playWord(targetWord, "real");
        }
        this.render();
      });
    });

    const checkPairBtn = document.getElementById("checkPairBtn");
    if (checkPairBtn) {
      checkPairBtn.addEventListener("click", () => {
        if (!this.pairPending) return;
        this._stopTimers();
        const elapsedMs = Date.now() - this.cardShownMs;
        this.pairResult = this.pairPending;
        const ok = this.pairResult === this.pairTargetSide;
        this.store.recordPair(mp.id, ok, { reactionMs: ok ? elapsedMs : null });
        if (!ok) {
          this.pairFixMode = true;
          this.pairFixedDone = false;
        }
        this.audio.playWord(targetWord, "real");
        this.render();
      });
    }

    stage.querySelectorAll(".compare-pair-btn").forEach((btn) => {
      btn.addEventListener("click", () => this.audio.playWord(btn.dataset.word, "real"));
    });

    document.getElementById("prevPairBtn").addEventListener("click", () => {
      this._stopTimers();
      this._setupPairRound(-1);
      this.render();
    });
    const nextPairBtn = document.getElementById("nextPairBtn");
    if (nextPairBtn) {
      nextPairBtn.addEventListener("click", () => {
        this._stopTimers();
        this._setupPairRound(1);
        this.render();
      });
    }
  },
};
