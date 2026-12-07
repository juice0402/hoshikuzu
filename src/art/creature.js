// 生き物のドット絵（04 の 4・5）：DNA → 32×32 の色の役わりの配列
// 体型ごとに胴体を描き、発達度（0〜1）で器官の大きさを決める。0.15 未満の器官は描かない（退化）
// 体型ごとの描き方は creature-plans.js。ここは DNA・遺伝・動きの種類・検査
import { makeRng, clamp } from '../core/rng.js';
import { ROLE, makePalette } from './palette.js';
import { SIZE, GROUND, VISIBLE, PLANS, grid, put, finish } from './creature-plans.js';

export { SIZE, GROUND, VISIBLE };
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

// DNA・こま → { pixels: 32×32 の役わり, palette }。frame は 0〜FRAMES-1（それ以外はくり返し）
export function drawCreature(dna, frame = 0) {
  const f = (((Math.trunc(frame) || 0) % FRAMES) + FRAMES) % FRAMES;
  const plan = planOf(dna);
  const g = grid(plan === 'floater' ? SIZE - 1 : GROUND);
  const { eye, area } = PLANS[plan]({ g, dna, d: dims(dna), p: poseOf(MOTION_OF[plan], f) });
  pattern(g, dna, makeRng('creature-draw', dna.seed), area.map((v) => Math.round(v)));
  eyes(g, ...eye, dna);
  return { pixels: finish(g), palette: makePalette(dna) };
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
