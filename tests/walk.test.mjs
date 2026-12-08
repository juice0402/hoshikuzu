// 地上の生き物の歩き（src/view/land/things.js の walk・walkSpan）：地形や順位が変わっても瞬間移動しない
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { walk, walkSpan, edgeOf } from '../src/view/land/things.js';
import { K } from '../src/view/land/terrain.js';

// 1行だけの地形：'#' が地面・'~' が水・'.' が空き
function grid(row, key) {
  const W = row.length, mask = new Uint8Array(W);
  for (let x = 0; x < W; x++) mask[x] = row[x] === '#' ? K.GROUND : row[x] === '~' ? K.WATER : 255;
  return { W, H: 1, HZ: 0, mask, key };
}

test('歩ける所が変わっても、1こまで動くのは少しだけ', () => {
  let t = 100, x = walk('t1:0', 5, 0, 60, 4, t, 0).x;
  for (let i = 0; i < 40; i++) { t += 1 / 60; const w = walk('t1:0', 5, 0, 60, 4, t, 0); assert.ok(Math.abs(w.x - x) <= 4 / 60 + 1e-9); x = w.x; }
  // 地形が変わって、歩ける所がずっと右へ（いまいる所の外）
  const before = x;
  for (let i = 0; i < 600; i++) {
    t += 1 / 60;
    const w = walk('t1:0', 5, 200, 260, 4, t, 0);
    assert.ok(Math.abs(w.x - x) <= (4 * 3) / 60 + 1e-9, '急いでも1こまで少しだけ');
    x = w.x;
  }
  assert.ok(x - before > 110, '歩ける所へ歩いて向かっている');
});

test('長く止まっていた後も、とばない', () => {
  const a = walk('t2:0', 7, 0, 100, 5, 10, 0).x;
  const b = walk('t2:0', 7, 0, 100, 5, 10 + 3600, 0).x;
  assert.ok(Math.abs(b - a) <= 5 * 0.25 + 1e-9);
});

test('水に入る時は、ゆっくりしずむ', () => {
  let t = 50; walk('t3:0', 3, 0, 80, 4, t, 0);
  t += 1 / 60; const w = walk('t3:0', 3, 0, 80, 4, t, 10);
  assert.ok(w.sink > 0 && w.sink < 1);
});

test('いまいる所がつづいていれば、いちばん長い所へ移らない', () => {
  const g = grid('.##########...####################.', 'w1');
  assert.deepEqual(walkSpan(g, 0, [K.GROUND], null, 4), [14, 33]);
  assert.deepEqual(walkSpan(g, 0, [K.GROUND], 3, 4), [1, 10]);
  assert.deepEqual(walkSpan(g, 0, [K.GROUND], 11, 4), [14, 33], 'いまいる所がなくなったら、いちばん長い所');
});

test('窓のはしの先までつづく所では、はしで折り返さずに外へ出ていく（12/9）', () => {
  const run = (id, edge) => {
    let t = 10, w = walk(id, 2, 0, 100, 20, t, 0, edge), far = w.x;
    w.dir = true; w.next = 1e9; // 気まぐれのふりむきは止めて見る
    for (let i = 0; i < 60 * 20 && w.away == null; i++) { t += 1 / 60; w = walk(id, 2, 0, 100, 20, t, 0, edge); far = Math.max(far, w.x); }
    return { w, far };
  };
  const open = run('t4:0', { l: false, r: true, L: -30, R: 130 });
  assert.ok(open.w.away != null && open.far >= 130 - 1e-9, '右の外へ出ていった');
  const closed = run('t5:0', { l: false, r: false, L: -30, R: 130 });
  assert.ok(closed.w.away == null && closed.far <= 100 + 1e-9, 'つづいていない側（水・崖）では折り返す');
});

test('窓のはし：つづく側と、群れのうしろまで出きる所', () => {
  const g = grid('####################~~~~~~~~~~', 'w2');
  const e = edgeOf(g, [0, 19], 7, 10, 3, false);
  assert.equal(e.l, true); assert.equal(e.r, false);
  assert.ok(e.L + 10 + 2 * 10 * 0.85 <= 7, '先頭が L まで出ると、いちばんうしろの子も窓の外');
  assert.deepEqual([edgeOf(g, [3, 9], 7, 10, 1, true).l, edgeOf(g, [3, 9], 7, 10, 1, true).r], [true, true], '空はいつもつづく');
});
