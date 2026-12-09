// 12/9 夕 遊んで見つけた窓の不具合（ブラウザで遊んだ確かめは Playwright・ここは node で確かめられる所だけ）
//   ・しくみの history は 80 件で長さが止まる（町のある星はいつも 80）→ AI のつながり・危機の声・知らせが出なくなっていた
//   ・おかえり：main.js は窓の view を渡す → 命・町の数が読めず、留守のあいだに危機が始まると止まっていた
//   ・年表：きっかけ（押した操作）のある節目に、その操作の絵と色
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeAssistant, snapOf, histMark, freshSince, timeline, fontOK } from '../src/view/assistant.js';
import { ACT_COL } from '../src/view/land/touch.js';

// しくみと同じ残し方（events.js の KEEP_MAJOR：いちばん最初は残して、古い物から消す）
const KEEP = 80;
const pushMajor = (H, ev) => { H.push(ev); if (H.length > KEEP) H.splice(1, H.length - KEEP); };

test('新しいできごとの見分け：80件で長さが止まっても、最後に見たできごとのあとを新しいとする', () => {
  const H = [{ t: 0, type: 'planet', target: 'p0' }];
  for (let i = 1; i < 120; i++) pushMajor(H, { t: i * 10, type: 'civ', target: `c${i}` });
  assert.equal(H.length, KEEP);
  const m = histMark(H);
  assert.deepEqual(freshSince(H, m), [], '何もない時は空');
  pushMajor(H, { t: 2000, type: 'tech', target: 'c3' }); pushMajor(H, { t: 2000, type: 'war', target: 'c4' });
  assert.equal(H.length, KEEP, '長さは同じ');
  assert.deepEqual(freshSince(H, m).map((e) => e.type), ['tech', 'war']);
  assert.deepEqual(freshSince(H, histMark(H)), []);
  // view はできごとを写しなおす（同じ物ではない）→ 中身でくらべる
  const copy = H.map((e) => ({ ...e, text: 'x' }));
  assert.deepEqual(freshSince(copy, m).map((e) => e.type), ['tech', 'war']);
});

test('AI：history が 80 件でも、きっかけのあるできごと・危機の声を言う', () => {
  let now = 0;
  const said = [], holo = { busy: false, talk: (title, lines) => said.push(lines.join('/')), timeline() {} };
  const ai = makeAssistant(holo, () => now);
  const H = [{ t: 0, type: 'planet', target: 'p0' }];
  for (let i = 1; i < 100; i++) pushMajor(H, { t: i, type: 'ruin', target: `c${i}` });
  const v = () => ({ tick: 5000, lineages: [{}], civs: [{ state: 'alive' }], history: H.map((e) => ({ ...e })) });
  ai.tick(v()); now += 1000;
  pushMajor(H, { t: 4000, type: 'civ', target: 'c200', cause: { act: 'wisdom', tick: 3990 } }); ai.tick(v());
  assert.equal(said.length, 1, 'つながり'); assert.ok(said[0].startsWith('知恵の ききめが でてきて'));
  now += 5000; pushMajor(H, { t: 4100, type: 'crisis', target: 'p0', tags: { kind: 'hot', stage: 'peak' } }); ai.tick(v());
  assert.equal(said.length, 2, '危機の山場'); assert.ok(said[1].includes('いよいよ'));
});

test('おかえり：窓の view を渡しても、ふえた命と町を言う・留守のあいだに危機が始まっても止まらない', () => {
  const said = [], holo = { busy: false, talk: (title, lines) => said.push(lines), timeline() {} };
  const ai = makeAssistant(holo, () => 0);
  const H = [{ t: 0, type: 'planet', target: 'p0' }];
  const v0 = { tick: 100, cycle: 0, lineages: [{}, {}], civs: [], history: H.slice(), crisis: null };
  const a = snapOf(v0);
  const v1 = { tick: 900, cycle: 0, lineages: [{}, {}, {}], civs: [{ state: 'alive' }], history: [...H, { t: 500, type: 'civ', target: 'c1' }], crisis: { kind: 'hot', stage: 'omen', progress: 0.1, signs: {} } };
  assert.doesNotThrow(() => ai.welcome(a, v1, 30 * 60e3));
  const lines = said[0];
  assert.ok(lines.includes('星が どんどん 暑く なってるね'), lines.join('/'));
  assert.ok(lines.includes('あたらしい 命が ふえたよ') || lines.includes('町が できたよ'), lines.join('/'));
  assert.ok(lines.length <= 3);
  // 80件で古い「防いだ」が消えても、留守のあいだの 防いだ を数える
  const H2 = [{ t: 0, type: 'planet', target: 'p0' }, { t: 5, type: 'avert', target: 'p0' }];
  for (let i = 1; i < 90; i++) pushMajor(H2, { t: 10 + i, type: 'ruin', target: `c${i}` });
  const b0 = { tick: 200, lineages: [{}], civs: [{ state: 'alive' }], history: H2.slice() }, s0 = snapOf(b0);
  for (let i = 0; i < 5; i++) pushMajor(H2, { t: 300 + i, type: 'ruin', target: `d${i}` });
  pushMajor(H2, { t: 400, type: 'avert', target: 'p0' });
  ai.welcome(s0, { ...b0, tick: 500, history: H2.slice() }, 20 * 60e3);
  assert.ok(said[1].includes('あぶない ときを、町の 知恵で のりこえたよ'), said[1].join('/'));
});

