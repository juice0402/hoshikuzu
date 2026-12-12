// 12/12（しょーくん「窓の絵を足す」）：手ごたえの弱かったボタン（雨・広げる・温める）の地面の絵・ほろびた種の最後の1体のホログラム・
// 見た目の細かい所（氷のふち・冬の雪）・軽く（乱数の箱・発明の数え直し）。どれも しくみの結果は変えない
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { grow, SCENES } from '../src/debug/scenes.js';
import { view } from '../src/sim/world.js';
import { drawWindow } from '../src/view/scene.js';
import { debugLand, LAND_SEC } from '../src/view/land/touch-land.js';
import { ACT_COL } from '../src/view/land/touch.js';
import { setContractDebug } from '../src/view/land/life.js';
import { shorePass, K } from '../src/view/land/terrain.js';
import { seasonLook } from '../src/view/land/season.js';
import { debugThings, pickCreature, ghostOf } from '../src/view/land/things.js';
import { debugLife } from '../src/view/land/critters.js';
import { creatureInfo, LAST_INFO, INFO_KANJI } from '../src/view/creature-info.js';
import { makeRng, rngHead, mulberry32, hashString } from '../src/core/rng.js';
import { roomLight } from '../src/view/room-light.js';
import { landModel } from '../src/view/land/model.js';

const sc = SCENES.find((x) => x.name === '雨をふらせた'); // 雪の多い若い星（命あり）・はやく作れる
const s = grow(sc.seed, sc.opts), v = view(s);
const box = () => ({ W: 181, H: 253, d: new Uint8ClampedArray(181 * 253 * 4) });
const T0 = 1.7e12;
let T = 5000;
const frames = (b, vv, ageSec, fx, more = {}) => { let info; for (let i = 0; i < 4; i++) { T += 0.25; info = drawWindow(b, vv, T, s.seed, { now: T0 + ageSec * 1000 + i * 40, phase: 0.35, season: 1, fx, ...more }); } return info; };
const col = (act) => ACT_COL[act].join(',');

test('雨・広げる・温める：押して数秒で 窓の地面に絵が出る（光は押したボタンの色）・しくみは変えない', () => {
  const json = JSON.stringify(v);
  let info = frames(box(), v, 5, { rain: T0 });
  assert.ok(debugLand.puddles >= 3, `水たまり ${debugLand.puddles}`);
  assert.ok(info.lights.some((l) => l[2] === col('rain') && l[5] === 1), '雨の色の光');
  info = frames(box(), v, 3, { spread: T0 });
  assert.ok(debugLand.prints >= 6 && debugLand.sprouts >= 3, `足あと ${debugLand.prints}・芽 ${debugLand.sprouts}`);
  assert.ok(info.lights.some((l) => l[2] === col('spread')), '広げるの色の光');
  info = frames(box(), v, 5, { warm: T0 });
  assert.ok(debugLand.melt > 50, `雪のふちがとける ${debugLand.melt}`);
  assert.ok(debugLand.flowers >= 2, `花 ${debugLand.flowers}`);
  assert.ok(info.lights.some((l) => l[2] === col('warm')), '温めるの色の光');
  assert.equal(JSON.stringify(v), json, '見た目だけ（view は変えない）');
  // 時間がたつと消える・早回しのこまでは出さない
  frames(box(), v, LAND_SEC.rain + 1, { rain: T0 });
  assert.equal(debugLand.puddles, 0);
  frames(box(), v, 5, { warm: T0 }, { fast: true });
  assert.equal(debugLand.melt + debugLand.flowers, 0);
});

test('海の底の窓：広げる＝底に足あとと芽・温める＝底からあたたかい泡', () => {
  setContractDebug({ under: '1' });
  try {
    frames(box(), v, 3, { spread: T0 });
    assert.ok(debugLand.prints + debugLand.sprouts > 3, `底の足あと・芽 ${debugLand.prints}・${debugLand.sprouts}`);
    frames(box(), v, 4, { warm: T0 });
    assert.ok(debugLand.bubbles >= 2, `泡 ${debugLand.bubbles}`);
    assert.equal(debugLand.melt, 0, '海の底に雪どけはない');
  } finally { setContractDebug({}); }
});

test('岸からの氷のふちは まるい（ななめも数える・四角い階段にならない）', () => {
  const W = 41, H = 41, HZ = 0, mask = new Uint8Array(W * H).fill(K.WATER);
  mask[20 * W + 20] = K.GROUND; // まんなかに 1つだけ地面
  const D = new Float32Array(W * H).fill(1e4);
  shorePass(D, mask, W, H, HZ, 1, H, 1); shorePass(D, mask, W, H, HZ, H - 1, 0, -1);
  const at = (x, y) => D[y * W + x];
  assert.equal(at(25, 20), 5); assert.equal(at(20, 25), 10, 'たては2倍（奥行き）');
  assert.ok(Math.abs(at(23, 23) - 3 * Math.sqrt(5)) < 0.01, `ななめ ${at(23, 23)}`); // 前の数え方（横とたてだけ）では 地面が同じ行・列にないので 255
});

