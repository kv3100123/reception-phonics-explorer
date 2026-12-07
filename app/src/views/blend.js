/**
 * Blend tab: Blind decode, Oral, 🚂 Train rail, Chunk rungs.
 * Mixed into PhonicsApp.prototype by ../app.js, so `this` is the app instance.
 * Shared state, scope helpers, timers and streak pips live in ../app.js.
 */

export const BlendView = {
  /* ==================== 2. BLENDING STUDIO (ZERO-SPOILER BLIND DECODE + SCAFFOLD RUNGS) ==================== */
  _pickBlendWord(lastWord = null, direction = 1) {
    if (direction < 0) {
      const prev = this._prevNav("blend");
      if (prev) {
        this.currentWord = prev;
        this.revealed = false;
        this.blendHelpLevel = 0;
        this.blendAudioHelped = false;
        this.blendFixMode = false;
        this.successiveStep = 1;
        this.cardShownMs = Date.now();
        this.audio.pickSessionVoice();
        return;
      }
    }
    const existing = direction > 0 ? this._nextExistingNav("blend") : null;
    if (existing) {
      this.currentWord = existing;
      this.revealed = false;
      this.blendHelpLevel = 0;
      this.blendAudioHelped = false;
      this.blendFixMode = false;
      this.successiveStep = 1;
      this.cardShownMs = Date.now();
      this.audio.pickSessionVoice();
      return;
    }
    const allScoped = this._scopedRealWords();
    const weakPool = this.store.getDrillTargets(allScoped, "word", "wordStats");
    let pool = this.blendFilterWeak && weakPool.length ? weakPool : allScoped;
    if (this.blendFilterWeak && !weakPool.length) this.blendFilterWeak = false;
    if (this.blendRung === 2) {
      const multi = pool.filter((w) => w.gpc_segments.length >= 3);
      if (multi.length) pool = multi;
    }
    this.currentWord = this.store.pickNextItem(pool, "word", "wordStats", lastWord);
    this._pushNav("blend", this.currentWord);
    this.revealed = false;
    this.blendHelpLevel = 0;
    this.blendAudioHelped = false;
    this.blendFixMode = false;
    this.successiveStep = 1;
    this.cardShownMs = Date.now();
    this.audio.pickSessionVoice();
  },

  _setupOralRound(direction = 1) {
    if (direction < 0) {
      const prev = this._prevNav("oral");
      if (prev) {
        this.currentWord = prev.wordObj;
        this.oralChoices = prev.choices;
        this.oralPending = null;
        this.oralResult = null;
        this.oralFixMode = false;
        this.oralFixedDone = false;
        this.cardShownMs = Date.now();
        this.audio.pickSessionVoice();
        return;
      }
    }
    const existing = direction > 0 ? this._nextExistingNav("oral") : null;
    if (existing) {
      this.currentWord = existing.wordObj;
      this.oralChoices = existing.choices;
      this.oralPending = null;
      this.oralResult = null;
      this.oralFixMode = false;
      this.oralFixedDone = false;
      this.cardShownMs = Date.now();
      this.audio.pickSessionVoice();
      return;
    }
    const pool = this._scopedRealWords();
    this.currentWord = this.store.pickNextItem(pool, "word", "wordStats", this.currentWord?.word);
    // Ensure all 4 picture choices have unique emojis so pre-readers never face ambiguous duplicate icons
    const usedEmojis = new Set([this.currentWord.emoji]);
    const distractors = [];
    const addDistinct = (src) => {
      const shuffled = [...src].sort(() => Math.random() - 0.5);
      for (const cand of shuffled) {
        if (distractors.length >= 3) break;
        if (cand.word === this.currentWord.word || usedEmojis.has(cand.emoji)) continue;
        usedEmojis.add(cand.emoji);
        distractors.push(cand);
      }
    };
    addDistinct(pool);
    if (distractors.length < 3) addDistinct(this.data.realWords);
    this.oralChoices = [this.currentWord, ...distractors].sort(() => Math.random() - 0.5);
    this._pushNav("oral", { wordObj: this.currentWord, choices: this.oralChoices });
    this.oralPending = null;
    this.oralResult = null;
    this.oralFixMode = false;
    this.oralFixedDone = false;
    this.cardShownMs = Date.now();
    this.audio.pickSessionVoice();
  },

  _renderBlend(stage) {
    this._stopTimers();
    const rungBar = `
      <div class="sub-pills">
        <button class="pill-btn rung-btn ${this.blendRung === 3 ? "active" : ""}" data-rung="3" type="button">🎯 Blind</button>
        <button class="pill-btn rung-btn ${this.blendRung === 0 ? "active" : ""}" data-rung="0" type="button">0 · Ear</button>
        <button class="pill-btn rung-btn ${this.blendRung === 1 ? "active" : ""}" data-rung="1" type="button">1 · Train</button>
        <button class="pill-btn rung-btn ${this.blendRung === 2 ? "active" : ""}" data-rung="2" type="button">2 · Chunk</button>
      </div>
    `;

    const wkInfo = this.data.weekMeta[this.store.state.selectedWeek];
    const hasSchoolWords = Array.isArray(wkInfo?.school_words) && wkInfo.school_words.length > 0;
    const weakCount = this.store.getDrillTargets(this._scopedRealWords(), "word", "wordStats").length;
    const filterBanner = `
      <div class="sound-toolbar">
        ${rungBar}
        <div class="sub-pills">
          ${hasSchoolWords
            ? `<button id="toggleSchoolWordsBtn" class="pill-btn ${this.filterSchoolWords ? "active" : ""}" type="button">🏫 Week (${wkInfo.school_words.length})</button>`
            : ""
          }
          ${weakCount && this.blendRung !== 0
            ? `<button id="toggleBlendWeakBtn" class="pill-btn ${this.blendFilterWeak ? "active" : ""}" type="button">🔥 Weak (${weakCount})</button>`
            : ""
          }
          ${this.blendRung === 3
            ? `<button id="toggleBlendPaceBtn" class="pill-btn ${this.blendPace === "speed" ? "active" : ""}" type="button">${this.blendPace === "speed" ? `⚡ ${this.blendSpeedSec}s Speed` : "🐢 Slow"}</button>`
            : ""
          }
          ${this.filterGpc
            ? `<span class="pill-btn active">"${this.filterGpc}"</span><button id="clearGpcFilter" class="pill-btn" type="button">✕</button>`
            : ""
          }
        </div>
      </div>
    `;

    if (this.blendRung === 0) {
      if (!this.oralChoices.length || !this.currentWord) this._setupOralRound();
      const oralSolved = (this.oralResult && this.oralResult === this.currentWord.word) || this.oralFixedDone;
      stage.innerHTML = `
        ${filterBanner}
        <div class="blend-card">
          <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;">
            <button id="playRobotBtn" class="btn-primary" type="button">🤖 Play Robot Sounds</button>
            <button id="playRobotFastBtn" class="btn-secondary" type="button">⚡ Closer</button>
          </div>
          <div class="picture-choice-grid">
            ${this.oralChoices
          .map((c) => {
            const isSelected = !this.oralResult && this.oralPending === c.word;
            const isCheckedCard = this.oralResult === c.word;
            const isTarget = c.word === this.currentWord.word;
            let cls = "";
            let verdict = "";
            if (this.oralFixMode && !this.oralFixedDone) {
              if (isTarget) {
                cls = "fixit-target";
                verdict = `<span class="verdict-pill fix">👆 TAP TO FIX</span>`;
              } else if (isCheckedCard) {
                cls = "checked-wrong";
                verdict = `<span class="verdict-pill wrong">❌</span>`;
              }
            } else if (this.oralFixedDone && isTarget) {
              cls = "checked-correct";
              verdict = `<span class="verdict-pill ok">✅ FIXED!</span>`;
            } else if (isCheckedCard) {
              cls = isTarget ? "checked-correct" : "checked-wrong";
              verdict = `<span class="verdict-pill ${isTarget ? "ok" : "wrong"}">${isTarget ? "✅ YES!" : "❌"}</span>`;
            } else if (isSelected) {
              cls = "selected";
              verdict = `<span class="verdict-pill">Selected</span>`;
            }
            const disabled = this.oralFixMode && !this.oralFixedDone && !isTarget;
            return `<button class="pic-choice-btn ${cls}" data-choice="${c.word}" ${disabled ? "disabled" : ""} type="button">
                  <span class="big-emoji">${c.emoji}</span>
                  <span>${oralSolved || this.oralFixMode ? c.word : "Tap to select"}</span>
                  ${verdict}
                </button>`;
          })
          .join("")}
          </div>
          ${this.oralFixMode && !this.oralFixedDone
          ? `<div class="feedback-banner fixit">
                  <span class="verdict-stamp">🔧</span>
                  <span>FIX IT NOW: Tap "${this.currentWord.word}" (${this.currentWord.gpc_segments.join("-")}) above to lock it in!</span>
                </div>`
          : oralSolved
            ? `<div class="feedback-banner ok">
                    <span class="verdict-stamp">✅</span>
                    <span>"${this.currentWord.gpc_segments.join("-")}" → "${this.currentWord.word}"</span>
                  </div>`
            : ""
        }
          <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
            <button id="prevOralBtn" class="btn-secondary" ${this._canPrevNav("oral") ? "" : "disabled"} type="button">←</button>
            ${!oralSolved && !this.oralFixMode
              ? `<button id="checkOralBtn" class="btn-success" ${!this.oralPending ? "disabled" : ""} type="button">✓ Check</button>`
              : `<button id="nextOralBtn" class="btn-primary" ${this.oralFixMode && !this.oralFixedDone ? "disabled" : ""} type="button">Next Word →</button>`
            }
          </div>
        </div>
      `;

      document.getElementById("playRobotBtn").addEventListener("click", () => {
        this.audio.playSegmented(this._wordAudioSegments(this.currentWord), { gapSec: 0.36 });
      });
      document.getElementById("playRobotFastBtn").addEventListener("click", () => {
        this.audio.playSegmented(this._wordAudioSegments(this.currentWord), { gapSec: 0.12 });
      });
      stage.querySelectorAll(".pic-choice-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (this.oralFixMode && !this.oralFixedDone) {
            if (btn.dataset.choice === this.currentWord.word) {
              this.oralFixedDone = true;
              this.audio.playWord(this.currentWord.word, "real");
              this.render();
            }
            return;
          }
          if (this.oralResult) return;
          this.oralPending = btn.dataset.choice;
          this.render();
        });
      });
      const checkOralBtn = document.getElementById("checkOralBtn");
      if (checkOralBtn) {
        checkOralBtn.addEventListener("click", () => {
          if (!this.oralPending) return;
          const elapsedMs = Date.now() - this.cardShownMs;
          this.oralResult = this.oralPending;
          const ok = this.oralResult === this.currentWord.word;
          this.store.recordWord(this.currentWord.word, ok, { reactionMs: ok ? elapsedMs : null });
          if (!ok) {
            this.oralFixMode = true;
            this.oralFixedDone = false;
          }
          this.audio.playWord(this.currentWord.word, "real");
          this.render();
        });
      }
      document.getElementById("prevOralBtn").addEventListener("click", () => {
        this._setupOralRound(-1);
        this.render();
      });
      const nextOralBtn = document.getElementById("nextOralBtn");
      if (nextOralBtn) {
        nextOralBtn.addEventListener("click", () => {
          this._setupOralRound(1);
          this.render();
        });
      }
    } else {
      if (!this.currentWord) this._pickBlendWord();
      const w = this.currentWord;
      const st = this.store.getWordStatus(w.word);
      const segs = w.gpc_segments;
      const audioSegs = this._wordAudioSegments(w);
      const isFinalHighlight = w.mandarin_risk_tags.some((t) => t.startsWith("final_"));
      const isBlind = this.blendRung === 3;
      const showSegments = !isBlind || this.blendHelpLevel >= 1 || this.revealed || this.blendFixMode;
      const allowTileAudio = !isBlind || this.blendHelpLevel >= 2 || this.revealed || this.blendFixMode;
      const usedHint = isBlind ? this.blendHelpLevel > 0 : Boolean(this.blendAudioHelped);

      const soundCards = segs
        .map((g, i) => {
          const btnShape = w.sound_buttons[i] === "dash" ? `<span class="sound-dash"></span>` : `<span class="sound-dot"></span>`;
          const isFinal = isFinalHighlight && i === segs.length - 1;
          const dimmed = this.blendRung === 2 && this.successiveStep === 1 && i >= 2 ? 'style="opacity:0.3;"' : "";
          return `<button class="phoneme-btn-card ${isFinal ? "final-spotlight" : ""}" data-seg-idx="${i}" data-gpc="${audioSegs[i]}" ${dimmed} ${allowTileAudio ? "" : "disabled"} type="button">
            <span class="phoneme-letter">${g}</span>
            ${btnShape}
          </button>`;
        })
        .join("");

      const wordDisplayHtml = showSegments
        ? `<div class="grapheme-row">${soundCards}</div>`
        : `<div class="blind-word-card">${w.word}</div>`;

      const scaffoldBar =
        this.blendRung === 1
          ? `<div class="train-track-wrap">
              <div style="font-weight:800;margin-bottom:6px;font-size:0.95rem;">🚂 Swipe or Tap Left → Right, Then Say the Whole Word Yourself!</div>
              <div id="trainSlider" class="train-rail" role="slider" tabindex="0" aria-label="Slide left to right to blend sounds" aria-valuemin="0" aria-valuemax="${segs.length}" aria-valuenow="0">
                <div class="train-rail-track">
                  <div id="trainRailFill" class="train-rail-fill"></div>
                </div>
                <div class="train-rail-stations">
                  ${segs
                    .map(
                      (g, i) => `<span class="train-station" data-st-idx="${i}">${g}</span>`
                    )
                    .join("")}
                </div>
                <div id="trainKnob" class="train-knob" aria-hidden="true">🚂</div>
              </div>
            </div>`
          : this.blendRung === 2
            ? `<div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;">
                <button id="step1Btn" class="btn-primary" type="button">1️⃣ Blend "${segs.slice(0, 2).join("")}..."</button>
                <button id="step2Btn" class="btn-success" type="button">2️⃣ Snap "+ ${segs.slice(2).join("")}"</button>
              </div>`
            : "";

      stage.innerHTML = `
        ${filterBanner}
        <div class="blend-card">
          ${isBlind && this.blendPace === "speed" && !this.revealed && !this.blendFixMode
            ? `<div class="speed-hud"><div class="speed-hud-row"><span>⚡ Quick Decode (${this.blendSpeedSec}s)</span><span id="speedTimerText">⏱️ ${this.blendSpeedSec}.0s</span></div><div class="timer-bar-track"><div id="speedTimerFill" class="timer-bar-fill" style="width:100%"></div></div></div>`
            : ""
          }
          ${wordDisplayHtml}
          ${scaffoldBar}
          ${!this.revealed && !this.blendFixMode
            ? `<div style="font-weight:800;color:var(--ink-muted);font-size:0.9rem;">
                ${isBlind
                  ? (this.blendHelpLevel === 0 ? "Decode &amp; blend aloud on your own first — no hints!" : this.blendHelpLevel === 1 ? "Help 1/2: Use the sound buttons to blend aloud!" : "Help 2/2: Tap any sound you need, then blend aloud!")
                  : "Blend the sounds together aloud — then check!"}
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                <button id="prevWordBtn" class="btn-secondary" ${this._canPrevNav("blend") ? "" : "disabled"} type="button">←</button>
                ${isBlind && this.blendHelpLevel < 2
                  ? `<button id="blendHelpBtn" class="btn-secondary" type="button">💡 Help (${this.blendHelpLevel + 1}/2)</button>`
                  : ""
                }
                <button id="revealPicBtn" class="btn-primary" type="button">👁️ Check &amp; Hear</button>
              </div>`
            : this.blendFixMode
              ? `<div class="feedback-banner fixit">
                    <span class="verdict-stamp">🔧</span>
                    <span>FIX IT NOW: Listen to the smooth blend of "${w.word}", then blend it smoothly aloud yourself before confirming!</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:12px;">
                    <span style="font-size:2.4rem;line-height:1;">${w.emoji}</span>
                    <button id="playSmoothBtn" class="btn-secondary" type="button">🌊 Hear Smooth Blend</button>
                    <button id="blendFixedBtn" class="btn-success" type="button">✅ Blended Smoothly → Next</button>
                  </div>`
              : `${this._renderStreakPips(st)}
                  <div class="reveal-box">
                    <span class="reveal-emoji">${w.emoji}</span>
                    <div style="font-size:1.25rem;font-weight:800;">${w.word}${usedHint ? (isBlind ? ' <span style="font-size:0.8rem;color:var(--ink-muted);">(with help — try blind next!)</span>' : ' <span style="font-size:0.8rem;color:var(--ink-muted);">(🚂 blended with sound help)</span>') : ""}</div>
                  </div>
                  <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                    <button id="playFullWordBtn" class="btn-secondary" type="button">🔊 Hear</button>
                    <button id="playSmoothBtn" class="btn-secondary" type="button">🌊 Blend</button>
                    <button id="gotWordBtn" class="btn-success" type="button">${usedHint ? (isBlind ? "✅ Got It (Helped) →" : "✅ Got It (Train) →") : `⭐ Got It! (${Math.min(3, (st.streak || 0) + 1)}/3)`}</button>
                    <button id="repeatSoonWordBtn" class="btn-secondary" type="button">❌ Missed / Fix Now</button>
                  </div>`
          }
        </div>
      `;

      const highlightStep = (step) => {
        stage.querySelectorAll(".phoneme-btn-card").forEach((el, idx) => {
          el.classList.toggle("active-sound", step === "word" || idx === step);
        });
      };

      if (isBlind && this.blendPace === "speed" && !this.revealed && !this.blendFixMode) {
        this._startSpeedCountdown(this.blendSpeedSec, () => {
          this.store.recordWord(w.word, false);
          this.revealed = true;
          this.blendFixMode = true;
          this.audio.playContinuousBlend(audioSegs, { word: w.word, type: "real", onStep: highlightStep });
          this.render();
        });
      }

      if (allowTileAudio) {
        stage.querySelectorAll(".phoneme-btn-card").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (!isBlind && !this.revealed) this.blendAudioHelped = true;
            const idx = Number(btn.dataset.segIdx);
            highlightStep(idx);
            this.audio.playPhoneme(btn.dataset.gpc);
            setTimeout(() => highlightStep(-1), 380);
          });
        });
      }

      const blendHelpBtn = document.getElementById("blendHelpBtn");
      if (blendHelpBtn) {
        blendHelpBtn.addEventListener("click", () => {
          this._stopTimers();
          this.blendHelpLevel = Math.min(2, this.blendHelpLevel + 1);
          this.render();
        });
      }

      const smoothBtn = document.getElementById("playSmoothBtn");
      if (smoothBtn) {
        smoothBtn.addEventListener("click", () => {
          this.audio.playContinuousBlend(audioSegs, { word: w.word, type: "real", onStep: highlightStep });
        });
      }

      const fullBtn = document.getElementById("playFullWordBtn");
      if (fullBtn) {
        fullBtn.addEventListener("click", () => {
          highlightStep("word");
          this.audio.playWord(w.word, "real");
          setTimeout(() => highlightStep(-1), 600);
        });
      }

      const slider = document.getElementById("trainSlider");
      if (slider) {
        const knob = document.getElementById("trainKnob");
        const fill = document.getElementById("trainRailFill");
        const stations = Array.from(slider.querySelectorAll(".train-station"));
        let activeIdx = -1;
        let dragging = false;
        let clearHighlightTimer = null;

        const updateVisual = (frac, idx, fireSound) => {
          const clamped = Math.max(0, Math.min(1, frac));
          const pct = clamped * 100;
          if (knob) knob.style.left = `${pct}%`;
          if (fill) fill.style.width = `${pct}%`;
          slider.setAttribute("aria-valuenow", String(idx + 1));
          slider.classList.toggle("completed", clamped >= 0.94);
          stations.forEach((stEl, i) => {
            stEl.classList.toggle("active", i === idx);
            stEl.classList.toggle("passed", i < idx);
          });
          if (fireSound && idx >= 0 && idx < audioSegs.length) {
            if (!this.revealed) this.blendAudioHelped = true;
            if (clearHighlightTimer) {
              clearTimeout(clearHighlightTimer);
              clearHighlightTimer = null;
            }
            highlightStep(idx);
            this.audio.playPhoneme(audioSegs[idx]);
          }
        };

        const handlePointerAt = (clientX, forceTrigger) => {
          const rect = slider.getBoundingClientRect();
          if (!rect.width) return;
          const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
          const idx = Math.min(audioSegs.length - 1, Math.floor(frac * audioSegs.length));
          const shouldFire = forceTrigger || idx !== activeIdx;
          activeIdx = idx;
          updateVisual(frac, idx, shouldFire);
        };

        // Prevent iPad Safari from stealing swipe gestures for scrolling & unlock audio on touch
        slider.addEventListener("touchstart", (ev) => {
          ev.preventDefault();
          this.audio.unlockSync();
        }, { passive: false });
        slider.addEventListener("touchmove", (ev) => {
          ev.preventDefault();
        }, { passive: false });

        slider.addEventListener("pointerdown", (ev) => {
          ev.preventDefault();
          this.audio.unlockSync();
          dragging = true;
          slider.classList.add("dragging");
          if (slider.setPointerCapture) {
            try {
              slider.setPointerCapture(ev.pointerId);
            } catch {
              // ignore capture errors on synthetic pointers
            }
          }
          handlePointerAt(ev.clientX, true);
        });

        slider.addEventListener("pointermove", (ev) => {
          if (!dragging) return;
          ev.preventDefault();
          handlePointerAt(ev.clientX, false);
        });

        const endSlide = (ev) => {
          if (!dragging) return;
          dragging = false;
          slider.classList.remove("dragging");
          if (ev && slider.releasePointerCapture) {
            try {
              slider.releasePointerCapture(ev.pointerId);
            } catch {
              // ignore
            }
          }
          clearHighlightTimer = setTimeout(() => highlightStep(-1), 450);
          // No auto-spoiler full word playback — child blends aloud first, then taps Check & Hear!
        };

        slider.addEventListener("pointerup", endSlide);
        slider.addEventListener("pointercancel", endSlide);

        slider.addEventListener("keydown", (ev) => {
          if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
          ev.preventDefault();
          const delta = ev.key === "ArrowRight" ? 1 : -1;
          const nextIdx = Math.max(0, Math.min(audioSegs.length - 1, (activeIdx < 0 ? -1 : activeIdx) + delta));
          activeIdx = nextIdx;
          const frac = (nextIdx + 0.5) / audioSegs.length;
          updateVisual(frac, nextIdx, true);
        });
      }

      const step1 = document.getElementById("step1Btn");
      if (step1) {
        step1.addEventListener("click", () => {
          if (!this.revealed) this.blendAudioHelped = true;
          this.successiveStep = 1;
          this.audio.playContinuousBlend(audioSegs.slice(0, 2), { onStep: highlightStep });
        });
      }
      const step2 = document.getElementById("step2Btn");
      if (step2) {
        step2.addEventListener("click", () => {
          if (!this.revealed) this.blendAudioHelped = true;
          this.successiveStep = 2;
          stage.querySelectorAll(".phoneme-btn-card").forEach((el) => (el.style.opacity = "1"));
          this.audio.playContinuousBlend(audioSegs, { onStep: highlightStep });
        });
      }

      const revealBtn = document.getElementById("revealPicBtn");
      if (revealBtn) {
        revealBtn.addEventListener("click", () => {
          this._stopTimers();
          this.blendRevealElapsedMs = Date.now() - this.cardShownMs;
          this.revealed = true;
          this.audio.playWord(w.word, "real");
          this.render();
        });
      }

      const prevWordBtn = document.getElementById("prevWordBtn");
      if (prevWordBtn) {
        prevWordBtn.addEventListener("click", () => {
          this._stopTimers();
          this._pickBlendWord(w.word, -1);
          this.render();
        });
      }
      const gotWordBtn = document.getElementById("gotWordBtn");
      if (gotWordBtn) {
        gotWordBtn.addEventListener("click", () => {
          this.store.recordWord(w.word, true, { usedHint, reactionMs: usedHint ? null : this.blendRevealElapsedMs || null });
          this._pickBlendWord(w.word, 1);
          this.render();
        });
      }
      const repeatSoonBtn = document.getElementById("repeatSoonWordBtn");
      if (repeatSoonBtn) {
        repeatSoonBtn.addEventListener("click", () => {
          this.store.recordWord(w.word, false);
          this.blendFixMode = true;
          this.audio.playContinuousBlend(audioSegs, { word: w.word, type: "real", onStep: highlightStep });
          this.render();
        });
      }
      const blendFixedBtn = document.getElementById("blendFixedBtn");
      if (blendFixedBtn) {
        blendFixedBtn.addEventListener("click", () => {
          this.blendFixMode = false;
          this._pickBlendWord(w.word, 1);
          this.render();
        });
      }
    }

    stage.querySelectorAll(".rung-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._stopTimers();
        this.blendRung = Number(btn.dataset.rung);
        this.currentWord = null;
        this.oralChoices = [];
        this.blendHelpLevel = 0;
        this.blendAudioHelped = false;
        this.blendFixMode = false;
        this.render();
      });
    });

    const toggleSchoolBtn = document.getElementById("toggleSchoolWordsBtn");
    if (toggleSchoolBtn) {
      toggleSchoolBtn.addEventListener("click", () => {
        this.filterSchoolWords = !this.filterSchoolWords;
        if (this.filterSchoolWords) {
          this.filterGpc = null;
          this.blendFilterWeak = false;
        }
        this.currentWord = null;
        this.oralChoices = [];
        this.render();
      });
    }

    const toggleWeakBtn = document.getElementById("toggleBlendWeakBtn");
    if (toggleWeakBtn) {
      toggleWeakBtn.addEventListener("click", () => {
        this.blendFilterWeak = !this.blendFilterWeak;
        if (this.blendFilterWeak) this.filterSchoolWords = false;
        this.currentWord = null;
        this.render();
      });
    }

    const togglePaceBtn = document.getElementById("toggleBlendPaceBtn");
    if (togglePaceBtn) {
      togglePaceBtn.addEventListener("click", () => {
        this._stopTimers();
        this.blendPace = this.blendPace === "speed" ? "relaxed" : "speed";
        this.revealed = false;
        this.blendFixMode = false;
        this.blendHelpLevel = 0;
        this.cardShownMs = Date.now();
        this.render();
      });
    }

    const clearFilter = document.getElementById("clearGpcFilter");
    if (clearFilter) {
      clearFilter.addEventListener("click", () => {
        this.filterGpc = null;
        this.currentWord = null;
        this.render();
      });
    }
  },
};
