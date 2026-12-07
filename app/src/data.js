/**
 * Loads ULS curriculum, phonemes, decodable words, alien words, minimal pairs, and CEWs.
 */
export async function loadAllData() {
  const files = [
    "curriculum_uls.json",
    "phonemes_l1_zh.json",
    "lexicon_decodable.json",
    "lexicon_alien.json",
    "minimal_pairs.json",
    "cew_tricky_words.json",
  ];
  const [curriculum, phonemes, realWords, alienWords, minimalPairs, cews] = await Promise.all(
    files.map(async (f) => {
      const res = await fetch(`/data/${f}`);
      if (!res.ok) throw new Error(`Failed to load /data/${f}: ${res.status}`);
      return res.json();
    })
  );

  // Build ordered week list & cumulative learned GPC sets for fast filtering
  const weekOrder = [];
  const weekMeta = {};
  const cumulativeGpcs = new Set();
  for (const phase of curriculum.phases) {
    for (const wk of phase.weeks) {
      weekOrder.push(wk.id);
      for (const g of wk.gpcs || []) cumulativeGpcs.add(g);
      weekMeta[wk.id] = {
        ...wk,
        phaseTitle: phase.title,
        learnedGpcs: new Set(cumulativeGpcs),
        targetGpcs: new Set(wk.gpcs || []),
      };
    }
  }

  const phonemeMap = Object.fromEntries(phonemes.map((p) => [p.id, p]));

  return {
    curriculum,
    phonemes,
    phonemeMap,
    realWords,
    alienWords,
    minimalPairs,
    cews,
    weekOrder,
    weekMeta,
  };
}

export function isWeekInScope(itemWeekId, selectedWeekId, scopeMode, weekOrder) {
  if (scopeMode === "all_phases") return true;
  if (scopeMode === "week_only") return itemWeekId === selectedWeekId;
  if (scopeMode === "phase_all") {
    return itemWeekId.slice(0, 2) === selectedWeekId.slice(0, 2);
  }
  // cumulative
  const itemIdx = weekOrder.indexOf(itemWeekId);
  const selIdx = weekOrder.indexOf(selectedWeekId);
  if (itemIdx === -1 || selIdx === -1) return true;
  return itemIdx <= selIdx;
}

/**
 * Dynamic word filter (real & alien words):
 * - In "week_only" mode for Phase 2–3 (weeks that introduce new GPCs):
 *   include any word whose segments are ALL learned <= selectedWeek AND
 *   contains >=1 GPC introduced in selectedWeek, while excluding higher-phase
 *   cluster structures (e.g. Phase 4 CVCC/CCVC words during Phase 2–3).
 * - In "week_only" mode for Phase 4 (no new GPCs; teaches consonant clusters):
 *   match strictly by unlock_week === selectedWeek.
 * - Other scope modes delegate to isWeekInScope().
 */
export function isWordInScope(wordObj, selectedWeekId, scopeMode, weekOrder, weekMeta) {
  if (scopeMode !== "week_only") {
    return isWeekInScope(wordObj.unlock_week, selectedWeekId, scopeMode, weekOrder);
  }
  const wk = weekMeta?.[selectedWeekId];
  if (!wk || !wk.gpcs || !wk.gpcs.length) {
    return wordObj.unlock_week === selectedWeekId;
  }
  if (typeof wordObj.unlock_phase === "number" && typeof wk.phase === "number" && wordObj.unlock_phase > wk.phase) {
    return false;
  }
  const segs = wordObj.gpc_segments;
  if (!Array.isArray(segs) || !segs.length) {
    return wordObj.unlock_week === selectedWeekId;
  }
  let learned = wk.learnedGpcs;
  let target = wk.targetGpcs;
  if (!(learned instanceof Set) || !(target instanceof Set)) {
    const selIdx = weekOrder.indexOf(selectedWeekId);
    learned = new Set();
    for (let i = 0; i <= selIdx && i < weekOrder.length; i++) {
      for (const g of weekMeta[weekOrder[i]]?.gpcs || []) learned.add(g);
    }
    target = new Set(wk.gpcs);
  }
  return segs.every((g) => learned.has(g)) && segs.some((g) => target.has(g));
}
