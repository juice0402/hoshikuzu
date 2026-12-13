// 12/12（しょーくん「生物がいろんな動作やアクションをするようになってほしい」）：体型ごとの得意技・天気や空への反応・生き物どうし（見た目だけ）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grow, SCENES } from '../src/debug/scenes.js';
import { view } from '../src/sim/world.js';
import { drawWindow } from '../src/view/scene.js';
import { setContractDebug, setLifeDebug } from '../src/view/land/life.js';
import { debugThings, debugWalkers } from '../src/view/land/things.js';
import { inkCols, liftImg, rollImg, flipVImg, coilImg, mouthImg, wagImg, bowBackImg, movesOf, MOVE_SEC, toolAt, kickAt, splashRingAt } from '../src/view/land/moves.js';

const box = () => ({ W: 181, H: 253, d: new Uint8ClampedArray(181 * 253 * 4) });
const T0 = 1.7e12;
let T = 20000;
// 場面を secs 秒（1秒に fps こま）すすめて、はじまった動き（act.k）を数える。each(list, walkers, t) を毎こま
function run(st, o, secs, each = null, fps = 10) {
  setContractDebug(o); setLifeDebug(o.life, o);
  const v = view(st), b = box(), kinds = {}, seen = new Map();
  let list = []; debugThings.onFrame = (l) => { list = l; };
  T += 100;
  for (let k = 0; k < secs * fps; k++) {
    const t = T + k / fps;
    drawWindow(b, v, t, st.seed, { now: T0 + (k * 1000) / fps, phase: o.time ?? 0.35, season: o.season, year: o.year, fx: o.fx ? o.fx(k / fps) : {} });
    for (const [id, w] of debugWalkers()) { const a = w.act; if (a && Math.abs(w.t - t) < 1 && seen.get(id) !== a) { seen.set(id, a); kinds[a.k] = (kinds[a.k] || 0) + 1; } }
    if (each) each(list, debugWalkers(), t);
  }
  T += secs;
  debugThings.onFrame = null; setContractDebug({}); setLifeDebug('', {});
  return kinds;
}
const sc = (name) => SCENES.find((x) => x.name === name);
const land = sc('動き：鳥・ヘビ・カエル'), landS = grow(land.seed, land.opts);
const eco = sc('動き：雨やどり'), ecoS = grow(eco.seed, eco.opts);

test('体の形：整数ピクセルのまま・足もとがそろう・色は もとの絵の色だけ', () => {
  const n = 16, px = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => (x >= 3 && x <= 12 && y >= 6 && y <= 13 ? (x > 9 && y < 9 ? 2 : 1) : 0)));
  const img = { pixels: px, palette: [null, [1, 1, 1], [2, 2, 2]] }, I = inkCols(img);
  const cnt = (im) => im.pixels.flat().filter(Boolean).length, colors = (im) => new Set(im.pixels.flat().filter(Boolean));
  for (const q of [1, 2, 3]) { const r = rollImg(img, q), R = inkCols(r); assert.equal(cnt(r), cnt(img), `回しても 点の数は同じ ${q}`); assert.equal(R.b, I.b, '足もとの行はそのまま'); }
  const f = flipVImg(img); assert.equal(cnt(f), cnt(img)); assert.equal(inkCols(f).t, n - 1 - I.b);
  for (const im of [liftImg(img, 2), mouthImg(img), wagImg(img, 1), bowBackImg(img, 2)]) { for (const c of colors(im)) assert.ok(colors(img).has(c)); assert.ok(inkCols(im).b <= I.b, '地面に めりこまない'); }
  const co = coilImg(img); for (const c of colors(co)) assert.ok(colors(img).has(c) || [1, 2, 3, 4].includes(c), 'とぐろは 役わりの色（りんかく・かげ・体・明るい）か もとの色'); assert.equal(inkCols(co).b, I.b, 'とぐろも 足もとはそのまま');
  assert.ok(inkCols(liftImg(img, 2)).t < I.t, '頭が上がる');
  const c = inkCols(coilImg(img)); assert.ok(c.r - c.l < I.r - I.l, 'とぐろは ちぢむ');
  assert.ok(cnt(mouthImg(img)) < cnt(img), '口があく');
  // 頭が絵の上のはしにある子：上と右に すき間を足して（四角のまま）頭を上げる。足もとの行は pad だけ下がる（呼ぶ側が top を pad だけ上げる）
  const top0 = { pixels: px.map((row, y) => (y + 5 < n ? px[y + 5].slice() : row.map(() => 0))), palette: img.palette }, T0i = inkCols(top0);
  assert.equal(T0i.t, 1);
  const up = liftImg(top0, 3), U = inkCols(up);
  assert.equal(up.pixels.length, up.pixels[0].length, '四角のまま'); assert.equal(up.pad, 3 - T0i.t);
  assert.equal(U.b - up.pad, T0i.b, '足もとは そのまま'); assert.equal(cnt(up) >= cnt(top0), true);
  assert.equal(mouthImg(up).pad, up.pad, '口をあけても pad は のこる');
});

