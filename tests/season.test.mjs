// 窓の季節と生き物のくらし（12/9・ルール版8 の窓）：季節の時計（1年の位置）・季節の形は星から（seasonCurve）・lifeOf と orbitOf・季節の見た目・昼の長さ・冬のくらし・足場・ボタン・シェアの季節
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY_SEC, DAYLEN, sunAt } from '../src/view/land/sky.js';
import { yearAt, seasonState, seasonLook, seasonLand, seasonSprite, SEASON_DAYS, YEAR_DAYS, SNOW_ROLE } from '../src/view/land/season.js';
import { lifeOf, orbitOf, setLifeDebug } from '../src/view/land/life.js';
import { winterPhase, kidScale } from '../src/view/land/critters.js';
import { frameQuiet, civWatch, holdBuilding } from '../src/view/land/events.js';
import { K } from '../src/view/land/terrain.js';
import { SEASONN } from '../src/view/share.js';
import { INFO_KANJI } from '../src/view/creature-info.js';

const model = { fixed: { dayOffset: 0 }, tT: 12, temp: 12, ground: { vegNear: 0.6 } };
const at = (day, phase) => (day + phase) * DAY_SEC * 1000;
const orb = (tilt, ecc = 0, lat = 0.47, kind = 'land', peri = 0) => ({ planet: { tilt, ecc, peri }, region: { id: 'r1', kind, band: 't' }, lat, key: `${tilt}|${ecc}|${peri}|${lat}|${kind}` });
const look = (y, o) => seasonLook(seasonState(y, o), model);

test('時計：1日＝5分・1年＝4日（20分）の中の位置・?season は 0・0.25・0.5・0.75・?year はそのまま', () => {
  assert.equal(DAY_SEC, 300); assert.equal(SEASON_DAYS, 1); assert.equal(YEAR_DAYS, 4);
  for (let d = 0; d < 8; d++) assert.ok(Math.abs(yearAt(at(d, 0.5), model) - ((d + 0.5) / 4) % 1) < 1e-9);
  for (let k = 0; k < 400; k++) { const a = yearAt(at(0, k / 100), model), b = yearAt(at(0, (k + 1) / 100), model); assert.ok(Math.abs(b - a) < 0.01 || Math.abs(b - a) > 0.99, '1年はなめらかに進む'); }
  assert.equal(yearAt(at(3, 0.7), model, { season: 2 }), 0.5); assert.equal(yearAt(at(3, 0.7), model, { season: 3 }), 0.75);
  assert.ok(Math.abs(yearAt(at(3, 0.7), model, { year: 0.3 }) - 0.3) < 1e-9);
});

test('季節の形は星から：傾き0の星は一年中同じ・傾いた温帯は四季・極は白夜と極夜・ゆがんだ軌道は長い冬・赤道は雨季と乾季', () => {
  const flat = [0, 0.25, 0.5, 0.75].map((y) => look(y, orb(0)));
  for (const k of flat) { assert.equal(k.snow, 0); assert.equal(k.key, flat[0].key, '季節なしの星は一年中同じ景色'); assert.equal(k.kid, null); }
  const four = orb(40, 0, 0.45);
  assert.ok(look(0.75, four).snow > 0.3 && look(0.75, four).leaf < 0.5, '冬は雪と落葉');
  assert.ok(look(0.55, four).autumn > 0.3 && look(0.55, four).falling > 0.2, '下がっていく時は秋');
  assert.ok(look(0.05, four).spring > 0.3 && look(0.05, four).flowers > 0.3, '上がっていく時は春');
  assert.ok(look(0.25, four).summer > 0.4 && look(0.25, four).snow === 0);
  const polar = orb(60, 0, 0.9);
  assert.equal(seasonState(0.25, polar).day, 1, '白夜'); assert.equal(seasonState(0.75, polar).day, 0, '極夜');
  const ecc = orb(10, 0.45, 0.47, 'land', 0.25), cold = Array.from({ length: 40 }, (_, i) => seasonState((i + 0.5) / 40, ecc).t < -0.35).filter(Boolean).length;
  assert.ok(cold > 16, `長い冬 ${cold}/40`);
  const eq = orb(40, 0, 0.05);
  assert.ok(look(0, eq).wet > 0.5 && look(0.75, eq).wet < -0.5, '赤道は雨季と乾季');
  assert.equal(look(0.25, orb(40, 0, 0.45)).snow, 0);
  assert.equal(seasonLook(seasonState(0.75, four), { ...model, temp: 90, tT: 70 }).snow, 0, 'とても暑い星に雪はふらない');
});

