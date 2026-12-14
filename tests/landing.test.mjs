// 12/15 しょーくん：降り立つ時だけの ゆれ・砂あらし（ざっ・ざざっ）→ フォーンと世界が点く・鉢植えが ゆれる。連打で 降りるを押さない
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LAND, landFx, leafSway } from '../src/view/landing.js';
import { SE } from '../src/audio/se.js';

test('ざっ・ざざっ・フォーン の順（砂あらし3回のあと 暗さと光が消える）', () => {
  const at = (a) => landFx(a, true);
  assert.ok(at(20).noise > 0.7 && at(20).jy === 2, 'ざっ：強い砂あらしと 下へ2ドット');
  assert.ok(at(200).noise < 0.3);
  assert.ok(at(LAND.zap2 + 30).noise > 0.5, 'ざざっ 1');
  assert.ok(at(LAND.zap3 + 30).noise > 0.5, 'ざざっ 2');
  assert.ok(at(LAND.on + 300).bloom > 0, 'フォーン：光がひろがる');
  const end = at(LAND.on + LAND.onMs + 10);
  assert.ok(end.dim < 0.01 && end.noise === 0 && end.bloom < 0.01);
  assert.equal(at(LAND.end + 1).active, false);
  assert.ok(at(-300).dim > 0.3, '2回めからは 着地の前は窓が暗い');
  assert.equal(landFx(-300, false).dim, 0);
  for (let a = 0; a < LAND.end; a += 7) { const o = at(a); assert.ok(Number.isInteger(o.jx) && Number.isInteger(o.jy) && Math.abs(o.jx) <= 2 && Math.abs(o.jy) <= 2); }
});

test('鉢植えの葉は 上ほど大きく ゆれて おさまる（整数ドット・土の所は ゆれない）', () => {
  let max = 0;
  for (let a = 0; a <= LAND.swayMs; a += 13) for (let j = 0; j < 20; j++) { const d = leafSway(a, j, 20); assert.ok(Number.isInteger(d)); max = Math.max(max, Math.abs(d)); }
  assert.ok(max >= 2 && max <= 3);
  for (let a = 0; a <= LAND.swayMs; a += 13) assert.equal(leafSway(a, 19, 20), 0);
  assert.equal(leafSway(LAND.swayMs + 1, 0, 20), 0);
});

test('音と 連打の守り（集めるは いちばん下のまま・押した直後は 降りるを受けつけない）', async () => {
  assert.equal(typeof SE.landing, 'function');
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /if \(k === 'down' && performance\.now\(\) - lastGatherAt < DOWN_CALM\) return;/);
  assert.match(main, /want\.push\(\['gather', i\+\+, 1\]\);[^\n]*\n\s*if \(v\.planet\) want\.push\(\['down', i\+\+, 1\]\);/);
  assert.match(main, /sound\.cue\('landing'\)/);
});
