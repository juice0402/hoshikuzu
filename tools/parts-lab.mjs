// ルール版20 の部品ラボ（開発者向け・しょーくんに見せる2案）：同じ星・同じ生き物で「いま（① まで）」「A なじむ」「B めだつ」をならべた1枚のページを作る
// 部品は見た目だけなので、A と B は同じ系統。ちがうのは 部品の描き方（LOOK20.bold）と 星の目じるしの数（COEF.parts.three）だけ
// 使い方：node tools/parts-lab.mjs [--out parts-lab.html] [--seeds 12] [--ticks 9000] [--show 4]
import { writeFileSync } from 'node:fs';
import { createUniverse, act, step, canAct, CHOICES, SPICES } from '../src/sim/world.js';
import { COEF } from '../src/sim/params.js';
import { traits, withParts } from '../src/sim/genome.js';
import { partsBias } from '../src/sim/body-parts.js';
import { drawCreature, randomDNA } from '../src/art/creature.js';
import { PART20_KEYS, LOOK20, FORM_NAMES } from '../src/art/creature-parts3.js';
import { lookDna } from '../src/view/look-dna.js';
import { makeRng } from '../src/core/rng.js';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg('out', 'parts-lab.html'), NS = Number(arg('seeds', 12)), NT = Number(arg('ticks', 9000)), SHOW = Number(arg('show', 4)), PER = 5;
const A = { ...COEF.parts, three: 0.2 }, B = { ...COEF.parts }; // B は 12/14 しょーくんが えらんだ めだつ（params.js）
const PRESS = ['nurture', 'mutate', 'spread', 'warm', 'cool', 'rain', 'wisdom'];
const noParts = (dna) => { const o = { ...dna }; for (const k of PART20_KEYS) delete o[k]; return o; };

function born(seed) {
  const s = createUniverse(seed), r = makeRng('bal-born', seed), spices = SPICES.filter(() => r.next() < 0.5);
  while (!canAct(s, 'pick')) { act(s, 'gather'); step(s); }
  for (let j = 0; j < 60; j++) act(s, 'gather');
  step(s);
  act(s, 'pick', r.pick(CHOICES)); step(s); act(s, 'pick', r.pick(CHOICES)); step(s);
  for (const sp of spices) { act(s, sp); step(s); }
  return s;
}
function run(seed, S) {
  Object.assign(COEF.parts, S);
  const s = born(seed), pr = makeRng('lab-press', seed);
  for (let t = 0; t < NT; t++) { if (t % 200 === 0) { const a = pr.pick(PRESS); if (canAct(s, a)) act(s, a); } step(s); }
  return s;
}
const pic = (dna, L, bold) => {
  LOOK20.bold = bold;
  const { pixels, palette } = drawCreature(lookDna(dna, L.genome, traits(L.genome)), 0, null, { look: true });
  return { p: palette.map((c) => (c ? c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('') : '')), d: pixels.map((row) => row.map((v) => v.toString(36)).join('')) };
};
const PART_WORD = { ear: '耳', ant: '触角', mouth: '口', tail: 'しっぽの先', pat: 'もよう' };
const habit = (key, S) => Object.entries(partsBias(key, S)).filter(([, b]) => b.sig).map(([g, b]) => (g === 'eye' ? (b.k < 0.3 ? '目が1つ' : '目が たくさん') : g === 'fur' ? 'たてがみ' : `${PART_WORD[g]}が ${FORM_NAMES[g][b.f]}`));

