/**
 * LocalStorage-backed mastery tracker, anti-overfitting scheduler, and streak store.
 */

const STORAGE_KEY = "reception_phonics_progress_v1";

export const MASTERY_STREAK = 3; // Require 3 consecutive unassisted correct recalls to graduate
export const FLUENT_MS = 2200;   // Reaction time <= 2.2s counts as automatic/fluent recall

function defaultState() {
  return {
    stars: 0,
    selectedWeek: "p3_w5",
    scopeMode: "cumulative",
    voiceMode: "bf_emma",
    showParentTips: true,
    gpcStats: {},      // gpc -> { seen, correct, missed, streak, hintCount, lastMs, avgMs, bestMs }
    wordStats: {},     // word -> { seen, correct, missed, streak, hintCount, lastMs, avgMs, bestMs }
    pairStats: {},     // pairId -> { seen, correct, missed, streak, hintCount, lastMs, avgMs, bestMs }
    writeStats: {},    // grapheme -> { seen, practiced, guidedPass, missed, streak }
    speedRecords: {    // best timed reaction scores
      quizBestStreak: 0,
      quizFastestMs: null,
      flashBestStreak: 0,
    },
    recentHistory: {}, // statsGroup -> array of recently shown keys
    retestQueues: {},  // statsGroup -> array of { key, wait } (+2 and +5 micro-spaced retests)
    pinnedQueue: [],   // parent-queued words to repeat immediately
    pinnedGpcQueue: [], // queued GPCs to repeat soon in Flashcards/Quiz
  };
}

function emptyStat() {
  return { seen: 0, correct: 0, missed: 0, streak: 0, hintCount: 0, lastMs: null, avgMs: null, bestMs: null };
}

function normalizeStat(raw) {
  if (!raw) return emptyStat();
  return { ...emptyStat(), ...raw };
}

function computeStatus(raw, { requireActiveForMastery = false } = {}) {
  const s = normalizeStat(raw);
  const total = s.correct + s.missed;
  const accuracyPct = total > 0 ? Math.round((s.correct / total) * 100) : null;
  const streak = Math.max(0, Number(s.streak) || 0);
  const mastered = streak >= MASTERY_STREAK;
  const fluent = mastered && typeof s.avgMs === "number" && s.avgMs > 0 && s.avgMs <= FLUENT_MS;
  const slow = streak >= 2 && typeof s.avgMs === "number" && s.avgMs > FLUENT_MS;

  let status = "unseen";
  if (total > 0 || (!requireActiveForMastery && s.seen > 0)) {
    if (mastered) status = "mastered";
    else if (s.missed > 0 && streak === 0) status = "needs_practice";
    else status = "learning";
  } else if (s.seen > 0) {
    status = "learning";
  }
  return { ...s, streak, total, accuracyPct, status, mastered, fluent, slow };
}

