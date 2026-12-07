/**
 * Write tab: UK Pre-Cursive handwriting studio (Trace/Faint/Blank/Dictate).
 * Mixed into PhonicsApp.prototype by ../app.js, so `this` is the app instance.
 * Shared state, scope helpers, timers and streak pips live in ../app.js.
 */

import { HANDWRITING_FAMILIES, FAMILY_MAP, buildGraphemeGuide } from "../handwriting.js";

export const WriteView = {
  /* ==================== 7. UK CURSIVE WRITING STUDIO (ONE-SCREEN PLAYWRITE GB) ==================== */
  _renderWrite(stage) {
    this._stopTimers();
    const scopedGpcs = this._scopedPhonemes();
    const combosPool = scopedGpcs.filter((p) => p.grapheme.length > 1).map((p) => p.grapheme);
    const allCombos = this.data.phonemes.filter((p) => p.grapheme.length > 1).map((p) => p.grapheme);

    let activeList = [];
    if (this.writeBrowse === "family") {
      if (this.writeFamily === "combos") {
        activeList = combosPool.length ? combosPool : allCombos;
      } else {
        const fam = FAMILY_MAP[this.writeFamily] || HANDWRITING_FAMILIES[0];
        activeList = fam.letters;
      }
    } else {
      activeList = scopedGpcs.map((p) => p.grapheme);
    }

    if (!activeList.includes(this.writeGrapheme)) {
      this.writeGrapheme = activeList[0] || "a";
    }

    const guide = buildGraphemeGuide(this.writeGrapheme, this.writeStyle === "school" ? "precursive" : "dfe");
    const writeStats = this.store.state.writeStats || {};
    const st = this.store.getWriteStatus(this.writeGrapheme);
    const scriptCls = this.writeStyle === "semi" ? "script-semi" : "script-school";
    const isDictate = this.writeLevel === 4;
    const levelCls = isDictate
      ? (this.writeDictateRevealed ? "overlay-check" : "free")
      : this.writeLevel === 3
        ? "free"
        : this.writeLevel === 2
          ? "ghost"
          : "";
    this.writeHasInk = false;

    const inks = [
      { id: "#1E293B", label: "Pencil", bg: "#1E293B" },
      { id: "#1D4ED8", label: "Blue", bg: "#1D4ED8" },
      { id: "#E04F30", label: "Coral", bg: "#E04F30" },
      { id: "rainbow", label: "Rainbow", bg: "linear-gradient(135deg,#EF4444,#F59E0B,#10B981,#3B82F6,#8B5CF6)" },
    ];

    stage.innerHTML = `
      <div class="write-one-screen">
        <div class="sound-toolbar" style="margin-bottom:0;">
          <div class="sub-pills">
            <button class="pill-btn write-browse-btn ${this.writeBrowse === "school" ? "active" : ""}" data-browse="school" type="button">📚 Week</button>
            <button class="pill-btn write-browse-btn ${this.writeBrowse === "family" ? "active" : ""}" data-browse="family" type="button">👨‍👩‍👧 Families</button>
            <button class="pill-btn write-style-btn ${this.writeStyle === "school" ? "active" : ""}" data-style="school" type="button">🏫 Pre-Cursive</button>
            <button class="pill-btn write-style-btn ${this.writeStyle === "semi" ? "active" : ""}" data-style="semi" type="button">🇬🇧 Print+Flick</button>
          </div>
          <div class="sub-pills">
            <button class="pill-btn write-lvl-btn ${this.writeLevel === 1 ? "active" : ""}" data-lvl="1" type="button">Trace</button>
            <button class="pill-btn write-lvl-btn ${this.writeLevel === 2 ? "active" : ""}" data-lvl="2" type="button">Faint</button>
            <button class="pill-btn write-lvl-btn ${this.writeLevel === 3 ? "active" : ""}" data-lvl="3" type="button">Blank</button>
            <button class="pill-btn write-lvl-btn ${this.writeLevel === 4 ? "active" : ""}" data-lvl="4" type="button">🎧 Dictate</button>
            <a class="pill-btn" href="/worksheet.html?type=${this.writeBrowse === "family" ? "families" : "weekly"}&week=${encodeURIComponent(this.store.state.selectedWeek || "p3_w5")}&style=${encodeURIComponent(this.writeStyle)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:inline-flex;align-items:center;">🖨️ A4</a>
          </div>
        </div>

        ${this.writeBrowse === "family"
        ? `<div class="sub-pills">
              ${HANDWRITING_FAMILIES.map(
          (f) => `<button class="pill-btn write-fam-btn ${this.writeFamily === f.id ? "active" : ""}" data-fam="${f.id}" type="button">${f.emoji} ${f.name}</button>`
        ).join("")}
              <button class="pill-btn write-fam-btn ${this.writeFamily === "combos" ? "active" : ""}" data-fam="combos" type="button">🔗 Combos</button>
            </div>`
        : ""
      }

        ${!isDictate
          ? `<div class="write-strip-bar">
              <button id="writeStripLeftBtn" class="write-strip-nav" type="button" aria-label="Scroll letters left">‹</button>
              <div id="writeStripScroll" class="write-strip-scroll">
                ${activeList
                  .map((g) => {
                    const done = (writeStats[g]?.streak || 0) >= 3;
                    return `<button class="write-letter-btn ${g === this.writeGrapheme ? "active" : ""} ${done ? "practised" : ""}" data-wg="${g}" type="button">${g}</button>`;
                  })
                  .join("")}
              </div>
              <button id="writeStripRightBtn" class="write-strip-nav" type="button" aria-label="Scroll letters right">›</button>
            </div>`
          : ""
        }

        <div class="ink-swatch-row write-top-controls">
          <button id="prevWriteBtn" class="btn-secondary" style="min-height:44px;padding:6px 14px;" type="button">←</button>
          <button id="hearWriteSoundBtn" class="btn-primary" style="min-height:44px;padding:6px 14px;" type="button">${isDictate && !this.writeDictateRevealed ? "🔊 Hear Sound" : `🔊 "${this.writeGrapheme}"`}</button>
          <button id="clearWriteCanvasBtn" class="btn-secondary" style="min-height:44px;padding:6px 14px;" type="button">↺ Clear</button>
          ${inks
        .map(
          (ink) => `<button class="ink-swatch ${this.writeInk === ink.id ? "active" : ""}" data-ink="${ink.id}" title="${ink.label}" style="background:${ink.bg};" type="button" aria-label="${ink.label} ink"></button>`
        )
        .join("")}
          ${isDictate
            ? `<button id="overlayCheckWriteBtn" class="btn-primary" style="min-height:44px;padding:6px 14px;" disabled type="button">👁️ Overlay Check</button>
               <button id="writeDictateOkBtn" class="btn-success hidden" style="min-height:44px;padding:6px 14px;" type="button">⭐ Neat! (${Math.min(3, (st.streak || 0) + 1)}/3)</button>
               <button id="writeDictateFixBtn" class="btn-secondary hidden" style="min-height:44px;padding:6px 14px;" type="button">🔧 Rewrite Now</button>`
            : `<button id="randomWriteBtn" class="btn-secondary" style="min-height:44px;padding:6px 12px;" type="button" title="Random next letter">🔀</button>
               <button id="markWriteDoneBtn" class="btn-success" style="min-height:44px;padding:6px 16px;" disabled type="button">⭐ Done →</button>`
          }
        </div>

        <div class="patter-banner write-patter-banner">
          <span class="write-patter-text" title="${isDictate && !this.writeDictateRevealed ? "" : guide.patter.replace(/"/g, "&quot;")}">${isDictate && !this.writeDictateRevealed
            ? (this.writeFixMode ? "🔧 FIX IT NOW: Listen carefully and rewrite neatly from memory inside the 4 lines!" : "🎧 Listen to the pure sound, write from memory on the 4 lines, then tap Overlay Check!")
            : `🗣️ “${guide.patter}”`}</span>
          ${this._renderStreakPips(st)}
        </div>

        <div class="write-canvas-shell ${scriptCls}" id="writeCanvasShell">
          <div id="writeFontGuideEl" class="write-font-guide ${scriptCls} ${levelCls}" aria-hidden="true">${this.writeGrapheme}</div>
          <canvas id="writeCanvas" class="write-draw-canvas"></canvas>
        </div>
      </div>
    `;

    const shell = document.getElementById("writeCanvasShell");
    const canvas = document.getElementById("writeCanvas");
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = shell.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    let drawing = false;
    let lastPt = null;
    let hue = 0;
    let totalInkPx = 0;

    const unlockWriteActions = () => {
      if (this.writeHasInk) return;
      if (totalInkPx >= 45) {
        this.writeHasInk = true;
        const doneBtn = document.getElementById("markWriteDoneBtn");
        if (doneBtn) doneBtn.disabled = false;
        const overlayBtn = document.getElementById("overlayCheckWriteBtn");
        if (overlayBtn) overlayBtn.disabled = false;
      }
    };

    const getLocalXY = (ev) => {
      const r = canvas.getBoundingClientRect();
      return [ev.clientX - r.left, ev.clientY - r.top];
    };

    canvas.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      if (canvas.setPointerCapture) canvas.setPointerCapture(ev.pointerId);
      drawing = true;
      const [px, py] = getLocalXY(ev);
      lastPt = [px, py];
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineWidth = Math.max(8, shell.getBoundingClientRect().height * 0.036);
      ctx.strokeStyle = this.writeInk === "rainbow" ? `hsl(${hue}, 88%, 50%)` : this.writeInk;
      ctx.lineTo(px + 0.5, py + 0.5);
      ctx.stroke();
    });

    canvas.addEventListener("pointermove", (ev) => {
      if (!drawing) return;
      ev.preventDefault();
      const [px, py] = getLocalXY(ev);
      if (lastPt) {
        totalInkPx += Math.hypot(px - lastPt[0], py - lastPt[1]);
        unlockWriteActions();
      }
      if (this.writeInk === "rainbow" && lastPt) {
        hue = (hue + 5) % 360;
        ctx.strokeStyle = `hsl(${hue}, 88%, 50%)`;
        ctx.beginPath();
        ctx.moveTo(lastPt[0], lastPt[1]);
        ctx.lineTo(px, py);
        ctx.stroke();
      } else {
        ctx.lineTo(px, py);
        ctx.stroke();
      }
      lastPt = [px, py];
    });

    const endDraw = () => {
      drawing = false;
      lastPt = null;
    };
    canvas.addEventListener("pointerup", endDraw);
    canvas.addEventListener("pointercancel", endDraw);

    const playTargetWriteSound = () => {
      const targetKey = this.data.phonemeMap[this.writeGrapheme] ? this.writeGrapheme : guide.letters[0];
      if (this.data.phonemeMap[targetKey]) this.audio.playPhoneme(targetKey);
    };

    if (isDictate && !this.writeDictateRevealed) {
      playTargetWriteSound();
    }

    document.getElementById("hearWriteSoundBtn").addEventListener("click", playTargetWriteSound);
    document.getElementById("clearWriteCanvasBtn").addEventListener("click", () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      totalInkPx = 0;
      this.writeHasInk = false;
      const doneBtn = document.getElementById("markWriteDoneBtn");
      if (doneBtn) doneBtn.disabled = true;
      const overlayBtn = document.getElementById("overlayCheckWriteBtn");
      if (overlayBtn) {
        overlayBtn.disabled = true;
        overlayBtn.classList.remove("hidden");
      }
      const okBtn = document.getElementById("writeDictateOkBtn");
      const fixBtn = document.getElementById("writeDictateFixBtn");
      if (okBtn) okBtn.classList.add("hidden");
      if (fixBtn) fixBtn.classList.add("hidden");
      if (isDictate) {
        this.writeDictateRevealed = false;
        const gEl = document.getElementById("writeFontGuideEl");
        if (gEl) {
          gEl.classList.remove("overlay-check");
          gEl.classList.add("free");
        }
      }
    });

    const pickNextWrite = () => {
      this.writeDictateRevealed = false;
      this.writeFixMode = false;
      const pool = activeList.map((g) => ({ key: g }));
      const picked = this.store.pickNextItem(pool, "key", "writeStats", this.writeGrapheme);
      if (picked) this.writeGrapheme = picked.key;
      this.render();
    };

    const stepWrite = (delta) => {
      this.writeDictateRevealed = false;
      this.writeFixMode = false;
      const idx = activeList.indexOf(this.writeGrapheme);
      this.writeGrapheme = activeList[(idx + delta + activeList.length) % activeList.length];
      this.render();
    };
    document.getElementById("prevWriteBtn").addEventListener("click", () => stepWrite(-1));

    const overlayBtn = document.getElementById("overlayCheckWriteBtn");
    if (overlayBtn) {
      overlayBtn.addEventListener("click", () => {
        this.writeDictateRevealed = true;
        const gEl = document.getElementById("writeFontGuideEl");
        if (gEl) {
          gEl.classList.remove("free");
          gEl.classList.add("overlay-check");
        }
        overlayBtn.classList.add("hidden");
        const okBtn = document.getElementById("writeDictateOkBtn");
        const fixBtn = document.getElementById("writeDictateFixBtn");
        if (okBtn) okBtn.classList.remove("hidden");
        if (fixBtn) fixBtn.classList.remove("hidden");
        playTargetWriteSound();
      });
    }
    const dictateOkBtn = document.getElementById("writeDictateOkBtn");
    if (dictateOkBtn) {
      dictateOkBtn.addEventListener("click", () => {
        // Neat write from memory (unassisted if not a Fix-It retry)
        this.store.recordWrite(this.writeGrapheme, true, { usedHint: this.writeFixMode });
        pickNextWrite();
      });
    }
    const dictateFixBtn = document.getElementById("writeDictateFixBtn");
    if (dictateFixBtn) {
      dictateFixBtn.addEventListener("click", () => {
        if (!this.writeFixMode) this.store.recordWrite(this.writeGrapheme, false);
        this.writeFixMode = true;
        this.writeDictateRevealed = false;
        this.render();
      });
    }

    const randomBtn = document.getElementById("randomWriteBtn");
    if (randomBtn) {
      randomBtn.addEventListener("click", () => {
        pickNextWrite();
        playTargetWriteSound();
      });
    }
    const markDoneBtn = document.getElementById("markWriteDoneBtn");
    if (markDoneBtn) {
      markDoneBtn.addEventListener("click", () => {
        // Guided Trace (level 1) counts as assisted practice; Faint/Blank (level 2/3) counts unassisted
        this.store.recordWrite(this.writeGrapheme, true, { usedHint: this.writeLevel === 1 });
        // Advance sequentially so the child stays right in place instead of jumping back to index 0
        stepWrite(1);
      });
    }

    const strip = document.getElementById("writeStripScroll");
    if (strip) {
      const saveStripScroll = () => {
        this.writeStripScrollLeft = strip.scrollLeft;
      };
      // Restore saved horizontal scroll immediately so re-renders never jump back to the first item
      strip.scrollLeft = Math.max(0, this.writeStripScrollLeft || 0);
      const activeBtn = strip.querySelector(".write-letter-btn.active");
      if (activeBtn) {
        const pad = 12;
        const left = activeBtn.offsetLeft;
        const right = left + activeBtn.offsetWidth;
        const viewLeft = strip.scrollLeft;
        const viewRight = viewLeft + strip.clientWidth;
        if (left < viewLeft + pad || right > viewRight - pad) {
          strip.scrollLeft = Math.max(0, left - (strip.clientWidth - activeBtn.offsetWidth) / 2);
        }
      }
      saveStripScroll();
      strip.addEventListener("scroll", saveStripScroll, { passive: true });

      // Smooth mouse drag-to-scroll on desktop (iPad touch uses native pan-x momentum scrolling)
      let dragActive = false;
      let dragMoved = false;
      let dragStartX = 0;
      let dragStartScroll = 0;
      strip.addEventListener("pointerdown", (ev) => {
        if (ev.pointerType !== "mouse" || ev.button !== 0) return;
        dragActive = true;
        dragMoved = false;
        dragStartX = ev.clientX;
        dragStartScroll = strip.scrollLeft;
      });
      strip.addEventListener("pointermove", (ev) => {
        if (!dragActive) return;
        const dx = ev.clientX - dragStartX;
        if (Math.abs(dx) > 6) dragMoved = true;
        if (dragMoved) {
          strip.scrollLeft = dragStartScroll - dx;
          saveStripScroll();
        }
      });
      const endStripDrag = () => {
        dragActive = false;
        if (dragMoved) {
          setTimeout(() => { dragMoved = false; }, 0);
        }
      };
      strip.addEventListener("pointerup", endStripDrag);
      strip.addEventListener("pointercancel", endStripDrag);
      strip.addEventListener("pointerleave", endStripDrag);

      const nudgeStrip = (dir) => {
        const step = Math.max(180, Math.round(strip.clientWidth * 0.65));
        const target = Math.max(0, Math.min(strip.scrollWidth - strip.clientWidth, strip.scrollLeft + dir * step));
        strip.scrollTo({ left: target, behavior: "smooth" });
        this.writeStripScrollLeft = target;
      };
      const leftNav = document.getElementById("writeStripLeftBtn");
      const rightNav = document.getElementById("writeStripRightBtn");
      if (leftNav) leftNav.addEventListener("click", () => nudgeStrip(-1));
      if (rightNav) rightNav.addEventListener("click", () => nudgeStrip(1));

      stage.querySelectorAll(".write-letter-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (dragMoved) return;
          saveStripScroll();
          this.writeGrapheme = btn.dataset.wg;
          this.writeDictateRevealed = false;
          this.writeFixMode = false;
          playTargetWriteSound();
          this.render();
        });
      });
    }

    stage.querySelectorAll(".write-browse-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (strip) this.writeStripScrollLeft = strip.scrollLeft;
        this.writeBrowse = btn.dataset.browse;
        this.writeDictateRevealed = false;
        this.writeFixMode = false;
        this.render();
      });
    });
    stage.querySelectorAll(".write-fam-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.writeStripScrollLeft = 0;
        this.writeFamily = btn.dataset.fam;
        this.writeDictateRevealed = false;
        this.writeFixMode = false;
        this.render();
      });
    });
    stage.querySelectorAll(".write-style-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (strip) this.writeStripScrollLeft = strip.scrollLeft;
        this.writeStyle = btn.dataset.style;
        this.render();
      });
    });
    stage.querySelectorAll(".write-lvl-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (strip) this.writeStripScrollLeft = strip.scrollLeft;
        this.writeLevel = Number(btn.dataset.lvl);
        this.writeDictateRevealed = false;
        this.writeFixMode = false;
        this.render();
      });
    });
    stage.querySelectorAll(".ink-swatch").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.writeInk = btn.dataset.ink;
        stage.querySelectorAll(".ink-swatch").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });
  },
};
