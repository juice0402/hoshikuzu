// 12/15（Codex の助言 U2・art-irai#849・しょーくんがえらんだ）：はじめの集めるは 1/4・2/4・3/4 で 雲・線・音が1段ずつ強く
//   ことば・数字・ボタンは足さない（見た目と音だけ・しくみは同じ）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gatherStepOf } from '../src/view/ui.js';
import { SE } from '../src/audio/se.js';
import { COEF } from '../src/sim/params.js';

test('段は 60回なら 15・30・45回で上がる（星があれば 0）', () => {
  const at = COEF.formAt, k = (n) => gatherStepOf(null, n, at);
  assert.equal(at, 60);
  assert.deepEqual([0, 14, 15, 29, 30, 44, 45, 59, 60, 200].map(k), [0, 0, 1, 1, 2, 2, 3, 3, 3, 3]);
  assert.equal(gatherStepOf({}, 45, at), 0);
});

test('段の音・線の光・雲のふくらみがある（文字は足さない）', async () => {
  for (const n of ['gstep1', 'gstep2', 'gstep3']) assert.equal(typeof SE[n], 'function', n);
  const html = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.match(html, /\.pb\.step \.rule::before \{ animation: stepFlash/);
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /function gatherStep\(\)/);
  assert.match(main, /swell: v\.planet \? 0 : gatherSwell\(\)/);
  const space = await readFile(new URL('../src/view/space.js', import.meta.url), 'utf8');
  assert.match(space, /function drawDust\(b, sp, g, t, collapse, tint, swell = 0\)/);
});
