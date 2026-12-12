// 12/12 音：BGM の景色のまざり方・効果音の対応・音量のセーブ・しくみに さわらないこと
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { moodTargets, PRESET, CHORDS, PEN } from '../src/audio/bgm.js';
import { SE, PRESS_SE, eventSe } from '../src/audio/se.js';
import { makeSound, moodOf, readVol, SOUND_KEY, DEFAULT_VOL } from '../src/audio/sound.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('景色のまざり方：どんな組み合わせでも はばの中', () => {
  const keys = Object.keys(PRESET.day);
  for (let i = 0; i < 400; i++) {
    const r = () => Math.random();
    const m = { space: r() < 0.2 ? 1 : 0, night: r(), rain: r() * r(), snow: r() * r(), crisis: r() < 0.2 ? r() : 0, sea: r() < 0.2 ? 1 : 0, wind: r(), fog: r() < 0.2 ? r() : 0 };
    const o = moodTargets(m);
    for (const k of keys) assert.ok(Number.isFinite(o[k]) && o[k] >= 0, `${k}=${o[k]}`);
    assert.ok(o.lp >= 600 && o.lp <= 14000, `lp ${o.lp}`);
    assert.ok(CHORDS[o.set] && PEN[o.set], o.set);
  }
  assert.equal(moodTargets({ space: 1 }).set, 'space');
  assert.equal(moodTargets({ night: 1 }).set, 'night');
  assert.equal(moodTargets({ crisis: 1 }).set, 'crisis');
  assert.ok(moodTargets({ sea: 1 }).lp < 1000, '海の底は こもる');
  assert.ok(moodTargets({ night: 1 }).crick > 0.9 && moodTargets({}).crick === 0, '虫の声は夜だけ');
  assert.ok(moodTargets({ rain: 1 }).rain > 0.9 && moodTargets({ night: 1, rain: 1 }).crick < 0.05, '雨の夜は虫がしずか');
  assert.ok(moodTargets({ fog: 1 }).lp < moodTargets({}).lp / 4, 'くもりの間は 音もくもる');
});

test('窓の様子 → 音の景色', () => {
  assert.equal(moodOf(null, true).space, 1);
  const info = { L: { night: 0.8 }, wx: { rain: 0.5, snow: 0, wind: -1.2 }, under: false, crisis: null };
  const m = moodOf(info, false, 0.3);
  assert.equal(m.space, 0); assert.equal(m.night, 0.8); assert.equal(m.rain, 0.5); assert.equal(m.fog, 0.3); assert.ok(m.wind > 0.7 && m.wind <= 1);
  assert.equal(moodOf({ ...info, under: true }, false).sea, 1);
  const cr = moodOf({ ...info, crisis: { signs: { quake: 0.6, air: 0.1 } } }, false).crisis;
  assert.ok(cr > 0.6 && cr <= 1, `危機 ${cr}`);
  assert.equal(moodOf({ ...info, crisis: null, shatter: 0.9 }, false).crisis, 0.9);
});

test('ボタンとできごとに 音がある', () => {
  const src = read('../assets/main.js'), body = src.slice(src.indexOf('const ACTIONS = {'), src.indexOf('function press('));
  const keys = [...body.matchAll(/^\s{2}(\w+): \{ label:/gm)].map((x) => x[1]);
  assert.ok(keys.length >= 25, `ACTIONS ${keys.length}`);
  for (const k of keys) assert.ok(PRESS_SE[k], `ボタン ${k} の音がない`);
  for (const n of Object.values(PRESS_SE)) assert.equal(typeof SE[n], 'function', n);
  for (const n of ['born', 'forming', 'town', 'era', 'newlife', 'omen', 'avert', 'crack', 'space', 'rebirth', 'ruins', 'fade', 'ai', 'holo_on', 'holo_off', 'log', 'fog', 'clear']) assert.equal(typeof SE[n], 'function', n);
  for (const n of [...src.matchAll(/sound\.(?:se|cue)\('(\w+)'/g)].map((x) => x[1])) assert.equal(typeof SE[n], 'function', `main.js の ${n}`);
  assert.equal(eventSe([{ type: 'civ' }, { type: 'collapse' }]), 'crack', '強い方を1つ');
  assert.equal(eventSe([{ type: 'tech' }, { type: 'extinct' }]), null, 'よくある できごとは鳴らさない');
  assert.equal(eventSe([{ type: 'civ' }]), 'town');
});

test('音量：セーブとは別のキー・はばの外はもどす・音がない所でも止まらない', () => {
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  assert.deepEqual(readVol(store), DEFAULT_VOL);
  const snd = makeSound(store);
  snd.unlock(); snd.mood({ L: { night: 1 } }, false, 0); snd.mood(null, true);
  assert.equal(snd.se('tap'), false); assert.equal(snd.press('warm'), false); snd.events([{ type: 'civ' }]); snd.hide(true); snd.hide(false);
  snd.setVol('music', 0.25); snd.setVol('se', 7);
  assert.equal(SOUND_KEY !== 'hoshikuzu.v1', true);
  assert.deepEqual(JSON.parse(mem.get(SOUND_KEY)), { music: 0.25, se: 1 });
  assert.deepEqual(readVol(store), { music: 0.25, se: 1 });
  mem.set(SOUND_KEY, '{"music":"x","se":-3}'); assert.deepEqual(readVol(store), { music: DEFAULT_VOL.music, se: 0 });
  mem.set(SOUND_KEY, 'こわれた'); assert.deepEqual(readVol(store), DEFAULT_VOL);
});

test('音は しくみに さわらない（星の結果は 音で変わらない）', () => {
  for (const f of readdirSync(new URL('../src/audio/', import.meta.url))) {
    const s = read(`../src/audio/${f}`);
    assert.ok(!/from '\.\.\/(sim|core)\//.test(s), `${f} が しくみを読んでいる`);
    assert.ok(!/makeRng/.test(s), `${f} が しくみの乱数を使っている`);
  }
});

test('音量のことばは フォントの字だけ', () => {
  const py = read('../tools/font_subset.py'), str = (k) => (py.match(new RegExp(`^${k} = '([^']*)'`, 'm')) || [])[1] || '';
  const font = new Set(str('KANJI') + str('SHARE') + str('INFO') + str('TALK') + str('SOUND'));
  const words = [...read('../src/view/volume.js').matchAll(/\['\w+', '([^']+)'/g)].map((x) => x[1]);
  assert.deepEqual(words, ['音楽', '効果音']);
  for (const w of words) for (const ch of w) if (/[一-鿿]/.test(ch)) assert.ok(font.has(ch), ch);
});
