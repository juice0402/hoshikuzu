// ルール版9 の窓（12/9 夜）：時代ごとのボタンと空・押した手ごたえ・コロニーのAI（話す回数の上限・年表）・海の底の窓・しくみの約束の既定値
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { windowButtons, makeSky, ERA_ACTS } from '../src/view/buttons.js';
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
const opt = (era, costs, sky = false) => ({ era, costs, sky, can: () => true, charge: () => 1 });
const keys = (b) => b.map(([k, row]) => `${k}@${row}`).join(' ');

test('ボタン：時代ごとに3つ＋空・空を開くと上に3つ・しくみに無い操作は出さない', () => {
  const v = { lineages: [{}], costs: ALL };
  assert.equal(keys(windowButtons(v, opt('planet', ALL))), 'sky@0');
  assert.equal(keys(windowButtons(v, opt('life', ALL))), 'nurture@0 mutate@1 spread@2 sky@3');
  assert.equal(keys(windowButtons(v, opt('civ', ALL))), 'wisdom@0 prosper@1 explore@2 sky@3');
  assert.equal(keys(windowButtons(v, opt('civ', ALL, true))), 'wisdom@0 prosper@1 explore@2 skyBack@3 warm@4 cool@5 rain@6', '空を開くと 空の場所が もどる');
  assert.equal(keys(windowButtons(v, { ...opt('life', ALL, true), rows: 4 })), 'skyBack@0 warm@1 cool@2 rain@3', '入らない時は 時代のボタンがよけて、いちばん下が もどる');
  assert.equal(keys(windowButtons(v, opt('civ', OLD))), 'mutate@0 sky@1', '今のしくみ（育む などが無い）は ゆらぎ＋空');
  assert.equal(keys(windowButtons({ lineages: [], costs: OLD }, opt('life', OLD))), 'sky@0', '命がいない時は ゆらぎを出さない');
  for (const era of Object.keys(ERA_ACTS)) assert.ok(windowButtons(v, opt(era, ALL, true)).length <= 7, '多くて4行＋空の3行');
});

test('空の開け閉め：押すと開く・もう一度で閉じる・さわらずに少したつと閉じる・押すとのびる', () => {
  const s = makeSky(7000);
  assert.equal(s.isOpen(0), false);
  s.toggle(1000); assert.equal(s.isOpen(2000), true);
  s.toggle(3000); assert.equal(s.isOpen(3001), false);
  s.toggle(10000); s.touch(15000); assert.equal(s.isOpen(21000), true, '押すとのびる'); assert.equal(s.isOpen(22500), false, '7秒で閉じる');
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
