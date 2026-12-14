// ルール版20：体の部品 その3（見た目だけ・12/14 しょーくん「生命の多様性」の②）
//   耳・触角・口・毛・しっぽの先（creature.js の addParts から・枠に入る段は前の部品と同じ決め方）と、目の数・もよう（drawCreature から）
//   遺伝子がないときは描かない＝前と同じ絵。しくみ（genome.js）は見ない（plainDna でのぞく）
import { clamp, makeRng } from '../core/rng.js';
import { ROLE } from './palette.js';
import { put, line, poly, ellipse } from './creature-plans.js';

export const PART20_KEYS = ['earK', 'earF', 'antK', 'antF', 'eyeN', 'mouK', 'mouF', 'tailF', 'patF', 'furK'];
export const LOOK20 = { bold: 1 }; // 描き方：0 なじむ（体の色・小さめ）・1 めだつ（差し色・大きめ）
export const FORM_NAMES = {
  ear: ['とんがり', 'まる', 'たれ', 'ながい'], ant: ['まっすぐ', 'くるん', 'ひかる', 'ふさ'], mouth: ['きば', 'ながい口', 'ストロー', 'にっこり'],
  tail: ['', 'ふさ', 'こんぼう', 'くるん', 'ヒレ', 'ふたまた'], pat: ['', 'しま', 'ぶち', '水玉', 'おなか'],
};
const { OUTLINE: O, SHADOW: SH, MAIN: M, LIGHT: LI, ACCENT: AC, GLOW: GW, EYE: EY } = ROLE;
const ACC_D = 11; // creature.js の C_ROLE.ACC_D（奥の差し色）
export const PALE = 12; // おなかの色（主色と白のあいだ・palette20 が作る）
const SHOW = 0.35; // これより小さい部品は描かない
const rad = (d) => (d * Math.PI) / 180;
const R = Math.round;
const OK = {
  ear: new Set(['biped', 'quad', 'blob', 'floater', 'serpent', 'theropod', 'digger', 'fluff']),
  ant: new Set(['biped', 'quad', 'blob', 'floater', 'serpent', 'fish', 'theropod', 'digger', 'fluff']),
  mouth: new Set(['biped', 'quad', 'blob', 'serpent', 'fish', 'theropod', 'digger', 'hopper', 'fluff', 'bat', 'snail', 'starfish', 'octopus', 'turtle']), // ルール版21：新しい体型にも 口（カタツムリ・ヒトデ・タコ・カメ）
  fur: new Set(['biped', 'quad', 'blob', 'floater', 'serpent', 'theropod', 'digger', 'bat']),
};
const amt = (v) => (typeof v !== 'number' || v < SHOW ? 0 : 0.15 + (0.85 * (Math.min(1, v) - SHOW)) / (1 - SHOW));
const form = (v, n) => (Number.isInteger(v) ? clamp(v, 0, n) : 0);
// 頭のふち（楕円の上・少し内がわ）と外向き。体型が描いた角や えりには のらない＝角が のびても 耳や触角は動かない（見た目の変わり方が かくれない）
const edge = ([hx, hy, hrx, hry], deg) => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return [hx + c * Math.max(0.5, hrx - 0.6), hy + s * Math.max(0.5, hry - 0.6), c, s]; };