test('昼の長さ：ふつうは前と同じ・白夜は沈まない・極夜は昇らない', () => {
  for (const p of [0, 0.2, 0.33, 0.5, 0.66, 0.8]) { const s = sunAt(p, 0.5), a = p < DAYLEN ? (Math.PI * p) / DAYLEN : Math.PI + (Math.PI * (p - DAYLEN)) / (1 - DAYLEN); assert.ok(Math.abs(s.elev - Math.sin(a)) < 1e-9); }
  for (let p = 0; p < 1; p += 0.02) { assert.ok(sunAt(p, 1).elev > 0.05, '白夜'); assert.ok(sunAt(p, 0).elev < 0, '極夜'); }
});

test('lifeOf と orbitOf：しくみの約束の名前を読む・無い時は前の決め方（傾き・ゆがみ0＝季節なし）', () => {
  setLifeDebug('');
  const graze = { traits: { meat: 0.1 }, genome: { cooperation: 0.6 } }, lone = { traits: { meat: 0.7 }, genome: { cooperation: 0.1 } };
  assert.deepEqual(lifeOf(graze, 3), { winter: 'stay', social: 'herd', group: 3, count: 3, given: false });
  assert.deepEqual(lifeOf(lone, 2), { winter: 'stay', social: 'solo', group: 2, count: 2, given: false }, '無い時は今の数のまま');
  assert.equal(lifeOf({ traits: { winter: 'sleep', social: 'pair', group: 5 } }).count, 2);
  assert.equal(lifeOf({ traits: { winter: 'migrate', social: 'herd', group: 6 } }).count, 6);
  assert.equal(lifeOf({ traits: { winter: 'fly', social: 'party' } }).winter, 'stay', '知らない値は既定');
  assert.equal(lifeOf({ traits: { social: 'solo', group: 7 } }).count, 1);
  const o0 = orbitOf({ planet: { tilt: null, regions: [{ id: 'r0', band: 'p', kind: 'land' }] } }, 'r0');
  assert.deepEqual(o0.planet, { tilt: 0, ecc: 0, peri: 0 }); assert.equal(o0.lat, 0.8, '緯度は latOfBand');
  const o1 = orbitOf({ planet: { tilt: 30, ecc: 0.2, peri: 0.4, regions: [{ id: 'r1', band: 't', kind: 'land', lat: 0.33 }] } }, { id: 'r1' });
  assert.deepEqual(o1.planet, { tilt: 30, ecc: 0.2, peri: 0.4 }); assert.equal(o1.lat, 0.33);
  setLifeDebug('sleep,colony', { tilt: '60', lat: '0.9' });
  assert.equal(lifeOf(lone).winter, 'sleep'); assert.equal(lifeOf(lone).social, 'colony');
  assert.equal(orbitOf({ planet: { tilt: 5 } }, 'r1').planet.tilt, 60); assert.equal(orbitOf({ planet: {} }, 'r1').lat, 0.9);
  setLifeDebug('');
});

test('地形の色は季節の見た目が変わった時だけ・雪の量に合わせてつもる・冬は岸から凍る', () => {
  const W = 40, H = 20, n = W * H, g = { W, H, mask: new Uint8Array(n).fill(K.GROUND), alb: new Uint8ClampedArray(n * 3).fill(90), cls: new Uint8Array(n).fill(4), rank: new Uint8Array(n) };
  for (let i = 0; i < n; i++) g.rank[i] = (i * 37) % 256;
  for (let x = 30; x < W; x++) for (let y = 0; y < H; y++) { const i = y * W + x; g.mask[i] = K.WATER; g.cls[i] = 10; g.rank[i] = (x - 29) * 3; }
  const strong = orb(60, 0, 0.62);
  assert.equal(seasonLand(g, model, look(0.25, strong)), true);
  assert.equal(seasonLand(g, model, look(0.25, strong)), false, '同じ見た目ならぬりなおさない');
  seasonLand(g, model, look(0.75, strong));
  const snowy = g.snowy.reduce((a, x) => a + x, 0) / (30 * H);
  assert.ok(snowy > 0.5, `雪 ${snowy}`);
  assert.ok(g.smask && g.smask[5 * W + 30] === K.ICE && g.smask[5 * W + 39] === K.WATER, '岸の近くから凍る');
  seasonLand(g, model, look(0.25, strong));
  assert.equal(g.smask, null); assert.equal(g.snowy.reduce((a, x) => a + x, 0), 0, '夏は雪も氷もなし');
});

