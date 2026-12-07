/**
 * Tricky tab: CEW Sight Flash + Listen & Spot quiz.
 * Mixed into PhonicsApp.prototype by ../app.js, so `this` is the app instance.
 * Shared state, scope helpers, timers and streak pips live in ../app.js.
 */

const CEW_PHRASES = {
  the: ["the", "cat", "sat", "on", "the", "mat"],
  to: ["go", "to", "the", "top"],
  into: ["hop", "into", "the", "bed"],
  no: ["no", "mud", "on", "the", "rug"],
  I: ["I", "can", "sit", "on", "the", "mat"],
  go: ["go", "to", "the", "bus"],
  me: ["sit", "with", "me", "on", "the", "mat"],
  we: ["we", "can", "jog", "in", "the", "sun"],
  be: ["I", "can", "be", "quick"],
  he: ["he", "sat", "on", "the", "rock"],
  she: ["she", "got", "the", "red", "hat"],
  was: ["the", "dog", "was", "wet"],
  you: ["can", "you", "see", "the", "moon"],
  they: ["they", "can", "go", "to", "the", "shop"],
  all: ["all", "the", "men", "sat"],
  are: ["we", "are", "at", "the", "farm"],
  my: ["my", "dog", "can", "run"],
  her: ["she", "met", "her", "cat"],
  said: ["he", "said", "yes", "to", "me"],
  have: ["I", "have", "the", "green", "frog"],
  like: ["I", "like", "the", "big", "ship"],
  so: ["the", "sun", "was", "so", "hot"],
  do: ["do", "go", "to", "the", "top"],
  some: ["get", "some", "milk", "in", "the", "jug"],
  come: ["come", "to", "see", "the", "ship"],
  were: ["they", "were", "in", "the", "tent"],
  there: ["there", "was", "the", "frog", "on", "the", "log"],
  little: ["the", "little", "bug", "sat", "on", "the", "log"],
  one: ["one", "red", "bus", "in", "town"],
  when: ["when", "can", "we", "go", "out"],
  out: ["go", "out", "in", "the", "rain"],
  what: ["what", "was", "in", "the", "box"],
};

