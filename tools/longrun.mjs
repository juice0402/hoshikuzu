// 長期の自動検証（開発者向け・画面には出さない）：いくつもの星を長く進めて、多様性・新しさ・関係・町・星の様子・セーブの大きさ・速さを数える
// 使い方：node tools/longrun.mjs [--seeds 6] [--hours 1,10] [--mode both|exact|coarse] [--json 出す.json] [--tag lr]
//   exact：1 tick ずつ（通常の進み方）・coarse：遊ぶ人が毎日もどってくるように、24時間ずつ「留守のまとめ」で進める
//   both：同じ星を両方で進め、星ぜんぶの平均をくらべて、かたより（2倍・半分より大きい差）に印をつける
//   新しさ：体のかたち（体型＋器官の段）・生き方（食べ方・光合成・分解・共生・毒の段）・町の技術の組み合わせが、前の区切りから新しく出た数
import { createUniverse, act, step, runFor, beginCatchUp, advance, view, canAct, CHOICES } from '../src/sim/world.js';
import { traits } from '../src/sim/genome.js';
import { makeRng } from '../src/core/rng.js';
import { writeFile } from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('seeds', 6)), HOURS = arg('hours', '1,10').split(',').map(Number), MODE = arg('mode', 'both'), TAG = arg('tag', 'lr'), JSONOUT = arg('json', null);
// 長い時間（1,000〜10,000時間）：--save フォルダ で区切りと100時間ごとに星の途中を書き、同じコマンドでつづきから。
//   --minutes M で M 分たったら途中を書いて止まる（何回かに分けて進める）・--seed-from K で K 番目の星から・--names a,b で星の名前をえらぶ
const CK = arg('save', null), STOP_AT = Date.now() + Number(arg('minutes', 1e9)) * 60000, FROM = Number(arg('seed-from', 0)), NAMES = arg('names', null)?.split(',');
let stopped = false;
const CH = ['rock', 'ice', 'mystic'], q = (v, n = 3) => Math.min(n, Math.floor(v * (n + 1)));

// --tilt：遊ぶ人の星のように軸を傾ける（生まれかけの 0〜24度＋スパイス。seed で 0〜40度）。つけないと前と同じ傾きなし
const TILT = process.argv.includes('--tilt');
function born(seed, i) {
  const s = createUniverse(seed);
  for (let j = 0; j < 300; j++) act(s, 'gather');
  step(s); act(s, 'form', CH[i % 3]); step(s);
  if (TILT) s.planet.tilt = Math.round(makeRng('lr-tilt', seed).range(0, 40) * 1000) / 1000;
  return s;
}
// 体のかたちと生き方の「しるし」（いま生きている系統から）
const bodySig = (dna) => [dna.bodyPlan, ...['armDev', 'legDev', 'eyeDev', 'wingDev', 'tailDev', 'tentacleDev', 'finDev', 'hornDev'].map((k) => q(dna[k] ?? 0)), (dna.parts || []).map((x) => `${x.t}${x.n}`).join('')].join('');
// ルール版8：冬のすごし方（そのまま・ねむる・渡る）・群れ方（ひとり・つがい・群れ・巣。群れと巣は大きさ2段）も（いちばん多くて 8,192×3×6 種類）
const WAY = { stay: '', sleep: 'z', migrate: 'w' }, SOC = { solo: '', pair: 'p', herd: 'h', colony: 'c' };
const roleSig = (g, t) => [q(t.meat), q(t.photo), q(t.decomp ?? 0), q(g.symbiosis), g.parasite >= 0.5 ? 'p' : 'm', q(t.toxin), q(t.builder), WAY[t.winter] ?? '', SOC[t.social] ?? '', t.group > 5 ? 'L' : ''].join('');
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
    sleep: cnt((L, t) => t.winter === 'sleep'), migrate: cnt((L, t) => t.winter === 'migrate'), herd: cnt((L, t) => t.social === 'herd' || t.social === 'colony'), season: v.planet.seasonAmp ?? 0, seasonKind: v.planet.seasonKind ?? null, // ルール版8（季節のかたちは 12/9）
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
  let nextCk = (Math.floor((s.tick - acc.base) / 360000) + 1) * 360000;
  while (s.tick - acc.base < target) {
    if (acc.save && s.tick - acc.base >= nextCk) { acc.save(); nextCk += 360000; if (Date.now() > STOP_AT) { stopped = true; break; } }
    const n = Math.min(chunk, target - (s.tick - acc.base));
    const add = () => { autoReborn(s); if (!s.planet) return; const f = sample(s, seen).fresh; acc.fresh.body += f.body; acc.fresh.role += f.role; acc.fresh.tech += f.tech; };
    if (mode === 'exact') { for (let left = n; left > 0;) left -= runFor(s, left); add(); }
    else { const job = beginCatchUp(s, n * 1000, 1000); while (!advance(s, job, 300)) add(); add(); } // 新しさは、どちらもおよそ1時間ごとに数える
  }
  return ((performance.now() - t0) / Math.max(1, (s.tick - start) / 3600));
}

