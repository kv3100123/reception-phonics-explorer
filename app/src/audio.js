/**
 * Web Audio API + iPad Safari-safe Multi-Voice British English Playback Engine.
 * Supports:
 *  - 4 UK voices (bf_emma, bf_alice, bm_george, bm_daniel) + Mix rotation
 *  - Zero-gap continuous connected phonation playback (Gonzalez-Frey & Ehri 2020)
 *  - Successive additive blending (chunk 1+2, then +3)
 *  - IndexedDB Parent Pure-Sound recording overrides
 */

export const UK_VOICES = ["uk_human", "bf_emma", "bf_alice", "bm_george", "bm_daniel"];
export const GLOBAL_VOICES = ["uk_human", "bf_emma", "bf_alice", "bm_george", "bm_daniel", "us_jenny", "us_guy", "au_natasha"];
export const HUMAN_SLOTS = [
  { id: "mum", label: "👩 Mum" },
  { id: "dad", label: "👨 Dad" },
  { id: "tutor", label: "👩‍🏫 Extra Teacher" },
];
const DB_NAME = "phonics_parent_recordings_v1";
const STORE_NAME = "phonemes";
// Sequences start this far in the future so the first sound is never clipped while the
// audio device wakes up (iPad), and all segments share one exact time base.
const SEQ_LEAD_S = 0.04;
const SILENT_WAV =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.bufferCache = new Map();
    this.customKeys = new Set();
    this.customSpeakersByGpc = new Map();
    this.voiceMode = "bf_emma";
    this.currentMixedVoice = "bf_emma";
    this.playSeq = 0;
    this.stepTimers = [];
    // Web Audio sources scheduled by blend / segment sequences, so a newer request can
    // silence them (otherwise "Blend" then "Hear" plays both on top of each other).
    this.seqSources = new Set();
    this.htmlSeqActive = false;
    this.htmlUnlocked = false;
    this.onError = null;
    this.poolIdx = 0;
    this.htmlPool =
      typeof Audio !== "undefined"
        ? Array.from({ length: 4 }, () => {
            const el = new Audio();
            el.preload = "auto";
            el.setAttribute("playsinline", "");
            return el;
          })
        : [];
    this.htmlAudio = this.htmlPool[0] || null;
    this.seqAudio =
      typeof Audio !== "undefined"
        ? (() => {
            const el = new Audio();
            el.preload = "auto";
            el.setAttribute("playsinline", "");
            return el;
          })()
        : null;
    this._setAudioSession();
    this.dbPromise = this._openDB();
    this._indexCustomKeys();
    this._bindUnlock();
  }

  _setAudioSession() {
    try {
      if (typeof navigator !== "undefined" && navigator.audioSession) {
        navigator.audioSession.type = "playback";
      }
    } catch {
      // ignore unsupported audioSession
    }
  }

  _clearTimers() {
    for (const id of this.stepTimers) clearTimeout(id);
    this.stepTimers = [];
  }

  /**
   * Stop everything that belongs to an earlier blend / segment sequence: scheduled and
   * playing Web Audio sources, the <audio> fallback sequence and the highlight timers.
   * Single taps that are already sounding are left alone (rapid tile taps may overlap).
   */
  cancelSequence() {
    this.playSeq += 1;
    this._clearTimers();
    for (const src of this.seqSources) {
      try {
        src.stop(0);
      } catch {
        // already stopped
      }
    }
    this.seqSources.clear();
    if (this.htmlSeqActive) {
      const seqEl = this.seqAudio || this.htmlAudio;
      if (seqEl) {
        try {
          seqEl.pause();
        } catch {
          // ignore
        }
      }
      this.htmlSeqActive = false;
    }
  }

  _report(err) {
    if (this.onError) {
      try {
        this.onError(err);
      } catch {
        // ignore
      }
    }
    return 0;
  }

  unlockSync() {
    this._setAudioSession();
    if (typeof window === "undefined") return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC && !this.ctx) {
      this.ctx = new AC();
    }
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      try {
        const silent = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch {
        // ignore if gesture cannot start Web Audio yet
      }
    }
    if (this.htmlPool.length && !this.htmlUnlocked) {
      this.htmlUnlocked = true;
      const toUnlock = this.seqAudio ? [...this.htmlPool, this.seqAudio] : this.htmlPool;
      for (const el of toUnlock) {
        try {
          el.src = SILENT_WAV;
          const p = el.play();
          if (p && typeof p.catch === "function") p.catch(() => {});
        } catch {
          // ignore
        }
      }
    }
  }

  _bindUnlock() {
    if (typeof window === "undefined") return;
    const unlock = () => this.unlockSync();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    window.addEventListener("touchend", unlock, { passive: true });
    window.addEventListener("click", unlock, { passive: true });
  }

  async _indexCustomKeys() {
    try {
      const db = await this.dbPromise;
      if (!db) return;
      const keys = await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).getAllKeys();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
      this.customKeys.clear();
      this.customSpeakersByGpc.clear();
      for (const rawKey of keys) {
        const strKey = String(rawKey);
        const sep = strKey.indexOf("::");
        const speaker = sep >= 0 ? strKey.slice(0, sep) : "legacy";
        const gpc = sep >= 0 ? strKey.slice(sep + 2) : strKey;
        this.customKeys.add(gpc);
        if (!this.customSpeakersByGpc.has(gpc)) this.customSpeakersByGpc.set(gpc, new Set());
        this.customSpeakersByGpc.get(gpc).add(speaker);
      }
    } catch {
      // ignore
    }
  }

  _openDB() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  }

  setVoiceMode(mode) {
    this.voiceMode = mode || "bf_emma";
    if (this.voiceMode !== "mix" && this.voiceMode !== "mix_global") {
      this.currentMixedVoice = this.voiceMode;
    } else {
      this.pickSessionVoice();
    }
  }

  pickSessionVoice() {
    if (this.voiceMode !== "mix" && this.voiceMode !== "mix_global") {
      this.currentMixedVoice = this.voiceMode;
      return this.voiceMode;
    }
    const pool = this.voiceMode === "mix_global" ? GLOBAL_VOICES : UK_VOICES;
    const idx = Math.floor(Math.random() * pool.length);
    this.currentMixedVoice = pool[idx];
    return this.currentMixedVoice;
  }

  activeVoice() {
    return this.voiceMode === "mix" || this.voiceMode === "mix_global"
      ? this.currentMixedVoice
      : this.voiceMode;
  }

  _dbKeyFor(phonemeKey, speaker = "mum") {
    return speaker === "legacy" ? phonemeKey : `${speaker}::${phonemeKey}`;
  }

  getCustomSpeakers(phonemeKey) {
    return Array.from(this.customSpeakersByGpc.get(phonemeKey) || []);
  }

  getRecordedCountForSpeaker(speaker) {
    let count = 0;
    for (const set of this.customSpeakersByGpc.values()) {
      if (set.has(speaker)) count += 1;
    }
    return count;
  }

  async _getCustomPhonemeBlob(phonemeKey, speaker = null) {
    const db = await this.dbPromise;
    if (!db) return null;
    const tryKeys = speaker
      ? [this._dbKeyFor(phonemeKey, speaker)]
      : [phonemeKey, ...Array.from(this.customSpeakersByGpc.get(phonemeKey) || []).map((s) => this._dbKeyFor(phonemeKey, s))];
    for (const k of tryKeys) {
      const res = await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(k);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
      if (res) return { blob: res, dbKey: k };
    }
    return null;
  }

  async saveCustomPhonemeBlob(phonemeKey, blob, speaker = "mum") {
    const db = await this.dbPromise;
    if (!db) return;
    const dbKey = this._dbKeyFor(phonemeKey, speaker);
    this.customKeys.add(phonemeKey);
    if (!this.customSpeakersByGpc.has(phonemeKey)) this.customSpeakersByGpc.set(phonemeKey, new Set());
    this.customSpeakersByGpc.get(phonemeKey).add(speaker);
    this.bufferCache.delete(`custom_${dbKey}`);
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(blob, dbKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async clearCustomPhoneme(phonemeKey, speaker = null) {
    const db = await this.dbPromise;
    if (!db) return;
    const targets = speaker
      ? [speaker]
      : ["legacy", ...HUMAN_SLOTS.map((s) => s.id)];
    const set = this.customSpeakersByGpc.get(phonemeKey);
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      for (const sp of targets) {
        const dbKey = this._dbKeyFor(phonemeKey, sp);
        store.delete(dbKey);
        this.bufferCache.delete(`custom_${dbKey}`);
        if (set) set.delete(sp);
      }
      if (!set || set.size === 0) {
        this.customSpeakersByGpc.delete(phonemeKey);
        this.customKeys.delete(phonemeKey);
      }
      tx.oncomplete = () => resolve();
    });
  }

  async hasCustomPhoneme(phonemeKey, speaker = null) {
    return Boolean(await this._getCustomPhonemeBlob(phonemeKey, speaker));
  }

  async _ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  async _loadBuffer(url, cacheKey) {
    const key = cacheKey || url;
    if (this.bufferCache.has(key)) return this.bufferCache.get(key);
    const ctx = await this._ensureCtx();
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Audio missing: ${url}`);
    const arr = await res.arrayBuffer();
    const buf = await ctx.decodeAudioData(arr);
    this.bufferCache.set(key, buf);
    return buf;
  }

  _pickHumanSpeakerForMix(gpc) {
    const speakers = this.customSpeakersByGpc.get(gpc);
    if (!speakers || speakers.size === 0) return null;
    if (this.voiceMode === "mix" || this.voiceMode === "mix_global") {
      // Rotate randomly between Built-in UK Teacher and every recorded family voice
      const pool = [null, ...speakers];
      return pool[Math.floor(Math.random() * pool.length)];
    }
    return speakers.has("legacy") ? "legacy" : null;
  }

  async _loadCustomSpeakerBuffer(gpc, speaker) {
    const found = await this._getCustomPhonemeBlob(gpc, speaker);
    if (!found) return null;
    const cKey = `custom_${found.dbKey}`;
    if (this.bufferCache.has(cKey)) return this.bufferCache.get(cKey);
    const ctx = await this._ensureCtx();
    const arr = await found.blob.arrayBuffer();
    const buf = await ctx.decodeAudioData(arr);
    this.bufferCache.set(cKey, buf);
    return buf;
  }

  async _loadPhonemeBuffer(gpc, voice) {
    const pickedSpeaker = this._pickHumanSpeakerForMix(gpc);
    if (pickedSpeaker) {
      const cBuf = await this._loadCustomSpeakerBuffer(gpc, pickedSpeaker);
      if (cBuf) return cBuf;
    }
    const v = voice || this.activeVoice();
    return this._loadBuffer(`/audio/${v}/phonemes/${encodeURIComponent(gpc)}.mp3`);
  }

  async playCustomSpeaker(gpc, speaker) {
    this.unlockSync();
    this.cancelSequence();
    try {
      const cBuf = await this._loadCustomSpeakerBuffer(gpc, speaker);
      if (cBuf) return await this._playBuffer(cBuf, 0);
      return await this._playPhonemeNow(gpc);
    } catch (err) {
      return this._report(err);
    }
  }

  _playHtmlUrl(url, rate = 1.0) {
    if (!this.htmlPool.length) return Promise.resolve(0);
    // Pick an idle element first so we never cut off an in-flight phoneme
    let el = this.htmlPool.find((a) => a.paused || a.ended);
    if (!el) {
      el = this.htmlPool[this.poolIdx % this.htmlPool.length];
      this.poolIdx = (this.poolIdx + 1) % this.htmlPool.length;
    }
    this.htmlUnlocked = true;
    el.src = url;
    el.playbackRate = rate;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === "function") {
      return playPromise
        .then(() => (Number.isFinite(el.duration) && el.duration > 0 ? el.duration / rate : 0.45))
        .catch((err) => {
          if (this.onError) this.onError(err);
          throw err;
        });
    }
    return Promise.resolve(0.45);
  }

  async _playBuffer(buf, whenOffset = 0, rate = 1.0, { base = null, track = false } = {}) {
    const ctx = await this._ensureCtx();
    if (ctx.state !== "running") {
      throw new Error(`AudioContext state=${ctx.state}`);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    src.connect(ctx.destination);
    // Sequences pass one fixed base time so every segment is placed exactly; single
    // sounds start "now".
    const startAt = (base ?? ctx.currentTime) + whenOffset;
    if (track) {
      this.seqSources.add(src);
      src.onended = () => this.seqSources.delete(src);
    }
    src.start(startAt);
    return buf.duration / rate;
  }

  _waitHtmlClip(url, rate, seq) {
    const el = this.seqAudio || this.htmlAudio;
    if (!el) return Promise.resolve(0);
    return new Promise((resolve) => {
      let settled = false;
      let t1 = null;
      let t2 = null;
      const done = () => {
        if (settled) return;
        settled = true;
        if (t1) clearTimeout(t1);
        if (t2) clearTimeout(t2);
        el.removeEventListener("ended", done);
        el.removeEventListener("error", done);
        resolve(Number.isFinite(el.duration) && el.duration > 0 ? el.duration / rate : 0.4);
      };
      el.addEventListener("ended", done, { once: true });
      el.addEventListener("error", done, { once: true });
      try {
        el.pause();
        el.src = url;
        el.playbackRate = rate;
        const p = el.play();
        if (p && typeof p.catch === "function") p.catch(done);
      } catch {
        done();
      }
      // Never hang: resolve when superseded, or after a generous ceiling if "ended"
      // never fires (seen on iPad when a media element stalls).
      t1 = setTimeout(() => {
        if (this.playSeq !== seq) done();
      }, 1600);
      t2 = setTimeout(done, 4000);
    });
  }

  async _playHtmlSequence(urls, { gapMs = 260, rate = 1.0, onStep = null, wordIdx = -1, seq }) {
    this.htmlSeqActive = true;
    for (let i = 0; i < urls.length; i++) {
      if (this.playSeq !== seq) return;
      if (onStep) onStep(i === wordIdx ? "word" : i);
      await this._waitHtmlClip(urls[i], i === wordIdx ? 1.0 : rate, seq);
      if (this.playSeq !== seq) return;
      if (i < urls.length - 1 && gapMs > 0) {
        await new Promise((r) => setTimeout(r, i === wordIdx - 1 ? Math.max(gapMs, 120) : gapMs));
      }
    }
    if (this.playSeq === seq) this.htmlSeqActive = false;
    if (onStep && this.playSeq === seq) onStep(-1);
  }

  async unlockAndTest() {
    this.unlockSync();
    await this.playPhoneme("s", "bf_emma");
    return {
      ctxState: this.ctx ? this.ctx.state : "none",
      audioSession: typeof navigator !== "undefined" && Boolean(navigator.audioSession),
    };
  }

  playPhoneme(gpc, voice) {
    this.unlockSync();
    this.cancelSequence();
    return this._playPhonemeNow(gpc, voice).catch((err) => this._report(err));
  }

  _playPhonemeNow(gpc, voice) {
    const v = voice || this.activeVoice();
    const pickedSpeaker = !voice ? this._pickHumanSpeakerForMix(gpc) : null;
    // Play synchronous <audio> when playing built-in real human teacher audio so iPad Safari
    // bypasses Silent Switch reliably on the very first tap.
    if (!pickedSpeaker && this.htmlAudio) {
      const url = `/audio/${v}/phonemes/${encodeURIComponent(gpc)}.mp3`;
      return this._playHtmlUrl(url).catch(async () => {
        const buf = await this._loadPhonemeBuffer(gpc, v);
        return this._playBuffer(buf, 0);
      });
    }
    return (pickedSpeaker ? this._loadCustomSpeakerBuffer(gpc, pickedSpeaker) : this._loadPhonemeBuffer(gpc, v)).then((buf) =>
      this._playBuffer(buf, 0)
    );
  }

  _wordVoice(voice) {
    return voice === "uk_human" ? "bf_emma" : voice;
  }

  playWord(word, type = "real", voice) {
    this.unlockSync();
    this.cancelSequence();
    return this._playWordNow(word, type, voice).catch((err) => this._report(err));
  }

  _playWordNow(word, type, voice) {
    const v = this._wordVoice(voice || this.activeVoice());
    const folder = type === "alien" ? "alien" : type === "cew" ? "cew" : "words";
    const url = `/audio/${v}/${folder}/${encodeURIComponent(word)}.mp3`;
    if (this.htmlAudio) {
      return this._playHtmlUrl(url).catch(async () => {
        const buf = await this._loadBuffer(url);
        return this._playBuffer(buf, 0);
      });
    }
    return this._loadBuffer(url).then((buf) => this._playBuffer(buf, 0));
  }

  /**
   * Segmented sound talk ("c ... u ... p") with clear gap for oral blending or individual sound buttons.
   * Uses synchronous HTMLAudio first for built-in voices so iPhone/iPad Safari & PWAs
   * always route via the Media channel (bypassing Silent Switch) inside the user tap gesture.
   */
  async playSegmented(segments, { gapSec = 0.32, onStep = null, voice = null } = {}) {
    this.unlockSync();
    this.cancelSequence();
    const seq = this.playSeq;
    const v = voice || this.activeVoice();
    if (!Array.isArray(segments) || !segments.length) return 0;

    const hasCustom = !voice && segments.some((g) => Boolean(this._pickHumanSpeakerForMix(g)));
    if (!hasCustom && (this.seqAudio || this.htmlAudio)) {
      const urls = segments.map((g) => `/audio/${v}/phonemes/${encodeURIComponent(g)}.mp3`);
      await this._playHtmlSequence(urls, { gapMs: Math.round(gapSec * 1000), rate: 1.0, onStep, seq });
      return urls.length * (0.35 + gapSec);
    }

    try {
      const bufs = await Promise.all(segments.map((g) => this._loadPhonemeBuffer(g, v)));
      if (this.playSeq !== seq) return 0;
      const ctx = await this._ensureCtx();
      if (ctx.state === "running") {
        const base = ctx.currentTime + SEQ_LEAD_S;
        let cursor = 0;
        for (let i = 0; i < bufs.length; i++) {
          const delayMs = Math.round((cursor + SEQ_LEAD_S) * 1000);
          if (onStep) this.stepTimers.push(setTimeout(() => this.playSeq === seq && onStep(i), delayMs));
          const dur = await this._playBuffer(bufs[i], cursor, 1.0, { base, track: true });
          cursor += dur + gapSec;
        }
        if (onStep) this.stepTimers.push(setTimeout(() => this.playSeq === seq && onStep(-1), Math.round((cursor + SEQ_LEAD_S) * 1000)));
        return cursor;
      }
    } catch {
      // fall through to HTMLAudio sequential playback
    }
    if (this.playSeq !== seq) return 0;

    const urls = segments.map((g) => `/audio/${v}/phonemes/${encodeURIComponent(g)}.mp3`);
    await this._playHtmlSequence(urls, { gapMs: Math.round(gapSec * 1000), rate: 1.0, onStep, seq });
    return urls.length * (0.35 + gapSec);
  }

  /**
   * Connected Phonation / Continuous Blending: overlaps phonemes smoothly so there is zero break.
   */
  async playContinuousBlend(segments, { word = null, type = "real", onStep = null, voice = null } = {}) {
    this.unlockSync();
    this.cancelSequence();
    const seq = this.playSeq;
    const v = voice || this.activeVoice();

    // Wake iOS Media audio session synchronously so Web Audio bypasses Silent Switch
    if (this.seqAudio) {
      try {
        this.seqAudio.src = SILENT_WAV;
        const p = this.seqAudio.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } catch {
        // ignore
      }
    }

    try {
      const bufs = await Promise.all(segments.map((g) => this._loadPhonemeBuffer(g, v)));
      if (this.playSeq !== seq) return 0;
      const ctx = await this._ensureCtx();
      if (ctx.state === "running") {
        const base = ctx.currentTime + SEQ_LEAD_S;
        let cursor = 0;
        for (let i = 0; i < bufs.length; i++) {
          const delayMs = Math.round((cursor + SEQ_LEAD_S) * 1000);
          if (onStep) this.stepTimers.push(setTimeout(() => this.playSeq === seq && onStep(i), delayMs));
          const dur = await this._playBuffer(bufs[i], cursor, 0.96, { base, track: true });
          const overlap = i < bufs.length - 1 ? Math.min(0.035, dur * 0.12) : 0;
          cursor += Math.max(0.20, dur - overlap);
        }
        if (word) {
          const wv = this._wordVoice(v);
          const wBuf = await this._loadBuffer(
            `/audio/${wv}/${type === "alien" ? "alien" : "words"}/${encodeURIComponent(word)}.mp3`
          );
          if (this.playSeq !== seq) return cursor;
          this.stepTimers.push(setTimeout(() => this.playSeq === seq && onStep && onStep("word"), Math.round((cursor + 0.22 + SEQ_LEAD_S) * 1000)));
          const wDur = await this._playBuffer(wBuf, cursor + 0.22, 1.0, { base, track: true });
          cursor += 0.22 + wDur;
        }
        if (onStep) this.stepTimers.push(setTimeout(() => this.playSeq === seq && onStep(-1), Math.round((cursor + 0.08 + SEQ_LEAD_S) * 1000)));
        return cursor;
      }
    } catch {
      // fall through to HTMLAudio sequential playback
    }
    if (this.playSeq !== seq) return 0;

    const urls = segments.map((g) => `/audio/${v}/phonemes/${encodeURIComponent(g)}.mp3`);
    let wordIdx = -1;
    if (word) {
      wordIdx = urls.length;
      const wv = this._wordVoice(v);
      urls.push(`/audio/${wv}/${type === "alien" ? "alien" : "words"}/${encodeURIComponent(word)}.mp3`);
    }
    await this._playHtmlSequence(urls, { gapMs: 55, rate: 0.96, onStep, wordIdx, seq });
    return urls.length * 0.4;
  }
}
