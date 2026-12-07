/**
 * Aliens tab: pseudo-word decoding.
 * Mixed into PhonicsApp.prototype by ../app.js, so `this` is the app instance.
 * Shared state, scope helpers, timers and streak pips live in ../app.js.
 */

const ALIEN_SVGS = [
  `<svg viewBox="0 0 90 90" width="84" height="84"><circle cx="45" cy="48" r="32" fill="#A78BFA"/><circle cx="34" cy="42" r="7" fill="#fff"/><circle cx="56" cy="42" r="7" fill="#fff"/><circle cx="34" cy="42" r="3.5" fill="#1E293B"/><circle cx="56" cy="42" r="3.5" fill="#1E293B"/><path d="M34 59 q11 9 22 0" fill="none" stroke="#1E293B" stroke-width="3.5" stroke-linecap="round"/><line x1="45" y1="16" x2="45" y2="6" stroke="#7C3AED" stroke-width="4"/><circle cx="45" cy="5" r="5" fill="#FBBF24"/></svg>`,
  `<svg viewBox="0 0 90 90" width="84" height="84"><rect x="16" y="20" width="58" height="54" rx="26" fill="#34D399"/><circle cx="45" cy="42" r="10" fill="#fff"/><circle cx="45" cy="42" r="5" fill="#1E293B"/><path d="M33 60 q12 8 24 0" fill="none" stroke="#1E293B" stroke-width="3.5" stroke-linecap="round"/><line x1="28" y1="22" x2="22" y2="9" stroke="#059669" stroke-width="4"/><line x1="62" y1="22" x2="68" y2="9" stroke="#059669" stroke-width="4"/><circle cx="22" cy="8" r="4.5" fill="#F472B6"/><circle cx="68" cy="8" r="4.5" fill="#F472B6"/></svg>`,
  `<svg viewBox="0 0 90 90" width="84" height="84"><ellipse cx="45" cy="50" rx="34" ry="28" fill="#38BDF8"/><circle cx="32" cy="44" r="6.5" fill="#fff"/><circle cx="45" cy="39" r="6.5" fill="#fff"/><circle cx="58" cy="44" r="6.5" fill="#fff"/><circle cx="32" cy="44" r="3" fill="#1E293B"/><circle cx="45" cy="39" r="3" fill="#1E293B"/><circle cx="58" cy="44" r="3" fill="#1E293B"/><path d="M36 60 q9 7 18 0" fill="none" stroke="#1E293B" stroke-width="3.5" stroke-linecap="round"/></svg>`,
];

