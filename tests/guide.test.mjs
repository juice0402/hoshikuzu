// 12/15 はじめて降りた時の案内（src/view/guide.js）と、はじめての砂あらしは部屋が見えてから（landing.js）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeGuide, SAY, STEPS, INTRO_END, GUIDE_DONE, PRESS_WAIT, PROJ_AFTER, PROJ_GLOW, talkMs } from '../src/view/guide.js';
import { fontOK } from '../src/view/assistant.js';
import { landFx, LAND } from '../src/view/landing.js';

// 話すと mode が talk になり、ms たつと閉じる にせの holo
function fake() {
  let t = 0, until = 0, said = [], pointed = [], glow = [];
  const holo = { talk(title, lines, ms) { said.push(lines[0]); until = t + ms; }, get mode() { return t < until ? 'talk' : null; }, get busy() { return false; } };
  const g = (step = 0) => makeGuide({ holo, point: (k) => pointed.push(k), glowProj: (on) => glow.push(on), clock: () => t }, step);
  return { holo, g, said, pointed, glow, go: (ms) => { t += ms; }, close: () => { until = 0; }, get t() { return t; } };
}
const run = (f, guide, ctx, ms, step = 100) => { for (let i = 0; i < ms; i += step) { f.go(step); guide.tick({ inWindow: true, ready: true, ...ctx }); } };

test('案内のことばは フォントにある字だけ・長すぎない', () => {
  for (const [k, t] of Object.entries(SAY)) {
    for (const s of [t.title || '', ...t.lines]) assert.ok(fontOK(s), `${k}: ${s}`);
    assert.ok(t.lines.length <= 3, k);
    assert.ok(talkMs(t.lines) >= 4500 && talkMs(t.lines) < 12000, k);
  }
  assert.equal(STEPS[INTRO_END], 'life');
  assert.equal(GUIDE_DONE, STEPS.length);
});

test('あいさつ → 窓 → 大気を指す → 開いたら 3つ → 押したら 見まもろう（それまで AI は待つ）', () => {
  const f = fake(), g = f.g();
  g.tick({ inWindow: false, ready: true }); assert.deepEqual(f.said, []); // 宇宙では言わない
  run(f, g, { ready: false }, 3000); assert.deepEqual(f.said, []); // 降り立つ演出の間は待つ
  run(f, g, {}, 1200); assert.equal(f.said[0], SAY.hello.lines[0]); assert.ok(g.holding);
  run(f, g, {}, 3000); assert.equal(f.said.length, 1); // 言い終わるまで 次は言わない
  run(f, g, {}, 12000); assert.equal(f.said[1], SAY.window.lines[0]);
  run(f, g, {}, 12000); assert.equal(f.said[2], SAY.dock.lines[0]); assert.equal(f.pointed.at(-1), 'atmos');
  run(f, g, {}, 20000); assert.equal(f.said.length, 3); // 押すまで待つ
  run(f, g, { menuOpen: 'atmos' }, 200); assert.equal(f.said[3], SAY.menu.lines[0]); assert.equal(f.pointed.at(-1), null);
  g.pressed('warm'); run(f, g, { menuOpen: 'atmos' }, 200); assert.equal(f.said[4], SAY.watch.lines[0]);
  assert.equal(g.step, INTRO_END); assert.equal(g.holding, false);
});

test('生き物が来たら さわり方 → 45秒あとに 足もとの光（光は さわるか 9秒で消える）', () => {
  const f = fake(), g = f.g(INTRO_END);
  run(f, g, { era: 'planet', cast: 0 }, 20000); assert.deepEqual(f.said, []);
  run(f, g, { era: 'life', cast: 2, lastTalk: f.t }, 3000); assert.deepEqual(f.said, []); // AI が話したばかり
  run(f, g, { era: 'life', cast: 2, lastTalk: f.t - 20000 }, 1000); assert.equal(f.said[0], SAY.life.lines[0]);
  run(f, g, { era: 'life', cast: 2 }, PROJ_AFTER - 2000); assert.equal(f.said.length, 1);
  run(f, g, { era: 'life', cast: 2 }, 4000); assert.equal(f.said[1], SAY.proj.lines[0]); assert.equal(f.glow.at(-1), true);
  assert.equal(g.step, GUIDE_DONE);
  run(f, g, {}, PROJ_GLOW + 500); assert.equal(f.glow.at(-1), false);
  run(f, g, { era: 'life', cast: 2 }, 60000); assert.equal(f.said.length, 2); // 1回だけ
});

test('押さなくても1分で すすむ・先に押した時は 指さない', () => {
  const f = fake(), g = f.g(STEPS.indexOf('dock'));
  run(f, g, {}, 2000); assert.equal(f.said[0], SAY.dock.lines[0]);
  run(f, g, {}, PRESS_WAIT + 1000); assert.equal(f.said[1], SAY.watchLate.lines[0]); assert.equal(g.step, INTRO_END); assert.equal(f.pointed.at(-1), null);
  const h = fake(), g2 = h.g(STEPS.indexOf('dock'));
  g2.pressed('rain'); g2.pressed('down'); run(h, g2, {}, 2000);
  assert.deepEqual(h.said, [SAY.watch.lines[0]]); assert.deepEqual(h.pointed, []); assert.equal(g2.step, INTRO_END);
});

test('さいしょから と おわり：reset・tapProj・もう見た人には何もしない', () => {
  const f = fake(), g = f.g(GUIDE_DONE);
  run(f, g, { era: 'life', cast: 3 }, 120000); assert.deepEqual(f.said, []); assert.equal(g.holding, false);
  g.reset(0); assert.ok(g.holding); assert.equal(f.pointed.at(-1), null);
  const h = fake(), g2 = h.g(STEPS.indexOf('proj')); g2.tapProj(); assert.equal(g2.step, GUIDE_DONE); // 自分で先に さわった
  const k = fake(), g3 = k.g(STEPS.indexOf('window')); run(k, g3, { era: 'life' }, 2000); assert.equal(k.said[0], SAY.windowLife.lines[0]); // 命が先に うまれていた
  assert.notEqual(SAY.windowLife.lines[1], SAY.window.lines[1]);
});

test('はじめての砂あらしは 部屋が見えてから・その前は 暗い窓だけ（12/15「窓にしてほしい」）', async () => {
  assert.ok(LAND.first >= 0.6 && LAND.first < 1);
  const pre = landFx(-800, 0.8); assert.equal(pre.dim, 0.8); assert.ok(pre.noise <= 0.06); assert.equal(pre.jy, 0);
  assert.ok(landFx(50, 0.8).noise > 0.5); assert.ok(landFx(100, 0.8).dim >= 0.8 - 1e-9);
  assert.equal(landFx(-300, true).dim, 0.55); assert.equal(landFx(-300, false).dim, 0);
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /landAt\(now \+ REVEAL_MS \* LAND\.first, 0\.8\)/);
  assert.match(main, /guide: guideStep/);
  assert.match(main, /ai\.tick\(v, shotMode \|\| veiled \|\| guide\.holding/);
  assert.match(main, /guide\.pressed\(k\)/);
  const html = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.match(html, /\.pb\.point \.rule::before/); assert.match(html, /#proj\.on\.point::before/);
});
