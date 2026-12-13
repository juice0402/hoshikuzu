// 12/13 その2：浮く家の遺跡にも 足もとの草（land/town.js の overgrown・岩の台の上だけ・機械で浮く家はそのまま）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCulture, randomBuilding, drawBuilding } from '../src/art/building.js';
import { B_ROLE } from '../src/art/building-materials.js';
import { overgrown, MOSS_ROLES } from '../src/view/land/town.js';

const memo = (k, f) => f();
const earthRow = (img) => { // 土の色がいちばん広い行（台）
  let deck = -1, dw = 0;
  img.pixels.forEach((row, y) => { const w = row.filter(Boolean).length, e = row.filter((q) => q === B_ROLE.EARTH || q === B_ROLE.EARTH_D).length; if (w && e >= w * 0.6 && w > dw) { deck = y; dw = w; } });
  return deck;
};

test('浮く家の遺跡：岩の台の上に草・台の下の空には草を盛らない', () => {
  let rock = 0, device = 0;
  for (let s = 0; s < 40; s++) {
    const cu = makeCulture(`rg-${s}`, { material: ['stone', 'wood', 'clay', 'shell'][s % 4], floatTech: true, hands: true, habitat: 'sky', tech: 3 });
    const d = randomBuilding(cu, `w${s}`, { foundation: 'floating' });
    if (d.foundation !== 'floating') continue;
    const img = drawBuilding(d, cu), o = overgrown(`rg${s}`, img, 0.75, memo), moss = (y) => o.pixels[y].filter((q) => MOSS_ROLES.includes(q)).length;
    const deck = earthRow(img);
    if (cu.floatStyle === 'device') {
      device++;
      continue;
    }
    rock++;
    assert.ok(deck > 0, `${s}：台がある`);
    assert.ok(moss(deck - 1) + moss(deck - 2) >= 3, `${s}：家の足もとに草`);
    for (let y = deck + 1; y < 64; y++) for (let x = 0; x < 64; x++) if (!img.pixels[y][x]) assert.ok(!MOSS_ROLES.includes(o.pixels[y][x]), `${s}：台の下の空に草 (${x},${y})`);
  }
  assert.ok(rock >= 5, `岩の台の家を ためせた：${rock}・機械 ${device}`);
});