export const AliensView = {
  /* ==================== 5. ALIEN WORD CHALLENGE (ONE-SCREEN ZERO-SPOILER DECODE) ==================== */
  _pickAlienWord(direction = 1) {
    if (direction < 0) {
      const prev = this._prevNav("alien");
      if (prev) {
        this.currentAlien = prev;
        this.alienRevealed = false;
        this.alienHelpLevel = 0;
        this.alienFixMode = false;
        this.cardShownMs = Date.now();
        this.audio.pickSessionVoice();
        return;
      }
    }
    const existing = direction > 0 ? this._nextExistingNav("alien") : null;
    if (existing) {
      this.currentAlien = existing;
      this.alienRevealed = false;
      this.alienHelpLevel = 0;
      this.alienFixMode = false;
      this.cardShownMs = Date.now();
      this.audio.pickSessionVoice();
      return;
    }
    const allPool = this._scopedAlienWords();
    const weakPool = this.store.getDrillTargets(allPool, "word", "wordStats");
    const pool = this.alienFilterWeak && weakPool.length ? weakPool : allPool;
    if (this.alienFilterWeak && !weakPool.length) this.alienFilterWeak = false;
    this.currentAlien = this.store.pickNextItem(pool, "word", "wordStats", this.currentAlien?.word);
    this._pushNav("alien", this.currentAlien);
    this.alienRevealed = false;
    this.alienHelpLevel = 0;
    this.alienFixMode = false;
    this.cardShownMs = Date.now();
    this.audio.pickSessionVoice();
  },

  _renderAliens(stage) {
    this._stopTimers();
    const allPool = this._scopedAlienWords();
    const weakCount = this.store.getDrillTargets(allPool, "word", "wordStats").length;
    if (!this.currentAlien) this._pickAlienWord();
    const a = this.currentAlien;
    const st = this.store.getWordStatus(a.word);
    const audioSegs = this._wordAudioSegments(a);
    const svg = ALIEN_SVGS[a.word.length % ALIEN_SVGS.length];
    const showSegments = this.alienHelpLevel >= 1 || this.alienRevealed || this.alienFixMode;
    const allowTileAudio = this.alienHelpLevel >= 2 || this.alienRevealed || this.alienFixMode;
    const usedHint = this.alienHelpLevel > 0;

    stage.innerHTML = `
      <div class="sound-toolbar">
        <div class="sub-pills">
          <span class="pill-btn active">🛸 Alien Screening (${allPool.length})</span>
          ${weakCount ? `<button id="toggleAlienWeakBtn" class="pill-btn ${this.alienFilterWeak ? "active" : ""}" type="button">🔥 Weak (${weakCount})</button>` : ""}
        </div>
        <div class="sub-pills">
          <button id="toggleAlienPaceBtn" class="pill-btn ${this.alienPace === "speed" ? "active" : ""}" type="button">${this.alienPace === "speed" ? `⚡ ${this.alienSpeedSec}s Speed` : "🐢 Slow"}</button>
        </div>
      </div>
      <div class="blend-card">
        ${this.alienPace === "speed" && !this.alienRevealed && !this.alienFixMode
          ? `<div class="speed-hud"><div class="speed-hud-row"><span>⚡ Quick Alien Decode</span><span id="speedTimerText">⏱️ ${this.alienSpeedSec}.0s</span></div><div class="timer-bar-track"><div id="speedTimerFill" class="timer-bar-fill" style="width:100%"></div></div></div>`
          : ""
        }
        <div style="display:flex;align-items:center;gap:14px;">
          <div>${svg}</div>
          <span class="alien-badge">🛸 Alien · ${a.unlock_week.toUpperCase()}</span>
        </div>
        ${showSegments
          ? `<div class="grapheme-row">
              ${a.gpc_segments
                .map(
                  (g, i) => `<button class="phoneme-btn-card alien-seg-btn" data-seg-idx="${i}" data-gpc="${audioSegs[i]}" ${allowTileAudio ? "" : "disabled"} type="button">
                        <span class="phoneme-letter">${g}</span>
                        ${a.sound_buttons[i] === "dash" ? '<span class="sound-dash"></span>' : '<span class="sound-dot"></span>'}
                      </button>`
                )
                .join("")}
            </div>`
          : `<div class="blind-word-card">${a.word}</div>`
        }
        ${!this.alienRevealed && !this.alienFixMode
          ? `<div style="font-weight:800;color:var(--ink-muted);font-size:0.9rem;">Decode this silly alien name aloud first — no spoilers!</div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                <button id="prevAlienBtn" class="btn-secondary" ${this._canPrevNav("alien") ? "" : "disabled"} type="button">←</button>
                ${this.alienHelpLevel < 2 ? `<button id="alienHelpBtn" class="btn-secondary" type="button">💡 Help (${this.alienHelpLevel + 1}/2)</button>` : ""}
                <button id="revealAlienBtn" class="btn-primary" type="button">👁️ Check &amp; Hear</button>
              </div>`
          : this.alienFixMode
            ? `<div class="feedback-banner fixit">
                  <span class="verdict-stamp">🔧</span>
                  <span>FIX IT NOW: Listen to the smooth blend of "${a.word}", say the alien name clearly once, then confirm!</span>
                </div>
                <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                  <button id="blendAlienBtn" class="btn-secondary" type="button">🌊 Hear Blend</button>
                  <button id="alienFixedBtn" class="btn-success" type="button">✅ Decoded Smoothly → Next</button>
                </div>`
            : `${this._renderStreakPips(st)}
                <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                  <button id="sayAlienBtn" class="btn-secondary" type="button">🔊 Hear</button>
                  <button id="blendAlienBtn" class="btn-secondary" type="button">🌊 Blend</button>
                  <button id="alienOkBtn" class="btn-success" type="button">${usedHint ? "✅ Decoded (Helped)" : `⭐ Decoded! (${Math.min(3, (st.streak || 0) + 1)}/3)`}</button>
                  <button id="alienRetryBtn" class="btn-secondary" type="button">❌ Missed / Fix Now</button>
                </div>`
        }
      </div>
    `;

    const highlightAlienStep = (step) => {
      stage.querySelectorAll(".alien-seg-btn").forEach((el, idx) => {
        el.classList.toggle("active-sound", step === "word" || idx === step);
      });
    };

    if (this.alienPace === "speed" && !this.alienRevealed && !this.alienFixMode) {
      this._startSpeedCountdown(this.alienSpeedSec, () => {
        this.store.recordWord(a.word, false);
        this.alienRevealed = true;
        this.alienFixMode = true;
        this.audio.playContinuousBlend(audioSegs, { word: a.word, type: "alien", onStep: highlightAlienStep });
        this.render();
      });
    }

    if (allowTileAudio) {
      stage.querySelectorAll(".alien-seg-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.segIdx);
          highlightAlienStep(idx);
          this.audio.playPhoneme(btn.dataset.gpc);
          setTimeout(() => highlightAlienStep(-1), 380);
        });
      });
    }

    const toggleWeak = document.getElementById("toggleAlienWeakBtn");
    if (toggleWeak) {
      toggleWeak.addEventListener("click", () => {
        this.alienFilterWeak = !this.alienFilterWeak;
        this.currentAlien = null;
        this.render();
      });
    }
    const togglePace = document.getElementById("toggleAlienPaceBtn");
    if (togglePace) {
      togglePace.addEventListener("click", () => {
        this._stopTimers();
        this.alienPace = this.alienPace === "speed" ? "relaxed" : "speed";
        this.alienRevealed = false;
        this.alienFixMode = false;
        this.alienHelpLevel = 0;
        this.cardShownMs = Date.now();
        this.render();
      });
    }
    const helpBtn = document.getElementById("alienHelpBtn");
    if (helpBtn) {
      helpBtn.addEventListener("click", () => {
        this._stopTimers();
        this.alienHelpLevel = Math.min(2, this.alienHelpLevel + 1);
        this.render();
      });
    }
    const revealAlienBtn = document.getElementById("revealAlienBtn");
    if (revealAlienBtn) {
      revealAlienBtn.addEventListener("click", () => {
        this._stopTimers();
        this.alienRevealElapsedMs = Date.now() - this.cardShownMs;
        this.alienRevealed = true;
        this.audio.playWord(a.word, "alien");
        this.render();
      });
    }
    const blendBtn = document.getElementById("blendAlienBtn");
    if (blendBtn) {
      blendBtn.addEventListener("click", () => {
        this.audio.playContinuousBlend(audioSegs, { word: a.word, type: "alien", onStep: highlightAlienStep });
      });
    }
    const sayBtn = document.getElementById("sayAlienBtn");
    if (sayBtn) {
      sayBtn.addEventListener("click", () => {
        highlightAlienStep("word");
        this.audio.playWord(a.word, "alien");
        setTimeout(() => highlightAlienStep(-1), 600);
      });
    }
    const prevBtn = document.getElementById("prevAlienBtn");
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        this._stopTimers();
        this._pickAlienWord(-1);
        this.render();
      });
    }
    const okBtn = document.getElementById("alienOkBtn");
    if (okBtn) {
      okBtn.addEventListener("click", () => {
        this.store.recordWord(a.word, true, { usedHint, reactionMs: usedHint ? null : this.alienRevealElapsedMs || null });
        this._pickAlienWord(1);
        this.render();
      });
    }
    const retryBtn = document.getElementById("alienRetryBtn");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        this.store.recordWord(a.word, false);
        this.alienFixMode = true;
        this.audio.playContinuousBlend(audioSegs, { word: a.word, type: "alien", onStep: highlightAlienStep });
        this.render();
      });
    }
    const fixedBtn = document.getElementById("alienFixedBtn");
    if (fixedBtn) {
      fixedBtn.addEventListener("click", () => {
        this.alienFixMode = false;
        this._pickAlienWord(1);
        this.render();
      });
    }
  },
};
