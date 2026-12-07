// 生き物のドット絵（04 の 4・5）：DNA → 32×32 の色の役わりの配列
// 体型ごとに胴体を描き、発達度（0〜1）で器官の大きさを決める。0.15 未満の器官は描かない（退化）
import { makeRng, clamp } from '../core/rng.js';
import { ROLE, makePalette } from './palette.js';

export const SIZE = 32;
export const GROUND = 29; // 歩く体型の足もと（接地の行）
export const BODY_PLANS = ['biped', 'quad', 'blob', 'floater'];
export const PATTERNS = ['none', 'spots', 'stripe'];
const ORGANS = ['armDev', 'legDev', 'eyeDev', 'wingDev', 'tailDev', 'tentacleDev'];
export const VISIBLE = 0.15;

// 1から作る（祖先）
export function randomDNA(seed) {
  const r = makeRng('creature-dna', seed);
  const bodyPlan = r.pick(BODY_PLANS);
  const dev = () => Math.round(r.next() * 100) / 100;
  const hue = r.int(0, 359);
  return {
    v: 1,
    seed: String(seed),
    parentIds: [],
    bodyPlan,
    bodyW: dev(), bodyH: dev(), headSize: dev(),
    eyeCount: r.int(1, 3),
    armDev: dev(), legDev: bodyPlan === 'blob' || bodyPlan === 'floater' ? 0 : Math.max(0.3, dev()),
    eyeDev: Math.max(0.2, dev()), wingDev: r.chance(0.35) ? dev() : 0,
    tailDev: dev(), tentacleDev: r.chance(0.3) ? dev() : 0,
    pattern: r.pick(PATTERNS),
    hue, sat: r.int(30, 75), light: r.int(40, 60), accentHue: (hue + r.int(90, 210)) % 360,
  };
}

// 親から子へ（03 の 5）：多くはそのまま、少しのキーだけ変える。全身を作り直さない
export function mutate(parent, childKey, rate = 1) {
  const r = makeRng('creature-mutate', parent.seed, childKey);
  const c = { ...parent, seed: `${parent.seed}.${childKey}`, parentIds: [parent.seed] };
  const n = r.int(1, 2 + Math.round(rate));
  for (let i = 0; i < n; i++) {
    const k = r.pick([...ORGANS, 'bodyW', 'bodyH', 'headSize', 'hue', 'eyeCount', 'pattern', 'bodyPlan']);
    if (k === 'hue') c.hue = (c.hue + r.int(-18, 18) + 360) % 360;
    else if (k === 'eyeCount') c.eyeCount = clamp(c.eyeCount + (r.chance(0.5) ? 1 : -1), 1, 3);
    else if (k === 'pattern') { if (r.chance(0.3)) c.pattern = r.pick(PATTERNS); }
    else if (k === 'bodyPlan') { if (r.chance(0.05)) c.bodyPlan = r.pick(BODY_PLANS); }
    else c[k] = Math.round(clamp(c[k] + r.range(-0.25, 0.25), 0, 1) * 100) / 100;
  }
  if (c.bodyPlan === 'blob' || c.bodyPlan === 'floater') c.legDev = 0;
  return c;
}

// ---- 描くための小さな道具 ----
function grid() { return Array.from({ length: SIZE }, () => new Array(SIZE).fill(0)); }
function put(g, x, y, v) {
  x = Math.round(x); y = Math.round(y);
  if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) g[y][x] = v;
}
function ellipse(g, cx, cy, rx, ry, v) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / Math.max(rx, 0.5), dy = (y - cy) / Math.max(ry, 0.5);
      if (dx * dx + dy * dy <= 1.0) put(g, x, y, v);
    }
}
function rect(g, x0, y0, x1, y1, v) {
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) put(g, x, y, v);
}
function line(g, x0, y0, x1, y1, v, w = 1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps, y = y0 + ((y1 - y0) * i) / steps;
    rect(g, Math.round(x - (w - 1) / 2), Math.round(y), Math.round(x + (w - 1) / 2), Math.round(y), v);
  }
}

// 形を描いたあと、まわりに1ピクセルの輪郭・左上を明るく・右下を影に（光は左上）
function finish(g) {
  const out = grid();
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const v = g[y][x];
      if (v) {
        out[y][x] = v;
        if (v === ROLE.MAIN) {
          const up = y > 0 ? g[y - 1][x] : 0, left = x > 0 ? g[y][x - 1] : 0;
          const down = y < SIZE - 1 ? g[y + 1][x] : 0, right = x < SIZE - 1 ? g[y][x + 1] : 0;
          if (!up || !left) out[y][x] = ROLE.LIGHT;
          else if (!down || !right) out[y][x] = ROLE.SHADOW;
        }
        continue;
      }
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const xx = x + dx, yy = y + dy;
        return xx >= 0 && yy >= 0 && xx < SIZE && yy < SIZE && g[yy][xx];
      });
      if (n) out[y][x] = ROLE.OUTLINE;
    }
  return out;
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

