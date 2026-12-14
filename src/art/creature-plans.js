// 生き物の体型ごとの描き方（creature.js から呼ぶ）。どの体型も同じ小さな道具で描く
// 各体型は c = { g, dna, d（器官の大きさ）, p（こまの動き） } を受けて { eye: [x, y, r], area, sprout（葉の生えぎわ5つ・使う順）, an } を返す
// an は部品（dna.parts）をつける場所：side 横向き・body / head [x, y, rx, ry]（同じ物なら頭＝胴）・描いた脚と角の本数・翼と尾の場所・hang 垂れる物の根もと
// p は動きだけを持つ。部品の形は DNA だけで決まる（こまが変わっても同じ形の部品）
import { makeRng, clamp } from '../core/rng.js';
import { ROLE } from './palette.js';

export const SIZE = 32;
export const GROUND = 29; // 接地する体型の足もと（どの体型もこの行に立つ）
export const VISIBLE = 0.15;
const M = ROLE.MAIN, A = ROLE.ACCENT, L = ROLE.LIGHT, S = ROLE.SHADOW, GL = ROLE.GLOW;
const R = Math.round;
export const cx = (x) => clamp(x, 2, SIZE - 3); // 手足の先が枠の外へ出ないように
// ルール版19：つり合い（d.lw 手足の太さ・d.hump 胴のこぶ・d.po 頭の高さ）。どれも 0 なら前と同じ絵
export const lw = (d, w) => Math.max(1, w + (d.lw || 0)); // 縦の線の太さ
export function limb(g, x0, y0, x1, y1, v, d, w = 1) { // 横にねた線（しっぽ・首）：太い子は1段下にもう1本・細い子は1ピクセル
  const t = d.lw || 0;
  line(g, x0, y0, x1, y1, v, Math.max(1, w + Math.min(0, t)));
  if (t > 0) line(g, x0, y0 + 1, x1, y1 + 1, v, w);
}
export function humpSide(g, x, y, rx, ry, h, v) { // 横向きの胴のこぶ：h < 0 前（右）が太い・h > 0 うしろ（左）が太い
  if (!h) return;
  const a = Math.abs(h), s = h < 0 ? 1 : -1;
  ellipse(g, x + s * rx * 0.42, y - a * 0.55, rx * 0.58, ry + a * 0.5, v);
}

// ---- 描くための小さな道具 ----
// floor より下には描かない（接地する体型は GROUND。地面にめりこまない）
export function grid(floor = SIZE - 1) {
  const g = Array.from({ length: SIZE }, () => new Array(SIZE).fill(0));
  g.floor = floor;
  return g;
}
export function put(g, x, y, v) {
  x = R(x); y = R(y);
  if (g.box && (x < 2 || x > SIZE - 3 || y < 2 || y > Math.min(g.floor, SIZE - 3))) { g.miss++; return; } // 部品の下書き：枠のきわは描かずに数える
  if (x >= 0 && y >= 0 && x < SIZE && y <= g.floor) g[y][x] = typeof v === 'function' ? v(x, y) : v;
}
export function ellipse(g, x0, y0, rx, ry, v) {
  for (let y = Math.floor(y0 - ry); y <= Math.ceil(y0 + ry); y++)
    for (let x = Math.floor(x0 - rx); x <= Math.ceil(x0 + rx); x++) {
      const dx = (x - x0) / Math.max(rx, 0.5), dy = (y - y0) / Math.max(ry, 0.5);
      if (dx * dx + dy * dy <= 1.0) put(g, x, y, v);
    }
}
export function rect(g, x0, y0, x1, y1, v) {
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) put(g, x, y, v);
}
export function line(g, x0, y0, x1, y1, v, w = 1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps, y = y0 + ((y1 - y0) * i) / steps;
    rect(g, R(x - (w - 1) / 2), R(y), R(x + (w - 1) / 2), R(y), v);
  }
}
// 角ばった形（結晶・ヒレ・突起）：中をぬって、辺も線で描く（細い先が消えない）
export function poly(g, pts, v) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) put(g, x, y, v);
    }
  pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; line(g, a[0], a[1], b[0], b[1], v); });
}

// 結晶の手足：根もと (bx, by) から向き [dx, dy]（s で左右）へのびるひし形。軸の上がわを up、下がわを down の色で
function shardLimb(g, bx, by, s, len, [dx, dy], up, down) {
  const k = Math.hypot(dx, dy), ax = (s * dx) / k, ay = dy / k;
  const tx = cx(R(bx + ax * len)), ty = Math.min(GROUND - 1, R(by + ay * len));
  const mx = bx + ax * len * 0.4, my = by + ay * len * 0.4, w = len > 5 ? 1.8 : 1.3;
  const ux = s * ay, uy = -Math.abs(ax); // 軸に直角で、上を向くほう
  const top = [mx + ux * w, my + uy * w], bot = [mx - ux * w, my - uy * w];
  poly(g, [[bx, by], top, [tx, ty]], up);
  poly(g, [[bx, by], bot, [tx, ty]], down);
}

// n 本を -1〜1 に等しくならべる（1本はまん中）
export const spread = (n) => (n === 1 ? [0] : Array.from({ length: n }, (_, i) => -1 + (2 * i) / (n - 1)));

// 葉の形：根もと→先の線の両がわを、まん中で w だけふくらませる
function leaf(g, x0, y0, x1, y1, w, v) {
  const n = Math.hypot(x1 - x0, y1 - y0) || 1, px = (-(y1 - y0) / n) * w, py = ((x1 - x0) / n) * w;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  poly(g, [[x0, y0], [mx + px, my + py], [x1, y1], [mx - px, my - py]], v);
}

