// ゲームバランスの確かめ（開発者向け・画面には出さない・12/10 ルール版14 のデバッグ）
// 遊ぶ人と同じ流れ（星屑 → 材料2つ → 生まれかけでスパイス → できあがり）で、いくつもの星を通常の速さ（1 tick ずつ）で進め、
// テンポ（できあがり・命・陸・かしこい命・町・危機）・体型のかたより（星ぜんたいと窓）・季節の差・セーブの大きさを数える。
// 使い方：node tools/balance.mjs [--seeds 100] [--from 0] [--ticks 9000] [--player none|mix|nurture|mutate|spread|warm|cool|rain|wisdom|prosper|explore] [--every 120] [--tag bal] [--json out.json]
//   --player：遊ぶ人のまね。none＝何もしない・mix＝その時に押せるボタンを seed の乱数で1つ・ほか＝そのボタンだけ（押せる時に）
//   星（seed・材料・スパイス）は --player によらず同じ＝ボタンの効きを同じ星どうしでくらべられる
import { createUniverse, act, step, canAct, view, CHOICES, SPICES, isForming, colonyOf, derive, eraOf } from '../src/sim/world.js';
import { seasonMap } from '../src/sim/nature.js';
import { traits } from '../src/sim/genome.js';
import { shownLineages } from '../src/sim/pulse.js';
import { makeRng } from '../src/core/rng.js';
import { writeFile } from 'node:fs/promises';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('seeds', 100)), FROM = Number(arg('from', 0)), TICKS = Number(arg('ticks', 9000)), PLAYER = arg('player', 'none');
const EVERY = Number(arg('every', 120)), TAG = arg('tag', 'bal'), JSONOUT = arg('json', null), SAMPLE = 30;
const PRESS = ['nurture', 'mutate', 'spread', 'warm', 'cool', 'rain', 'wisdom', 'prosper', 'explore']; // 12/12：ゆらぎ（mutate）も（ボタンの行と同じ9つ）

function born(seed) {
  const s = createUniverse(seed), r = makeRng('bal-born', seed), spices = SPICES.filter(() => r.next() < 0.5);
  while (!canAct(s, 'pick')) { act(s, 'gather'); step(s); }
  for (let j = 0; j < 60; j++) act(s, 'gather'); // スパイスの分
  step(s);
  act(s, 'pick', r.pick(CHOICES)); step(s); act(s, 'pick', r.pick(CHOICES)); step(s);
  for (const sp of spices) { act(s, sp); step(s); }
  return { s, spices };
}
const alive = (s) => s.lineages.filter((L) => !L.extinct);
const sum = (P) => { let a = 0; for (const k in P) a += P[k]; return a; };
function planShare(Ls) { // 数で重みをつけた体型の割合（いちばん多い体型とその割合）
  const by = {}; let all = 0;
  for (const L of Ls) { const n = sum(L.pops); by[L.genome.dna.bodyPlan] = (by[L.genome.dna.bodyPlan] || 0) + n; all += n; }
  let top = null, v = 0; for (const [k, x] of Object.entries(by)) if (x > v) { top = k; v = x; }
  return { top, share: all > 0 ? v / all : 0, plans: Object.keys(by).length, pop: Object.fromEntries(Object.entries(by).map(([k, x]) => [k, all > 0 ? +(x / all).toFixed(3) : 0])) };
}
// 12/12（ルール版16）：絵に出ない首・くちばし（首は NECKY の体型だけ・くちばしは植物状と結晶にはない）を持つ系統の数
const NECKY = ['quad', 'biped', 'avian', 'serpent', 'theropod'], BEAKLESS = ['plantoid', 'crystal'];
const idle = (d) => (d.parts || []).some((x) => (x.t === 'neck' && !NECKY.includes(d.bodyPlan)) || (x.t === 'beak' && BEAKLESS.includes(d.bodyPlan)));

