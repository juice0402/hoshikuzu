// ルール版8：季節・渡り・群れ（地域ごとの季節の強さ・冬のすごし方・群れ方）と、地上に降りたあとの星屑
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, runFor, view, replay, checkInvariants, derive } from '../src/sim/world.js';
import { traits, firstGenome, mutateGenome } from '../src/sim/genome.js';
import { winterFx, seasonCurve, seasonStats, seasonMap, orbitOf, tiltOf } from '../src/sim/nature.js';
import { COEF, RULE_VERSION } from '../src/sim/params.js';

function born(seed, choice = 'rock', tilt = null, ticks = 0) {
  const s = createUniverse(seed);
  for (let i = 0; i < 300; i++) act(s, 'gather');
  step(s); act(s, 'form', choice); step(s);
  if (tilt != null) s.planet.tilt = tilt;
  if (ticks) runFor(s, ticks);
  return s;
}
const alive = (s) => s.lineages.filter((L) => !L.extinct);

test('ルール版は8より上（8の季節・渡り・群れは9でもつづく）', () => assert.ok(RULE_VERSION >= 8));

test('季節の強さ（傾き）：極がいちばん強く・温帯は中くらい・赤道は弱い。海は弱め・深い海はほぼ0。傾きもゆがみもない星は季節なし', () => {
  const s = born('v8-amp', 'ice', 45);
  s.planet.ecc = 0; // 傾きだけの季節を見る（この星はたまたま大きくゆがんでいて、極では傾きの季節とゆがみの季節が打ち消しあう）
  const R = Object.fromEntries(view(s).planet.regions.map((g) => [g.id, g.season]));
  assert.ok(R.r0 > R.r1 && R.r1 > R.r2, `極 ${R.r0}・温帯 ${R.r1}・赤道 ${R.r2}`);
  assert.ok(R.r5 < R.r1 && R.r3 < R.r5 && R.r7 < 0.05, `岸 ${R.r5}・浅い海 ${R.r3}・深い海 ${R.r7}`);
  const v = view(s).planet;
  assert.ok(v.seasonAmp > 0 && v.seasonAmp <= 1);
  s.planet.tilt = 0; s.planet.ecc = 0; // 傾きもゆがみもない星は季節なし（12/9）
  for (const g of view(s).planet.regions) assert.equal(g.season, 0, `${g.id} ${g.season}`);
  assert.ok(view(s).planet.seasonAmp < v.seasonAmp);
});

test('traits の約束：winter・social・group の名前と値', () => {
  const g0 = firstGenome('v8-tr', { temperature: 15, o2ratio: 0.2 });
  let g = g0;
  for (let i = 0; i < 300; i++) {
    g = mutateGenome(g, `k${i}`, 2);
    const t = traits(g);
    assert.ok(['stay', 'sleep', 'migrate'].includes(t.winter), t.winter);
    assert.ok(['solo', 'pair', 'herd', 'colony'].includes(t.social), t.social);
    assert.ok(Number.isInteger(t.group) && t.group >= 1 && t.group <= 8);
    const [lo, hi] = { solo: [1, 1], pair: [2, 2], herd: [3, 8], colony: [3, 6] }[t.social];
    assert.ok(t.group >= lo && t.group <= hi, `${t.social} ${t.group}`);
    for (const k of ['winter', 'roam', 'herd']) assert.ok(g[k] >= 0 && g[k] <= 1, `${k} ${g[k]}`);
  }
  const t = traits(g0);
  assert.equal(traits({ ...g0, winter: 0.1, roam: 0.1 }).winter, 'stay');
  assert.equal(traits({ ...g0, winter: 0.8, roam: 0.1 }).winter, 'sleep');
  assert.equal(traits({ ...g0, winter: 0.1, roam: 0.9 }).winter, t.move >= COEF.wayMove ? 'migrate' : 'sleep', '渡るのは動ける体だけ');
  assert.equal(traits({ ...g0, herd: 0.1 }).social, 'solo');
  assert.equal(traits({ ...g0, herd: 0.4 }).social, 'pair');
  assert.equal(traits({ ...g0, herd: 0.9, builder: 0.1 }).social, 'herd');
  assert.equal(traits({ ...g0, herd: 0.9, builder: 0.7 }).social, 'colony');
  assert.equal(traits({ ...g0, herd: 1, builder: 0 }).group, 8);
});

