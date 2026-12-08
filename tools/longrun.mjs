// 長期の自動検証（開発者向け・画面には出さない）：いくつもの星を長く進めて、多様性・新しさ・関係・町・星の様子・セーブの大きさ・速さを数える
// 使い方：node tools/longrun.mjs [--seeds 6] [--hours 1,10] [--mode both|exact|coarse] [--json 出す.json] [--tag lr]
//   exact：1 tick ずつ（通常の進み方）・coarse：遊ぶ人が毎日もどってくるように、24時間ずつ「留守のまとめ」で進める
//   both：同じ星を両方で進め、星ぜんぶの平均をくらべて、かたより（2倍・半分より大きい差）に印をつける
//   新しさ：体のかたち（体型＋器官の段）・生き方（食べ方・光合成・分解・共生・毒の段）・町の技術の組み合わせが、前の区切りから新しく出た数
import { createUniverse, act, step, runFor, beginCatchUp, advance, view } from '../src/sim/world.js';
import { traits } from '../src/sim/genome.js';
import { writeFile } from 'node:fs/promises';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('seeds', 6)), HOURS = arg('hours', '1,10').split(',').map(Number), MODE = arg('mode', 'both'), TAG = arg('tag', 'lr'), JSONOUT = arg('json', null);
const CH = ['rock', 'ice', 'mystic'], q = (v, n = 3) => Math.min(n, Math.floor(v * (n + 1)));

function born(seed, i) {
  const s = createUniverse(seed);
  for (let j = 0; j < 300; j++) act(s, 'gather');
  step(s); act(s, 'form', CH[i % 3]); step(s);
  return s;
}
// 体のかたちと生き方の「しるし」（いま生きている系統から）
const bodySig = (dna) => [dna.bodyPlan, ...['armDev', 'legDev', 'eyeDev', 'wingDev', 'tailDev', 'tentacleDev', 'finDev', 'hornDev'].map((k) => q(dna[k] ?? 0)), (dna.parts || []).map((x) => `${x.t}${x.n}`).join('')].join('');
const roleSig = (g, t) => [q(t.meat), q(t.photo), q(t.decomp ?? 0), q(g.symbiosis), g.parasite >= 0.5 ? 'p' : 'm', q(t.toxin), q(t.builder)].join('');
function sample(s, seen) {
  const v = view(s), alive = s.lineages.filter((L) => !L.extinct), fresh = { body: 0, role: 0, tech: 0 };
  for (const L of alive) {
    const t = traits(L.genome), b = bodySig(L.genome.dna), r = roleSig(L.genome, t);
    if (!seen.body.has(b)) { seen.body.add(b); fresh.body++; }
    if (!seen.role.has(r)) { seen.role.add(r); fresh.role++; }
  }
  for (const c of s.civs) for (const x of c.techs || []) { const k = x.sig || x.id; if (k && !seen.tech.has(k)) { seen.tech.add(k); fresh.tech++; } }
  return { v, alive, fresh };
}
function metrics(s, seen, fresh, ms) {
  const v = view(s), alive = s.lineages.filter((L) => !L.extinct), T = alive.map((L) => traits(L.genome)), p = s.planet;
  const cnt = (f) => alive.filter((L, i) => f(L, T[i])).length, hist = {};
  for (const e of s.history) hist[e.type] = (hist[e.type] || 0) + 1;
  return {
    tick: s.tick, lineagesEver: s.nextLineage - 1, alive: alive.length, plans: new Set(alive.map((L) => L.genome.dna.bodyPlan)).size,
    bodies: new Set(alive.map((L) => bodySig(L.genome.dna))).size, roles: new Set(alive.map((L, i) => roleSig(L.genome, T[i]))).size,
    hunters: cnt((L, t) => t.meat > 0.55), photo: cnt((L, t) => t.photo > 0.4), decomp: cnt((L, t) => (t.decomp ?? 0) > 0.5), parasites: cnt((L) => L.genome.parasite >= 0.5 && s.eco?.host?.[L.id]), mutual: cnt((L) => L.genome.parasite < 0.5 && s.eco?.host?.[L.id]),
    landPop: Math.round(alive.reduce((a, L) => a + ['r0', 'r1', 'r2', 'r4', 'r5', 'r6', 'r8'].reduce((b, r) => b + (L.pops[r] || 0), 0), 0)), seaPop: Math.round(alive.reduce((a, L) => a + (L.pops.r3 || 0) + (L.pops.r7 || 0), 0)),
    civsEver: s.nextCiv - 1, civsAlive: s.civs.filter((c) => c.state === 'alive').length, techs: s.civs.reduce((a, c) => a + (c.techs?.length || 0), 0), maxTech: Math.max(0, ...s.civs.map((c) => c.techLevel || 0)),
    temp: Math.round(p.temperature), o2: +v.planet.o2ratio.toFixed(3), co2: +p.co2.toFixed(3), water: +p.water.toFixed(3), pollution: +p.pollution.toFixed(3), plant: +v.planet.plant.toFixed(3),
    strata: (s.strata || []).length + (s.eras || []).length, history: s.history.length, hist,
    newBody: fresh.body, newRole: fresh.role, newTech: fresh.tech, seenBody: seen.body.size, seenRole: seen.role.size,
    saveKB: Math.round(JSON.stringify(s).length / 1024), msPerHour: Math.round(ms),
  };
}
// 進める：exact は 1時間ずつ・coarse は 24時間ずつ（最後はあまり）。区切りごとに新しさを数える
function runTo(s, hours, mode, seen, acc) {
  const target = hours * 3600, chunk = mode === 'exact' ? 3600 : 86400;
  const t0 = performance.now(), start = s.tick;
  while (s.tick - acc.base < target) {
    const n = Math.min(chunk, target - (s.tick - acc.base));
    const add = () => { const f = sample(s, seen).fresh; acc.fresh.body += f.body; acc.fresh.role += f.role; acc.fresh.tech += f.tech; };
    if (mode === 'exact') { for (let left = n; left > 0;) left -= runFor(s, left); add(); }
    else { const job = beginCatchUp(s, n * 1000, 1000); while (!advance(s, job, 300)) add(); add(); } // 新しさは、どちらもおよそ1時間ごとに数える
  }
  return ((performance.now() - t0) / Math.max(1, (s.tick - start) / 3600));
}

