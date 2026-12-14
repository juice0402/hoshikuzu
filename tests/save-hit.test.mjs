// 12/14 Codex の報告（art-irai#843）の 2 と 3：こわれたセーブで止まらない・ボタンの押せる高さ
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createUniverse, step } from '../src/sim/world.js';
import { usableUniverse } from '../src/sim/save-check.js';
import { grow } from '../src/debug/scenes.js';
import { roomLayout, dockPitch } from '../src/view/room.js';

const hash = (s) => createHash('sha256').update(JSON.stringify(s)).digest('hex');

test('こわれたセーブは使わない（形が足りない・数がこわれている）', () => {
  for (const u of [null, {}, { schemaVersion: 1 }, { schemaVersion: 2, seed: 'a', tick: 0, stardust: 0 },
    { ...createUniverse('a'), lineages: undefined }, { ...createUniverse('a'), tick: 'x' }, { ...createUniverse('a'), seed: 5 },
    { ...createUniverse('a'), queue: 3 }]) assert.equal(usableUniverse(u), false, JSON.stringify(u)?.slice(0, 60));
});

test('ふつうのセーブは使う・しらべてもセーブと結果は変わらない', () => {
  assert.equal(usableUniverse(createUniverse('fresh')), true);
  const a = grow('check-a', { gather: 300, form: 'rock', ticks: 3000 });
  const b = JSON.parse(JSON.stringify(a)), before = hash(a);
  assert.equal(usableUniverse(a), true);
  assert.equal(hash(a), before, 'しらべてもセーブは変わらない');
  for (let i = 0; i < 40; i++) { step(a); step(b); }
  assert.equal(hash(a), hash(b), 'しらべたあとも同じ結果');
});

test('ボタンの行の間（押せる高さ）：となりと重ならず、窓の下に5行おさまり、44px まで', () => {
  for (const [w, h, dpr] of [[390, 844, 3], [360, 640, 2], [375, 667, 2], [412, 915, 2.6], [768, 1024, 2], [1024, 768, 2]]) {
    const L = roomLayout({ cssW: w, cssH: h, dpr }), ui = L.ui;
    const winB = (L.oy + (L.win.y0 + L.win.h + 3) * L.scale) / dpr, space = h - winB - ui.dockB;
    const p = dockPitch({ space, rowh: ui.rowh, gap: ui.gap });
    assert.ok(p >= ui.rowh + ui.gap, `${w}×${h}：前より せまくならない`);
    assert.ok(p <= Math.max(44, ui.rowh + ui.gap), `${w}×${h}：44px まで`);
    if (ui.rowh + 4 * (ui.rowh + ui.gap) <= space) assert.ok(ui.rowh + 4 * p <= space, `${w}×${h}：5行が窓の下に入る`);
  }
  assert.equal(dockPitch({ space: 226, rowh: 28, gap: 2 }), 44); // スマホ縦 390×844
  assert.equal(dockPitch({ space: 10, rowh: 28, gap: 2 }), 30); // 場所がなくても 前と同じ
});
