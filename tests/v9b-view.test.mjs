// ルール版9 の2回めの窓（12/9 夜）：危機の予兆と山場・ゆれ・防いだ光・くだける〜生まれかわり・AIの声かけ・年表の回の区切り・シェアの回数・セーブの mode
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crisisSeason, crisisWeather, crisisLight, drawCrisisSky, quakeOffset, shiftScene, avertGlow } from '../src/view/land/crisis.js';
import { crisisOf, setContractDebug } from '../src/view/land/life.js';
import { crisisView } from '../src/sim/nature.js';
import { K } from '../src/view/land/terrain.js';
import { makeAssistant, welcomeLines, snapOf, crisisLines, CRISIS_SAY, DUST_SAY, timeline, TALK_KANJI, FONT_BASE, fontOK } from '../src/view/assistant.js';
import { INFO_KANJI } from '../src/view/creature-info.js';
import { REBORN, backLines, shareFacts } from '../src/view/share.js';
import { syncMode, LIFT_AT } from '../src/view/buttons.js';
import { wreckColors, wreckClock, burstAge, drawWreck } from '../src/view/wreck.js';
import { drawWindow } from '../src/view/scene.js';
import { grow, prepare, advanceScene } from '../src/debug/scenes.js';
import { view } from '../src/sim/world.js';

const KINDS = ['sun', 'asteroid', 'core', 'hot', 'ice'];
const cv = (kind, stage, p) => crisisView({ kind, stage, start: 0, peakAt: 100, end: 200, defense: 0 }, stage === 'omen' ? p * 100 : 100 + p * 100);
const SE = { spring: 0, summer: 0.5, autumn: 0, winter: 0, wet: 0, snow: 0, ice: 0, leaf: 1, flowers: 0.3, day: 0.5, tone: '0,5,0,0,0', key: 'x' };
const L0 = { zen: [90, 140, 220], hor: [180, 200, 230], hazeC: [170, 190, 225], key: [1, 1, 1], amb: [0.4, 0.4, 0.4], day: 1 };
const WX = { rain: 0.6, snow: 0, fog: 0, cloudy: 0.3, frost: 0, heat: 0, wet: 0.5, over: 0.5, wind: 1 };

test('危機の見た目：種類ごとに季節・天気・空の色が変わる（暑さは雨がやむ・寒さは雪と氷・芯は空が暗い青）', () => {
  for (const k of KINDS) {
    const cr = cv(k, 'peak', 0.5), se = crisisSeason(SE, cr), wx = crisisWeather(WX, cr), L = crisisLight(L0, cr);
    assert.notEqual(se.key, SE.key, `${k}：季節の見た目の key が変わる（地形のぬりなおしは key が変わった時だけ）`);
    assert.equal(crisisSeason(SE, cr).key, se.key, '同じ強さなら同じ key');
    if (k === 'hot' || k === 'sun') { assert.ok(wx.rain < WX.rain * 0.5, `${k}：雨がやむ`); assert.ok(se.wet < 0, `${k}：草が枯れる（乾く）`); }
    if (k === 'hot') assert.ok(se.dry > 0, '暑さ：海が岸から干あがる');
    if (k === 'ice') { assert.ok(se.snow > 0.5 && se.ice > 0.3 && se.iceMul > 1, '寒さ：雪と氷がふえる・海が沖まで凍る'); assert.ok(wx.snow > 0, '雨が雪に'); }
    if (k === 'core') { assert.ok(L.zen[0] + L.zen[1] + L.zen[2] < (L0.zen[0] + L0.zen[1] + L0.zen[2]) * 0.75 && L.zen[2] > L.zen[0] * 2, '芯：空が暗い青'); assert.ok(wx.wind > WX.wind * 1.5, '風が強い'); }
  }
  const W = 80, H = 60, mask = new Uint8Array(W * H).fill(K.SKY), info = { W, H, HZ: 40, t: 1, lights: [] };
  const drawn = (k, st) => { const b = { W, H, d: new Uint8ClampedArray(W * H * 4).fill(40) }; drawCrisisSky(b, mask, info, cv(k, st, 0.9), { x: 0.4, elev: 0.6 }, { sky: { sun: 3 } }); let n = 0; for (let i = 0; i < b.d.length; i += 4) if (b.d[i] !== 40) n++; return n; };
  assert.ok(drawn('sun', 'omen') > 40, '大きく白い太陽'); assert.ok(drawn('asteroid', 'peak') > drawn('asteroid', 'omen'), '山場は流れ星');
});

