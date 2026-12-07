/**
 * PhonicsApp core: state, header controls, tab routing (render), history nav, curriculum scope,
 * parent micro-tips and helpers shared by every tab (_stopTimers, _startSpeedCountdown, _renderStreakPips).
 * Each tab's UI lives in ./views/<tab>.js (see Object.assign below).
 */

import { loadAllData, isWeekInScope, isWordInScope } from "./data.js";
import { AudioEngine } from "./audio.js";
import { ProgressStore } from "./store.js";
import { DrillView } from "./views/drill.js";
import { SoundsView } from "./views/sounds.js";
import { SoundFlashcardsView } from "./views/sounds_flashcards.js";
import { SoundQuizView } from "./views/sounds_quiz.js";
import { SoundWallView } from "./views/sounds_wall.js";
import { BlendView } from "./views/blend.js";
import { BuildView } from "./views/build.js";
import { PairsView } from "./views/pairs.js";
import { AliensView } from "./views/aliens.js";
import { TrickyView } from "./views/tricky.js";
import { WriteView } from "./views/write.js";
import { DrawerView } from "./views/drawer.js";

class PhonicsApp {
  constructor() {
    this.data = null;
    this.audio = new AudioEngine();
    this.store = new ProgressStore();
    this.mode = "sounds";
    this.soundSubMode = "flashcards"; // "flashcards" | "quiz" | "wall"
    this.soundKindFilter = "all";     // "all" | "single" | "combo" | "needs_practice"
    this.soundCardScript = "flashcard"; // "flashcard" (lowercase) | "soundmat" (Aa)
    this.selectedGpc = "s";
    this.filterGpc = null; // optional filter when jumping from Sound Wall -> Blend
    this.filterSchoolWords = false; // optional filter for weekly core ULS words

    // Flashcard Recall state (Relaxed + Speed Recall)
    this.flashPace = "relaxed"; // "relaxed" | "speed"
    this.flashSpeedSec = 5;
    this.flashMaxLives = 3;
    this.flashSpeedState = "idle"; // "idle" | "running" | "paused_reveal" | "gameover"
    this.flashLives = 3;
    this.flashStreak = 0;
    this.flashScore = 0;
    this.flashMissedList = [];
    this.flashTimedOut = false;
    this.currentFlashGpc = null;
    this.flashRevealed = false;
    this.flashFixMode = false;     // Mandatory Fix-It-Now gate after a miss
    this.cardShownMs = Date.now(); // Tracks per-card reaction latency (ms)

    // Blind Sound Quiz state (Relaxed + Speed Challenge)
    this.quizPace = "relaxed"; // "relaxed" | "speed"
    this.quizSpeedSec = 8;
    this.quizMaxLives = 3;
    this.quizChoiceCount = 4;
    this.quizSpeedState = "idle"; // "idle" | "running" | "paused_reveal" | "gameover"
    this.quizLives = 3;
    this.quizStreak = 0;
    this.quizScore = 0;
    this.quizFastestMs = null;
    this.quizMissedList = [];
    this.quizTimedOut = false;
    this.quizLastMs = null;
    this.currentSoundQuiz = null;
    this.soundQuizPending = null;
    this.soundQuizResult = null;
    this.quizFixMode = false;      // Mandatory Fix-It-Now: child must tap right card after miss
    this.quizFixedDone = false;

    // Timers & animation handles (always cleared on mode/submode/card transitions)
    this.speedTimerId = null;
    this.speedAutoNextId = null;
    this.speedRoundStartMs = 0;
    this.writeAnimRafId = null;

    // UK Pre-Cursive Handwriting Studio state (uses official TypeTogether Playwrite GB fonts)
    this.writeBrowse = "school";     // "school" | "family"
    this.writeFamily = "curly";      // "curly" | "ladder" | "robot" | "zigzag" | "combos"
    this.writeStyle = "school";      // "school" (UKPreCursive Reception script) | "semi" (Playwrite GB S Print+Flick)
    this.writeLevel = 1;             // 1: Guided Trace, 2: Faint Ghost, 3: Free Lines, 4: Dictation (Blank -> Overlay Check)
    this.writeGrapheme = "a";
    this.writeStripScrollLeft = 0;
    this.writeInk = "#1E293B";       // graphite | navy | coral | rainbow
    this.writeDictateRevealed = false;
    this.writeFixMode = false;
    this.writeHasInk = false;

    this.blendRung = 3;    // 3: Blind Decode (zero-spoiler default), 0: oral, 1: continuous train, 2: chunk
    this.blendPace = "relaxed"; // "relaxed" | "speed"
    this.blendSpeedSec = 6;
    this.blendHelpLevel = 0;    // 0: blind plain word, 1: sound dots/dashes, 2: tap phoneme audio
    this.blendFixMode = false;
    this.blendFilterWeak = false;
    this.oralFixMode = false;
    this.oralFixedDone = false;
    this.alienPace = "relaxed"; // "relaxed" | "speed"
    this.alienSpeedSec = 6;
    this.alienRevealed = false;
    this.alienHelpLevel = 0;
    this.alienFixMode = false;
    this.alienFilterWeak = false;
    this.currentWord = null;
    this.currentAlien = null;
    this.currentPair = null;
    this.currentTricky = null;
    this.revealed = false;
    this.successiveStep = 1;
    this.buildSlots = [];
    this.buildTiles = [];
    this.buildFeedback = null;
    this.buildHelpUsed = false;
    this.buildFixMode = false;
    this.buildFixedDone = false;
    this.oralChoices = [];
    this.oralPending = null;
    this.oralResult = null;
    this.pairCategoryFilter = "all";
    this.pairPace = "relaxed"; // "relaxed" | "speed"
    this.pairSpeedSec = 5;
    this.pairTargetSide = "left";
    this.pairPending = null;
    this.pairResult = null;
    this.pairFixMode = false;
    this.pairFixedDone = false;
    this.trickySubMode = "flash"; // "flash" (Zero-Spoiler Sight Flash) | "quiz" (Listen & Spot)
    this.trickyPace = "relaxed";  // "relaxed" | "speed"
    this.trickySpeedSec = 3;
    this.trickyRevealed = false;
    this.trickyFixMode = false;
    this.trickyShowPhrase = false;
    this.trickyFilterWeak = false;
    this.trickyQuizChoices = [];
    this.trickyQuizPending = null;
    this.trickyQuizResult = null;
    this.trickyQuizFixMode = false;
    this.trickyQuizFixedDone = false;
    this.navHist = {};
    this.recorder = null;
    this.recordingGpc = null;
    this.wordSearchQuery = "";
    this.wordFilterStatus = "all";

    // Guided 5-Min Daily Mastery Routine (Slow Exact -> Weak-Spot Repair -> Fast Fluency)
    this.dailyQueue = [];
    this.dailyIdx = 0;
    this.dailyRevealed = false;
    this.dailyFixMode = false;
    this.dailyResults = [];
    this.dailyDone = false;
  }

