// BGM「光の和音」（12/12 しょーくん「B がいい」）：ほぼ環境音。やわらかい和音がゆっくり動き、鈴が小さく歌う
// 曲や旋律はつくらない（和音と音の高さの組は ランダムに えらぶだけ＝ほかの作品の まねにならない）
// 窓の景色（宇宙・昼・夜・雨・雪・海の底・危機）で、風・雨・海・虫の声・和音の色が なめらかに移る
import { R, pickOne, mtof } from './engine.js';

// 和音（MIDI の音の高さ）と、鈴が えらぶ音の高さ（5音の音階）
export const CHORDS = {
  bright: [[50, 57, 64, 66], [50, 59, 64, 68], [47, 54, 61, 62], [43, 54, 59, 62], [45, 52, 59, 64]],
  night: [[47, 54, 57, 61], [43, 50, 54, 59], [40, 50, 55, 59], [45, 52, 57, 61]],
  space: [[50, 57, 64, 69], [43, 50, 57, 62], [47, 54, 61, 66], [45, 52, 59, 64]],
  crisis: [[38, 45, 50, 53], [34, 46, 50, 53], [43, 50, 55, 58], [45, 50, 52, 57]],
};
export const PEN = { bright: [74, 76, 78, 81, 83, 86, 88, 90, 93], night: [69, 71, 73, 74, 78, 81, 83, 85], space: [81, 83, 86, 88, 90, 93, 95, 98], crisis: [74, 77, 79, 81, 84, 86, 89] };

// 景色ごとの音の形（0〜1 の量・lp は こもり具合の Hz）
export const PRESET = {
  day: { wind: 0.8, whistle: 0.3, rain: 0, sea: 0, drone: 0, glint: 0, crick: 0, bells: 1, pad: 1, lp: 14000, padCut: 1600 },
  night: { wind: 0.35, whistle: 0.1, rain: 0, sea: 0, drone: 0, glint: 0.5, crick: 1, bells: 0.6, pad: 0.75, lp: 5000, padCut: 900 },
  rain: { wind: 0.45, whistle: 0, rain: 1, sea: 0, drone: 0, glint: 0, crick: 0, bells: 0.45, pad: 0.85, lp: 6000, padCut: 1000 },
  snow: { wind: 0.55, whistle: 0.5, rain: 0, sea: 0, drone: 0, glint: 0.6, crick: 0, bells: 0.75, pad: 0.85, lp: 8000, padCut: 1200 },
  crisis: { wind: 0.5, whistle: 0.2, rain: 0, sea: 0, drone: 1, glint: 0, crick: 0, bells: 0.3, pad: 0.8, lp: 4000, padCut: 700 },
  sea: { wind: 0, whistle: 0, rain: 0, sea: 1, drone: 0, glint: 0, crick: 0, bells: 0.7, pad: 1, lp: 750, padCut: 900 },
  space: { wind: 0, whistle: 0.15, rain: 0, sea: 0, drone: 0.25, glint: 1, crick: 0, bells: 0.55, pad: 0.8, lp: 9000, padCut: 1400 },
};
const LOG = new Set(['lp', 'padCut']);
const cl = (x) => Math.max(0, Math.min(1, x || 0));
const mixP = (a, b, k) => { if (k <= 0) return a; const o = {}; for (const key of Object.keys(a)) o[key] = LOG.has(key) ? Math.exp(Math.log(a[key]) + (Math.log(b[key]) - Math.log(a[key])) * k) : a[key] + (b[key] - a[key]) * k; return o; };

// 窓の様子 m（moodOf）→ 音の形。昼から 夜・雨・雪・危機・海の底・宇宙の順に寄せていく（何がまざっても なめらか）
export function moodTargets(m) {
  let o = { ...PRESET.day };
  o = mixP(o, PRESET.night, cl(m.night));
  o = mixP(o, PRESET.rain, cl(m.rain));
  o = mixP(o, PRESET.snow, cl(m.snow));
  o = mixP(o, PRESET.crisis, cl(m.crisis));
  o = mixP(o, PRESET.sea, cl(m.sea));
  o = mixP(o, PRESET.space, cl(m.space));
  o.wind *= 0.45 + 0.55 * cl(m.wind == null ? 0.6 : m.wind);
  if (m.fog > 0) o.lp = Math.exp(Math.log(o.lp) + (Math.log(900) - Math.log(o.lp)) * cl(m.fog) * 0.8); // 窓がくもっている間は 音も くもる
  o.set = cl(m.space) > 0.5 ? 'space' : cl(m.crisis) > 0.45 ? 'crisis' : cl(m.night) > 0.55 || cl(m.rain) > 0.6 ? 'night' : 'bright';
  return o;
}

