/**
 * 5-Min Daily Drill (header 🎯 5m Drill button).
 * Mixed into PhonicsApp.prototype by ../app.js, so `this` is the app instance.
 * Shared state, scope helpers, timers and streak pips live in ../app.js.
 */

export const DrillView = {
  /* ==================== 0. GUIDED 5-MIN DAILY MASTERY DRILL ==================== */
  _startDailyDrill() {
    const scopedGpcs = this._scopedPhonemes();
    const scopedWords = this._scopedRealWords();
    const scopedCews = this._scopedCews();
    const wkInfo = this.data.weekMeta[this.store.state.selectedWeek];
    const weekGpcIds = new Set(wkInfo?.gpcs || []);
    const weekWordSet = new Set(wkInfo?.school_words || []);

    const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
    const queue = [];
    const usedSlow = new Set();

    // Stage 1: Slow & Exact (4 items: 2 priority sounds + 1 Tricky + 1 Blind Blend word)
    const wkGpcs = shuffle(scopedGpcs.filter((p) => weekGpcIds.has(p.id)));
    const otherGpcs = shuffle(scopedGpcs.filter((p) => !weekGpcIds.has(p.id)));
    for (const g of [...wkGpcs, ...otherGpcs].slice(0, 2)) {
      queue.push({ stage: 1, stageLabel: "🐢 Stage 1 · Slow & Exact", kind: "gpc", timedSec: 0, item: g });
      usedSlow.add(`g:${g.id}`);
    }
    const cewPick = shuffle(scopedCews)[0];
    if (cewPick) {
      queue.push({ stage: 1, stageLabel: "🐢 Stage 1 · Slow & Exact", kind: "cew", timedSec: 0, item: cewPick });
      usedSlow.add(`w:${cewPick.word}`);
    }
    const wkWords = shuffle(scopedWords.filter((w) => weekWordSet.has(w.word)));
    const blendPick = wkWords[0] || shuffle(scopedWords)[0];
    if (blendPick) {
      queue.push({ stage: 1, stageLabel: "🐢 Stage 1 · Slow & Exact", kind: "word", timedSec: 0, item: blendPick });
      usedSlow.add(`w:${blendPick.word}`);
    }

    // Stage 2: Weak-Spot Repair (up to 4 items across missed / slow / streak < 3)
    const weakGpcs = this.store.getDrillTargets(scopedGpcs, "id", "gpcStats").filter((g) => !usedSlow.has(`g:${g.id}`)).slice(0, 2);
    const weakWords = this.store.getDrillTargets(scopedWords, "word", "wordStats").filter((w) => !usedSlow.has(`w:${w.word}`)).slice(0, 2);
    for (const g of weakGpcs) {
      queue.push({ stage: 2, stageLabel: "🔥 Stage 2 · Weak-Spot Repair", kind: "gpc", timedSec: 0, item: g });
    }
    for (const w of weakWords) {
      queue.push({ stage: 2, stageLabel: "🔥 Stage 2 · Weak-Spot Repair", kind: "word", timedSec: 0, item: w });
    }

    // Stage 3: Fast Fluency Sprint (6 timed items: 4s Sounds + 3s Tricky + 5s Blind Words)
    const fastGpcs = shuffle(scopedGpcs).slice(0, 3);
    const fastCews = shuffle(scopedCews).slice(0, 1);
    const fastWords = shuffle(wkWords.length >= 2 ? wkWords : scopedWords).slice(0, 2);
    const fastPool = shuffle([
      ...fastGpcs.map((g) => ({ stage: 3, stageLabel: "⚡ Stage 3 · Fast Fluency", kind: "gpc", timedSec: 4, item: g })),
      ...fastCews.map((c) => ({ stage: 3, stageLabel: "⚡ Stage 3 · Fast Fluency", kind: "cew", timedSec: 3, item: c })),
      ...fastWords.map((w) => ({ stage: 3, stageLabel: "⚡ Stage 3 · Fast Fluency", kind: "word", timedSec: 5, item: w })),
    ]);
    queue.push(...fastPool);

    this.dailyQueue = queue;
    this.dailyIdx = 0;
    this.dailyRevealed = false;
    this.dailyFixMode = false;
    this.dailyResults = [];
    this.dailyDone = false;
    this.cardShownMs = Date.now();
    this.audio.pickSessionVoice();
  },

  _renderDailyDrill(stage) {
    this._stopTimers();
    if (!this.dailyQueue.length) this._startDailyDrill();

    if (this.dailyDone || this.dailyIdx >= this.dailyQueue.length) {
      const total = this.dailyResults.length || 1;
      const okCount = this.dailyResults.filter((r) => r.ok).length;
      const accPct = Math.round((okCount / total) * 100);
      const msList = this.dailyResults.filter((r) => r.ok && r.ms).map((r) => r.ms);
      const avgSec = msList.length ? (msList.reduce((a, b) => a + b, 0) / msList.length / 1000).toFixed(2) : null;
      const missed = this.dailyResults.filter((r) => !r.ok);

      stage.innerHTML = `
        <div class="blend-card">
          <div style="font-size:3rem;">🏆</div>
          <h3 style="margin:0;font-size:1.45rem;">5-Min Daily Drill Complete!</h3>
          <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
            <span class="streak-fire-pill">✅ Accuracy: ${okCount}/${total} (${accPct}%)</span>
            ${avgSec ? `<span class="streak-fire-pill">⚡ Avg Speed: ${avgSec}s</span>` : ""}
          </div>
          ${missed.length
            ? `<div style="width:100%;max-width:520px;text-align:center;">
                <div style="font-weight:800;color:var(--ink-muted);margin-bottom:6px;">Scheduled for +2 / +5 review (tap to hear):</div>
                <div class="exemplar-chips" style="justify-content:center;">
                  ${missed.map((m) => `<button class="word-chip daily-review-btn" data-kind="${m.kind}" data-key="${m.key}" type="button">🔊 ${m.label}</button>`).join("")}
                </div>
              </div>`
            : `<div class="feedback-banner ok"><span class="verdict-stamp">🌟</span><span>100% clean recall! Every card locked in!</span></div>`
          }
          <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
            <button id="dailyRestartBtn" class="btn-primary" type="button">🔄 New 5-Min Drill</button>
            <button id="dailyExitBtn" class="btn-secondary" type="button">← Back to Sounds</button>
          </div>
        </div>
      `;
      stage.querySelectorAll(".daily-review-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (btn.dataset.kind === "gpc") this.audio.playPhoneme(btn.dataset.key);
          else if (btn.dataset.kind === "cew") this.audio.playWord(btn.dataset.key, "cew");
          else this.audio.playWord(btn.dataset.key, "real");
        });
      });
      document.getElementById("dailyRestartBtn").addEventListener("click", () => {
        this._startDailyDrill();
        this.render();
      });
      document.getElementById("dailyExitBtn").addEventListener("click", () => {
        const dailyBtn = document.getElementById("dailyDrillBtn");
        if (dailyBtn) dailyBtn.classList.remove("active");
        this._switchModeTab("sounds");
        this.render();
      });
      return;
    }

    const cur = this.dailyQueue[this.dailyIdx];
    const progressPct = Math.round(((this.dailyIdx) / this.dailyQueue.length) * 100);
    const label = cur.kind === "gpc" ? cur.item.grapheme : cur.item.word;
    const key = cur.kind === "gpc" ? cur.item.id : cur.item.word;
    const st = cur.kind === "gpc" ? this.store.getGpcStatus(key) : this.store.getWordStatus(key);
    const promptHint =
      cur.kind === "gpc"
        ? "Say the pure sound aloud first!"
        : cur.kind === "cew"
          ? "Sight-read this tricky word whole!"
          : "Decode & blend this word aloud!";

    const playCurAudio = () => {
      if (cur.kind === "gpc") this.audio.playPhoneme(cur.item.id);
      else if (cur.kind === "cew") this.audio.playWord(cur.item.word, "cew");
      else this.audio.playWord(cur.item.word, "real");
    };

    const playCurFixAudio = () => {
      if (cur.kind === "word") {
        this.audio.playContinuousBlend(this._wordAudioSegments(cur.item), { word: cur.item.word, type: "real" });
      } else {
        playCurAudio();
      }
    };

    stage.innerHTML = `
      <div class="sound-toolbar">
        <span class="daily-stage-badge">${cur.stageLabel}</span>
        <span style="font-weight:800;color:var(--ink-muted);font-size:0.88rem;">Card ${this.dailyIdx + 1} / ${this.dailyQueue.length}</span>
      </div>
      <div class="blend-card">
        <div class="daily-progress-bar">
          <div class="timer-bar-track"><div class="timer-bar-fill" style="width:${progressPct}%;background:var(--indigo);"></div></div>
        </div>
        ${cur.timedSec > 0 && !this.dailyRevealed && !this.dailyFixMode
          ? `<div class="speed-hud"><div class="speed-hud-row"><span>⚡ Beat ${cur.timedSec}s!</span><span id="speedTimerText">⏱️ ${cur.timedSec}.0s</span></div><div class="timer-bar-track"><div id="speedTimerFill" class="timer-bar-fill" style="width:100%"></div></div></div>`
          : ""
        }
        <div class="blind-word-card">${label}</div>
        ${!this.dailyRevealed && !this.dailyFixMode
          ? `<div style="font-weight:800;color:var(--ink-muted);font-size:0.9rem;">${promptHint}</div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                <button id="dailyRevealBtn" class="btn-primary" type="button">👁️ Reveal &amp; Hear</button>
              </div>`
          : this.dailyFixMode
            ? `<div class="feedback-banner fixit">
                  <span class="verdict-stamp">🔧</span>
                  <span>FIX IT NOW: Listen to "${label}", repeat it accurately aloud once, then confirm!</span>
                </div>
                <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                  <button id="dailyHearBtn" class="btn-secondary" type="button">🔊 Hear "${label}"</button>
                  <button id="dailyFixedBtn" class="btn-success" type="button">✅ Repeated Correctly → Next</button>
                </div>`
            : `${this._renderStreakPips(st)}
                ${cur.kind === "word" && cur.item.emoji ? `<div style="font-size:2.4rem;line-height:1;">${cur.item.emoji}</div>` : ""}
                <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                  <button id="dailyHearBtn" class="btn-secondary" type="button">🔊 Hear</button>
                  <button id="dailyGotBtn" class="btn-success" type="button">⭐ Got It! (${Math.min(3, (st.streak || 0) + 1)}/3)</button>
                  <button id="dailyMissBtn" class="btn-secondary" type="button">❌ Missed / Fix Now</button>
                </div>`
        }
      </div>
    `;

    const advanceDaily = () => {
      this._stopTimers();
      this.dailyIdx += 1;
      this.dailyRevealed = false;
      this.dailyFixMode = false;
      this.cardShownMs = Date.now();
      if (this.dailyIdx >= this.dailyQueue.length) this.dailyDone = true;
      this.audio.pickSessionVoice();
      this.render();
    };

    const recordMiss = () => {
      this._stopTimers();
      if (cur.kind === "gpc") this.store.recordGpc(key, false);
      else this.store.recordWord(key, false);
      this.dailyResults.push({ kind: cur.kind, key, label, ok: false, ms: null });
      this.dailyRevealed = true;
      this.dailyFixMode = true;
      playCurFixAudio();
      this.render();
    };

    if (cur.timedSec > 0 && !this.dailyRevealed && !this.dailyFixMode) {
      this._startSpeedCountdown(cur.timedSec, recordMiss);
    }

    const revealBtn = document.getElementById("dailyRevealBtn");
    if (revealBtn) {
      revealBtn.addEventListener("click", () => {
        this._stopTimers();
        this.dailyRevealElapsedMs = Date.now() - this.cardShownMs;
        this.dailyRevealed = true;
        playCurAudio();
        this.render();
      });
    }
    const hearBtn = document.getElementById("dailyHearBtn");
    if (hearBtn) hearBtn.addEventListener("click", playCurFixAudio);
    const gotBtn = document.getElementById("dailyGotBtn");
    if (gotBtn) {
      gotBtn.addEventListener("click", () => {
        const ms = this.dailyRevealElapsedMs || null;
        if (cur.kind === "gpc") this.store.recordGpc(key, true, { reactionMs: ms });
        else this.store.recordWord(key, true, { reactionMs: ms });
        this.dailyResults.push({ kind: cur.kind, key, label, ok: true, ms });
        advanceDaily();
      });
    }
    const missBtn = document.getElementById("dailyMissBtn");
    if (missBtn) missBtn.addEventListener("click", recordMiss);
    const fixedBtn = document.getElementById("dailyFixedBtn");
    if (fixedBtn) fixedBtn.addEventListener("click", advanceDaily);
  },
};