// DNA → { parts（addParts にまぜる）, eye（'one'｜'many'｜null）, pat（もようの形・0 なし）}。遺伝子がなければ null
export function look20Of(dna, plan, P) {
  if (!dna || !PART20_KEYS.some((k) => k in dna) || plan === 'crystal') return null;
  const parts = {}, e = amt(dna.earK), a = amt(dna.antK), m = amt(dna.mouK), fu = amt(dna.furK), tf = form(dna.tailF, 5);
  // 見た目の変わり方（角・えり）が かくれないように：頭に角のある子は 耳と触角なし・えりのある子は たてがみなし
  const horned = (dna.hornDev ?? 0) >= 0.15 || !!P?.horn?.list.some((x) => x.at === 'head' || x.at === 'top' || x.at === 'front');
  if (e && OK.ear.has(plan) && !horned) parts.ear20 = { s: e, f: form(dna.earF, 3) };
  if (P?.antenna && Number.isInteger(dna.antF)) parts.ant20 = { s: Math.max(a, P.antenna.s), f: form(dna.antF, 3), replace: true }; // 部位の触角も この形で（体型が描く虫の触角は そのまま）
  else if (a && OK.ant.has(plan) && !P?.antenna && !horned) parts.ant20 = { s: a, f: form(dna.antF, 3) };
  if (m && OK.mouth.has(plan) && !P?.beak) parts.mouth20 = { s: m, f: form(dna.mouF, 3) };
  if (fu && OK.fur.has(plan) && !P?.frill) parts.fur20 = { s: fu };
  if (tf) parts.tail20 = { s: 1, f: tf };
  const n = typeof dna.eyeN === 'number' ? dna.eyeN : 0.5;
  return { parts: Object.keys(parts).length ? parts : null, eye: n < 0.3 ? 'one' : n > 0.7 ? 'many' : null, pat: plan === 'plantoid' ? 0 : form(dna.patF, 4) };
}

// 耳：頭の上（横向きは 手前と奥・正面は 左右）。とんがり・まる・たれ・ながい
function earX(ly, { g, a, k, q }, h) {
  const [hx, hy, hrx, hry] = a.head, b = LOOK20.bold, sz = (2 + q.s * 3) * (b ? 1.2 : 0.85) * h.SC[k], inn = LI;
  const one = (t, deg, v, iv) => {
    const [x0, y0, ux, uy] = edge(a.head, deg), px = -uy, py = ux, bx = x0 + ux * 0.5, by = y0 + uy * 0.5;
    if (q.f === 0) {
      const w = Math.max(1, sz * 0.45);
      poly(t, [[bx + px * w, by + py * w], [bx - px * w, by - py * w], [bx + ux * sz, by + uy * sz]], v);
      if (iv && sz >= 3) line(t, bx + ux, by + uy, bx + ux * (sz - 1.5), by + uy * (sz - 1.5), iv);
    } else if (q.f === 1) {
      const r = Math.max(1, sz * 0.38), cx = bx + ux * r, cy = by + uy * r;
      ellipse(t, cx, cy, r, r, v);
      if (iv && r >= 1.5) put(t, cx, cy, iv);
    } else if (q.f === 2) { // たれ：横向きは頭の横に かぶさる（前に重ねる）・正面は 頭の両わきに
      const sx = Math.sign(ux) || -1, L = Math.max(2.5, sz * 1.1), w = b ? 2 : 1.5;
      if (a.side) { const ex = hx - hrx * 0.35, ey = hy - hry + 0.5; poly(ly.front, [[ex - w * 0.5, ey], [ex + w * 0.5, ey], [ex - 0.5, ey + L], [ex - w - 0.5, ey + L - 1]], SH); }
      else poly(t, [[bx, by], [bx + sx * 1.5, by - 1], [bx + sx * (1.5 + L * 0.35), by + L * 0.75], [bx + sx * 0.5, by + L * 0.5]], v);
    } else {
      const L = sz * 1.6, tx = bx + ux * L, ty = by + uy * L;
      line(t, bx, by, tx, ty, v, 2);
      if (iv && L >= 4) line(t, bx + ux, by + uy, tx - ux, ty - uy, iv);
    }
  };
  if (a.side) { one(ly.near, -100, M, inn); if (q.f !== 2) one(ly.far, -122, SH, null); }
  else { one(ly.near, -128, M, inn); one(ly.near, -52, M, inn); }
}