test('年表：きっかけのある節目は、その操作の絵と色（数字なし）', () => {
  const m = (type, tick, tags = {}, cause = null) => ({ type, tick, cycle: 0, tags, ...(cause ? { cause } : {}) });
  const v = { tick: 1000, cycle: 0, history: [], milestones: [m('planet', 0), m('life', 50), m('land', 300, {}, { act: 'nurture', tick: 280 }), m('civ', 700, {}, { act: 'wisdom', tick: 650 })] };
  const tl = timeline(v);
  const land = tl.find((x) => x.text.includes('陸')), civ = tl.find((x) => x.text.includes('町'));
  assert.equal(land.act, 'nurture'); assert.equal(land.col, ACT_COL.nurture.join(','));
  assert.equal(civ.act, 'wisdom');
  assert.equal(tl[0].act, undefined, 'きっかけのない行はそのまま');
  for (const x of tl) assert.ok(fontOK(`${x.when}${x.text}`) && !/[0-9０-９]/.test(`${x.when}${x.text}`));
});

test('AI：歴史に残らない小さなできごと（ゆらぎ の枝分かれ）も、つながりを言う', () => {
  let now = 0;
  const said = [], holo = { busy: false, talk: (title, lines) => said.push(lines.join('/')), timeline() {} };
  const ai = makeAssistant(holo, () => now);
  const H = [{ t: 0, type: 'planet', target: 'p0', major: true }], E = [];
  for (let i = 0; i < 20; i++) E.push({ t: i, type: 'extinct', target: `L${i}`, major: false });
  const v = () => ({ tick: 3000, lineages: [{}], civs: [], history: H.map((e) => ({ ...e })), events: E.slice(-20).map((e) => ({ ...e })) });
  ai.tick(v()); now += 1000;
  E.push({ t: 2990, type: 'speciation', target: 'L99', major: false }); ai.tick(v());
  assert.equal(said.length, 0, 'きっかけのない枝分かれは言わない');
  now += 1000; E.push({ t: 2995, type: 'speciation', target: 'L100', major: false, cause: { act: 'mutate', tick: 2980 } }); ai.tick(v());
  assert.equal(said.length, 1); assert.equal(said[0], 'ゆらぎの ききめが でてきて、あたらしい 命が うまれたよ');
  now += 1000; ai.tick(v());
  assert.equal(said.length, 1, '同じできごとは2回言わない');
});

test('共有の絵：数字なし（年・命の数・月の数・できごとのいつ）・生まれかわった星の前の星のできごとは「まえの星」', async () => {
  const { shareFacts, shareHistory, ageText, lifeText, moonText, whenText } = await import('../src/view/share.js');
  const { grow } = await import('../src/debug/scenes.js');
  const { view } = await import('../src/sim/world.js');
  const words = [0, 1000, 5000, 50000, 500000].map(ageText).concat([1, 6, 20].map(lifeText), [2, 3, 5].map(moonText), ['まえの星', '生まれる前', 'むかし', 'すこしまえ', 'さいきん']);
  for (const w of words) { assert.ok(!/[0-9０-９]/.test(w), w); assert.ok(fontOK(w.replace(/ /g, '')), `フォントにある字だけ：${w}`); }
  for (const [seed, form] of [['rare-29', 'mystic'], ['dbg4', 'ice']]) {
    const v = view(grow(seed, { gather: 300, form, ticks: 3000 }));
    const all = [ageText(v.planet.age), ...shareFacts(v, seed), ...shareHistory(v).flatMap((h) => [h.when, h.text])];
    for (const w of all) assert.ok(!/[0-9０-９]/.test(w), `${seed}：${w}`);
  }
  const v = { tick: 10000, planet: { age: 4000 }, history: [
    { t: 100, type: 'collapse', tags: { kind: 'hot' } }, { t: 5000, type: 'reborn', tags: {} }, { t: 5800, type: 'comet', tags: {} },
    { t: 6500, type: 'return', tags: {} }, { t: 9500, type: 'civ', tags: { material: 'stone' } }] };
  assert.deepEqual(shareHistory(v).map((h) => h.when), ['まえの星', 'むかし', 'さいきん']);
  assert.equal(whenText(5800, 6000, 10000), '生まれる前');
});
