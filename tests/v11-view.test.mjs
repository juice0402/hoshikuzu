// ルール版11（12/10）の窓とAI：ことばと窓の絵が合っているか（しょーくん「見た目とセリフが合致してるかデバッグもしてね」）
//   ・見た目の変わり方ごとに、絵のどこが変わったか（大きさ・色の明るさとあざやかさ・ちがうドットの数）を数え、AI のことば・ホログラムの行が同じ所を言っているか
//   ・気候の家：壁の色と足した部品・AI のことば
//   ・AI は窓に出ている物（tags.watch）だけ・2分半に1回まで・宇宙では言わない・数字なし・フォントにある字だけ
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, view } from '../src/sim/world.js';
import { adaptGenome, adaptRoom, ADAPT_KINDS, ADAPT_SEEN, withGenes } from '../src/sim/genome.js';
import { drawCreature } from '../src/art/creature.js';
import { makeCulture, randomBuilding, drawBuilding } from '../src/art/building.js';
import { civLook, civAdd } from '../src/art/building-civ.js';
import { ROLE } from '../src/art/palette.js';
import { ADAPT_SAY, RESTYLE_SAY, PLANT_SAY, BEHAVE_SAY, TOWN_SAY, changeLine, makeAssistant, fontOK, CHANGE_GAP } from '../src/view/assistant.js';
import { ADAPT_INFO } from '../src/view/creature-info.js';
import { landModel } from '../src/view/land/model.js';