test('石で木の実・土けむり・しぶき：窓の中に 点を打つ（整数ピクセル・同じ時刻なら同じ絵）', () => {
  const L = { amb: [0.5, 0.5, 0.5], key: [0.6, 0.6, 0.6], day: 1, night: 0 }, sum = (b) => b.d.reduce((a, v) => a + v, 0);
  for (const age of [0.2, 0.9, 1.4, 4.5]) {
    const b1 = box(), b2 = box();
    toolAt(b1, 90, 200, -1, age, 30, L, [120, 110, 100], [110, 90, 70], 180, 176); toolAt(b2, 90, 200, -1, age, 30, L, [120, 110, 100], [110, 90, 70], 180, 176);
    assert.ok(sum(b1) > 0, `石と実が見える ${age}`); assert.deepEqual(b1.d, b2.d);
  }
  const lit = (b) => { let y0 = 1e9; for (let i = 0; i < b.d.length; i += 4) if (b.d[i] || b.d[i + 1] || b.d[i + 2]) y0 = Math.min(y0, Math.floor(i / 4 / 181)); return y0; };
  const up = box(); toolAt(up, 90, 200, -1, 0.95, 30, L, [120, 110, 100], [110, 90, 70], 180, 176);
  assert.ok(lit(up) < 176, '持ち上げた石は 頭より上');
  const k = box(); kickAt(k, 90, 200, 3.3, L, [110, 90, 70], -1, 3); assert.ok(sum(k) > 0 && lit(k) < 200, '土けむりは 地面の上');
  const s = box(); splashRingAt(s, 90, 200, 0.3, 24, L, [244, 248, 255]); assert.ok(lit(s) < 196, 'しぶきは 水の線より上へ');
});

test('体型ごとの得意技の表（いまの体型と部位で できる物）', () => {
  const d = (bodyPlan, x = {}) => ({ bodyPlan, ...x });
  assert.deepEqual(movesOf(d('avian'), {}), ['perch', 'preen']);
  assert.deepEqual(movesOf(d('serpent'), {}), ['coil', 'flick']);
  assert.deepEqual(movesOf(d('hopper'), {}, { frog: true }), ['tongue']);
  assert.deepEqual(movesOf(d('bat'), {}), ['hang']);
  assert.deepEqual(movesOf(d('fluff'), {}), ['roll']);
  assert.deepEqual(movesOf(d('theropod'), {}), ['roar']);
  assert.deepEqual(movesOf(d('insect'), {}, { fly: true }), ['flower']);
  assert.deepEqual(movesOf(d('digger'), {}), ['mound']);
  assert.deepEqual(movesOf(d('quad'), {}), ['wag', 'stretch']);
  assert.ok(movesOf(d('biped'), { sapience: 0.7 }).includes('tool') && !movesOf(d('fish'), { sapience: 0.9 }).includes('tool'));
  for (const k of Object.keys(MOVE_SEC)) assert.ok(MOVE_SEC[k] > 0 && MOVE_SEC[k] <= 30);
});

test('得意技（確かめ用 ?moves）：鳥は物の上にとまる（宙に浮かない・めりこまない）・カエルの舌・ヘビのとぐろ', () => {
  let perchOk = 0, perchBad = 0;
  const kinds = run(landS, { ...land, moves: 'perch,tongue,coil' }, 25, (list, walkers) => {
    for (const [id, w] of walkers) {
      const a = w.act; if (!a || a.k !== 'perch' || !a.spot || a.T == null) continue;
      const it = list.find((x) => x.wid === `${id}:0`), t = w.t, u = Math.min((t - a.t0) / a.T, (a.until - t) / a.T);
      if (!it || u < 1.05) continue; // とまりきった こまだけ
      const R = inkCols(it.img);
      if (it.top + R.b === a.spot.y - 1 && it.fly) perchOk++; else perchBad++;
    }
  });
  const k2 = run(landS, { ...land, moves: 'tongue', only: 'hopper' }, 10); // まわりが あいている時だけ（窓で読めるように）
  assert.ok(kinds.perch && kinds.coil && k2.tongue, JSON.stringify(kinds) + JSON.stringify(k2));
  assert.ok(perchOk > 0 && perchBad === 0, `とまった足もと ${perchOk}・ずれ ${perchBad}`);
});