const LV = { pad: 0.09, wind: 0.55 * 0.6, whistle: 0.08 * 0.6, rain: 0.11, sea: 0.8, drone: 0.08 }; // 光の和音の大きさ
const GAP = [2.5, 6]; // 鈴と鈴のあいだ（秒・景色の bells で わる）

export function makeBgm(E) {
  const { ctx, gn, filt, panner } = E;
  const padG = gn(0, E.mus); padG.connect(gn(0.55, E.revMIn));
  const padF = filt('lowpass', 1400, 0.6); padF.connect(padG);
  { const l = ctx.createOscillator(); l.frequency.value = 0.05; l.connect(gn(450, padF.frequency)); l.start(); } // 和音の明るさが ゆっくり ゆれる
  // 風（ノイズのうねり）・風の笛・雨・海のうなり・危機の低い音
  const windBp = filt('bandpass', 500, 0.7), gust = gn(1), windG = gn(0), windP = panner(0);
  E.loopNoise().connect(windBp); windBp.connect(gust); gust.connect(windG);
  if (windP) { windG.connect(windP); windP.connect(E.env); } else windG.connect(E.env);
  windG.connect(gn(0.15, E.revMIn));
  const whBp = filt('bandpass', 1600, 8), whG = gn(0, E.env); E.loopNoise().connect(whBp); whBp.connect(whG);
  const rainG = gn(0, E.env); { const h = filt('highpass', 1800), l = filt('lowpass', 7000); E.loopNoise().connect(h); h.connect(l); l.connect(rainG); }
  const seaG = gn(0, E.env); { const l = filt('lowpass', 220); E.loopNoise().connect(l); l.connect(seaG); }
  const droneG = gn(0, E.mus);
  { const l = filt('lowpass', 280, 0.9), amp = gn(1, droneG); l.connect(amp); [73.42, 110, 73.8].forEach((f) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(gn(0.33, l)); o.start(); }); const t = ctx.createOscillator(); t.frequency.value = 0.18; t.connect(gn(0.35, amp.gain)); t.start(); }

  let P = moodTargets({ space: 1 }), cur = null, set = null, on = false;
  const nx = { chord: 0, bell: 0, glint: 0, crick: 0, bub: 0, drip: 0, gust: 0 };
  function padNote(m, t, dur, att, rel, low) {
    const f = mtof(m), v = ctx.createGain();
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(1, t + att); v.gain.setValueAtTime(1, t + dur - rel); v.gain.linearRampToValueAtTime(0, t + dur);
    const p = panner(low ? 0 : R(-0.5, 0.5)); if (p) { v.connect(p); p.connect(padF); } else v.connect(padF);
    const os = [['sine', f, 0.5], ['triangle', f * 1.004, low ? 0 : 0.16], ['sine', f * 2.003, low ? 0 : 0.05]].filter((x) => x[2] > 0).map(([ty, fr, a]) => { const o = ctx.createOscillator(); o.type = ty; o.frequency.value = fr; const g = gn(a, v); o.connect(g); o.start(t); o.stop(t + dur + 0.1); return [o, g]; });
    os[0][0].onended = () => { os.forEach(([o, g]) => { o.disconnect(); g.disconnect(); }); v.disconnect(); if (p) p.disconnect(); };
  }
  function chord(t) {
    const list = CHORDS[P.set]; let c;
    do c = pickOne(list); while (list.length > 1 && c === cur);
    cur = c;
    const dur = R(16, 24), att = R(4, 7), rel = R(6, 9);
    c.forEach((m, j) => padNote(m, t + j * R(0.2, 0.9), dur, att, rel));
    padNote(c[0] - 12, t, dur, att, rel, true); // 低い根っこの音
    nx.chord = t + dur - rel * 0.7;
  }
  function bellTick(t) {
    const pool = PEN[P.set], ratio = P.set === 'night' ? 2 : P.set === 'space' ? 3.5 : 3.01;
    if (Math.random() < 0.55) { // 2〜4音の短いつながり（上か下へ・決まった旋律はない）
      const n = 2 + Math.floor(Math.random() * 3), dir = Math.random() < 0.5 ? 1 : -1, step = R(0.3, 0.55);
      let i = Math.floor(Math.random() * pool.length);
      for (let k = 0; k < n; k++) { i = Math.max(0, Math.min(pool.length - 1, i)); E.bell(pool[i], t + k * step + R(0, 0.04), R(0.45, 0.8), { ratio, dec: R(3, 5) }); i += dir * (Math.random() < 0.7 ? 1 : 2); }
    } else E.bell(pickOne(pool), t, R(0.4, 0.85), { ratio, dec: R(3.5, 5.5) });
    nx.bell = t + R(GAP[0], GAP[1]) / Math.max(0.2, P.bells);
  }
  function glint(t) { // 星のまたたき（とても小さく高い音）
    const f = mtof(pickOne(PEN.space) + (Math.random() < 0.4 ? 12 : 0)), v = ctx.createGain(), a = R(0.8, 1.6), r = R(2, 3.5);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.025, t + a); v.gain.linearRampToValueAtTime(0, t + a + r);
    const o = ctx.createOscillator(); o.frequency.value = f; o.connect(v); const ex = E.route(v, { bus: 'm', pan: R(-0.8, 0.8) });
    o.start(t); o.stop(t + a + r + 0.05); o.onended = () => { [o, v, ...ex].forEach((n) => n.disconnect()); };
  }
  function cricket(t, k) { const f = R(4000, 4700), p = R(-0.8, 0.8), n = 3 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) E.tone({ t: t + i * 0.075, f, d: 0.04, a: 0.004, amp: 0.012 * k, bus: 'env', pan: p }); }
  function drip(t) { const f = R(1800, 3800); E.tone({ t, f, f2: f * 0.7, d: 0.05, amp: R(0.008, 0.025), bus: 'env', pan: R(-0.9, 0.9) }); }
  function bubbles(t) { const n = 2 + Math.floor(Math.random() * 5), p = R(-0.6, 0.6); for (let i = 0; i < n; i++) { const f = R(260, 520); E.tone({ t: t + i * R(0.06, 0.18), f, f2: f * 2.3, glide: R(0.05, 0.1), d: 0.12, amp: 0.035, bus: 'env', pan: p }); } }
  function gustNow(t) { // 風のうねり（2.5〜5秒ごとに強さ・高さ・左右が変わる）
    const k = P.whistle > 0.4 ? 1.4 : P.drone > 0.6 ? 0.7 : 1;
    windBp.frequency.setTargetAtTime(R(260, 850) * k, t, R(1.5, 3)); gust.gain.setTargetAtTime(R(0.45, 1.35), t, R(1.5, 3));
    if (windP) windP.pan.setTargetAtTime(R(-0.6, 0.6), t, 3);
    whBp.frequency.setTargetAtTime(R(1300, 2100) * k, t, 2);
  }
  function apply() {
    E.tg(windG.gain, LV.wind * P.wind); E.tg(whG.gain, LV.whistle * P.whistle); E.tg(rainG.gain, LV.rain * P.rain); E.tg(seaG.gain, LV.sea * P.sea);
    E.tg(droneG.gain, LV.drone * P.drone, 2); E.tg(padG.gain, LV.pad * P.pad, 2); E.tg(E.lp.frequency, P.lp, 0.8); E.tg(padF.frequency, P.padCut, 1.5);
    if (set !== P.set) { const first = set == null; set = P.set; if (!first && E.now() + 1.5 < nx.chord) nx.chord = E.now() + 1.5; } // 和音の色が変わったら 早めに次の和音へ
  }
  return {
    mood(m) { P = moodTargets(m); if (on) apply(); },
    start() {
      if (on) return; on = true;
      const t = E.now();
      Object.assign(nx, { chord: t + 0.05, bell: t + R(1.5, 3), glint: t + 1, crick: t + 1, bub: t + 1, drip: t, gust: t });
      apply();
    },
    get on() { return on; },
    // 250ms ごと：少し先の音を予約する
    tick() {
      if (!on) return;
      const t = E.now() + 0.12;
      if (t >= nx.chord) chord(Math.max(t, nx.chord));
      if (t >= nx.bell) bellTick(t);
      if (t >= nx.glint) { if (P.glint > 0.05 && Math.random() < P.glint) glint(t); nx.glint = t + R(1.5, 4.5); }
      if (t >= nx.crick) { if (P.crick > 0.05) cricket(t, P.crick); nx.crick = t + R(1.2, 3.5); }
      if (t >= nx.bub) { if (P.sea > 0.3) bubbles(t); nx.bub = t + R(1, 4); }
      if (P.rain > 0.15) { while (nx.drip < t + 0.25) { drip(Math.max(t, nx.drip)); nx.drip += R(0.06, 0.4) / P.rain; } } else nx.drip = t;
      if (t >= nx.gust) { gustNow(t); nx.gust = t + R(2.5, 5); }
    },
  };
}