// 触角：頭の上から2本（横向きは手前と奥）。まっすぐ・くるん・ひかる（先が光る玉）・ふさ（はねのよう）
function antX20(ly, { g, a, p, k, q }, h) {
  if (a.bug) return;
  const [hx, hy] = a.head, b = LOOK20.bold, len = (3 + q.s * 4) * (b ? 1.15 : 0.85) * h.SC[k], wob = (p.sway || p.lean || p.step || p.squash || 0) * 0.5;
  const one = (t, deg, lean, far) => {
    const [x0, y0] = edge(a.head, deg), an = rad(deg + lean), ux = Math.cos(an), uy = Math.sin(an);
    const tx = x0 + ux * len + wob, ty = y0 + uy * len, stem = SH, tip = far ? ACC_D : q.f === 2 ? GW : b ? AC : LI;
    line(t, x0, y0, tx, ty, stem);
    if (q.f === 1) { const sx = Math.sign(ux) || 1; put(t, tx + sx, ty, stem); put(t, tx + sx, ty + 1, tip); }
    else if (q.f === 2) { if (b && !far) ellipse(t, tx, ty - 0.5, 1, 1, GW); else put(t, tx, ty, tip); }
    else if (q.f === 3) {
      for (const f of [0.5, 0.78]) { const mx = x0 + (tx - x0) * f, my = y0 + (ty - y0) * f; put(t, mx - uy, my + ux, far ? stem : b ? ACC_D : stem); put(t, mx + uy, my - ux, far ? stem : b ? ACC_D : stem); }
      put(t, tx, ty, tip);
    } else put(t, tx, ty, tip);
  };
  if (a.side) { one(ly.near, -62, -8, false); one(ly.far, -84, -6, true); }
  else { one(ly.near, -112, -10, false); one(ly.near, -68, 10, false); }
}

// 毛・たてがみ：頭のうしろ（正面は頭のまわり）に ふさふさの輪。ふちは1つおきに へこませる
function furX(ly, { a, k, q }, h) {
  const own = a.head === a.body; // 頭が体の子（まるい子・ただよう子）は 上の房だけ
  const [hx, hy, hrx, hry] = a.head, b = LOOK20.bold, L = (0.8 + q.s * 1.6) * (b ? 1.2 : 0.85) * h.SC[k], v = b ? ACC_D : SH;
  const cx = a.side ? hx - 1 : hx, cy = hy - 0.5, rx = hrx + L + (a.side ? 0.5 : 0), ry = hry + L;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const e = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
    if (e > 1 || y > hy + hry * (own ? -0.45 : 0.6) || (a.side && x > hx + 0.5)) continue;
    if (e > 0.72 && (x + y) % 2) continue; // ふちの毛先
    put(ly.near, x, y, v);
  }
}