function run(i) {
  const seed = `${TAG}-${i}`, { s, spices } = born(seed), pr = makeRng('bal-player', seed, PLAYER);
  const o = { seed, spices: spices.length, first: null, cooled: null, life: null, land: null, wise: null, civ: null, crisis: null, end: null, presses: 0 };
  let next = EVERY, dom = 0, samples = 0, wSame = 0, wN = 0, wSum = 0, wN2 = 0; const seenPlans = new Set(), winPlans = new Set(), ss = [0, 0], se = [0, 0];
  const t0 = performance.now();
  while (s.tick < TICKS) {
    if (PLAYER !== 'none' && s.planet && !isForming(s) && s.tick >= next) {
      const ok = (PLAYER === 'mix' ? PRESS : [PLAYER]).filter((a) => canAct(s, a));
      if (ok.length) { act(s, pr.pick(ok)); o.presses++; next = s.tick + Math.round(EVERY * (0.5 + pr.next())); }
    }
    step(s);
    if (s.tick % SAMPLE) continue;
    const p = s.planet;
    if (!p) continue;
    if (o.cooled == null && p.cooled) o.cooled = s.tick;
    const A = alive(s);
    if (o.life == null && A.length) { o.life = s.tick; o.first = A[0].genome.dna.bodyPlan; } // はじめの命の体型（軟体か浮遊）
    if (o.land == null && s.landAt != null) o.land = s.landAt;
    if (o.wise == null && s.wise) o.wise = s.tick;
    if (o.civ == null && s.cycleCiv != null) o.civ = s.cycleCiv;
    if (o.crisis == null && s.crisis) o.crisis = s.crisis.start;
    if (o.end == null && (s.cycle || s.averted)) o.end = s.averted ? 'avert' : 'collapse';
    if (A.length) {
      for (const L of A) seenPlans.add(L.genome.dna.bodyPlan);
      const sh = planShare(A); samples++; if (sh.share >= 0.7) dom++;
      const col = colonyOf(p), g = col && p.regions.find((x) => x.id === col.region);
      const shown = g ? shownLineages(s, { id: g.id, kind: g.kind || (g.ocean ? 'sea' : 'land'), band: g.band || null }) : [];
      for (const L of shown) winPlans.add(L.genome.dna.bodyPlan);
      if (shown.length >= 2) { wN++; if (new Set(shown.map((L) => L.genome.dna.bodyPlan)).size === 1) wSame++; } // 窓の多い2〜3つが みな同じ体型
      // 12/12：季節の差を後半の時間でならす（季節の強い地域 0.45 以上の 冬のきびしさ W と、ねむる・渡る命の割合・赤道とくらべる）
      if (s.tick >= TICKS / 2 && s.tick % 300 === 0) {
        const SEA = seasonMap(p, derive(p));
        for (const g of p.regions) { const r = SEA.r[g.id]; if (r.amp >= 0.45 && !g.ocean) { wSum += r.W; wN2++; } }
        for (const L of A) {
          const w = traits(L.genome).winter !== 'stay' ? 1 : 0;
          for (const g of p.regions) { const x = L.pops[g.id] || 0; if (!x) continue; if (SEA.r[g.id].amp >= 0.45) { ss[0] += x * w; ss[1] += x; } else if (g.band === 'e') { se[0] += x * w; se[1] += x; } }
        }
      }
    }
  }
  const v = view(s), A = alive(s), sh = planShare(A);
  // 季節の差（tests/v8 と同じ数え方）：季節の強い地域（0.45 以上）と赤道の、ねむる・渡る命の割合
  const R = Object.fromEntries((v.planet?.regions || []).map((g) => [g.id, g])), strong = [0, 0], eq = [0, 0];
  for (const L of A) {
    const w = traits(L.genome).winter !== 'stay' ? 1 : 0;
    for (const [r, x] of Object.entries(L.pops)) { if (!R[r]) continue; if (R[r].season >= 0.45) { strong[0] += x * w; strong[1] += x; } else if (R[r].band === 'e') { eq[0] += x * w; eq[1] += x; } }
  }
  Object.assign(o, {
    strongT: ss[1] > 20 ? +(ss[0] / ss[1]).toFixed(2) : null, eqT: se[1] > 20 ? +(se[0] / se[1]).toFixed(2) : null, W: wN2 ? +(wSum / wN2).toFixed(3) : null, heat: +(s.planet?.heatBias ?? 0).toFixed(1),
    planPop: sh.pop, idle: A.filter((L) => idle(L.genome.dna)).length,
    kind: v.planet?.seasonKind, under: !!v.planet?.under, alive: A.length, plans: sh.plans, top: sh.top, topShare: +sh.share.toFixed(2),
    domFrac: samples ? +(dom / samples).toFixed(2) : 0, winSame: wN ? +(wSame / wN).toFixed(2) : 0, seenPlans: seenPlans.size, winPlans: winPlans.size,
    civsAlive: s.civs.filter((c) => c.state === 'alive').length, civsEver: s.nextCiv - 1,
    civLife: (() => { const e = s.civs.filter((c) => c.ended != null && c.born != null).map((c) => c.ended - c.born).sort((a, b) => a - b); return e.length ? e[(e.length - 1) >> 1] : null; })(), // 終わった町の長さ（tick・中央値）
    villages: s.civs.filter((c) => c.state === 'alive' && c.dormant != null).length,
    strong: strong[1] > 20 ? +(strong[0] / strong[1]).toFixed(2) : null, eq: eq[1] > 20 ? +(eq[0] / eq[1]).toFixed(2) : null,
    saveKB: Math.round(JSON.stringify(s).length / 1024), sec: +((performance.now() - t0) / 1000).toFixed(1),
  });
  return o;
}

