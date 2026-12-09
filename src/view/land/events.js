// しくみのできごとを窓で見せる（12/9）：前に見ていた状態とくらべて「変わった時だけ」。開いた時・場面へジャンプした時・早回しの間は演出しない（quiet）
//   新しい発明（町の techs がふえた）・町の絵が変わった（テント → 家 など）：その町の建物1つに足場（数十秒）→ 外れると新しい部品が見える
//   ほかの建物は足場が外れるまで前の絵のまま（同じ町で いくつも足場を出さない）
//   新しい種・ほろびた種は生き物のがわ（critters.js）で、ここの quiet を使う
import { hashString } from '../../core/rng.js';

export const SCAF = 36; // 足場の秒（さいごの3秒で外れていく）
let prev = { key: null, tick: 0 };
// この こまは演出しない？ fresh：しばらく窓を描いていなかった・key：星（seed と名前）がかわった・tick が大きくとんだ（場面へジャンプ・留守の早回し）
export function frameQuiet(v, fresh, key) {
  const q = fresh || key !== prev.key || Math.abs(v.tick - prev.tick) > 30;
  prev = { key, tick: v.tick };
  return q;
}

const cmem = new Map(), bmem = new Map();
let pruneAt = -1e9; // 古い町・建物の記録を ときどき わすれる（12/9：何日も開いたままだと、前の建物の絵がたまり続けていた）
// 町ごとの発明の数をおぼえて、ふえたら「足場を出す」しるし
export function civWatch(v, t, quiet) {
  for (const c of v.civs) {
    if (c.state !== 'alive') continue;
    const n = (c.techs || []).length;
    let m = cmem.get(c.id);
    if (!m) { m = { n, tech: null, pid: null, until: -1e9 }; cmem.set(c.id, m); }
    if (!quiet && n > m.n) m.tech = { t, pick: hashString(`${c.id}:${n}`) };
    m.n = n;
  }
  if (quiet) for (const m of cmem.values()) m.tech = null;
  if (Math.abs(t - pruneAt) > 30) {
    pruneAt = t;
    const live = new Set(v.civs.map((c) => c.id));
    for (const id of cmem.keys()) if (!live.has(id)) cmem.delete(id);
    for (const [pid, p] of bmem) if (!(Math.abs(t - (p.t ?? t)) < 60)) bmem.delete(pid);
  }
}
// 建物1つ（things.js の list の1つ）：前の絵を保つ・足場の進み it.scaf（0〜1）。nOf：その町の窓の建物の数
export function holdBuilding(it, cid, i, nOf, t, quiet, ruin) {
  let p = bmem.get(it.pid);
  if (!p || quiet || ruin) { bmem.set(it.pid, { img: it.img, key: it.key, hold: null, t }); return; }
  p.t = t;
  const c = cmem.get(cid) || { tech: null, pid: null, until: -1e9 };
  cmem.set(cid, c);
  const free = !c.pid || t >= c.until;
  const want = (c.tech && t - c.tech.t < 20 && c.tech.pick % Math.max(1, nOf) === i) || p.key !== it.key;
  if (want && !p.hold) {
    if (free) { c.pid = it.pid; c.until = t + SCAF; if (c.tech && c.tech.pick % Math.max(1, nOf) === i) c.tech = null; }
    p.hold = { img: p.img, key: p.key, t0: c.until - SCAF, until: c.until, scaf: c.pid === it.pid };
  }
  if (p.hold) {
    const h = p.hold;
    if (t < h.until) {
      if (t < h.until - 3 && h.img.pixels.length === it.img.pixels.length) { it.img = h.img; it.key = h.key; } // 外れるまでは前の絵
      if (h.scaf) it.scaf = Math.max(0, (t - h.t0) / SCAF);
      if (it.img === h.img) return;
    } else p.hold = null;
  }
  p.img = it.img; p.key = it.key;
}
export const debugEvents = { cmem, bmem };

// ---- 足場（コードのドット絵・画面の座標）：建物の左右に柱、横に板、ななめの筋かい。はじめは下から立ち上がり、さいごの3秒で網の目で消える ----
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((k) => (k + 0.5) / 16);
export function drawScaffold(b, it, x0, L) {
  const px = it.img.pixels, n = px.length, p = it.scaf;
  let l = n, r = -1, top = n, bot = -1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (px[y][x]) { if (x < l) l = x; if (x > r) r = x; if (y < top) top = y; if (y > bot) bot = y; }
  if (r < 0) return;
  const secs = p * SCAF, grow = Math.min(1, secs / 2.5), fade = Math.min(1, (SCAF - secs) / 3);
  const lit = (c) => c.map((v, q) => v * (L.amb[q] + L.key[q] * 0.8)), pole = lit([128, 92, 60]), board = lit([176, 136, 88]);
  const X0 = x0 + l - 1, X1 = x0 + r + 1, yb = it.top + bot, yt = Math.round(yb - (bot - top + 3) * grow), step = Math.max(3, Math.round(n / 9));
  const put = (x, y, c) => { if (x < 0 || y < 0 || x >= b.W || y >= b.H || BAYER[((y & 3) << 2) | (x & 3)] >= fade) return; const o = (y * b.W + x) * 4; b.d[o] = c[0]; b.d[o + 1] = c[1]; b.d[o + 2] = c[2]; };
  for (let y = yt; y <= yb; y++) { put(X0, y, pole); put(X1, y, pole); if (X1 - X0 > 14) put((X0 + X1) >> 1, y, pole); }
  for (let y = yb - step; y >= yt; y -= step) {
    for (let x = X0; x <= X1; x++) put(x, y, board);
    for (let k = 1; k < step && k <= X1 - X0; k++) put(X0 + k, y + k, pole); // 筋かい
  }
}