// しっぽの先（体型が描くしっぽ an.tail に足す）：ふさ・こんぼう・くるん・ヒレ・ふたまた
function tailTipX(ly, { a, k, q }, h) {
  if (!a.tail) return;
  const [x0, y0, xe, ye] = a.tail, n = Math.hypot(xe - x0, ye - y0) || 1, ux = (xe - x0) / n, uy = (ye - y0) / n, back = Math.min(1, n * 0.3), x1 = xe - ux * back, y1 = ye - uy * back; // 先から少し手前（枠のきわでも小さくなりすぎない）
  const c1 = [-uy, ux], [qx, qy] = c1[1] <= 0 ? c1 : [uy, -ux]; // しっぽに直角で上を向くほう
  const b = LOOK20.bold, s = (b ? 1.2 : 0.85) * h.SC[k], t = ly.near;
  if (q.f === 1) { const r = 0.9 + 0.8 * s; ellipse(t, x1 + ux * r * 0.7, y1 + uy * r * 0.7, r, r, b ? ACC_D : SH); }
  else if (q.f === 2) {
    const r = 0.8 + 0.7 * s, cx = x1 + ux * r * 0.6, cy = y1 + uy * r * 0.6;
    ellipse(t, cx, cy, r, r, M);
    if (b) { put(t, cx + qx * (r + 1), cy + qy * (r + 1), LI); put(t, cx - qx * (r + 1), cy - qy * (r + 1), LI); }
  } else if (q.f === 3) {
    const P = [[x1, y1], [x1 + ux * s, y1 + uy * s], [x1 + ux * s + qx * 1.5 * s, y1 + uy * s + qy * 1.5 * s], [x1 + qx * 2.4 * s, y1 + qy * 2.4 * s], [x1 - ux * 0.8 * s + qx * 1.6 * s, y1 - uy * 0.8 * s + qy * 1.6 * s]];
    for (let i = 1; i < P.length; i++) line(t, P[i - 1][0], P[i - 1][1], P[i][0], P[i][1], M);
  } else if (q.f === 4) {
    const w = 1.6 + s;
    poly(t, [[x1 - ux * 0.5 + qx * w, y1 - uy * 0.5 + qy * w], [x1 - ux * 0.5 - qx * w, y1 - uy * 0.5 - qy * w], [x1 + ux * 1.5 * s, y1 + uy * 1.5 * s]], b ? AC : SH);
  } else if (q.f === 5) {
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    line(t, mx, my, x1 + qx * 2.4 * s - ux, y1 + qy * 2.4 * s - uy, M);
  }
}

// 口（体の前に重ねる・目はあとで上に描く）：きば・ながい口・ストロー・にっこり
function mouthX(ly, { a, k, q }, h) {
  const [hx, hy, hrx, hry] = a.head, b = LOOK20.bold, t = ly.front, s = (b ? 1.2 : 0.85) * h.SC[k] * (0.8 + q.s * 0.4);
  if (a.side) {
    const mx = R(hx + hrx * 0.55), my = R(hy + hry * 0.45);
    if (q.f === 0) { put(t, mx - 1, my, O); put(t, mx, my, O); put(t, mx, my + 1, EY); if (b) { put(t, mx, my + 2, EY); put(t, mx - 2, my + 1, EY); } }
    else if (q.f === 1) {
      const sx = hx + hrx - 0.5 + s, sy = hy + hry * 0.3;
      ellipse(t, sx, sy, 0.8 + s, 1, M);
      line(t, hx + hrx * 0.3, R(sy) + 1, sx + 0.8 + s, R(sy) + 1, O);
      if (b) put(t, sx + s, R(sy) - 1, O);
    } else if (q.f === 2) {
      const x0 = hx + hrx - 0.5, x1 = x0 + 1.5 * s, y1 = my + 2 * s;
      line(t, x0, my, x1, y1, b ? AC : SH); line(t, x1, y1, x1 + 0.5, y1 + 1.5 * s, b ? AC : SH); put(t, x1 + 1.5, y1 + 1.5 * s, b ? AC : SH);
    } else { put(t, mx - 1, my, O); put(t, mx, my + 1, O); put(t, mx + 1, my, O); if (b) put(t, mx, my, AC); }
  } else {
    const mx = R(hx), my = R(hy + hry * 0.5), wide = hrx >= 3;
    if (q.f === 0) { for (const dx of [-1, 0, 1]) put(t, mx + dx, my, O); put(t, mx - 1, my + 1, EY); put(t, mx + 1, my + 1, EY); if (b) { put(t, mx - 1, my + 2, EY); put(t, mx + 1, my + 2, EY); } }
    else if (q.f === 1) { ellipse(t, hx, hy + hry * 0.55, 1 + 0.5 * s, 1, LI); put(t, mx, R(hy + hry * 0.35), O); if (b) put(t, mx, R(hy + hry * 0.35) + 2, O); }
    else if (q.f === 2) { const y1 = my + 2 + 2 * s; line(t, mx, my, mx, y1, b ? AC : SH); put(t, mx + 1, y1 + 1, b ? AC : SH); }
    else {
      const pts = wide ? [[-2, -1], [-1, 0], [0, 0], [1, 0], [2, -1]] : [[-1, -1], [0, 0], [1, -1]];
      for (const [dx, dy] of pts) put(t, mx + dx, my + dy, O);
      if (b) put(t, mx, my + 1, AC);
    }
  }
}
export const DRAW20 = [['fur20', furX], ['ear20', earX], ['ant20', antX20], ['tail20', tailTipX], ['mouth20', mouthX]];