test('ゆれ：景色だけ 1〜2 ドット・ときどき・なめらか（こまごとに 1 ドットまで）', () => {
  let moving = 0, n = 0;
  for (const q of [0.1, 0.5, 1]) for (let f = 0; f < 60 * 30; f++) {
    const t = f / 60, a = quakeOffset(q, t), b = quakeOffset(q, t + 1 / 60);
    assert.ok(Math.abs(a) <= 2, `大きさ ${a}`); assert.ok(Math.abs(a - b) <= 1, `とばない ${a}→${b}`);
    if (a) moving++; n++;
  }
  assert.ok(moving > 0 && moving / n < 0.35, `ときどき（${(moving / n).toFixed(2)}）`);
  assert.equal(quakeOffset(0, 3), 0);
  const W = 6, H = 4, b = { W, H, d: new Uint8ClampedArray(W * H * 4) };
  for (let i = 0; i < W * H; i++) b.d[i * 4] = i;
  shiftScene(b, 1, 0); assert.equal(b.d[(1) * 4], 0, '右へ1つ'); assert.equal(b.d[0], 0, 'はしは となりの色で');
  shiftScene(b, 0, 2); assert.equal(b.d[(2 * W + 1) * 4], 0, '下へ流れる');
});

test('防いだ光：見ている間に防いだ時だけ（開いた時・しばらく見ていなかった時は出さない）・消える', () => {
  const H = [{ type: 'planet', t: 0 }], v = { history: H };
  assert.equal(avertGlow(v, 10, false), 0);
  H.push({ type: 'avert', t: 5, tags: { kind: 'sun' } });
  assert.equal(avertGlow(v, 20, true), 0, 'しばらく見ていなかった（早回しのあと）');
  H.push({ type: 'avert', t: 9, tags: { kind: 'ice' } });
  avertGlow(v, 30, false); assert.ok(avertGlow(v, 31.5, false) > 0.5, '光る'); assert.equal(avertGlow(v, 40, false), 0, '8秒で消える');
});

test('危機の値の読み方：くだけている間と星がない時は危機を見せない・?crisis で仮に', () => {
  assert.equal(crisisOf({ crisis: cv('sun', 'omen', 0.5), planet: { shatter: { progress: 0.2 } } }), null);
  assert.equal(crisisOf({ crisis: cv('sun', 'omen', 0.5), planet: null }), null);
  assert.equal(crisisOf({ crisis: null, planet: {} }), null);
  setContractDebug({ crisis: 'core', stage: 'peak', cp: '0.5' }); assert.equal(crisisOf({ planet: {} }).kind, 'core'); setContractDebug({});
});

test('セーブの mode：くだけて景色が流れきったら宇宙・星がなくなったら宇宙・宇宙のままの人はそのまま', () => {
  assert.equal(syncMode('window', { planet: {} }), 'window');
  assert.equal(syncMode('window', { planet: { shatter: { progress: 0.3 } } }), 'window', 'くだけはじめは窓のまま（あばれる窓）');
  assert.equal(syncMode('window', { planet: { shatter: { progress: LIFT_AT } } }), 'space');
  assert.equal(syncMode('window', { planet: null }), 'space', '開いた時・早回しのあとに星がない');
  assert.equal(syncMode('space', { planet: {} }), 'space', '宇宙のままの人（降りるが出る）');
});

