// 生き物のドット絵（04 の 4・5）：DNA → 32×32 の色の役わりの配列
// 体型ごとに胴体を描き、発達度（0〜1）で器官の大きさを決める。0.15 未満の器官は描かない（退化）
// 体型ごとの描き方は creature-plans.js。ここは DNA・遺伝・動きの種類・検査
import { makeRng, clamp } from '../core/rng.js';
import { ROLE, makePalette, hsl as hsl0 } from './palette.js';
import { SIZE, GROUND, VISIBLE, PLANS, grid, put, poly, finish } from './creature-plans.js';

export { SIZE, GROUND, VISIBLE };
// なくてよいキー（シミュレーションがつける）：leaf 光合成 0〜1・warn 警告色（毒×目立ちやすさ）0〜1。ないときは前と同じ絵
export const LEAF_MIN = 0.35, MEMBRANE_MIN = 0.6, WARN_MIN = 0.35;
export const C_ROLE = { LEAF: 8, LEAF_L: 9 }; // 葉／葉の明るい面（leaf のときだけ palette に入る）
export const BODY_PLANS = ['biped', 'quad', 'blob', 'floater', 'plantoid', 'crystal'];
export const PATTERNS = ['none', 'spots', 'stripe'];
export const HEAD_SHAPES = ['round', 'long', 'flat', 'crest'];
const ORGANS = ['armDev', 'legDev', 'eyeDev', 'wingDev', 'tailDev', 'tentacleDev', 'finDev', 'hornDev'];
const LEGLESS = ['blob', 'floater', 'plantoid', 'crystal']; // 脚のかわりに 這う・浮く・根・台座
// 新しく足したキー（古い DNA にはない）のふだんの値
const NEW_KEYS = { finDev: 0, hornDev: 0, headShape: 'round', armCount: 2 };

// ---- 動き（体型ごとに共通のモーション。同じ DNA・同じこまなら同じ絵） ----
export const FRAMES = 4;
export const MOTIONS = ['walk', 'crawl', 'float', 'sway', 'pulse'];
const MOTION_OF = { biped: 'walk', quad: 'walk', blob: 'crawl', floater: 'float', plantoid: 'sway', crystal: 'pulse' };
const planOf = (dna) => (PLANS[dna?.bodyPlan] ? dna.bodyPlan : 'floater');
export function motionOf(dna) { return MOTION_OF[planOf(dna)]; }
export function isGrounded(dna) { return planOf(dna) !== 'floater'; }

// こま（0〜3）→ 動きの量。こま 0 は止まった姿
function poseOf(motion, f) {
  const w = [0, 1, 0, -1][f];
  return {
    bob: motion === 'walk' ? -Math.abs(w) : motion === 'float' ? -w : 0, // 上下（walk は足を出すこまで 1 上がる）
    step: motion === 'walk' ? w : 0, // どちらの足を出すか
    squash: motion === 'crawl' ? w : 0, // 1 つぶれる / -1 のびる
    sway: motion === 'float' ? w : 0, flap: motion === 'float' ? w : 0, // 触手の先・翼
    lean: motion === 'sway' ? w : 0, // 茎の上だけ左右へ
    glow: motion === 'pulse' ? [1, 2, 1, 0][f] : 1, // 芯の光
  };
}

// 1から作る（祖先）
export function randomDNA(seed) {
  const r = makeRng('creature-dna', seed);
  const bodyPlan = r.pick(BODY_PLANS);
  const dev = () => Math.round(r.next() * 100) / 100;
  const hue = r.int(0, 359);
  const dna = {
    v: 1,
    seed: String(seed),
    parentIds: [],
    bodyPlan,
    bodyW: dev(), bodyH: dev(), headSize: dev(),
    eyeCount: r.int(1, 3),
    armDev: dev(), legDev: LEGLESS.includes(bodyPlan) ? 0 : Math.max(0.3, dev()),
    eyeDev: Math.max(0.2, dev()), wingDev: r.chance(0.35) ? dev() : 0,
    tailDev: dev(), tentacleDev: r.chance(0.3) ? dev() : 0,
    pattern: r.pick(PATTERNS),
    hue, sat: r.int(30, 75), light: r.int(40, 60), accentHue: (hue + r.int(90, 210)) % 360,
    finDev: r.chance(0.3) ? dev() : 0, hornDev: r.chance(0.35) ? dev() : 0,
    headShape: r.pick(HEAD_SHAPES),
  };
  dna.armCount = dna.armDev > 0.6 && r.chance(0.5) ? 4 : 2; // 多腕は腕がよく育った子だけ
  return dna;
}

