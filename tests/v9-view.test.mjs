// ルール版9 の窓（12/9 夜）：時代ごとのボタン（12/10 ルール版12：親の階層）・押した手ごたえ・コロニーのAI（話す回数の上限・年表）・海の底の窓・しくみの約束の既定値
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { windowButtons, makeMenu, GROUP_KEYS } from '../src/view/buttons.js';
import { makeAssistant, welcomeLines, connectLine, eraLine, timeline, snapOf, ACTN, TALK_KANJI } from '../src/view/assistant.js';
import { eraOf, marksOf, fatigueOf, causeOf, colonyOf, setContractDebug, costsOf, NEW_ACTS } from '../src/view/land/life.js';
import { seaFloorSteps } from '../src/view/land/sea.js';
import { drawTouch } from '../src/view/land/touch.js';
import { K } from '../src/view/land/terrain.js';
import { INFO_KANJI } from '../src/view/creature-info.js';
import { grow } from '../src/debug/scenes.js';
import { view } from '../src/sim/world.js';
import { drawWindow } from '../src/view/scene.js';

const OLD = { warm: 25, cool: 25, rain: 30, mutate: 35 }, ALL = { ...OLD, ...NEW_ACTS };
const opt = (era, costs, open = null) => ({ era, costs, open, can: () => true, charge: () => 1 });
const keys = (b) => b.map(([k, row]) => `${k}@${row}`).join(' ');

test('ボタン（ルール版12）：親の階層 大気・生命・文明・開くと もどる＋中の3つ・しくみに無い操作は出さない', () => {
  const v = { lineages: [{}], costs: ALL };
  assert.equal(keys(windowButtons(v, opt('planet', ALL))), 'atmos@0', '惑星の時代は 大気だけ');
  assert.equal(keys(windowButtons(v, opt('life', ALL))), 'atmos@0 life@1', '命の時代は 大気・生命');
  assert.equal(keys(windowButtons({ ...v, wise: true }, opt('life', ALL))), 'atmos@0 life@1 civ@2', 'かしこい命がいれば 町の前でも 文明');
  assert.equal(keys(windowButtons({ ...v, wise: true }, opt('life', ALL, 'civ'))), 'close@0 wisdom@1', '町の前の 文明は 知恵だけ');
  assert.equal(keys(windowButtons(v, opt('civ', ALL))), 'atmos@0 life@1 civ@2', '文明の時代は 3つとも');
  assert.equal(keys(windowButtons(v, opt('civ', ALL, 'life'))), 'close@0 nurture@1 mutate@2 spread@3', '文明の時代も 生命が使える');
  assert.equal(keys(windowButtons(v, opt('civ', ALL, 'atmos'))), 'close@0 warm@1 cool@2 rain@3', '開くと ほかの親はよけて いちばん下が もどる');
  assert.equal(keys(windowButtons(v, opt('civ', ALL, 'civ'))), 'close@0 wisdom@1 prosper@2 explore@3');
  assert.equal(keys(windowButtons(v, opt('planet', ALL, 'life'))), 'atmos@0', '出ていない親が開いていても 親にもどる');
  assert.equal(keys(windowButtons(v, opt('civ', OLD))), 'atmos@0 life@1', '今のしくみ（育む などが無い）は 生命＝ゆらぎだけ');
  assert.equal(keys(windowButtons(v, opt('civ', OLD, 'life'))), 'close@0 mutate@1');
  assert.equal(keys(windowButtons({ lineages: [], costs: OLD }, opt('life', OLD))), 'atmos@0', '命がいない時は 生命を出さない');
  for (const era of ['planet', 'life', 'civ']) for (const g of [null, ...GROUP_KEYS]) assert.ok(windowButtons({ ...v, wise: true }, opt(era, ALL, g)).length <= 4, '多くて4行');
});

test('親の開け閉め：押すと開く・同じ親で閉じる・ほかの親で入れかわる・さわらずに少したつと閉じる・押すとのびる', () => {
  const m = makeMenu(7000);
  assert.equal(m.openNow(0), null);
  m.toggle('life', 1000); assert.equal(m.openNow(2000), 'life');
  m.toggle('life', 3000); assert.equal(m.openNow(3001), null);
  m.toggle('atmos', 4000); m.toggle('civ', 4500); assert.equal(m.openNow(5000), 'civ');
  m.set(null, 6000); assert.equal(m.openNow(6001), null, 'もどる');
  m.toggle('life', 10000); m.touch(15000); assert.equal(m.openNow(21000), 'life', '押すとのびる'); assert.equal(m.openNow(22500), null, '7秒で閉じる');
});