export const TrickyView = {
  /* ==================== 6. TRICKY WORDS (CEW — ZERO-SPOILER SIGHT FLASH & SPOT QUIZ) ==================== */
  _pickTrickyWord(list, direction = 1) {
    if (direction < 0) {
      const prev = this._prevNav("tricky");
      if (prev) {
        this.currentTricky = prev;
        this.trickyRevealed = false;
        this.trickyFixMode = false;
        this.trickyShowPhrase = false;
        this.cardShownMs = Date.now();
        if (this.trickySubMode === "quiz") this._setupTrickyQuiz(list);
        this.audio.pickSessionVoice();
        return;
      }
    }
    const existing = direction > 0 ? this._nextExistingNav("tricky") : null;
    if (existing) {
      this.currentTricky = existing;
      this.trickyRevealed = false;
      this.trickyFixMode = false;
      this.trickyShowPhrase = false;
      this.cardShownMs = Date.now();
      if (this.trickySubMode === "quiz") this._setupTrickyQuiz(list);
      this.audio.pickSessionVoice();
      return;
    }
    this.currentTricky = this.store.pickNextItem(list, "word", "wordStats", this.currentTricky?.word);
    this._pushNav("tricky", this.currentTricky);
    this.trickyRevealed = false;
    this.trickyFixMode = false;
    this.trickyShowPhrase = false;
    this.cardShownMs = Date.now();
    if (this.trickySubMode === "quiz") this._setupTrickyQuiz(list);
    this.audio.pickSessionVoice();
  },

  _setupTrickyQuiz(list) {
    const cur = this.currentTricky || list[0];
    const pool = list.length >= 4 ? list : this.data.cews;
    const distractors = pool
      .filter((c) => c.word !== cur.word)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    this.trickyQuizChoices = [cur, ...distractors].sort(() => Math.random() - 0.5);
    this.trickyQuizPending = null;
    this.trickyQuizResult = null;
    this.trickyQuizFixMode = false;
    this.trickyQuizFixedDone = false;
    this.cardShownMs = Date.now();
  },

  _renderTricky(stage) {
    this._stopTimers();
    const allList = this._scopedCews();
    const weakList = this.store.getDrillTargets(allList, "word", "wordStats");
    const list = this.trickyFilterWeak && weakList.length ? weakList : allList;
    if (this.trickyFilterWeak && !weakList.length) this.trickyFilterWeak = false;

    if (!this.currentTricky || !list.some((c) => c.word === this.currentTricky.word)) {
      this._pickTrickyWord(list, 1);
      this.trickyQuizChoices = [];
    }
    const cur = this.currentTricky;
    const st = this.store.getWordStatus(cur.word);
    const trickySet = new Set(cur.tricky_indices);
    const revealedLetters = [...cur.word]
      .map((ch, idx) => (trickySet.has(idx) ? `<span class="tricky-letter">${ch}</span>` : `<span>${ch}</span>`))
      .join("");
    const phraseTokens = CEW_PHRASES[cur.word] || [];
    const cewSet = new Set(this.data.cews.map((c) => c.word));

    if (this.trickySubMode === "quiz" && (!this.trickyQuizChoices.length || !this.trickyQuizChoices.some((c) => c.word === cur.word))) {
      this._setupTrickyQuiz(list);
    }

    const toolbarHtml = `
      <div class="sound-toolbar">
        <div class="sub-pills">
          <button class="pill-btn tricky-mode-btn ${this.trickySubMode === "flash" ? "active" : ""}" data-tmode="flash" type="button">🃏 Sight Flash</button>
          <button class="pill-btn tricky-mode-btn ${this.trickySubMode === "quiz" ? "active" : ""}" data-tmode="quiz" type="button">🎯 Spot Quiz</button>
        </div>
        <div class="sub-pills">
          ${weakList.length
            ? `<button id="toggleTrickyWeakBtn" class="pill-btn ${this.trickyFilterWeak ? "active" : ""}" type="button">🔥 Weak (${weakList.length})</button>`
            : ""
          }
          <button id="toggleTrickyPaceBtn" class="pill-btn ${this.trickyPace === "speed" ? "active" : ""}" type="button">${this.trickyPace === "speed" ? `⚡ ${this.trickySpeedSec}s Speed` : "🐢 Slow"}</button>
        </div>
      </div>
    `;

    const quizSolved = (this.trickyQuizResult && this.trickyQuizResult === cur.word) || this.trickyQuizFixedDone;

    stage.innerHTML = `
      ${toolbarHtml}
      ${this.trickySubMode === "quiz"
        ? `<div class="blend-card">
              ${this.trickyPace === "speed" && !quizSolved && !this.trickyQuizFixMode
                ? `<div class="speed-hud"><div class="speed-hud-row"><span>⚡ Quick Spot</span><span id="speedTimerText">⏱️ 4.0s</span></div><div class="timer-bar-track"><div id="speedTimerFill" class="timer-bar-fill" style="width:100%"></div></div></div>`
                : ""
              }
              <button id="playCewQuizBtn" class="btn-primary" type="button">🔊 Hear Tricky Word</button>
              <div class="picture-choice-grid">
                ${this.trickyQuizChoices
          .map((c) => {
            const isSelected = !this.trickyQuizResult && this.trickyQuizPending === c.word;
            const isCheckedCard = this.trickyQuizResult === c.word;
            const isTarget = c.word === cur.word;
            let cls = "";
            let verdict = "";
            if (this.trickyQuizFixMode && !this.trickyQuizFixedDone) {
              if (isTarget) {
                cls = "fixit-target";
                verdict = `<span class="verdict-pill fix">👆 TAP TO FIX</span>`;
              } else if (isCheckedCard) {
                cls = "checked-wrong";
                verdict = `<span class="verdict-pill wrong">❌</span>`;
              }
            } else if (this.trickyQuizFixedDone && isTarget) {
              cls = "checked-correct";
              verdict = `<span class="verdict-pill ok">✅ FIXED!</span>`;
            } else if (isCheckedCard) {
              cls = isTarget ? "checked-correct" : "checked-wrong";
              verdict = `<span class="verdict-pill ${isTarget ? "ok" : "wrong"}">${isTarget ? "✅ YES!" : "❌"}</span>`;
            } else if (isSelected) {
              cls = "selected";
              verdict = `<span class="verdict-pill">Selected</span>`;
            }
            const disabled = this.trickyQuizFixMode && !this.trickyQuizFixedDone && !isTarget;
            return `<button class="pic-choice-btn cew-quiz-choice ${cls}" data-choice="${c.word}" style="min-height:92px;" ${disabled ? "disabled" : ""} type="button">
                      <span style="font-size:2.1rem;font-weight:800;">${c.word}</span>
                      ${verdict}
                    </button>`;
          })
          .join("")}
              </div>
              ${this.trickyQuizFixMode && !this.trickyQuizFixedDone
          ? `<div class="feedback-banner fixit">
                      <span class="verdict-stamp">🔧</span>
                      <span>FIX IT NOW: Tap "${cur.word}" above to lock it in (+2 &amp; +5 review scheduled)!</span>
                    </div>`
          : quizSolved
            ? `${this._renderStreakPips(st)}
                <div class="feedback-banner ok">
                  <span class="verdict-stamp">✅</span>
                  <span>${this.trickyQuizFixedDone ? `FIXED! "${cur.word}" — read it aloud once more!` : `YES! "${cur.word}"`}</span>
                </div>`
            : ""
        }
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                <button id="prevCewQuizBtn" class="btn-secondary" ${this._canPrevNav("tricky") ? "" : "disabled"} type="button">←</button>
                ${!quizSolved && !this.trickyQuizFixMode
                  ? `<button id="checkCewQuizBtn" class="btn-success" ${!this.trickyQuizPending ? "disabled" : ""} type="button">✓ Check</button>`
                  : `<button id="nextCewQuizBtn" class="btn-primary" ${this.trickyQuizFixMode && !this.trickyQuizFixedDone ? "disabled" : ""} type="button">Next Word →</button>`
                }
              </div>
            </div>`
        : `<div class="blend-card">
              ${this.trickyPace === "speed" && !this.trickyRevealed && !this.trickyFixMode
                ? `<div class="speed-hud"><div class="speed-hud-row"><span>⚡ Sight Flash (${this.trickySpeedSec}s)</span><span id="speedTimerText">⏱️ ${this.trickySpeedSec}.0s</span></div><div class="timer-bar-track"><div id="speedTimerFill" class="timer-bar-fill" style="width:100%"></div></div></div>`
                : ""
              }
              <div class="tricky-word-display">${this.trickyRevealed || this.trickyFixMode ? revealedLetters : `<span>${cur.word}</span>`}</div>
              ${!this.trickyRevealed && !this.trickyFixMode
          ? `<div style="font-weight:800;color:var(--ink-muted);font-size:0.9rem;">Sight-read the whole word aloud first — no sounding out!</div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                <button id="prevCewLearnBtn" class="btn-secondary" ${this._canPrevNav("tricky") ? "" : "disabled"} type="button">←</button>
                <button id="revealCewBtn" class="btn-primary" type="button">👁️ Reveal &amp; Hear</button>
              </div>`
          : this.trickyFixMode
            ? `<div class="feedback-banner fixit">
                  <span class="verdict-stamp">🔧</span>
                  <span>FIX IT NOW: Look at the coral tricky part (${cur.note}), read "${cur.word}" aloud clearly once, then confirm!</span>
                </div>
                <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                  <button id="playCewBtn" class="btn-secondary" type="button">🔊 Hear "${cur.word}"</button>
                  <button id="cewFixedBtn" class="btn-success" type="button">✅ Read It Right → Next</button>
                </div>`
            : `${this._renderStreakPips(st)}
                <div style="color:var(--ink-muted);font-weight:700;font-size:0.9rem;">${cur.note}</div>
                ${this.trickyShowPhrase && phraseTokens.length
                  ? `<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center;">
                      ${phraseTokens
                        .map((tok) => `<button class="word-chip phrase-token-btn" data-token="${tok}" data-type="${cewSet.has(tok) ? "cew" : "real"}" style="${tok === cur.word ? "border-color:var(--coral);background:#FFF0EC;" : ""}" type="button">${tok}</button>`)
                        .join("")}
                      <button id="playFullPhraseBtn" class="pill-btn active" type="button">▶️</button>
                    </div>`
                  : ""
                }
                <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                  <button id="playCewBtn" class="btn-secondary" type="button">🔊 Hear</button>
                  ${phraseTokens.length && !this.trickyShowPhrase ? `<button id="showCewPhraseBtn" class="btn-secondary" type="button">📖 Phrase</button>` : ""}
                  <button id="cewMasteredBtn" class="btn-success" type="button">⭐ Got It! (${Math.min(3, (st.streak || 0) + 1)}/3)</button>
                  <button id="cewMissedBtn" class="btn-secondary" type="button">❌ Missed / Fix Now</button>
                </div>`
        }
            </div>`
      }
    `;

    // Wire toolbar controls
    stage.querySelectorAll(".tricky-mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._stopTimers();
        this.trickySubMode = btn.dataset.tmode;
        this.trickyRevealed = false;
        this.trickyFixMode = false;
        if (this.trickySubMode === "quiz") this._setupTrickyQuiz(list);
        this.render();
      });
    });

    const toggleWeak = document.getElementById("toggleTrickyWeakBtn");
    if (toggleWeak) {
      toggleWeak.addEventListener("click", () => {
        this.trickyFilterWeak = !this.trickyFilterWeak;
        this.currentTricky = null;
        this.render();
      });
    }

    const togglePace = document.getElementById("toggleTrickyPaceBtn");
    if (togglePace) {
      togglePace.addEventListener("click", () => {
        this._stopTimers();
        this.trickyPace = this.trickyPace === "speed" ? "relaxed" : "speed";
        this.trickyRevealed = false;
        this.trickyFixMode = false;
        this.cardShownMs = Date.now();
        this.render();
      });
    }

    const stepTricky = (delta) => {
      this._stopTimers();
      this._pickTrickyWord(list, delta);
      this.render();
    };

    // Timed Speed triggers for Tricky Flash & Quiz
    if (this.trickySubMode === "flash" && this.trickyPace === "speed" && !this.trickyRevealed && !this.trickyFixMode) {
      this._startSpeedCountdown(this.trickySpeedSec, () => {
        this.store.recordWord(cur.word, false);
        this.trickyRevealed = true;
        this.trickyFixMode = true;
        this.audio.playWord(cur.word, "cew");
        this.render();
      });
    }
    if (this.trickySubMode === "quiz" && this.trickyPace === "speed" && !quizSolved && !this.trickyQuizFixMode) {
      this.audio.playWord(cur.word, "cew");
      this._startSpeedCountdown(4, () => {
        this.store.recordWord(cur.word, false);
        this.trickyQuizFixMode = true;
        this.trickyQuizFixedDone = false;
        this.audio.playWord(cur.word, "cew");
        this.render();
      });
    }

    const revealCewBtn = document.getElementById("revealCewBtn");
    if (revealCewBtn) {
      revealCewBtn.addEventListener("click", () => {
        this._stopTimers();
        this.trickyRevealElapsedMs = Date.now() - this.cardShownMs;
        this.trickyRevealed = true;
        this.audio.playWord(cur.word, "cew");
        this.render();
      });
    }
    const playCewBtn = document.getElementById("playCewBtn");
    if (playCewBtn) playCewBtn.addEventListener("click", () => this.audio.playWord(cur.word, "cew"));
    const showPhraseBtn = document.getElementById("showCewPhraseBtn");
    if (showPhraseBtn) {
      showPhraseBtn.addEventListener("click", () => {
        this.trickyShowPhrase = true;
        this.render();
      });
    }
    const prevCewLearnBtn = document.getElementById("prevCewLearnBtn");
    if (prevCewLearnBtn) prevCewLearnBtn.addEventListener("click", () => stepTricky(-1));

    const cewMasteredBtn = document.getElementById("cewMasteredBtn");
    if (cewMasteredBtn) {
      cewMasteredBtn.addEventListener("click", () => {
        this.store.recordWord(cur.word, true, { reactionMs: this.trickyRevealElapsedMs || null });
        stepTricky(1);
      });
    }
    const cewMissedBtn = document.getElementById("cewMissedBtn");
    if (cewMissedBtn) {
      cewMissedBtn.addEventListener("click", () => {
        this.store.recordWord(cur.word, false);
        this.trickyFixMode = true;
        this.audio.playWord(cur.word, "cew");
        this.render();
      });
    }
    const cewFixedBtn = document.getElementById("cewFixedBtn");
    if (cewFixedBtn) {
      cewFixedBtn.addEventListener("click", () => {
        this.trickyFixMode = false;
        stepTricky(1);
      });
    }

    stage.querySelectorAll(".phrase-token-btn").forEach((btn) => {
      btn.addEventListener("click", () => this.audio.playWord(btn.dataset.token, btn.dataset.type));
    });
    const playPhraseBtn = document.getElementById("playFullPhraseBtn");
    if (playPhraseBtn) {
      playPhraseBtn.addEventListener("click", () => {
        phraseTokens.forEach((tok, idx) => {
          setTimeout(() => this.audio.playWord(tok, cewSet.has(tok) ? "cew" : "real"), idx * 540);
        });
      });
    }

    const playQuizBtn = document.getElementById("playCewQuizBtn");
    if (playQuizBtn) playQuizBtn.addEventListener("click", () => this.audio.playWord(cur.word, "cew"));

    stage.querySelectorAll(".cew-quiz-choice").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this.trickyQuizFixMode && !this.trickyQuizFixedDone) {
          if (btn.dataset.choice === cur.word) {
            this.trickyQuizFixedDone = true;
            this.audio.playWord(cur.word, "cew");
            this.render();
          }
          return;
        }
        if (this.trickyQuizResult) return;
        this.trickyQuizPending = btn.dataset.choice;
        if (this.trickyPace === "speed") {
          // Instant judgment in Speed mode
          this._stopTimers();
          const elapsedMs = Date.now() - this.cardShownMs;
          this.trickyQuizResult = btn.dataset.choice;
          const ok = this.trickyQuizResult === cur.word;
          this.store.recordWord(cur.word, ok, { reactionMs: ok ? elapsedMs : null });
          if (!ok) {
            this.trickyQuizFixMode = true;
            this.trickyQuizFixedDone = false;
          }
          this.audio.playWord(cur.word, "cew");
        }
        this.render();
      });
    });

    const checkQuizBtn = document.getElementById("checkCewQuizBtn");
    if (checkQuizBtn) {
      checkQuizBtn.addEventListener("click", () => {
        if (!this.trickyQuizPending) return;
        this._stopTimers();
        const elapsedMs = Date.now() - this.cardShownMs;
        this.trickyQuizResult = this.trickyQuizPending;
        const ok = this.trickyQuizResult === cur.word;
        this.store.recordWord(cur.word, ok, { reactionMs: ok ? elapsedMs : null });
        if (!ok) {
          this.trickyQuizFixMode = true;
          this.trickyQuizFixedDone = false;
        }
        this.audio.playWord(cur.word, "cew");
        this.render();
      });
    }

    const prevQuizBtn = document.getElementById("prevCewQuizBtn");
    if (prevQuizBtn) prevQuizBtn.addEventListener("click", () => stepTricky(-1));
    const nextQuizBtn = document.getElementById("nextCewQuizBtn");
    if (nextQuizBtn) nextQuizBtn.addEventListener("click", () => stepTricky(1));
  },
};
