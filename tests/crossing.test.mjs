// 12/14 ときどき窓を横切る群れ（src/view/land/crossing.js・見た目だけ）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossPlan, CROSS } from '../src/view/land/crossing.js';

const cands = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

test('同じ時刻なら同じ群れ・候補がいなければ出ない', () => {
  for (let t = 0; t < 2000; t += 7) {
    assert.deepEqual(crossPlan('flock', t, cands, null), crossPlan('flock', t, cands, null));
    assert.equal(crossPlan('herd', t, [], null), null);
  }
});

test('ときどきだけ（いつもは出ていない）・左右どちらからも・数は 4〜8', () => {
  for (const kind of ['flock', 'herd']) {
    let on = 0; const dirs = new Set(), ns = new Set();
    for (let t = 0; t < 20000; t++) { const p = crossPlan(kind, t, cands, null); if (p) { on++; dirs.add(p.dir); ns.add(p.n); assert.ok(p.u >= 0 && p.u < 1); } }
    const share = on / 20000, full = CROSS[kind].dur / CROSS[kind].every;
    assert.ok(share > full * 0.5 && share < full, `${kind} ${share}`);
    assert.equal(dirs.size, 2);
    for (const n of ns) assert.ok(n >= 4 && n <= 8);
  }
});

test('確かめ用の ?cross は いつも出る', () => {
  for (let t = 0; t < 300; t += 3) assert.ok(crossPlan('herd', t, cands, 'herd'));
});