const born = (seed, choice = 'rock') => { const s = createUniverse(seed); for (let i = 0; i < 300; i++) act(s, 'gather'); step(s); act(s, 'form', choice); step(s); return s; };
const stars = ['v11v-a', 'v11v-b'].map((seed, i) => { const s = born(seed, i ? 'ice' : 'rock'); for (let j = 0; j < 250; j++) step(s, 12); return s; });
const KEY = { big: '大きく', slim: 'ほっそり', frill: 'えり', pale: 'しろっぽく', bright: 'あざやか', camo: 'まぎれ', shell: '殻', spikes: 'とげ', horns: '角', eyes: '目', fins: 'ヒレ', legs: 'あし', neck: 'くびが', beak: 'くちばし', plates: 'いた', lamp: 'ひか', soot: 'すすの 色', fair: 'あかるく' };
const rgbOf = (c) => (Array.isArray(c) ? c : [c.r, c.g, c.b]);
const hsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; return { s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l }; };
function stats(img) { // 色のあるドットの数・明るさとあざやかさの平均・はば と 高さ
  let n = 0, S = 0, Lt = 0, x0 = 99, x1 = -1, y0 = 99, y1 = -1;
  img.pixels.forEach((row, y) => row.forEach((v, x) => { if (!v) return; const c = img.palette[v]; if (!c) return; const h = hsl(rgbOf(c)); n++; S += h.s; Lt += h.l; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }));
  return { n, s: S / n, l: Lt / n, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
const diff = (a, b) => { let n = 0; for (let y = 0; y < a.pixels.length; y++) for (let x = 0; x < a.pixels[y].length; x++) if (a.pixels[y][x] !== (b.pixels[y]?.[x] ?? 0)) n++; return n; };

test('見た目の変わり方：どの種類にも AI のことばとホログラムの行があり、同じ所（ことば）を言う', () => {
  for (const k of ADAPT_KINDS) {
    assert.ok(ADAPT_SAY[k]?.length >= 3 && ADAPT_SAY[k].every((s) => s.includes(KEY[k])), `AI ${k}：${ADAPT_SAY[k]}`); // 12/10：どの言い方にも 同じ所のことば
    assert.ok(ADAPT_INFO[k]?.includes(KEY[k]), `ホログラム ${k}：${ADAPT_INFO[k]}`);
    const line = changeLine({ type: 'adapt', target: 'L1', tags: { kind: k, watch: true } }, { lineages: [{ id: 'L1', name: 'フワフワムシ' }] });
    assert.ok(line.startsWith('フワフワムシの') && line.includes(KEY[k]), line);
    for (const s of [...ADAPT_SAY[k], ADAPT_INFO[k], line]) { assert.ok(!/[0-9０-９]/.test(s)); assert.ok(fontOK(s), s); }
  }
});

test('見た目の変わり方：ことばどおりに 窓の絵が変わる（いくつもの系統で）', () => {
  let checked = 0;
  const seenKinds = new Set();
  for (const s of stars) for (const L of s.lineages.filter((x) => !x.extinct).slice(0, 8)) {
    const g = withGenes(L.genome), a = drawCreature(g.dna, 0), A = stats(a);
    for (const k of ADAPT_KINDS) {
      if (!adaptRoom(g, k)) continue;
      const g2 = adaptGenome(g, k), b = drawCreature(g2.dna, 0), B = stats(b), d = diff(a, b), win = (x) => 1 + 0.1 * (x.dna.grow || 0); // 窓で描く大きさ（critters.js）
      const msg = `${g.dna.bodyPlan} ${k}`;
      if (k === 'big') { assert.ok(win(g2) > win(g), msg); assert.ok(B.n * win(g2) ** 2 > A.n * win(g) ** 2, `${msg} 窓の大きさ ${A.n}→${B.n}`); }
      else if (k === 'slim') { assert.ok(win(g2) < win(g), msg); assert.ok(B.w <= A.w, `${msg} はば ${A.w}→${B.w}`); }
      else if (k === 'pale') assert.ok(B.l > A.l + 0.02 && B.s < A.s, `${msg} 明るさ ${A.l.toFixed(2)}→${B.l.toFixed(2)}`);
      else if (k === 'bright') assert.ok(B.s > A.s + 0.02, `${msg} あざやか ${A.s.toFixed(2)}→${B.s.toFixed(2)}`);
      else if (k === 'camo') assert.ok(B.s < A.s - 0.02, `${msg} あざやか ${A.s.toFixed(2)}→${B.s.toFixed(2)}`);
      else if (k === 'soot') assert.ok(B.l < A.l - 0.02, `${msg} 明るさ ${A.l.toFixed(2)}→${B.l.toFixed(2)}`); // ルール版18
      else if (k === 'fair') assert.ok(B.l > A.l + 0.02, `${msg} 明るさ ${A.l.toFixed(2)}→${B.l.toFixed(2)}`);
      else assert.ok(d >= ADAPT_SEEN, `${msg} ちがうドット ${d}`);
      checked++; seenKinds.add(k);
    }
  }
  assert.ok(checked >= 40 && seenKinds.size >= 8, `${checked} 回・${[...seenKinds]}`);
});

test('気候の家：壁の色と足した部品が、AI のことば（暑さ・寒さ・雨・かわき）と合う', () => {
  const K = { hot: '暑さ', cold: '寒さ', wet: '雨', dry: 'かわき' };
  for (const seed of ['cul-a', 'cul-b', 'cul-c']) {
    const draw = (clim) => { const civ = { id: 'C1', state: 'alive', techLevel: 2, techs: [{ fn: 'light', mat: 'stone', en: 'fire', lv: 2 }], energy: 'fire', material: 'stone', clim, cultureSeed: seed, born: 0 };
      const cu = makeCulture(seed, { material: 'stone', tech: 2 }), look = civLook(civ, 100); return { img: drawBuilding(randomBuilding(cu, 'w1'), cu, civAdd(look, 'w1')), look }; };
    const mild = draw('mild'), wall = (x) => hsl(rgbOf(x.img.palette[ROLE.MAIN]));
    for (const clim of ['hot', 'cold', 'wet', 'dry']) {
      const x = draw(clim), w = wall(x);
      assert.notEqual(x.look.sig, mild.look.sig, clim);
      assert.ok(RESTYLE_SAY[clim].every((s) => s.includes(K[clim])), `${RESTYLE_SAY[clim]}`);
      if (clim === 'hot') assert.ok(w.l > 0.8, `暑い家は白い壁 ${w.l.toFixed(2)}`);
      if (clim === 'cold') assert.ok(w.l < 0.5, `寒い家は こい色の壁 ${w.l.toFixed(2)}`);
      if (clim === 'dry') assert.ok(w.s > 0.3, `かわいた所は土の壁 ${w.s.toFixed(2)}`);
      assert.ok(diff(mild.img, x.img) >= 4 || Math.abs(w.l - wall(mild).l) > 0.1, `${seed} ${clim}：部品か壁の色が変わる`);
    }
  }
  for (const s of [...Object.values(RESTYLE_SAY).flat(), ...Object.values(PLANT_SAY).flat(), ...Object.values(TOWN_SAY).flat(), ...Object.values(BEHAVE_SAY).flat().map((x) => `アオムシ${x}`)]) { assert.ok(fontOK(s), s); assert.ok(!/[0-9]/.test(s)); }
});

test('草木の変化（plantGrow）は窓の設計図にのる', () => {
  const s = structuredClone(stars[0]), v = view(s), col = v.planet.colony, g = s.planet.regions.find((x) => x.id === col.region);
  const before = landModel(v, s.seed).key;
  g.thorn = 0.72; g.tall = 0.72;
  const after = landModel(view(s), s.seed).key;
  assert.notEqual(after, before);
});

test('AI：窓に出ている変化だけ・2分半に1回まで・宇宙では言わない・ことばに名前', () => {
  let now = 0;
  const said = [], holo = { busy: false, talk: (t, l) => said.push(l[0]), timeline() {} }, ai = makeAssistant(holo, () => now);
  const E = [{ t: 0, type: 'planet', target: 'p0', tags: {} }], v = () => ({ tick: now / 1000, era: 'life', lineages: [{ id: 'L1', name: 'ツノカラムシ' }], civs: [], history: [E[0]], events: E.slice(-20) });
  ai.tick(v());
  now += 5000; E.push({ t: 5, type: 'adapt', target: 'L1', tags: { kind: 'shell', watch: false } }); ai.tick(v());
  for (let i = 0; i < 20; i++) { now += 1000; ai.tick(v()); }
  assert.deepEqual(said, [], '窓に出ていない変化は言わない');
  now += 1000; E.push({ t: 30, type: 'adapt', target: 'L1', tags: { kind: 'shell', watch: true } }); ai.tick(v());
  for (let i = 0; i < 20; i++) { now += 1000; ai.tick(v()); }
  assert.deepEqual(said, ['ツノカラムシの せなかに 殻が できてきたね']);
  now += 1000; E.push({ t: 60, type: 'adapt', target: 'L1', tags: { kind: 'horns', watch: true } }); ai.tick(v());
  for (let i = 0; i < 60; i++) { now += 1000; ai.tick(v()); }
  assert.equal(said.length, 1, '2分半あける（言えなかった話は1分半まで待って すてる）');
  now += CHANGE_GAP; E.push({ t: 300, type: 'plantGrow', target: 'p0', tags: { kind: 'tall', watch: true } }); ai.tick(v(), false, false);
  for (let i = 0; i < 10; i++) { now += 1000; ai.tick(v(), false, false); }
  assert.equal(said.length, 1, '宇宙では言わない');
  E.push({ t: 400, type: 'plantGrow', target: 'p0', tags: { kind: 'tall', watch: true } }); ai.tick(v());
  for (let i = 0; i < 12; i++) { now += 1000; ai.tick(v()); }
  assert.deepEqual(said.at(-1), PLANT_SAY.tall[0]);
});
