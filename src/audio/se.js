// 効果音（12/12）：どれも WebAudio でその場で作る。毎回すこしずつ ちがう鳴り方（高さ・左右・ゆれ）
// SE[name](E)：鳴らす。PRESS_SE：ボタン → 音。eventSe：しくみの できごと → 音（数は出さない・音だけ）
import { R, pickOne } from './engine.js';

const HI = [86, 88, 90, 93, 95];
const mar = (E, m, t, v) => E.bell(m, t, v, { bus: 's', ratio: 4, idx: 0.35, dec: 0.8, send: 0.3 }); // 木の音（マリンバのような）
const S = (E) => E.now() + 0.01;
// 12/15 U2：はじめの集めるの段（k＝1〜3）。k+1 この鈴が少しずつ高く・段が上がるほど長く ひびく
const gstep = (E, k) => { const t = S(E); [74, 78, 81, 86].slice(0, k + 1).forEach((m, i) => E.bell(m + 2 * k, t + i * 0.07, 0.4 + 0.08 * k, { bus: 's', ratio: 2, dec: 1.3 + 0.3 * k, send: 0.5 })); };

export const SE = {
  // ---- 星ができるまで ----
  tap(E) { const t = S(E); E.bell(pickOne(HI), t, R(0.6, 0.9), { bus: 's', send: 0.35, dec: 1.2, ratio: 3.5 }); E.nz({ t, d: 0.08, amp: 0.04, type: 'highpass', f: 7000 }); },
  // 12/15 U2：はじめの集めるの 1/4・2/4・3/4（段ごとに音がふえて少し高く・長く）
  gstep1(E) { gstep(E, 1); }, gstep2(E) { gstep(E, 2); }, gstep3(E) { gstep(E, 3); },
  pull(E) { const t = S(E); E.nz({ t, type: 'lowpass', f: 200, f2: 900, d: 0.9, a: 0.25, amp: 0.18, q: 0.8, send: 0.3 }); E.bell(69, t + 0.25, 0.6, { bus: 's', ratio: 2, dec: 1.8, send: 0.4 }); },
  rock(E) { const t = S(E); E.bell(64, t, 0.8, { bus: 's', ratio: 1.5, idx: 0.6, dec: 0.9, send: 0.3 }); E.bell(71, t + 0.08, 0.6, { bus: 's', ratio: 1.5, idx: 0.6, dec: 1, send: 0.3 }); E.nz({ t, d: 0.12, amp: 0.08, type: 'lowpass', f: 700 }); },
  ice(E) { const t = S(E); E.bell(88, t, 0.7, { bus: 's', ratio: 3.5, dec: 1.4, send: 0.4 }); E.bell(95, t + 0.07, 0.6, { bus: 's', ratio: 3.5, dec: 1.6, send: 0.4 }); },
  mystic(E) { const t = S(E); [81, 85, 88, 92].forEach((m, i) => E.bell(m, t + i * 0.05, 0.45, { bus: 's', ratio: 1.41, idx: 0.9, dec: 1.8, send: 0.6 })); },
  forming(E) { const t = S(E); [50, 57, 62].forEach((m) => E.swell(m, t, 1.4, 2.4, 0.05, { send: 0.6 })); E.nz({ t, f: 300, f2: 1800, d: 2.2, a: 1, amp: 0.05, q: 0.8, send: 0.5 }); },
  born(E) { const t = S(E); [62, 69, 74, 78].forEach((m, i) => E.swell(m, t + i * 0.05, 0.5, 2.5, 0.06)); [74, 78, 81, 86, 90].forEach((m, i) => E.bell(m, t + 0.3 + i * 0.12, 0.6, { bus: 's', dec: 2.5, send: 0.5 })); E.tone({ t, f: 110, f2: 55, d: 1.2, amp: 0.25 }); },
  comet(E) { const t = S(E); E.nz({ t, f: 6000, f2: 1400, d: 1.2, a: 0.15, amp: 0.1, q: 1.2, send: 0.4, pan: 0.5 }); E.bell(90, t + 0.2, 0.5, { bus: 's', ratio: 3.5, dec: 1.5, send: 0.5, pan: 0.4 }); },
  impact(E) { const t = S(E) + 0.35; E.tone({ t, f: 120, f2: 38, d: 0.7, amp: 0.5 }); E.nz({ t, type: 'lowpass', f: 1200, f2: 200, d: 1, amp: 0.28, q: 0.6, send: 0.3 }); },
  tilt(E) { const t = S(E); E.nz({ t, f: 700, f2: 2400, d: 0.7, a: 0.2, amp: 0.1, q: 2, pan: -0.6, send: 0.3 }); E.nz({ t: t + 0.5, f: 2400, f2: 700, d: 0.8, a: 0.2, amp: 0.1, q: 2, pan: 0.6, send: 0.3 }); },
  volcano(E) { const t = S(E); E.nz({ t, type: 'lowpass', f: 160, d: 2.2, a: 0.3, amp: 0.45, q: 0.7 }); for (let i = 0; i < 6; i++) E.nz({ t: t + 0.3 + R(0, 1.4), d: 0.05, amp: 0.07, f: R(1500, 3500), q: 3, pan: R(-0.5, 0.5) }); },
  down(E) { const t = S(E); E.nz({ t, f: 3200, f2: 260, d: 1.6, a: 0.3, amp: 0.07, q: 0.8, send: 0.4 }); [69, 64, 62].forEach((m, i) => E.swell(m, t + i * 0.18, 0.5, 1.8, 0.045, { send: 0.6 })); },
  // 12/15 降り立つ（landing.js の LAND と同じ時刻）：ざっ（着地のドンと砂あらし）・ざざっ（2回）・フォーン（世界が点く）
  landing(E) { const t = S(E); E.tone({ t, f: 110, f2: 42, glide: 0.25, d: 0.4, amp: 0.4 }); E.nz({ t, f: 2600, d: 0.14, amp: 0.16, q: 0.6 }); E.nz({ t: t + 0.3, f: 3000, d: 0.09, amp: 0.12, q: 0.6 }); E.nz({ t: t + 0.46, f: 2400, d: 0.08, amp: 0.1, q: 0.6 }); [57, 64, 69, 76].forEach((m, i) => E.swell(m, t + 0.56 + i * 0.03, 0.35, 2.2, 0.05, { send: 0.6 })); E.bell(88, t + 0.7, 0.45, { bus: 's', dec: 2.4, send: 0.7 }); },
  // ---- 見守る（下の壁のボタン）----
  menu(E) { const t = S(E); E.tone({ t, f: 540, f2: 360, glide: 0.06, d: 0.14, amp: 0.18 }); E.nz({ t, d: 0.025, amp: 0.05, f: 2500, q: 2 }); },
  back(E) { const t = S(E); E.tone({ t, f: 360, f2: 520, glide: 0.06, d: 0.13, amp: 0.14 }); },
  warm(E) { const t = S(E); E.tone({ t, type: 'triangle', f: 330, f2: 660, glide: 0.5, d: 0.8, a: 0.2, amp: 0.09, send: 0.4 }); E.bell(81, t + 0.25, 0.55, { bus: 's', ratio: 2, dec: 1.6, send: 0.4 }); E.bell(86, t + 0.4, 0.5, { bus: 's', ratio: 2, dec: 1.8, send: 0.4 }); },
  cool(E) { const t = S(E); [95, 91, 88].forEach((m, i) => E.bell(m, t + i * 0.1, 0.5, { bus: 's', ratio: 3.5, idx: 1.6, dec: 1.4, send: 0.5 })); E.nz({ t, d: 0.7, a: 0.2, amp: 0.035, type: 'highpass', f: 6000 }); },
  rain(E) { const t = S(E); E.nz({ t, type: 'highpass', f: 2000, d: 1.8, a: 0.5, amp: 0.07 }); for (let i = 0; i < 7; i++) { const f = R(1800, 3600); E.tone({ t: t + 0.2 + R(0, 1.3), f, f2: f * 0.7, d: 0.05, amp: R(0.03, 0.07), pan: R(-0.8, 0.8) }); } },
  nurture(E) { const t = S(E); E.tone({ t, f: 380, f2: 820, glide: 0.1, d: 0.14, amp: 0.12 }); E.bell(83, t + 0.08, 0.6, { bus: 's', ratio: 2, dec: 1.6, send: 0.4 }); E.bell(88, t + 0.2, 0.5, { bus: 's', ratio: 2, dec: 1.6, send: 0.4 }); },
  mutate(E) { const t = S(E); [79, 84, 80].forEach((m, i) => E.bell(m, t + i * 0.11, 0.5, { bus: 's', ratio: 1.41, idx: 1.4, dec: 1.6, send: 0.5 })); },
  spread(E) { const t = S(E); [76, 81, 83, 88].forEach((m, i) => E.bell(m, t + i * 0.09, 0.45, { bus: 's', ratio: 2, dec: 1.2, send: 0.4, pan: -0.6 + i * 0.4 })); E.nz({ t, f: 1500, f2: 4000, d: 0.6, amp: 0.03, pan: 0.3 }); },
  wisdom(E) { const t = S(E); mar(E, 81, t, 0.8); mar(E, 86, t + 0.11, 0.8); },
  prosper(E) { const t = S(E); [74, 78, 81].forEach((m) => mar(E, m, t + R(0, 0.02), 0.6)); },
  explore(E) { const t = S(E); [74, 79, 83].forEach((m, i) => mar(E, m, t + i * 0.09, 0.7)); E.bell(91, t + 0.3, 0.4, { bus: 's', ratio: 3.5, dec: 1.6, send: 0.5 }); },
  // ---- AIと窓 ----
  holo_on(E) { const t = S(E); E.tone({ t, type: 'triangle', f: 600, f2: 1400, glide: 0.18, d: 0.28, amp: 0.15, send: 0.3 }); E.tone({ t: t + 0.12, f: 1800, d: 0.09, amp: 0.07 }); E.tone({ t: t + 0.18, f: 2400, d: 0.09, amp: 0.06 }); },
  holo_off(E) { const t = S(E); E.tone({ t, type: 'triangle', f: 1300, f2: 500, glide: 0.2, d: 0.28, amp: 0.12, send: 0.3 }); },
  log(E) { const t = S(E); E.tone({ t, f: 220, a: 0.1, d: 0.7, amp: 0.12 }); [1320, 1760, 2200].forEach((f, i) => E.tone({ t: t + 0.1 + i * 0.09, f, d: 0.09, amp: 0.05 })); },
  ai(E) { const t = S(E); E.bell(88, t, 0.75, { bus: 's', ratio: 1.5, idx: 0.15, dec: 1.8, send: 0.5 }); E.bell(83, t + 0.16, 0.7, { bus: 's', ratio: 1.5, idx: 0.15, dec: 2, send: 0.5 }); },
  newlife(E) { const t = S(E); [78, 81, 86].forEach((m, i) => E.bell(m, t + i * 0.14, 0.6, { bus: 's', ratio: 2, dec: 2, send: 0.5 })); E.nz({ t, d: 0.9, a: 0.3, amp: 0.03, type: 'lowpass', f: 1200 }); },
  town(E) { const t = S(E); [74, 78, 81].forEach((m, i) => mar(E, m, t + i * 0.1, 0.8)); E.swell(50, t, 0.4, 1.8, 0.08); },
  era(E) { const t = S(E); [50, 57, 62, 66, 69].forEach((m) => E.swell(m, t, 1.2, 3, 0.05, { send: 0.6 })); E.bell(93, t + 1.1, 0.7, { bus: 's', dec: 3, send: 0.7 }); },
  fog(E) { const t = S(E); E.nz({ t, type: 'lowpass', f: 3000, f2: 300, d: 1.8, a: 0.4, amp: 0.2, q: 0.5, send: 0.3 }); },
  clear(E) { const t = S(E); E.nz({ t, type: 'highpass', f: 400, f2: 5000, d: 1.2, a: 0.3, amp: 0.05 }); [81, 86, 90].forEach((m, i) => E.bell(m, t + 0.2 + i * 0.22, 0.55, { bus: 's', dec: 2.5, send: 0.6 })); },
  shot(E) { const t = S(E); E.nz({ t, d: 0.03, amp: 0.3, f: 3000, q: 1.5 }); E.nz({ t: t + 0.08, d: 0.04, amp: 0.25, f: 2200, q: 1.5 }); E.bell(95, t + 0.12, 0.7, { bus: 's', ratio: 3.5, dec: 1.2, send: 0.4 }); },
  ruins(E) { const t = S(E); E.swell(57, t, 0.6, 2.2, 0.05); [86, 81, 78, 74].forEach((m, i) => mar(E, m, t + 0.2 + i * 0.16, 0.7)); E.bell(90, t + 1, 0.4, { bus: 's', dec: 2.4, send: 0.6 }); },
  fade(E) { const t = S(E); [69, 64].forEach((m, i) => mar(E, m, t + i * 0.25, 0.45)); }, // 町が遺跡になった（しずかに）
  // ---- 星の一生 ----
  omen(E) { const t = S(E); E.nz({ t, type: 'lowpass', f: 140, d: 2.6, a: 1.2, amp: 0.6, q: 0.7 }); E.swell(63, t + 0.2, 1, 2, 0.05, { pan: -0.3 }); E.swell(64, t + 0.2, 1, 2, 0.05, { pan: 0.3 }); },
  avert(E) { const t = S(E); [62, 66, 69, 74].forEach((m, i) => E.swell(m, t + i * 0.08, 0.6, 2.4, 0.05, { send: 0.6 })); [86, 90, 93].forEach((m, i) => E.bell(m, t + 0.5 + i * 0.15, 0.55, { bus: 's', dec: 2.2, send: 0.6 })); },
  crack(E) { const t = S(E); E.tone({ t, f: 90, f2: 28, glide: 1.2, d: 1.6, amp: 0.45 }); E.nz({ t, type: 'lowpass', f: 900, f2: 150, d: 2.8, amp: 0.35, q: 0.5, send: 0.4 }); [98, 95, 93, 90, 86, 81, 78, 74].forEach((m, i) => E.bell(m, t + 0.3 + i * 0.13, 0.4, { bus: 's', dec: 1.6, send: 0.5 })); },
  space(E) { const t = S(E); E.nz({ t, f: 300, f2: 4000, d: 2.8, a: 1.2, amp: 0.06, q: 0.8, send: 0.6 }); [62, 69, 76, 81].forEach((m) => E.swell(m, t, 1.5, 2.5, 0.04, { send: 0.6 })); },
  rebirth(E) { const t = S(E); let u = t; for (let i = 0; i < 10; i++) { E.bell(pickOne([81, 83, 86, 88, 90, 93, 95, 98]), u, R(0.3, 0.6), { bus: 's', dec: 2, send: 0.7 }); u += R(0.12, 0.25); } },
};

