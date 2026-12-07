/**
 * UK Reception Pre-Cursive Handwriting Engine (Unlocking Letters & Sounds + UK School Standards).
 *
 * Aligns with:
 *   1. Standard UK Reception pre-cursive script (lead-in "whoosh in" from baseline + "whoosh out" exit flick)
 *   2. DfE Reading Framework / Early Reception alternative (top-start + exit flick, toggleable)
 *   3. Classic 4 UK Movement Families (Curly Caterpillar, Long Ladder, One-Armed Robot, Zigzag Monster)
 *   4. Official Unlocking Letters & Sounds (ULS) verbal formation patters
 *   5. UK 4-Line Sky · Grass · Ground sizing guide (y: Sky=14, GrassTop=40, Baseline=74, Ground=94)
 */

export const LINE_Y = {
  sky: 14,
  grassTop: 40,
  baseline: 74,
  ground: 94,
};

export const HANDWRITING_FAMILIES = [
  {
    id: "curly",
    emoji: "🐛",
    name: "Curly Caterpillar",
    zhName: "卷毛毛虫家族（逆时针圆弧）",
    desc: "Start with an anti-clockwise curl like 'c' — never go clockwise!",
    zhTip: "全部用【逆时针】画弯！中文书写习惯容易把 o/a/d/g 画成顺时针或先画竖再画圈，这里要重点养成逆时针一笔画习惯。",
    letters: ["c", "a", "d", "o", "g", "q", "e", "s", "f"],
  },
  {
    id: "ladder",
    emoji: "🪜",
    name: "Long Ladder",
    zhName: "长梯子家族（由上至下直线）",
    desc: "Start high and go straight down to sit neatly on the grass baseline.",
    zhTip: "从上方垂直向下落到草地基线上再轻挑小尾巴（flick），注意 l/t 摸到蓝天，j/y 尾巴探入泥土。",
    letters: ["l", "i", "t", "u", "j", "y"],
  },
  {
    id: "robot",
    emoji: "🤖",
    name: "One-Armed Robot",
    zhName: "独臂机器人家族（下→原路反弹→拱桥）",
    desc: "Go straight down, bounce right back up the same line, and over!",
    zhTip: "关键节奏：先直下到基线，不要抬笔，原路弹上去再向右拱出小圆肩！避免把 b/p/h 拆成两笔。",
    letters: ["r", "n", "m", "h", "b", "p", "k"],
  },
  {
    id: "zigzag",
    emoji: "⚡",
    name: "Zigzag Monster",
    zhName: "闪电怪兽家族（斜线折角）",
    desc: "Crisp diagonal lines with sharp corners sitting cleanly in the grass.",
    zhTip: "清晰干脆的斜线与折角，全部稳稳坐在草地格（x-height）内，收尾轻挑出连接小钩。",
    letters: ["v", "w", "x", "z"],
  },
];

/**
 * Each stroke is a polyline of [x, y] points in a 0..100 x 0..100 cell:
 *   - Sky line (ascender): y = 14
 *   - Grass top (x-height): y = 40
 *   - Baseline: y = 74
 *   - Ground line (descender): y = 94
 *
 * Smooth Catmull-Rom interpolation renders crisp curves on both SVG and Canvas.
 * Two authentic UK stroke variants are stored for every letter:
 *   - precursive: UK Reception lead-in entry stroke from baseline + exit flick
 *   - dfe: Clean top-start / curl-start Reception letter + exit flick (zero lead-in)
 */