// 形を描いたあと、まわりに1ピクセルの輪郭・左上を明るく・右下を影に（光は左上）
export function finish(g) {
  const out = grid();
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const v = g[y][x];
      if (v) {
        out[y][x] = v;
        if (v === M) {
          const up = y > 0 ? g[y - 1][x] : 0, left = x > 0 ? g[y][x - 1] : 0;
          const down = y < SIZE - 1 ? g[y + 1][x] : 0, right = x < SIZE - 1 ? g[y][x + 1] : 0;
          if (!up || !left) out[y][x] = L;
          else if (!down || !right) out[y][x] = S;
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

// ---- 頭まわり（どの体型も共通） ----
// 頭の形 → 半径。side は横向き（四足）で、long は鼻先が前へのびる
export function headRadii(shape, hr, side = false) {
  if (shape === 'long') return side ? [hr * 1.35, Math.max(1.5, hr * 0.75)] : [Math.max(1.5, hr * 0.8), hr * 1.25];
  if (shape === 'flat') return [hr * 1.3, Math.max(1.5, hr * 0.65)];
  return [hr, hr];
}

// 頭（軟体・浮遊は胴が頭がわり）と、その上の物：えらビレ・花びら・角・とさか。最後に頭を描いて根もとを隠す
export function headStack(g, x, y, rx, ry, o = {}) {
  const { horn = 0, crest = 0, fin = 0, petals = 0, side = false, leafy = false } = o;
  if (fin) for (const s of [-1, 1]) poly(g, [[x + s * (rx - 1), y - 1], [x + s * (rx - 1), y + 1], [cx(x + s * (rx + fin)), y - R(fin * 0.6)]], A);
  if (petals) {
    const pr = 1 + petals * 0.12;
    for (let k = 0; k < 6; k++) {
      const a = (-90 + k * 60) * (Math.PI / 180);
      ellipse(g, x + Math.cos(a) * (rx + pr * 0.3), y + Math.sin(a) * (ry + pr * 0.3), pr, pr, A);
    }
  }
  if (horn) {
    const top = y - ry + 1 - horn;
    if (side) {
      line(g, x + R(rx * 0.3), y, cx(x + R(rx * 0.3) + R(horn * 0.6)), top, L, horn >= 3 ? 2 : 1);
      if (horn >= 3) line(g, x - R(rx * 0.2), y, x - R(rx * 0.2) + R(horn * 0.3), top + 1, L);
    } else for (const s of [-1, 1]) {
      const bx = x + s * R(rx * 0.5), tx = cx(bx + s * R(horn * 0.45));
      const my = R((y + top) / 2);
      line(g, bx, y, R((bx + tx) / 2), my, L, horn >= 3 ? 2 : 1);
      line(g, R((bx + tx) / 2), my, tx, top, L);
    }
  }
  if (crest) {
    const top = R(y - ry);
    if (side) [1, 2, crest, crest - 1].forEach((h, i) => line(g, x + 1 - i, y, x + 1 - i, top - h, A));
    else for (let dx = -2; dx <= 2; dx++) if (crest - Math.abs(dx) > 0) line(g, x + dx, y, x + dx, top - (crest - Math.abs(dx)), A);
  }
  ellipse(g, x, y, rx, ry, M);
  // 葉のかたまり：上半分のふちを小さな丸でもこもこに
  if (leafy) { const br = Math.max(1.2, Math.min(rx, ry) * 0.42); for (const a of [-160, -115, -65, -20]) ellipse(g, x + Math.cos(a * Math.PI / 180) * rx * 0.8, y + Math.sin(a * Math.PI / 180) * ry * 0.8, br, br, M); }
}

// 頭まわりが中心から上へ何ピクセル出るか（描いて測る）
function measureUp(o, rx, ry) {
  const g = grid();
  headStack(g, 16, 16, rx, ry, o);
  for (let y = 0; y < SIZE; y++) if (g[y].some(Boolean)) return 16 - y;
  return 0;
}
// 頭の上が limit 行より上へ出るなら、角を短くする（とさか・頭の形はそのまま）
export function fitHorn(o, rx, ry, room) {
  const h = { ...o };
  let up = measureUp(h, rx, ry);
  while (h.horn > 0 && up > room) { h.horn--; up = measureUp(h, rx, ry); }
  return { o: h, up };
}

// 葉（光合成）の生えぎわ：だ円の上のふち（t は -1〜1 の横の位置）から1ピクセル内がわ。[x, y, 向き（度・-90 が真上）]
export const rim = (x, y, rx, ry, t, deg) => [x + t * rx, y - ry * Math.sqrt(1 - t * t) + 1, deg];

// 2本ずつ扇形に広がる翼（二足・結晶）
function fanWings(g, x, y, wing) {
  for (let i = 0; i < wing; i++) { line(g, x - 2, y, x - 2 - i, y - wing + i, A); line(g, x + 2, y, x + 2 + i, y - wing + i, A); }
}

// ---- 二足（正面）：歩く＝足を交互に上げる・胴が1ピクセル上下 ----
function biped({ g, d, p }) {
  const bm = d.bm || 1, ry = bm === 1 ? Math.min(R(d.bh), 7) : Math.min(R(d.bh * bm), bm > 1 ? 8 : 7), bw = d.bw; // ルール版19：胴の長さ（正面は 胴の高さ）
  const [hrx, hry] = headRadii(d.shape, d.hr);
  // 頭の中心 = 胴の上 - hry + 1。頭まわりの上が 2 行目より下（歩くと 1 行目）に入る位置まで胴を下げる
  const nk = d.neck || 0; // ルール版13：首（頭が上へ）。入らない時は短く
  const { o, up } = fitHorn({ horn: d.horn, crest: d.crest, fin: d.fin }, hrx, hry, GROUND - 2 * ry - R(hry) - 1 - nk);
  const base = ry + R(hry) + up + 1, by0 = Math.min(GROUND - ry, Math.max(GROUND - d.legLen - ry, base + nk)), nkU = Math.max(0, Math.min(nk, by0 - base));
  const leg = GROUND - (by0 + ry); // 見えている脚の長さ
  const bob = leg > 0 ? p.bob : 0, x = 16 + (leg > 0 ? 0 : p.step); // 脚がない子は左右にゆれる
  const by = by0 + bob;
  if (leg > 0) for (const s of [-1, 1]) {
    const lifted = p.step === -s; // step 1 → 左足、-1 → 右足を上げる
    line(g, x + s * bw * 0.45, by + ry - 1, x + s * bw * 0.45, lifted ? GROUND - Math.min(2, leg) : GROUND, M, lw(d, 2));
  }
  const sw = p.swim || 0; // 12/10 泳ぐこま：尾とヒレをふる（ほかの動きでは 0＝前と同じ絵）
  if (d.tail) limb(g, x, by + ry - 2, cx(x - d.tail), by + ry - 1 - R(d.tail / 2) + sw, M, d);
  ellipse(g, x, by, bw * 0.75, ry, M);
  if (d.hump) { const a = Math.abs(d.hump); ellipse(g, x, by + (d.hump < 0 ? -1 : 1) * ry * 0.45, bw * 0.75 + a * 0.6, ry * 0.6, M); } // ルール版19：肩が広い（-）・腰が広い（+）
  if (d.arm) for (const s of [-1, 1]) {
    const sx = bw * 0.7, sw = p.step * s;
    if (d.arms4) {
      line(g, x + s * sx, by - 1, cx(x + s * (sx + d.arm)), by - 3 + sw, M, lw(d, 1));
      line(g, x + s * sx, by + 1, cx(x + s * (sx + d.arm * 0.8)), by + 4 - sw, M, lw(d, 1));
    } else line(g, x + s * sx, by - 1, cx(x + s * (sx + d.arm)), by + 2 + sw, M, lw(d, 1));
  }
  if (d.wing) fanWings(g, x, by - 2, Math.min(d.wing, by0 - 4));
  const hy = by - ry - R(hry) + 1 - nkU;
  if (nkU) line(g, x, by - ry + 1, x, hy + R(hry) - 1, M, lw(d, 2));
  headStack(g, x, hy, hrx, hry, o);
  const sprout = [[x - 1, hy - hry + 1, -115], [x + 1, hy - hry + 1, -65], rim(x, by, bw * 0.75, ry, -0.65, -140), rim(x, by, bw * 0.75, ry, 0.65, -40), [x, hy - hry + 1, -90]];
  const an = { side: false, body: [x, by, bw * 0.75, ry], head: [x, hy, hrx, hry], legs: leg > 0 ? 2 : 0, horns: o.horn ? 2 : 0, hang: [x, hy + R(hry) - 1, hrx * 0.6],
    wing: d.wing ? ['fan', x, by - 2, Math.min(d.wing, by0 - 4)] : null, tail: d.tail ? [x, by + ry - 2, cx(x - d.tail), by + ry - 1 - R(d.tail / 2) + sw] : null };
  return { eye: [x, hy, hrx], area: [x - bw, by - ry, x + bw, by + ry], sprout, an };
}

// ---- 四足（横向き・頭は右）：歩く＝対角の脚を前後に・胴が1ピクセル上下 ----
function quad({ g, dna, d, p }) {
  const bm = d.bm || 1, ry = Math.min(R(3 + dna.bodyH * 3), 6), rx = bm === 1 ? Math.min(5 + dna.bodyW * 5, 10) : Math.min((5 + dna.bodyW * 5) * bm, 11); // ルール版19：胴の長さ
  const legs = d.legLen;
  const cy0 = GROUND - legs - ry + (legs ? 1 : 0);
  const bob = legs ? p.bob : 0, cxx = 15 + (legs ? 0 : p.step);
  const cy = cy0 + bob;
  const [hrx, hry] = headRadii(d.shape, d.hr, true);
  const nk = d.neck || 0; // ルール版13：首（頭が上へ・少し前へ。キリンのように）
  const { o, up } = fitHorn({ horn: d.horn, crest: d.crest, side: true }, hrx, hry, cy0 - ry - 2 - nk);
  const po = d.po || 0, low = Math.max(0, -po); // ルール版19：頭の高さ（下げた頭は少し前へ）
  const hy = Math.max(Math.min(cy0 - ry - nk - po, cy0 + ry - 2), up + 2) + bob;
  const hx = Math.min(R(cxx + rx + hrx - 2 + nk * 0.25 + low * 0.5), Math.floor(29.5 - hrx));
  if (legs) [-0.7, -0.35, 0.35, 0.7].forEach((f, i) => {
    const off = (i % 2 ? -1 : 1) * p.step;
    line(g, cxx + rx * f, cy + ry - 1, cxx + rx * f + off, off > 0 ? GROUND - 1 : GROUND, M, lw(d, 2));
  });
  const sw = p.swim || 0; // 12/10 泳ぐこま：尾を上下に・背ビレを前後に（ほかの動きでは 0）
  if (d.tail) limb(g, cxx - rx, cy - 1, cx(cxx - rx - d.tail), cy - 1 - R(d.tail / 2) + sw, M, d);
  if (d.wing) { const w = Math.min(d.wing, cy0 - ry - 2); for (let i = 0; i < w; i++) line(g, cxx, cy - ry + 1, cxx - i, cy - ry + 1 - w + i, A); }
  if (d.fin) { const fx = R(cxx - rx * 0.45), fy = cy - ry + 1; poly(g, [[fx - 1, fy], [fx + d.fin, fy], [fx - 1 - sw, fy - d.fin]], A); }
  ellipse(g, cxx, cy, rx, ry, M);
  humpSide(g, cxx, cy, rx, ry, d.hump, M); // ルール版19：前が太い（-）・うしろが太い（+）
  limb(g, cxx + rx - 2, cy - 1, hx, hy + 1, M, d, 2);
  headStack(g, hx, hy, hrx, hry, o);
  if (d.arm) {
    line(g, cxx + rx * 0.5, cy - ry + 1, cx(cxx + rx * 0.5 + d.arm), cy - ry - d.arm + 2, M, lw(d, 1));
    if (d.arms4) line(g, cxx + rx * 0.15, cy - ry + 1, cx(cxx + rx * 0.15 + d.arm * 0.8), cy - ry - R(d.arm * 0.8) + 2, M, lw(d, 1));
  }
  const sprout = [rim(cxx, cy, rx, ry, -0.4, -120), rim(cxx, cy, rx, ry, 0.1, -95), rim(cxx, cy, rx, ry, -0.75, -150), rim(cxx, cy, rx, ry, 0.5, -75), [hx, hy - hry + 1, -95]];
  const an = { side: true, body: [cxx, cy, rx, ry], head: [hx, hy, hrx, hry], legs: legs ? 4 : 0, horns: o.horn ? (o.horn >= 3 ? 2 : 1) : 0, hang: [hx, hy + R(hry) - 1, hrx * 0.5],
    wing: d.wing ? ['back', cxx, cy - ry + 1, Math.min(d.wing, cy0 - ry - 2)] : null, tail: d.tail ? [cxx - rx, cy - 1, cx(cxx - rx - d.tail), cy - 1 - R(d.tail / 2) + sw] : null };
  return { eye: [hx, hy, Math.min(hrx, d.hr)], area: [cxx - rx, cy - ry, cxx + rx, cy + ry], sprout, an };
}

// ---- 軟体（地面をはう）：はう＝つぶれて横に広がる → 縦にのびる ----
function blob({ g, dna, d, p }) {
  let ry = 5 + dna.bodyH * 4, rx = 6 + dna.bodyW * 5;
  if (d.shape === 'long') { ry += 1.5; rx -= 1; } else if (d.shape === 'flat') { ry -= 1.5; rx += 1; }
  ry = Math.max(3, Math.min(R(ry), 9) - p.squash); rx += p.squash;
  const x = 16, cy = GROUND - ry;
  const tn = d.tentN ?? 3, tw = tn > 3 ? 0.8 : 0.5; // 触手の数（tentN は parts から・ないときは3本）。多いと広げる（先は枠の中）
  const sw = p.swim || 0; // 12/10 泳ぐこま：触手の先とヒレをふる（ほかの動きでは 0）
  if (d.tent) for (const i of spread(tn)) { const tx = x + i * (rx * tw + d.tent * 0.6) + sw; line(g, x + i * rx * tw, cy, tn > 3 ? cx(tx) : tx, cy - ry - d.tent * 0.6 + 2, A); }
  if (d.arm) for (const s of [-1, 1]) {
    line(g, x + s * (rx - 1), cy, cx(x + s * (rx + d.arm)), cy - 2, M);
    if (d.arms4) line(g, x + s * (rx - 1), cy + R(ry * 0.4), cx(x + s * (rx + d.arm * 0.7)), cy + R(ry * 0.4) - 1, M);
  }
  if (d.fin) for (const s of [-1, 1]) {
    const fy = cy + R(ry * 0.45);
    poly(g, [[x + s * (rx - 1), fy - 1], [x + s * (rx - 1), fy + 1], [cx(x + s * (rx + d.fin)), fy + 1 - R(d.fin * 0.6) - sw]], A);
  }
  headStack(g, x, cy, rx, ry, { horn: d.horn, crest: d.crest });
  const sprout = [rim(x, cy, rx, ry, -0.3, -115), rim(x, cy, rx, ry, 0.3, -65), rim(x, cy, rx, ry, 0, -90), rim(x, cy, rx, ry, -0.65, -145), rim(x, cy, rx, ry, 0.65, -35)];
  const e = [x, cy, rx, ry], an = { side: false, body: e, head: e, legs: 0, horns: d.horn ? 2 : 0, wing: null, tail: null };
  return { eye: [x, cy - R(ry / 3), 3], area: [x - rx, cy - ry, x + rx, cy + ry], sprout, an };
}

// ---- 浮遊（地面につかない）：ただよう＝上下にゆれる・触手の先がゆれる・翼が開閉 ----
function floater({ g, dna, d, p }) {
  const rr = Math.min(5 + (dna.bodyW + dna.bodyH) * 2, 9);
  let rx = rr, ry = rr;
  if (d.shape === 'long') { rx = rr * 0.8; ry = Math.min(rr * 1.15, 10); } else if (d.shape === 'flat') { rx = Math.min(rr * 1.25, 10); ry = Math.max(3, rr * 0.65); }
  const { o, up } = fitHorn({ horn: d.horn, crest: d.crest }, rx, ry, 11);
  const cy0 = Math.max(13, up + 3), cy = cy0 + p.bob, ryi = R(ry);
  const room = SIZE - 3 - cy0 - ryi; // 下へのびる物が使える長さ（下へゆれても枠の中）
  const tent = Math.min(d.tent, room), tail = Math.min(d.tail, room);
  const [tw, tt] = (d.tentN ?? 3) > 3 ? [0.75, 0.95] : [0.5, 0.7];
  if (tent >= 2) for (const i of spread(d.tentN ?? 3)) line(g, 16 + i * rx * tw, cy + ryi - 1, 16 + i * rx * tt + p.sway, cy + ryi + tent, A);
  let wg = null;
  if (d.wing) {
    const wr = d.wing * 0.6, wo = Math.min(rx + d.wing, 13.5) - wr, wh = Math.max(2, d.wing * 0.35) + p.flap;
    ellipse(g, 16 - wo, cy, wr, wh, A); ellipse(g, 16 + wo, cy, wr, wh, A);
    wg = ['side', 16, cy, wo, wr, wh];
  }
  if (d.arm) for (const s of [-1, 1]) {
    line(g, 16 + s * (rx - 1), cy + 1, cx(16 + s * (rx + d.arm)), cy + 3, M);
    if (d.arms4) line(g, 16 + s * (rx - 1), cy + 3, cx(16 + s * (rx + d.arm * 0.8)), cy + 6, M);
  }
  if (d.fin) for (const s of [-1, 1]) {
    const fy = cy + R(ry * 0.35);
    poly(g, [[16 + s * (rx - 1), fy - 1], [16 + s * (rx - 1), fy + 1], [cx(16 + s * (rx + d.fin)), fy + R(d.fin * 0.4) - (p.swim || 0)]], A);
  }
  if (tail >= 2) line(g, 16, cy + ryi - 1, 16 + tail * 0.4 + p.sway, cy + ryi + tail, M);
  headStack(g, 16, cy, rx, ry, o);
  const sprout = [rim(16, cy, rx, ry, -0.3, -115), rim(16, cy, rx, ry, 0.3, -65), rim(16, cy, rx, ry, 0, -90), rim(16, cy, rx, ry, -0.65, -145), rim(16, cy, rx, ry, 0.65, -35)];
  const e = [16, cy, rx, ry], an = { side: false, float: true, body: e, head: e, legs: 0, horns: o.horn ? 2 : 0, wing: wg,
    tail: tail >= 2 ? [16, cy + ryi - 1, 16 + tail * 0.4 + p.sway, cy + ryi + tail] : null };
  return { eye: [16, cy - R(ry / 3), 3], area: [16 - rx, cy - ry, 16 + rx, cy + ry], sprout, an };
}

// ---- 植物状：根（動かない）・茎の胴・頭は花や葉のかたまり・葉っぱの腕。ゆれる＝上だけ左右へ ----
function plantoid({ g, dna, d, p }) {
  const hr = 3.5 + dna.headSize * 2.5;
  const [hrx, hry] = d.shape === 'long' ? [hr * 0.8, hr * 1.3] : d.shape === 'flat' ? [Math.min(hr * 1.5, 8), Math.max(2, hr * 0.6)] : [hr, hr];
  const { o, up } = fitHorn({ horn: d.horn, crest: d.crest, petals: d.wing, leafy: !d.wing }, hrx, hry, GROUND - 8 - R(hry));
  const stem = clamp(8 + R(dna.bodyH * 8), R(hry) + 5, GROUND - 3 - up); // 茎が頭の下に 5 ピクセルは見える
  const hy = GROUND - 1 - stem, tx = 16 + p.lean, neck = hy + R(hry);
  const stemX = (y) => 16 + (p.lean * (GROUND - y)) / (GROUND - hy);
  const rw = 3 + R(dna.bodyW * 3);
  for (const s of [-1, 1]) { line(g, 16 + s, GROUND - 2, 16 + s * rw, GROUND, M); line(g, 16, GROUND - 1, 16 + s * R(rw * 0.5), GROUND, M); }
  line(g, 16, GROUND, tx, hy, M, dna.bodyW > 0.55 ? 3 : 2);
  if (d.arm) for (const [t, k] of d.arms4 ? [[0.35, 1], [0.7, 0.75]] : [[0.5, 1]]) {
    const ly = Math.min(GROUND - 2, R(neck + (GROUND - neck) * t)), len = Math.max(2, d.arm * k), sx = stemX(ly);
    for (const s of [-1, 1]) leaf(g, sx + s, ly, cx(sx + s * (1 + len)), ly - R(len * 0.6), Math.max(1, len * 0.3), M);
  }
  if (d.tent) for (const s of d.tentN ? spread(d.tentN).map((i) => i || 0.4) : [-1, 1]) { // まん中の1本は茎にかくれないよう少しずらす
    const vx = tx + s * R(hrx * 0.6), vy = hy + R(hry * 0.6);
    line(g, vx, vy, cx(vx + s - p.lean), vy + Math.min(d.tent, R((GROUND - vy) * 0.6)), M); // 地面までは垂れない
  }
  if (d.fin) for (const s of [-1, 1]) poly(g, [[tx, neck - 1], [tx + s * R(hrx * 0.7), neck - 1], [cx(tx + s * (R(hrx * 0.4) + d.fin)), Math.min(GROUND - 1, neck + R(d.fin * 0.6))]], A);
  headStack(g, tx, hy, hrx, hry, o);
  const sy = R(neck + (GROUND - neck) * 0.25); // 茎の上のほう
  const sprout = [[tx - 1, hy - hry + 1, -115], [tx + 1, hy - hry + 1, -65], [tx, hy - hry + 1, -90], [stemX(sy), sy, -160], [stemX(sy), sy, -20]];
  const e = [tx, hy, hrx, hry], an = { side: false, body: e, head: e, legs: 0, horns: o.horn ? 2 : 0, wing: d.wing ? ['petal', tx, hy, hrx, hry, d.wing] : null, tail: null, root: rw };
  return { eye: [tx, hy, hrx * 0.8], area: [tx - hrx, hy - hry, tx + hrx, hy + hry], sprout, an };
}

// ---- 結晶状：角ばった胴・とがった突起・GLOW の芯。またたく＝芯の光だけが変わる ----
function crystal({ g, dna, d, p }) {
  let h = R(9 + dna.bodyH * 7);
  const m = 3 + R(dna.bodyW * 4), b = Math.max(2, m - 2), x = 16;
  if (d.shape === 'long') h += 2; else if (d.shape === 'flat') h = Math.max(8, h - 2);
  const gm = GROUND - R(h * 0.4), gt = GROUND - h, gs = GROUND - R(h * 0.78);
  // 左のふち（下 → 上）の [半はば, 行]。long はとがった破片、flat は上が平ら、ほかは宝石のように肩から先へ
  const chain = d.shape === 'long' ? [[b, GROUND], [m, gm], [0, gt]]
    : d.shape === 'flat' ? [[b, GROUND], [m, gm], [m - 1, gt]]
    : [[b, GROUND], [m, gm], [Math.max(1, R(m * 0.6)), gs], [0, gt]];
  const half = (y) => {
    for (let i = 1; i < chain.length; i++) {
      const [w0, y0] = chain[i - 1], [w1, y1] = chain[i];
      if (y >= y1) return w0 + ((w1 - w0) * (y0 - y)) / (y0 - y1);
    }
    return chain[chain.length - 1][0];
  };
  // 横の突起：数と長さは角の発達度で。位置は個体ごとに決まる（こまでは変わらない）
  const rs = makeRng('creature-draw', dna.seed, 'spikes');
  const n = 2 + (d.horn ? R(dna.hornDev * 3) : 0), len = d.horn ? d.horn + 1 : 2;
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1, y = R(gt + 3 + rs.next() * Math.max(0, GROUND - 3 - gt - 3)), hw = half(y);
    poly(g, [[x + s * (hw - 1), y - 2], [x + s * (hw - 1), y + 1], [cx(x + s * (hw + len)), Math.max(2, y - R(len * 0.8))]], M);
  }
  if (d.crest) {
    const sw = chain.length > 3 ? chain[2][0] : 0;
    poly(g, [[x - 1, gt + 1], [x + 1, gt + 1], [x, gt + 1 - d.crest]], M);
    for (const s of [-1, 1]) poly(g, [[x + s * sw - 1, gs + 1], [x + s * sw + 1, gs + 1], [x + s * (sw + 1), gs + 2 - d.crest]], M);
  }
  if (d.wing) fanWings(g, x, gs + 2, Math.min(d.wing, gs));
  if (d.fin) for (const s of [-1, 1]) poly(g, [[x + s * b, GROUND], [x + s * b, GROUND - 2], [cx(x + s * (b + d.fin + 1)), GROUND - R(d.fin * 0.3)]], A);
  if (d.arm) for (const s of [-1, 1]) { // 破片の腕：胴の上のほうから外へつき出す、2色の面のひし形の結晶（曲がる管や取っ手に見えないように、まっすぐ）
    const up = s < 0 ? L : M, down = s < 0 ? M : S; // 光は左上：上の面が明るい
    const ay = Math.min(gm - 1, gs + 1);
    shardLimb(g, x + s * Math.max(0, R(half(ay)) - 1), ay, s, 4 + d.arm * 0.9, [1, 0.3], up, down);
    if (d.arms4) { const ly = Math.min(gm, ay + 4); shardLimb(g, x + s * Math.max(0, R(half(ly)) - 1), ly, s, 3 + d.arm * 0.6, [1, 0.85], up, down); }
  }
  // 胴：左の面は明るく、右の面は影（光は左上）
  const face = (px) => (px < x - R(m * 0.4) ? L : px > x + R(m * 0.4) ? S : M);
  const left = chain.map(([w, y]) => [x - w, y]);
  const right = chain.map(([w, y]) => [x + w, y]).reverse();
  poly(g, [...left, ...right], face);
  // 芯：こまで大きさと明るさが変わる（1 → 2 → 1 → 0）
  const cy = GROUND - R(h * 0.33) - 1, r = p.glow === 2 ? 2 : 1;
  for (let dy = -r; dy <= r; dy++) for (let dx = Math.abs(dy) - r; dx <= r - Math.abs(dy); dx++) put(g, x + dx, cy + dy, p.glow === 0 && (dx || dy) ? A : GL);
  const sh = Math.max(1, R(half(gs)) - 1); // 肩
  const sprout = [[x - 1, gt + 2, -112], [x + 1, gt + 2, -68], [x - sh, gs + 1, -145], [x + sh, gs + 1, -35], [x, gt + 1, -90]];
  const e = [x, gm, m, gm - gt], an = { side: false, body: e, head: e, legs: 0, horns: 0, wing: d.wing ? ['fan', x, gs + 2, Math.min(d.wing, gs)] : null, tail: null, base: b,
    neck: [x, GROUND - R(h * 0.72), m * 0.75, Math.max(2, R(h * 0.22))] };
  return { eye: [x, GROUND - R(h * 0.72), Math.max(2, m * 0.6)], area: [x - m, gt, x + m, GROUND], sprout, an };
}

// ---- ルール版13（12/10 しょーくん「ヘビでも鳥でもキリンでも架空生物でも」）：ヘビ・鳥・魚。どれも横向きで頭は右 ----
// ヘビ：長い体が波のようにくねる（こまで波がうしろへ流れる）。しっぽが長いほど体が長い・首があると頭を持ちあげる（コブラのよう）
//       翼があると背に（竜のよう）・脚の部品があると腹の下に小さな脚がならぶ（ムカデのよう・creature.js の legX）
function serpent({ g, dna, d, p }) {
  const r = (1.4 + dna.bodyH * 1.4) * (d.lw > 0 ? 1.3 : d.lw < 0 ? 0.78 : 1), x0 = clamp(6 - R((d.tail || 0) * 0.6) - (d.bm > 1 ? R((d.bm - 1) * 12) : 0), 2, 6), x1 = 22 - R(dna.headSize * 2) - (d.bm < 1 ? R((1 - d.bm) * 16) : 0); // ルール版19：太さ・長さ
  const ph = ((p.ph || 0) * Math.PI) / 2, amp = 1 + dna.bodyW * 1.2, k = 0.6, N = x1 - x0, lift = d.legN ? 3 : 0; // lift：脚の上に体（ムカデのよう）
  const rr = (x) => r * (0.4 + 0.6 * Math.min(1, ((x - x0) / N) * 1.7)); // しっぽへ細く
  const cy = (x) => GROUND + 0.5 - lift - rr(x) - amp * (0.5 + 0.5 * Math.sin(ph - (x - x0) * k)); // 波の谷は地面につく
  const [hrx, hry] = headRadii(d.shape, 1.7 + dna.headSize * 1.5, true), ye = cy(x1);
  const { o, up } = fitHorn({ horn: d.horn, crest: d.crest, side: true }, hrx, hry, ye - 3 - (d.neck || 0));
  const hy = R(Math.max(ye - 1 - (d.neck || 0), up + 2)), hx = Math.min(R(x1 + hrx), Math.floor(29.5 - hrx));
  const pts = [];
  if (d.wing) { const xw = R(x0 + N * 0.62), yw = R(cy(xw) - rr(xw)) + 1, w = Math.min(d.wing + 1, yw - 3); if (w > 1) for (let i = 0; i < w; i++) line(g, xw, yw, xw - i, yw - w + i, A); }
  if (d.fin) { const xf = R(x0 + N * 0.45), yf = R(cy(xf) - rr(xf)) + 1; poly(g, [[xf - 2, yf], [xf + 2, yf], [xf - 2, yf - 1 - R(d.fin * 0.6)]], A); }
  for (let x = x0; x <= x1; x += 0.5) { ellipse(g, x, cy(x), rr(x), rr(x), M); if (x % 2 === 0) pts.push([x, cy(x), rr(x)]); }
  limb(g, x1, ye, hx - 1, hy + 1, M, d, 2); // 首（頭のつけね）
  if (d.arm) line(g, x1 - 2, R(cy(x1 - 2) - rr(x1 - 2)) + 1, cx(x1 - 2 + d.arm * 0.7), R(cy(x1 - 2)) - d.arm, M);
  headStack(g, hx, hy, hrx, hry, o);
  const mid = x0 + R(N * 0.6), sprout = [0.3, 0.5, 0.7, 0.85, 0.6].map((t, i) => { const x = R(x0 + N * t); return [x, R(cy(x) - rr(x)) + 1, [-110, -90, -70, -95, -80][i]]; });
  const an = { side: true, body: [mid, cy(mid), N * 0.45, rr(mid)], head: [hx, hy, hrx, hry], legs: 0, horns: o.horn ? 1 : 0, hang: [hx, hy + R(hry) - 1, hrx * 0.5],
    wing: null, tail: null, pts };
  return { eye: [hx, hy, Math.min(hrx, 2)], area: [x0, Math.min(hy - hry, GROUND - 2 * r - amp), hx + hrx, GROUND], sprout, an };
}

// 鳥：まるい胴・細い2本の脚・小さなくちばし・たたんだ翼と尾羽。首が長いと頭が高い（サギやダチョウのよう）
//     飛ぶこま（p.air）：脚をたたみ、翼を上下に（窓で空を飛ぶ時）
function avian({ g, dna, d, p }) {
  const bm = d.bm || 1, ry = Math.min(R(2.5 + dna.bodyH * 2.5), 5), rx = bm === 1 ? Math.min(3.5 + dna.bodyW * 3.5, 7) : Math.min((3.5 + dna.bodyW * 3.5) * bm, 8), air = !!p.air; // ルール版19：胴の長さ
  const legs = Math.max(2, d.legLen || 0), cy0 = GROUND - legs - ry + 1, cy = cy0 + (air ? 0 : p.bob), cxx = 14;
  const [hrx, hry] = headRadii(d.shape, 1.5 + dna.headSize * 1.4, true), nk = d.neck || 0;
  const { o, up } = fitHorn({ horn: d.horn, crest: d.crest, side: true }, hrx, hry, cy0 - ry - 3 - nk);
  const po = d.po || 0; // ルール版19：頭の高さ
  const hy = Math.max(Math.min(cy0 - ry - 1 - nk - po, cy0 + ry - 2), up + 2) + (air ? 0 : p.bob), hx = Math.min(R(cxx + rx + hrx * 0.6 + nk * 0.2 + Math.max(0, -po) * 0.5), Math.floor(27.5 - hrx));
  if (!air) for (const s of [-1, 1]) { // 脚：ひざなしの細い線・つま先
    const lx = cxx + s * 1, off = p.step * s, fy = off > 0 ? GROUND - 1 : GROUND;
    line(g, lx, cy + ry - 1, lx + off, fy, S, d.lw > 0 ? 2 : 1); put(g, lx + off + 1, fy, S);
  } else line(g, cxx - 1, cy + ry - 1, cxx - 3, cy + ry, S); // たたんだ脚
  const tl = 2 + R((d.tail || 0) * 0.6), tx = cxx - rx + 1, tyy = cy - 1; // 尾羽
  for (const [dx, dy, v] of [[-tl, -R(tl * 0.5), M], [-tl, 0, A], [-R(tl * 0.8), R(tl * 0.35), M]]) line(g, tx, tyy, cx(tx + dx), Math.min(GROUND - 1, tyy + dy), v);
  limb(g, cxx + rx - 2, cy - 1, hx - 1, hy + 1, M, d, 2); // 首
  ellipse(g, cxx, cy, rx, ry, M);
  humpSide(g, cxx, cy, rx, ry, d.hump, M); // ルール版19
  const W = Math.max(2, d.wing || 0), sx = cxx + 1, sy = cy - ry + 2;
  if (air) { const k = [0.2, 1, 0.2, -0.6][((p.ph || 0) % 4 + 4) % 4], ty = Math.max(2, R(sy - W * 1.2 * k)); poly(g, [[sx + 1, sy], [sx - 2, sy + 1], [cx(sx - 2 - W), ty]], A); }
  else if (!d.look) ellipse(g, cxx - 1, cy - 0.5, Math.max(1.5, rx * 0.55 + W * 0.15), Math.max(1, ry * 0.55), A); // たたんだ翼
  else { // 12/12 窓の見た目だけ（d.look）：たたんだ翼は 体の影の色＋上のふちに差し色の1本（差し色が緑の星で、翼が大きな葉っぱに見えて 鳥が葉の塊に見えた）
    const wrx = Math.max(1.5, rx * 0.55 + W * 0.15), wry = Math.max(1, ry * 0.55), wy = cy - 0.5;
    ellipse(g, cxx - 1, wy, wrx, wry, S);
    line(g, R(cxx - 1 - wrx), R(wy - wry * 0.2), R(cxx - 1 + wrx * 0.5), R(wy - wry), A);
  }
  if (d.arm) line(g, cxx + rx - 1, cy + 1, cx(cxx + rx - 1 + d.arm * 0.6), cy + 1 + R(d.arm * 0.4), M);
  if (d.fin) poly(g, [[cxx - 1, cy + ry - 1], [cxx + 2, cy + ry - 1], [cxx - 2, Math.min(GROUND - 1, cy + ry + R(d.fin * 0.5))]], A);
  headStack(g, hx, hy, hrx, hry, o);
  const bl = 1 + R(dna.headSize), bx0 = hx + R(hrx) - 1; // 小さなくちばし（部品のくちばしは creature.js の beakX）
  poly(g, [[bx0, hy - 1], [bx0, hy + 1], [Math.min(SIZE - 3, bx0 + bl + 1), hy]], A);
  const sprout = [rim(cxx, cy, rx, ry, -0.4, -120), rim(cxx, cy, rx, ry, 0.1, -95), rim(cxx, cy, rx, ry, -0.75, -150), rim(cxx, cy, rx, ry, 0.5, -75), [hx, hy - hry + 1, -95]];
  const an = { side: true, body: [cxx, cy, rx, ry], head: [hx, hy, hrx, hry], legs: air ? 0 : 2, horns: o.horn ? (o.horn >= 3 ? 2 : 1) : 0, hang: [hx, hy + R(hry) - 1, hrx * 0.5],
    wing: ['back', sx, sy, W], tail: [tx, tyy, cx(tx - tl), tyy - R(tl * 0.5)], air };
  return { eye: [hx, hy, Math.min(hrx, 1.6)], area: [cxx - rx, cy - ry, cxx + rx, cy + ry], sprout, an };
}

// 魚：つぶれた だ円の体・尾びれ・背びれ・胸びれ。泳ぐ＝尾びれをふる（いつもの動き）。翼があると長い胸びれ（トビウオのよう）
function fish({ g, dna, d, p }) {
  const bm = d.bm || 1, ry = Math.min(R(2.5 + dna.bodyH * 3), 6), rx = bm === 1 ? Math.min(6 + dna.bodyW * 4, 10) : Math.min((6 + dna.bodyW * 4) * bm, 11), cxx = 16, cy = GROUND - ry - (d.legN ? 3 : 0), sw = p.swim || 0; // 脚がある魚は体を上げる
  const tl = clamp(3 + R((d.tail || 2) * 0.5), 3, 6), tx = R(cxx - rx + 1);
  poly(g, [[tx, cy], [cx(tx - tl), Math.max(2, cy - tl + sw)], [cx(tx - tl + 1), Math.min(GROUND, cy + R(tl * 0.7) + sw)]], A); // 尾びれ
  const df = 1 + R(d.fin ? d.fin * 0.8 : 1); poly(g, [[cxx - 3, cy - ry + 1], [cxx + 2, cy - ry + 1], [cxx - 3 - sw, Math.max(2, cy - ry - df)]], A); // 背びれ
  if (d.wing) poly(g, [[cxx + 1, cy], [cxx + 3, cy + 1], [cx(cxx - 2 - d.wing), Math.max(2, cy - 2 - R(d.wing * 0.4) - sw)]], A);
  ellipse(g, cxx, cy, rx, ry, M);
  if (d.hump) ellipse(g, cxx + (d.hump < 0 ? 1 : -1) * rx * 0.4, cy, rx * 0.6, Math.min(ry + Math.abs(d.hump) * 0.5, GROUND - cy), M); // ルール版19：頭が太い（-）・うしろが太い（+）
  poly(g, [[cxx + 2, cy + 1], [cxx + 4, cy + 1], [cxx + 1 - sw, Math.min(GROUND - 1, cy + 2 + R(ry * 0.3))]], A); // 胸びれ
  if (d.arm) line(g, cxx + R(rx * 0.5), cy + R(ry * 0.6), cx(cxx + R(rx * 0.5) + d.arm * 0.6), Math.min(GROUND, cy + ry), M);
  const hx = cxx + R(rx * 0.55), hy = cy - R(ry * 0.25), hrx = rx * 0.45, hry = Math.max(1.5, ry * 0.7);
  const o = fitHorn({ horn: d.horn, crest: d.crest, side: true }, hrx, hry, hy - 2).o;
  if (o.horn || o.crest) { const t = grid(g.floor); headStack(t, hx, hy, hrx, hry, o); for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (t[y][x] && !g[y][x]) g[y][x] = t[y][x]; } // 角ととさか（頭は体の前のほう）
  put(g, cxx + R(rx) - 1, cy + 1, S); // 口
  const sprout = [rim(cxx, cy, rx, ry, -0.4, -120), rim(cxx, cy, rx, ry, 0, -95), rim(cxx, cy, rx, ry, -0.7, -150), rim(cxx, cy, rx, ry, 0.4, -75), rim(cxx, cy, rx, ry, 0.2, -90)];
  const an = { side: true, body: [cxx, cy, rx, ry], head: [hx, hy, hrx, hry], legs: 0, horns: o.horn ? 1 : 0, hang: [hx, cy + ry - 1, hrx * 0.5], wing: null, tail: null };
  return { eye: [hx + 1, hy, 1.5], area: [cxx - rx, cy - ry, cxx + rx, cy + ry], sprout, an };
}

export const PLANS = { biped, quad, blob, floater, plantoid, crystal, serpent, avian, fish };