// 親から子へ（03 の 5）：多くはそのまま、少しのキーだけ変える。全身を作り直さない
export function mutate(parent, childKey, rate = 1) {
  const r = makeRng('creature-mutate', parent.seed, childKey);
  const c = { ...NEW_KEYS, ...parent, seed: `${parent.seed}.${childKey}`, parentIds: [parent.seed] };
  const n = r.int(1, 2 + Math.round(rate));
  for (let i = 0; i < n; i++) {
    const k = r.pick([...ORGANS, 'bodyW', 'bodyH', 'headSize', 'hue', 'eyeCount', 'pattern', 'bodyPlan', 'headShape', 'armCount']);
    if (k === 'hue') c.hue = (c.hue + r.int(-18, 18) + 360) % 360;
    else if (k === 'eyeCount') c.eyeCount = clamp(c.eyeCount + (r.chance(0.5) ? 1 : -1), 1, 3);
    else if (k === 'pattern') { if (r.chance(0.3)) c.pattern = r.pick(PATTERNS); }
    else if (k === 'bodyPlan') { if (r.chance(0.05)) c.bodyPlan = r.pick(BODY_PLANS); }
    else if (k === 'headShape') { if (r.chance(0.3)) c.headShape = r.pick(HEAD_SHAPES); }
    else if (k === 'armCount') c.armCount = c.armCount === 4 ? (r.chance(0.5) ? 2 : 4) : c.armDev > 0.5 && r.chance(0.5) ? 4 : 2;
    else c[k] = Math.round(clamp(c[k] + r.range(-0.25, 0.25), 0, 1) * 100) / 100;
  }
  if (LEGLESS.includes(c.bodyPlan)) c.legDev = 0;
  else if (c.bodyPlan !== parent.bodyPlan && c.legDev < VISIBLE) c.legDev = 0.3; // 脚のない体型から歩く体型へ：脚が生える
  return c;
}

// DNA → 器官の大きさ（ピクセル）。0 は描かない
function dims(dna) {
  const dev = (k, a, b) => ((dna[k] ?? 0) >= VISIBLE ? Math.round(a + dna[k] * b) : 0);
  const shape = HEAD_SHAPES.includes(dna.headShape) ? dna.headShape : 'round';
  const arm = dev('armDev', 2, 5);
  return {
    bw: 4 + dna.bodyW * 4, bh: 4 + dna.bodyH * 4, hr: 2 + dna.headSize * 3,
    legLen: dev('legDev', 2, 5), arm, arms4: arm > 0 && dna.armCount === 4,
    tail: dev('tailDev', 2, 6), wing: dev('wingDev', 3, 6), tent: dev('tentacleDev', 2, 6),
    fin: dev('finDev', 2, 4), horn: dev('hornDev', 1, 4),
    shape, crest: shape === 'crest' ? 3 + Math.round(dna.headSize) : 0,
  };
}

function eyes(g, cx, cy, r, dna) {
  if (dna.eyeDev < VISIBLE) return;
  const n = dna.eyeCount, gap = Math.max(2, Math.round(r * 0.9));
  for (let i = 0; i < n; i++) {
    const ex = cx + (i - (n - 1) / 2) * gap, ey = cy - (n === 3 && i === 1 ? 1 : 0);
    put(g, ex, ey, ROLE.EYE);
    if (dna.eyeDev > 0.6) put(g, ex, ey + 1, ROLE.EYE);
  }
}

function pattern(g, dna, r, area) {
  if (dna.pattern === 'none') return;
  const [x0, y0, x1, y1] = area;
  if (dna.pattern === 'stripe') {
    for (let y = y0 + 1; y <= y1; y += 3) for (let x = x0; x <= x1; x++) if (g[y]?.[x] === ROLE.MAIN) g[y][x] = ROLE.ACCENT;
  } else {
    for (let i = 0; i < 5; i++) {
      const x = r.int(x0, x1), y = r.int(y0, y1);
      if (g[y]?.[x] === ROLE.MAIN) g[y][x] = ROLE.ACCENT;
    }
  }
}