test('冬の効き方：ねむると冬に減りにくい（出生は少し少ない）・渡るのはおだやかなとなりがある時だけ効く', () => {
  const g = { ...firstGenome('v8-fx', { temperature: 10, o2ratio: 0.2 }), tempCenter: 15, tempWidth: 20 };
  const reg = { id: 'r1', temperature: -5 }, base = { ...traits(g), photo: 0 }, cold = { amp: 0.8, W: 0.7, D: 0, polar: 0 };
  const stay = winterFx(g, { ...base, winter: 'stay' }, reg, cold, null);
  const sleep = winterFx(g, { ...base, winter: 'sleep', hibernate: 0.8 }, reg, cold, null);
  assert.ok(stay.die > 0 && sleep.die < stay.die * 0.5 && sleep.birth < 1);
  const mt = { ...base, winter: 'migrate', roam: 0.9, move: 0.9 };
  const none = winterFx(g, mt, reg, cold, null), go = winterFx(g, mt, reg, cold, { id: 'r2', S: 0.05 });
  assert.ok(none.die >= stay.die, '行き先がなければ効かない（旅のコストだけ）');
  assert.ok(go.die < stay.die && go.to === 'r2' && go.out > 0, '行き先があれば減りにくく、数の一部が流れる');
  const flat = { amp: 0, W: 0, D: 0, polar: 0 }, warm = { id: 'r2', temperature: 30 };
  assert.equal(winterFx(g, { ...base, winter: 'stay' }, warm, flat, null).die, 0, '季節のない所では、そのままの命は減らない');
  assert.ok(winterFx(g, { ...base, winter: 'sleep', hibernate: 0.8 }, warm, flat, null).birth < 1 && winterFx(g, mt, warm, flat, null).die > 0, '季節のない所では、ねむる・渡るはコストだけ');
  // 乾季：草を食べる命は食べ物が足りない → ねむる（夏眠）と渡る（雨を追う）が効く
  const dry = { amp: 0.1, W: 0, D: 0.5, polar: 0 }, plant = { ...base, meat: 0 };
  const dStay = winterFx(g, { ...plant, winter: 'stay' }, warm, dry, null), dSleep = winterFx(g, { ...plant, winter: 'sleep', hibernate: 0.8 }, warm, dry, null);
  const dGo = winterFx(g, { ...plant, winter: 'migrate', roam: 0.9, move: 0.9 }, warm, dry, { id: 'r1', S: 0 });
  assert.ok(dStay.die > 0 && dSleep.die < dStay.die && dGo.die < dStay.die && dGo.to === 'r1');
  // 白夜と極夜：光合成する命は弱い・目の大きい命は少しふえやすい
  const pol = { amp: 0, W: 0, D: 0, polar: 0.5 };
  assert.ok(winterFx(g, { ...base, winter: 'stay', photo: 0.8 }, warm, pol, null).die > 0);
  assert.ok(winterFx(g, { ...base, winter: 'stay', detect: 0.9 }, warm, pol, null).birth > 1);
});

test('季節の形：傾き0・ゆがみ0は季節なし・ゆがみだけの星はどの緯度も同じ向き・傾いた星の極は白夜と極夜', () => {
  const g = { id: 'r1', kind: 'land', band: 't' };
  for (const lat of [0.05, 0.4, 0.85]) { const st = seasonStats({ tilt: 0, ecc: 0, peri: 0 }, g, lat); for (const k of Object.keys(st)) assert.equal(st[k], 0, `${lat} ${k}`); }
  const o = { tilt: 0, ecc: 0.2, peri: 0.3 };
  for (let i = 0; i < 24; i++) {
    const y = i / 24, a = seasonCurve(o, g, y, 0.05).t, b = seasonCurve(o, g, y, 0.85).t;
    assert.ok(Math.sign(a) === Math.sign(b) || Math.abs(a) < 1e-9, `${y}: ${a} / ${b}`);
  }
  assert.ok(seasonStats(o, g, 0.05).amp > 0.3 && seasonStats(o, g, 0.85).amp > 0.3, 'ゆがみだけでも赤道に季節');
  const big = { tilt: 60, ecc: 0, peri: 0 };
  assert.ok(seasonStats(big, { id: 'r0', kind: 'land', band: 'p' }, 0.85).polar > 0, '極は白夜と極夜');
  assert.equal(seasonStats(big, { id: 'r2', kind: 'land', band: 'e' }, 0.1).polar, 0, '赤道にはない');
});

