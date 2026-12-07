// Pure-logic unit checks for the browser modules (store, audio engine, mouth cues, handwriting).
// Run by tests/test_system.py via macOS JavaScriptCore: jsc -m tests/js/units.mjs
// Any thrown Error fails the Python test.
import { ProgressStore, MASTERY_STREAK, FLUENT_MS } from "../../app/src/store.js";
import { isWordInScope } from "../../app/src/data.js";
import { AudioEngine, UK_VOICES, GLOBAL_VOICES, HUMAN_SLOTS } from "../../app/src/audio.js";
import { CUE_CONFIG, renderMouthCue } from "../../app/src/mouth_svg.js";
import { HANDWRITING_FAMILIES, LETTER_GUIDES, buildGraphemeGuide, evaluateTraceAttempt, renderTripodGripSvg } from "../../app/src/handwriting.js";
const s = new ProgressStore();
if (MASTERY_STREAK !== 3 || FLUENT_MS !== 2200) throw new Error('Expected MASTERY_STREAK=3 and FLUENT_MS=2200');
if (s.state.voiceMode !== 'bf_emma') throw new Error('Expected default bf_emma, got ' + s.state.voiceMode);
if (s.state.selectedWeek !== 'p3_w5') throw new Error('Expected default p3_w5, got ' + s.state.selectedWeek);
s.markGpcSeen('s');
if (s.state.stars !== 0 || s.getGpcStatus('s').status !== 'learning') throw new Error('Passive markGpcSeen must not award stars or mastery');
s.recordGpc('s', true, { reactionMs: 1400 });
if (s.state.stars !== 1 || s.getGpcStatus('s').streak !== 1 || s.getGpcStatus('s').status !== 'learning') throw new Error('1 hit must NOT master (requires 3 consecutive)');
s.recordGpc('s', true, { usedHint: true });
if (s.getGpcStatus('s').streak !== 1 || s.getGpcStatus('s').hintCount !== 1) throw new Error('Hinted hit must NOT advance unassisted streak');
s.recordGpc('s', true, { reactionMs: 1300 }); s.recordGpc('s', true, { reactionMs: 1200 });
if (s.getGpcStatus('s').status !== 'mastered' || !s.getGpcStatus('s').fluent) throw new Error('3 fast unassisted hits must graduate to mastered+fluent');
s.recordGpc('s', false);
if (s.getGpcStatus('s').streak !== 0 || s.getGpcStatus('s').status !== 'needs_practice') throw new Error('Miss must reset streak to 0 and mark needs_practice');
s.recordGpc('a', true, { reactionMs: 3600 }); s.recordGpc('a', true, { reactionMs: 3400 });
if (!s.getGpcStatus('a').slow) throw new Error('Accurate but >2200ms should flag slow');
const gpcItems = [{id:'s'},{id:'a'},{id:'ai'},{id:'ee'},{id:'t'},{id:'p'}];
const drillGpcs = s.getDrillTargets(gpcItems, 'id', 'gpcStats');
if (drillGpcs[0].id !== 's' || drillGpcs[1].id !== 'a') throw new Error('getDrillTargets priority wrong: ' + drillGpcs.map(x=>x.id));
s.repeatGpcSoon('ai');
const nextGpc = s.pickNextItem(gpcItems, 'id', 'gpcStats', 's');
if (nextGpc.id !== 'ai') throw new Error('repeatGpcSoon pin failed: got ' + nextGpc.id);
s.recordSpeedResult('quiz', 7, 1450); s.recordSpeedResult('flash', 9);
if (s.state.speedRecords.quizBestStreak !== 7 || s.state.speedRecords.quizFastestMs !== 1450 || s.state.speedRecords.flashBestStreak !== 9) throw new Error('Speed records failed');
s.recordWrite('a', true);
if (s.state.writeStats.a.guidedPass !== 1 || s.getWriteStatus('a').streak !== 1) throw new Error('recordWrite failed');
s.resetScopeGpcs([{id:'s'},{id:'ai'},{id:'a'}]);
if (s.getGpcStatus('s').seen !== 0 || s.getGpcStatus('ai').seen !== 0) throw new Error('resetScopeGpcs failed');
s.recordPair('mp_1', true); s.recordWrite('a', true); s.recordWord('the', true); s.recordWord('vigh', true);
s.resetScopeAll({ words: [], aliens: [{word:'vigh'}], cews: [{word:'the'}], gpcs: [{id:'a'}], pairs: [{id:'mp_1'}] });
if (s.state.pairStats.mp_1 || s.state.writeStats.a || s.state.wordStats.the || s.state.wordStats.vigh) throw new Error('resetScopeAll failed');
s.reshuffleCooldowns();
if (Object.keys(s.state.recentHistory).length !== 0) throw new Error('reshuffleCooldowns failed');
s.resetAll();
const allLetters = HANDWRITING_FAMILIES.flatMap(f => f.letters);
if (allLetters.length !== 26 || new Set(allLetters).size !== 26) throw new Error('Expected 26 unique letters across 4 UK families');
for (const ch of 'abcdefghijklmnopqrstuvwxyz') {
  if (!LETTER_GUIDES[ch] || !LETTER_GUIDES[ch].precursive.length || !LETTER_GUIDES[ch].dfe.length || !LETTER_GUIDES[ch].patter) throw new Error('Incomplete letter guide: ' + ch);
}
const gIgh = buildGraphemeGuide('igh', 'precursive');
if (gIgh.letters.length !== 3 || gIgh.strokes.length < 4 || !gIgh.strokes[0].svgPath.startsWith('M ')) throw new Error('Invalid trigraph guide igh');
const gA = buildGraphemeGuide('a', 'precursive');
const goodTrace = evaluateTraceAttempt([gA.strokes[0].dense], gA);
if (!goodTrace.ok) throw new Error('Expected accurate trace to pass: ' + JSON.stringify(goodTrace));
const badTrace = evaluateTraceAttempt([[[90, 10], [90, 20], [90, 30], [90, 40]]], gA);
if (badTrace.ok) throw new Error('Expected off-track trace to fail');
if (!renderTripodGripSvg().includes('Dynamic Tripod Grip')) throw new Error('Missing Tripod Grip SVG');
const ae = new AudioEngine();
if (ae.voiceMode !== 'bf_emma' || ae.activeVoice() !== 'bf_emma') throw new Error('AudioEngine default mismatch');
ae.setVoiceMode('us_jenny'); if (ae.activeVoice() !== 'us_jenny') throw new Error('us_jenny mismatch');
ae.setVoiceMode('uk_human'); if (ae.activeVoice() !== 'uk_human' || ae._wordVoice('uk_human') !== 'bf_emma') throw new Error('uk_human mapping mismatch');
if (HUMAN_SLOTS.length !== 3 || ae._pickHumanSpeakerForMix('s') !== null) throw new Error('HUMAN_SLOTS default mismatch');
ae.customSpeakersByGpc.set('s', new Set(['mum'])); ae.setVoiceMode('bf_emma'); if (ae._pickHumanSpeakerForMix('s') !== null) throw new Error('Single voice must stay UK teacher');
ae.setVoiceMode('mix'); const mixPicks = new Set(Array.from({length: 40}, () => ae._pickHumanSpeakerForMix('s'))); if (!mixPicks.has(null) || !mixPicks.has('mum')) throw new Error('Auto-mix family rotation mismatch');
ae.setVoiceMode('mix'); if (!UK_VOICES.includes(ae.pickSessionVoice())) throw new Error('UK mix mismatch');
ae.setVoiceMode('mix_global'); if (!GLOBAL_VOICES.includes(ae.pickSessionVoice())) throw new Error('Global mix mismatch');
if (Object.keys(CUE_CONFIG).length < 41) throw new Error('Expected >=41 mouth cues, got ' + Object.keys(CUE_CONFIG).length);
for (const k of Object.keys(CUE_CONFIG)) { const r = renderMouthCue(k); if (!r.svg.includes('SAGITTAL VOCAL TRACT') || !r.svg.includes('FRONT LIP VIEW') || !r.title) throw new Error('Invalid mouth cue: ' + k); }
const items = Array.from({length: 12}, (_, i) => ({word: 'w' + i}));
const picks = []; let last = null;
for (let i = 0; i < 24; i++) { const x = s.pickNextItem(items, 'word', 'wordStats', last); picks.push(x.word); last = x.word; }
for (let i = 7; i < picks.length; i++) { if (picks.slice(i - 7, i).includes(picks[i])) throw new Error('Repeat in 7-item window'); }
s.recordWord('w0', true, { reactionMs: 1100 }); s.recordWord('w0', true, { reactionMs: 1200 }); s.recordWord('w0', true, { reactionMs: 1000 }); s.recordWord('w1', false);
const sum = s.getProgressSummary(items, [{id:'s'},{id:'a'}]);
if (sum.wordsMastered !== 1 || sum.wordsFluent !== 1 || sum.wordsNeedsPractice !== 1 || sum.masteredPct !== 8 || sum.accuracyPct !== 75) throw new Error('Bad summary pct: ' + JSON.stringify(sum));
// Verify +2 micro-spaced retest surfaces w1 automatically after 2 picks
const r1 = s.pickNextItem(items, 'word', 'wordStats', 'w1');
const r2 = s.pickNextItem(items, 'word', 'wordStats', r1.word);
if (r2.word !== 'w1') throw new Error('Expected +2 micro-retest of w1, got ' + r2.word);
s.repeatWordSoon('w2');
const pinned = s.pickNextItem(items, 'word', 'wordStats', 'w5');
if (pinned.word !== 'w2') throw new Error('repeatWordSoon failed');
s.resetWord('w0');
if (s.getWordStatus('w0').status !== 'unseen') throw new Error('resetWord failed');
s.resetScopeWords([{word: 'w1'}, {word: 'w2'}]);
if (s.getWordStatus('w1').seen !== 0 || s.getWordStatus('w2').seen !== 0) throw new Error('resetScopeWords failed');
// Verify dynamic week_only word scoping (learned <= week + >=1 target GPC, excluding Phase 4 clusters during Phase 2-3)
const wkOrder = ['p2_w1', 'p3_w5', 'p4_w3'];
const wkMeta = {
  p2_w1: { id: 'p2_w1', phase: 2, gpcs: ['s', 'a', 't', 'p'] },
  p3_w5: { id: 'p3_w5', phase: 3, gpcs: ['oo', 'ar', 'or', 'ur'] },
  p4_w3: { id: 'p4_w3', phase: 4, gpcs: [] },
};
if (!isWordInScope({ unlock_week: 'p3_w5', unlock_phase: 3, gpc_segments: ['p', 'oo', 't'] }, 'p3_w5', 'week_only', wkOrder, wkMeta)) throw new Error('Expected valid week_only word to match');
if (isWordInScope({ unlock_week: 'p4_w3', unlock_phase: 4, gpc_segments: ['s', 'p', 'oo', 't'] }, 'p3_w5', 'week_only', wkOrder, wkMeta)) throw new Error('Expected Phase 4 cluster word to be excluded from Phase 3 week_only');
if (isWordInScope({ unlock_week: 'p2_w1', unlock_phase: 2, gpc_segments: ['s', 'a', 't'] }, 'p3_w5', 'week_only', wkOrder, wkMeta)) throw new Error('Expected word without target week GPC to be excluded');
if (!isWordInScope({ unlock_week: 'p4_w3', unlock_phase: 4, gpc_segments: ['s', 'p', 'oo', 't'] }, 'p4_w3', 'week_only', wkOrder, wkMeta)) throw new Error('Expected Phase 4 week_only to match by unlock_week');