const RAW_LETTERS = {
  // ==================== 1. CURLY CATERPILLAR ====================
  c: {
    family: "curly",
    zone: "grass",
    patter: "Around the curl to sit on the line",
    prePatter: "Lead in gently from the line, curl up and back around to sit on the line",
    zhTip: "先从草地基线轻引入左外侧，再【逆时针】画弯坐稳在基线上。",
    dfe: [
      [[72, 46], [58, 40], [38, 44], [28, 57], [38, 70], [58, 74], [76, 68]],
    ],
    precursive: [
      [[14, 74], [24, 68], [30, 56], [40, 44], [58, 40], [72, 46], [58, 40], [38, 44], [28, 57], [38, 70], [58, 74], [82, 68]],
    ],
  },
  a: {
    family: "curly",
    zone: "grass",
    patter: "Around, up, down and flick",
    prePatter: "Lead in along the outer curl, back around like 'c', straight up, down and flick",
    zhTip: "像先写一个 c，封口后直下到基线再轻挑小钩——绝不要画圈后抬笔补竖线！",
    dfe: [
      [[66, 46], [52, 40], [34, 45], [27, 58], [35, 71], [52, 74], [66, 62], [68, 42], [68, 68], [74, 74], [86, 68]],
    ],
    precursive: [
      [[14, 74], [24, 68], [28, 56], [36, 45], [52, 40], [66, 46], [52, 40], [34, 45], [27, 58], [35, 71], [52, 74], [66, 62], [68, 42], [68, 68], [74, 74], [86, 68]],
    ],
  },
  d: {
    family: "curly",
    zone: "sky",
    patter: "Around, all the way up to the sky, down and flick",
    prePatter: "Lead in along the curl, around like 'c', all the way up to the sky, down and flick",
    zhTip: "核心防混淆（b vs d）：d 永远从【圆肚子】开始写，像写 c 一样绕圆再冲向蓝天！",
    dfe: [
      [[66, 46], [52, 40], [34, 45], [27, 58], [35, 71], [52, 74], [66, 62], [68, 40], [68, 14], [68, 42], [68, 68], [74, 74], [86, 68]],
    ],
    precursive: [
      [[14, 74], [24, 68], [28, 56], [36, 45], [52, 40], [66, 46], [52, 40], [34, 45], [27, 58], [35, 71], [52, 74], [66, 62], [68, 40], [68, 14], [68, 42], [68, 68], [74, 74], [86, 68]],
    ],
  },
  o: {
    family: "curly",
    zone: "grass",
    patter: "Around all the way and flick at the top",
    prePatter: "Lead in along the curl, around all the way, close the circle and flick across the top",
    zhTip: "逆时针绕整圈回到顶部后，在顶部向右轻挑小横钩（top join，注意看学校 PDF 的 o！）",
    dfe: [
      [[66, 46], [50, 40], [33, 46], [28, 58], [34, 70], [50, 74], [66, 68], [71, 56], [66, 45], [76, 44], [86, 42]],
    ],
    precursive: [
      [[14, 74], [24, 68], [28, 56], [35, 45], [50, 40], [66, 46], [50, 40], [33, 46], [28, 58], [34, 70], [50, 74], [66, 68], [71, 56], [66, 45], [76, 44], [86, 42]],
    ],
  },
  g: {
    family: "curly",
    zone: "ground",
    patter: "Around, up, all the way down underground and give it a tail",
    prePatter: "Lead in along the curl, around like 'c', up, straight down underground and curve a tail",
    zhTip: "先写逆时针 c，封口后直下穿过基线进入泥土区，向左弯出小尾巴。",
    dfe: [
      [[66, 46], [52, 40], [34, 45], [27, 58], [35, 70], [52, 73], [66, 62], [68, 42], [68, 74], [66, 88], [54, 94], [38, 91], [32, 85]],
    ],
    precursive: [
      [[14, 74], [24, 68], [28, 56], [36, 45], [52, 40], [66, 46], [52, 40], [34, 45], [27, 58], [35, 70], [52, 73], [66, 62], [68, 42], [68, 74], [66, 88], [54, 94], [38, 91], [32, 85]],
    ],
  },
  q: {
    family: "curly",
    zone: "ground",
    patter: "Around, up, all the way down underground and flick up",
    prePatter: "Lead in along the curl, around like 'c', up and straight down underground",
    zhTip: "与 g 相反！q 的尾巴往【右上方】轻挑小斜钩（准备连接小伙伴 u）。",
    dfe: [
      [[66, 46], [52, 40], [34, 45], [27, 58], [35, 70], [52, 73], [66, 62], [68, 42], [68, 74], [68, 93], [80, 82], [86, 76]],
    ],
    precursive: [
      [[14, 74], [24, 68], [28, 56], [36, 45], [52, 40], [66, 46], [52, 40], [34, 45], [27, 58], [35, 70], [52, 73], [66, 62], [68, 42], [68, 74], [68, 93], [80, 82], [86, 76]],
    ],
  },
  e: {
    family: "curly",
    zone: "grass",
    patter: "Across and over, curl around to sit on the line",
    prePatter: "Lead in diagonally up, loop over the top, curl down and flick",
    zhTip: "从草地中间斜上画小环再逆时针坐回基线，一笔连贯不抬笔。",
    dfe: [
      [[32, 57], [52, 56], [70, 52], [65, 42], [48, 40], [32, 48], [29, 61], [38, 72], [58, 74], [78, 67]],
    ],
    precursive: [
      [[16, 74], [34, 65], [56, 56], [70, 50], [64, 41], [47, 40], [33, 49], [31, 62], [41, 72], [60, 74], [84, 67]],
    ],
  },
  s: {
    family: "curly",
    zone: "grass",
    patter: "Up and over, slither around the other way",
    prePatter: "Lead in softly from the line, slither back left, curve right and sit on the line",
    zhTip: "像小蛇扭动：先向左弯上半身，再向右弯下半身坐稳在草地基线上。",
    dfe: [
      [[66, 45], [52, 40], [36, 45], [37, 54], [52, 58], [67, 63], [65, 72], [48, 74], [32, 70]],
    ],
    precursive: [
      [[16, 74], [28, 69], [35, 58], [38, 46], [52, 40], [66, 45], [52, 40], [37, 46], [39, 54], [54, 58], [67, 64], [64, 72], [48, 74], [34, 71], [62, 74], [84, 68]],
    ],
  },
  f: {
    family: "curly",
    zone: "sky_ground",
    patter: "Over from the sky, all the way down underground, lift and across",
    prePatter: "Lead in and loop up to the sky, straight down underground, loop back up to the line and flick",
    zhTip: "唯一同时碰蓝天又探泥土的“最高字母”！最后抬笔在草地顶线轻画一短横。",
    dfe: [
      [[68, 20], [58, 14], [46, 20], [45, 42], [45, 74], [43, 88], [33, 94], [24, 90]],
      [[28, 42], [48, 42], [68, 42]],
    ],
    precursive: [
      [[16, 74], [30, 56], [45, 34], [58, 16], [66, 18], [56, 14], [46, 22], [45, 48], [45, 76], [42, 90], [33, 94], [25, 89]],
      [[28, 42], [50, 42], [72, 42]],
    ],
  },

  // ==================== 2. LONG LADDER ====================
  l: {
    family: "ladder",
    zone: "sky",
    patter: "Start in the sky, straight down and flick",
    prePatter: "Lead in tall to the sky, straight down to the grass and flick",
    zhTip: "从蓝天垂直落到草地基线再挑小钩，保持笔直不歪斜。",
    dfe: [
      [[44, 14], [44, 44], [44, 69], [52, 74], [68, 68]],
    ],
    precursive: [
      [[18, 74], [32, 54], [44, 30], [46, 14], [44, 44], [44, 69], [52, 74], [72, 68]],
    ],
  },
  i: {
    family: "ladder",
    zone: "grass",
    patter: "Short down, flick, lift and give it a dot",
    prePatter: "Lead in to the grass top, straight down, flick, lift and dot",
    zhTip: "先写完短竖和小钩，最后才抬笔轻点一个小圆点（不要画成大泡泡）。",
    dfe: [
      [[45, 40], [45, 68], [53, 74], [69, 68]],
      [[45, 25], [46, 26]],
    ],
    precursive: [
      [[18, 74], [32, 62], [45, 40], [45, 68], [53, 74], [72, 68]],
      [[45, 25], [46, 26]],
    ],
  },
  t: {
    family: "ladder",
    zone: "sky",
    patter: "Down from near the sky and round, lift and across",
    prePatter: "Lead in high, straight down and flick, lift and cross at the grass line",
    zhTip: "t 是中等高字母（略低于 l/h），落地挑钩后再抬笔在草地顶线画横。",
    dfe: [
      [[46, 22], [46, 46], [46, 68], [54, 74], [70, 68]],
      [[30, 40], [48, 40], [66, 40]],
    ],
    precursive: [
      [[18, 74], [32, 56], [46, 22], [46, 50], [46, 68], [54, 74], [72, 68]],
      [[30, 40], [50, 40], [68, 40]],
    ],
  },
  u: {
    family: "ladder",
    zone: "grass",
    patter: "Down, round, up, down and flick",
    prePatter: "Lead in, down, under the smile, up, straight back down and flick",
    zhTip: "绕完微笑弧上去后，一定顺着右边原路直下到基线再挑小钩。",
    dfe: [
      [[30, 40], [30, 64], [38, 73], [54, 72], [66, 60], [68, 40], [68, 68], [75, 74], [86, 68]],
    ],
    precursive: [
      [[14, 74], [24, 60], [30, 40], [30, 64], [38, 73], [54, 72], [66, 60], [68, 40], [68, 68], [75, 74], [86, 68]],
    ],
  },
  j: {
    family: "ladder",
    zone: "ground",
    patter: "Down underground, curve a tail, lift and dot",
    prePatter: "Lead in, straight down underground, curve left tail, lift and dot",
    zhTip: "笔直穿过基线进入泥土区向左弯钩，最后抬笔在上方轻点一点。",
    dfe: [
      [[54, 40], [54, 74], [52, 88], [40, 94], [28, 89]],
      [[54, 25], [55, 26]],
    ],
    precursive: [
      [[24, 74], [40, 60], [54, 40], [54, 74], [52, 88], [40, 94], [28, 89]],
      [[54, 25], [55, 26]],
    ],
  },
  y: {
    family: "ladder",
    zone: "ground",
    patter: "Down, round, up, all the way down underground and give it a tail",
    prePatter: "Lead in, down, round like 'u', up, straight down underground and curve a tail",
    zhTip: "上半部分像 u 坐在草地上，右侧一笔直下探进泥土区向左弯尾。",
    dfe: [
      [[30, 40], [30, 62], [39, 73], [54, 72], [66, 58], [68, 40], [68, 74], [66, 88], [54, 94], [38, 91], [32, 85]],
    ],
    precursive: [
      [[14, 74], [24, 60], [30, 40], [30, 62], [39, 73], [54, 72], [66, 58], [68, 40], [68, 74], [66, 88], [54, 94], [38, 91], [32, 85]],
    ],
  },

  // ==================== 3. ONE-ARMED ROBOT ====================
  r: {
    family: "robot",
    zone: "grass",
    patter: "Down, bounce back up and over",
    prePatter: "Lead in, straight down to the grass, bounce right back up and over",
    zhTip: "下到基线不抬笔，原路弹上顶部再向右轻弯出一个小肩膀。",
    dfe: [
      [[36, 40], [36, 74], [36, 54], [44, 43], [58, 40], [72, 45]],
    ],
    precursive: [
      [[16, 74], [28, 60], [36, 40], [36, 74], [36, 54], [44, 43], [58, 40], [74, 45]],
    ],
  },
  n: {
    family: "robot",
    zone: "grass",
    patter: "Down, bounce up, over, down and flick",
    prePatter: "Lead in, straight down, bounce back up, over the bridge, down and flick",
    zhTip: "直下→原路弹上→向右跨出一座小桥→落地挑小钩，一气呵成。",
    dfe: [
      [[30, 40], [30, 74], [30, 52], [40, 41], [56, 41], [66, 52], [66, 69], [73, 74], [85, 68]],
    ],
    precursive: [
      [[14, 74], [23, 58], [30, 40], [30, 74], [30, 52], [40, 41], [56, 41], [66, 52], [66, 69], [73, 74], [85, 68]],
    ],
  },
  m: {
    family: "robot",
    zone: "grass",
    patter: "Down, bounce up, over, down, bounce up, over, down and flick",
    prePatter: "Lead in, down, bounce over bridge 1, down, bounce over bridge 2, down and flick",
    zhTip: "连续两座等宽小拱桥，中间竖线落到基线后再原路弹起，不要抬笔。",
    dfe: [
      [[22, 40], [22, 74], [22, 52], [31, 41], [42, 41], [49, 52], [49, 74], [49, 52], [58, 41], [69, 41], [76, 52], [76, 69], [82, 74], [91, 68]],
    ],
    precursive: [
      [[10, 74], [17, 58], [22, 40], [22, 74], [22, 52], [31, 41], [42, 41], [49, 52], [49, 74], [49, 52], [58, 41], [69, 41], [76, 52], [76, 69], [82, 74], [91, 68]],
    ],
  },
  h: {
    family: "robot",
    zone: "sky",
    patter: "Start in the sky, straight down, bounce up to the grass, over, down and flick",
    prePatter: "Lead in tall to the sky, straight down, bounce up to the grass, over, down and flick",
    zhTip: "从蓝天直落到基线，再原路弹回草地顶线向右拱桥落地挑钩。",
    dfe: [
      [[30, 14], [30, 44], [30, 74], [30, 52], [42, 41], [58, 41], [66, 52], [66, 69], [74, 74], [86, 68]],
    ],
    precursive: [
      [[14, 74], [24, 48], [30, 14], [30, 46], [30, 74], [30, 52], [42, 41], [58, 41], [66, 52], [66, 69], [74, 74], [86, 68]],
    ],
  },
  b: {
    family: "robot",
    zone: "sky",
    patter: "Start in the sky, straight down, bounce up and round to sit on the line",
    prePatter: "Lead in tall to the sky, straight down, bounce halfway up, round the belly and close",
    zhTip: "核心防混淆（b vs d）：b 永远从【蓝天竖棒】开始直下，再弹起画圆肚子！",
    dfe: [
      [[32, 14], [32, 44], [32, 74], [32, 54], [44, 41], [60, 43], [69, 56], [62, 70], [46, 74], [33, 68]],
    ],
    precursive: [
      [[14, 74], [24, 48], [32, 14], [32, 46], [32, 74], [32, 54], [44, 41], [60, 43], [69, 56], [62, 70], [46, 74], [33, 68], [56, 74], [82, 68]],
    ],
  },
  p: {
    family: "robot",
    zone: "ground",
    patter: "Down underground, bounce all the way up and round to the middle",
    prePatter: "Lead in, straight down underground, bounce back up to the grass, round the belly",
    zhTip: "直下探进泥土区，不抬笔原路弹回草地顶线向右画圆肚坐回基线。",
    dfe: [
      [[32, 40], [32, 74], [32, 94], [32, 74], [32, 52], [44, 41], [60, 43], [69, 56], [62, 70], [46, 74], [34, 68]],
    ],
    precursive: [
      [[14, 74], [24, 58], [32, 40], [32, 94], [32, 52], [44, 41], [60, 43], [69, 56], [62, 70], [46, 74], [34, 68]],
    ],
  },
  k: {
    family: "robot",
    zone: "sky",
    patter: "Start in the sky, down, bounce to the middle, loop and kick flick",
    prePatter: "Lead in tall to the sky, straight down, bounce up, curl a little loop, kick down and flick",
    zhTip: "英式 pre-cursive 的 k 有一笔小圆环再踢腿挑钩（看学校 Week 3 PDF 的 k！）。",
    dfe: [
      [[30, 14], [30, 44], [30, 74], [30, 56], [42, 42], [58, 41], [62, 50], [48, 57], [38, 57], [56, 65], [68, 74], [84, 68]],
    ],
    precursive: [
      [[14, 74], [24, 48], [30, 14], [30, 46], [30, 74], [30, 56], [42, 42], [58, 41], [62, 50], [48, 57], [38, 57], [56, 65], [68, 74], [84, 68]],
    ],
  },

  // ==================== 4. ZIGZAG MONSTER ====================
  v: {
    family: "zigzag",
    zone: "grass",
    patter: "Zig down to the grass, zag up and flick",
    prePatter: "Lead in, zig straight down to a sharp point, zag up and flick across",
    zhTip: "底部要写出清晰的尖角（不要圆成 u），收尾在顶部轻挑连接钩。",
    dfe: [
      [[28, 40], [48, 74], [68, 40], [82, 41]],
    ],
    precursive: [
      [[14, 74], [22, 58], [28, 40], [48, 74], [68, 40], [84, 41]],
    ],
  },
  w: {
    family: "zigzag",
    zone: "grass",
    patter: "Down, up, down, up and flick",
    prePatter: "Lead in, zig down, zag up, zig down, zag up and flick across",
    zhTip: "连续两个尖底 V 字，在草地格内等高对齐，顶部向右轻挑小钩。",
    dfe: [
      [[20, 40], [34, 74], [48, 46], [62, 74], [76, 40], [88, 41]],
    ],
    precursive: [
      [[10, 74], [16, 58], [22, 40], [35, 74], [48, 46], [61, 74], [75, 40], [88, 41]],
    ],
  },
  x: {
    family: "zigzag",
    zone: "grass",
    patter: "Diagonal across down-right, lift, diagonal across down-left",
    prePatter: "Lead in, slant down-right and flick, lift, slant down-left across the middle",
    zhTip: "两条干净的交叉斜线，在草地正中间相交。",
    dfe: [
      [[28, 40], [50, 57], [70, 74]],
      [[70, 40], [50, 57], [28, 74]],
    ],
    precursive: [
      [[14, 74], [24, 58], [30, 40], [50, 57], [68, 74], [82, 68]],
      [[70, 40], [50, 57], [28, 74]],
    ],
  },
  z: {
    family: "zigzag",
    zone: "grass",
    patter: "Straight across, diagonal down-left, straight across",
    prePatter: "Lead in, across the grass top, slant down-left, straight across and flick",
    zhTip: "上横、斜撇、下横稳坐草地基线，收尾轻挑出连接小钩。",
    dfe: [
      [[28, 40], [70, 40], [28, 74], [74, 74], [84, 69]],
    ],
    precursive: [
      [[14, 74], [24, 56], [30, 40], [70, 40], [28, 74], [74, 74], [86, 69]],
    ],
  },
};

