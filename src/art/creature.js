// 生き物のドット絵（04 の 4・5）：DNA → 32×32 の色の役わりの配列
// 体型ごとに胴体を描き、発達度（0〜1）で器官の大きさを決める。0.15 未満の器官は描かない（退化）
// 体型ごとの描き方は creature-plans.js。ここは DNA・遺伝・動きの種類・検査
import { makeRng, clamp } from '../core/rng.js';
import { ROLE, makePalette, hsl as hsl0 } from './palette.js';
import { SIZE, GROUND, VISIBLE, PLANS as PLANS1, grid, put, line, ellipse, poly, finish, spread, rim } from './creature-plans.js';
import { PLANS2, frogOf, butterflyOf } from './creature-plans2.js';
import { PLANS3 } from './creature-plans3.js';
import { plateX, lampX, headsX } from './creature-parts2.js';
import { PART20_KEYS, look20Of, DRAW20, oneEye, pattern20, palette20, LOOK20 } from './creature-parts3.js';
const PLANS = { ...PLANS1, ...PLANS2, ...PLANS3 }; // ルール版14：体型 その2（creature-plans2.js）・ルール版21：その3（creature-plans3.js）
export { frogOf, butterflyOf };

export { SIZE, GROUND, VISIBLE };
// なくてよいキー（シミュレーションがつける）：leaf 光合成 0〜1・warn 警告色（毒×目立ちやすさ）0〜1・parts 体の部品。ないときは前と同じ絵
export const LEAF_MIN = 0.35, MEMBRANE_MIN = 0.6, WARN_MIN = 0.35;
// 葉／葉の明るい面（leaf のときだけ palette に入る）・甲羅／奥の差し色（parts のときだけ palette に入る）
export const C_ROLE = { LEAF: 8, LEAF_L: 9, SHELL: 10, ACC_D: 11 };
export const BODY_PLANS = ['biped', 'quad', 'blob', 'floater', 'plantoid', 'crystal']; // 1から作る時（randomDNA）の体型
export const NEW_PLANS = ['serpent', 'avian', 'fish', 'insect', 'theropod', 'hopper', 'digger', 'bat', 'fluff']; // 進化でだけ出る体型：ルール版13 ヘビ・鳥・魚／ルール版14 虫・恐竜の二足・はねる子・もぐる子・コウモリ・けだま
export const ALL_PLANS = [...BODY_PLANS, ...NEW_PLANS];
// ルール版21：体型 その3（見た目だけ）。dna.form21 が もとの体型（bodyPlan）に合う時だけ その絵で描く。しくみの体は もとの体型のまま（plainDna で のぞく）
export const FORM_BASE = { jelly: ['floater'], snail: ['blob'], myriapod: ['serpent', 'insect', 'quad'], starfish: ['blob'], octopus: ['blob'], turtle: ['quad', 'fish'], hermit: ['blob', 'insect'] };
export const FORMS = Object.keys(FORM_BASE);
export const formOf = (dna) => (dna && FORM_BASE[dna.form21]?.includes(dna.bodyPlan) ? dna.form21 : null);
const OWN_SHELL = ['snail', 'turtle', 'hermit', 'starfish']; // 殻を体型が描く（部位の殻は大きさ d.shellS で）
export const PATTERNS = ['none', 'spots', 'stripe'];
export const HEAD_SHAPES = ['round', 'long', 'flat', 'crest'];
const ORGANS = ['armDev', 'legDev', 'eyeDev', 'wingDev', 'tailDev', 'tentacleDev', 'finDev', 'hornDev'];
const LEGLESS = ['blob', 'floater', 'plantoid', 'crystal', 'serpent', 'fish']; // 脚のかわりに 這う・浮く・根・台座・くねる・泳ぐ
// 新しく足したキー（古い DNA にはない）のふだんの値
const NEW_KEYS = { finDev: 0, hornDev: 0, headShape: 'round', armCount: 2 };

// ---- 動き（体型ごとに共通のモーション。同じ DNA・同じこまなら同じ絵） ----
export const FRAMES = 4;
export const MOTIONS = ['walk', 'crawl', 'float', 'sway', 'pulse', 'swim', 'slither', 'flap', 'hop', 'hide']; // hop：ルール版14 はねる子・hide：ルール版21 殻に かくれる（窓の得意技）
const MOTION_OF = { biped: 'walk', quad: 'walk', blob: 'crawl', floater: 'float', plantoid: 'sway', crystal: 'pulse', serpent: 'slither', avian: 'walk', fish: 'swim',
  insect: 'walk', theropod: 'walk', hopper: 'hop', digger: 'walk', bat: 'walk', fluff: 'crawl',
  jelly: 'float', snail: 'crawl', myriapod: 'walk', starfish: 'crawl', octopus: 'crawl', turtle: 'walk', hermit: 'walk' }; // ルール版21
const baseOf = (dna) => (PLANS[dna?.bodyPlan] && !FORM_BASE[dna.bodyPlan] ? dna.bodyPlan : 'floater');
const planOf = (dna) => formOf(dna) || baseOf(dna);
export function motionOf(dna) { return MOTION_OF[planOf(dna)]; }
export function isGrounded(dna) { return baseOf(dna) !== 'floater'; } // ルール版21：クラゲは 浮く体（もとの体型）のまま

