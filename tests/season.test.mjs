// 窓の季節と生き物のくらし（12/9・ルール版8 の窓）：季節の時計・lifeOf と seasonOf の既定値・季節の見た目・冬のくらし・足場・ボタン
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY_SEC, DAYLEN } from '../src/view/land/sky.js';
import { seasonAt, seasonLook, seasonLand, seasonSprite, SEASON_DAYS, SNOW_ROLE } from '../src/view/land/season.js';
import { lifeOf, seasonOf, setLifeDebug, SEASON_DEFAULT } from '../src/view/land/life.js';
import { winterPhase, kidScale } from '../src/view/land/critters.js';
import { frameQuiet, civWatch, holdBuilding } from '../src/view/land/events.js';
import { K } from '../src/view/land/terrain.js';

const model = { fixed: { dayOffset: 0 }, tT: 12, temp: 12, ground: { vegNear: 0.6 } };
const at = (day, phase) => (day + phase) * DAY_SEC * 1000;

test('時計：1日＝5分・季節は1日ごと（春→夏→秋→冬・4日で1年）・さいごの夜に次へ移って夜明けでなりきる', () => {
  assert.equal(DAY_SEC, 300);
  assert.equal(SEASON_DAYS, 1);
  for (let d = 0; d < 8; d++) { const s = seasonAt(at(d, 0.3), model); assert.equal(s.idx, d % 4); assert.deepEqual(s.w.map((x) => Math.round(x)), [0, 1, 2, 3].map((k) => (k === d % 4 ? 1 : 0))); }
  const dusk = seasonAt(at(0, DAYLEN + 0.02), model), late = seasonAt(at(0, 0.97), model), dawn = seasonAt(at(1, 0.001), model);
  assert.ok(dusk.w[0] > 0.95, '夜のはじめは まだ春');
  assert.ok(late.w[1] > 0.5 && late.w[0] < 0.5, '夜のおわりは ほとんど夏');
  assert.ok(dawn.w[1] === 1 && dawn.idx === 1, '夜明けで夏になりきる');
  for (let k = 0; k < 400; k++) { const a = seasonAt(at(0, k / 400), model), b = seasonAt(at(0, (k + 1) / 400), model); assert.ok(Math.abs(a.w[1] - b.w[1]) < 0.05, '季節はゆっくり移る'); }
});

test('?season で止める：整数はその季節のまま・小数はその所', () => {
  for (const ph of [0.1, 0.5, 0.9]) { const s = seasonAt(at(5, ph), model, 3); assert.equal(s.idx, 3); assert.equal(s.w[3], 1); }
  const s = seasonAt(at(2, 0.1), model, 2.6);
  assert.equal(s.idx, 2); assert.ok(Math.abs(s.y - 2.6) < 1e-9);
});

test('lifeOf と seasonOf：しくみの約束の名前を読む・無い時は前の決め方', () => {
  setLifeDebug('', null);
  const graze = { traits: { meat: 0.1 }, genome: { cooperation: 0.6 } }, lone = { traits: { meat: 0.7 }, genome: { cooperation: 0.1 } };
  assert.deepEqual(lifeOf(graze, 3), { winter: 'stay', social: 'herd', group: 3, count: 3, given: false });
  assert.deepEqual(lifeOf(lone, 2), { winter: 'stay', social: 'solo', group: 2, count: 2, given: false }, '無い時は今の数のまま');
  assert.equal(lifeOf({ traits: { winter: 'sleep', social: 'pair', group: 5 } }).count, 2);
  assert.equal(lifeOf({ traits: { winter: 'migrate', social: 'herd', group: 6 } }).count, 6);
  assert.equal(lifeOf({ traits: { winter: 'fly', social: 'party' } }).winter, 'stay', '知らない値は既定');
  assert.equal(lifeOf({ traits: { social: 'solo', group: 7 } }).count, 1);
  setLifeDebug('sleep,colony', '0.8');
  assert.equal(lifeOf(lone).winter, 'sleep'); assert.equal(lifeOf(lone).social, 'colony');
  assert.equal(seasonOf({ planet: {} }, 'r1'), 0.8);
  setLifeDebug('', null);
  assert.equal(seasonOf({ planet: {} }, 'r1'), SEASON_DEFAULT);
  assert.equal(SEASON_DEFAULT, 0.35);
  assert.equal(seasonOf({ planet: { seasonAmp: 0.6 } }, 'r1'), 0.6);
  assert.equal(seasonOf({ planet: { seasonAmp: 0.6, regions: [{ id: 'r1', season: 0 }] } }, 'r1'), 0, '常夏の地域');
});

test('季節の見た目：常夏は雪も氷も落葉もなし・強い冬は雪と落葉・秋は落ち葉', () => {
  const S = (i) => seasonAt(0, model, i);
  const trop = seasonLook(S(3), 0, model), cold = seasonLook(S(3), 0.9, model), fall = seasonLook(S(2), 0.9, model), spring = seasonLook(S(0), 0.9, model);
  assert.equal(trop.snow, 0); assert.equal(trop.ice, 0); assert.equal(trop.leaf, 1); assert.ok(trop.wet < 0, '常夏の「冬」は乾季');
  assert.ok(cold.snow > 0.6 && cold.ice > 0.3 && cold.leaf < 0.3);
  assert.ok(fall.falling > 0.5 && fall.snow === 0);
  assert.ok(spring.flowers > 0.5);
  assert.equal(seasonLook(S(3), 0.9, { ...model, temp: 90, tT: 70 }).snow, 0, 'とても暑い星に雪はふらない');
});