test('絵の雪は上の空いた所だけ（屋根・葉の上）', () => {
  const N = 16, px = Array.from({ length: N }, (_, y) => Array.from({ length: N }, (_, x) => (y >= 4 && x >= 3 && x < 13 ? 3 : 0)));
  const out = seasonSprite({ pixels: px, palette: [null, [0, 0, 0], [1, 1, 1], [50, 90, 40]] }, { snow: 1, leaf: 1, tone: '0,0,0,0,0' }, 'bd');
  const cnt = out.pixels.flat().filter((v) => v === SNOW_ROLE).length;
  assert.ok(cnt > 0 && cnt <= 10, `雪 ${cnt}（上のふちの10ドットまで）`);
  assert.ok(out.pixels.slice(5).flat().every((v) => v !== SNOW_ROLE));
});

test('冬のくらし：きびしい時期（寒い・かわく）の前に出ていく・その間はいない・きびしい時期のない窓ではみんなふつうに暮らす・春の子', () => {
  const sleep = { winter: 'sleep' }, mig = { winter: 'migrate' }, stay = { winter: 'stay' };
  const se = (y, o) => look(y, o), four = orb(40, 0, 0.45), eq = orb(40, 0, 0.05);
  const ph = (life, o) => Array.from({ length: 100 }, (_, i) => winterPhase(life, se(i / 100, o)));
  const s4 = ph(sleep, four), m4 = ph(mig, four);
  assert.ok(s4[75] === 'gone' && m4[75] === 'gone' && s4[25] === 'out', '冬はいない・夏はいる');
  const firstGone = s4.indexOf('gone');
  assert.equal(s4[firstGone - 1], 'leaving', '寒くなる前に もぐりに行く'); assert.equal(m4[firstGone - 1], 'leaving');
  assert.ok(s4.includes('waking'), '春のはじめに出てくる');
  assert.ok(ph(sleep, eq).includes('gone'), '赤道はかわく時期にねむる'); assert.ok(se(0.75, eq).dryHarsh, 'かわく時期の方がきびしい');
  for (const life of [sleep, mig, stay]) assert.ok(ph(life, orb(0)).every((p) => p === 'out'), 'きびしい時期のない窓');
  assert.ok(ph(stay, four).every((p) => p === 'out'));
  assert.ok(se(0.05, four).kid != null && se(0.85, four).kid == null, '春の子は気温の上がりはじめから（冬はいない）');
  assert.ok(Math.abs(kidScale(0) - 0.6) < 1e-9); assert.equal(kidScale(1), 1);
});

test('シェアとホログラムの季節のことばは、フォントにある漢字だけ', () => {
  const py = readFileSync(new URL('../tools/font_subset.py', import.meta.url), 'utf8'), strOf = (k) => (py.match(new RegExp(`^${k} = '([^']*)'`, 'm')) || [])[1] || '';
  const font = new Set(strOf('KANJI') + strOf('SHARE') + INFO_KANJI), info = readFileSync(new URL('../src/view/creature-info.js', import.meta.url), 'utf8').match(/'(かわく[^']*|雨をおって[^']*)'/g) || [];
  assert.equal(info.length, 2);
  for (const s of [...Object.values(SEASONN), ...info]) for (const ch of s) if (/[\u4e00-\u9fff]/.test(ch)) assert.ok(font.has(ch), `${ch}（${s}）`);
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
  const js = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.ok(!/\bback:\s*\{/.test(js), 'ACTIONS に back がない');
  assert.ok(!/want\.push\(\['back'/.test(js), 'ボタンの行に back を出さない');
  assert.match(js, /share:\s*\{[^}]*kind:\s*'corner'/);
  assert.ok(!js.includes('cornerl') && !html.includes('cornerl'), '左上の写すはなくした');
});
