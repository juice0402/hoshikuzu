// 12/10 のこりの気になる所（AIのことば）：
//   ・時代のことばの20秒以内の2回めを すてていた → 待って、まだ変わっていたら言う（行ってもどった時は言わない）
//   ・くだけたあと宇宙にいる間に「命が うまれたよ」と言っていた → 窓を見ていない間は時代のことばを言わない
//   ・留守のあいだに危機が山場になっても、おかえりで言わなかった
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeAssistant, welcomeLines, snapOf, ERA_GAP, fontOK } from '../src/view/assistant.js';

const mk = () => {
  let now = 0; const said = [];
  const holo = { busy: false, talk: (title, lines) => said.push(lines[0]), timeline() {} };
  const ai = makeAssistant(holo, () => now);
  return { ai, said, go: (ms) => { now += ms; }, at: () => now };
};
const V = (era) => ({ tick: 0, era, lineages: era === 'planet' ? [] : [{}], civs: [], history: [{ type: 'planet', t: 0 }] });

test('AIの時代のことば：20秒以内の2回めは待ってから言う・行ってもどった時は言わない', () => {
  const { ai, said, go } = mk();
  ai.tick(V('planet')); go(1000); ai.tick(V('planet'));
  ai.tick(V('life')); go(4000); ai.tick(V('life'));
  assert.deepEqual(said, ['命が うまれたよ']);
  go(5000); ai.tick(V('civ')); go(4000); ai.tick(V('civ'));
  assert.equal(said.length, 1, '20秒たつまでは待つ');
  for (let i = 0; i < 30; i++) { go(1000); ai.tick(V('civ')); }
  assert.deepEqual(said, ['命が うまれたよ', '町が できたよ'], '待ったあとに言う');
  // 町が消えてすぐもどった（20秒の間）→ 何も言わない
  go(1000); ai.tick(V('life')); go(1000); ai.tick(V('civ'));
  for (let i = 0; i < 40; i++) { go(1000); ai.tick(V('civ')); }
  assert.equal(said.length, 2, '行ってもどった時は言わない');
  assert.ok(ERA_GAP >= 20e3);
});

test('AIの時代のことば：宇宙にいる間（窓を見ていない）は言わない・降りてからも あとで言わない', () => {
  const { ai, said, go } = mk();
  ai.tick(V('planet'), false, false); go(30e3);
  ai.tick(V('life'), false, false); for (let i = 0; i < 30; i++) { go(1000); ai.tick(V('life'), false, false); }
  assert.deepEqual(said, [], '宇宙では「命が うまれたよ」と言わない');
  for (let i = 0; i < 30; i++) { go(1000); ai.tick(V('life'), false, true); }
  assert.deepEqual(said, [], '降りたあとも、宇宙で変わった時代のことは言わない');
});

test('おかえり：留守のあいだに危機の山場になったら言う（数字なし・フォントにある字）', () => {
  const base = { tick: 0, lineages: [{}], civs: [{ state: 'alive' }], history: [{ type: 'planet', t: 0 }] };
  const a = snapOf({ ...base, crisis: { kind: 'sun', stage: 'omen' } }), b = snapOf({ ...base, crisis: { kind: 'sun', stage: 'peak' } });
  const w = welcomeLines(a, b, 30 * 60e3);
  assert.ok(w.includes('いよいよ せまってきたよ'), w.join('/'));
  const c = snapOf(base), w2 = welcomeLines(c, b, 30 * 60e3);
  assert.ok(w2[0] && w2.includes('いよいよ せまってきたよ') && w2.length <= 3, w2.join('/'));
  assert.ok(!welcomeLines(b, b, 30 * 60e3).includes('いよいよ せまってきたよ'), '前から山場なら言わない');
  for (const l of [...w, ...w2]) { assert.ok(!/[0-9０-９]/.test(l)); assert.ok(fontOK(l), l); }
});
