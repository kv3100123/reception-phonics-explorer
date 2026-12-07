/**
 * Parent drawer: progress diagnostics, word manager, Family Voice Studio.
 * Mixed into PhonicsApp.prototype by ../app.js, so `this` is the app instance.
 * Shared state, scope helpers, timers and streak pips live in ../app.js.
 */

import { HUMAN_SLOTS } from "../audio.js";
import { renderMouthCue } from "../mouth_svg.js";
import { renderTripodGripSvg, UK_HANDWRITING_COACH_TIPS } from "../handwriting.js";

export const DrawerView = {
  /* ==================== PARENT MANDARIN DRAWER & STUDIO ==================== */
  async renderDrawer() {
    const body = document.getElementById("parentDrawerBody");
    const sel = this.data.phonemeMap[this.selectedGpc];
    const recSpeaker = this.recSpeaker || "mum";
    const hasCustom = await this.audio.hasCustomPhoneme(sel.id, recSpeaker);
    const slotRecordedMap = {};
    for (const sl of HUMAN_SLOTS) {
      slotRecordedMap[sl.id] = await this.audio.hasCustomPhoneme(sel.id, sl.id);
    }
    const { weakWords, weakPairs, weakGpcs, slowWords, slowGpcs } = this.store.getWeakSpots();
    const wkInfo = this.data.weekMeta[this.store.state.selectedWeek];
    const latestSchoolWeek = this.data.curriculum.latest_school_week || "p3_w5";
    const latestWkInfo = this.data.weekMeta[latestSchoolWeek];
    const speedRec = this.store.state.speedRecords || {};

    const scopedWords = this._scopedRealWords();
    const scopedGpcs = this._scopedPhonemes();
    const scopeSummary = this.store.getProgressSummary(scopedWords, scopedGpcs);
    const allSummary = this.store.getProgressSummary(this.data.realWords, this.data.phonemes);

    const pctBar = (label, pct, sub) => `
      <div class="pct-row">
        <div class="pct-label-row"><span>${label}</span><span><b>${pct}%</b> (${sub})</span></div>
        <div class="pct-bar-track"><div class="pct-bar-fill" style="width:${pct}%"></div></div>
      </div>`;

    const q = (this.wordSearchQuery || "").trim().toLowerCase();
    const statusFilter = this.wordFilterStatus || "all";
    const matchingWords = scopedWords.filter((item) => {
      const st = this.store.getWordStatus(item.word);
      if (statusFilter !== "all" && st.status !== statusFilter) return false;
      if (q && !item.word.includes(q)) return false;
      return true;
    });

    const wordRowsHtml = matchingWords
      .slice(0, 80)
      .map((item) => {
        const st = this.store.getWordStatus(item.word);
        const badge =
          st.fluent
            ? `⚡ 3/3 (${(st.avgMs / 1000).toFixed(1)}s)`
            : st.status === "mastered"
              ? `⭐ 3/3`
              : st.status === "needs_practice"
                ? `🔥 0/3 Fix`
                : st.seen > 0
                  ? `⏳ ${st.streak}/3`
                  : "🆕 Unseen";
        return `
          <div class="word-nav-row">
            <div><b>${item.word}</b> ${item.emoji || ""} <span style="color:#64748B;font-size:0.78rem;">· ${badge} (✓${st.correct}/✗${st.missed})</span></div>
            <div class="word-nav-actions">
              <button class="mini-action-btn primary jump-word-btn" data-word="${item.word}" type="button" title="Jump directly to this word">🎯 Jump</button>
              <button class="mini-action-btn warn repeat-word-btn" data-word="${item.word}" type="button" title="Move to Repeat / Needs Practice">🔁 Repeat</button>
              <button class="mini-action-btn reset-word-btn" data-word="${item.word}" type="button" title="Reset just this word to Unseen">↺ Reset</button>
            </div>
          </div>`;
      })
      .join("");

    const tipsOn = this.store.state.showParentTips !== false;

    body.innerHTML = `
      <details class="drawer-guide-details">
        <summary>
          <span>📖 家长使用说明</span>
          <span style="font-size:0.76rem;color:var(--ink-muted);">展开 / 收起</span>
        </summary>
        <ul class="drawer-guide-list">
          <li><b>掌握标准</b>：无提示连续答对 3 次计为掌握；使用提示不计入连对。</li>
          <li><b>错题修正</b>：答错需当场修正后才可下一题，并在 +2、+5 题后自动复测。</li>
          <li><b>流利度</b>：记录反应时长，≤2.2 秒为流利，&gt;2.2 秒归为偏慢待提速。</li>
          <li><b>日常用法</b>：每天 1 轮 5m Drill 随机训练，按需配合 Ear 辨音或 Write 书写。</li>
        </ul>
      </details>

      <div class="coach-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <h3 style="margin:0;">📍 UK Reception ULS 课程进度</h3>
          <button id="toggleParentTipsBtn" class="mini-action-btn ${tipsOn ? "primary" : ""}" type="button">
            ${tipsOn ? "👁️ 屏上家长小字：开" : "🙈 屏上家长小字：关"}
          </button>
        </div>
        <div class="zh-text">
          当前选择：<b>${wkInfo ? wkInfo.label : "All"}</b>${wkInfo?.school_term ? ` · ${wkInfo.school_term}` : ""}<br/>
          重点目标：${wkInfo ? wkInfo.focus : ""}<br/>
          推荐当前周次：<b>${latestWkInfo ? latestWkInfo.label : latestSchoolWeek}</b><br/>
          语音设置：<b>${({
        uk_human: "UK Teacher (Real Human Voice)",
        bf_emma: "UK Voice 1 (Female · Default)",
        bf_alice: "UK Voice 2 (Female)",
        bm_george: "UK Voice 3 (Male)",
        bm_daniel: "UK Voice 4 (Male)",
        us_jenny: "US Voice 1 (Female)",
        us_guy: "US Voice 2 (Male)",
        au_natasha: "AU Voice (Female)",
        mix: "Auto-Mix UK (真人 + 1–4 轮换)",
        mix_global: "Auto-Mix Global (真人 + UK+US+AU 轮换)",
      }[this.store.state.voiceMode] || this.store.state.voiceMode)}</b>
        </div>
        ${wkInfo?.school_words?.length
        ? `<div style="margin-top:8px;">
              <div style="font-size:0.82rem;font-weight:800;color:var(--ink-muted);margin-bottom:4px;">📚 本周核心拼读词 (点词可听):</div>
              <div class="exemplar-chips">
                ${wkInfo.school_words.map((sw) => `<button class="mini-action-btn jump-word-btn" data-word="${sw}" type="button">${sw}</button>`).join("")}
              </div>
            </div>`
        : ""
      }
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <button id="jumpLatestSchoolWeekBtn" class="mini-action-btn primary" type="button">📅 Jump to Recommended Week (${latestSchoolWeek.toUpperCase()})</button>
          <a class="mini-action-btn primary" href="/worksheet.html?type=weekly&week=${encodeURIComponent(this.store.state.selectedWeek || latestSchoolWeek)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">🖨️ Print Weekly Word Sheet ↗</a>
          <a class="mini-action-btn" href="/worksheet.html?type=fluency&week=${encodeURIComponent(this.store.state.selectedWeek || latestSchoolWeek)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">📄 Print Fluency Sheet ↗</a>
          ${wkInfo?.pronunciation_video ? `<a class="mini-action-btn" href="${wkInfo.pronunciation_video}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">🎬 Pure Sounds Video ↗</a>` : ""}
        </div>
      </div>

      <div class="coach-card">
        <h3>📊 掌握标准（无提示连对 3 次毕业）与反应速度</h3>
        <div class="zh-text" style="margin-bottom:8px;">
          累计星星：⭐ <b>${this.store.state.stars}</b> · 拼读正确率：<b>${scopeSummary.accuracyPct}%</b><br/>
          ⚡ 自动化达标（≤2.2s）：音素 <b>${scopeSummary.gpcsFluent}/${scopeSummary.gpcsTotal}</b> · 单词 <b>${scopeSummary.wordsFluent}/${scopeSummary.wordsTotal}</b><br/>
          🐢 准但偏慢（>2.2s 需提速）：音素 ${slowGpcs.length ? slowGpcs.slice(0, 10).join(", ") : "暂无"} · 单词 ${slowWords.length ? slowWords.slice(0, 8).join(", ") : "暂无"}<br/>
          🔥 待快改清零：音素 ${weakGpcs.length ? weakGpcs.slice(0, 12).join(", ") : "暂无"} · 词 ${weakWords.length ? weakWords.slice(0, 10).join(", ") : "暂无"} · 对立音 ${weakPairs.length ? weakPairs.join(", ") : "暂无"}<br/>
          🏆 限时纪录：听音抢答 <b>${speedRec.quizBestStreak || 0}连对</b>${speedRec.quizFastestMs ? ` (${(speedRec.quizFastestMs / 1000).toFixed(2)}s)` : ""} · 闪卡速读 <b>${speedRec.flashBestStreak || 0}连对</b>
        </div>
        ${pctBar("当前范围音素 3/3 掌握 (Sounds 3x Streak)", scopeSummary.gpcMasteredPct, `${scopeSummary.gpcsMastered}/${scopeSummary.gpcsTotal}`)}
        ${pctBar("当前范围单词 3/3 掌握 (Words 3x Streak)", scopeSummary.masteredPct, `${scopeSummary.wordsMastered}/${scopeSummary.wordsTotal}`)}
        ${pctBar("当前范围单词已学覆盖 (Words Seen)", scopeSummary.seenPct, `${scopeSummary.wordsSeen}/${scopeSummary.wordsTotal}`)}
        ${pctBar("全部 Reception Phases 2–4 单词 3/3 掌握率", allSummary.masteredPct, `${allSummary.wordsMastered}/${allSummary.wordsTotal}`)}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <button id="drillWeakSoundsBtn" class="mini-action-btn primary" type="button">🔥 Drill Weak Sounds (${this.store.getDrillTargets(scopedGpcs, "id", "gpcStats").length})</button>
          <button id="drillWeakWordsBtn" class="mini-action-btn primary" type="button">🔥 Drill Weak Words (${this.store.getDrillTargets(scopedWords, "word", "wordStats").length})</button>
          <button id="startDailyFromDrawerBtn" class="mini-action-btn primary" type="button">🎯 Start 5-Min Daily Drill</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <button id="freshShuffleBtn" class="btn-secondary" style="min-height:40px;font-size:0.84rem;" type="button">🔀 Fresh Random Round</button>
          <button id="resetCurrentModeBtn" class="btn-secondary" style="min-height:40px;font-size:0.84rem;" type="button">↺ Reset This Tab (${this.mode})</button>
          <button id="resetScopeAllBtn" class="btn-secondary" style="min-height:40px;font-size:0.84rem;" type="button">↺ Reset Scope (All Modes)</button>
          <button id="resetProgressBtn" class="btn-secondary" style="min-height:40px;font-size:0.84rem;" type="button">⚠️ Reset All Progress</button>
        </div>
      </div>

      <div class="coach-card">
        <h3>🔍 查找 / 定位 / 重练或重置单词 (${matchingWords.length}/${scopedWords.length})</h3>
        <div class="word-nav-controls">
          <input id="wordSearchInput" class="word-search-input" type="search" placeholder="Search word (e.g. cat, ship, frog)..." value="${this.wordSearchQuery || ""}" />
          <div class="sub-pills" style="margin:0;">
            ${["all", "needs_practice", "unseen", "mastered"]
        .map(
          (stKey) =>
            `<button class="mini-action-btn status-filter-btn ${statusFilter === stKey ? "primary" : ""}" data-status="${stKey}" type="button">${stKey === "all"
              ? "All"
              : stKey === "needs_practice"
                ? "🔁 Needs Practice"
                : stKey === "unseen"
                  ? "🆕 Unseen"
                  : "⭐ Mastered"
            }</button>`
        )
        .join("")}
          </div>
          <div class="word-nav-list">
            ${wordRowsHtml || `<div class="zh-text">当前筛选条件下没有匹配的单词。</div>`}
          </div>
        </div>
      </div>

      <div class="coach-card">
        <h3>🗣️ 当前音素口腔解剖辅导：<code>${sel.grapheme}</code> (/${sel.ipa}/)</h3>
        <div class="mouth-box" style="margin:8px 0;">
          ${renderMouthCue(sel.mouth_cue_id).svg}
          <div style="font-size:0.84rem;font-weight:700;color:var(--ink);">🔬 ${renderMouthCue(sel.mouth_cue_id).title}</div>
        </div>
        <p class="zh-text">${sel.mandarin_parent_tip}</p>
      </div>

      ${this.currentPair
        ? `<div class="coach-card">
              <h3>👂 当前最小对立词提示 (${this.currentPair.title})</h3>
              <p class="zh-text">${this.currentPair.zh_note}</p>
            </div>`
        : ""
      }

      <div class="coach-card">
        <h3>✍️ 英国名校执笔与书写指导 (UK Handwriting Guide)</h3>
        <div style="margin:6px 0;">${renderTripodGripSvg()}</div>
        ${UK_HANDWRITING_COACH_TIPS.map(
          (tip) => `<p class="zh-text" style="margin:6px 0;"><b>${tip.icon} ${tip.title}:</b> ${tip.zh}</p>`
        ).join("")}
      </div>

      <div class="coach-card">
        <h3>🎙️ 多人真人发音录制室 (Multi-Speaker Human Studio)</h3>
        <p class="zh-text">保留内置<b>英国老师真实人声</b>不覆盖；可分别以妈妈/爸爸/助教身份为 <b>"${sel.grapheme}"</b> 录真人口音。在 <b>Auto-Mix</b> 模式下，应用会自动在英国老师和已录制的家人声音间随机轮换，用真实多说话人训练防过拟合！</p>
        <div class="sub-pills" style="margin:6px 0 8px;">
          ${HUMAN_SLOTS.map(
            (sl) => `<button class="mini-action-btn rec-slot-btn ${recSpeaker === sl.id ? "primary" : ""}" data-slot="${sl.id}" type="button">${sl.label} ${slotRecordedMap[sl.id] ? "✓" : ""} (${this.audio.getRecordedCountForSpeaker(sl.id)}/49)</button>`
          ).join("")}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <button id="recPhonemeBtn" class="btn-secondary" style="min-height:44px;font-size:0.9rem;" type="button">
            ${this.recordingGpc === sel.id ? "⏹️ Stop Recording" : "🎙️ Record '" + sel.grapheme + "' (" + (HUMAN_SLOTS.find((s) => s.id === recSpeaker)?.label || recSpeaker) + ")"}
          </button>
          <button id="testPhonemeRecBtn" class="btn-secondary" style="min-height:44px;font-size:0.9rem;" type="button">🔊 Test Selected</button>
          <button id="testTeacherPhonemeBtn" class="btn-secondary" style="min-height:44px;font-size:0.9rem;" type="button">👩‍🏫 Play UK Teacher</button>
          ${hasCustom
        ? `<button id="resetPhonemeRecBtn" class="btn-secondary" style="min-height:44px;font-size:0.9rem;" type="button">🗑️ Clear This Slot</button>`
        : ""
      }
        </div>
      </div>
    `;

    const toggleTipsBtn = document.getElementById("toggleParentTipsBtn");
    if (toggleTipsBtn) {
      toggleTipsBtn.addEventListener("click", () => {
        this.store.setShowParentTips(this.store.state.showParentTips === false);
        this._updateParentMicroTip();
        this.renderDrawer();
      });
    }

    body.querySelectorAll(".rec-slot-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.recSpeaker = btn.dataset.slot;
        this.renderDrawer();
      });
    });

    document.getElementById("testPhonemeRecBtn").addEventListener("click", () => {
      this.audio.playCustomSpeaker(sel.id, recSpeaker);
    });

    document.getElementById("testTeacherPhonemeBtn").addEventListener("click", () => {
      this.audio.playPhoneme(sel.id, "uk_human");
    });

    const resetRecBtn = document.getElementById("resetPhonemeRecBtn");
    if (resetRecBtn) {
      resetRecBtn.addEventListener("click", async () => {
        await this.audio.clearCustomPhoneme(sel.id, recSpeaker);
        this.renderDrawer();
      });
    }

    document.getElementById("recPhonemeBtn").addEventListener("click", async () => {
      if (this.recorder && this.recorder.state === "recording") {
        this.recorder.stop();
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert("Microphone recording requires HTTPS or localhost.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const chunks = [];
        const mr = new MediaRecorder(stream);
        this.recorder = mr;
        this.recordingGpc = sel.id;
        mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        mr.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
          await this.audio.saveCustomPhonemeBlob(sel.id, blob, recSpeaker);
          this.recordingGpc = null;
          this.renderDrawer();
        };
        mr.start();
        this.renderDrawer();
      } catch (err) {
        alert("Could not start microphone: " + err.message);
      }
    });

    const drillWeakSoundsBtn = document.getElementById("drillWeakSoundsBtn");
    if (drillWeakSoundsBtn) {
      drillWeakSoundsBtn.addEventListener("click", () => {
        this.soundSubMode = "flashcards";
        this.soundKindFilter = "needs_practice";
        this.currentFlashGpc = null;
        this._switchModeTab("sounds");
        this._closeDrawer();
        this.render();
      });
    }
    const drillWeakWordsBtn = document.getElementById("drillWeakWordsBtn");
    if (drillWeakWordsBtn) {
      drillWeakWordsBtn.addEventListener("click", () => {
        this.blendRung = 3;
        this.blendFilterWeak = true;
        this.filterSchoolWords = false;
        this.currentWord = null;
        this._switchModeTab("blend");
        this._closeDrawer();
        this.render();
      });
    }
    const startDailyBtn = document.getElementById("startDailyFromDrawerBtn");
    if (startDailyBtn) {
      startDailyBtn.addEventListener("click", () => {
        this._startDailyDrill();
        this.mode = "daily";
        document.querySelectorAll(".mode-tab").forEach((b) => {
          b.classList.remove("active");
          b.setAttribute("aria-selected", "false");
        });
        const dBtn = document.getElementById("dailyDrillBtn");
        if (dBtn) dBtn.classList.add("active");
        this._closeDrawer();
        this.render();
      });
    }

    const searchInput = document.getElementById("wordSearchInput");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        this.wordSearchQuery = searchInput.value;
        const pos = searchInput.selectionStart || 0;
        this.renderDrawer().then(() => {
          const inp = document.getElementById("wordSearchInput");
          if (inp) {
            inp.focus();
            inp.setSelectionRange(pos, pos);
          }
        });
      });
    }

    body.querySelectorAll(".status-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.wordFilterStatus = btn.dataset.status;
        this.renderDrawer();
      });
    });

    body.querySelectorAll(".jump-word-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const hit = this.data.realWords.find((rw) => rw.word === btn.dataset.word);
        if (!hit) return;
        this.currentWord = hit;
        this._pushNav("blend", hit);
        this.revealed = false;
        this.blendFixMode = false;
        this.blendHintStage = 0;
        this.successiveStep = 1;
        if (this.blendRung === 0) this.blendRung = 3;
        this._switchModeTab("blend");
        this._closeDrawer();
        this.render();
      });
    });

    body.querySelectorAll(".repeat-word-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.store.repeatWordSoon(btn.dataset.word);
        this.renderDrawer();
        this.render();
      });
    });

    body.querySelectorAll(".reset-word-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.store.resetWord(btn.dataset.word);
        this.renderDrawer();
        this.render();
      });
    });

    const jumpLatestBtn = document.getElementById("jumpLatestSchoolWeekBtn");
    if (jumpLatestBtn) {
      jumpLatestBtn.addEventListener("click", () => {
        this.store.state.selectedWeek = latestSchoolWeek;
        this.store.state.scopeMode = "cumulative";
        this.store.save();
        const wkSel = document.getElementById("weekSelector");
        const scSel = document.getElementById("scopeSelector");
        if (wkSel) wkSel.value = latestSchoolWeek;
        if (scSel) scSel.value = "cumulative";
        this._resetActiveCards();
        this._closeDrawer();
        this.render();
      });
    }

    document.getElementById("freshShuffleBtn").addEventListener("click", () => {
      this.store.reshuffleCooldowns();
      this._resetActiveCards();
      this._closeDrawer();
      this.render();
    });

    document.getElementById("resetCurrentModeBtn").addEventListener("click", () => {
      if (this.mode === "sounds") this.store.resetScopeGpcs(scopedGpcs);
      else if (this.mode === "pairs") this.store.resetPairs(this._scopedPairs());
      else if (this.mode === "aliens") this.store.resetWordSubset(this._scopedAlienWords(), "alienStats");
      else if (this.mode === "tricky") this.store.resetWordSubset(this._scopedCews(), "cewStats");
      else if (this.mode === "write") this.store.resetWriteStats();
      else this.store.resetScopeWords(scopedWords);
      this._resetActiveCards();
      this.render();
      this.renderDrawer();
    });

    document.getElementById("resetScopeAllBtn").addEventListener("click", () => {
      this.store.resetScopeAll({
        words: scopedWords,
        aliens: this._scopedAlienWords(),
        cews: this._scopedCews(),
        gpcs: scopedGpcs,
        pairs: this._scopedPairs(),
      });
      this._resetActiveCards();
      this.render();
      this.renderDrawer();
    });

    document.getElementById("resetProgressBtn").addEventListener("click", () => {
      if (typeof confirm === "function" && !confirm("Reset ALL stars, words, and sound progress?")) return;
      this.store.resetAll();
      this.currentWord = null;
      this.render();
      this.renderDrawer();
    });
  },
};
