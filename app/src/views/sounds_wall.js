/**
 * Sounds > Wall: Pure Sound Wall & Mouth Lab reference explorer.
 * Mixed into PhonicsApp.prototype by ../app.js, so `this` is the app instance.
 * Shared state, scope helpers, timers and streak pips live in ../app.js.
 */

import { renderMouthCue } from "../mouth_svg.js";

export const SoundWallView = {
  _renderSoundWall(stage, subModeBar, summary) {
    const unlocked = this._scopedPhonemes();
    const unlockedIds = new Set(unlocked.map((p) => p.id));
    if (!unlockedIds.has(this.selectedGpc)) {
      this.selectedGpc = [...unlockedIds][0] || "s";
    }
    const sel = this.data.phonemeMap[this.selectedGpc];
    const cue = renderMouthCue(sel.mouth_cue_id);

    const allExemplars = this.data.realWords.filter((w) => w.gpc_segments.includes(sel.id));
    const scopedSet = new Set(this._scopedRealWords().map((w) => w.word));
    const sortedExemplars = [...allExemplars].sort((a, b) => (scopedSet.has(b.word) ? 1 : 0) - (scopedSet.has(a.word) ? 1 : 0));
    const exemplars = sortedExemplars.slice(0, 10);

    const p2 = this.data.phonemes.filter((p) => p.unlock_phase === 2);
    const p3Cons = this.data.phonemes.filter((p) => p.unlock_phase === 3 && ["p3_w1", "p3_w2", "p3_w3"].includes(p.unlock_week));
    const p3Vowels = this.data.phonemes.filter((p) => p.unlock_phase === 3 && !["p3_w1", "p3_w2", "p3_w3"].includes(p.unlock_week));

    const renderGroup = (title, list) => `
      <div class="gpc-group-title">${title}</div>
      <div class="gpc-grid">
        ${list
        .map((p) => {
          const cls = [
            "gpc-tile",
            p.sound_type,
            p.id === sel.id ? "selected" : "",
            unlockedIds.has(p.id) ? "" : "locked",
          ].join(" ");
          return `<button class="${cls}" data-gpc="${p.id}" type="button">
              <span>${p.grapheme}</span>
              <span class="gpc-tag">${p.sound_type === "stretchy" ? "〰️" : "●"}</span>
            </button>`;
        })
        .join("")}
      </div>
    `;

    // On iPad the tile grid scrolls inside the stage; keep its position across re-renders (tile taps).
    const gridScrollTop = stage.querySelector(".sound-wall-layout > :first-child")?.scrollTop || 0;
    stage.innerHTML = `
      <div class="stage-header">
        <div>
          <h2 class="stage-title">Pure Sound Wall &amp; Mouth Lab</h2>
          <p class="stage-desc">Reference explorer: tap any sound to hear the pure UK teacher pronunciation (${unlockedIds.size} sounds in current scope · Mastered ${summary.gpcMasteredPct}%).</p>
        </div>
        ${subModeBar}
      </div>
      <div class="sound-wall-layout">
        <div>
          ${renderGroup("Phase 2 · Core Letters", p2)}
          ${renderGroup("Phase 3 · Consonants & Consonant Digraphs", p3Cons)}
          ${renderGroup("Phase 3 · Vowel Digraphs & Trigraphs", p3Vowels)}
        </div>
        <div class="gpc-detail-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <div>
              <div style="font-size:3.2rem;font-weight:800;line-height:1;">${sel.grapheme}</div>
              <div style="color:var(--ink-muted);font-weight:700;margin-top:4px;">/${sel.ipa}/ · ${sel.sound_type === "stretchy" ? "Stretchy" : "Bouncy"} · ${sel.unlock_week.toUpperCase()}</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
              <button id="prevSoundBtn" class="btn-secondary" style="min-height:44px;padding:8px 14px;font-size:0.92rem;" type="button">← Prev</button>
              <button id="playPureBtn" class="btn-primary" type="button">🔊 Hear Sound</button>
              <button id="nextSoundBtn" class="btn-secondary" style="min-height:44px;padding:8px 14px;font-size:0.92rem;" type="button">Next →</button>
            </div>
          </div>
          ${this._renderUlsActionCard(sel)}
          <div class="mouth-box">
            ${cue.svg}
            <div>
              <div style="font-weight:800;margin-bottom:2px;">🔬 ${cue.title || "Articulatory Mouth Cue"}</div>
              <div style="font-size:0.92rem;color:var(--ink-muted);font-weight:600;line-height:1.45;">${cue.label}</div>
            </div>
          </div>
          <div>
            <div style="font-weight:800;margin-bottom:8px;">Practice Words (${allExemplars.length} words — tap to hear):</div>
            <div class="exemplar-chips">
              ${exemplars
        .map(
          (w) => `<button class="word-chip" data-word="${w.word}" type="button">${w.emoji} ${w.word}</button>`
        )
        .join("")}
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="drillThisSoundBtn" class="btn-success" style="flex:1;" type="button">🚂 Blend "${sel.grapheme}" Words</button>
            <button id="writeThisSoundBtn" class="btn-secondary" type="button">✍️ Write "${sel.grapheme}"</button>
          </div>
        </div>
      </div>
    `;
    stage.querySelector(".sound-wall-layout > :first-child").scrollTop = gridScrollTop;

    stage.querySelectorAll(".gpc-tile").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.selectedGpc = btn.dataset.gpc;
        this.audio.pickSessionVoice();
        this.store.markGpcSeen(this.selectedGpc);
        this.audio.playPhoneme(this.selectedGpc);
        this.render();
      });
    });

    document.getElementById("playPureBtn").addEventListener("click", () => {
      this.audio.playPhoneme(sel.id);
    });

    const stepSound = (delta) => {
      const idx = unlocked.findIndex((p) => p.id === sel.id);
      if (idx === -1) return;
      const next = unlocked[(idx + delta + unlocked.length) % unlocked.length];
      this.selectedGpc = next.id;
      this.audio.pickSessionVoice();
      this.audio.playPhoneme(next.id);
      this.render();
    };
    document.getElementById("prevSoundBtn").addEventListener("click", () => stepSound(-1));
    document.getElementById("nextSoundBtn").addEventListener("click", () => stepSound(1));

    stage.querySelectorAll(".variant-play-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.audio.playPhoneme(btn.dataset.var);
      });
    });

    stage.querySelectorAll(".word-chip[data-word]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.audio.playWord(btn.dataset.word, "real");
      });
    });

    document.getElementById("drillThisSoundBtn").addEventListener("click", () => {
      this.filterGpc = sel.id;
      this.filterSchoolWords = false;
      this.blendRung = 1;
      this.currentWord = null;
      this._switchModeTab("blend");
      this.render();
    });

    document.getElementById("writeThisSoundBtn").addEventListener("click", () => {
      this.writeGrapheme = sel.grapheme;
      this.writeFeedback = null;
      this.writeUserStrokes = [];
      this._switchModeTab("write");
      this.render();
    });
  },
};