test('AIの声かけ：危機の予兆（種類ごと）・山場・防いだ・くだける前・宇宙で・もどりは降りてから・短く数字なし・フォントの漢字だけ', () => {
  const py = readFileSync(new URL('../tools/font_subset.py', import.meta.url), 'utf8'), strOf = (k) => (py.match(new RegExp(`^${k} = '([^']*)'`, 'm')) || [])[1] || '';
  const font = new Set(strOf('KANJI') + strOf('SHARE') + INFO_KANJI + TALK_KANJI);
  assert.deepEqual(new Set(FONT_BASE), new Set((strOf('KANJI') + strOf('SHARE')).replace(/[0-9. ]/g, '')), 'assistant.js の FONT_BASE は font_subset.py の KANJI＋SHARE と同じ');
  const ev = (type, tags) => ({ type, t: 1, tags });
  const lines = [...KINDS.flatMap((k) => crisisLines(ev('crisis', { kind: k, stage: 'omen' }))), ...crisisLines(ev('crisis', { kind: 'sun', stage: 'peak' })), ...crisisLines(ev('avert', { kind: 'ice' })),
    ...crisisLines(ev('collapse', {})), ...crisisLines(ev('return', { how: 'wild' })), ...crisisLines(ev('return', { how: 'vault' })), ...crisisLines(ev('rediscover', { old: 0 })), ...DUST_SAY.flat(), ...Object.values(CRISIS_SAY).flat(2),
    ...welcomeLines({ cycle: 0 }, { cycle: 1, planet: {}, back: 1 }, 30 * 60e3), ...welcomeLines({ cycle: 0 }, { cycle: 1, planet: null }, 30 * 60e3),
    ...welcomeLines({ avert: 0 }, { avert: 1 }, 6 * 60e3), ...welcomeLines({}, { crisis: 'hot' }, 6 * 60e3), REBORN(1), REBORN(2), REBORN(5), '前の星から つづく命'];
  assert.ok(Object.keys(CRISIS_SAY).length === 5 && lines.includes('ここを はなれるよ') && lines.includes('また 星を つくろう') && lines.includes('前の星の 子が 生きのびてたよ'));
  for (const s of lines) {
    assert.ok(!/[0-9０-９]/.test(s), `数字なし：${s}`); assert.ok(s.length <= 30, `短く：${s}`); assert.ok(fontOK(s), `fontOK：${s}`);
    for (const ch of s) if (/[一-鿿]/.test(ch)) assert.ok(font.has(ch), `${ch}（${s}）`);
  }
  // 話す流れ：くだける前（窓）→ 宇宙で → もどり（宇宙では待って、窓で）
  let now = 0; const said = [], holo = { busy: false, talk: (title, l) => said.push(l[0]) }, ai = makeAssistant(holo, () => now), H = [{ type: 'planet', t: 0 }];
  const v = (o = {}) => ({ tick: now / 1000, lineages: [{}], civs: [], history: H.slice(), cycle: 0, planet: {}, ...o });
  ai.tick(v());
  now += 3000; H.push(ev('crisis', { kind: 'hot', stage: 'omen' })); ai.tick(v()); assert.equal(said.at(-1), CRISIS_SAY.hot[0][0]);
  now += 3000; H.push(ev('collapse', { kind: 'hot' })); ai.tick(v({ planet: { shatter: { progress: 0 } } })); assert.equal(said.at(-1), 'ここを はなれるよ');
  now += 9000; ai.tick(v({ planet: null, wreck: { key: 'a' }, cycle: 1 }), false, false); assert.equal(said.at(-1), 'また 星を つくろう');
  now += 9000; H.push(ev('reborn', { cycle: 1 }), ev('return', { how: 'wild' })); ai.tick(v({ cycle: 1 }), false, false);
  assert.ok(!said.includes('前の星の 子が 生きのびてたよ'), '宇宙では待つ');
  now += 9000; ai.tick(v({ cycle: 1 }), false, true); assert.equal(said.at(-1), '前の星の 子が 生きのびてたよ', '降りてから');
  assert.ok(snapOf(v({ cycle: 1 })).cycle === 1);
});

