/**
 * Sounds > Quiz: blind listen-and-tap quiz (relaxed and speed).
 * Mixed into PhonicsApp.prototype by ../app.js, so `this` is the app instance.
 * Shared state, scope helpers, timers and streak pips live in ../app.js.
 */

export const SoundQuizView = {
  _buildSoundQuizChoices(target, pool, choiceCount = 4) {
    const targetGroup = target.homophone_group || target.id;
    const usedGroups = new Set([targetGroup]);
    const distractors = [];
    const addFrom = (src) => {
      const shuffled = [...src].sort(() => Math.random() - 0.5);
      for (const cand of shuffled) {
        if (distractors.length >= choiceCount - 1) break;
        const grp = cand.homophone_group || cand.id;
        if (cand.id === target.id || usedGroups.has(grp)) continue;
        usedGroups.add(grp);
        distractors.push(cand);
      }
    };
    addFrom(pool);
    if (distractors.length < choiceCount - 1) addFrom(this._scopedPhonemes());
    if (distractors.length < choiceCount - 1) addFrom(this.data.phonemes);
    return [target, ...distractors].sort(() => Math.random() - 0.5);
  },

  _setupSoundQuizRound(direction = 1) {
    if (direction < 0) {
      const prev = this._prevNav("soundQuiz");
      if (prev) {
        this.currentSoundQuiz = prev;
        this.soundQuizPending = null;
        this.soundQuizResult = null;
        this.quizTimedOut = false;
        this.quizLastMs = null;
        this.audio.pickSessionVoice();
        return;
      }
    }
    const existing = direction > 0 ? this._nextExistingNav("soundQuiz") : null;
    if (existing) {
      this.currentSoundQuiz = existing;
      this.soundQuizPending = null;
      this.soundQuizResult = null;
      this.quizTimedOut = false;
      this.quizLastMs = null;
      this.audio.pickSessionVoice();
      return;
    }
    const pool = this._filteredSoundPool();
    const target = this.store.pickNextItem(pool, "id", "gpcStats", this.currentSoundQuiz?.gpc?.id);
    const count = this.quizPace === "speed" ? this.quizChoiceCount : 4;
    const choices = this._buildSoundQuizChoices(target, pool, count);
    let audioKey = target.id;
    let variantLabel = null;
    let ulsWord = target.uls_word || "";
    let ulsEmoji = target.uls_emoji || "🔊";
    let ulsAction = target.uls_action || target.example_hint || "";
    if (Array.isArray(target.variants) && target.variants.length) {
      const v = target.variants[Math.floor(Math.random() * target.variants.length)];
      audioKey = `${target.id}_${v.variant}`;
      variantLabel = `${v.variant} (/${v.ipa}/)`;
      if (v.uls_word) ulsWord = v.uls_word;
      if (v.uls_emoji) ulsEmoji = v.uls_emoji;
      if (v.uls_action) ulsAction = v.uls_action;
    }
    this.currentSoundQuiz = { gpc: target, audioKey, variantLabel, ulsWord, ulsEmoji, ulsAction, choices };
    this._pushNav("soundQuiz", this.currentSoundQuiz);
    this.soundQuizPending = null;
    this.soundQuizResult = null;
    this.quizFixMode = false;
    this.quizFixedDone = false;
    this.quizTimedOut = false;
    this.quizLastMs = null;
    this.cardShownMs = Date.now();
    this.audio.pickSessionVoice();
  },

  _renderSoundQuiz(stage, subModeBar, kindFilterBar, summary) {
    const pool = this._filteredSoundPool();
    if (!this.currentSoundQuiz || !pool.some((p) => p.id === this.currentSoundQuiz.gpc.id)) {
      this._setupSoundQuizRound(1);
    }
    const q = this.currentSoundQuiz;
    const rec = this.store.state.speedRecords || {};

    const paceBar = `
      <div class="sub-pills">
        ${kindFilterBar}
        <button class="pill-btn quiz-pace-btn ${this.quizPace === "speed" ? "active" : ""}" data-pace="${this.quizPace === "speed" ? "relaxed" : "speed"}" type="button">${this.quizPace === "speed" ? "⚡ Speed ON" : "⏱️ Speed"}</button>
      </div>
    `;

    let bodyHtml = "";
    if (this.quizPace === "speed") {
      if (this.quizSpeedState === "idle") {
        bodyHtml = `
          <div class="blend-card">
            <div style="font-size:2.6rem;">⚡👂</div>
            <h3 style="margin:0;font-size:1.3rem;">Beat-the-Clock Sound Reaction!</h3>
            <p class="stage-desc" style="max-width:520px;margin:0;">
              Listen to the pure sound and tap the matching letter or combination before the timer hits zero! Wrong pick or timeout loses a heart ❤️.
            </p>
            <div class="sub-pills" style="justify-content:center;">
              <span style="font-weight:800;align-self:center;color:var(--ink-muted);">Timer:</span>
              ${[5, 8, 12]
            .map((sec) => `<button class="pill-btn quiz-sec-btn ${this.quizSpeedSec === sec ? "active" : ""}" data-sec="${sec}" type="button">${sec}s</button>`)
            .join("")}
            </div>
            <div class="sub-pills" style="justify-content:center;">
              <span style="font-weight:800;align-self:center;color:var(--ink-muted);">Lives:</span>
              <button class="pill-btn quiz-lives-btn ${this.quizMaxLives === 3 ? "active" : ""}" data-lives="3" type="button">❤️❤️❤️ 3 Hearts</button>
              <button class="pill-btn quiz-lives-btn ${this.quizMaxLives === 1 ? "active" : ""}" data-lives="1" type="button">❤️ 1-Strike Sudden Death</button>
            </div>
            <div class="sub-pills" style="justify-content:center;">
              <span style="font-weight:800;align-self:center;color:var(--ink-muted);">Cards:</span>
              <button class="pill-btn quiz-cnt-btn ${this.quizChoiceCount === 4 ? "active" : ""}" data-cnt="4" type="button">4 Cards</button>
              <button class="pill-btn quiz-cnt-btn ${this.quizChoiceCount === 6 ? "active" : ""}" data-cnt="6" type="button">6 Cards (Hard)</button>
            </div>
            ${rec.quizBestStreak ? `<div class="streak-fire-pill">🏆 Best Streak: ${rec.quizBestStreak}${rec.quizFastestMs ? ` · ⚡ Fastest: ${(rec.quizFastestMs / 1000).toFixed(2)}s` : ""}</div>` : ""}
            <button id="startQuizSpeedBtn" class="btn-primary" type="button">🚀 Start Speed Challenge</button>
          </div>`;
      } else if (this.quizSpeedState === "gameover") {
        const seenMissed = new Map();
        for (const item of this.quizMissedList) {
          const obj = typeof item === "string" ? { id: item, audioKey: item } : item;
          seenMissed.set(obj.audioKey, obj);
        }
        const uniqueMissed = [...seenMissed.values()];
        bodyHtml = `
          <div class="blend-card">
            <div class="gameover-card">
              <div style="font-size:2.6rem;">🏆</div>
              <h3 style="margin:0;font-size:1.35rem;">Round Over!</h3>
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                <span class="streak-fire-pill">⭐ Score: ${this.quizScore}</span>
                <span class="streak-fire-pill">🔥 Best Streak: ${rec.quizBestStreak || this.quizStreak}</span>
                ${this.quizFastestMs ? `<span class="streak-fire-pill">⚡ Fastest: ${(this.quizFastestMs / 1000).toFixed(2)}s</span>` : ""}
              </div>
              ${uniqueMissed.length
            ? `<div style="width:100%;">
                    <div style="font-weight:800;margin-bottom:8px;color:var(--ink-muted);">Tap to hear missed sounds:</div>
                    <div class="exemplar-chips" style="justify-content:center;">
                      ${uniqueMissed.map((m) => `<button class="word-chip review-missed-gpc" data-gpc="${m.audioKey}" type="button">🔊 ${m.id}</button>`).join("")}
                    </div>
                  </div>`
            : ""
          }
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:6px;">
                <button id="replayQuizSpeedBtn" class="btn-primary" type="button">🔄 Play Again</button>
                <button id="backQuizSettingsBtn" class="btn-secondary" type="button">⚙️ Change Timer</button>
              </div>
            </div>
          </div>`;
      } else {
        const heartsHtml = "❤️".repeat(this.quizLives) + "🤍".repeat(Math.max(0, this.quizMaxLives - this.quizLives));
        const isPaused = this.quizSpeedState === "paused_reveal";
        const isCorrectNow = this.soundQuizResult === q.gpc.id;
        bodyHtml = `
          <div class="blend-card">
            <div class="speed-hud">
              <div class="speed-hud-row">
                <span class="hearts-pill">${heartsHtml}</span>
                <span class="streak-fire-pill">🔥 Streak ${this.quizStreak} · ⭐ ${this.quizScore}</span>
                <span id="speedTimerText">${isPaused ? (this.quizTimedOut ? "⏰ 0.0s" : "⏸️ Check") : `⏱️ ${this.quizSpeedSec}.0s`}</span>
              </div>
              <div class="timer-bar-track"><div id="speedTimerFill" class="timer-bar-fill" style="width:${isPaused ? 0 : 100}%"></div></div>
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
              <button id="playQuizSpeedSoundBtn" class="btn-primary" type="button">🔊 Hear Mystery Sound</button>
              <button id="quitQuizSpeedBtn" class="btn-secondary" type="button">⏹️ Stop</button>
            </div>
            <div class="sound-quiz-grid ${q.choices.length > 4 ? "six-up" : ""}">
              ${q.choices
            .map((c) => {
              const showTruth = Boolean(this.soundQuizResult) || this.quizTimedOut;
              const isTarget = c.id === q.gpc.id;
              const isPicked = this.soundQuizResult === c.id;
              let cls = "";
              let verdict = "";
              if (showTruth) {
                if (isTarget) {
                  cls = isPaused && !this.quizFixedDone ? "fixit-target" : "checked-correct";
                  verdict = isPaused && !this.quizFixedDone
                    ? `<span class="verdict-pill fix">👆 TAP TO FIX</span>`
                    : `<span class="verdict-pill ok">✅ ${isPicked ? "YES!" : "FIXED!"}</span>`;
                } else if (isPicked) {
                  cls = "checked-wrong";
                  verdict = `<span class="verdict-pill wrong">❌</span>`;
                }
              }
              const disabled = showTruth && !(isPaused && !this.quizFixedDone && isTarget);
              return `<button class="sound-quiz-card quiz-speed-pick ${cls}" data-choice="${c.id}" ${disabled ? "disabled" : ""} type="button">
                    <span>${c.grapheme}</span>
                    ${verdict}
                  </button>`;
            })
            .join("")}
            </div>
            ${isCorrectNow
            ? `<div class="feedback-banner ok"><span class="verdict-stamp">✅</span><span>FAST! "${q.gpc.grapheme}"${this.quizLastMs ? ` (${(this.quizLastMs / 1000).toFixed(2)}s)` : ""} — Next coming up!</span></div>`
            : isPaused
              ? `<div class="feedback-banner ${this.quizFixedDone ? "ok" : "fixit"}">
                    <span class="verdict-stamp">${this.quizFixedDone ? "✅" : "🔧"}</span>
                    <span>${this.quizFixedDone
                      ? `FIXED! "${q.gpc.grapheme}" locked in (+2 &amp; +5 review scheduled).`
                      : `${this.quizTimedOut ? "TIME'S UP — " : ""}FIX IT NOW: Tap "${q.gpc.grapheme}" above to lock in the right sound!`}</span>
                  </div>
                  <div class="uls-action-box">
                    <span class="uls-action-emoji">${q.ulsEmoji}</span>
                    <div>
                      <div style="font-weight:800;">${q.gpc.grapheme} · ${q.ulsWord}${q.variantLabel ? ` (${q.variantLabel})` : ""}</div>
                      <div style="font-size:0.88rem;color:var(--ink-muted);font-weight:700;">${q.ulsAction}</div>
                    </div>
                  </div>
                  ${this.quizFixedDone ? `<button id="continueQuizSpeedBtn" class="btn-primary" type="button">Next Sound →</button>` : ""}`
              : ""
          }
          </div>`;
      }
    } else {
      // Relaxed Zero-Spoiler Blind Sound Quiz with Mandatory Fix-It-Now Gate
      const gpcSt = this.store.getGpcStatus(q.gpc.id);
      const quizSolved = (this.soundQuizResult && this.soundQuizResult === q.gpc.id) || this.quizFixedDone;
      bodyHtml = `
        <div class="blend-card">
          <button id="playQuizSoundBtn" class="btn-primary" type="button">🔊 Hear Sound</button>
          <div class="sound-quiz-grid">
            ${q.choices
          .map((c) => {
            const isSelected = !this.soundQuizResult && this.soundQuizPending === c.id;
            const isCheckedCard = this.soundQuizResult === c.id;
            const isTarget = c.id === q.gpc.id;
            let cls = "";
            let verdict = "";
            if (this.quizFixMode && !this.quizFixedDone) {
              if (isTarget) {
                cls = "fixit-target";
                verdict = `<span class="verdict-pill fix">👆 TAP TO FIX</span>`;
              } else if (isCheckedCard) {
                cls = "checked-wrong";
                verdict = `<span class="verdict-pill wrong">❌</span>`;
              }
            } else if (this.quizFixedDone && isTarget) {
              cls = "checked-correct";
              verdict = `<span class="verdict-pill ok">✅ FIXED!</span>`;
            } else if (isCheckedCard) {
              cls = isTarget ? "checked-correct" : "checked-wrong";
              verdict = `<span class="verdict-pill ${isTarget ? "ok" : "wrong"}">${isTarget ? "✅ YES!" : "❌ TRY AGAIN"}</span>`;
            } else if (isSelected) {
              cls = "selected";
              verdict = `<span class="verdict-pill">Selected</span>`;
            }
            const disabled = this.quizFixMode && !this.quizFixedDone && !isTarget;
            return `<button class="sound-quiz-card quiz-relaxed-pick ${cls}" data-choice="${c.id}" ${disabled ? "disabled" : ""} type="button">
                  <span>${c.grapheme}</span>
                  ${verdict}
                </button>`;
          })
          .join("")}
          </div>
          ${this.quizFixMode && !this.quizFixedDone
          ? `<div class="feedback-banner fixit">
                <span class="verdict-stamp">🔧</span>
                <span>FIX IT NOW: Listen again and tap "${q.gpc.grapheme}" to correct it before moving on!</span>
              </div>`
          : quizSolved
            ? `${this._renderStreakPips(gpcSt)}
                <div class="uls-action-box">
                  <span class="uls-action-emoji">${q.ulsEmoji}</span>
                  <div>
                    <div style="font-weight:800;">✅ ${q.gpc.grapheme} · ${q.ulsWord}${q.variantLabel ? ` (${q.variantLabel})` : ""}</div>
                    <div style="font-size:0.86rem;color:var(--ink-muted);font-weight:700;">${q.ulsAction}</div>
                  </div>
                </div>`
            : ""
        }
          <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
            <button id="prevQuizBtn" class="btn-secondary" ${this._canPrevNav("soundQuiz") ? "" : "disabled"} type="button">←</button>
            ${!quizSolved && !this.quizFixMode
              ? `<button id="checkQuizBtn" class="btn-success" ${!this.soundQuizPending ? "disabled" : ""} type="button">✓ Check</button>`
              : `<button id="nextQuizBtn" class="btn-primary" ${this.quizFixMode && !this.quizFixedDone ? "disabled" : ""} type="button">Next Sound →</button>`
            }
          </div>
        </div>`;
    }

    stage.innerHTML = `
      <div class="sound-toolbar">
        ${subModeBar}
        ${paceBar}
      </div>
      ${bodyHtml}
    `;

    // Wire toolbar controls
    stage.querySelectorAll(".quiz-pace-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._stopTimers();
        this.quizPace = btn.dataset.pace;
        this.quizSpeedState = "idle";
        this.soundQuizPending = null;
        this.soundQuizResult = null;
        this.render();
      });
    });
    stage.querySelectorAll(".quiz-sec-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.quizSpeedSec = Number(btn.dataset.sec);
        this.render();
      });
    });
    stage.querySelectorAll(".quiz-lives-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.quizMaxLives = Number(btn.dataset.lives);
        this.render();
      });
    });
    stage.querySelectorAll(".quiz-cnt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.quizChoiceCount = Number(btn.dataset.cnt);
        this.render();
      });
    });

    const launchQuizSpeed = () => {
      this.quizLives = this.quizMaxLives;
      this.quizStreak = 0;
      this.quizScore = 0;
      this.quizFastestMs = null;
      this.quizMissedList = [];
      this.quizTimedOut = false;
      this.quizSpeedState = "running";
      this._setupSoundQuizRound(1);
      this.render();
    };

    const startSpeedBtn = document.getElementById("startQuizSpeedBtn");
    if (startSpeedBtn) startSpeedBtn.addEventListener("click", launchQuizSpeed);
    const replaySpeedBtn = document.getElementById("replayQuizSpeedBtn");
    if (replaySpeedBtn) replaySpeedBtn.addEventListener("click", launchQuizSpeed);
    const backSettingsBtn = document.getElementById("backQuizSettingsBtn");
    if (backSettingsBtn) {
      backSettingsBtn.addEventListener("click", () => {
        this.quizSpeedState = "idle";
        this.render();
      });
    }

    const handleQuizFail = (pickedId, timedOut) => {
      this._stopTimers();
      this.soundQuizResult = pickedId;
      this.quizTimedOut = timedOut;
      this.quizFixedDone = false;
      this.quizLives = Math.max(0, this.quizLives - 1);
      this.quizStreak = 0;
      this.quizMissedList.push({ id: q.gpc.id, audioKey: q.audioKey });
      this.store.recordGpc(q.gpc.id, false);
      this.audio.playPhoneme(q.audioKey);
      this.quizSpeedState = this.quizLives <= 0 ? "gameover" : "paused_reveal";
      this.render();
    };

    if (this.quizPace === "speed" && this.quizSpeedState === "paused_reveal" && !this.quizFixedDone) {
      stage.querySelectorAll(".quiz-speed-pick").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (btn.dataset.choice === q.gpc.id) {
            this.quizFixedDone = true;
            this.audio.playPhoneme(q.audioKey);
            this.render();
          }
        });
      });
    }

    if (this.quizPace === "speed" && this.quizSpeedState === "running" && !this.soundQuizResult) {
      this.audio.playPhoneme(q.audioKey);
      this._startSpeedCountdown(this.quizSpeedSec, () => handleQuizFail(null, true));
      stage.querySelectorAll(".quiz-speed-pick").forEach((btn) => {
        btn.addEventListener("click", () => {
          const picked = btn.dataset.choice;
          const elapsedMs = Date.now() - this.speedRoundStartMs;
          if (picked === q.gpc.id) {
            this._stopTimers();
            this.soundQuizResult = picked;
            this.quizLastMs = elapsedMs;
            this.quizScore += 1;
            this.quizStreak += 1;
            if (this.quizFastestMs === null || elapsedMs < this.quizFastestMs) {
              this.quizFastestMs = elapsedMs;
            }
            this.store.recordGpc(q.gpc.id, true, { reactionMs: elapsedMs });
            this.store.recordSpeedResult("quiz", this.quizStreak, elapsedMs);
            this.render();
            this.speedAutoNextId = setTimeout(() => {
              if (this.mode === "sounds" && this.soundSubMode === "quiz" && this.quizPace === "speed" && this.quizSpeedState === "running") {
                this._setupSoundQuizRound(1);
                this.render();
              }
            }, 950);
          } else {
            handleQuizFail(picked, false);
          }
        });
      });
    }

    const playSpeedBtn = document.getElementById("playQuizSpeedSoundBtn");
    if (playSpeedBtn) playSpeedBtn.addEventListener("click", () => this.audio.playPhoneme(q.audioKey));
    const quitSpeedBtn = document.getElementById("quitQuizSpeedBtn");
    if (quitSpeedBtn) {
      quitSpeedBtn.addEventListener("click", () => {
        this._stopTimers();
        this.quizSpeedState = "idle";
        this.render();
      });
    }
    const continueSpeedBtn = document.getElementById("continueQuizSpeedBtn");
    if (continueSpeedBtn) {
      continueSpeedBtn.addEventListener("click", () => {
        this.quizSpeedState = "running";
        this._setupSoundQuizRound(1);
        this.render();
      });
    }
    stage.querySelectorAll(".review-missed-gpc").forEach((btn) => {
      btn.addEventListener("click", () => this.audio.playPhoneme(btn.dataset.gpc));
    });

    // Relaxed Quiz controls (with Mandatory Fix-It-Now tap-to-correct)
    const playRelaxedBtn = document.getElementById("playQuizSoundBtn");
    if (playRelaxedBtn) playRelaxedBtn.addEventListener("click", () => this.audio.playPhoneme(q.audioKey));
    stage.querySelectorAll(".quiz-relaxed-pick").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this.quizFixMode && !this.quizFixedDone) {
          if (btn.dataset.choice === q.gpc.id) {
            this.quizFixedDone = true;
            this.audio.playPhoneme(q.audioKey);
            this.render();
          }
          return;
        }
        if (this.soundQuizResult) return;
        this.soundQuizPending = btn.dataset.choice;
        this.render();
      });
    });
    const checkBtn = document.getElementById("checkQuizBtn");
    if (checkBtn) {
      checkBtn.addEventListener("click", () => {
        if (!this.soundQuizPending) return;
        const elapsedMs = Date.now() - this.cardShownMs;
        this.soundQuizResult = this.soundQuizPending;
        const ok = this.soundQuizResult === q.gpc.id;
        this.store.recordGpc(q.gpc.id, ok, { reactionMs: ok ? elapsedMs : null });
        if (!ok) {
          this.quizFixMode = true;
          this.quizFixedDone = false;
        }
        this.audio.playPhoneme(q.audioKey);
        this.render();
      });
    }
    const prevQuizBtn = document.getElementById("prevQuizBtn");
    if (prevQuizBtn) {
      prevQuizBtn.addEventListener("click", () => {
        this._setupSoundQuizRound(-1);
        this.render();
      });
    }
    const nextQuizBtn = document.getElementById("nextQuizBtn");
    if (nextQuizBtn) {
      nextQuizBtn.addEventListener("click", () => {
        this._setupSoundQuizRound(1);
        this.render();
      });
    }
  },
};
