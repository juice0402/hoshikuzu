// 押したことと結果をつなげる（12/9 夜・ルール版9・絵だけ・数字なし）
//   手ごたえ（押してすぐ・数秒）：育む＝地面がうっすら芽吹いて光る粒・広げる＝種や胞子が窓のはしへ流れる・知恵＝町の上に小さな光がともる・
//     繁栄＝町の灯りと人の出入りがにぎやかに・探求＝光の線が町から窓の外へ。同じ操作を続けた時（fatigue）は弱い
//   しるし（あとから来る効き目・marks のあいだ）：その操作の色のかすかな光（地面のひかり・空の粒・町の上）
//   きっかけの光（ev.cause のあるできごとが窓に出た時）：同じ色の光（新しい種＝critters.js・足場とテント＝things.js が causeColor を使う）
import { fatigueOf, marksOf, causeOf } from './life.js';
import { K } from './terrain.js';

export const ACT_COL = { nurture: [150, 255, 170], spread: [255, 238, 160], wisdom: [196, 214, 255], prosper: [255, 204, 120], explore: [140, 232, 255], warm: [255, 176, 96], cool: [186, 224, 255], rain: [146, 196, 255], mutate: [214, 156, 255] };
export const TOUCH_SEC = { nurture: 5, spread: 5, wisdom: 5, prosper: 6, explore: 4.5 };
const TOUCH_ACTS = Object.keys(TOUCH_SEC);
// 押したことの光（手ごたえ・しるし・きっかけ）は、ほかの光（上限 50〜60）より多く入れられる（12/9：夜の町の多い星で、しるしの光が入らなかった）
export const LIGHTS = 76;
// 手ごたえの出ている操作があるか（毎こま 配列を作らない）
export function touchActive(fx, now) { if (!fx) return false; for (const k of TOUCH_ACTS) if (fx[k] && now - fx[k] < TOUCH_SEC[k] * 1000) return true; return false; }
const hash = (i, s) => { const h = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return h - Math.floor(h); };
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const rgb = (c) => `${c[0]},${c[1]},${c[2]}`;

// きっかけの色：そのできごと（type・target）に cause があれば、その操作の色（なければ null）。同じこまの中はとっておく
let cache = { v: null, map: new Map() };
export function causeColor(v, type, target) {
  if (cache.v !== v) cache = { v, map: new Map() };
  const k = `${type}:${target}`;
  if (!cache.map.has(k)) {
    let col = null;
    for (const list of [v.events || [], v.history || []]) for (let i = list.length - 1; i >= 0 && !col; i--) { const e = list[i]; if (e.type === type && e.target === target) { const c = causeOf(e); col = c ? ACT_COL[c.act] || null : null; if (!col) break; } }
    cache.map.set(k, col);
  }
  return cache.map.get(k);
}