test('しくみの約束の既定値（ルール版9 が無い時）', () => {
  setContractDebug({});
  assert.equal(eraOf({ lineages: [], civs: [] }), 'planet'); assert.equal(eraOf({ lineages: [{}], civs: [] }), 'life'); assert.equal(eraOf({ lineages: [{}], civs: [{ state: 'alive' }] }), 'civ');
  assert.equal(eraOf({ era: 'civ', lineages: [] }), 'civ');
  assert.deepEqual(marksOf({ tick: 5 }), []); assert.equal(marksOf({ tick: 5, marks: [{ act: 'nurture', until: 4 }, { act: 'spread', until: 9 }] }).length, 1, '終わったしるしは出さない');
  assert.equal(fatigueOf({}, 'nurture'), 0); assert.equal(fatigueOf({ fatigue: { nurture: 0.7 } }, 'nurture'), 0.7);
  assert.equal(causeOf({ type: 'civ' }), null); assert.deepEqual(causeOf({ cause: { act: 'wisdom', tick: 3 } }), { act: 'wisdom', tick: 3 });
  assert.deepEqual(colonyOf({ planet: {} }), { under: false });
  assert.equal(costsOf({ costs: OLD }).nurture, undefined);
  setContractDebug({ under: 'deep', acts: '1', era: 'life' });
  assert.equal(colonyOf({ planet: {} }).under, 'deep'); assert.equal(costsOf({ costs: OLD }).nurture, 30); assert.equal(eraOf({ lineages: [] }), 'life');
  setContractDebug({});
});

test('AI：つながりは90秒に1回まで・同じ話は5分あける・開いた時と早回しの間は話さない', () => {
  let now = 0;
  const said = [], holo = { busy: false, talk: (title, lines) => said.push(lines[0]), timeline() {} };
  const ai = makeAssistant(holo, () => now);
  const hist = [{ type: 'planet', t: 0 }];
  const v = () => ({ tick: now / 1000, lineages: [{}], civs: [], history: hist.slice() });
  ai.tick(v());
  for (let i = 0; i < 120; i++) { // 10分のあいだ、5秒ごとに きっかけのあるできごと
    now += 5000;
    hist.push({ type: i % 2 ? 'speciation' : 'civ', t: now / 1000, cause: { act: i % 3 ? 'nurture' : 'wisdom', tick: 1 } });
    ai.tick(v());
  }
  assert.ok(said.length >= 3 && said.length <= 7, `10分で ${said.length} 回`);
  assert.ok(said.every((s) => /の (ききめが でてき|あとで)/.test(s)));
  const before = said.length;
  for (let i = 0; i < 30; i++) { now += 5000; hist.push({ type: 'civ', t: 0, cause: { act: 'prosper', tick: 1 } }); ai.tick(v(), true); }
  assert.equal(said.length, before, '早回しの間は話さない');
  holo.busy = true; now += 200e3; hist.push({ type: 'tech', t: 0, cause: { act: 'explore', tick: 1 } }); ai.tick(v());
  assert.equal(said.length, before, '生き物や年表を見ている間は待つ');
});