const planets = [];
for (let i = 0; i < NS && planets.length < SHOW; i++) {
  const seed = `plab${i}`, sA = run(seed, A);
  const pick = sA.lineages.filter((L) => (L.peak || 0) > 20 && !['crystal', 'plantoid'].includes(L.genome.dna.bodyPlan)).sort((a, b) => (b.peak || 0) - (a.peak || 0)).slice(0, PER).sort((a, b) => a.born - b.born);
  if (pick.length < PER || !sA.planet) continue;
  const sB = run(seed, B), byId = new Map(sB.lineages.map((L) => [L.id, L]));
  if (!pick.every((L) => byId.has(L.id))) continue;
  planets.push({
    name: sA.planet.name, habitA: habit(sA.planet.key, A), habitB: habit(sA.planet.key, B),
    now: pick.map((L) => pic(noParts(L.genome.dna), L, 1)), a: pick.map((L) => pic(L.genome.dna, L, 0)), b: pick.map((L) => { const M = byId.get(L.id); return pic(M.genome.dna, M, 1); }),
  });
  console.log(`${seed} ${sA.planet.name} ok`);
}
Object.assign(COEF.parts, B);
// 部品の見本（四つ足と まるい子）
const base = (plan) => withParts({ ...randomDNA('plab-demo'), bodyPlan: plan, legDev: plan === 'quad' ? 0.5 : 0, neckDev: 0, tailDev: 0.6, armDev: plan === 'quad' ? 0 : 0.4, wingDev: 0, tentacleDev: 0, finDev: 0, hornDev: 0, eyeDev: 0.5, pattern: 'none', headShape: 'round', headSize: 0.6, hue: 28, accentHue: 200 });
const Q = base('quad'), BL = base('blob'), fake = (dna) => ({ genome: { photo: 0, toxin: 0, dna } });
const cells = (dna, list) => [0, 1].map((bold) => list.map((v) => pic({ ...dna, ...v }, fake({ ...dna, ...v }), bold)));
const groups = [
  { name: '耳', words: FORM_NAMES.ear, cells: cells(Q, [0, 1, 2, 3].map((f) => ({ earK: 0.85, earF: f }))) },
  { name: '触角', words: FORM_NAMES.ant, cells: cells(BL, [0, 1, 2, 3].map((f) => ({ antK: 0.85, antF: f }))) },
  { name: '口', words: FORM_NAMES.mouth, cells: cells(Q, [0, 1, 2, 3].map((f) => ({ mouK: 0.85, mouF: f }))) },
  { name: 'しっぽの先', words: FORM_NAMES.tail.slice(1), cells: cells(Q, [1, 2, 3, 4, 5].map((f) => ({ tailF: f }))) },
  { name: 'もよう', words: FORM_NAMES.pat.slice(1), cells: cells(BL, [1, 2, 3, 4].map((f) => ({ patF: f }))) },
  { name: 'たてがみ・目', words: ['たてがみ', '目が1つ', '目が たくさん'], cells: cells(Q, [{ furK: 0.9 }, { eyeN: 0.05 }, { eyeN: 0.95 }]) },
];