// ---- 12/12 ルール版16（しょーくん「ボタンを押した時は、体感で方向性が変わって欲しい」）：--dir ボタンの向き ----
// 同じ星を とちゅうで2つに分け、片方は何もしない・片方はそのボタンだけを ときどき（--every）押して、10・20・30分あとの「窓に見える物」をくらべる。
//   大気と生命のボタンは 20分（--dirAt）から・知恵（町の前）はかしこい命が出た時から・文明のボタンは はじめの町から（どれも 9000 tick まで）
//   node tools/balance.mjs --dir all|warm,cool,… [--seeds 40] [--json out.json]
const DIRS = { // ボタン → 見る物と向き（+ ふえる・− へる）
  warm: [['T', 1], ['tc', 1]], cool: [['T', -1], ['tc', -1], ['ice', 1]], rain: [['plant', 1], ['water', 1]],
  nurture: [['pop', 1], ['born', 1]], mutate: [['looks', 1], ['born', 1]], spread: [['range', 1], ['win', 1]], // range：1つの系統がすむ地域の数（数の重み）・win：窓の地域にいる系統の数・far：遠くへ行く発明
  wisdomLife: [['sap', 1], ['civ', 1]], wisdom: [['techs', 1], ['know', 1]], prosper: [['bld', 1], ['civs', 1]], explore: [['techs', 1], ['far', 1]],
};
const LANDK = new Set(['land', 'coast', 'rare']);
function dirMetrics(s) {
  const p = s.planet, A = alive(s), d = derive(p), land = p.regions.filter((g) => LANDK.has(g.kind || (g.ocean ? 'sea' : 'land')));
  let pop = 0, tc = 0, range = 0; const reg = {}, looks = new Set(), col = colonyOf(p)?.region;
  for (const L of A) { const n = sum(L.pops); pop += n; tc += L.genome.tempCenter * n; range += n * Object.values(L.pops).filter((x) => x > 5).length; looks.add(`${L.genome.dna.bodyPlan}|${(L.genome.dna.parts || []).map((x) => `${x.t}${x.n}${Math.round(x.s * 3)}`).sort().join('')}`); for (const [r, x] of Object.entries(L.pops)) reg[r] = (reg[r] || 0) + x; }
  const C = s.civs.filter((c) => c.state === 'alive');
  return {
    T: land.reduce((a, g) => a + g.temperature, 0) / Math.max(1, land.length), tc: pop ? tc / pop : 0, ice: d.iceCover + land.filter((g) => g.temperature < 0).length / Math.max(1, land.length),
    plant: land.reduce((a, g) => a + g.plantBiomass, 0) / Math.max(1, land.length), water: d.liquidCover, pop, born: s.nextLineage, looks: looks.size,
    regions: Object.values(reg).filter((x) => x > 5).length, range: pop ? range / pop : 0, win: A.filter((L) => (L.pops[col] || 0) > 5).length, sap: Math.max(0, ...A.map((L) => traits(L.genome).sapience)), civ: s.civs.length,
    techs: C.reduce((a, c) => a + (c.techs?.length || 0), 0), know: C.reduce((a, c) => a + c.knowledge, 0), bld: C.reduce((a, c) => a + (c.buildings || 0), 0), civs: C.length, homes: new Set(C.map((c) => c.home)).size, far: C.reduce((a, c) => a + (c.techs || []).filter((x) => ['move', 'carry', 'fly', 'dive'].includes(x.fn)).length, 0),
  };
}
function branch(s0, btn, seed) { // 何もしない（btn null）か、そのボタンだけを ときどき。10・20・30分の値
  const s = structuredClone(s0), pr = makeRng('bal-dir', seed, btn || 'none'), at = s.tick, out = [];
  let next = at, presses = 0;
  const key = btn === 'wisdomLife' ? 'wisdom' : btn;
  for (const m of [600, 1200, 1800]) {
    while (s.tick < at + m) {
      if (key && s.tick >= next && canAct(s, key)) { act(s, key); presses++; next = s.tick + Math.round(EVERY * (0.5 + pr.next())); }
      step(s);
    }
    out.push(s.planet ? dirMetrics(s) : null);
  }
  return { out, presses };
}
async function dirMode() {
  const want = arg('dir', 'all') === 'all' ? Object.keys(DIRS) : arg('dir').split(','), START = Number(arg('dirAt', 1200)), res = {};
  for (const b of want) res[b] = [];
  for (let i = FROM; i < FROM + N; i++) {
    const seed = `${TAG}-${i}`, { s } = born(seed);
    while (s.tick < START) step(s);
    const pick = (keys) => { const base = branch(s, null, seed); for (const b of keys) { const x = branch(s, b, seed); res[b].push({ seed, base: base.out, btn: x.out, presses: x.presses }); } };
    pick(want.filter((b) => ['warm', 'cool', 'rain', 'nurture', 'mutate', 'spread'].includes(b)));
    const late = want.filter((b) => ['wisdomLife', 'wisdom', 'prosper', 'explore'].includes(b));
    if (late.length) {
      let wiseDone = !late.includes('wisdomLife');
      while (s.tick < TICKS && s.planet) {
        if (!wiseDone && s.wise && eraOf(s) === 'life') { wiseDone = true; pick(['wisdomLife']); }
        if (eraOf(s) === 'civ') { pick(late.filter((b) => b !== 'wisdomLife')); break; }
        step(s);
      }
    }
    process.stdout.write('.');
  }
  console.log('');
  const med = (a) => { const b = a.filter((x) => x != null && isFinite(x)).sort((x, y) => x - y); return b.length ? b[(b.length - 1) >> 1] : null; };
  for (const b of want) {
    const R = res[b].filter((o) => o.base[2] && o.btn[2]), line = [];
    for (const [k, sg] of DIRS[b]) for (const [j, mn] of [[0, 10], [1, 20], [2, 30]]) {
      const dv = R.map((o) => (o.btn[j][k] - o.base[j][k]) * sg), ok = dv.filter((x) => x > 1e-9).length, bad = dv.filter((x) => x < -1e-9).length;
      line.push(`${k}${mn}分 ${ok}/${ok + bad}（差 ${(med(dv.map((x) => x * sg)) ?? 0).toFixed(k === 'T' || k === 'tc' ? 1 : 2)}）`);
    }
    console.log(`${b}（${R.length}星・押した中央値 ${med(R.map((o) => o.presses))}）：${line.join('・')}`);
  }
  if (JSONOUT) await writeFile(JSONOUT, JSON.stringify(res));
}
if (process.argv.includes('--dir')) { await dirMode(); process.exit(0); }

