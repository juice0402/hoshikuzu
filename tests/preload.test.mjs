// index.html の modulepreload が、起動で読むモジュールとずれていないか（ずれたら node tools/preload.mjs）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { preloadBlock } from '../tools/preload.mjs';

test('modulepreload の一覧が import とそろっている', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes(preloadBlock()), 'index.html の modulepreload が古い：node tools/preload.mjs を走らせる');
});
test('デバッグは起動で読まない', () => {
  assert.ok(!preloadBlock().includes('src/debug/'));
});