test('年表：星の回ごとに区切り（線と小さな星・数字なし）・前の回は「まえの星」・しくみの milestones を使う', () => {
  const m = (type, tick, cycle, tags = {}, text = '') => ({ type, tick, cycle, tags, text });
  const v = { tick: 900, cycle: 2, history: [], milestones: [m('cycle', 0, 0, { land: true, civ: true, collapse: 'hot' }), m('reborn', 100, 1), m('crisis', 200, 1, { kind: 'ice', stage: 'omen' }), m('avert', 250, 1, { kind: 'ice', more: 2 }),
    m('collapse', 300, 1), m('reborn', 400, 2), m('return', 410, 2, { how: 'vault' }), m('civ', 600, 2), m('rediscover', 800, 2, { old: 1 }), m('nazo', 850, 2, {}, '地層の下の古い知恵')] };
  const tl = timeline(v), seps = tl.filter((x) => x.sep);
  assert.equal(seps.length, 2, '回の区切りが2つ'); assert.ok(!tl[0].sep && !tl.at(-1).sep);
  assert.ok(tl.every((x) => x.sep || x.text), '区切りのほかは文がある');
  assert.ok(tl.some((x) => x.when === 'まえの星') && tl.at(-1).when === 'さいきん');
  assert.ok(tl.some((x) => x.text.startsWith('なんども ')), 'くり返しは「なんども」'); assert.ok(tl.every((x) => x.sep || fontOK(`${x.when}${x.text}`)), 'フォントにある字だけ（全角の：（）なし）');
  assert.ok(!tl.some((x) => x.text.includes('古い')), 'フォントにない漢字の文は出さない');
  for (const x of tl) assert.ok(!/[0-9０-９]/.test(`${x.when}${x.text}`), `${x.text}`);
});

test('シェア：生まれかわった回は数字なし・前の星からの血すじ（back・なければ この回のもどり）', () => {
  assert.equal(REBORN(1), 'うまれかわった星'); assert.equal(REBORN(4), 'なんども うまれかわった星');
  assert.equal(backLines({ lineages: [{ back: 1 }, { back: null }, {}] }), 1);
  assert.equal(backLines({ lineages: [{ id: 'a' }], history: [{ type: 'reborn' }, { type: 'return', tags: { n: 3 } }] }), 3, 'back がない版は return のできごとから');
  assert.equal(backLines({ lineages: [{ id: 'a' }], history: [{ type: 'return', tags: { n: 3 } }, { type: 'reborn' }] }), 0, '前の回のもどりは数えない');
});

test('くだけた星：前の星の色のかけら・とび散るのは くだける途中を見ていた時だけ', () => {
  const w = { key: 'k', cycle: 0, choice: 'ice', accent: 'rock', hue: 0 };
  assert.equal(wreckColors(w).length, 2); assert.equal(wreckColors(null), null);
  wreckClock({ planet: null, wreck: w }, 1, false); assert.equal(burstAge(2), Infinity, '開いた時は とび散らない');
  wreckClock({ planet: { shatter: { progress: 0.95 } } }, 10, false); wreckClock({ planet: null, wreck: { ...w, cycle: 1 } }, 11, false);
  assert.ok(burstAge(12) < 2, 'くだける途中を見ていたら とび散る');
  const b = { W: 120, H: 90, d: new Uint8ClampedArray(120 * 90 * 4) }, add = (bb, x, y, c, a) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= bb.W || y >= bb.H) return; bb.d[(y * bb.W + x) * 4] += c[0] * a; };
  const r = drawWreck(b, { center: [60, 45], R: 20 }, { wreck: w, shards: 60 }, 13, add);
  assert.ok(r.bits.length >= 4 && b.d.some((x) => x > 0));
});

test('くだける窓・生まれかわった星：しくみを進めた場面がそのまま描ける（あばれる窓・くだけた後の宇宙は星屑）', () => {
  const job = prepare('v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'shatter' }); advanceScene(job); // 町のある星（ルール版10：町がないと危機は待つ）
  const v = view(job.s);
  assert.ok(v.planet?.shatter, 'くだけている');
  const b = { W: 100, H: 120, d: new Uint8ClampedArray(100 * 120 * 4) };
  let info = null;
  for (let k = 0; k < 4; k++) info = drawWindow(b, v, 50 + k / 30, job.s.seed, { now: 1.7e12 + k * 33, phase: 0.4 });
  assert.ok(info.shatter > 0 && info.quake > 0.4, 'あばれる窓（赤い空・ゆれ）');
  const d = grow('v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'dust' }), vd = view(d);
  assert.ok(!vd.planet && vd.wreck && vd.cycle === 1, '星屑の間は前の星の wreck がある');
  assert.equal(syncMode('window', vd), 'space');
});