export class ProgressStore {
  constructor() {
    this.state = this._load();
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return { ...defaultState(), ...JSON.parse(raw) };
    } catch {
      return defaultState();
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore private browsing quota errors
    }
  }

  addStars(n = 1) {
    this.state.stars += n;
    this.save();
    return this.state.stars;
  }

  setShowParentTips(show) {
    this.state.showParentTips = Boolean(show);
    this.save();
  }

  _applyOutcome(statsGroup, key, success, { usedHint = false, reactionMs = null, scheduleRetest = true } = {}) {
    if (!this.state[statsGroup]) this.state[statsGroup] = {};
    const cur = normalizeStat(this.state[statsGroup][key]);
    cur.seen += 1;
    if (success) {
      cur.correct += 1;
      if (usedHint) {
        cur.hintCount += 1;
        // Assisted/hinted answers do NOT advance consecutive unassisted mastery streak
      } else {
        cur.streak = (cur.streak || 0) + 1;
        if (typeof reactionMs === "number" && Number.isFinite(reactionMs) && reactionMs > 80 && reactionMs < 30000) {
          const ms = Math.round(reactionMs);
          cur.lastMs = ms;
          cur.bestMs = cur.bestMs === null ? ms : Math.min(cur.bestMs, ms);
          cur.avgMs = cur.avgMs === null ? ms : Math.round(cur.avgMs * 0.6 + ms * 0.4);
        }
      }
      this.state.stars += 1;
    } else {
      cur.missed += 1;
      cur.streak = 0;
      if (scheduleRetest) {
        this.scheduleMicroRetest(statsGroup, key);
      }
    }
    this.state[statsGroup][key] = cur;
    this.save();
    return cur;
  }

  scheduleMicroRetest(statsGroup, key, waits = [2, 5]) {
    if (!this.state.retestQueues) this.state.retestQueues = {};
    const q = Array.isArray(this.state.retestQueues[statsGroup]) ? [...this.state.retestQueues[statsGroup]] : [];
    for (const w of waits) {
      if (!q.some((entry) => entry.key === key && Math.abs(entry.wait - w) <= 1)) {
        q.push({ key, wait: w });
      }
    }
    this.state.retestQueues[statsGroup] = q.slice(-24);
    if (this.state.recentHistory?.[statsGroup]) {
      this.state.recentHistory[statsGroup] = this.state.recentHistory[statsGroup].filter((k) => k !== key);
    }
  }

  _clearRetestKeys(statsGroup, keySet = null) {
    if (!this.state.retestQueues?.[statsGroup]) return;
    if (!keySet) {
      this.state.retestQueues[statsGroup] = [];
    } else {
      this.state.retestQueues[statsGroup] = this.state.retestQueues[statsGroup].filter((e) => !keySet.has(e.key));
    }
  }

  recordWord(word, success, opts = {}) {
    return this._applyOutcome("wordStats", word, success, opts);
  }

  markGpcSeen(gpc) {
    const cur = normalizeStat(this.state.gpcStats[gpc]);
    cur.seen += 1;
    this.state.gpcStats[gpc] = cur;
    this.save();
  }

  recordGpc(gpc, success = true, opts = {}) {
    return this._applyOutcome("gpcStats", gpc, success, opts);
  }

  recordWrite(grapheme, guidedPass = false, { usedHint = false } = {}) {
    if (!this.state.writeStats) this.state.writeStats = {};
    const cur = { seen: 0, practiced: 0, guidedPass: 0, missed: 0, streak: 0, ...(this.state.writeStats[grapheme] || {}) };
    cur.seen += 1;
    cur.practiced += 1;
    if (guidedPass) {
      cur.guidedPass += 1;
      if (!usedHint) cur.streak += 1;
      this.state.stars += 1;
    } else {
      cur.missed += 1;
      cur.streak = 0;
      this.scheduleMicroRetest("writeStats", grapheme);
    }
    this.state.writeStats[grapheme] = cur;
    this.save();
  }

  recordSpeedResult(kind, streak, fastestMs = null) {
    if (!this.state.speedRecords) {
      this.state.speedRecords = { quizBestStreak: 0, quizFastestMs: null, flashBestStreak: 0 };
    }
    const rec = this.state.speedRecords;
    if (kind === "quiz") {
      if (streak > (rec.quizBestStreak || 0)) rec.quizBestStreak = streak;
      if (typeof fastestMs === "number" && fastestMs > 0) {
        if (rec.quizFastestMs === null || fastestMs < rec.quizFastestMs) {
          rec.quizFastestMs = Math.round(fastestMs);
        }
      }
    } else if (kind === "flash") {
      if (streak > (rec.flashBestStreak || 0)) rec.flashBestStreak = streak;
    }
    this.save();
  }

  recordPair(pairId, success, opts = {}) {
    return this._applyOutcome("pairStats", pairId, success, opts);
  }

  /**
   * Anti-overfitting adaptive picker: keeps a sliding window of recent items so words
   * don't repeat back-to-back or ping-pong, while spaced-weighting unseen and missed items
   * back into rotation after a healthy gap.
   */
  pickNextItem(items, keyField, statsGroup = "wordStats", lastKey = null) {
    if (!items.length) return null;
    if (!this.state.recentHistory) this.state.recentHistory = {};
    if (!Array.isArray(this.state.pinnedQueue)) this.state.pinnedQueue = [];

    // Serve parent-pinned "Repeat Soon" items first (unless it was the exact card just shown)
    if (!Array.isArray(this.state.pinnedGpcQueue)) this.state.pinnedGpcQueue = [];
    const pinList =
      statsGroup === "wordStats"
        ? this.state.pinnedQueue
        : statsGroup === "gpcStats"
          ? this.state.pinnedGpcQueue
          : null;
    if (pinList && pinList.length) {
      const idx = pinList.findIndex(
        (kw) => kw !== lastKey && items.some((it) => it[keyField] === kw)
      );
      if (idx !== -1) {
        const kw = pinList.splice(idx, 1)[0];
        const hit = items.find((it) => it[keyField] === kw);
        if (hit) {
          this.save();
          return hit;
        }
      }
    }

    // Advance +2/+5 micro-spaced retest countdowns and serve any due item
    if (!this.state.retestQueues) this.state.retestQueues = {};
    const rtq = Array.isArray(this.state.retestQueues[statsGroup]) ? this.state.retestQueues[statsGroup] : [];
    if (rtq.length) {
      for (const entry of rtq) entry.wait -= 1;
      const dueIdx = rtq.findIndex(
        (e) => e.wait <= 0 && e.key !== lastKey && items.some((it) => it[keyField] === e.key)
      );
      if (dueIdx !== -1) {
        const dueKey = rtq.splice(dueIdx, 1)[0].key;
        this.state.retestQueues[statsGroup] = rtq;
        const hit = items.find((it) => it[keyField] === dueKey);
        if (hit) {
          this.save();
          return hit;
        }
      }
    }

    const hist = Array.isArray(this.state.recentHistory[statsGroup])
      ? [...this.state.recentHistory[statsGroup]]
      : [];
    if (lastKey && hist[hist.length - 1] !== lastKey) {
      hist.push(lastKey);
    }

    // Cooldown excludes up to the last 7 distinct items (bounded below pool size)
    const cooldownCount = Math.min(7, Math.max(0, items.length - 1));
    const blocked = new Set(hist.slice(-cooldownCount));
    if (lastKey && items.length > 1) blocked.add(lastKey);

    let pool = items.filter((x) => !blocked.has(x[keyField]));
    if (!pool.length) {
      pool = items.length > 1 && lastKey ? items.filter((x) => x[keyField] !== lastKey) : items;
    }

    const stats = this.state[statsGroup] || {};
    const weighted = pool.map((item) => {
      const s = normalizeStat(stats[item[keyField]]);
      const unseenBonus = s.seen === 0 ? 5.0 : 0;
      const unmasteredBoost = s.streak < MASTERY_STREAK ? (MASTERY_STREAK - s.streak) * 1.4 : 0;
      const struggleBoost = s.missed > 0 && s.streak === 0 ? 4.5 + s.missed * 1.5 : s.missed * 0.8;
      const slowBoost = typeof s.avgMs === "number" && s.avgMs > FLUENT_MS ? 2.0 : 0;
      const weight = Math.max(0.6, 2.5 - s.streak * 0.65 + unseenBonus + unmasteredBoost + struggleBoost + slowBoost);
      return { item, weight };
    });

    const total = weighted.reduce((acc, w) => acc + w.weight, 0);
    let r = Math.random() * total;
    let chosen = weighted[0].item;
    for (const w of weighted) {
      r -= w.weight;
      if (r <= 0) {
        chosen = w.item;
        break;
      }
    }

    const nextHist = [...hist.filter((k) => k !== chosen[keyField]), chosen[keyField]].slice(-16);
    this.state.recentHistory[statsGroup] = nextHist;
    return chosen;
  }

  getWordStatus(word) {
    return computeStatus(this.state.wordStats[word], { requireActiveForMastery: false });
  }

  getGpcStatus(gpc) {
    return computeStatus(this.state.gpcStats[gpc], { requireActiveForMastery: true });
  }

  getPairStatus(pairId) {
    return computeStatus(this.state.pairStats[pairId], { requireActiveForMastery: true });
  }

  getWriteStatus(grapheme) {
    const raw = this.state.writeStats?.[grapheme] || { seen: 0, practiced: 0, guidedPass: 0, missed: 0, streak: 0 };
    const streak = Math.max(0, Number(raw.streak) || 0);
    const mastered = streak >= MASTERY_STREAK;
    const status = mastered
      ? "mastered"
      : raw.missed > 0 && streak === 0
        ? "needs_practice"
        : raw.seen > 0
          ? "learning"
          : "unseen";
    return { ...raw, streak, mastered, status };
  }

  getProgressSummary(words, gpcs) {
    let wordsSeen = 0;
    let wordsMastered = 0;
    let wordsFluent = 0;
    let wordsSlow = 0;
    let wordsNeedsPractice = 0;
    let totalCorrect = 0;
    let totalMissed = 0;
    for (const w of words) {
      const key = typeof w === "string" ? w : w.word;
      const st = this.getWordStatus(key);
      if (st.seen > 0) wordsSeen += 1;
      if (st.status === "mastered") wordsMastered += 1;
      if (st.fluent) wordsFluent += 1;
      if (st.slow) wordsSlow += 1;
      if (st.status === "needs_practice") wordsNeedsPractice += 1;
      totalCorrect += st.correct;
      totalMissed += st.missed;
    }
    let gpcsSeen = 0;
    let gpcsMastered = 0;
    let gpcsFluent = 0;
    let gpcsSlow = 0;
    let gpcsNeedsPractice = 0;
    for (const g of gpcs) {
      const key = typeof g === "string" ? g : g.id;
      const gst = this.getGpcStatus(key);
      if (gst.seen > 0) gpcsSeen += 1;
      if (gst.status === "mastered") gpcsMastered += 1;
      if (gst.fluent) gpcsFluent += 1;
      if (gst.slow) gpcsSlow += 1;
      if (gst.status === "needs_practice") gpcsNeedsPractice += 1;
    }
    const wordsTotal = words.length;
    const gpcsTotal = gpcs.length;
    const attempts = totalCorrect + totalMissed;
    return {
      wordsTotal,
      wordsSeen,
      wordsMastered,
      wordsFluent,
      wordsSlow,
      wordsNeedsPractice,
      seenPct: wordsTotal ? Math.round((wordsSeen / wordsTotal) * 100) : 0,
      masteredPct: wordsTotal ? Math.round((wordsMastered / wordsTotal) * 100) : 0,
      gpcsTotal,
      gpcsSeen,
      gpcsMastered,
      gpcsFluent,
      gpcsSlow,
      gpcsNeedsPractice,
      gpcPct: gpcsTotal ? Math.round((gpcsSeen / gpcsTotal) * 100) : 0,
      gpcMasteredPct: gpcsTotal ? Math.round((gpcsMastered / gpcsTotal) * 100) : 0,
      accuracyPct: attempts ? Math.round((totalCorrect / attempts) * 100) : 0,
      attempts,
      masteryStreakTarget: MASTERY_STREAK,
    };
  }

  /**
   * Returns scoped items not yet solidly mastered (streak < 3) or accurate-but-slow,
   * prioritized: missed/streak=0 first, then slow, then in-progress learning.
   */
  getDrillTargets(items, keyField, statsGroup = "wordStats") {
    const getSt = (k) =>
      statsGroup === "gpcStats"
        ? this.getGpcStatus(k)
        : statsGroup === "pairStats"
          ? this.getPairStatus(k)
          : statsGroup === "writeStats"
            ? this.getWriteStatus(k)
            : this.getWordStatus(k);
    const ranked = [];
    for (const it of items) {
      const st = getSt(it[keyField]);
      if (st.status === "needs_practice") ranked.push({ item: it, prio: 0, st });
      else if (st.slow) ranked.push({ item: it, prio: 1, st });
      else if (st.seen > 0 && st.streak < MASTERY_STREAK) ranked.push({ item: it, prio: 2, st });
    }
    ranked.sort((a, b) => a.prio - b.prio || a.st.streak - b.st.streak || (b.st.missed || 0) - (a.st.missed || 0));
    return ranked.map((r) => r.item);
  }

  repeatGpcSoon(gpc) {
    if (!Array.isArray(this.state.pinnedGpcQueue)) this.state.pinnedGpcQueue = [];
    this.state.pinnedGpcQueue = [...this.state.pinnedGpcQueue.filter((g) => g !== gpc), gpc];
    const cur = normalizeStat(this.state.gpcStats[gpc]);
    cur.missed += 1;
    cur.seen += 1;
    cur.streak = 0;
    this.state.gpcStats[gpc] = cur;
    this.scheduleMicroRetest("gpcStats", gpc, [3, 6]);
    if (this.state.recentHistory?.gpcStats) {
      this.state.recentHistory.gpcStats = this.state.recentHistory.gpcStats.filter((k) => k !== gpc);
    }
    this.save();
  }

  resetGpc(gpc) {
    delete this.state.gpcStats[gpc];
    if (Array.isArray(this.state.pinnedGpcQueue)) {
      this.state.pinnedGpcQueue = this.state.pinnedGpcQueue.filter((g) => g !== gpc);
    }
    this._clearRetestKeys("gpcStats", new Set([gpc]));
    if (this.state.recentHistory?.gpcStats) {
      this.state.recentHistory.gpcStats = this.state.recentHistory.gpcStats.filter((k) => k !== gpc);
    }
    this.save();
  }

  resetScopeGpcs(gpcs) {
    const keys = new Set(gpcs.map((g) => (typeof g === "string" ? g : g.id)));
    for (const k of keys) delete this.state.gpcStats[k];
    if (Array.isArray(this.state.pinnedGpcQueue)) {
      this.state.pinnedGpcQueue = this.state.pinnedGpcQueue.filter((g) => !keys.has(g));
    }
    this._clearRetestKeys("gpcStats", keys);
    if (this.state.recentHistory?.gpcStats) {
      this.state.recentHistory.gpcStats = this.state.recentHistory.gpcStats.filter((k) => !keys.has(k));
    }
    this.save();
  }

  resetPairs(pairs = null) {
    if (!pairs) {
      this.state.pairStats = {};
      this._clearRetestKeys("pairStats", null);
    } else {
      const keys = new Set(pairs.map((p) => (typeof p === "string" ? p : p.id)));
      for (const k of keys) delete this.state.pairStats[k];
      this._clearRetestKeys("pairStats", keys);
    }
    if (this.state.recentHistory?.pairStats) this.state.recentHistory.pairStats = [];
    this.save();
  }

  resetWriteStats(graphemes = null) {
    if (!this.state.writeStats) this.state.writeStats = {};
    if (!graphemes) {
      this.state.writeStats = {};
      this._clearRetestKeys("writeStats", null);
    } else {
      const keys = new Set(graphemes);
      for (const k of keys) delete this.state.writeStats[k];
      this._clearRetestKeys("writeStats", keys);
    }
    if (this.state.recentHistory?.writeStats) this.state.recentHistory.writeStats = [];
    this.save();
  }

  resetWordSubset(items, historyKey = "wordStats") {
    const keys = new Set(items.map((w) => (typeof w === "string" ? w : w.word)));
    for (const k of keys) delete this.state.wordStats[k];
    if (Array.isArray(this.state.pinnedQueue)) {
      this.state.pinnedQueue = this.state.pinnedQueue.filter((w) => !keys.has(w));
    }
    this._clearRetestKeys("wordStats", keys);
    for (const hk of new Set(["wordStats", historyKey])) {
      if (this.state.recentHistory?.[hk]) {
        this.state.recentHistory[hk] = this.state.recentHistory[hk].filter((k) => !keys.has(k));
      }
    }
    this.save();
  }

  resetScopeAll({ words = [], aliens = [], cews = [], gpcs = [], pairs = [] } = {}) {
    this.resetScopeWords(words);
    this.resetWordSubset(aliens, "alienStats");
    this.resetWordSubset(cews, "cewStats");
    this.resetScopeGpcs(gpcs);
    this.resetPairs(pairs);
    this.resetWriteStats(gpcs.map((g) => (typeof g === "string" ? g : g.grapheme || g.id)));
  }

  reshuffleCooldowns() {
    this.state.recentHistory = {};
    this.save();
  }

  repeatWordSoon(word) {
    if (!Array.isArray(this.state.pinnedQueue)) this.state.pinnedQueue = [];
    this.state.pinnedQueue = [...this.state.pinnedQueue.filter((w) => w !== word), word];
    const cur = normalizeStat(this.state.wordStats[word]);
    cur.missed += 1;
    cur.seen += 1;
    cur.streak = 0;
    this.state.wordStats[word] = cur;
    this.scheduleMicroRetest("wordStats", word, [3, 6]);
    if (this.state.recentHistory?.wordStats) {
      this.state.recentHistory.wordStats = this.state.recentHistory.wordStats.filter((k) => k !== word);
    }
    this.save();
  }

  resetWord(word) {
    delete this.state.wordStats[word];
    if (Array.isArray(this.state.pinnedQueue)) {
      this.state.pinnedQueue = this.state.pinnedQueue.filter((w) => w !== word);
    }
    this._clearRetestKeys("wordStats", new Set([word]));
    if (this.state.recentHistory?.wordStats) {
      this.state.recentHistory.wordStats = this.state.recentHistory.wordStats.filter((k) => k !== word);
    }
    this.save();
  }

  resetScopeWords(words) {
    const keys = new Set(words.map((w) => (typeof w === "string" ? w : w.word)));
    for (const k of keys) delete this.state.wordStats[k];
    if (Array.isArray(this.state.pinnedQueue)) {
      this.state.pinnedQueue = this.state.pinnedQueue.filter((w) => !keys.has(w));
    }
    this._clearRetestKeys("wordStats", keys);
    if (this.state.recentHistory?.wordStats) {
      this.state.recentHistory.wordStats = this.state.recentHistory.wordStats.filter((k) => !keys.has(k));
    }
    this.save();
  }

  getWeakSpots() {
    const weakWords = Object.keys(this.state.wordStats || {}).filter(
      (k) => this.getWordStatus(k).status === "needs_practice"
    );
    const weakPairs = Object.keys(this.state.pairStats || {}).filter(
      (k) => this.getPairStatus(k).status === "needs_practice"
    );
    const weakGpcs = Object.keys(this.state.gpcStats || {}).filter(
      (k) => this.getGpcStatus(k).status === "needs_practice"
    );
    const slowWords = Object.keys(this.state.wordStats || {}).filter((k) => this.getWordStatus(k).slow);
    const slowGpcs = Object.keys(this.state.gpcStats || {}).filter((k) => this.getGpcStatus(k).slow);
    return { weakWords, weakPairs, weakGpcs, slowWords, slowGpcs };
  }

  resetAll() {
    this.state = defaultState();
    this.save();
  }
}
