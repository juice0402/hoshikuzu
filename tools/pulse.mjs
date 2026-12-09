// 見える変化のあいだを測る（ルール版11・開発者向け）：いくつもの星を ふつうの速さ（1 tick ずつ）で進め、
//   窓の景色のまとめ（src/sim/pulse.js の visSig）が変わったときを「見える変化」として、そのあいだの長さを数える
// 使い方：node tools/pulse.mjs [星の数=6] [時間=2] [はじめに まとめて進める tick=3000]
//   出す物：星ごとの いちばん長いあいだ（分）・中央値・10分をこえた回数・変化のきっかけ（脈・見た目・やってくる・くらし・草木・町）
import { createUniverse, act, step } from '../src/sim/world.js';

const N = Number(process.argv[2] || 6), H = Number(process.argv[3] || 2), PRE = Number(process.argv[4] || 3000);
const born = (seed, choice) => { const s = createUniverse(seed); for (let i = 0; i < 300; i++) act(s, 'gather'); step(s); act(s, 'form', choice); step(s); return s; };
const all = [], rows = [];
for (let i = 0; i < N; i++) {
  const s = born(`pulse-${i}`, ['rock', 'ice', 'mystic'][i % 3]);
  for (let j = 0; j < PRE / 12; j++) step(s, 12);
  const gaps = [], why = {}, t0 = performance.now();
  let last = s.tick, n0 = s.vis?.n || 0, ev0 = s.events.length ? s.events[s.events.length - 1] : null;
  for (let j = 0; j < H * 3600; j++) {
    step(s);
    if (s.vis && s.vis.at === s.tick) {
      gaps.push(s.tick - last); last = s.tick;
      const fresh = []; for (let k = s.events.length - 1; k >= 0 && s.events[k] !== ev0 && s.events[k].t === s.tick; k--) fresh.push(s.events[k]);
      const w = fresh.find((e) => e.tags?.watch) || null, key = (s.vis.n !== n0 ? 'pulse:' : '') + (w ? w.type + (w.tags.kind ? `.${w.tags.kind}` : w.tags.how ? `.${w.tags.how}` : '') : 'natural');
      why[key] = (why[key] || 0) + 1; n0 = s.vis.n;
    }
    ev0 = s.events[s.events.length - 1];
  }
  gaps.push(s.tick - last);
  const sorted = [...gaps].sort((a, b) => a - b), m = (x) => (x / 60).toFixed(1);
  all.push(...gaps);
  rows.push({ star: i, era: s.civs.some((c) => c.state === 'alive') ? 'civ' : s.lineages.some((L) => !L.extinct) ? 'life' : 'planet', changes: gaps.length - 1, maxMin: m(sorted.at(-1)), medianMin: m(sorted[sorted.length >> 1]), over10: gaps.filter((g) => g > 600).length, ms: Math.round(performance.now() - t0), why });
}
for (const r of rows) console.log(`星${r.star} ${r.era} 変化${r.changes}回 いちばん長い${r.maxMin}分 中央値${r.medianMin}分 10分こえ${r.over10} ${r.ms}ms ${JSON.stringify(r.why)}`);
const sorted = all.sort((a, b) => a - b);
console.log(`ぜんぶ：いちばん長い ${(sorted.at(-1) / 60).toFixed(1)}分・95% ${(sorted[Math.floor(sorted.length * 0.95)] / 60).toFixed(1)}分・中央値 ${(sorted[sorted.length >> 1] / 60).toFixed(1)}分・10分こえ ${all.filter((g) => g > 600).length}/${all.length}`);