export const LETTER_GUIDES = RAW_LETTERS;

export const FAMILY_MAP = Object.fromEntries(HANDWRITING_FAMILIES.map((f) => [f.id, f]));

/**
 * Convert polyline points to a smooth SVG cubic-Bezier path string using Catmull-Rom splines.
 */
export function pointsToSmoothSvgPath(pts) {
  if (!pts || !pts.length) return "";
  if (pts.length === 1) {
    const [x, y] = pts[0];
    return `M ${x.toFixed(1)} ${y.toFixed(1)} L ${(x + 0.5).toFixed(1)} ${(y + 0.5).toFixed(1)}`;
  }
  if (pts.length === 2) {
    return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} L ${pts[1][0].toFixed(1)} ${pts[1][1].toFixed(1)}`;
  }
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    // Detect sharp corner (>70 deg turn) so zigzags/bounces stay crisp instead of looping
    const v1x = p1[0] - p0[0], v1y = p1[1] - p0[1];
    const v2x = p2[0] - p1[0], v2y = p2[1] - p1[1];
    const v3x = p3[0] - p2[0], v3y = p3[1] - p2[1];
    const dot1 = v1x * v2x + v1y * v2y;
    const len1 = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
    const sharpStart = i > 0 && len1 > 0 && dot1 / len1 < 0.25;
    const dot2 = v2x * v3x + v2y * v3y;
    const len2 = Math.hypot(v2x, v2y) * Math.hypot(v3x, v3y);
    const sharpEnd = i < pts.length - 2 && len2 > 0 && dot2 / len2 < 0.25;

    const t1 = sharpStart ? 0 : 0.16;
    const t2 = sharpEnd ? 0 : 0.16;
    const cp1x = p1[0] + (p2[0] - p0[0]) * t1;
    const cp1y = p1[1] + (p2[1] - p0[1]) * t1;
    const cp2x = p2[0] - (p3[0] - p1[0]) * t2;
    const cp2y = p2[1] - (p3[1] - p1[1]) * t2;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

/**
 * Sample dense points along a polyline so animation and tracing evaluation are uniform.
 */
export function densifyPolyline(pts, step = 4) {
  if (!pts || pts.length === 0) return [];
  if (pts.length === 1) return [pts[0]];
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.ceil(dist / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
    }
  }
  return out;
}

/**
 * Compose single-letter or digraph/trigraph (e.g. "ai", "igh", "sh", "ch") guide strokes
 * in a unified coordinate space: width = 84 * (N - 1) + 100, height = 100.
 */
export function buildGraphemeGuide(grapheme, style = "precursive") {
  const letters = [...String(grapheme || "a").toLowerCase()].filter((ch) => LETTER_GUIDES[ch]);
  if (!letters.length) letters.push("a");
  const stride = 76;
  const viewWidth = 100 + (letters.length - 1) * stride;
  const strokes = [];
  const patters = [];
  const zhTips = [];
  const families = [];

  letters.forEach((ch, idx) => {
    const def = LETTER_GUIDES[ch];
    const offsetX = idx * stride;
    const rawList = style === "dfe" ? def.dfe : def.precursive;
    families.push(def.family);
    patters.push(
      letters.length > 1
        ? `${ch}: ${style === "dfe" ? def.patter : def.prePatter}`
        : (style === "dfe" ? def.patter : def.prePatter)
    );
    zhTips.push(letters.length > 1 ? `${ch}：${def.zhTip}` : def.zhTip);

    rawList.forEach((pts, sIdx) => {
      const shifted = pts.map(([x, y]) => [x + offsetX, y]);
      const dense = densifyPolyline(shifted, 3.5);
      // Compute initial direction angle for arrow indicator
      const p0 = shifted[0];
      const p1 = shifted[Math.min(1, shifted.length - 1)];
      const angleDeg = (Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180) / Math.PI;
      strokes.push({
        letter: ch,
        strokeIndex: strokes.length + 1,
        isDot: shifted.length <= 2 && Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 4,
        points: shifted,
        dense,
        svgPath: pointsToSmoothSvgPath(shifted),
        start: p0,
        end: shifted[shifted.length - 1],
        angleDeg,
        subIdx: sIdx,
      });
    });
  });

  return {
    grapheme: letters.join(""),
    letters,
    style,
    viewWidth,
    viewHeight: 100,
    strokes,
    patter: patters.join("  →  "),
    zhTip: zhTips.join(" "),
    primaryFamily: families[0],
    isCombo: letters.length > 1,
  };
}

/**
 * Evaluate child's traced strokes (in normalized guide coordinates) against the target guide.
 * Uses generous Reception-friendly tolerances so 4-5 year olds feel encouraged while learning
 * correct starting points and full letter completion.
 */
export function evaluateTraceAttempt(userStrokes, guide) {
  const flatUser = userStrokes.flat();
  if (flatUser.length < 4) {
    return {
      ok: false,
      startedAtDot: false,
      coveragePct: 0,
      message: "Trace the letter with your finger or pencil!",
    };
  }
  const firstPt = userStrokes[0]?.[0];
  const startTarget = guide.strokes[0]?.start || [50, 50];
  const startDist = firstPt ? Math.hypot(firstPt[0] - startTarget[0], firstPt[1] - startTarget[1]) : 999;
  const startedAtDot = startDist <= 22;

  const checkpoints = guide.strokes.flatMap((s) => s.dense);
  let hit = 0;
  const radius = 15;
  for (const [gx, gy] of checkpoints) {
    let matched = false;
    for (let i = 0; i < flatUser.length; i += 2) {
      const [ux, uy] = flatUser[i];
      if (Math.hypot(ux - gx, uy - gy) <= radius) {
        matched = true;
        break;
      }
    }
    if (matched) hit += 1;
  }
  const coveragePct = checkpoints.length ? Math.round((hit / checkpoints.length) * 100) : 0;

  if (startedAtDot && coveragePct >= 62) {
    return {
      ok: true,
      startedAtDot,
      coveragePct,
      message: `⭐ Lovely UK pre-cursive! (${coveragePct}% on track)`,
    };
  }
  if (!startedAtDot && coveragePct >= 55) {
    return {
      ok: false,
      startedAtDot,
      coveragePct,
      message: "🟢 Good shape! Next time, start right on the green dot ①.",
    };
  }
  return {
    ok: false,
    startedAtDot,
    coveragePct,
    message: startedAtDot
      ? "✨ Great start at ①! Keep following the track all the way to the flick."
      : "🟢 Start on the green dot ① and follow the arrow!",
  };
}

/**
 * Render an inline SVG showing the Dynamic Tripod Pencil Grip ("Pinch & Rest / Froggy Legs")
 * taught in top UK primary schools.
 */
export function renderTripodGripSvg() {
  return `
  <svg viewBox="0 0 280 120" width="280" height="120" role="img" aria-label="Dynamic Tripod Pencil Grip">
    <rect x="2" y="2" width="276" height="116" rx="16" fill="#FFFDF7" stroke="#E5DEC9" stroke-width="2"/>
    <!-- Paper tilt hint -->
    <line x1="20" y1="102" x2="260" y2="96" stroke="#CBD5E1" stroke-width="2" stroke-dasharray="5 4"/>
    <!-- Pencil shaft angled ~45deg -->
    <g transform="translate(86,88) rotate(-38)">
      <rect x="0" y="-7" width="128" height="14" rx="4" fill="#FBBF24" stroke="#B45309" stroke-width="2"/>
      <polygon points="0,-7 -20,0 0,7" fill="#FDE68A" stroke="#B45309" stroke-width="2"/>
      <polygon points="-14,-2.5 -20,0 -14,2.5" fill="#1E293B"/>
      <rect x="122" y="-7" width="14" height="14" rx="3" fill="#FDA4AF" stroke="#BE123C" stroke-width="1.5"/>
    </g>
    <!-- Thumb & Index Pinch ("Froggy Legs") -->
    <circle cx="96" cy="70" r="11" fill="#FDBA74" stroke="#C2410C" stroke-width="2"/>
    <text x="96" y="74" text-anchor="middle" font-size="10" font-weight="800" fill="#7C2D12">1</text>
    <circle cx="114" cy="54" r="11" fill="#FED7AA" stroke="#C2410C" stroke-width="2"/>
    <text x="114" y="58" text-anchor="middle" font-size="10" font-weight="800" fill="#7C2D12">2</text>
    <!-- Middle finger pillow -->
    <circle cx="116" cy="80" r="10" fill="#E0F2FE" stroke="#0369A1" stroke-width="2"/>
    <text x="116" y="84" text-anchor="middle" font-size="10" font-weight="800" fill="#0C4A6E">3</text>
    <!-- Labels -->
    <text x="148" y="26" font-size="11" font-weight="800" fill="#1E293B">Dynamic Tripod Grip</text>
    <text x="148" y="44" font-size="9.5" font-weight="700" fill="#475569">① Thumb + ② Index: Pinch</text>
    <text x="148" y="60" font-size="9.5" font-weight="700" fill="#0369A1">③ Middle finger: Pillow rest</text>
    <text x="148" y="78" font-size="9.5" font-weight="700" fill="#64748B">4th &amp; 5th tucked softly in</text>
    <text x="148" y="96" font-size="9" font-weight="700" fill="#0F766E">Tilt paper 20–30° · BBC posture</text>
  </svg>`;
}

export const UK_HANDWRITING_COACH_TIPS = [
  {
    icon: "🪑",
    title: "BBC Posture (Bottom Back in Chair)",
    zh: "坐姿口诀 BBC：屁股贴紧椅背（Bottom Back in Chair），双脚平放踩实，非写字手轻轻按稳纸张，纸张微斜 20–30°。",
  },
  {
    icon: "🤏",
    title: "Pinch & Rest (Tripod Grip)",
    zh: "三指动态握笔法：大拇指和食指像小青蛙一样轻捏笔杆（①②），中指在下方当小枕头托住笔（③），无名指和小指轻蜷在掌心。切忌攥拳或食指压弯。",
  },
  {
    icon: "☁️",
    title: "Sky · Grass · Ground Sizing",
    zh: "英国名校四线三格法：草地格放字母主体（a, c, e, m, n, o...），高个子摸蓝天（b, d, h, k, l, t），尾巴探泥土（g, j, p, q, y），f 上天又入地。",
  },
  {
    icon: "🇨🇳",
    title: "Mandarin Stroke-Order Trap Alert",
    zh: "中文母语关键防错：汉字习惯“先左后右、顺时针封口”，但英语 Curly Caterpillar 家族（c, a, d, o, g, q）必须【逆时针】起笔一笔画完，绝不拆成竖+圈！",
  },
  {
    icon: "🫧",
    title: "Multi-Sensory Before Pencil (UK Reception Method)",
    zh: "上纸写之前，先用「Whoosh in（从基线引入）→ Rock back（逆时针回弯）→ Whoosh out（轻挑出尾）」口诀空中大动作写（Sky-writing），再写到 iPad 或四线格纸上；一笔写完最后再点 i/j、横 t（仅 x 抬笔交叉）；字母组合先并排写稳，熟练后再尝试连笔。",
  },
];