  async init() {
    this.data = await loadAllData();
    this._setupControls();
    this._registerSW();
    this.render();
  }

  _registerSW() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => { });
    }
  }

  _setupControls() {
    const weekSel = document.getElementById("weekSelector");
    weekSel.innerHTML = "";
    for (const phase of this.data.curriculum.phases) {
      const grp = document.createElement("optgroup");
      grp.label = phase.title;
      for (const wk of phase.weeks) {
        const opt = document.createElement("option");
        opt.value = wk.id;
        opt.textContent = wk.label;
        grp.appendChild(opt);
      }
      weekSel.appendChild(grp);
    }
    weekSel.value = this.store.state.selectedWeek || "p3_w5";

    const scopeSel = document.getElementById("scopeSelector");
    scopeSel.value = this.store.state.scopeMode || "cumulative";

    const voiceSel = document.getElementById("voiceSelector");
    voiceSel.value = this.store.state.voiceMode || "bf_emma";
    if (!voiceSel.value) voiceSel.value = "bf_emma";
    this.audio.setVoiceMode(voiceSel.value);

    weekSel.addEventListener("change", () => {
      this._stopTimers();
      this.store.state.selectedWeek = weekSel.value;
      this.store.save();
      this._resetActiveCards();
      this.render();
    });

    scopeSel.addEventListener("change", () => {
      this._stopTimers();
      this.store.state.scopeMode = scopeSel.value;
      this.store.save();
      this._resetActiveCards();
      this.render();
    });

    voiceSel.addEventListener("change", () => {
      this.store.state.voiceMode = voiceSel.value;
      this.store.save();
      this.audio.setVoiceMode(voiceSel.value);
      this.renderDrawer();
    });

    const soundBtn = document.getElementById("soundTestBtn");
    if (soundBtn) {
      soundBtn.addEventListener("click", async () => {
        soundBtn.textContent = "🔊…";
        try {
          await this.audio.unlockAndTest();
          soundBtn.textContent = "🔊 OK";
        } catch {
          soundBtn.textContent = "🔇 Mute?";
        }
        setTimeout(() => {
          soundBtn.textContent = "🔊";
        }, 1800);
      });
    }

    const weekBadge = document.getElementById("activeWeekBadge");
    if (weekBadge) {
      weekBadge.addEventListener("click", () => this._openDrawer());
    }

    const dailyBtn = document.getElementById("dailyDrillBtn");
    if (dailyBtn) {
      dailyBtn.addEventListener("click", () => {
        this._stopTimers();
        this._startDailyDrill();
        this.mode = "daily";
        document.querySelectorAll(".mode-tab").forEach((b) => {
          b.classList.remove("active");
          b.setAttribute("aria-selected", "false");
        });
        dailyBtn.classList.add("active");
        this.render();
      });
    }

    document.querySelectorAll(".mode-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._stopTimers();
        this.mode = btn.dataset.mode;
        if (dailyBtn) dailyBtn.classList.remove("active");
        document.querySelectorAll(".mode-tab").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        this.render();
      });
    });

    const drawer = document.getElementById("parentDrawer");
    const backdrop = document.getElementById("drawerBackdrop");
    const toggleBtn = document.getElementById("parentToggleBtn");
    this._openDrawer = () => {
      this.renderDrawer();
      drawer.classList.remove("hidden");
      backdrop.classList.remove("hidden");
      drawer.setAttribute("aria-hidden", "false");
      toggleBtn.setAttribute("aria-expanded", "true");
    };
    this._closeDrawer = () => {
      drawer.classList.add("hidden");
      backdrop.classList.add("hidden");
      drawer.setAttribute("aria-hidden", "true");
      toggleBtn.setAttribute("aria-expanded", "false");
    };
    toggleBtn.addEventListener("click", () => {
      if (drawer.classList.contains("hidden")) this._openDrawer();
      else this._closeDrawer();
    });
    document.getElementById("closeDrawerBtn").addEventListener("click", this._closeDrawer);
    backdrop.addEventListener("click", this._closeDrawer);
  }

  _stopTimers() {
    if (this.speedTimerId) {
      clearInterval(this.speedTimerId);
      this.speedTimerId = null;
    }
    if (this.speedAutoNextId) {
      clearTimeout(this.speedAutoNextId);
      this.speedAutoNextId = null;
    }
    if (this.writeAnimRafId && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.writeAnimRafId);
      this.writeAnimRafId = null;
    }
  }

  _switchModeTab(modeName) {
    this._stopTimers();
    this.mode = modeName;
    const dailyBtn = document.getElementById("dailyDrillBtn");
    if (dailyBtn) dailyBtn.classList.toggle("active", modeName === "daily");
    document.querySelectorAll(".mode-tab").forEach((b) => {
      const active = b.dataset.mode === modeName;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
  }

  _resetActiveCards() {
    this._stopTimers();
    this.currentWord = null;
    this.currentAlien = null;
    this.currentPair = null;
    this.currentTricky = null;
    this.currentFlashGpc = null;
    this.flashRevealed = false;
    this.flashFixMode = false;
    this.flashSpeedState = "idle";
    this.currentSoundQuiz = null;
    this.soundQuizPending = null;
    this.soundQuizResult = null;
    this.soundQuizFixMode = false;
    this.quizSpeedState = "idle";
    this.blendFixMode = false;
    this.blendHintStage = 0;
    this.blendAudioHelped = false;
    this.oralChoices = [];
    this.oralPending = null;
    this.oralResult = null;
    this.oralFixMode = false;
    this.buildFixMode = false;
    this.buildHintShown = false;
    this.pairPending = null;
    this.pairResult = null;
    this.pairFixMode = false;
    this.alienFixMode = false;
    this.alienHintStage = 0;
    this.trickyFixMode = false;
    this.trickyQuizChoices = [];
    this.trickyQuizPending = null;
    this.trickyQuizResult = null;
    this.trickyQuizFixMode = false;
    this.writeDictateRevealed = false;
    this.writeFixMode = false;
    this.dailyQueue = [];
    this.navHist = {};
    this.filterGpc = null;
    this.filterSchoolWords = false;
  }

  _nav(key) {
    if (!this.navHist[key]) this.navHist[key] = { stack: [], idx: -1 };
    return this.navHist[key];
  }

  _pushNav(key, entry) {
    const h = this._nav(key);
    if (h.idx < h.stack.length - 1) h.stack = h.stack.slice(0, h.idx + 1);
    h.stack.push(entry);
    if (h.stack.length > 50) h.stack.shift();
    h.idx = h.stack.length - 1;
  }

  _canPrevNav(key) {
    return this._nav(key).idx > 0;
  }

  _prevNav(key) {
    const h = this._nav(key);
    if (h.idx <= 0) return null;
    h.idx -= 1;
    return h.stack[h.idx];
  }

  _nextExistingNav(key) {
    const h = this._nav(key);
    if (h.idx < h.stack.length - 1) {
      h.idx += 1;
      return h.stack[h.idx];
    }
    return null;
  }

  _updateStars() {
    document.getElementById("starCounter").textContent = `⭐ ${this.store.state.stars}`;
    const badge = document.getElementById("activeWeekBadge");
    if (badge && this.data) {
      const wk = this.data.weekMeta[this.store.state.selectedWeek];
      badge.textContent = wk ? `📚 ${wk.id.toUpperCase().replace("_", " · ")}` : "📚 All";
    }
  }

  _scopedPhonemes() {
    const { selectedWeek, scopeMode } = this.store.state;
    const matched = this.data.phonemes.filter((p) =>
      isWeekInScope(p.unlock_week, selectedWeek, scopeMode, this.data.weekOrder)
    );
    // Phase 4 adds no new GPCs, so week_only / phase_all for Phase 4 safely falls back to all phonemes
    return matched.length ? matched : this.data.phonemes;
  }

  _learnedPhonemesUpToSelectedWeek() {
    const { selectedWeek, scopeMode } = this.store.state;
    const effectiveScope = scopeMode === "week_only" ? "cumulative" : scopeMode;
    const matched = this.data.phonemes.filter((p) =>
      isWeekInScope(p.unlock_week, selectedWeek, effectiveScope, this.data.weekOrder)
    );
    return matched.length ? matched : this.data.phonemes;
  }

  _scopedRealWords() {
    const { selectedWeek, scopeMode } = this.store.state;
    let pool = this.data.realWords.filter((w) =>
      isWordInScope(w, selectedWeek, scopeMode, this.data.weekOrder, this.data.weekMeta)
    );
    if (!pool.length && scopeMode === "week_only") {
      pool = this.data.realWords.filter((w) =>
        isWeekInScope(w.unlock_week, selectedWeek, "cumulative", this.data.weekOrder)
      );
    }
    if (this.filterSchoolWords) {
      const wkInfo = this.data.weekMeta[selectedWeek];
      const swSet = new Set(wkInfo?.school_words || []);
      const swPool = this.data.realWords.filter((w) => swSet.has(w.word));
      if (swPool.length) return swPool;
    }
    if (this.filterGpc) {
      const filtered = pool.filter((w) => w.gpc_segments.includes(this.filterGpc));
      if (filtered.length) pool = filtered;
    }
    return pool.length ? pool : this.data.realWords;
  }

  _wordAudioSegments(w) {
    if (!w || !Array.isArray(w.gpc_segments)) return [];
    const phs = Array.isArray(w.phonemes) ? w.phonemes : [];
    const ipa = w.kokoro_ipa || "";
    return w.gpc_segments.map((g, i) => {
      const p = phs[i];
      if (g === "oo" && (p === "ʊ" || (!p && ipa.includes("ʊ")))) return "oo_short";
      if (g === "oo" && (p === "uː" || (!p && ipa.includes("uː")))) return "oo_long";
      if (g === "th" && (p === "ð" || (!p && ipa.includes("ð")))) return "th_voiced";
      if (g === "th" && (p === "θ" || (!p && ipa.includes("θ")))) return "th_unvoiced";
      if (g === "s" && p === "z") return "z";
      return g;
    });
  }

  _scopedAlienWords() {
    const { selectedWeek, scopeMode } = this.store.state;
    let pool = this.data.alienWords.filter((w) =>
      isWordInScope(w, selectedWeek, scopeMode, this.data.weekOrder, this.data.weekMeta)
    );
    if (!pool.length && scopeMode === "week_only") {
      pool = this.data.alienWords.filter((w) =>
        isWeekInScope(w.unlock_week, selectedWeek, "cumulative", this.data.weekOrder)
      );
    }
    return pool.length ? pool : this.data.alienWords;
  }

  _scopedPairs() {
    const { selectedWeek, scopeMode } = this.store.state;
    let pool = this.data.minimalPairs.filter((p) =>
      isWeekInScope(p.unlock_week, selectedWeek, scopeMode, this.data.weekOrder)
    );
    if (!pool.length && scopeMode === "week_only") {
      pool = this.data.minimalPairs.filter((p) =>
        isWeekInScope(p.unlock_week, selectedWeek, "cumulative", this.data.weekOrder)
      );
    }
    if (!pool.length) pool = this.data.minimalPairs;
    if (this.pairCategoryFilter && this.pairCategoryFilter !== "all") {
      const catPool = pool.filter((p) => p.category.startsWith(this.pairCategoryFilter));
      if (catPool.length) return catPool;
      const allCatPool = this.data.minimalPairs.filter((p) => p.category.startsWith(this.pairCategoryFilter));
      if (allCatPool.length) return allCatPool;
    }
    return pool;
  }

  _scopedCews() {
    const { selectedWeek, scopeMode } = this.store.state;
    let pool = this.data.cews.filter((c) =>
      isWeekInScope(c.unlock_week, selectedWeek, scopeMode, this.data.weekOrder)
    );
    if (!pool.length && scopeMode === "week_only") {
      pool = this.data.cews.filter((c) =>
        isWeekInScope(c.unlock_week, selectedWeek, "cumulative", this.data.weekOrder)
      );
    }
    return pool.length ? pool : this.data.cews;
  }

  render() {
    this._updateStars();
    const stage = document.getElementById("stage");
    if (this.mode === "daily") this._renderDailyDrill(stage);
    else if (this.mode === "sounds") this._renderSounds(stage);
    else if (this.mode === "blend") this._renderBlend(stage);
    else if (this.mode === "build") this._renderBuild(stage);
    else if (this.mode === "pairs") this._renderPairs(stage);
    else if (this.mode === "aliens") this._renderAliens(stage);
    else if (this.mode === "tricky") this._renderTricky(stage);
    else if (this.mode === "write") this._renderWrite(stage);
    this._updateParentMicroTip();
  }

  _getParentMicroTip() {
    if (this.mode === "daily") {
      return "每日 5 分钟三段随机训练（慢练 → 错题修正 → 提速）；先由孩子独立作答，再由家长判定。";
    }
    if (this.mode === "sounds") {
      if (this.soundSubMode === "quiz") {
        return "听音选卡：点 🔊 播纯音让孩子选对应字母；选错会锁定，需改点正确项后继续。";
      }
      if (this.soundSubMode === "wall") {
        return "音素字典墙：点击任意字母听纯音并查看口型示意，可直接跳转拼读或书写。";
      }
      return "无剧透闪卡：先让孩子看字母读纯音（勿带 -uh），再点 Reveal 核对并判定对错。";
    }
    if (this.mode === "blend") {
      if (this.blendRung === 0) {
        return "纯听觉拼合：先只听分音不看字，让孩子口头拼出整词后再点选图片核对。";
      }
      if (this.blendRung === 1) {
        return "滑块连读：拖动小火车逐音拼合；未点播音按钮且独立读对，计为无提示过关。";
      }
      if (this.blendRung === 2) {
        return "分块拼读：按首音与韵脚分步过渡，熟练后切回 Blind 进行独立拼读。";
      }
      return "盲拼主模式：先不看图独立拼读，卡壳再点 Help；无提示连对 3 次计为掌握。";
    }
    if (this.mode === "build") {
      return "听音拼词：积木默认静音防试错，按音素顺序放入格子；错格需当场改对后继续。";
    }
    if (this.mode === "pairs") {
      return "易混音对辨音：听清后选卡再点 Check；选错需重听并改点正确项。";
    }
    if (this.mode === "aliens") {
      return "假词解码（防死记硬背）：严格按字母纯音逐个拼出，读错当场跟读修正。";
    }
    if (this.mode === "tricky") {
      return "高频不规则词（不可硬拼）：整词直接认读，不熟则点 Reveal 听读，系统自动复测。";
    }
    if (this.mode === "write") {
      if (this.writeLevel === 4) {
        return "听写默写：听纯音在空白四线格写出字母，写完点 Overlay Check 与绿字叠影对照。";
      }
      return "四线格书写（描红→淡影→空白）：从基线起笔，写完再点 i/j、横 t（仅 x 抬笔）。";
    }
    return "";
  }

  _updateParentMicroTip() {
    const el = document.getElementById("parentMicroTip");
    if (!el) return;
    const show = this.store.state.showParentTips !== false;
    const tip = this._getParentMicroTip();
    if (!show || !tip) {
      el.classList.add("hidden");
      el.innerHTML = "";
      return;
    }
    el.classList.remove("hidden");
    el.innerHTML = `<span class="parent-micro-tip-text">家长：${tip}</span><button id="hideParentTipBtn" class="parent-micro-tip-hide" type="button" title="在家长设置中可重新开启">隐藏</button>`;
    const hideBtn = document.getElementById("hideParentTipBtn");
    if (hideBtn) {
      hideBtn.addEventListener("click", () => {
        this.store.setShowParentTips(false);
        this._updateParentMicroTip();
      });
    }
  }

  _startSpeedCountdown(totalSec, onTimeout) {
    this._stopTimers();
    const totalMs = totalSec * 1000;
    this.speedRoundStartMs = Date.now();
    const updateBar = () => {
      const elapsed = Date.now() - this.speedRoundStartMs;
      const remMs = Math.max(0, totalMs - elapsed);
      const pct = Math.max(0, Math.min(100, (remMs / totalMs) * 100));
      const fill = document.getElementById("speedTimerFill");
      const txt = document.getElementById("speedTimerText");
      if (fill) {
        fill.style.width = `${pct.toFixed(1)}%`;
        fill.classList.toggle("warn", pct <= 50 && pct > 25);
        fill.classList.toggle("danger", pct <= 25);
      }
      if (txt) txt.textContent = `⏱️ ${(remMs / 1000).toFixed(1)}s`;
      if (remMs <= 0) {
        this._stopTimers();
        onTimeout();
      }
    };
    updateBar();
    this.speedTimerId = setInterval(updateBar, 80);
  }

  _renderStreakPips(st) {
    const filled = Math.min(3, st?.streak || 0);
    const pips = "●".repeat(filled) + "○".repeat(Math.max(0, 3 - filled));
    const speedTag = typeof st?.avgMs === "number" ? ` · ${(st.avgMs / 1000).toFixed(1)}s` : "";
    if (st?.fluent) return `<span class="streak-pips fluent">⚡ ${pips} 3/3${speedTag}</span>`;
    if (st?.mastered) return `<span class="streak-pips mastered">⭐ ${pips} 3/3${speedTag}</span>`;
    if (st?.status === "needs_practice") return `<span class="streak-pips weak">🔥 ${pips} Fix</span>`;
    return `<span class="streak-pips">${pips} ${filled}/3${speedTag}</span>`;
  }
}

// Each tab's methods live in ./views/*.js and are mixed into the prototype here,
// so `this` inside them is the PhonicsApp instance exactly as before the split.
Object.assign(
  PhonicsApp.prototype,
  DrillView,
  SoundsView,
  SoundFlashcardsView,
  SoundQuizView,
  SoundWallView,
  BlendView,
  BuildView,
  PairsView,
  AliensView,
  TrickyView,
  WriteView,
  DrawerView,
);

const app = new PhonicsApp();
app.init().catch((err) => {
  document.getElementById("stage").innerHTML = `<div style="padding:24px;color:#b91c1c;font-weight:700;">Failed to initialize app: ${err.message}</div>`;
});