// DNA → { pixels: 32×32 の役わり, palette }
export function drawCreature(dna) {
  const g = grid();
  const r = makeRng('creature-draw', dna.seed);
  const M = ROLE.MAIN, A = ROLE.ACCENT;
  const bw = 4 + dna.bodyW * 4, bh = 4 + dna.bodyH * 4, hr = 2 + dna.headSize * 3;
  const legLen = dna.legDev >= VISIBLE ? Math.round(2 + dna.legDev * 5) : 0;
  const arm = dna.armDev >= VISIBLE ? Math.round(2 + dna.armDev * 5) : 0;
  const tail = dna.tailDev >= VISIBLE ? Math.round(2 + dna.tailDev * 6) : 0;
  const wing = dna.wingDev >= VISIBLE ? Math.round(3 + dna.wingDev * 6) : 0;
  const tent = dna.tentacleDev >= VISIBLE ? Math.round(2 + dna.tentacleDev * 6) : 0;
  let headX, headY, area;

  if (dna.bodyPlan === 'biped') {
    const ry = Math.min(bh, 7), cy = GROUND - legLen - ry;
    const by = Math.max(cy, 2 * hr + ry + 1);
    if (legLen) { line(g, 16 - bw * 0.45, by + ry - 1, 16 - bw * 0.45, GROUND, M, 2); line(g, 16 + bw * 0.45, by + ry - 1, 16 + bw * 0.45, GROUND, M, 2); }
    if (tail) line(g, 16, by + ry - 2, 16 - tail, by + ry - 1 - Math.round(tail / 2), M);
    ellipse(g, 16, by, bw * 0.75, ry, M);
    if (arm) { line(g, 16 - bw * 0.7, by - 1, 16 - bw * 0.7 - arm, by + 2, M); line(g, 16 + bw * 0.7, by - 1, 16 + bw * 0.7 + arm, by + 2, M); }
    if (wing) { for (let i = 0; i < wing; i++) { line(g, 16 - 2, by - 2, 16 - 2 - i, by - 2 - wing + i, A); line(g, 16 + 2, by - 2, 16 + 2 + i, by - 2 - wing + i, A); } }
    headX = 16; headY = by - ry - hr + 1;
    if (!legLen) { /* 脚が退化：胴が地面にすわる */ }
    ellipse(g, headX, headY, hr, hr, M);
    area = [16 - bw, by - ry, 16 + bw, by + ry];
  } else if (dna.bodyPlan === 'quad') {
    const ry = Math.min(3 + dna.bodyH * 3, 6), rx = Math.min(5 + dna.bodyW * 5, 10);
    const cy = GROUND - legLen - ry + 1, cx = 15;
    if (legLen) [-0.7, -0.35, 0.35, 0.7].forEach((f) => line(g, cx + rx * f, cy + ry - 1, cx + rx * f, GROUND, M, 2));
    if (tail) line(g, cx - rx, cy - 1, cx - rx - tail, cy - 1 - Math.round(tail / 2), M);
    if (wing) for (let i = 0; i < wing; i++) line(g, cx, cy - ry + 1, cx - i, cy - ry + 1 - wing + i, A);
    ellipse(g, cx, cy, rx, ry, M);
    headX = Math.min(cx + rx + hr - 2, 31 - hr); headY = cy - ry;
    ellipse(g, headX, headY, hr, hr, M);
    line(g, cx + rx - 2, cy - 1, headX, headY + 1, M, 2);
    if (arm) line(g, cx + rx * 0.5, cy - ry + 1, cx + rx * 0.5 + arm, cy - ry - arm + 2, M);
    area = [cx - rx, cy - ry, cx + rx, cy + ry];
  } else if (dna.bodyPlan === 'blob') {
    const ry = Math.min(4 + dna.bodyH * 5, 9), rx = Math.min(5 + dna.bodyW * 6, 11);
    const cy = GROUND - ry + 1;
    if (tent) for (let i = -1; i <= 1; i++) line(g, 16 + i * rx * 0.5, cy, 16 + i * (rx * 0.5 + tent * 0.6), cy - ry - tent * 0.6 + 2, A);
    if (arm) { line(g, 16 - rx + 1, cy, 16 - rx - arm, cy - 2, M); line(g, 16 + rx - 1, cy, 16 + rx + arm, cy - 2, M); }
    ellipse(g, 16, cy, rx, ry, M);
    headX = 16; headY = cy - Math.round(ry / 3);
    area = [16 - rx, cy - ry, 16 + rx, cy + ry];
  } else {
    // floater：浮いている。足のかわりに触手、翼でただよう
    const rr = Math.min(4 + (dna.bodyW + dna.bodyH) * 2.5, 9), cy = 13;
    if (tent) for (let i = -1; i <= 1; i++) line(g, 16 + i * rr * 0.5, cy + rr - 1, 16 + i * rr * 0.7, cy + rr + tent, A);
    if (wing) { ellipse(g, 16 - rr - wing * 0.4, cy, wing * 0.6, Math.max(2, wing * 0.35), A); ellipse(g, 16 + rr + wing * 0.4, cy, wing * 0.6, Math.max(2, wing * 0.35), A); }
    if (arm) { line(g, 16 - rr + 1, cy + 1, 16 - rr - arm, cy + 3, M); line(g, 16 + rr - 1, cy + 1, 16 + rr + arm, cy + 3, M); }
    if (tail) line(g, 16, cy + rr - 1, 16 + tail * 0.4, cy + rr + tail, M);
    ellipse(g, 16, cy, rr, rr, M);
    headX = 16; headY = cy - Math.round(rr / 3);
    area = [16 - rr, cy - rr, 16 + rr, cy + rr];
  }

  pattern(g, dna, r, area.map((v) => Math.round(v)));
  eyes(g, headX, headY, dna.bodyPlan === 'blob' || dna.bodyPlan === 'floater' ? 3 : hr, dna);
  const pixels = finish(g);
  return { pixels, palette: makePalette(dna) };
}

// 検査（04 の 10）：中身があるか・ばらばらの島がないか・歩く体型は接地しているか
export function inspect(pixels) {
  const filled = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (pixels[y][x]) filled.push([x, y]);
  if (!filled.length) return { ok: false, islands: 0, filled: 0, bottom: -1 };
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
  return { ok: islands === 1, islands, filled: filled.length, bottom };
}
