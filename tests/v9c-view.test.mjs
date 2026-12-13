// 12/9 夕：しょーくんの実機の感想から（テントの光が空に浮いていた・留守から戻ると生き物をさわれなかった）と、その まわりの総点検
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grow, SCENES } from '../src/debug/scenes.js';
import { view } from '../src/sim/world.js';
import { drawWindow } from '../src/view/scene.js';
import { debugThings, pickCreature } from '../src/view/land/things.js';
import { debugLife } from '../src/view/land/critters.js';
import { liteLights } from '../src/view/land/glow.js';

const box = () => ({ W: 134, H: 160, d: new Uint8ClampedArray(134 * 160 * 4) });
const ink = (img, flip = false) => {
  const px = img.pixels, n = px.length; let t = n, b = -1, l = n, r = -1;
  px.forEach((row, y) => row.forEach((c, x) => { if (c) { if (t === n) t = y; b = y; l = Math.min(l, x); r = Math.max(r, x); } }));
  return flip ? { t, b, l: n - 1 - r, r: n - 1 - l } : { t, b, l, r };
};
let T = 1000; // 時刻は テストごとに大きく あける（はじめの こまは quiet）
let last = 0; // frames の さいごの時刻
const frames = (b, v, seed, k, opts = {}) => { let info; T += 20; for (let i = 0; i < k; i++) { last = T + i / 5; info = drawWindow(b, v, last, seed, { now: 1.7e12 + i * 200, phase: 0.4, ...opts }); } return info; }; // 生き物は1秒ほどで あらわれる

test('テントのきっかけの光は、テントの絵の上（四角のてっぺんの空に浮かない）', () => {
  const sc = SCENES.find((x) => x.name === '時代のボタン・文明'), s = grow(sc.seed, sc.opts), v0 = view(s), b = box();
  let list = []; debugThings.onFrame = (l) => { list = l; };
  frames(b, v0, s.seed, 1);
  const cid = list.find((x) => x.kind === 'bd' && x.cid != null && !x.ruin)?.cid;
  assert.ok(cid, '窓に町がある');
  const v = { ...v0, civs: v0.civs.map((c) => (c.id === cid ? { ...c, born: v0.tick, techLevel: 0, techs: [] } : c)), history: [...(v0.history || []), { type: 'civ', target: cid, t: v0.tick, cause: { act: 'wisdom', tick: v0.tick - 5 } }] };
  const info = frames(b, v, s.seed, 6);
  debugThings.onFrame = null;
  const tent = list.find((x) => x.key && x.key.startsWith('tent:'));
  assert.ok(tent, 'できたばかりの町はテント');
  const k = ink(tent.img, tent.flip), fb = info.lights.filter((l) => l[5]);
  assert.ok(fb.length >= 1, 'きっかけの光がある');
  const [x, y] = fb[0];
  assert.ok(x >= tent.sx + k.l && x <= tent.sx + k.r && y >= tent.top + k.t && y <= tent.top + k.b, `光 ${x},${y} がテントの絵 ${tent.sx + k.l}〜${tent.sx + k.r}・${tent.top + k.t}〜${tent.top + k.b} の中`);
});

test('生き物をさわる：どの生き物も、体のまん中をさわると その子（か かさなっている子）がえらばれる', () => {
  for (const name of ['時代のボタン・文明', '時代のボタン・生命']) {
    const sc = SCENES.find((x) => x.name === name), s = grow(sc.seed, sc.opts), v = view(s), b = box();
    let list = []; debugThings.onFrame = (l) => { list = l; };
    frames(b, v, s.seed, 15);
    debugThings.onFrame = null;
    const hits = list.filter((x) => x.lid && (x.fade ?? 1) > 0.5 && x.sx != null);
    assert.ok(hits.length >= 2, `${name}：窓に生き物がいる`);
    for (const h of hits) {
      const k = ink(h.img, h.flip), cx = h.sx + (k.l + k.r) / 2, cy = h.top + (k.t + k.b) / 2, got = pickCreature(cx, cy);
      const over = hits.filter((o) => { const q = ink(o.img, o.flip); return cx >= o.sx + q.l && cx <= o.sx + q.r && cy >= o.top + q.t && cy <= o.top + q.b; }).map((o) => o.wid);
      assert.ok(got && (got.wid === h.wid || over.includes(got.wid)), `${name}：${h.wid} のまん中 → ${got && got.wid}`);
    }
  }
});

