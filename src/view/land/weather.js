// 天気（見た目だけ）：2分半ごとに、バイオームの湿り気・気温で 晴れ・くもり・雨・雪・霧 をえらぶ（惑星と時刻で決まる）
// ボタンの手ごたえ（押してすぐ見える）：雨 → すぐ雨が降り、窓に雨つぶ／冷やす → 雪がちらつき、窓のすみに霜／温める → 日ざしが強まり、地平がゆらぐ
// 窓ごしの感じ：雨つぶと霜は「ガラスの上」なので、景色のいちばん前に描く
import { makeRng } from '../../core/rng.js';
import { mix } from '../pixels.js';
import { makeNoise2 } from './noise.js';
import { K } from './terrain.js';

const SLOT = 150;
const env = (age, dur, rise = 0.8, fall = 3) => (age < 0 || age > dur ? 0 : Math.min(1, age / rise) * Math.min(1, (dur - age) / fall));
// season（季節の見た目・season.js の seasonLook）：冬は雪（寒さが深いほど・雨が雪に）・春は雨・夏は晴れ・秋は霧・雨季は雨が多く乾季は少ない（wet）
function slotWeather(model, k, se) {
  const r = makeRng('weather', model.fixed.terrainSeed, k), W = model.weather;
  const w = { clear: 1.4, cloudy: 0.4 + model.sky.clouds, rain: W.rain * 1.7 * (model.land?.rainK ?? 1), snow: W.snow * 1.7, fog: W.fog * 0.7 }; // ルール版17：森が多いほど雨（marks.js の rainK）
  if (se) {
    const snowy = Math.min(1, se.snow * 2.2);
    w.rain = Math.max(0, w.rain * (1 + se.spring * 1.2 + se.autumn * 0.3 - se.summer * 0.4 - se.winter * 0.6 + se.wet * 0.9) + (se.spring * 0.3 + Math.max(0, se.wet) * 0.4) * (W.rain > 0 ? 1 : 0));
    w.clear *= Math.max(0.3, 1 + se.summer * 0.8 - se.wet * 0.3);
    w.fog += se.autumn * 0.5 * (W.fog + 0.2);
    w.snow += snowy * (0.5 + W.rain + W.snow); w.rain *= 1 - snowy * 0.85;
  }
  let x = r.next() * Object.values(w).reduce((a, b) => a + b, 0), kind = 'clear';
  for (const [k2, v] of Object.entries(w)) { x -= v; if (x <= 0) { kind = k2; break; } }
  return { kind, power: r.range(0.45, 1) };
}
// fx：ボタンを押した時刻（ms）{ rain, cool, warm, mutate }。seasonAt(ms)：その時刻の季節の見た目（天気の枠のまん中で決める＝枠の途中で天気がとばない）
export function weatherAt(model, nowMs, fx = {}, seasonAt = null) {
  const T = nowMs / 1000, k = Math.floor(T / SLOT), f = T / SLOT - k, se = (kk) => (seasonAt ? seasonAt((kk + 0.5) * SLOT * 1000) : null);
  const calm = { kind: 'clear', power: 0 }; // fx.calm：App Store のスクショの場面（main.js の SHOT_FX）は いつも晴れ
  const a = fx?.calm ? calm : slotWeather(model, k, se(k)), b = fx?.calm ? calm : slotWeather(model, k + 1, se(k + 1));
  const mixw = f > 0.88 ? (f - 0.88) / 0.12 : 0; // 次の天気へ、ゆっくり移る
  const amt = (kind) => (a.kind === kind ? a.power : 0) * (1 - mixw) + (b.kind === kind ? b.power : 0) * mixw;
  const age = (t0) => (t0 ? (nowMs - t0) / 1000 : -1);
  const wx = { rain: amt('rain'), snow: amt('snow'), fog: amt('fog'), cloudy: amt('cloudy'), frost: 0, heat: 0 };
  const now = seasonAt ? seasonAt(nowMs) : null;
  wx.heat = Math.max(env(age(fx.warm), 8, 0.6, 3), now ? now.summer * 0.3 * (1 - wx.cloudy) * (1 - wx.rain) : 0); // 夏は強い日ざし
  wx.mutate = env(age(fx.mutate), 22, 1.2, 8); // ゆらぎ：ふしぎな光の雨
  wx.rain = Math.max(wx.rain * (1 - wx.heat * 0.9), env(age(fx.rain), 14) * 0.95); // 温めると雲が晴れる
  wx.snow = Math.max(wx.snow, env(age(fx.cool), 9) * 0.7);
  wx.frost = Math.max(env(age(fx.cool), 14, 2, 5), (model.tSnow ?? model.tT) < -12 ? 0.5 : 0);
  wx.wet = Math.max(wx.rain, env(age(fx.rain), 30, 0.8, 14) * 0.8); // 雨のあとも窓はしばらくぬれている
  wx.over = Math.min(1, Math.max(wx.rain * 0.85, wx.snow * 0.6, wx.cloudy * 0.55, wx.fog * 0.45) * (1 - wx.heat * 0.6));
  wx.wind = model.fixed.wind * (1 + wx.rain * 0.8 + wx.snow * 0.3) * (0.7 + 0.3 * Math.sin(T * 0.35));
  return wx;
}