const data = JSON.stringify({ planets, groups });
writeFileSync(OUT, `<title>部品ラボ</title>
<meta name="claude:search" content="星屑テラリウムの生き物の体の部品（耳・触角・口・しっぽの先・もよう・たてがみ・目の数）を見くらべるドット絵ラボ。同じ星の同じ生き物を、いまの見た目・A なじむ・B めだつ の3段でならべる。夜空の色の上に32ドットの生き物が並ぶ、見本帳のようなページ。">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@500;800&display=swap" rel="stylesheet">
<style>
/* VOICE everyday（ゲームの見本帳）
   IDEA 星ごとの標本箱：同じ子を3段の引き出しにならべる・下に部品の見本
   PICTURE 生き物のドット絵そのもの（3段×5体）
   COLOUR 夜空の紺 #10142a・星の光 #f3e9c6・A は若葉 #8fdc9a・B は夕焼け #ffad6b
   TYPE M PLUS Rounded 1c 800 + 500
   LAYOUT 上に題と一行の説明、つぎに星ごとの箱（スマホは1列・広い画面は2列）、さいごに部品の見本 */
:root{color-scheme:dark;--bg:#10142a;--box:#181d3a;--cell:#0b0e1f;--ink:#eef0ff;--soft:#a9b0d6;--a:#8fdc9a;--b:#ffad6b;--now:#c9cde6}
*{box-sizing:border-box;min-width:0}
body{background:var(--bg);color:var(--ink);font:16px/1.6 'M PLUS Rounded 1c',system-ui,sans-serif;margin:0;overflow-x:clip}
.band{padding-block:clamp(20px,4vw,48px);padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px));max-width:1240px;margin:0 auto}
h1{font-weight:800;font-size:clamp(30px,6vw,44px);line-height:1.1;letter-spacing:-.02em;margin:0 0 8px}
.lead{color:var(--soft);margin:0;max-width:40em}
.planets{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin-top:20px}
@media(min-width:900px){.planets{grid-template-columns:repeat(2,minmax(0,1fr))}}
.planet{background:var(--box);border-radius:14px;padding:14px}
.planet h2{font-size:20px;margin:0 0 2px;font-weight:800}
.habit{color:var(--soft);font-size:14px;margin:0}
.row{margin-top:8px}
.tag{font-size:14px;font-weight:800;margin-bottom:4px}
.tag.now{color:var(--now)}.tag.a{color:var(--a)}.tag.b{color:var(--b)}
.tag span{font-weight:500;color:var(--soft);margin-left:6px}
.strip{display:grid;grid-template-columns:repeat(5,64px);gap:4px;justify-content:start}
@media(min-width:700px){.strip{grid-template-columns:repeat(5,96px)}}
canvas{width:64px;height:64px;image-rendering:pixelated;background:var(--cell);border-radius:6px;display:block}
@media(min-width:700px){canvas{width:96px;height:96px}}
.strip.a canvas,.cat.a canvas{box-shadow:inset 0 -3px 0 var(--a)}.strip.b canvas,.cat.b canvas{box-shadow:inset 0 -3px 0 var(--b)}
h3{font-size:22px;margin:0;font-weight:800}
.ask{background:var(--box);border-radius:14px;padding:14px 16px;margin-top:20px}
.ask p{margin:4px 0}
.groups{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;margin-top:12px}
@media(min-width:900px){.groups{grid-template-columns:repeat(2,minmax(0,1fr))}}
.group{background:var(--box);border-radius:12px;padding:10px 12px}
.group b{font-size:17px}
.cat{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;align-items:flex-end}
.cat .tag{width:100%;margin:2px 0 0}
.cell{display:grid;gap:2px;justify-items:center}
.cell small{color:var(--soft);font-size:12px;line-height:1.2}
</style>
<div class="band">
  <h1>部品ラボ</h1>
  <p class="lead">同じ星・同じ生き物で、体の部品の描き方だけを変えた見本です。いちばん上の段が いまの見た目（① まで）です。部品は見た目だけで、生き物の強さは変わりません。</p>
  <div class="planets" id="planets"></div>
  <div class="ask"><p><b style="color:var(--a)">A なじむ</b>：部品は体の色で 小さめ。星の目じるしは だいたい2つ。よく見ると「この星の子は 耳がとんがってる」</p><p><b style="color:var(--b)">B めだつ</b>：部品は差し色で 大きめ。星の目じるしは 2〜3つ。ひと目で「この星の子だ」</p><p>どちらも、すむ所に少しだけ合います（寒い所は たてがみ・暑い所は 大きな耳・水の子は ヒレのしっぽ・肉を食べる子は きば・光る子は 光る触角）</p></div>
</div>
<div class="band">
  <h3>部品の見本</h3>
  <p class="lead">上の段が A なじむ・下の段が B めだつ。</p>
  <div class="groups" id="groups"></div>
</div>
<script>
{
const D = ${data};
const paint = (c, s) => {
  const n = s.d.length; c.width = n; c.height = n;
  const x = c.getContext('2d'), img = x.createImageData(n, n);
  s.d.forEach((row, y) => { for (let i = 0; i < n; i++) { const h = s.p[parseInt(row[i], 36)]; if (!h) continue; const o = (y * n + i) * 4; img.data[o] = parseInt(h.slice(0, 2), 16); img.data[o + 1] = parseInt(h.slice(2, 4), 16); img.data[o + 2] = parseInt(h.slice(4, 6), 16); img.data[o + 3] = 255; } });
  x.putImageData(img, 0, 0);
};
const esc = (t) => String(t).replace(/[&<>"']/g, (m) => '&#' + m.charCodeAt(0) + ';');
const strip = (cls, list) => '<div class="strip ' + cls + '">' + list.map(() => '<canvas></canvas>').join('') + '</div>';
const P = document.getElementById('planets');
P.innerHTML = D.planets.map((p) => '<section class="planet"><h2>' + esc(p.name) + '</h2>'
  + '<p class="habit">A の目じるし：' + esc(p.habitA.join('・')) + '</p><p class="habit">B の目じるし：' + esc(p.habitB.join('・')) + '</p>'
  + '<div class="row"><div class="tag now">いま</div>' + strip('now', p.now) + '</div>'
  + '<div class="row"><div class="tag a">A なじむ</div>' + strip('a', p.a) + '</div>'
  + '<div class="row"><div class="tag b">B めだつ</div>' + strip('b', p.b) + '</div></section>').join('');
P.querySelectorAll('.planet').forEach((el, i) => { const p = D.planets[i]; el.querySelectorAll('.strip').forEach((st, j) => { const L = [p.now, p.a, p.b][j]; st.querySelectorAll('canvas').forEach((c, k) => paint(c, L[k])); }); });
const G = document.getElementById('groups');
const cat = (cls, g, list) => '<div class="cat ' + cls + '">' + list.map((_, k) => '<div class="cell"><canvas></canvas><small>' + esc(g.words[k]) + '</small></div>').join('') + '</div>';
G.innerHTML = D.groups.map((g) => '<div class="group"><b>' + esc(g.name) + '</b>' + cat('a', g, g.cells[0]) + cat('b', g, g.cells[1]) + '</div>').join('');
G.querySelectorAll('.group').forEach((el, i) => el.querySelectorAll('.cat').forEach((ct, j) => ct.querySelectorAll('canvas').forEach((c, k) => paint(c, D.groups[i].cells[j][k]))));
}
</script>
`);
console.log(`wrote ${OUT} (${planets.length} planets)`);