test('AIのことば：短く・数字なし・フォントにある漢字だけ（おかえり・つながり・時代・年表・ボタン）', () => {
  const py = readFileSync(new URL('../tools/font_subset.py', import.meta.url), 'utf8'), strOf = (k) => (py.match(new RegExp(`^${k} = '([^']*)'`, 'm')) || [])[1] || '';
  assert.equal(strOf('TALK'), TALK_KANJI, 'tools/font_subset.py の TALK と同じ');
  const font = new Set(strOf('KANJI') + strOf('SHARE') + INFO_KANJI + TALK_KANJI);
  const a = { lin: 0, civ: 0, ext: 0, tech: 0 }, b = { lin: 5, civ: 2, ext: 1, tech: 2 };
  const w = welcomeLines(a, b, 25 * 60e3);
  assert.ok(w.length >= 1 && w.length <= 3);
  const v = view(grow('v6-2', { gather: 300, form: 'rock', ticks: 16000 })), tl = timeline(v);
  assert.ok(tl.length >= 2 && tl.length <= 14 && tl[0].text === '星が うまれた', '年表は星の誕生から');
  const lines = [...w, ...welcomeLines(b, a, 1000), ...['speciation', 'civ', 'tech', 'extinct', 'climate', 'oxygen', 'war'].map((type) => connectLine({ type, cause: { act: 'nurture' } })),
    eraLine('planet', 'life'), eraLine('life', 'civ'), eraLine('civ', 'life'), eraLine('life', 'planet'), ...tl.map((x) => `${x.when} ${x.text}`), ...Object.values(ACTN), 'しずかな じかんだったよ', '星の あゆみ'];
  for (const s of lines) {
    assert.ok(!/[0-9０-９]/.test(s), `数字なし：${s}`);
    assert.ok(s.length <= 30, `短く：${s}`);
    for (const ch of s) if (/[一-鿿]/.test(ch)) assert.ok(font.has(ch), `${ch}（${s}）`);
  }
  assert.ok(snapOf(v).lin > 0);
});

test('押した手ごたえ：同じ操作を続けた時（つかれ）は弱い', () => {
  const W = 60, H = 60, vm = new Uint8Array(W * H).fill(K.GROUND), L = { day: 1, amb: [1, 1, 1], key: [1, 1, 1] };
  const diff = (fat) => {
    const b = { W, H, d: new Uint8ClampedArray(W * H * 4).fill(60) }, info = { W, H, HZ: 20, L, t: 3, lights: [], towns: [{ x: 20, top: 30, w: 12 }] };
    drawTouch(b, vm, info, { nurture: 1000, spread: 1000, wisdom: 1000 }, { fatigue: { nurture: fat, spread: fat, wisdom: fat } }, 3000);
    let n = 0; for (let i = 0; i < b.d.length; i += 4) if (b.d[i] !== 60) n++;
    return n + info.lights.length;
  };
  assert.ok(diff(0) > diff(1) * 1.5, `${diff(0)} > ${diff(1)}`);
});

test('海の底の窓：上は水・下は砂と岩の底・そのまま描ける（?under の確かめ）', () => {
  const s = grow('v6i-1', { gather: 300, form: 'ice', ticks: 16000 }), v = view(s);
  setContractDebug({ under: '1' });
  const b = { W: 120, H: 140, d: new Uint8ClampedArray(120 * 140 * 4) };
  let info = null;
  for (let k = 0; k < 6; k++) info = drawWindow(b, v, 100 + k / 30, s.seed, { now: 1.7e12 + k * 33, phase: 0.4 });
  assert.equal(info.sea, true); assert.equal(info.model.where.id, 'r3', '窓の場所は浅い海');
  const it = seaFloorSteps(info.model, 134, 140); let r; do r = it.next(); while (!r.done);
  const g = r.value;
  assert.equal(g.mask[2 * g.W + 5], K.SKY, '上は水（空と同じ扱い）'); assert.equal(g.mask[(g.H - 3) * g.W + 5], K.GROUND, '下は海の底');
  setContractDebug({});
});

test('AIのおかえり：生き物や年表を見ている間は待ち、閉じてから言う（長く待ったら言わない）', () => {
  let now = 0;
  const said = [], holo = { busy: true, talk: (title) => said.push(title), timeline() {} };
  const ai = makeAssistant(holo, () => now);
  const v = { tick: 0, lineages: [{}], civs: [], history: [{ type: 'planet', t: 0 }] }, snap = snapOf(v);
  ai.tick(v);
  ai.welcome(snap, v, 3 * 3600e3);
  assert.deepEqual(said, [], '見ている間は言わない');
  now += 5000; ai.tick(v); assert.deepEqual(said, []);
  holo.busy = false; now += 1000; ai.tick(v);
  assert.deepEqual(said, ['おかえり'], '閉じたら おかえり');
  holo.busy = true; ai.welcome(snap, v, 3 * 3600e3); now += 61e3; holo.busy = false; ai.tick(v);
  assert.deepEqual(said, ['おかえり'], '1分より長く待ったら言わない');
});
