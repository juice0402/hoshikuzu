// 音のまとめ役（12/12）：src/main.js からは ここだけを使う
// ・unlock()：さわるたびに呼ぶ（はじめの1回で音の土台を作る・止まっていたら動かす）
// ・mood(info, inSpace, fog)：毎こま（中で 250ms ごとに まとめる）・press(k)：ボタン・se(name)：効果音・events(fresh)：できごと
// ・音量は セーブ（hoshikuzu.v1）とは別のキー hoshikuzu.sound に（星の結果に まざらない）
import { makeEngine } from './engine.js';
import { makeBgm } from './bgm.js';
import { SE, PRESS_SE, eventSe } from './se.js';

export const SOUND_KEY = 'hoshikuzu.sound';
export const DEFAULT_VOL = { music: 0.6, se: 0.7 };
const c01 = (x, d) => (typeof x === 'number' && isFinite(x) ? Math.max(0, Math.min(1, x)) : d);
export function readVol(store) {
  let raw = null;
  try { raw = JSON.parse(store?.getItem(SOUND_KEY) || 'null'); } catch { raw = null; }
  return { music: c01(raw?.music, DEFAULT_VOL.music), se: c01(raw?.se, DEFAULT_VOL.se) };
}

// 窓の様子 → 音の景色（数は 0〜1）。info は scene.js の drawWindow の返り（L.night・wx.rain など）
export function moodOf(info, inSpace, fog = 0) {
  if (inSpace || !info) return { space: 1, fog };
  const L = info.L || {}, wx = info.wx || {}, cr = info.crisis;
  const sign = cr && cr.signs ? Math.max(0, ...Object.values(cr.signs).map((x) => +x || 0)) : 0;
  const crisis = Math.max(cr ? Math.min(1, 0.25 + 0.75 * sign) : 0, info.shatter || 0);
  return { space: 0, night: L.night || 0, rain: wx.rain || 0, snow: wx.snow || 0, wind: Math.min(1, Math.abs(wx.wind || 1) / 1.6), sea: info.under ? 1 : 0, crisis, fog };
}

const GAP = { tap: 70 }; // 同じ音は少しあける（連打でにぎやかになりすぎない）

// 12/15 codex-irai #4 の 1：localStorage は「さわるだけ」で投げる端末がある（保存がこばまれた Safari など）→ 投げたら保存なしで鳴らす
export function safeStore() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } }
export function makeSound(store = safeStore()) {
  const vol = readVol(store);
  let E = null, bgm = null, timer = 0, mood = { space: 1 }, moodAt = 0, lastEv = -1e9, hidden = false;
  const last = {};
  const save = () => { try { store?.setItem(SOUND_KEY, JSON.stringify(vol)); } catch { /* 書けなくても鳴らす */ } };
  const ok = () => E && E.running() && !hidden;
  const quiet = () => vol.music <= 0 && vol.se <= 0; // 両方 0 の時は 音の土台ごと止める（電池）
  function boot() {
    E = makeEngine(vol);
    if (!E) return;
    bgm = makeBgm(E); bgm.mood(mood);
    // 12/15 codex-irai #4 の 5：電話やほかのアプリの音で止められた（iOS の interrupted）あと、見えていて音量があれば こちらから動かしなおす（さわらずに見守っていても）
    let again = false;
    E.ctx.addEventListener?.('statechange', () => {
      const st = E.ctx.state;
      if (hidden || quiet() || again || st === 'running' || st === 'closed') return;
      again = true;
      E.ctx.resume().catch(() => {}).finally(() => { again = false; });
    });
    timer = setInterval(() => { if (!ok() || vol.music <= 0) return; if (!bgm.on) { bgm.start(); E.setMusic(vol.music, 1.4); } bgm.tick(); }, 250); // はじめは4秒ほどで ふわっと
  }
  const api = {
    unlock() { if (!E) boot(); if (E && !hidden && !quiet() && !E.running()) E.kick(); },
    mood(info, inSpace, fog) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - moodAt < 250) return;
      moodAt = now;
      if (info && info.boot && !inSpace) return; // 絵を作っている間（窓がうすく暗い）は前の景色の音のまま
      mood = moodOf(info, inSpace, fog);
      if (bgm) bgm.mood(mood);
    },
    se(name, force) {
      if (!ok() || !SE[name] || vol.se <= 0) return false;
      const now = performance.now();
      if (now - (last[name] || -1e9) < (GAP[name] ?? 250)) return false;
      if (name === 'ai' && !force && now - lastEv < 1500) return false; // できごとの音のすぐあとの AI の音は はぶく
      last[name] = now;
      SE[name](E);
      return true;
    },
    press(k) { const n = PRESS_SE[k]; return n ? api.se(n) : false; },
    cue(name) { if (api.se(name)) lastEv = performance.now(); }, // できごとの音（このあと 1.5秒は AI の音を はぶく）
    events(fresh) { const n = eventSe(fresh); if (n) api.cue(n); },
    // 見えない間は止める（電池）。もどったら動かす（動かない端末は次にさわった時）
    hide(h) { hidden = h; if (!E) return; if (h || quiet()) E.ctx.suspend().catch(() => {}); else E.ctx.resume().catch(() => {}); },
    get vol() { return { ...vol }; },
    setVol(k, v) {
      vol[k] = c01(v, vol[k]); save();
      if (!E) return;
      if (k === 'music') { if (bgm.on) E.setMusic(vol.music); } else E.setSe(vol.se);
      if (quiet()) E.ctx.suspend().catch(() => {}); else if (!hidden && !E.running()) E.kick();
    },
    get state() { return E ? E.ctx.state : 'none'; },
    stop() { clearInterval(timer); },
  };
  return api;
}