// こま（0〜3）→ 動きの量。こま 0 は止まった姿
function poseOf(motion, f) {
  const w = [0, 1, 0, -1][f];
  // 12/10 泳ぐ（窓の水の中・drawCreature の motion）：脚と腕で水をかく・ヒレ・触手・尾をふる。体は上下しない（水面の高さは窓が決める）
  if (motion === 'swim') return { bob: 0, step: w, squash: 0, sway: w, flap: w, lean: 0, glow: 1, swim: w, ph: f };
  // ルール版13：くねる（ヘビ・波がうしろへ流れる）・はばたく（鳥が空を飛ぶ時：脚をたたむ）
  if (motion === 'slither') return { bob: 0, step: 0, squash: 0, sway: w, flap: 0, lean: 0, glow: 1, ph: f };
  if (motion === 'flap') return { bob: 0, step: 0, squash: 0, sway: w, flap: w, lean: 0, glow: 1, air: 1, ph: f };
  if (motion === 'hide') return { bob: 0, step: 0, squash: 0, sway: 0, flap: 0, lean: 0, glow: 1, hide: 1, ph: f }; // ルール版21：殻に かくれる・まるくなる（カタツムリ・カメ・ヤドカリ・多足。ほかの体型は ふだんの絵）
  if (motion === 'hop') return { bob: 0, step: 0, squash: 0, sway: 0, flap: 0, lean: 0, glow: 1, hop: f, ph: f }; // ルール版14：0 すわる・1 かがむ・2 けりだす・3 着地（とぶ高さは窓）
  return {
    ph: f,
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

// ルール版19：体のつり合い（見た目だけ・しくみの働きには入れない）。どれも 0〜1・ないときは 0.5＝前と同じ絵
//   legK 脚の長さ・neckK 首の長さ・bodyK 胴の長さ・limbW 手足の太さ（ヘビは体の太さ）・taper 胴のかたち（0 前・上が太い … 1 うしろ・下が太い）・poise 頭の高さ（0 低い … 1 高い）
export const SHAPE_KEYS = ['legK', 'neckK', 'bodyK', 'limbW', 'taper', 'poise'];
const LOOK_KEYS = [...SHAPE_KEYS, ...PART20_KEYS, 'form21']; // ルール版20：部品（creature-parts3.js）も見た目だけ・ルール版21：体型 その3（form21）も
export const drawBits = (dna) => ({ plan: planOf(dna), d: dims(dna), P: partsOf(dna) }); // ルール版22：絵と同じ 体型・大きさ・部位（creature-look.js が 見えている所を決める）
export const plainDna = (dna) => { if (!dna || !LOOK_KEYS.some((k) => k in dna)) return dna; const o = { ...dna }; for (const k of LOOK_KEYS) delete o[k]; return o; }; // つり合いと部品をのぞいた DNA（しくみが絵をくらべる時）
function shapeOf(dna) {
  const k = (key) => (typeof dna[key] === 'number' ? clamp(dna[key], 0, 1) : 0.5), lw = k('limbW'), t = k('taper') - 0.5;
  const m = (key, lo, hi) => (k(key) === 0.5 ? 1 : lo + k(key) * (hi - lo)); // かけ算（0.5 では ちょうど 1＝前と同じ絵）
  return {
    lm: m('legK', 0.45, 1.55), nm: m('neckK', 0.4, 1.6), bm: m('bodyK', 0.75, 1.25), // 脚・首・胴の長さ
    lw: lw < 0.32 ? -1 : lw > 0.68 ? 1 : 0, // 手足の太さ：-1 細い・0 前と同じ・1 太い
    hump: Math.abs(t) < 0.12 ? 0 : Math.sign(t) * Math.max(1, Math.round(Math.abs(t) * 8)), // 胴のこぶ（-：前・上が太い／+：うしろ・下が太い・ピクセル）
    po: Math.round((k('poise') - 0.5) * 6), // 頭の高さ（+ 上へ・ピクセル）
  };
}

// DNA → 器官の大きさ（ピクセル）。0 は描かない
function dims(dna) {
  const dev = (k, a, b) => ((dna[k] ?? 0) >= VISIBLE ? Math.round(a + dna[k] * b) : 0);
  const shape = HEAD_SHAPES.includes(dna.headShape) ? dna.headShape : 'round';
  const arm = dev('armDev', 2, 5), sh = shapeOf(dna);
  const len = (v, m) => (v > 0 ? Math.max(1, Math.round(v * m)) : 0);
  return {
    bw: 4 + dna.bodyW * 4, bh: 4 + dna.bodyH * 4, hr: 2 + dna.headSize * 3,
    legLen: len(dev('legDev', 2, 5), sh.lm), arm, arms4: arm > 0 && dna.armCount === 4,
    tail: dev('tailDev', 2, 6), wing: dev('wingDev', 3, 6), tent: dev('tentacleDev', 2, 6),
    fin: dev('finDev', 2, 4), horn: dev('hornDev', 1, 4), neck: dev('neckDev', 2, 7) ? len(dev('neckDev', 2, 7), sh.nm) : sh.nm > 1.15 ? Math.round((sh.nm - 1) * 5) : 0, // neck：ルール版13（頭が上へ）・ルール版19：首の部位がなくても 首が長い子は少し
    shape, crest: shape === 'crest' ? 3 + Math.round(dna.headSize) : 0,
    lw: sh.lw, hump: sh.hump, po: sh.po, bm: sh.bm, // ルール版19：つり合い（creature-plans.js・creature-plans2.js が使う）
  };
}

// 頭の目の場所（parts の目はこれをよけて置く）
function eyePts(cx, cy, r, dna) {
  if (dna.eyeDev < VISIBLE) return [];
  const n = dna.eyeCount, gap = Math.max(2, Math.round(r * 0.9)), out = [];
  for (let i = 0; i < n; i++) {
    const ex = Math.round(cx + (i - (n - 1) / 2) * gap), ey = Math.round(cy - (n === 3 && i === 1 ? 1 : 0));
    out.push([ex, ey]);
    if (dna.eyeDev > 0.6) out.push([ex, ey + 1]);
  }
  return out;
}
function eyes(g, cx, cy, r, dna) { for (const [x, y] of eyePts(cx, cy, r, dna)) put(g, x, y, ROLE.EYE); }

function pattern(g, dna, r, area, AC = ROLE.ACCENT) { // AC：もようの色（窓の鳥は こい差し色 C_ROLE.ACC_D）
  if (dna.pattern === 'none') return;
  const [x0, y0, x1, y1] = area;
  if (dna.pattern === 'stripe') {
    for (let y = y0 + 1; y <= y1; y += 3) for (let x = x0; x <= x1; x++) if (g[y]?.[x] === ROLE.MAIN) g[y][x] = AC;
  } else {
    for (let i = 0; i < 5; i++) {
      const x = r.int(x0, x1), y = r.int(y0, y1);
      if (g[y]?.[x] === ROLE.MAIN) g[y][x] = AC;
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
function leafLens(dna, plan, d, leaf, lk = null) {
  const k = (leaf - LEAF_MIN) / (1 - LEAF_MIN), len0 = Math.min(lk?.max ?? 99, 3 + Math.round(k * 4)), shots = [];
  for (let f = 0; f < FRAMES; f++) { const g = grid(plan === 'floater' ? SIZE - 1 : GROUND), s = PLANS[plan]({ g, dna, d, p: poseOf(MOTION_OF[plan], f) }); shots.push({ g, ...s, sprout: lk ? lk.sprout(s.an) : s.sprout }); }
  const ok = (i, n) => shots.every((s) => leafFits(leafPts(...s.sprout[i], n)));
  const seen = (i, n) => Math.min(...shots.map(({ g, sprout }) => {
    const t = grid(g.floor); let c = 0;
    leafPoly(t, leafPts(...sprout[i], n));
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (t[y][x] && !g[y][x]) c++;
    return c;
  }));
  return Array.from({ length: Math.min(2 + Math.round(k * 3), lk ? lk.n : 5) }, (_, i) => {
    let n = len0;
    while (n >= 2 && !ok(i, n)) n--;
    while (n >= 2 && n < Math.min(lk?.max ?? 99, len0 + 5) && seen(i, n) < 3 && ok(i, n + 1)) n++;
    return n;
  });
}
// 12/12 窓の見た目だけ（drawCreature の opt.look）：鳥の葉は 上へ扇に開くと葉っぱの塊に見えたので、
// 背中からうしろへ ながい羽のように流す（3枚まで・長さ5まで）＋葉が多い時だけ 頭に うしろ向きの小さな葉。
// しくみ（genome.js の adaptRoom）は opt なしで描く＝結果は変わらない
const LEAF_LOOK = {
  avian: { n: 4, max: 5, sprout: ({ body: [x, y, rx, ry], head: [hx, hy, , hry] }) => [rim(x, y, rx, ry, -0.5, -162), rim(x, y, rx, ry, -0.15, -150), rim(x, y, rx, ry, -0.8, -174), [hx - 1, hy - hry + 1, -132]] },
};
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

// ---- 体の部品（parts・なくてよい）：シミュレーションが作る [{ t 種類, n 数, s 大きさ, at 場所, sym 1=左右の対 }] ----
// 前のキー（armDev など＝種類ごとのいちばん大きい s）で描ける分は、体型がそのまま描く。ここで足すのは、前のキーで描けない分
// （脚の数・体の目・2対めの翼・何本もの尾と角・触手の数）と、新しい部品（とげ・甲羅・触角・えり）。腕とヒレは前のキーのまま
export const PART_TYPES = ['leg', 'arm', 'wing', 'fin', 'tentacle', 'eye', 'horn', 'tail', 'spike', 'shell', 'antenna', 'frill', 'neck', 'beak', 'plate', 'lamp']; // plate・lamp：ルール版14
export const PART_AT = ['head', 'front', 'mid', 'back', 'top', 'under', 'tail'];
const { MAIN: M, LIGHT: LI, SHADOW: SH, ACCENT: AC, GLOW: GW } = ROLE;
const BODY_R = [M, LI, SH]; // 体の役わり（差し色の翼・ヒレ・光る芯は体に数えない）
const SC = [1, 0.8, 0.65, 0.5, 0.35]; // 枠に入らない部品は、4こまぜんぶで入るまでこの順に縮める（こまで形は変わらない）
const FR = [[1, 1], [1, 0.6], [1, 0.3], [0.65, 0.3], [0.35, 0.3]]; // えりの縮め方 [横, 縦]：先に縦
const rad = (deg) => (deg * Math.PI) / 180;
const inEll = ([x, y, rx, ry], px, py, m = 0.5) => ((px - x) / (rx + m)) ** 2 + ((py - y) / (ry + m)) ** 2 <= 1;
const mainAt = (q) => q.list.reduce((b, e) => (e.s > b.s ? e : b)).at; // いちばん大きい部品の場所

// 種類ごとにまとめる { k 数（対は2）, s いちばん大きい値, list }。s が 0.15 未満の部品は描かない（退化）
function partsOf(dna) {
  if (!Array.isArray(dna.parts)) return null;
  const P = {};
  for (const q of dna.parts) {
    if (!q || !PART_TYPES.includes(q.t) || !(q.s >= VISIBLE)) continue;
    const n = clamp(Math.round(q.n) || 1, 1, 8), sym = q.sym ? 1 : 0, s = Math.min(1, q.s), e = (P[q.t] ??= { k: 0, s: 0, list: [] });
    e.k += n * (1 + sym); e.s = Math.max(e.s, s);
    e.list.push({ n, s, at: PART_AT.includes(q.at) ? q.at : 'mid', sym });
  }
  return Object.keys(P).length ? P : null;
}

// 中心から deg の向き（-90 が真上）へ進み、絵がとぎれる手前の、いちばん外の体のマス（表面）。[x, y, 向き x, 向き y]
function surf(g, x, y, deg) {
  const ux = Math.cos(rad(deg)), uy = Math.sin(rad(deg));
  let sx = Math.round(x), sy = Math.round(y);
  for (let t = 0.5; t < SIZE; t += 0.5) {
    const px = Math.round(x + ux * t), py = Math.round(y + uy * t), v = g[py]?.[px];
    if (!v) break;
    if (BODY_R.includes(v)) { sx = px; sy = py; }
  }
  return [sx, sy, ux, uy];
}
// とげ・体の角をならべる弧（度）。横向きは頭が右
const ARC = {
  side: { head: [-150, -40], top: [-160, -40], back: [-170, -95], front: [-85, -25], mid: [-140, -60], tail: [-185, -140] },
  front: { head: [-160, -20], top: [-170, -10], back: [-170, -10], front: [-150, -30], mid: [-190, 10], tail: [-205, -150] },
};
// 弧にそった表面の点を cnt こまで（となりと2ピクセルはあける＝こむときは数をへらす）。頭と胴が別の体型で、胴の弧なら頭にかかる点はとばす
function rowPts(g, a, at, cnt) {
  const v = a.side ? ARC.side : ARC.front, [d0, d1] = at === 'under' ? (a.float ? [25, 155] : v.top) : v[at];
  const e = at === 'head' ? a.head : a.body, ex = at !== 'head' && a.head !== a.body ? a.head : null, cand = [];
  for (let deg = d0; deg <= d1; deg += 3) {
    const s = surf(g, e[0], e[1], deg);
    if (!(ex && inEll(ex, s[0], s[1])) && !cand.some((c) => c[0] === s[0] && c[1] === s[1])) cand.push(s);
  }
  for (let n = Math.min(cnt, cand.length); n > 0; n--) {
    const pts = Array.from({ length: n }, (_, i) => cand[Math.round(((i + 0.5) / n) * (cand.length - 1))]);
    if (pts.every((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) >= 2)) return pts;
  }
  return [];
}

// 部品ごとの描き方：(ly, c)。ly の near／far は体のうしろ（あいている所だけ・far はさらに奥で1段暗い）、mid は体のうしろで翼より前、front は体の前に重ねる
// c = { g（体型が描いた絵）, a（an）, p（こまの動き）, k（縮める段 SC）, q（その種類のまとめ）, plan }
// 脚：体型が描く本数（二足2・四足4）より多い分を、虫のように細く（ぜんぶで8本まで）。外の脚ほど高くから出て遠くへ（交差しない）
// 歩く・はうこまで交互に上げる。横向きで対（sym）なら1本おきに奥（1段暗く）
function legX(ly, { a, p, k, q, plan }) {
  const E = Math.min(plan === 'serpent' ? 4 : 8, q.k) - a.legs, sc = SC[k], s = q.s, far = q.list.some((e) => e.sym), st = p.step || p.squash; // ルール版14：ヘビの脚は4本まで（ムカデに見えすぎない）
  const [bx, by, brx, bry] = a.body, rim = (deg) => [bx + Math.cos(rad(deg)) * Math.max(0, brx - 1), by + Math.sin(rad(deg)) * Math.max(0, bry - 1)];
  // 四足：前と後ろへ開く（ひざから地面へ）。腹のまん中は、もとの脚のすきまが広いときだけ
  const quad = ['f0', 'b0', ...(brx * 0.7 >= 5 ? ['m'] : []), 'f1', 'b1'];
  for (let i = 0; i < E; i++) {
    const sd = i % 2 ? 1 : -1, r = i >> 1, fy = st && (r % 2 ? st === -sd : st === sd) ? GROUND - 1 : GROUND, side = (d) => (sd > 0 ? d : 180 - d);
    const two = (t, x0, y0, kx, ky, fx, fy2, v = M) => { line(t, x0, y0, kx, ky, v); line(t, kx, ky, fx, fy2, v); };
    if (plan === 'quad') {
      if (i >= quad.length) break;
      const slot = quad[i], off = (i % 2 ? -1 : 1) * p.step, gy = off > 0 ? GROUND - 1 : GROUND, back = far && i % 2, t = back ? ly.far : ly.near, v = back ? SH : M;
      if (slot === 'm') line(t, bx, by + bry - 1, bx + off, gy, v);
      else {
        const d = slot[0] === 'f' ? 1 : -1, n = +slot[1];
        two(t, bx + d * brx * (0.75 - 0.2 * n), by + bry * (0.55 - 0.25 * n), bx + d * (brx + (1 + 1.5 * n) * sc), by + bry * (0.3 - 0.3 * n) - n, bx + d * (brx + (2 + 2 * n) * sc) + off, gy, v);
      }
    } else if (plan === 'biped') { // 正面：胴のわきから外へ開いて、ひざから地面へ
      const [x0, y0] = rim(side(50 - 20 * r)), ky = y0 - 1 - Math.round((1.5 * r + s) * sc);
      two(ly.near, x0, y0, bx + sd * (brx + (1 + 2.2 * r) * sc), ky, bx + sd * (brx + (2.5 + 3 * r) * sc), fy);
    } else if (plan === 'blob') { // 体のすその両わきに短い脚
      const [x0, y0] = rim(side(18 + 16 * r));
      line(ly.near, x0, y0, x0 + sd * (1.5 + s * 2.5) * sc, fy, M);
    } else if (plan === 'floater') { // 体の下から垂れる（先は触手と同じにゆれる）
      const [x0, y0] = rim(90 - sd * (18 + 20 * r)), len = (2 + s * 4) * sc, kx = x0 + sd * (1 + 0.5 * r) * sc, ky = y0 + len * 0.5;
      two(ly.near, x0, y0, kx, ky, kx + p.sway, ky + len * 0.6);
    } else if (plan === 'plantoid') { // 茎の根もとから、歩く根
      two(ly.near, 16, GROUND - 2 - 2 * r, 16 + sd * (2 + a.root * 0.3 + 2.5 * r) * sc, GROUND - 4 - 2.5 * r - Math.round(s * 1.5), 16 + sd * (a.root + 1 + 3 * r) * sc, GROUND);
    } else if (plan === 'serpent') { // ルール版13 ヘビ：腹の下に小さな脚がならぶ（ムカデのよう）
      const P = a.pts || [], pt = P[Math.min(P.length - 1, Math.round(((i + 0.5) / E) * (P.length - 1)))];
      if (!pt) break;
      const [x0, y0, r0] = pt, back = i % 2, t = back ? ly.far : ly.near;
      line(t, x0 + (back ? 1 : 0), Math.round(y0 + r0 - 1), x0 + (back ? 1 : 0) + (st && i % 2 === (st > 0 ? 0 : 1) ? 1 : 0), GROUND, back ? SH : M);
    } else if (plan === 'avian' || plan === 'fish' || plan === 'theropod') { // 鳥・恐竜の二足：うしろに細い脚をたす・魚：腹の下に短い脚（歩く魚）
      if (a.air) break;
      const xs = bx + (r % 2 ? -1 : 1) * brx * (0.25 + 0.2 * (r >> 1)) + (sd > 0 ? 0 : -1), y0 = by + bry - 1, back = sd < 0, t = back ? ly.far : ly.near;
      line(t, xs, y0, xs + (st && sd === st ? 1 : 0), GROUND, back ? SH : M);
    } else if (plan !== 'crystal') break; // ルール版14 の体型は 体型が描く脚だけ（虫・はねる子・もぐる子・コウモリ・けだま）
    else { // 結晶：台座のわきから細い破片の脚（光は左上）
      const y0 = GROUND - 3 - 2 * r;
      two(ly.near, bx + sd * (a.base - 1), y0, bx + sd * (brx + (1 + 1.5 * r) * sc), y0 - 1 - r, bx + sd * (brx + (2 + 2 * r) * sc), GROUND, sd < 0 ? LI : SH);
    }
  }
}

// 尾：2本め・3本め…（ぜんぶで5本まで）を、もとの尾の根もとから。横向きは上へ扇に（1本おきに奥）・浮く体型は左右へ扇に
// 正面の体型は左右に分ける（2本めはもとの尾の左右反対）。尾を描かない軟体は1本めも（左上から）。植物状・結晶は描かない
function tailX(ly, { a, k, q, plan }) {
  const T = Math.min(5, q.k), sc = SC[k];
  let t0 = a.tail, j0 = 1;
  if (!t0) {
    if (plan !== 'blob') return;
    const [bx, by, brx, bry] = a.body, x0 = bx - Math.cos(rad(30)) * (brx - 1), y0 = by - Math.sin(rad(30)) * (bry - 1), n = 3 + q.s * 4;
    t0 = [x0, y0, x0 - n * 0.7, y0 - n * 0.7]; j0 = 0;
  }
  const [x0, y0, x1, y1] = t0, len = Math.hypot(x1 - x0, y1 - y0), a0 = Math.atan2(y1 - y0, x1 - x0), up = Math.cos(a0) > 0 ? -1 : 1;
  for (let j = j0; j < T; j++) {
    const h = Math.ceil(j / 2), l = (j ? len * (0.95 - 0.1 * h) : len) * sc, back = a.side && j && j % 2 === 0;
    let ang;
    if (a.side) ang = a0 + rad(22 * up * j);
    else if (a.float) ang = a0 + rad(22 * (j % 2 ? 1 : -1) * h);
    else { const b = a0 + rad(22 * up * (j >> 1)); ang = j % 2 ? Math.PI - b : b; }
    line(back ? ly.far : ly.near, x0, y0, x0 + Math.cos(ang) * l, y0 + Math.sin(ang) * l, back ? SH : M);
  }
}

// 翼：2対め（翼が2つ以上か n が2以上）を、1対めのうしろに小さく1段暗く。翼を描かない体型（軟体）は1対めも
function wingX(ly, { a, k, q, plan }) {
  const two = q.list.length >= 2 || q.list.some((e) => e.n >= 2), sc = SC[k], AD = C_ROLE.ACC_D, R = Math.round, w = a.wing;
  if (!w) {
    if (plan !== 'blob') return;
    const [bx, by, brx, bry] = a.body, n = Math.max(2, R((3 + q.s * 3) * sc)), y0 = by - bry * 0.7;
    for (const sd of [-1, 1]) {
      const x0 = bx + sd * brx * 0.5;
      for (let i = 0; i < n; i++) line(ly.near, x0, y0, x0 + sd * i, y0 - n + i, AC);
      if (two) poly(ly.far, [[x0, y0], [x0 + sd * (n + 1), y0], [x0 + sd * R(n * 0.6 + 1), y0 + R(n * 0.6)]], AD);
    }
    return;
  }
  if (!two) return;
  const [kind, x, y, W] = w; // W：1対めの大きさ（扇・背中）
  if (kind === 'fan' && W >= 2) { // 正面：1対めの下へ、横に長い後ろ翅
    const reach = 2 + R(W * 0.85 * sc), drop = Math.max(2, R(W * 0.55 * sc));
    for (const sd of [-1, 1]) poly(ly.far, [[x + sd * 2, y], [x + sd * reach, y + 1], [x + sd * (2 + R(reach * 0.4)), y + drop]], AD);
  } else if (kind === 'back' && W >= 2) poly(ly.far, [[x - 2, y], [x - 3 - R(W * 0.8 * sc), y - 1], [x - 2 - R(W * 0.35 * sc), y - R(W * 0.7 * sc)]], AD);
  else if (kind === 'side') for (const sd of [-1, 1]) ellipse(ly.far, x + sd * (w[3] - w[4] * 0.15), y + w[5] + 1, w[4] * 0.8 * sc, Math.max(1.5, w[5] * 0.8), AD);
  else if (kind === 'petal') {
    const [, , , rx, ry, wg] = w, pr = (1 + wg * 0.12) * 0.85, o = pr * 0.3 + 1.2 * sc;
    for (let i = 0; i < 6; i++) { const t = rad(-60 + i * 60); ellipse(ly.far, x + Math.cos(t) * (rx + o), y + Math.sin(t) * (ry + o), pr, pr, AD); }
  }
}

// 角：頭に、体型が描く本数（正面2・横向き1〜2）より多い分を。at が頭でない角は、その場所の体の表面から外へ
const HORN_DEG = { front: [-90, -30, -150, -55, -125, -10, -170], side: [-125, -150, -20, -105, -170, -60] };
function horn(t, x0, y0, x1, y1, h, v) {
  const mx = x0 + (x1 - x0) * 0.55, my = y0 + (y1 - y0) * 0.55;
  line(t, x0, y0, mx, my, v, h >= 3 ? 2 : 1); line(t, mx, my, x1, y1, v);
}
function hornX(ly, { g, a, k, q }) {
  const h = (1 + q.s * 3) * SC[k], degs = a.side ? HORN_DEG.side : HORN_DEG.front, [x, y, rx, ry] = a.head;
  const E = Math.min(7, q.list.reduce((n, e) => n + (e.at === 'head' ? e.n * (1 + e.sym) : 0), 0)) - a.horns, o = !a.side && E % 2 === 0 ? 1 : 0;
  for (let i = 0; i < E && i + o < degs.length; i++) { // 正面は左右そろえる（偶数ならまん中をとばす）・横向きは1本おきに奥
    const c = Math.cos(rad(degs[i + o])), s = Math.sin(rad(degs[i + o])), back = a.side && i % 2 ? 1 : 0;
    horn(back ? ly.far : ly.near, x + c * rx * 0.4 - back, y + s * ry * 0.4, x + c * (rx + h) - back, y + s * (ry + h), h, back ? SH : LI);
  }
  for (const e of q.list) if (e.at !== 'head') {
    for (const [px, py, ux, uy] of rowPts(g, a, e.at, a.side ? e.n : e.n * (1 + e.sym))) horn(ly.near, px - ux, py - uy, px + ux * (h + 0.5), py + uy * (h + 0.5), h, LI);
  }
}

// とげ：at の場所（ふつうは背中）にそって 2+3n 本・高さは s。対（sym）は横から見ると、すきまに奥の列（1段暗く）
function spike(t, x, y, ux, uy, h, v) { poly(t, [[x + uy, y - ux], [x - uy, y + ux], [x + ux * (h + 0.5), y + uy * (h + 0.5)]], v); }
function spikeX(ly, { g, a, k, q }) {
  const n = q.list.reduce((m, e) => m + e.n, 0), at = mainAt(q), h = Math.max(1, (1 + q.s * 3) * SC[k]);
  let pts;
  if (at === 'tail' && a.tail) { // 尾にそって、上を向く
    const [x0, y0, x1, y1] = a.tail, len = Math.hypot(x1 - x0, y1 - y0) || 1, c = Math.min(2 + 3 * n, Math.floor(len / 2));
    const sg = (x1 - x0) > 0 ? 1 : -1, nx = (sg * (y1 - y0)) / len, ny = (-sg * (x1 - x0)) / len;
    pts = Array.from({ length: c }, (_, i) => { const f = (i + 1) / (c + 1); return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, nx, ny]; });
  } else pts = rowPts(g, a, at === 'tail' ? 'back' : at, 2 + 3 * n);
  for (const [x, y, ux, uy] of pts) spike(ly.mid, x, y, ux, uy, h, LI); // 翼・えりより前
  if (a.side && q.list.some((e) => e.sym)) for (let i = 1; i < pts.length; i++) {
    const [x0, y0, u0, v0] = pts[i - 1], [x1, y1, u1, v1] = pts[i], un = Math.hypot(u0 + u1, v0 + v1) || 1;
    spike(ly.far, (x0 + x1) / 2, (y0 + y1) / 2, (u0 + u1) / un, (v0 + v1) / un, h * 0.8, SH);
  }
}

// 触角：頭から1〜2本・長さは s・先に小さな玉（0.7 からは光る）。先は動きにあわせてゆれる
function antX(ly, { g, a, p, k, q }) {
  if (a.bug) return; // 虫は体型が触角を描く
  const c = Math.min(2, q.k), len = (3 + q.s * 5) * SC[k], wob = p.sway || p.lean || p.step || p.squash || 0, tip = q.s >= 0.7 ? GW : AC;
  const one = (t, deg, d1, d2, tv) => {
    const [x0, y0] = surf(g, a.head[0], a.head[1], deg), mx = x0 + Math.cos(rad(d1)) * len * 0.55, my = y0 + Math.sin(rad(d1)) * len * 0.55;
    const tx = mx + Math.cos(rad(d2)) * len * 0.45 + wob, ty = my + Math.sin(rad(d2)) * len * 0.45;
    line(t, x0, y0, mx, my, SH); line(t, mx, my, tx, ty, SH); put(t, tx, ty, tv);
  };
  if (a.side) { one(ly.near, -60, -70, -35, tip); if (c > 1) one(ly.far, -80, -88, -60, C_ROLE.ACC_D); }
  else if (c === 1) one(ly.near, -90, -90, -70, tip);
  else { one(ly.near, -115, -105, -135, tip); one(ly.near, -65, -75, -45, tip); }
}

// えり：at が head・front・top なら頭のまわり（横向きは首のうしろ）、ほかは背中の帆。差し色で、すじは1段暗く・大きさは s
// 頭が胴の体型は体が大きいので小さめ。結晶は面のまわりのえり（an.neck）
function frillX(ly, { a, k, q }) {
  const f = (1 + q.s * 3) * (a.head === a.body && !a.neck ? 0.65 : 1), fh = f * FR[k][0], fv = f * FR[k][1], neck = ['head', 'front', 'top'].includes(mainAt(q));
  const [x, y, rx, ry] = a.neck ?? (neck ? a.head : a.body);
  let e, keep, rib = null;
  if (!a.side) { e = [x, y, rx + fh, ry + fv]; keep = (px, py) => py <= y + ry * 0.4; rib = [-162, -126, -90, -54, -18, 162, 18]; }
  else if (neck) { e = [x - 1, y, rx + fh, ry + fv]; keep = (px, py) => px <= x - 1 && py <= y + ry * 0.6; rib = [-170, -135, -100, 165]; }
  else { e = [x - rx * 0.15, y - ry + 1, rx * 0.55, fv + 1.5]; keep = (px, py) => py <= y - ry + 1; }
  const [ex, ey, erx, ery] = e, x0 = Math.floor(ex - erx);
  for (let py = Math.floor(ey - ery); py <= Math.ceil(ey + ery); py++) for (let px = x0; px <= Math.ceil(ex + erx); px++) {
    if (((px - ex) / erx) ** 2 + ((py - ey) / ery) ** 2 > 1 || !keep(px, py)) continue;
    const dx = px - ex, dy = py - ey;
    const r = rib ? rib.some((d) => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return dx * c + dy * s > 0 && Math.abs(dx * s - dy * c) < 0.6; }) : (px - x0) % 2 === 1;
    put(ly.near, px, py, r ? C_ROLE.ACC_D : AC);
  }
}

// 触手を描かない体型（二足・四足）：頭の下から垂れる（体の前に重ねる）。数は n・長さは s・先は動きでゆれる
// 軟体・浮遊・植物状は体型が数（tentN）を変えて描く。結晶は描かない
function tentX(ly, { a, p, k, q }) {
  if (!a.hang) return;
  const N = Math.min(6, q.k), [hx, hy, hw0] = a.hang, hw = Math.max(hw0, (N - 1) * 0.8), len = (2 + q.s * 5) * SC[k], sw = p.step || p.sway || 0;
  for (const i of spread(N)) line(ly.front, hx + i * hw, hy, hx + i * (hw + 1) + sw, hy + len, AC);
}

// うしろに描く順（先の物ほど手前）
// くちばし（ルール版13）：頭の前（横向きは右へ・正面は目の下から下へ）に差し色の三角。頭のない植物状・結晶にはない
function beakX(ly, { a, k, q, plan }) {
  if (plan === 'plantoid' || plan === 'crystal') return;
  const [hx, hy, hrx, hry] = a.head, len = (1.5 + q.s * 3.5) * SC[k];
  if (a.side) { const x0 = Math.round(hx + hrx) - 1, y0 = Math.round(hy); poly(ly.front, [[x0, y0 - 1], [x0, y0 + 1], [x0 + len, y0 + (q.s > 0.6 ? 1 : 0)]], AC); }
  else { const y0 = Math.round(hy + hry * 0.35); poly(ly.front, [[hx - 1.5, y0], [hx + 1.5, y0], [hx, y0 + len]], AC); }
}
const H2 = { rowPts, surf, SC, EYE_AT: null, NECKY: ['quad', 'biped', 'avian', 'serpent', 'theropod', 'turtle', 'myriapod'] }; // creature-parts2.js へわたす道具（EYE_AT は下で）
const PART_DRAW = [['tentacle', tentX], ['antenna', antX], ['horn', hornX], ['spike', spikeX], ['leg', legX], ['tail', tailX], ['wing', wingX], ['frill', frillX], ['beak', beakX],
  ['plate', (ly, c) => plateX(ly, c, H2)], ['neck', (ly, c) => headsX(ly, c, H2)], ['lamp', (ly, c) => lampX(ly, c, H2)], // ルール版14：背中の板・頭2つ・光る器官
  ...DRAW20.map(([t, fn]) => [t, (ly, c) => fn(ly, c, H2)])]; // ルール版20：耳・触角・しっぽの先・口・毛（遺伝子がなければ P に出ない）
// 4こまの体型の絵（shots）で、部品ごとに枠に入る段を決めてから、こま f に重ねる
function addParts(g, P, shots, f, plan) {
  const LAYERS = ['near', 'far', 'mid', 'front'], mk = () => Object.assign(grid(g.floor), { box: true, miss: 0 });
  const lay = () => Object.fromEntries(LAYERS.map((w) => [w, mk()])), T = lay(), out = [];
  for (const [type, fn] of PART_DRAW) {
    const q = P[type];
    if (!q) continue;
    const run = (ly, s, k) => fn(ly, { g: s.g, a: s.an, p: s.p, k, q, plan });
    const fits = (k) => shots.every((s) => { LAYERS.forEach((w) => { T[w].miss = 0; }); run(T, s, k); return LAYERS.every((w) => !T[w].miss); });
    let k = 0;
    while (k < SC.length - 1 && !fits(k)) k++;
    const ly = lay();
    run(ly, shots[f], k);
    out.push(ly);
  }
  const wingy = [0, AC, C_ROLE.ACC_D]; // mid が上に描ける所（あき・差し色の翼やえり）
  const merge = (t, can) => { for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (t[y][x] && (!can || can.includes(g[y][x]))) g[y][x] = t[y][x]; };
  for (const w of ['near', 'far']) for (const ly of out) merge(ly[w], [0]);
  for (const ly of out) merge(ly.mid, wingy);
  for (const ly of out) merge(ly.front, null);
}

// 甲羅：背中（体の上のほう）をおおう板。体より1段暗く、上のふちは明るく、板の境目は影。s で広く・体より1ピクセルふくらむ
// 頭はおおわない。頭が胴の体型（軟体・浮遊・植物状・結晶）は目のまわりに窓をあける（かぶとのように）。結晶はふくらまさず面の上に
function shellOn(g, q, a, eye, plan, dna) {
  const [bx, by, brx, bry] = a.body, crystal = plan === 'crystal', own = a.head === a.body, top = Math.floor(by - bry) - 1;
  const cut = Math.min(top + Math.round((2 * bry + 2) * (0.3 + 0.45 * q.s)), g.floor);
  const can = crystal ? BODY_R : [M], seg = brx >= 6 ? 4 : 3, cells = [], ep = own ? eyePts(...eye, dna) : [];
  const win = (x, y) => ep.some(([ex, ey]) => Math.abs(ex - x) <= 1 && Math.abs(ey - y) <= 1);
  for (let y = Math.max(2, top); y <= cut; y++) for (let x = 2; x <= SIZE - 3; x++) {
    if (((x - bx) / (brx + 1)) ** 2 + ((y - by) / (bry + 1)) ** 2 > 1 || (!own && inEll(a.head, x, y)) || win(x, y)) continue;
    if (g[y][x] ? can.includes(g[y][x]) : !crystal) cells.push([x, y]);
  }
  if (!cells.length) return;
  const has = new Set(cells.map(([x, y]) => y * SIZE + x)), xl = Math.min(...cells.map((c) => c[0]));
  for (const [x, y] of cells) {
    const groove = (x - xl) % seg === seg - 1 && has.has(y * SIZE + x - 1) && has.has(y * SIZE + x + 1);
    g[y][x] = !has.has((y - 1) * SIZE + x) ? LI : groove ? SH : C_ROLE.SHELL;
  }
}

// 目：頭に3つより多い分は頭の上下に、体の目（at が head でない）は体のその場所に。白目1つずつ・となりあわない・ふちには置かない
const EYE_AT = {
  side: { front: [0.55, -0.15], mid: [0, 0], back: [-0.5, -0.15], top: [0, -0.6], under: [0.1, 0.55], tail: [-0.75, 0.05] },
  front: { front: [0, 0.1], mid: [0.6, 0], back: [0, -0.5], top: [0, -0.65], under: [0, 0.55], tail: [-0.55, 0.4] },
};
H2.EYE_AT = EYE_AT;
function moreEyes(g, q, a, eye, dna) {
  const taken = eyePts(...eye, dna), cand = [];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) cand.push([dx, dy, dx * dx + 2 * dy * dy + (dy > 0 ? 0.5 : 0) + (dx > 0 ? 0.01 : 0)]);
  cand.sort((u, v) => u[2] - v[2]); // 近い順（横にならぶのが先）・上が先
  const ok = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!g[y + dy]?.[x + dx]) return false;
    return ![ROLE.EYE, ROLE.GLOW].includes(g[y][x]) && !taken.some(([ex, ey]) => Math.abs(ex - x) <= 1 && Math.abs(ey - y) <= 1);
  };
  const place = (cx, cy, n, tall) => { // tall：大きい目は前の目と同じく縦に2つ（入らなければ1つ）。置けなかった数を返す
    for (const [dx, dy] of cand) {
      if (n <= 0) break;
      const x = Math.round(cx + dx), y = Math.round(cy + dy);
      if (!ok(x, y)) continue;
      const two = tall && ok(x, y + 1);
      g[y][x] = ROLE.EYE; taken.push([x, y]); n--;
      if (two) { g[y + 1][x] = ROLE.EYE; taken.push([x, y + 1]); }
    }
    return n;
  };
  let left = 8; // 足す目は8つまで
  const onHead = q.list.reduce((n, e) => n + (e.at === 'head' ? e.n * (1 + e.sym) : 0), 0), [bx, by, brx, bry] = a.body;
  if (onHead > 3) { // 頭に入らない分は体の前へ
    const n = Math.min(left, onHead - 3), [fx, fy] = (a.side ? EYE_AT.side : EYE_AT.front).front, rest = place(eye[0], eye[1], n, dna.eyeDev > 0.6);
    if (rest) place(bx + fx * brx, by + fy * bry, rest, dna.eyeDev > 0.6);
    left -= n;
  }
  for (const e of q.list) if (e.at !== 'head' && left > 0) {
    const [fx, fy] = (a.side ? EYE_AT.side : EYE_AT.front)[e.at], n = Math.min(left, a.side ? e.n : e.n * (1 + e.sym)), tall = e.s > 0.6; // 横向きは奥の目は見えない
    left -= n;
    if (!a.side && fx && e.sym) { place(bx - fx * brx, by + fy * bry, n >> 1, tall); place(bx + fx * brx, by + fy * bry, n - (n >> 1), tall); }
    else place(bx + fx * brx, by + fy * bry, n, tall);
  }
}