// ルール版9：星がくだけたら、遊ぶ人のかわりに星屑を集めて材料を2つえらぶ（seed と回で決まる）
function autoReborn(s) {
  if (s.planet || s.phase !== 'dust') return;
  while (!canAct(s, 'pick')) { act(s, 'gather'); step(s); }
  const r = makeRng('lr-reborn', s.seed, s.cycle);
  act(s, 'pick', r.pick(CHOICES)); step(s); act(s, 'pick', r.pick(CHOICES)); step(s);
}
// --crisis H：いくつもの星を放置のまとめで H 時間まで進め、町ができてから最初の危機まで・防げたか崩壊か・回の数を数える
if (process.argv.includes('--crisis')) {
  const H = Number(arg('crisis', 300)), out = [];
  for (let i = FROM; i < N; i++) {
    const seed = `${TAG}-${i}`, s = born(seed, i), o = { seed, civ: null, crisis: null, kind: null, end: null, how: null };
    for (let left = H * 3600; left > 0;) { // 留守のまとめは1日まで：1日ずつ
      const n = Math.min(86400, left), job = beginCatchUp(s, n * 1000, 1000);
      left -= n;
      let done = false;
      while (!done) {
        done = advance(s, job, 100);
        autoReborn(s);
        if (o.civ == null && s.cycleCiv != null) o.civ = s.cycleCiv;
        if (o.crisis == null && s.crisis) { o.crisis = s.crisis.start; o.kind = s.crisis.kind; }
        if (o.how == null && (s.averted || s.cycle)) { o.how = s.averted ? 'avert' : 'collapse'; o.end = s.tick; }
      }
    }
    o.cycles = s.cycle || 0; o.averted = s.averted || 0; out.push(o);
    console.log(`${seed} 町 ${o.civ == null ? '-' : (o.civ / 3600).toFixed(1)}h 危機 ${o.crisis == null ? '-' : ((o.crisis - o.civ) / 3600).toFixed(1)}h（町から） ${o.kind || ''} ${o.how || ''} 回 ${o.cycles} 防いだ ${o.averted}`);
  }
  const d = out.filter((o) => o.crisis != null).map((o) => (o.crisis - o.civ) / 3600).sort((a, b) => a - b), q = (f) => (d.length ? d[Math.floor(f * (d.length - 1))].toFixed(0) : '-');
  console.log(`\n町ができてから最初の危機まで（${out.length}星・${H}時間まで）：中央値 ${q(0.5)}時間・はやい方（25%） ${q(0.25)}時間・いちばんはやい ${q(0)}時間（危機の来た星 ${d.length}／町のできた星 ${out.filter((o) => o.civ != null).length}）`);
  console.log(`最初の危機：防げた ${out.filter((o) => o.how === 'avert').length}・崩壊 ${out.filter((o) => o.how === 'collapse').length}（種類 ${[...new Set(out.map((o) => o.kind).filter(Boolean))].join('・')}）`);
  console.log(`回：${H}時間で 平均 ${(out.reduce((a, o) => a + o.cycles, 0) / out.length).toFixed(1)} 回・いちばん多い ${Math.max(...out.map((o) => o.cycles))} 回（防いだ危機 平均 ${(out.reduce((a, o) => a + o.averted, 0) / out.length).toFixed(1)}）`);
  process.exit(0);
}