const hash = (i, s) => { const h = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return h - Math.floor(h); };
// 雨と雪：3つの奥行き（遠いほど細く・遅く・うすい）。地面にはねる・水面に輪
export function drawPrecip(b, vm, L, wx, t) {
  const W = b.W, H = b.H, d = b.d, wind = wx.wind;
  const add = (x, y, c, a) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; d[o] += (c[0] - d[o]) * a; d[o + 1] += (c[1] - d[o + 1]) * a; d[o + 2] += (c[2] - d[o + 2]) * a; };
  const lit = mix(L.hor, [255, 255, 255], 0.55).map((c, i) => Math.min(255, c * (L.amb[i] + L.key[i] * 0.6) + 20));
  if (wx.rain > 0.02) {
    const n = Math.round(wx.rain * 320);
    for (let i = 0; i < n; i++) {
      const ly = i % 3, len = [3, 4, 7][ly], sp = [90, 140, 210][ly], sl = wind * 0.25, a = [0.3, 0.42, 0.62][ly];
      const x = ((hash(i, 1) * (W + 40) + t * sp * sl) % (W + 40) + W + 40) % (W + 40) - 20, y = (hash(i, 2) * (H + 20) + t * sp) % (H + 20) - 10;
      for (let k = 0; k < len; k++) add(x - k * sl, y - k, lit, a * (1 - k / (len + 1)));
    }
    // はね：地面には小さな点、水には広がる輪
    const m = Math.round(wx.rain * 26), slice = Math.floor(t * 5);
    for (let i = 0; i < m; i++) {
      const x = Math.floor(hash(i, slice) * W), y = Math.floor(H * 0.55 + hash(i, slice + 0.5) * H * 0.45), k = vm[y * W + x], ph = t * 5 - slice;
      if (k === K.WATER) { const r = 1 + ph * 3; for (let a = 0; a < 6.28; a += 0.7) add(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.4, lit, 0.35 * (1 - ph)); }
      else if (k === K.GROUND || k === K.ICE) { add(x, y - 1, lit, 0.5 * (1 - ph)); add(x - 1, y - 2, lit, 0.3 * (1 - ph)); add(x + 1, y - 2, lit, 0.3 * (1 - ph)); }
    }
  }
  if (wx.snow > 0.02) {
    const n = Math.round(wx.snow * 170), white = [246, 248, 255].map((c, i) => Math.min(255, c * (L.amb[i] + L.key[i] * 0.7) + 10));
    for (let i = 0; i < n; i++) {
      const ly = i % 3, sp = [10, 17, 28][ly], sway = Math.sin(t * (0.8 + hash(i, 3)) + i) * (2 + ly);
      const x = ((hash(i, 4) * (W + 20) + t * wind * sp * 0.4 + sway) % (W + 20) + W + 20) % (W + 20) - 10, y = (hash(i, 5) * (H + 10) + t * sp) % (H + 10) - 5;
      add(x, y, white, [0.4, 0.6, 0.85][ly]);
      if (ly === 2) { add(x + 1, y, white, 0.6); add(x, y + 1, white, 0.6); add(x + 1, y + 1, white, 0.4); }
    }
  }
}