// 甲羅は主色と影のあいだ・奥の差し色は差し色を輪郭へ寄せる（警告色のあとに作る）
const mix = (u, v, t) => u.map((c, i) => Math.round(c + (v[i] - c) * t));
function partsPalette(pal) {
  pal[C_ROLE.SHELL] = mix(pal[ROLE.MAIN], pal[ROLE.SHADOW], 0.5);
  pal[C_ROLE.ACC_D] = mix(pal[ROLE.ACCENT], pal[ROLE.OUTLINE], 0.35);
}

function drawPlan(dna, plan, d, f, motion = null) {
  const g = grid(plan === 'floater' || plan === 'jelly' ? SIZE - 1 : GROUND), p = poseOf(motion || MOTION_OF[plan], f);
  return { g, p, ...PLANS[plan]({ g, dna, d, p }) };
}

// DNA・こま → { pixels: 32×32 の役わり, palette }。frame は 0〜FRAMES-1（それ以外はくり返し）
// dna.leaf・dna.warn（なくてよい）で葉・光る膜・警告色。大きさ・足もと・目の場所は変えない
// dna.parts（なくてよい）で体の部品を足す。体型の絵・足もと・目の場所は変えない（部品は体のうしろ・甲羅と頭の下の触手だけ前）
// motion（なくてよい）：その体型のいつもの動きのかわりに（12/10 'swim'＝水の中で泳ぐこま）
export function drawCreature(dna, frame = 0, motion = null, opt = null) {
  const f = (((Math.trunc(frame) || 0) % FRAMES) + FRAMES) % FRAMES;
  const plan = planOf(dna), d = dims(dna), leaf = dna.leaf ?? 0, warn = dna.warn ?? 0, P = partsOf(dna), lk = opt?.look ? LEAF_LOOK[plan] : null;
  if (opt?.look) d.look = true; // 窓の見た目だけの描き方（体型の絵が見る・creature-plans.js の avian）
  const soft = opt?.look && plan === 'avian'; // 12/12 窓の鳥：体のもようは こい差し色（差し色が緑の星で、しまもようと翼で 葉っぱの塊に見えた）
  if (P?.tentacle) d.tentN = Math.min(6, P.tentacle.k);
  if (P?.leg) d.legN = Math.min(8, P.leg.k); // ルール版13：脚のある ヘビ・魚は体を少し上げる（脚が見える）
  if (P?.shell && OWN_SHELL.includes(plan)) d.shellS = P.shell.s; // ルール版21：殻を描く体型は 殻の大きさで
  const L20 = look20Of(dna, plan, P), PP = L20?.parts ? { ...(P || {}), ...L20.parts } : P; // ルール版20：部品 その3（なければ前と同じ）
  if (PP?.ant20?.replace) delete PP.antenna; // 部位の触角を 部品の形で描きなおす
  const shots = PP && Array.from({ length: FRAMES }, (_, i) => drawPlan(dna, plan, d, i, motion));
  const { g, eye, area, sprout, an } = shots ? shots[f] : drawPlan(dna, plan, d, f, motion);
  const box = area.map((v) => Math.round(v)), wk = (warn - WARN_MIN) / (1 - WARN_MIN);
  if (PP) addParts(g, PP, shots, f, plan);
  if (leaf >= LEAF_MIN) leaves(g, lk ? lk.sprout(an) : sprout, leafLens(dna, plan, d, leaf, lk));
  if (P?.shell && !OWN_SHELL.includes(plan)) shellOn(g, P.shell, an, eye, plan, dna);
  if (warn >= WARN_MIN) warnPattern(g, dna, box, wk);
  else if (!(L20?.pat && pattern20(g, L20.pat, an, dna))) pattern(g, dna, makeRng('creature-draw', dna.seed), box, soft ? C_ROLE.ACC_D : ROLE.ACCENT);
  if (leaf >= MEMBRANE_MIN) membrane(g, dna, box, f, leaf);
  if (!(L20?.eye === 'one' && oneEye(g, eye, dna, an.side))) eyes(g, ...eye, dna);
  if (P?.eye) moreEyes(g, P.eye, an, eye, dna);
  if (L20?.eye === 'many' && (dna.eyeDev ?? 0) >= VISIBLE) moreEyes(g, { list: [{ at: 'head', n: 3 + (LOOK20.bold ? 3 : 2), s: 0.3, sym: 0 }] }, an, eye, dna); // ルール版20：目が たくさん
  const palette = makePalette(dna);
  if (warn >= WARN_MIN) warnPalette(palette, dna, wk);
  if (leaf >= LEAF_MIN) leafPalette(palette, dna);
  if (P || PLANS2[plan] || PLANS3[plan] || soft || L20) partsPalette(palette);
  if (L20) palette20(palette); // ルール版20：おなかの色 // ルール版14：体型 その2 も奥の差し色を使う（部位のない前の絵の色の表は前と同じ）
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
