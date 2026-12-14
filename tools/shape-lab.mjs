// ルール版19 のつり合いラボ（開発者向け・しょーくんに見せる2案）：同じ星・同じ生き物で「いま（前の見た目）」「A ほどほど」「B はっきり」をならべた1枚のページを作る
// 生き物の生き死には つり合いで変わらない（見た目だけ）ので、A と B は同じ系統。ちがうのは体のつり合いだけ
// 使い方：node tools/shape-lab.mjs [--out shape-lab.html] [--seeds 12] [--ticks 6000] [--show 4]
import { writeFileSync } from 'node:fs';
import { createUniverse, act, step, canAct, CHOICES, SPICES } from '../src/sim/world.js';
import { COEF } from '../src/sim/params.js';
import { traits } from '../src/sim/genome.js';
import { lifeBias } from '../src/sim/shape.js';
import { drawCreature, plainDna, randomDNA } from '../src/art/creature.js';
import { withParts } from '../src/sim/genome.js';
import { lookDna } from '../src/view/look-dna.js';
import { makeRng } from '../src/core/rng.js';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg('out', 'shape-lab.html'), NS = Number(arg('seeds', 16)), NT = Number(arg('ticks', 9000)), SHOW = Number(arg('show', 4)), PER = 5;
const A = { strong: [0.2, 0.32], soft: 0.1, pull: 0.06, noise: 0.12, jump: 0.05, start: 0.18 };
const B = { strong: [0.38, 0.5], soft: 0.14, pull: 0.34, noise: 0.05, jump: 0.03, start: 0.06 };
const SIDE = ['quad', 'biped', 'avian', 'theropod', 'fish', 'serpent'];
const legsOf = (L) => (L.genome.dna.parts || []).some((x) => x.t === 'leg' && x.s >= 0.15) || ['fish', 'serpent'].includes(L.genome.dna.bodyPlan);
const PRESS = ['nurture', 'mutate', 'spread', 'warm', 'cool', 'rain', 'wisdom'];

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
  Object.assign(COEF.shape, S);
  const s = born(seed), pr = makeRng('lab-press', seed);
  for (let t = 0; t < NT; t++) { if (t % 200 === 0) { const a = pr.pick(PRESS); if (canAct(s, a)) act(s, a); } step(s); }
  return s;
}
const pic = (dna, L) => {
  const { pixels, palette } = drawCreature(lookDna(dna, L.genome, traits(L.genome)), 0, null, { look: true });
  return { p: palette.map((c) => (c ? c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('') : '')), d: pixels.map((row) => row.map((v) => v.toString(36)).join('')) };
};
const WORD = { legK: ['脚が短い', '脚が長い'], neckK: ['首が短い', '首が長い'], bodyK: ['胴が短い', '胴が長い'], limbW: ['手足が細い', '手足が太い'], taper: ['前が太い', 'うしろが太い'], poise: ['頭が低い', '頭が高い'] };
const habit = (key, S) => { const b = lifeBias(key, S); return Object.entries(b).filter(([, v]) => Math.abs(v - 0.5) >= 0.15).map(([k, v]) => WORD[k][v > 0.5 ? 1 : 0]); };

const planets = [];
for (let i = 0; i < NS && planets.length < SHOW; i++) {
  const seed = `lab${i}`, sA = run(seed, A);
  const pick = sA.lineages.filter((L) => SIDE.includes(L.genome.dna.bodyPlan) && legsOf(L) && (L.peak || 0) > 20).sort((a, b) => (b.peak || 0) - (a.peak || 0)).slice(0, PER).sort((a, b) => a.born - b.born);
  if (pick.length < PER || !sA.planet) continue;
  const sB = run(seed, B), byId = new Map(sB.lineages.map((L) => [L.id, L]));
  planets.push({
    name: sA.planet.name, habitA: habit(sA.planet.key, A), habitB: habit(sA.planet.key, B),
    now: pick.map((L) => pic(plainDna(L.genome.dna), L)), a: pick.map((L) => pic(L.genome.dna, L)), b: pick.map((L) => pic(byId.get(L.id).genome.dna, byId.get(L.id))),
  });
  console.log(`${seed} ${sA.planet.name} ok`);
}
// 5つのつり合い（四足で 0・まん中・1）
const demo = withParts({ ...randomDNA('lab-demo'), bodyPlan: 'quad', legDev: 0.5, neckDev: 0.45, tailDev: 0.5, armDev: 0, wingDev: 0, tentacleDev: 0, finDev: 0, hornDev: 0, hue: 28, accentHue: 200 });
const fake = { genome: { photo: 0, toxin: 0, dna: demo } };
const axes = Object.keys(WORD).map((k) => ({ k, w: WORD[k], cells: [0, 0.5, 1].map((v) => pic({ ...demo, [k]: v }, { genome: { ...fake.genome, dna: { ...demo, [k]: v } } })) }));