const rows = [];
for (let i = 0; i < N; i++) {
  const seed = `${TAG}-${i}`;
  for (const mode of MODE === 'both' ? ['exact', 'coarse'] : [MODE]) {
    const s = born(seed, i), seen = { body: new Set(), role: new Set(), tech: new Set() }, acc = { base: s.tick, fresh: { body: 0, role: 0, tech: 0 } };
    for (const h of HOURS) {
      acc.fresh = { body: 0, role: 0, tech: 0 };
      const ms = runTo(s, h, mode, seen, acc), m = metrics(s, seen, acc.fresh, ms);
      rows.push({ seed, mode, hours: h, ...m });
      console.log(`${seed} ${mode} ${h}h 系統${m.lineagesEver}/生${m.alive} 体${m.bodies}(新${m.newBody}) 生き方${m.roles}(新${m.newRole}) かる${m.hunters} 光${m.photo} 分解${m.decomp} 寄${m.parasites} 共${m.mutual} 陸${m.landPop}/海${m.seaPop} 町${m.civsEver}/生${m.civsAlive} 技${m.techs}(新${m.newTech}) ${m.temp}度 O2${m.o2} 地層${m.strata} ${m.saveKB}KB ${m.msPerHour}ms/時`);
    }
  }
}
// くらべる（both のとき）：区切りごとに、星ぜんぶの平均（通常 vs 放置）
if (MODE === 'both') {
  const keys = ['lineagesEver', 'alive', 'bodies', 'roles', 'hunters', 'photo', 'decomp', 'parasites', 'mutual', 'landPop', 'seaPop', 'civsEver', 'civsAlive', 'techs', 'temp', 'o2', 'co2', 'water', 'plant', 'strata', 'newBody', 'newRole'];
  for (const h of HOURS) {
    // 星ごとの差は大きい（小さな差で行き先が変わる）ので、平均ではなく真ん中の値（中央値）でくらべる
    const avg = (mode, k) => { const r = rows.filter((x) => x.mode === mode && x.hours === h).map((x) => x[k]).sort((a, b) => a - b); return r.length ? (r[(r.length - 1) >> 1] + r[r.length >> 1]) / 2 : 0; };
    const out = keys.map((k) => { const e = avg('exact', k), c = avg('coarse', k), ratio = e ? c / e : c ? Infinity : 1, flag = (Math.abs(e) > 3 || Math.abs(c) > 3) && (ratio > 2 || ratio < 0.5) ? '⚠' : ''; return `${k} ${+e.toFixed(2)}→${+c.toFixed(2)}${flag}`; });
    console.log(`\n${h}時間（通常→放置・${N}星の中央値）：${out.join('・')}`);
  }
}
if (JSONOUT) await writeFile(JSONOUT, JSON.stringify(rows, null, 1));