// ---- 光合成（leaf）：背中や頭から葉が2〜5枚（強いほど多く大きく）。0.6 からは体の表面に光る膜 ----
const sdiff = (a, b) => ((((a - b) % 360) + 540) % 360) - 180; // a は b から何度ずれているか（-180〜180）
const hsl = (h, s, l) => hsl0(h, clamp(s, 0, 100), clamp(l, 0, 100));
// 葉1枚：根もと→先。軸の左上がわ（光が当たる面）が lit
function leafPts(ax, ay, deg, len) {
  const a = (deg * Math.PI) / 180, tx = ax + Math.cos(a) * len, ty = ay + Math.sin(a) * len;
  const w = len >= 5 ? 1.6 : 1.1, mx = (ax + tx) / 2, my = (ay + ty) / 2;
  let px = -Math.sin(a) * w, py = Math.cos(a) * w;
  if (px + py > 0) { px = -px; py = -py; }
  return { base: [ax, ay], tip: [tx, ty], lit: [mx + px, my + py], dim: [mx - px, my - py] };
}
const leafFits = (l) => [l.base, l.tip, l.lit, l.dim].every(([x, y]) => Math.floor(x) >= 1 && Math.ceil(x) <= SIZE - 2 && Math.floor(y) >= 1);
function leafPoly(t, l) { poly(t, [l.base, l.dim, l.tip], C_ROLE.LEAF); poly(t, [l.base, l.lit, l.tip], C_ROLE.LEAF_L); }
// 葉の長さ：4こまぜんぶで枠に入る長さ（こまで長さが変わらない）。体や翼にかくれて見えない葉は、入るかぎり長くする
function leafLens(dna, plan, d, leaf) {
  const k = (leaf - LEAF_MIN) / (1 - LEAF_MIN), len0 = 3 + Math.round(k * 4), shots = [];
  for (let f = 0; f < FRAMES; f++) { const g = grid(plan === 'floater' ? SIZE - 1 : GROUND); shots.push({ g, ...PLANS[plan]({ g, dna, d, p: poseOf(MOTION_OF[plan], f) }) }); }
  const ok = (i, n) => shots.every((s) => leafFits(leafPts(...s.sprout[i], n)));
  const seen = (i, n) => Math.min(...shots.map(({ g, sprout }) => {
    const t = grid(g.floor); let c = 0;
    leafPoly(t, leafPts(...sprout[i], n));
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (t[y][x] && !g[y][x]) c++;
    return c;
  }));
  return Array.from({ length: 2 + Math.round(k * 3) }, (_, i) => {
    let n = len0;
    while (n >= 2 && !ok(i, n)) n--;
    while (n >= 2 && n < len0 + 5 && seen(i, n) < 3 && ok(i, n + 1)) n++;
    return n;
  });
}
// 体のうしろから生える（あいている所にだけ描く＝根もとは体にかくれる）
function leaves(g, sprout, lens) {
  const t = grid(g.floor);
  lens.forEach((n, i) => { if (n >= 2) leafPoly(t, leafPts(...sprout[i], n)); });
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (t[y][x] && !g[y][x]) g[y][x] = t[y][x];
}
// 光る膜：体の上のほうに GLOW の点。こまごとに1つずつ消えて、ちらちら光る（場所は体に対して同じ）
function membrane(g, dna, area, f, leaf) {
  const r = makeRng('creature-leaf', dna.seed), n = 3 + Math.round(((leaf - MEMBRANE_MIN) / (1 - MEMBRANE_MIN)) * 3);
  const [x0, y0, x1, y1] = area;
  for (let i = 0; i < n; i++) {
    const x = Math.round(x0 + r.range(0.15, 0.85) * (x1 - x0)), y = Math.round(y0 + r.range(0.1, 0.6) * (y1 - y0));
    if ((i + f) % 4 === 3) continue;
    if (g[y]?.[x] === ROLE.MAIN && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => g[y + dy]?.[x + dx])) g[y][x] = ROLE.GLOW;
  }
}
// 葉の色：緑を、体の色のほうへ少しだけ寄せる。体も緑なら葉を暗くして見分ける
function leafPalette(pal, dna) {
  const lh = 105 + clamp(sdiff(dna.hue, 105) * 0.3, -35, 35), dk = Math.abs(sdiff(dna.hue, lh)) < 40 ? 8 : 0;
  pal[C_ROLE.LEAF] = hsl(lh, 55, 36 - dk); pal[C_ROLE.LEAF_L] = hsl(lh - 8, 62, 54 - dk);
}