// 下の壁・上の壁のボタン（src/main.js の ACTIONS の key）→ 音
export const PRESS_SE = {
  gather: 'tap', gravity: 'pull', collector: 'pull', down: 'down',
  rock: 'rock', rock2: 'rock', ice: 'ice', ice2: 'ice', mystic: 'mystic', mystic2: 'mystic',
  atmos: 'menu', life: 'menu', civ: 'menu', close: 'back',
  warm: 'warm', cool: 'cool', rain: 'rain', nurture: 'nurture', mutate: 'mutate', spread: 'spread', wisdom: 'wisdom', prosper: 'prosper', explore: 'explore',
  comet: 'comet', impact: 'impact', tilt: 'tilt', volcano: 'volcano', share: 'shot',
};

// 歴史に残る できごと（view(s).history の新しい物）→ 音。強い物を1つだけ（重ならない）
const EV = [
  ['collapse', 'crack'], ['return', 'rebirth'], ['reborn', 'rebirth'], ['avert', 'avert'], ['crisis', 'omen'], ['era', 'era'], ['planet', 'forming'],
  ['civ', 'town'], ['life', 'newlife'], ['revival', 'newlife'], ['rediscover', 'ruins'], ['ruin', 'fade'],
];
export function eventSe(fresh) {
  let best = null, rank = Infinity;
  for (const ev of fresh || []) { const i = EV.findIndex(([k]) => k === ev.type); if (i >= 0 && i < rank) { rank = i; best = EV[i][1]; } }
  return best;
}