const rows = [];
for (let i = FROM; i < FROM + N; i++) {
  const o = run(i); rows.push(o);
  const h = (t) => (t == null ? '-' : (t / 60).toFixed(0));
  console.log(`${o.seed} 命${h(o.life)} 陸${h(o.land)} 賢${h(o.wise)} 町${h(o.civ)}分 体型${o.plans}(窓${o.winPlans}) ${o.top} ${o.topShare} 偏${o.domFrac} 町${o.civsAlive} ${o.kind} ${o.saveKB}KB ${o.sec}s 押${o.presses}`);
}
const med = (a) => { const b = a.filter((x) => x != null).sort((x, y) => x - y); return b.length ? b[(b.length - 1) >> 1] : null; };
const n = rows.length, civ = rows.filter((o) => o.civ != null), mm = (k) => { const m = med(rows.map((o) => o[k])); return m == null ? '-' : (m / 60).toFixed(0); };
console.log(`\n${PLAYER}・${n}星・${TICKS} tick：町ができた星 ${civ.length}（はじめの町の中央値 ${mm('civ')}分）・かしこい命 ${rows.filter((o) => o.wise != null).length}（${mm('wise')}分）・陸 ${rows.filter((o) => o.land != null).length}（${mm('land')}分）・命 ${mm('life')}分・できあがり ${mm('cooled')}分`);
const topC = {}; for (const o of rows) if (o.top) topC[o.top] = (topC[o.top] || 0) + 1;
console.log(`体型：星ごとの数の中央値 ${med(rows.map((o) => o.plans))}・窓に出た体型 ${med(rows.map((o) => o.winPlans))}・1つの体型が7割以上の時間の中央値 ${med(rows.map((o) => o.domFrac))}・7割以上が半分より長い星 ${rows.filter((o) => o.domFrac > 0.5).length}・窓の2〜3つが同じ体型の時間 中央値 ${med(rows.map((o) => o.winSame))}・それが半分より長い星 ${rows.filter((o) => o.winSame > 0.5).length}・いちばん多い体型 ${Object.entries(topC).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k}${x}`).join(' ')}`);
const pm = {}; for (const o of rows) for (const [k, x] of Object.entries(o.planPop || {})) pm[k] = (pm[k] || 0) + x / n;
const topBy = (f) => { const c = {}; for (const o of rows) if (o.top && o.first === f) c[o.top] = (c[o.top] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k}${x}`).join(' '); };
console.log(`体型の数の割合（星の平均）：${Object.entries(pm).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k} ${x.toFixed(2)}`).join('・')}／はじめが浮遊 ${rows.filter((o) => o.first === 'floater').length}星→いちばん多い ${topBy('floater')}／はじめが軟体→ ${topBy('blob')}／絵に出ない首・くちばしの系統 ${rows.reduce((a, o) => a + (o.idle || 0), 0)}（${rows.filter((o) => o.idle).length}星）`);
const both = rows.filter((o) => o.strong != null && o.eq != null);
console.log(`季節：両方に命 ${both.length}星・強い地域が高い ${both.filter((o) => o.strong > o.eq).length}・平均 ${(both.reduce((a, o) => a + o.strong, 0) / Math.max(1, both.length)).toFixed(2)} と 赤道 ${(both.reduce((a, o) => a + o.eq, 0) / Math.max(1, both.length)).toFixed(2)}・終わった町の長さ 中央値 ${mm('civLife')}分・セーブ中央値 ${med(rows.map((o) => o.saveKB))}KB・1星 ${med(rows.map((o) => o.sec))}秒`);
const bothT = rows.filter((o) => o.strongT != null && o.eqT != null), avgOf = (a, k) => (a.reduce((x, o) => x + o[k], 0) / Math.max(1, a.length)).toFixed(2), wR = rows.filter((o) => o.W != null);
console.log(`季節（後半の時間でならす）：両方に命 ${bothT.length}星・強い地域が高い ${bothT.filter((o) => o.strongT > o.eqT).length}・平均 ${avgOf(bothT, 'strongT')} と 赤道 ${avgOf(bothT, 'eqT')}・季節の強い陸の冬のきびしさ W 平均 ${(wR.reduce((x, o) => x + o.W, 0) / Math.max(1, wR.length)).toFixed(3)}（${wR.length}星）・温める／冷やすの名残 heatBias 中央値 ${med(rows.map((o) => o.heat))}`);
if (JSONOUT) await writeFile(JSONOUT, JSON.stringify(rows));