// ---- 警告色（warn）：あざやかに。体が赤〜黄なら差し色は黒に近く、ほかの色なら差し色はあざやかな赤・黄（反対の色を寄せる） ----
const pullWarm = (h) => { const t = Math.abs(sdiff(h, 0)) < Math.abs(sdiff(h, 50)) ? 0 : 50; return (h + sdiff(t, h) * 0.6 + 360) % 360; };
const luma = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
function warnPalette(pal, dna, k) {
  const h = dna.hue, warm = Math.abs(sdiff(h, 35)) <= 45, s = Math.round(88 + k * 12), ah = pullWarm((h + 180) % 360);
  let l = warm ? Math.round(50 + k * 5) : Math.round(42 - k * 8), al = warm ? Math.round(17 - k * 7) : Math.round(55 + k * 7);
  const acc = () => (warm ? hsl(h + 180, 30, al) : hsl(ah, 100, al));
  // 体と差し色の明るさの差が足りないとき（水色と赤など）は、体を暗く／明るく・差し色を逆へ
  for (let i = 0; i < 16 && Math.abs(luma(hsl(h, s, l)) - luma(acc())) < 55 + 25 * k; i++) {
    if (warm) { l = Math.min(66, l + 1); al = Math.max(5, al - 1); } else { l = Math.max(20, l - 2); al = Math.min(80, al + 2); }
  }
  pal[ROLE.SHADOW] = hsl(h + 8, s, Math.max(10, l - 15)); pal[ROLE.MAIN] = hsl(h, s, l); pal[ROLE.LIGHT] = hsl(h - 8, s, Math.min(85, l + 15));
  pal[ROLE.ACCENT] = acc(); pal[ROLE.OUTLINE] = hsl(h, 50, Math.min(9, Math.max(5, l - 14)));
}
// 模様：none でも出す。強いほど太いしま・大きい点（四足は縦じま）
function warnPattern(g, dna, area, k) {
  const r = makeRng('creature-warn', dna.seed), kind = dna.pattern === 'none' ? (r.chance(0.5) ? 'stripe' : 'spots') : dna.pattern;
  const [x0, y0, x1, y1] = area, paint = (x, y) => { if (g[y]?.[x] === ROLE.MAIN) g[y][x] = ROLE.ACCENT; };
  if (kind === 'stripe') {
    const t = k >= 0.5 ? 2 : 1, side = planOf(dna) === 'quad';
    for (let a = (side ? x0 : y0) + 1; a <= (side ? x1 : y1); a += t + 2)
      for (let b = a; b < a + t; b++) for (let c = side ? y0 : x0; c <= (side ? y1 : x1); c++) side ? paint(b, c) : paint(c, b);
  } else {
    for (let i = 0, n = 5 + Math.round(k * 5); i < n; i++) {
      const x = r.int(x0, x1), y = r.int(y0, y1);
      paint(x, y);
      if (k >= 0.5) { paint(x + 1, y); paint(x, y + 1); paint(x + 1, y + 1); }
    }
  }
}

// DNA・こま → { pixels: 32×32 の役わり, palette }。frame は 0〜FRAMES-1（それ以外はくり返し）
// dna.leaf・dna.warn（なくてよい）で葉・光る膜・警告色。大きさ・足もと・目の場所は変えない
export function drawCreature(dna, frame = 0) {
  const f = (((Math.trunc(frame) || 0) % FRAMES) + FRAMES) % FRAMES;
  const plan = planOf(dna), d = dims(dna), leaf = dna.leaf ?? 0, warn = dna.warn ?? 0;
  const g = grid(plan === 'floater' ? SIZE - 1 : GROUND);
  const { eye, area, sprout } = PLANS[plan]({ g, dna, d, p: poseOf(MOTION_OF[plan], f) });
  const box = area.map((v) => Math.round(v)), wk = (warn - WARN_MIN) / (1 - WARN_MIN);
  if (leaf >= LEAF_MIN) leaves(g, sprout, leafLens(dna, plan, d, leaf));
  if (warn >= WARN_MIN) warnPattern(g, dna, box, wk);
  else pattern(g, dna, makeRng('creature-draw', dna.seed), box);
  if (leaf >= MEMBRANE_MIN) membrane(g, dna, box, f, leaf);
  eyes(g, ...eye, dna);
  const palette = makePalette(dna);
  if (warn >= WARN_MIN) warnPalette(palette, dna, wk);
  if (leaf >= LEAF_MIN) leafPalette(palette, dna);
  return { pixels: finish(g), palette };
}

// 検査（04 の 10）：中身があるか・ばらばらの島がないか・枠で切れていないか
// bottom は輪郭こみのいちばん下の行、feet は輪郭をのぞいた足もとの行（接地する体型は GROUND）
export function inspect(pixels) {
  const filled = [];
  let clipped = false, feet = -1;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const v = pixels[y][x];
    if (!v) continue;
    filled.push([x, y]);
    if (v !== ROLE.OUTLINE) { feet = Math.max(feet, y); if (x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1) clipped = true; }
  }
  if (!filled.length) return { ok: false, islands: 0, filled: 0, bottom: -1, feet: -1, clipped: false };
  const seen = new Set(), key = (x, y) => y * SIZE + x;
  let islands = 0;
  for (const [sx, sy] of filled) {
    if (seen.has(key(sx, sy))) continue;
    islands++;
    const st = [[sx, sy]]; seen.add(key(sx, sy));
    while (st.length) {
      const [x, y] = st.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < SIZE && yy < SIZE && pixels[yy][xx] && !seen.has(key(xx, yy))) { seen.add(key(xx, yy)); st.push([xx, yy]); }
      }
    }
  }
  const bottom = Math.max(...filled.map(([, y]) => y));
  return { ok: islands === 1 && !clipped, islands, filled: filled.length, bottom, feet, clipped };
}