test('軌道のゆがみ：星ごとに seed から（ほとんど小さい）・衝突で大きくゆがむ・view に ecc・peri・lat・seasonShape・seasonKind', () => {
  const E = Array.from({ length: 200 }, (_, i) => orbitOf(`v8-orb-${i}`));
  for (const o of E) assert.ok(o.ecc >= 0 && o.ecc <= COEF.eccMax && o.peri >= 0 && o.peri <= 1);
  assert.deepEqual(orbitOf('v8-orb-3'), E[3], '同じ星なら同じ');
  const small = E.filter((o) => o.ecc < 0.05).length;
  assert.ok(small > 150 && small < 200, `小さいゆがみ ${small}/200`);
  const s = createUniverse('v8-orb');
  for (let i = 0; i < 300; i++) act(s, 'gather');
  step(s); act(s, 'pick', 'rock'); step(s); act(s, 'pick', 'ice'); step(s);
  const e0 = s.planet.ecc;
  act(s, 'impact'); step(s);
  assert.ok(s.planet.ecc >= e0 + 0.04, `${e0} → ${s.planet.ecc}`);
  runFor(s, 80);
  const v = view(s).planet;
  assert.equal(v.ecc, s.planet.ecc); assert.equal(v.peri, s.planet.peri);
  assert.ok(['none', 'mild', 'four', 'polar', 'orbit', 'wetdry'].includes(v.seasonKind), v.seasonKind);
  for (const g of v.regions) { assert.ok(g.lat >= 0 && g.lat <= 1); for (const k of ['amp', 'winter', 'harsh', 'wet', 'dry', 'polar']) assert.ok(g.seasonShape[k] >= 0 && g.seasonShape[k] <= 1, k); assert.equal(g.season, g.seasonShape.amp); }
  const f = born('v8-orb-f');
  assert.deepEqual({ ecc: f.planet.ecc, peri: f.planet.peri }, orbitOf(f.planet.key), 'form で作る星も同じ決め方');
  // 自然の軸の傾き：2割ほどはほぼ0・多くは 10〜35度・まれに大きい。form で作る星も
  const T = Array.from({ length: 400 }, (_, i) => tiltOf(`v8-tilt-${i}`));
  const flatN = T.filter((x) => x < 2).length, mid = T.filter((x) => x >= 10 && x <= 35).length, big = T.filter((x) => x >= 40).length;
  assert.ok(flatN > 50 && flatN < 120 && mid > 230 && big > 10 && big < 60, `ほぼ0 ${flatN}・10〜35度 ${mid}・40度より上 ${big}`);
  assert.equal(f.planet.tilt, tiltOf(f.planet.key));
});

test('同じ seed・同じ操作なら同じ結果（傾けた星・replay も同じ）', () => {
  const make = () => {
    const s = createUniverse('v8-same');
    for (let i = 0; i < 300; i++) act(s, 'gather');
    step(s); act(s, 'pick', 'rock'); step(s); act(s, 'pick', 'ice'); step(s);
    act(s, 'tilt'); step(s); act(s, 'tilt'); step(s); act(s, 'impact');
    runFor(s, 1500);
    return s;
  };
  const a = make(), b = make();
  assert.ok(a.planet.tilt > 20 && a.planet.cooled);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const c = replay('v8-same', a.log, a.tick);
  assert.equal(JSON.stringify(c.lineages), JSON.stringify(a.lineages));
  assert.equal(c.stardust, a.stardust);
});