// 押した時の手ごたえ（ドットと光）。fx＝押した時刻（ms）・now（ms）・towns＝窓の町（things.js が info.towns に入れる・{ x, top, w, h }＝絵のある所・n＝四角の大きさ）
export function drawTouch(b, vm, info, fx, v, now) {
  if (!touchActive(fx, now)) return; // 手ごたえの出ている操作がなければ何もしない
  const { W, H, HZ, L, t } = info, d = b.d, towns = info.towns || [], lite = info.lite;
  const lit = (c, a = 1) => c.map((q, j) => Math.min(255, q * (0.55 + 0.45 * Math.max(L.day, 0.4)) * a + (1 - a) * 0));
  const put = (x, y, c, a) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; for (let q = 0; q < 3; q++) d[o + q] += (c[q] - d[o + q]) * a; };
  const light = (x, y, c, r, a) => { if (info.lights.length < LIGHTS) info.lights.push([Math.round(x), Math.round(y), rgb(c), r, a, 1]); }; // 6つめの 1＝押したことの光（軽い時も残す・glow.js の liteLights）
  for (const act of TOUCH_ACTS) {
    const t0 = fx?.[act];
    if (!t0) continue;
    const age = (now - t0) / 1000, dur = TOUCH_SEC[act];
    if (age < 0 || age > dur) continue;
    const env = Math.min(1, age / 0.5) * Math.min(1, (dur - age) / 1.5), k = env * (1 - 0.7 * fatigueOf(v, act)), c = ACT_COL[act], n = Math.round((lite ? 12 : 26) * k);
    if (act === 'nurture') for (let i = 0; i < n; i++) { // 地面がうっすら芽吹いて、光る粒がのぼる
      const x = hash(i, 1) * W, y0 = HZ + (0.2 + 0.8 * hash(i, 2)) * (H - HZ - 2), ph = (age * 0.5 + hash(i, 3)) % 1, y = y0 - ph * 6;
      if (vm[(y0 | 0) * W + (x | 0)] !== K.GROUND) continue;
      put(x, y0, lit([90, 200, 110]), 0.35 * k); put(x, y0 - 1, lit([120, 230, 130]), 0.25 * k);
      if (Math.sin(t * 5 + i) > -0.2) put(x, y, lit(c), 0.8 * k * (1 - ph));
      if (i % 3 === 0) light(x, y, c, 1.8, 0.35 * k * (1 - ph));
    }
    if (act === 'spread') for (let i = 0; i < n; i++) { // 種や胞子が、窓のはしへ流れる
      const side = i % 2 ? 1 : -1, sp = 14 + hash(i, 4) * 18, x = W / 2 + side * ((hash(i, 5) * 20 + age * sp) % (W * 0.7)), y = HZ - 4 + hash(i, 6) * (H - HZ) * 0.6 + Math.sin(t * 2 + i) * 2 - age * 2;
      put(x, y, lit(c), 0.85 * k); if (hash(i, 7) > 0.6) put(x - side, y, lit(c), 0.4 * k);
      if (i % 4 === 0) light(x, y, c, 1.5, 0.3 * k);
    }
    if (act === 'wisdom') { // 町の上に小さな光がともる（ルール版12：町の前は 窓の生き物の上に・どちらもなければ地平の上に）
      const list = towns.length ? towns : (info.critters || []).length ? info.critters : [{ x: W / 2 - 4, top: HZ - 6, w: 8 }];
      list.slice(0, 6).forEach((s, i) => { const x = s.x + s.w / 2, y = s.top - 3 - Math.sin(age * 2 + i) * 1.5, a = k * (0.6 + 0.4 * Math.sin(t * 4 + i));
        put(x, y, [255, 255, 236], a); put(x - 1, y, c, a * 0.6); put(x + 1, y, c, a * 0.6); put(x, y - 1, c, a * 0.6); put(x, y + 1, c, a * 0.4); light(x, y, c, 5, 0.75 * a); });
    }
    if (act === 'prosper') towns.slice(0, 6).forEach((s, i) => { // 町の灯りと、人の出入り
      const h = s.h ?? s.w; // 絵のある所の高さ（things.js の inkBox）
      light(s.x + s.w / 2, s.top + h * 0.6, c, Math.max(3, (s.n ?? s.w) * 0.4), 0.4 * k);
      for (let j = 0; j < 3; j++) { const ph = (age * (0.25 + 0.1 * j) + hash(i, j)) % 1, x = s.x + s.w * (0.1 + 0.8 * (j % 2 ? ph : 1 - ph)), y = s.top + h - 1; put(x, y, lit([60, 52, 48]), 0.9 * k); put(x, y - 1, lit(c), 0.7 * k); }
    });
    if (act === 'explore') { // 光の線が、町（なければ窓のまんなか）から窓の外の空へ
      const s = towns[0] || { x: W / 2, top: H * 0.7, w: 0 }, x0 = s.x + s.w / 2, y0 = s.top, p = age / dur, dir = hash(Math.floor(t0), 9) > 0.5 ? 1 : -1;
      for (let q = 0; q < 26; q++) { const f = p * 1.4 - q * 0.012; if (f < 0 || f > 1) continue; const x = x0 + dir * f * W * 0.7, y = y0 - f * (y0 - 2) - Math.sin(f * 3) * 6; put(x, y, q < 3 ? [255, 255, 255] : lit(c), (1 - q / 26) * k); if (q === 0) light(x, y, c, 3, 0.6 * k); }
    }
  }
}

// しるし（あとから来る効き目）：効いている間、その操作の色のかすかな光（なめらかな光の層 info.lights と、いくつかのドット）
export function drawMarks(b, vm, info, v) {
  const marks = marksOf(v);
  if (!marks.length) return;
  const { W, H, HZ, t } = info, towns = info.towns || [];
  const light = (x, y, c, r, a) => { if (info.lights.length < LIGHTS) info.lights.push([Math.round(x), Math.round(y), rgb(c), r, a, 1]); }; // 6つめの 1＝押したことの光（軽い時も残す・glow.js の liteLights）
  marks.slice(-4).forEach((m, mi) => {
    const c = ACT_COL[m.act]; if (!c) return;
    const a = 0.16 + 0.14 * cl(m.power ?? 0.6), n = info.lite ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const tw = 0.5 + 0.5 * Math.sin(t * (0.8 + hash(i, mi)) + i * 2.3);
      if (m.act === 'nurture' || m.act === 'rain') light(hash(i, 11 + mi) * W, HZ + (0.3 + 0.7 * hash(i, 12)) * (H - HZ), c, 4, a * tw); // 地面のひかり
      else if ((m.act === 'wisdom' || m.act === 'prosper') && towns.length) { const s = towns[i % towns.length]; light(s.x + s.w / 2, s.top - 2, c, 4, a * tw); }
      else if (m.act === 'explore') light(((hash(i, 13) + t * 0.01) % 1) * W, HZ - 2, c, 5, a * tw); // 地平のかすかな線
      else light(((hash(i, 14) * W + t * (2 + i)) % W), HZ * (0.2 + 0.6 * hash(i, 15)), c, 3, a * tw); // 空の粒
    }
  });
}