const data = JSON.stringify({ planets, axes });
writeFileSync(OUT, `<title>つり合いラボ</title>
<meta name="claude:search" content="星屑テラリウムの生き物の体のつり合いを見くらべるドット絵ラボ。同じ星の同じ生き物を、いまの見た目・くせ ほどほど・くせ はっきりの3段でならべる。夜空の色の上に32ドットの生き物が並ぶ、見本帳のようなページ。">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@500;800&display=swap" rel="stylesheet">
<style>
/* VOICE everyday（ゲームの見本帳）
   IDEA 星ごとの標本箱：同じ子を3段の引き出しにならべる
   PICTURE 生き物のドット絵そのもの（3段×5体）
   COLOUR 夜空の紺 #10142a・星の光 #f3e9c6・A は空色 #7fc8ff・B は夕焼け #ffad6b
   TYPE M PLUS Rounded 1c 800 + 500
   LAYOUT 上に題と一行の説明、つぎに星ごとの箱（スマホは1列・広い画面は2列）、さいごに5つのつり合いの見本 */
:root{color-scheme:dark;--bg:#10142a;--box:#181d3a;--cell:#0b0e1f;--ink:#eef0ff;--soft:#a9b0d6;--a:#7fc8ff;--b:#ffad6b;--now:#c9cde6}
*{box-sizing:border-box;min-width:0}
body{background:var(--bg);color:var(--ink);font:16px/1.6 'M PLUS Rounded 1c',system-ui,sans-serif;margin:0;overflow-x:clip}
.band{padding-block:clamp(20px,4vw,48px);padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px));max-width:1240px;margin:0 auto}
h1{font-weight:800;font-size:clamp(30px,6vw,44px);line-height:1.1;letter-spacing:-.02em;margin:0 0 8px}
.lead{color:var(--soft);margin:0;max-width:40em}
.planets{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin-top:20px}
@media(min-width:900px){.planets{grid-template-columns:repeat(2,minmax(0,1fr))}}
.planet{background:var(--box);border-radius:14px;padding:14px}
.planet h2{font-size:20px;margin:0 0 2px;font-weight:800}
.habit{color:var(--soft);font-size:14px;margin:0 0 10px}
.row{margin-top:8px}
.tag{font-size:14px;font-weight:800;margin-bottom:4px}
.tag.now{color:var(--now)}.tag.a{color:var(--a)}.tag.b{color:var(--b)}
.tag span{font-weight:500;color:var(--soft);margin-left:6px}
.strip{display:grid;grid-template-columns:repeat(5,64px);gap:4px;justify-content:start}
@media(min-width:700px){.strip{grid-template-columns:repeat(5,96px)}}
canvas{width:64px;height:64px;image-rendering:pixelated;background:var(--cell);border-radius:6px;display:block}
@media(min-width:700px){canvas{width:96px;height:96px}}
.strip.a canvas{box-shadow:inset 0 -3px 0 var(--a)}.strip.b canvas{box-shadow:inset 0 -3px 0 var(--b)}
.axes{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;margin-top:12px}
@media(min-width:700px){.axes{grid-template-columns:repeat(2,minmax(0,1fr))}}
.axis{background:var(--box);border-radius:12px;padding:10px 12px;display:grid;grid-template-columns:auto 1fr;gap:12px;align-items:center}
.axis .tri{display:grid;grid-template-columns:repeat(3,64px);gap:4px}
.axis b{display:block;font-size:15px}.axis small{color:var(--soft);font-size:13px}
h3{font-size:22px;margin:0;font-weight:800}
.ask{background:var(--box);border-radius:14px;padding:14px 16px;margin-top:20px}
.ask p{margin:4px 0}
</style>
<div class="band">
  <h1>つり合いラボ</h1>
  <p class="lead">同じ星・同じ生き物で、体のつり合いの「星のくせ」の強さだけを変えた見本です。いちばん上の段が いまの見た目です。</p>
  <div class="planets" id="planets"></div>
  <div class="ask"><p><b style="color:var(--a)">A ほどほど</b>：星の中でも 顔ぶれが いろいろ。星のくせは ゆるめで、よく見ると「この星は 脚が長めかも」</p><p><b style="color:var(--b)">B はっきり</b>：ひと目で「この星らしい」。星の中は にた顔ぶれで、星ごとのちがいが大きい</p></div>
</div>
<div class="band">
  <h3>6つのつり合い</h3>
  <p class="lead">左から 0・まん中（いままでと同じ）・1。どれも見た目だけで、生き物の強さは変わりません。</p>
  <div class="axes" id="axes"></div>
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
P.innerHTML = D.planets.map((p) => '<section class="planet"><h2>' + esc(p.name) + '</h2><p class="habit">この星のくせ：' + esc(p.habitB.join('・') || 'とくになし') + '</p>'
  + '<div class="row"><div class="tag now">いま</div>' + strip('now', p.now) + '</div>'
  + '<div class="row"><div class="tag a">A ほどほど</div>' + strip('a', p.a) + '</div>'
  + '<div class="row"><div class="tag b">B はっきり</div>' + strip('b', p.b) + '</div></section>').join('');
P.querySelectorAll('.planet').forEach((el, i) => { const p = D.planets[i]; el.querySelectorAll('.strip').forEach((st, j) => { const L = [p.now, p.a, p.b][j]; st.querySelectorAll('canvas').forEach((c, k) => paint(c, L[k])); }); });
const X = document.getElementById('axes'), NAME = { legK: '脚の長さ', neckK: '首の長さ', bodyK: '胴の長さ', limbW: '手足の太さ', taper: '胴のかたち', poise: '頭の高さ' };
X.innerHTML = D.axes.map((a) => '<div class="axis"><div class="tri"><canvas></canvas><canvas></canvas><canvas></canvas></div><div><b>' + NAME[a.k] + '</b><small>' + esc(a.w[0]) + ' ↔ ' + esc(a.w[1]) + '</small></div></div>').join('');
X.querySelectorAll('.axis').forEach((el, i) => el.querySelectorAll('canvas').forEach((c, k) => paint(c, D.axes[i].cells[k])));
}
</script>
`);
console.log(`wrote ${OUT} (${planets.length} planets)`);