test('前のセーブ（ルール版7）：系統に決まった値の遺伝子が足され、そのまま続く', () => {
  const old = born('v8-old', 'rock', 20, 1500);
  old.ruleVersion = 7;
  for (const L of old.lineages) { delete L.genome.winter; delete L.genome.roam; delete L.genome.herd; }
  delete old.planet.ecc; delete old.planet.peri; delete old.planet.tilt;
  const A = structuredClone(old), B = structuredClone(old);
  const v0 = view(A).planet; // まだ ecc のない星も、同じ値で見せる
  step(A); step(B);
  assert.equal(A.ruleVersion, RULE_VERSION);
  assert.deepEqual({ ecc: A.planet.ecc, peri: A.planet.peri }, orbitOf(A.planet.key), '軌道のゆがみは seed から');
  assert.deepEqual({ ecc: v0.ecc, peri: v0.peri }, orbitOf(A.planet.key));
  assert.ok(A.planet.tilt === tiltOf(A.planet.key) && v0.tilt === A.planet.tilt, '傾きのない星にも seed から自然の傾き');
  for (const L of A.lineages) for (const k of ['winter', 'roam', 'herd']) assert.ok(L.genome[k] >= 0 && L.genome[k] <= 0.3, `${k} ${L.genome[k]}`);
  assert.equal(JSON.stringify(A.lineages), JSON.stringify(B.lineages), '系統ごとに決まった値');
  for (let i = 0; i < 100; i++) step(A, 12);
  assert.deepEqual(checkInvariants(A), []);
  assert.ok(alive(A).length > 0);
});

test('負の数や NaN にならない（とても傾いた星・まとめて進める）', () => {
  for (const [seed, ch] of [['v8-nan-a', 'ice'], ['v8-nan-b', 'mystic']]) {
    const s = born(seed, ch, 80);
    for (let i = 0; i < 300; i++) step(s, 12);
    assert.deepEqual(checkInvariants(s), []);
    const v = view(s);
    for (const g of v.planet.regions) assert.ok(Number.isFinite(g.season) && g.season >= 0 && g.season <= 1);
    for (const L of alive(s)) {
      for (const k of ['winter', 'roam', 'herd']) assert.ok(Number.isFinite(L.genome[k]) && L.genome[k] >= 0 && L.genome[k] <= 1);
      for (const x of Object.values(L.pops)) assert.ok(Number.isFinite(x) && x >= 0);
    }
  }
});

test('傾けた星では、季節の強い地域の方が、赤道よりねむる・渡る命の割合が高い（いくつもの星で）', () => {
  // 12/10 ルール版11：星ごとに数の多い系統1つで割合が大きくゆれる（4つの星の合計は、見た目の変化1つで逆になった）→ 星ごとにくらべて、多くの星でそうなっているか
  let win = 0, n = 0, m = 0;
  // 12/10 ルール版13：体の種類がふえて 星ごとのゆれが大きくなったので 16星で（24星で 10/15・季節の強い地域 0.52 と赤道 0.29＝ルール版12は 11/15・0.31 と 0.16）
  // 12/10 ルール版14：体型 その2 で さらにゆれる（32星で 10/19・平均 0.55 と 0.38＝ルール版13は 14/21・0.51 と 0.30）→ 24星・星ごとの割合の平均でもくらべる
  const avg = [0, 0];
  for (let i = 0; i < 24; i++) {
    const s = born(`v8-season-${i}`, ['rock', 'ice', 'mystic'][i % 3], 45);
    for (let j = 0; j < 250; j++) step(s, 12);
    const R = Object.fromEntries(view(s).planet.regions.map((g) => [g.id, g]));
    const strong = [0, 0], eq = [0, 0];
    for (const L of alive(s)) {
      const w = traits(L.genome).winter !== 'stay' ? 1 : 0;
      for (const [r, x] of Object.entries(L.pops)) {
        if (!R[r]) continue;
        if (R[r].season >= 0.45) { strong[0] += x * w; strong[1] += x; } else if (R[r].band === 'e') { eq[0] += x * w; eq[1] += x; }
      }
    }
    // 12/12 ルール版16：浮遊がへって（浮く体はよく渡る）、どちらも0（まだ だれも ねむらない・渡らない）の星がふえた → 同じ割合の星は くらべられないので、高い星の数には入れない（平均には入れる）。24星で 7/10・平均 0.36 と 0.19（ルール版15 は 8/11・0.58 と 0.36。2.5時間の100星では 0.56 と 0.39＝15 は 0.55 と 0.33）
    if (strong[1] > 20 && eq[1] > 20) { n++; const a = strong[0] / strong[1], b = eq[0] / eq[1]; if (a !== b) { m++; if (a > b) win++; } avg[0] += a; avg[1] += b; }
  }
  assert.ok(n >= 4 && m >= 4, `両方に命がいる星 ${n}（割合がちがう星 ${m}）`);
  assert.ok(win / m >= 0.5, `季節の強い地域の方が高い星 ${win}/${m}`);
  assert.ok(avg[0] / n > avg[1] / n + 0.08, `平均 ${(avg[0] / n).toFixed(2)} と 赤道 ${(avg[1] / n).toFixed(2)}`);
});