test('地形の色は季節の見た目が変わった時だけ・雪の量に合わせてつもる・冬は岸から凍る', () => {
  const W = 40, H = 20, n = W * H, g = { W, H, mask: new Uint8Array(n).fill(K.GROUND), alb: new Uint8ClampedArray(n * 3).fill(90), cls: new Uint8Array(n).fill(4), rank: new Uint8Array(n) };
  for (let i = 0; i < n; i++) g.rank[i] = (i * 37) % 256;
  for (let x = 30; x < W; x++) for (let y = 0; y < H; y++) { const i = y * W + x; g.mask[i] = K.WATER; g.cls[i] = 10; g.rank[i] = (x - 29) * 3; }
  const look = (i, a) => seasonLook(seasonAt(0, model, i), a, model);
  assert.equal(seasonLand(g, model, look(1, 0.9)), true);
  assert.equal(seasonLand(g, model, look(1, 0.9)), false, '同じ見た目ならぬりなおさない');
  seasonLand(g, model, look(3, 0.9));
  const snowy = g.snowy.reduce((a, x) => a + x, 0) / (30 * H);
  assert.ok(snowy > 0.5, `雪 ${snowy}`);
  assert.ok(g.smask && g.smask[5 * W + 30] === K.ICE && g.smask[5 * W + 39] === K.WATER, '岸の近くから凍る');
  seasonLand(g, model, look(1, 0.9));
  assert.equal(g.smask, null); assert.equal(g.snowy.reduce((a, x) => a + x, 0), 0, '夏は雪も氷もなし');
});

test('絵の雪は上の空いた所だけ（屋根・葉の上）', () => {
  const N = 16, px = Array.from({ length: N }, (_, y) => Array.from({ length: N }, (_, x) => (y >= 4 && x >= 3 && x < 13 ? 3 : 0)));
  const out = seasonSprite({ pixels: px, palette: [null, [0, 0, 0], [1, 1, 1], [50, 90, 40]] }, { snow: 1, leaf: 1, tone: '0,0,0,0,0' }, 'bd');
  const cnt = out.pixels.flat().filter((v) => v === SNOW_ROLE).length;
  assert.ok(cnt > 0 && cnt <= 10, `雪 ${cnt}（上のふちの10ドットまで）`);
  assert.ok(out.pixels.slice(5).flat().every((v) => v !== SNOW_ROLE));
});

test('冬のくらし：冬ごもりと渡りは冬に出ない・季節の弱い窓ではみんな冬も歩く・春の子は夏の終わりに大きさがそろう', () => {
  const se = (y, a = 0.9) => ({ y, a });
  const sleep = { winter: 'sleep' }, mig = { winter: 'migrate' }, stay = { winter: 'stay' };
  assert.equal(winterPhase(sleep, se(1.5)), 'out'); assert.equal(winterPhase(sleep, se(2.6)), 'leaving'); assert.equal(winterPhase(sleep, se(3.5)), 'gone'); assert.equal(winterPhase(sleep, se(0.1)), 'waking');
  assert.equal(winterPhase(mig, se(2.4)), 'leaving'); assert.equal(winterPhase(mig, se(3.2)), 'gone'); assert.equal(winterPhase(mig, se(0.5)), 'out');
  assert.equal(winterPhase(stay, se(3.5)), 'out');
  assert.equal(winterPhase(sleep, se(3.5, 0.1)), 'out', '常夏に近い窓');
  assert.ok(Math.abs(kidScale(0.12) - 0.6) < 1e-9); assert.equal(kidScale(2), 1);
});

test('新しい発明：その町の建物1つに足場・外れるまで前の絵（開いた時・ジャンプは演出しない）', () => {
  const img = (k) => ({ pixels: [[k]], palette: [] }), A = img(1), B = img(2);
  const v = (n, tick) => ({ tick, civs: [{ id: 'C1', state: 'alive', techs: Array.from({ length: n }, () => ({})) }] });
  assert.equal(frameQuiet(v(1, 100), true, 'k'), true);
  civWatch(v(1, 100), 10, true);
  const it0 = { pid: 'bd:C1:0', key: 'a', img: A }; holdBuilding(it0, 'C1', 0, 1, 10, true, 0);
  assert.equal(frameQuiet(v(2, 101), false, 'k'), false);
  civWatch(v(2, 101), 11, false);
  const it1 = { pid: 'bd:C1:0', key: 'b', img: B }; holdBuilding(it1, 'C1', 0, 1, 11, false, 0);
  assert.equal(it1.img, A, '足場の間は前の絵'); assert.ok(it1.scaf >= 0 && it1.scaf < 0.1);
  const it2 = { pid: 'bd:C1:0', key: 'b', img: B }; holdBuilding(it2, 'C1', 0, 1, 11 + 40, false, 0);
  assert.equal(it2.img, B, '足場が外れると新しい絵'); assert.equal(it2.scaf, undefined);
  assert.equal(frameQuiet(v(3, 5000), false, 'k'), true, 'tick が大きくとんだ（ジャンプ・早回し）');
});

test('ボタン：地上に「宇宙へ」は出さない・写すは上の壁の右（前の「宇宙へ」の場所）', () => {
  const js = readFileSync(new URL('../assets/main.js', import.meta.url), 'utf8'), html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(!/\bback:\s*\{/.test(js), 'ACTIONS に back がない');
  assert.ok(!/want\.push\(\['back'/.test(js), 'ボタンの行に back を出さない');
  assert.match(js, /share:\s*\{[^}]*kind:\s*'corner'/);
  assert.ok(!js.includes('cornerl') && !html.includes('cornerl'), '左上の写すはなくした');
});
