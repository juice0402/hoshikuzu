// アプリのアイコン（tools/icon.mjs → docs/kobo/icon.png）：1024×1024・RGB（透明なし）・道具とファイルがずれていない
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeIconPng, ICON_PATH, SIZE } from '../tools/icon.mjs';

test('アイコンは 1024×1024 の RGB（透明なし）', () => {
  const png = makeIconPng();
  assert.equal(png.readUInt32BE(16), SIZE);
  assert.equal(png.readUInt32BE(20), SIZE);
  assert.equal(SIZE, 1024);
  assert.equal(png[25], 2, 'color type 2＝RGB');
});

test('docs/kobo/icon.png は tools/icon.mjs で作りなおしたものと同じ（手で直さない）', () => {
  assert.ok(makeIconPng().equals(readFileSync(ICON_PATH)), 'node tools/icon.mjs で作りなおす');
});