test('背に乗る子は、相手の背にすわる（浮かない）', () => {
  const sc = SCENES[45], s = grow(sc.seed, sc.opts), v = view(s), b = box();
  // 12/10 ルール版11・13：場面の星の様子が変わって 乗る子がいなくなった → 窓に描かれた いちばん大きい子の背に、小さい子を（関係だけ仮に）
  { let l0 = []; debugThings.onFrame = (l) => { l0 = l; }; frames(b, v, s.seed, 3); debugThings.onFrame = null;
    const drawn = new Set(l0.filter((x) => x.lid).map((x) => x.lid)), here = v.lineages.filter((l) => drawn.has(l.id) && !['fish', 'plantoid', 'crystal', 'hopper', 'fluff', 'serpent'].includes(l.dna.bodyPlan) && (l.traits.aquatic ?? 0) < 0.6).sort((a, c) => c.traits.size - a.traits.size); // 12/13 ルール版17：歩く子の背に（泳ぐ・根の・はねる子には乗らない）
    const big = here[0], hosted = big && v.lineages.some((l) => l.host === big.id && l.traits.size < 0.45 && l.traits.size < big.traits.size);
    const fit = (l) => l !== big && l.traits.size < Math.min(0.45, big.traits.size), small = big && !hosted && (here.find(fit) || v.lineages.find(fit)); // 窓に描かれている小さい子を先に
    if (small) small.host = big.id; }
  let list = []; debugThings.onFrame = (l) => { list = l; };
  let found = 0;
  T += 20;
  for (let i = 0; i < 40; i++) {
    drawWindow(b, v, T + i / 10, s.seed, { now: 1.7e12 + i * 100, phase: 0.4 });
    for (const r of list.filter((x) => x.wid && x.wid.endsWith(':r'))) {
      const host = list.find((x) => x.wid === r.wid.replace(/:r$/, ':0')); if (!host) continue;
      const rb = r.top + ink(r.img).b, hn = host.img.pixels.length, rk = ink(r.img, r.flip);
      let back = null;
      for (let c = rk.l; c <= rk.r; c++) { const hx = r.sx + c - host.sx; if (hx < 0 || hx >= hn) continue; const col = host.flip ? hn - 1 - hx : hx; for (let y = 0; y < hn; y++) if (host.img.pixels[y][col]) { back = back == null ? host.top + y : Math.min(back, host.top + y); break; } }
      if (back == null) continue;
      found++;
      assert.ok(back - rb - 1 <= 0, `すきま ${back - rb - 1}`);
    }
  }
  debugThings.onFrame = null;
  assert.ok(found > 0, '乗る子がいる場面');
});

test('ほろびた種の最後の1体は一度に3体まで・早回しの こまでは出ない（いない種で窓がうまらない）', () => {
  // 12/10 ルール版13：星の様子が変わったので、窓に4系統より多い場面を さがす
  let list = [], s, v, b, shown = [];
  for (const name of ['時代のボタン・生命', '時代のボタン・文明', 'AIのおかえり', '押した手ごたえ・育む', 'しるしの光（夕方）']) {
    const sc = SCENES.find((x) => x.name === name); if (!sc) continue;
    s = grow(sc.seed, sc.opts); v = view(s); b = box(); debugThings.onFrame = (l) => { list = l; };
    frames(b, v, s.seed, 15);
    shown = [...new Set(list.filter((x) => x.lid).map((x) => x.lid))];
    if (shown.length >= 4) break;
  }
  assert.ok(shown.length >= 4, `窓に4系統より多い（${shown.length}）`);
  const gone = { ...v, lineages: v.lineages.filter((l) => !shown.includes(l.id)) };
  drawWindow(b, gone, last + 0.1, s.seed, { now: 1.7e12 + 3100, phase: 0.4 });
  assert.ok(debugLife.ghosts.size >= 1 && debugLife.ghosts.size <= 3, `最後の1体 ${debugLife.ghosts.size}`);
  frames(b, v, s.seed, 15); // 開きなおし（quiet）
  drawWindow(b, gone, last + 0.1, s.seed, { now: 1.7e12 + 3100, phase: 0.4, fast: true });
  assert.equal(debugLife.ghosts.size, 0, '早回しの こまでは出ない');
  debugThings.onFrame = null;
});

test('軽い時（lite）の光：押したことの光（6つめが 1）は残す・ぜんぶで12まで', () => {
  const amb = Array.from({ length: 40 }, (_, i) => [i, 0, '1,1,1', 2, 0.3]), fb = Array.from({ length: 9 }, (_, i) => [i, 9, '2,2,2', 2, 0.5, 1]);
  const out = liteLights([...amb, ...fb]);
  assert.equal(out.length, 12);
  assert.equal(out.filter((l) => l[5]).length, 6);
  assert.equal(liteLights(amb).length, 12, '押したことの光がない時は、まえと同じ12');
});

test('留守の早回しの間も、窓の地形は作りなおしが仕上がる（設計図が毎こま変わっても、作りかけを やめない）', async () => {
  const W = await import('../src/sim/world.js'), { debugScene } = await import('../src/view/scene.js');
  const s = grow('v6-2', { gather: 300, form: 'rock', ticks: 16000 }), b = box();
  frames(b, view(s), s.seed, 3);
  const job = W.beginCatchUp(s, 24 * 3600e3, 1000), g0 = debugScene.geo;
  let t = last;
  for (let f = 0; f < 160; f++) {
    const t0 = performance.now(); while (performance.now() - t0 < 8) if (W.advance(s, job, 6)) break;
    drawWindow(b, view(s), (t += 1 / 60), s.seed, { now: 1.7e12 + f * 16, phase: 0.4, fast: true });
  }
  assert.ok(debugScene.geo - g0 >= 2, `作りなおし ${debugScene.geo - g0} 回`);
});