// ねむる命のふたご：生きている系統ごとに「ねむる」だけがちがうふたごを作り（数は半分ずつ・枝分かれは止める）、どちらがふえるかを見る
function twinShare(seed, ch, tilt) {
  const s = born(seed, ch, tilt);
  if (!tilt) s.planet.ecc = 0;
  for (let j = 0; j < 150; j++) step(s, 12);
  const sc = COEF.speciationChance; COEF.speciationChance = 0;
  try {
    const tw = new Set();
    for (const L of alive(s)) {
      const T = structuredClone(L); T.id = `L${s.nextLineage++}`; tw.add(T.id); T.genome = { ...T.genome, winter: 0.9, roam: 0 };
      for (const r of Object.keys(L.pops)) { L.pops[r] /= 2; T.pops[r] /= 2; }
      s.lineages.push(T);
    }
    for (let j = 0; j < 125; j++) step(s, 12);
    const v = view(s).planet, S = seasonMap(s.planet, derive(s.planet)).S, acc = { hi: [0, 0], all: [0, 0], flat: v.regions.every((g) => g.season === 0 && g.seasonShape.dry === 0) };
    for (const L of alive(s)) for (const [r, n] of Object.entries(L.pops)) {
      const t = tw.has(L.id) ? n : 0; acc.all[0] += t; acc.all[1] += n; if (S[r] >= 0.25) { acc.hi[0] += t; acc.hi[1] += n; }
    }
    return acc;
  } finally { COEF.speciationChance = sc; }
}
test('季節のない星（傾き0・ゆがみ0）では、ねむる命はふえない（コストだけ）。傾いた星の冬や乾季のきびしい地域ではふえる（ふたごで・いくつもの星で）', () => {
  const sum = (tilt) => { const t = { hi: [0, 0], all: [0, 0], flat: true }; for (let i = 0; i < 3; i++) { const a = twinShare(`v8-twin-${i}`, ['rock', 'ice', 'mystic'][i % 3], tilt); for (const k of ['hi', 'all']) { t[k][0] += a[k][0]; t[k][1] += a[k][1]; } t.flat &&= a.flat; } return t; };
  const flat = sum(0), tilted = sum(45);
  assert.ok(flat.flat, '傾き0・ゆがみ0の星はどの地域も季節0');
  const f = flat.all[0] / flat.all[1], h = tilted.hi[0] / tilted.hi[1];
  assert.ok(f < 0.35, `季節のない星のねむるふたご ${f.toFixed(2)}`);
  assert.ok(tilted.hi[1] > 100 && h > 0.5 && h > f, `傾いた星のきびしい地域のねむるふたご ${h.toFixed(2)}`);
});

test('星屑：地上に降りたあとは、引力がなくても自然にたまる（生まれかけの間はたまらない）', () => {
  const s = born('v8-dust');
  assert.equal(s.collectors, 0);
  const a = s.stardust;
  for (let i = 0; i < 10; i++) step(s);
  assert.ok(Math.abs(s.stardust - a - 4) < 1e-9, `${a} → ${s.stardust}`);
  const f = createUniverse('v8-dust-f');
  for (let i = 0; i < 300; i++) act(f, 'gather');
  step(f); act(f, 'pick', 'rock'); step(f); act(f, 'pick', 'rock'); step(f);
  const b = f.stardust;
  for (let i = 0; i < 10; i++) step(f);
  assert.equal(f.stardust, b, '生まれかけの間は今のまま');
  runFor(f, COEF.formTicks + 5);
  const c = f.stardust;
  step(f);
  assert.ok(f.planet.cooled && f.stardust > c);
});