test('天気と空：雨やどり・暑い日の水浴び・雪で はしゃぐ・オーロラを見上げる・地ゆれで びっくり', () => {
  const rain = run(ecoS, { ...eco, moves: '', fx: (s) => ({ rain: T0 + s * 1000 - 2000 }) }, 20);
  assert.ok(rain.shelter, `雨（ふつうに） ${JSON.stringify(rain)}`);
  const bs = sc('動き：暑い日の水浴び'), bS = grow(bs.seed, bs.opts); assert.ok(run(bS, { ...bs, fx: () => ({ warm: T0 - 1500 }) }, 20).bathe, '水浴び');
  assert.ok(run(ecoS, { ...eco, time: 0.12, year: 0.75, tilt: 40, lat: 0.5, life: 'stay', moves: 'frolic' }, 6).frolic, '雪');
  assert.ok(run(ecoS, { ...eco, time: 0, year: 0.75, tilt: 60, lat: 0.9, moves: 'gaze' }, 6).gaze, 'オーロラ');
  const q = sc('動き：地ゆれで びっくり'), qs = grow(q.seed, q.opts);
  assert.ok(run(qs, { ...q, moves: '' }, 8).startle, '地ゆれ（ふつうに）');
});

test('生き物どうし：求愛ダンス（春のつがい）・追いかけっこ。ふりむきは 1秒に0.5回まで', () => {
  const flips = new Map(), last = new Map();
  debugWalkers().clear(); // 12/13：前のテストの地ゆれで にげていた子（同じ星・同じ系統）を 持ちこまない
  const k = run(ecoS, { ...eco, season: 0, life: 'pair', moves: 'court,tag', fx: null }, 12, (list) => { for (const it of list) if (it.kind === 'cr') { const p = last.get(it.wid); if (p != null && p !== it.flip) flips.set(it.wid, (flips.get(it.wid) || 0) + 1); last.set(it.wid, it.flip); } });
  assert.ok(k.court && k.tag, JSON.stringify(k));
  for (const [id, n] of flips) assert.ok(n <= 12 * 0.5 + 1, `${id} ${n}`);
});

test('ふつうの時は せわしなくない：10分で いろいろ・同じ子が 同じ得意技を つづけない・同時に得意技は2体まで', () => {
  let maxCon = 0; const lastK = new Map(); let rep = 0;
  const k = run(landS, { ...land, moves: '', only: '' }, 600, (list, walkers) => { // ふつうの時（確かめ用の only なし）
    let con = 0;
    for (const [id, w] of walkers) { const a = w.act; if (!a || !a.mv || w.t < a.t0 || w.t > a.until) continue; con++; if (lastK.get(id)?.a !== a) { if (lastK.get(id)?.k === a.k && a.k !== 'hang') rep++; lastK.set(id, { a, k: a.k }); } } // コウモリの昼の休みは のぞく
    maxCon = Math.max(maxCon, con);
  }, 3);
  const specials = Object.entries(k).filter(([x]) => movesOf({ bodyPlan: 'avian' }, { sapience: 1 }).includes(x) || ['coil', 'flick', 'tongue', 'roll', 'roar', 'wag', 'stretch', 'mound', 'hang', 'flower'].includes(x)).reduce((a, [, n]) => a + n, 0);
  assert.ok(specials >= 3 && specials <= 60, `得意技 ${specials} ${JSON.stringify(k)}`);
  assert.ok(maxCon <= 2, `同時 ${maxCon}`);
  assert.equal(rep, 0, '同じ子が同じ得意技を2回つづけない');
});

test('見た目だけ：窓を描いても しくみの view は変わらない', () => {
  const v = view(landS), json = JSON.stringify(v);
  setContractDebug({ moves: 'perch,tongue,coil' });
  const b = box(); for (let k = 0; k < 40; k++) drawWindow(b, v, (T += 0.1), landS.seed, { now: T0 + k * 100, phase: 0.4, season: 1 });
  setContractDebug({});
  assert.equal(JSON.stringify(v), json);
});
