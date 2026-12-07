/**
 * Sounds > Flashcards: relaxed reveal and Beat-the-Clock speed recall.
 * Mixed into PhonicsApp.prototype by ../app.js, so `this` is the app instance.
 * Shared state, scope helpers, timers and streak pips live in ../app.js.
 */

import { renderMouthCue } from "../mouth_svg.js";

export const SoundFlashcardsView = {
  _formatFlashGrapheme(p) {
    if (this.soundCardScript === "soundmat" && p.grapheme.length === 1) {
      return `${p.grapheme.toUpperCase()}${p.grapheme}`;
    }
    return p.grapheme;
  },

  _pickFlashcard(direction = 1) {
    if (direction < 0) {
      const prev = this._prevNav("flash");
      if (prev) {
        this.currentFlashGpc = prev;
        this.flashRevealed = false;
        this.audio.pickSessionVoice();
        return;
      }
    }
    const existing = direction > 0 ? this._nextExistingNav("flash") : null;
    if (existing) {
      this.currentFlashGpc = existing;
      this.flashRevealed = false;
      this.flashFixMode = false;
      this.cardShownMs = Date.now();
      this.audio.pickSessionVoice();
      return;
    }
    const pool = this._filteredSoundPool();
    this.currentFlashGpc = this.store.pickNextItem(pool, "id", "gpcStats", this.currentFlashGpc?.id);
    this._pushNav("flash", this.currentFlashGpc);
    this.flashRevealed = false;
    this.flashFixMode = false;
    this.cardShownMs = Date.now();
    this.audio.pickSessionVoice();
  },

  _renderSoundFlashcards(stage, subModeBar, kindFilterBar, summary) {
    const pool = this._filteredSoundPool();
    if (!this.currentFlashGpc || !pool.some((p) => p.id === this.currentFlashGpc.id)) {
      this._pickFlashcard(1);
    }
    const p = this.currentFlashGpc;
    const isDual = Array.isArray(p.variants) && p.variants.length > 1;
    const structLabel =
      p.grapheme.length === 2
        ? "✨ 2 letters → 1 sound (Digraph)"
        : p.grapheme.length === 3
          ? "✨ 3 letters → 1 sound (Trigraph)"
          : "";
    const cue = renderMouthCue(p.mouth_cue_id);
    const exemplars = this.data.realWords.filter((w) => w.gpc_segments.includes(p.id)).slice(0, 6);
    const bestFlash = this.store.state.speedRecords?.flashBestStreak || 0;

    const paceBar = `
      <div class="sub-pills">
        ${kindFilterBar}
        <button class="pill-btn flash-pace-btn ${this.flashPace === "speed" ? "active" : ""}" data-pace="${this.flashPace === "speed" ? "relaxed" : "speed"}" type="button">${this.flashPace === "speed" ? "⚡ Speed ON" : "⏱️ Speed"}</button>
      </div>
    `;

    let bodyHtml = "";
    if (this.flashPace === "speed") {
      if (this.flashSpeedState === "idle") {
        bodyHtml = `
          <div class="blend-card">
            <div style="font-size:2.6rem;">⚡🃏</div>
            <h3 style="margin:0;font-size:1.3rem;">Beat-the-Clock Sound Recall</h3>
            <p class="stage-desc" style="max-width:520px;margin:0;">
              A silent letter or combination card appears. Your child produces the pure sound before time runs out! Parent taps <b>✅ Got It!</b> for the next card — miss or run out of time and you lose a heart ❤️.
            </p>
            <div class="sub-pills" style="justify-content:center;">
              <span style="font-weight:800;align-self:center;color:var(--ink-muted);">Timer:</span>
              ${[3, 5, 8]
            .map((sec) => `<button class="pill-btn flash-sec-btn ${this.flashSpeedSec === sec ? "active" : ""}" data-sec="${sec}" type="button">${sec}s</button>`)
            .join("")}
            </div>
            <div class="sub-pills" style="justify-content:center;">
              <span style="font-weight:800;align-self:center;color:var(--ink-muted);">Lives:</span>
              <button class="pill-btn flash-lives-btn ${this.flashMaxLives === 3 ? "active" : ""}" data-lives="3" type="button">❤️❤️❤️ 3 Hearts</button>
              <button class="pill-btn flash-lives-btn ${this.flashMaxLives === 1 ? "active" : ""}" data-lives="1" type="button">❤️ 1-Strike Sudden Death</button>
            </div>
            ${bestFlash ? `<div class="streak-fire-pill">🏆 Best Streak: ${bestFlash} in a row</div>` : ""}
            <button id="startFlashSpeedBtn" class="btn-primary" type="button">🚀 Start Speed Recall (${pool.length} sounds)</button>
          </div>`;
      } else if (this.flashSpeedState === "gameover") {
        const uniqueMissed = [...new Set(this.flashMissedList)];
        bodyHtml = `
          <div class="blend-card">
            <div class="gameover-card">
              <div style="font-size:3rem;">🏁</div>
              <h3 style="margin:0;font-size:1.45rem;">Round Over! Great Effort!</h3>
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                <span class="streak-fire-pill">⭐ Score: ${this.flashScore}</span>
                <span class="streak-fire-pill">🔥 Best Streak: ${this.store.state.speedRecords?.flashBestStreak || this.flashStreak}</span>
              </div>
              ${uniqueMissed.length
            ? `<div style="width:100%;">
                    <div style="font-weight:800;margin-bottom:8px;color:var(--ink-muted);">Tap to review sounds that timed out or missed:</div>
                    <div class="exemplar-chips" style="justify-content:center;">
                      ${uniqueMissed.map((id) => `<button class="word-chip review-missed-gpc" data-gpc="${id}" type="button">🔊 ${id}</button>`).join("")}
                    </div>
                  </div>`
            : ""
          }
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:6px;">
                <button id="replayFlashSpeedBtn" class="btn-primary" type="button">🔄 Play Again</button>
                <button id="backFlashSettingsBtn" class="btn-secondary" type="button">⚙️ Change Timer</button>
              </div>
            </div>
          </div>`;
      } else {
        const heartsHtml = "❤️".repeat(this.flashLives) + "🤍".repeat(Math.max(0, this.flashMaxLives - this.flashLives));
        const isPaused = this.flashSpeedState === "paused_reveal";
        bodyHtml = `
          <div class="blend-card">
            <div class="speed-hud">
              <div class="speed-hud-row">
                <span class="hearts-pill">${heartsHtml}</span>
                <span class="streak-fire-pill">🔥 Streak ${this.flashStreak} · ⭐ ${this.flashScore}</span>
                <span id="speedTimerText">${isPaused ? (this.flashTimedOut ? "⏰ 0.0s" : "⏸️ Paused") : `⏱️ ${this.flashSpeedSec}.0s`}</span>
              </div>
              <div class="timer-bar-track"><div id="speedTimerFill" class="timer-bar-fill" style="width:${isPaused ? 0 : 100}%"></div></div>
            </div>
            <div class="sound-flashcard">
              <div class="sound-flashcard-grapheme">${this._formatFlashGrapheme(p)}</div>
              ${structLabel ? `<span class="sound-struct-badge">${structLabel}</span>` : ""}
              ${isDual ? `<span class="sound-struct-badge dual">🔔 2 sounds to try!</span>` : ""}
            </div>
            ${isPaused
            ? `<div class="feedback-banner fixit">
                  <span class="verdict-stamp">🔧</span>
                  <span>${this.flashTimedOut ? `TIME'S UP — Fix It Now!` : `FIX IT NOW:`} Listen to "${p.grapheme}" and say the pure sound clearly aloud once!</span>
                </div>
                ${this._renderUlsActionCard(p)}
                <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                  <button id="replayFlashPausedBtn" class="btn-secondary" type="button">🔊 Hear "${p.grapheme}"</button>
                  <button id="continueFlashSpeedBtn" class="btn-success" type="button">✅ Repeated Correctly → Next</button>
                  <button id="quitFlashSpeedBtn" class="btn-secondary" type="button">⏹️ Stop</button>
                </div>`
            : `<div style="font-weight:800;color:var(--ink-muted);">Say the pure sound aloud before time runs out!</div>
                <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;">
                  <button id="flashSpeedGotBtn" class="btn-success" type="button">✅ Got It! (Next →)</button>
                  <button id="flashSpeedMissBtn" class="btn-secondary" type="button">❌ Missed / Fix Now</button>
                  <button id="quitFlashSpeedBtn" class="btn-secondary" type="button">⏹️ Stop</button>
                </div>`
          }
          </div>`;
      }
    } else {
      // Relaxed Zero-Spoiler Flashcard Mode with Mandatory Fix-It-Now Gate
      const gpcSt = this.store.getGpcStatus(p.id);
      bodyHtml = `
        <div class="blend-card">
          <div class="sound-flashcard">
            <div class="sound-flashcard-grapheme">${this._formatFlashGrapheme(p)}</div>
            ${structLabel ? `<span class="sound-struct-badge">${structLabel}</span>` : ""}
            ${isDual ? `<span class="sound-struct-badge dual">🔔 2 sounds!</span>` : ""}
          </div>
          ${!this.flashRevealed
          ? `<div style="font-weight:800;color:var(--ink-muted);font-size:0.9rem;">Say the pure sound aloud first — then reveal to check!</div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                <button id="prevFlashBtn" class="btn-secondary" ${this._canPrevNav("flash") ? "" : "disabled"} type="button">←</button>
                <button id="revealFlashBtn" class="btn-primary" type="button">👁️ Reveal &amp; Hear</button>
              </div>`
          : this.flashFixMode
            ? `<div class="feedback-banner fixit">
                  <span class="verdict-stamp">🔧</span>
                  <span>FIX IT NOW: Hear "${p.grapheme}", repeat the pure sound clearly once, then confirm! (+2 &amp; +5 retest scheduled)</span>
                </div>
                ${this._renderUlsActionCard(p)}
                <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                  <button id="hearFlashAgainBtn" class="btn-secondary" type="button">🔊 Hear "${p.grapheme}"</button>
                  <button id="flashFixedBtn" class="btn-success" type="button">✅ Repeated Correctly → Next</button>
                </div>`
            : `${this._renderStreakPips(gpcSt)}
                ${this._renderUlsActionCard(p)}
                <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                  <button id="prevFlashBtn" class="btn-secondary" ${this._canPrevNav("flash") ? "" : "disabled"} type="button">←</button>
                  <button id="hearFlashAgainBtn" class="btn-secondary" type="button">🔊 Hear "${p.grapheme}"</button>
                  <button id="flashGotItBtn" class="btn-success" type="button">⭐ Got It! (${Math.min(3, (gpcSt.streak || 0) + 1)}/3)</button>
                  <button id="flashRepeatBtn" class="btn-secondary" type="button">❌ Missed / Fix Now</button>
                </div>`
        }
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
    stage.querySelectorAll(".flash-pace-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._stopTimers();
        this.flashPace = btn.dataset.pace;
        this.flashSpeedState = "idle";
        this.flashRevealed = false;
        this.render();
      });
    });

    const scriptBtn = stage.querySelector(".flash-script-btn");
    if (scriptBtn) {
      scriptBtn.addEventListener("click", () => {
        this.soundCardScript = this.soundCardScript === "flashcard" ? "soundmat" : "flashcard";
        this.render();
      });
    }

    stage.querySelectorAll(".flash-sec-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.flashSpeedSec = Number(btn.dataset.sec);
        this.render();
      });
    });

    stage.querySelectorAll(".flash-lives-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.flashMaxLives = Number(btn.dataset.lives);
        this.render();
      });
    });

    const launchFlashSpeed = () => {
      this.flashLives = this.flashMaxLives;
      this.flashStreak = 0;
      this.flashScore = 0;
      this.flashMissedList = [];
      this.flashTimedOut = false;
      this.flashSpeedState = "running";
      this._pickFlashcard(1);
      this.render();
    };

    const startBtn = document.getElementById("startFlashSpeedBtn");
    if (startBtn) startBtn.addEventListener("click", launchFlashSpeed);
    const replaySpeedBtn = document.getElementById("replayFlashSpeedBtn");
    if (replaySpeedBtn) replaySpeedBtn.addEventListener("click", launchFlashSpeed);
    const backSettingsBtn = document.getElementById("backFlashSettingsBtn");
    if (backSettingsBtn) {
      backSettingsBtn.addEventListener("click", () => {
        this.flashSpeedState = "idle";
        this.render();
      });
    }

    const handleFlashMiss = (timedOut) => {
      this._stopTimers();
      this.flashTimedOut = timedOut;
      this.flashLives = Math.max(0, this.flashLives - 1);
      this.flashStreak = 0;
      this.flashMissedList.push(p.id);
      this.store.recordGpc(p.id, false);
      this.audio.playPhoneme(p.id);
      if (this.flashLives <= 0) {
        this.flashSpeedState = "gameover";
      } else {
        this.flashSpeedState = "paused_reveal";
      }
      this.render();
    };

    if (this.flashPace === "speed" && this.flashSpeedState === "running") {
      this._startSpeedCountdown(this.flashSpeedSec, () => handleFlashMiss(true));
      document.getElementById("flashSpeedGotBtn").addEventListener("click", () => {
        const elapsedMs = Date.now() - this.speedRoundStartMs;
        this._stopTimers();
        this.flashScore += 1;
        this.flashStreak += 1;
        this.store.recordGpc(p.id, true, { reactionMs: elapsedMs });
        this.store.recordSpeedResult("flash", this.flashStreak);
        this._pickFlashcard(1);
        this.render();
      });
      document.getElementById("flashSpeedMissBtn").addEventListener("click", () => handleFlashMiss(false));
    }

    const quitBtn = document.getElementById("quitFlashSpeedBtn");
    if (quitBtn) {
      quitBtn.addEventListener("click", () => {
        this._stopTimers();
        this.flashSpeedState = "idle";
        this.render();
      });
    }
    const replayPausedBtn = document.getElementById("replayFlashPausedBtn");
    if (replayPausedBtn) replayPausedBtn.addEventListener("click", () => this.audio.playPhoneme(p.id));
    const continueBtn = document.getElementById("continueFlashSpeedBtn");
    if (continueBtn) {
      continueBtn.addEventListener("click", () => {
        this.flashSpeedState = "running";
        this.flashTimedOut = false;
        this._pickFlashcard(1);
        this.render();
      });
    }

    stage.querySelectorAll(".review-missed-gpc").forEach((btn) => {
      btn.addEventListener("click", () => this.audio.playPhoneme(btn.dataset.gpc));
    });
    stage.querySelectorAll(".variant-play-btn").forEach((btn) => {
      btn.addEventListener("click", () => this.audio.playPhoneme(btn.dataset.var));
    });
    stage.querySelectorAll(".flash-ex-word").forEach((btn) => {
      btn.addEventListener("click", () => this.audio.playWord(btn.dataset.word, "real"));
    });

    // Relaxed Flashcard buttons
    const revealBtn = document.getElementById("revealFlashBtn");
    if (revealBtn) {
      revealBtn.addEventListener("click", () => {
        this.flashRevealElapsedMs = Date.now() - this.cardShownMs;
        this.flashRevealed = true;
        this.audio.playPhoneme(p.id);
        this.render();
      });
    }
    const hearAgainBtn = document.getElementById("hearFlashAgainBtn");
    if (hearAgainBtn) hearAgainBtn.addEventListener("click", () => this.audio.playPhoneme(p.id));
    const writeFlashBtn = document.getElementById("writeThisFlashBtn");
    if (writeFlashBtn) {
      writeFlashBtn.addEventListener("click", () => {
        this.writeGrapheme = p.grapheme;
        this.writeFeedback = null;
        this.writeUserStrokes = [];
        this._switchModeTab("write");
        this.render();
      });
    }
    const prevFlashBtn = document.getElementById("prevFlashBtn");
    if (prevFlashBtn) {
      prevFlashBtn.addEventListener("click", () => {
        this._pickFlashcard(-1);
        this.render();
      });
    }
    const gotItBtn = document.getElementById("flashGotItBtn");
    if (gotItBtn) {
      gotItBtn.addEventListener("click", () => {
        this.store.recordGpc(p.id, true, { reactionMs: this.flashRevealElapsedMs || null });
        this._pickFlashcard(1);
        this.render();
      });
    }
    const repeatBtn = document.getElementById("flashRepeatBtn");
    if (repeatBtn) {
      repeatBtn.addEventListener("click", () => {
        this.store.recordGpc(p.id, false);
        this.flashFixMode = true;
        this.audio.playPhoneme(p.id);
        this.render();
      });
    }
    const fixedBtn = document.getElementById("flashFixedBtn");
    if (fixedBtn) {
      fixedBtn.addEventListener("click", () => {
        this.flashFixMode = false;
        this._pickFlashcard(1);
        this.render();
      });
    }
  },
};