const rows = [];
for (let i = FROM; i < N && !stopped; i++) {
  const seed = NAMES ? NAMES[i] : `${TAG}-${i}`;
  if (!seed) break;
  for (const mode of MODE === 'both' ? ['exact', 'coarse'] : [MODE]) {
    const file = CK && `${CK}/${seed}-${mode}.json`, ck = file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    const s = ck ? ck.s : born(seed, i), seen = ck ? { body: new Set(ck.seen.body), role: new Set(ck.seen.role), tech: new Set(ck.seen.tech) } : { body: new Set(), role: new Set(), tech: new Set() };
    const acc = ck ? ck.acc : { base: s.tick, fresh: { body: 0, role: 0, tech: 0 }, h: 0, done: 0 }, mine = ck ? ck.rows : [];
    rows.push(...mine);
    if (file) acc.save = () => { const t = `${file}.tmp`; writeFileSync(t, JSON.stringify({ s, seen: { body: [...seen.body], role: [...seen.role], tech: [...seen.tech] }, acc: { ...acc, save: undefined }, rows: mine })); renameSync(t, file); };
    for (const h of HOURS) {
      if (h <= acc.done) continue;
      if (acc.h !== h) { acc.fresh = { body: 0, role: 0, tech: 0 }; acc.h = h; }
      const ms = runTo(s, h, mode, seen, acc);
      autoReborn(s);
      if (stopped) { console.log(`${seed} ${mode}：${Math.round((s.tick - acc.base) / 3600)}時間まで進めて止めた（つづきは同じコマンドで）`); break; }
      const m = metrics(s, seen, acc.fresh, ms);
      acc.done = h;
      const row = { seed, mode, hours: h, ...m };
      rows.push(row); mine.push(row);
      acc.save?.();
      console.log(`${seed} ${mode} ${h}h 系統${m.lineagesEver}/生${m.alive} 体${m.bodies}(新${m.newBody}) 生き方${m.roles}(新${m.newRole}) ${m.seasonKind} 眠${m.sleep} 渡${m.migrate} 群${m.herd} かる${m.hunters} 光${m.photo} 分解${m.decomp} 寄${m.parasites} 共${m.mutual} 陸${m.landPop}/海${m.seaPop} 町${m.civsEver}/生${m.civsAlive} 技${m.techs}(新${m.newTech}) ${m.temp}度 O2${m.o2} 地層${m.strata} ${m.saveKB}KB ${m.msPerHour}ms/時`);
      if (Date.now() > STOP_AT) { stopped = true; break; }
    }
    if (stopped) break;
  }
}
// くらべる（both のとき）：区切りごとに、星ぜんぶの平均（通常 vs 放置）
if (MODE === 'both') {
  const keys = ['lineagesEver', 'alive', 'bodies', 'roles', 'sleep', 'migrate', 'herd', 'hunters', 'photo', 'decomp', 'parasites', 'mutual', 'landPop', 'seaPop', 'civsEver', 'civsAlive', 'techs', 'temp', 'o2', 'co2', 'water', 'plant', 'strata', 'newBody', 'newRole'];
  for (const h of HOURS) {
    // 星ごとの差は大きい（小さな差で行き先が変わる）ので、平均ではなく真ん中の値（中央値）でくらべる
    const avg = (mode, k) => { const r = rows.filter((x) => x.mode === mode && x.hours === h).map((x) => x[k]).sort((a, b) => a - b); return r.length ? (r[(r.length - 1) >> 1] + r[r.length >> 1]) / 2 : 0; };
    const out = keys.map((k) => { const e = avg('exact', k), c = avg('coarse', k), ratio = e ? c / e : c ? Infinity : 1, flag = (Math.abs(e) > 3 || Math.abs(c) > 3) && (ratio > 2 || ratio < 0.5) ? '⚠' : ''; return `${k} ${+e.toFixed(2)}→${+c.toFixed(2)}${flag}`; });
    console.log(`\n${h}時間（通常→放置・${N}星の中央値）：${out.join('・')}`);
  }
}
if (JSONOUT) await writeFile(JSONOUT, JSON.stringify(rows, null, 1));