// 目が1つ：大きな目（2×2・黒目つき）。描けたら true（ふだんの目は描かない）
export function oneEye(g, eye, dna, side) {
  if ((dna.eyeDev ?? 0) < 0.15) return false;
  const ex = R(eye[0]) - (side ? 0 : 1), ey = R(eye[1]) - (LOOK20.bold ? 1 : 0);
  const cells = [[0, 0], [1, 0], [0, 1], [1, 1]];
  if (LOOK20.bold) cells.push([0, 2], [1, 2]);
  for (const [dx, dy] of cells) if (g[ey + dy]?.[ex + dx]) g[ey + dy][ex + dx] = EY;
  const pv = side ? [1, LOOK20.bold ? 1 : 0] : [1, LOOK20.bold ? 1 : 1];
  if (g[ey + pv[1]]?.[ex + pv[0]]) g[ey + pv[1]][ex + pv[0]] = O;
  return true;
}

// もよう（体の主色の上だけ・頭は そのまま）：しま・ぶち・水玉・おなか。描いたら true（ふだんのもようは描かない）
export function pattern20(g, f, an, dna) {
  if (!f) return false;
  const b = LOOK20.bold, [bx, by, brx, bry] = an.body, [hx, hy, hrx, hry] = an.head, own = an.head === an.body;
  const inE = (x, y, cx, cy, rx, ry) => ((x - cx) / (rx + 0.5)) ** 2 + ((y - cy) / (ry + 0.5)) ** 2 <= 1;
  const ok = (x, y) => g[y]?.[x] === M && inE(x, y, bx, by, brx, bry) && (own || !inE(x, y, hx, hy, hrx, hry));
  const spots = f === 2 ? (() => { const r = makeRng('creature-pat20', dna.seed), n = b ? 4 : 3; return Array.from({ length: n }, () => [bx + r.range(-0.7, 0.7) * brx, by + r.range(-0.6, 0.6) * bry, 1.2 + r.next() * (b ? 0.9 : 0.5)]); })() : null;
  const x0 = Math.floor(bx - brx - 1), x1 = Math.ceil(bx + brx + 1);
  for (let y = Math.floor(by - bry - 1); y <= Math.ceil(by + bry + 1); y++) for (let x = x0; x <= x1; x++) {
    if (!ok(x, y)) continue;
    let v = 0;
    if (f === 1) v = (an.side ? (x - x0) % 3 === 1 : (x + y) % 4 === 0) ? (b ? ACC_D : SH) : 0;
    else if (f === 2) v = spots.some(([cx, cy, r]) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r) ? (b ? ACC_D : SH) : 0;
    else if (f === 3) v = y % 3 === 1 && (x + (Math.floor(y / 3) % 2) * 2) % 4 === 1 ? (b ? AC : LI) : 0;
    else v = (an.side ? y >= by + bry * 0.3 && Math.abs(x - bx) <= brx * 0.75 : inE(x, y, bx, by + bry * 0.3, brx * 0.5, bry * 0.65)) ? (b ? PALE : LI) : 0;
    if (v) g[y][x] = v;
  }
  return true;
}

// 色の表に足す：おなかの色（主色と白目の色のあいだ）
export function palette20(pal) {
  pal[PALE] = pal[M].map((c, i) => Math.round(c + (pal[EY][i] - c) * 0.55));
}