// 地平のゆらぎ（温めた時）：地平のあたりの行を左右にゆらす
export function drawHeat(b, HZ, wx, t) {
  if (wx.heat < 0.03) return;
  const W = b.W, d = b.d, row = new Uint8ClampedArray(W * 4);
  for (let y = Math.max(0, HZ - 26); y < Math.min(b.H, HZ + 18); y++) {
    const s = Math.round(Math.sin(y * 0.9 + t * 7) * wx.heat * 1.6 * (1 - Math.abs(y - HZ) / 28));
    if (!s) continue;
    row.set(d.subarray(y * W * 4, (y + 1) * W * 4));
    for (let x = 0; x < W; x++) { const sx = Math.max(0, Math.min(W - 1, x - s)), o = (y * W + x) * 4; d[o] = row[sx * 4]; d[o + 1] = row[sx * 4 + 1]; d[o + 2] = row[sx * 4 + 2]; }
  }
}

// ガラスの上：雨つぶ（止まったり、すっと流れたり）と、すみから広がる霜
const frostN = makeNoise2('hoshi-frost', 3);
export function drawGlass(b, L, wx, t) {
  const W = b.W, H = b.H, d = b.d;
  const tint = (x, y, k, a) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; d[o] += (k[0] - d[o]) * a; d[o + 1] += (k[1] - d[o + 1]) * a; d[o + 2] += (k[2] - d[o + 2]) * a; };
  if (wx.wet > 0.03) {
    const n = Math.round(wx.wet * 34), hi = [255, 255, 255], lo = [10, 14, 30];
    for (let i = 0; i < n; i++) {
      const per = 6 + hash(i, 7) * 14, ph = ((t / per + hash(i, 8)) % 1), x = Math.floor(hash(i, 9) * W), y0 = Math.floor(hash(i, 10) * H * 0.85);
      const slide = ph < 0.55 ? 0 : ((ph - 0.55) / 0.45) ** 2 * H, y = Math.floor(y0 + slide), big = hash(i, 11) > 0.6;
      if (slide > 0) for (let k = 2; k < Math.min(slide, 30); k += 2) tint(x, y - k, hi, 0.08); // 流れたあと
      // しずく：上が光り、下がかげる（レンズのように）。大きいつぶは 3×3
      tint(x, y, hi, 0.7); tint(x + 1, y, hi, 0.3); tint(x - 1, y + 1, lo, 0.25); tint(x, y + 1, hi, 0.22); tint(x + 1, y + 1, lo, 0.35);
      if (big) { tint(x - 1, y, hi, 0.2); tint(x, y + 2, lo, 0.4); tint(x + 1, y + 2, lo, 0.3); tint(x - 1, y + 2, lo, 0.2); }
    }
  }
  if (wx.frost > 0.03) {
    const R = Math.min(W, H) * (0.07 + 0.17 * wx.frost), ice = [226, 238, 255];
    for (const [cx, cy] of [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]]) {
      for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(H, cy + R); y++) for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(W, cx + R); x++) {
        const q = Math.hypot(x - cx, y - cy) / R, v = frostN(x * 0.25, y * 0.25), vein = Math.abs(frostN(x * 0.45 + 9, y * 0.45) - 0.5);
        if (q + (v - 0.5) * 0.6 < 1 && (q < 0.22 || vein < 0.025 + (1 - q) * 0.05)) tint(x, y, ice, q < 0.22 ? 0.5 - q : 0.6); // すみはべったり、外へは葉脈のような細い筋
      }
    }
  }
}