test('冬の雪と氷は 温めた分を引いた気温で（連打しても冬は冬・ルール版16）', () => {
  const S = { y: 0.75, t: -0.8, day: 0.4, A: 0.6, th: 1.5 * Math.PI, wet: 0, Aw: 0, thw: 0 };
  const cold = seasonLook(S, { tT: 0, temp: 0 }), warmed = seasonLook(S, { tT: 40, temp: 40, tSnow: 0, tempSnow: 0 }), hot = seasonLook(S, { tT: 40, temp: 40 });
  assert.ok(cold.snow > 0.5);
  assert.equal(warmed.snow, cold.snow); assert.equal(warmed.ice, cold.ice);
  assert.ok(hot.snow < cold.snow, '本当に暑い窓は 雪が少ない');
  const m = landModel({ ...v, planet: { ...v.planet, heatBias: 30 } }, s.seed), m0 = landModel({ ...v, planet: { ...v.planet, heatBias: -10 } }, s.seed);
  assert.equal(m.tSnow, m.tT - 30, '温めた分（プラス）を引く'); assert.equal(m0.tSnow, m0.tT, '冷やした分は そのまま');
});

test('ほろびた種の最後の1体も さわれる：ホログラムに名前と生態・さいごの一言（数字なし）', () => {
  const big = SCENES.find((x) => x.name === '押した手ごたえ・育む'), s2 = grow(big.seed, big.opts), v2 = view(s2);
  let list = []; debugThings.onFrame = (l) => { list = l; };
  const b = box(); let t = 9000;
  for (let i = 0; i < 15; i++) { t += 0.2; drawWindow(b, v2, t, s2.seed, { now: T0 + i * 200, phase: 0.4 }); }
  const shown = [...new Set(list.filter((x) => x.lid).map((x) => x.lid))];
  assert.ok(shown.length >= 1);
  const gone = { ...v2, lineages: v2.lineages.filter((l) => l.id !== shown[0]) };
  for (let i = 0; i < 3; i++) { t += 0.1; drawWindow(b, gone, t, s2.seed, { now: T0 + 3100 + i * 100, phase: 0.4 }); }
  assert.ok(debugLife.ghosts.has(shown[0]), '最後の1体が出ている');
  const l = ghostOf(shown[0]);
  assert.equal(l?.id, shown[0]);
  const it = list.find((x) => x.lid === shown[0]);
  const hit = pickCreature(it.sx + (it.img.pixels.length >> 1), it.top + Math.round(it.img.pixels.length * 0.7), (lid) => gone.lineages.some((o) => o.id === lid) || !!ghostOf(lid));
  assert.equal(hit?.lid, shown[0], 'さわると その子がえらばれる');
  const info = creatureInfo(l, gone, { last: true });
  assert.equal(info.name, l.name); assert.equal(info.lines[0], LAST_INFO);
  assert.ok(info.lines.length >= 3 && info.lines.length <= 5);
  const py = readFileSync(new URL('../tools/font_subset.py', import.meta.url), 'utf8');
  const font = new Set(((py.match(/^KANJI = '([^']*)'/m) || [])[1] || '') + INFO_KANJI);
  for (const line of info.lines) { assert.doesNotMatch(line, /[0-9０-９]/); for (const ch of line.match(/[一-鿿]/g) || []) assert.ok(font.has(ch), ch); }
  debugThings.onFrame = null;
});

test('軽く：乱数の箱（class）と 頭をとっておく乱数は 前と同じ並び', () => {
  for (const keys of [['civ-step', 's1', 120, 'C3'], ['civ-meet', 'x', 0, 'C1-C2'], ['weather', 7, 3]]) {
    const a = makeRng(...keys), b = mulberry32(hashString(keys.join(':'))), c = rngHead(...keys.slice(0, -1))(keys[keys.length - 1]);
    for (let i = 0; i < 200; i++) { const x = b(); assert.equal(a.next(), x); assert.equal(c.next(), x); }
  }
  const r = makeRng('p', 1), q = mulberry32(hashString('p:1'));
  assert.equal(r.int(3, 9), 3 + Math.floor(q() * 7)); assert.equal(r.pick(['a', 'b', 'c']), ['a', 'b', 'c'][Math.floor(q() * 3)]); assert.equal(r.chance(0.5), q() < 0.5);
});

test('部屋の明かり：昼は外の空の色が少し入る（緑の空と金色の空で 部屋の色がちがう）・宇宙の窓は夜の部屋', () => {
  const L = (zen, hor, twi = 0) => ({ zen, hor, day: 1, twi, night: 0, over: 0, key: [1, 1, 1], amb: [1, 1, 1] });
  const sun = { x: 0.5, elev: 0.8 };
  const green = roomLight({ L: L([60, 170, 80], [150, 220, 160]), sun }), gold = roomLight({ L: L([200, 160, 70], [240, 210, 140]), sun });
  assert.ok(green.liteC[1] - green.liteC[0] > gold.liteC[1] - gold.liteC[0] + 20, `${green.liteC} / ${gold.liteC}`);
  assert.ok(green.lite > 0.2 && green.lite < 0.4 && green.lamp < 0.05);
  assert.equal(roomLight(null, true).lamp, 1);
});
