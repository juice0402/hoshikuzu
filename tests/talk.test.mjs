// 12/10 ルール版14 のあと：AIのことばを ぜんぶ 3〜6通りに・ときどき窓のつぶやき・新しい体が窓に来た時
//   ・どの話も 3〜6通り・短く・数字なし・フォントにある漢字だけ（名前や操作を入れても）
//   ・言い方は袋から引く（ぜんぶ出るまで同じ言い方は出ない・つづけて同じ言い方は出ない）
//   ・つぶやきは 3分以上だまっていた時だけ（2分半に1回より少ない）・宇宙と危機の間は言わない・窓に見えている物だけ
//   ・新しい体（ルール版13・14 の体型）は 窓に来た時に 体型ごと1回（開いた時に もういた体型は言わない）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/view/talk-lines.js';
import { makeAssistant, makeBag, fill, fontOK, welcomeLines, connectLine, crisisLines, changeLine, eraLine, newBodyLine, murmurTopics, windowLook, ACTN, NEW_PLANS, MURMUR_QUIET, CHANGE_GAP } from '../src/view/assistant.js';

const rng = (seed = 1) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
// talk-lines.js の すべての 言い方の一覧（[名前, 言い方の配列]）
function lists() {
  const out = [];
  const walk = (name, x) => {
    if (Array.isArray(x)) { out.push([name, x]); return; }
    if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) walk(`${name}.${k}`, y);
  };
  for (const [k, x] of Object.entries(T)) if (k !== 'PLAN_LIKE') walk(k, x);
  return out;
}
const LONG_ACT = Object.values(ACTN).sort((a, b) => b.length - a.length)[0], NAME = 'ツノカラムシ';

test('どの話も 3〜6通り・短く・数字なし・フォントにある漢字だけ', () => {
  const L = lists();
  assert.ok(L.length >= 80, `話の数 ${L.length}`);
  let n = 0;
  for (const [name, list] of L) {
    assert.ok(list.length >= 3 && list.length <= 6, `${name}：${list.length}通り`);
    assert.equal(new Set(list.map((x) => JSON.stringify(x))).size, list.length, `${name}：同じ言い方が ない`);
    for (const item of list) for (const raw of [item].flat()) {
      const named = /\{nm\}/.test(raw), s = fill(raw, { n: LONG_ACT, nm: NAME, like: 'きょうりゅう' }); n++;
      assert.ok(typeof raw === 'string' && raw.length, name);
      assert.ok(!/[0-9０-９]/.test(s), `数字なし：${s}`);
      assert.ok(fontOK(s), `フォントの字だけ：${s}`);
      assert.ok(s.length <= (named ? 32 : 30), `短く：${s}（${s.length}）`);
      assert.ok(!/[{}]/.test(s), `うめこみの のこり：${s}`);
    }
  }
  assert.ok(n >= 300, `言い方の数 ${n}`);
  for (const [k, list] of Object.entries(T.BEHAVE_SAY)) for (const s of list) assert.ok(/^[がは] /.test(s), `名前のあとに つづく：${k} ${s}`);
  for (const p of NEW_PLANS) assert.ok(T.PLAN_LIKE[p] || T.NEWBODY_SAY[p], `新しい体のことば：${p}`);
});

test('言い方は袋から引く：ぜんぶ出るまで同じ言い方は出ない・つづけて同じ言い方は出ない', () => {
  const pick = makeBag(rng(7)), list = ['あ', 'い', 'う', 'え'], got = [];
  for (let i = 0; i < 40; i++) got.push(pick(list));
  for (let i = 0; i < 40; i += 4) assert.equal(new Set(got.slice(i, i + 4)).size, 4, `袋 ${i / 4}：${got.slice(i, i + 4)}`);
  for (let i = 1; i < got.length; i++) assert.notEqual(got[i], got[i - 1], 'つづけて同じ言い方');
  assert.equal(makeBag(null)(list), 'あ', 'rand なしは はじめの言い方');
  // 関数の既定（pick なし）は これまでのことば
  assert.equal(connectLine({ type: 'speciation', cause: { act: 'nurture' } }), '育むの ききめが でてきて、あたらしい 命が うまれたよ');
  assert.equal(eraLine('planet', 'life'), '命が うまれたよ');
  assert.deepEqual(crisisLines({ type: 'collapse', tags: {} }), ['ここを はなれるよ']);
  // つながりは どの言い方でも 操作の名前から
  const p2 = makeBag(rng(3));
  for (let i = 0; i < 12; i++) { const s = connectLine({ type: ['tech', 'civ', 'climate'][i % 3], cause: { act: 'explore' } }, p2); assert.ok(s.startsWith('探求'), s); }
  // おかえり：言い方が かわっても 同じ数の行
  const a = { lin: 0, civ: 0, ext: 0, tech: 0 }, b = { lin: 4, civ: 1, ext: 1, tech: 1 }, p3 = makeBag(rng(5));
  const seen = new Set();
  for (let i = 0; i < 8; i++) { const w = welcomeLines(a, b, 25 * 60e3, undefined, p3); assert.equal(w.length, 3); seen.add(w[0]); }
  assert.ok(seen.size >= 3, `はじめての命の 言い方 ${seen.size}`);
});

test('見た目の変化：どの言い方も 名前のあとに つづく・ことばの中に 同じ所', () => {
  const v = { lineages: [{ id: 'L1', name: NAME }] }, p = makeBag(rng(11));
  for (const k of Object.keys(T.ADAPT_SAY)) for (let i = 0; i < 6; i++) {
    const s = changeLine({ type: 'adapt', target: 'L1', tags: { kind: k, watch: true } }, v, p);
    assert.ok(s.startsWith(`${NAME}の `) && T.ADAPT_SAY[k].some((x) => s.endsWith(x)), s);
  }
  for (let i = 0; i < 6; i++) assert.ok(changeLine({ type: 'arrive', target: 'L1', tags: { watch: true } }, v, p).includes(NAME));
});

// 窓の様子（つぶやきの材料）
const LOOK = (o = {}) => ({ night: 0, under: false, day: 0.5, aurora: 0, moon: false, rain: 0, snow: 0, fog: 0, heat: 0, spring: 0, summer: 0, autumn: 0, winter: 0, a: 0.5, harshYear: true, snowLand: 0, ice: 0, wet: 0, flowers: 0, falling: 0, kid: null, cast: [], ...o });
const KIDS = [{ id: 'L1', name: 'フワフワムシ', dna: { bodyPlan: 'quadruped' }, traits: { social: 'herd' } }, { id: 'L2', name: 'ヨルミツメ', dna: { bodyPlan: 'bat', eyeDev: 0.9 }, traits: { lamp: 0.5 } }];
const VIEW = (o = {}) => ({ tick: 0, planet: { forming: null }, lineages: KIDS, civs: [], history: [{ t: 0, type: 'planet' }], events: [], ...o });

test('つぶやきの話：窓に見えている物だけ', () => {
  const keys = (lk, v = VIEW()) => murmurTopics(LOOK(lk), v).map((x) => x.key.split(':')[0]);
  assert.ok(keys({ rain: 0.8 }).includes('rain') && !keys({}).includes('rain'));
  assert.ok(keys({ night: 0.9, aurora: 0.5 }).includes('aurora'));
  assert.ok(keys({ night: 0.9, moon: true }).includes('moon') && !keys({ night: 0.1, moon: true }).includes('moon'), '月は夜だけ');
  assert.ok(keys({ winter: 0.8, snowLand: 0.6 }).includes('winterSnow') && !keys({ winter: 0.8, snowLand: 0 }).includes('winterSnow'), '雪のある冬だけ');
  assert.ok(keys({ spring: 0.8, flowers: 0.6 }).includes('spring'));
  const sea = keys({ under: true, night: 0.9, rain: 0.9, aurora: 1, moon: true });
  assert.ok(sea.includes('sea') && !sea.some((k) => ['rain', 'aurora', 'moon', 'night'].includes(k)), '海の底は空の話をしない');
  const k1 = keys({ night: 0.9, cast: ['L1', 'L2'] });
  assert.ok(k1.includes('herd') && k1.includes('glow') && k1.includes('flyer'), `窓の子 ${k1}`);
  assert.ok(!keys({ cast: [] }).includes('critter'), '窓にいない子の話はしない');
  assert.ok(keys({}, VIEW({ civs: [{ state: 'alive', dormant: null }] })).includes('town'));
  assert.ok(keys({ night: 0.9 }, VIEW({ civs: [{ state: 'alive', dormant: null }] })).includes('townNight'));
  assert.equal(murmurTopics(LOOK({ rain: 1 }), VIEW({ crisis: { kind: 'hot' } })).length, 0, '危機の間は つぶやかない');
  assert.equal(murmurTopics(LOOK({ rain: 1 }), VIEW({ planet: { forming: 0.5 } })).length, 0, '生まれかけは つぶやかない');
  assert.ok(murmurTopics(LOOK(), VIEW({ lineages: [] })).some((x) => x.key === 'empty'));
  const w = windowLook({ season: { spring: 0.7, flowers: 0.5, a: 0.6, day: 0.5 }, wx: { rain: 0.2 }, L: { night: 0.1 }, moons: [[1, 2, 3]] }, ['L1']);
  assert.ok(w.spring === 0.7 && w.moon && w.cast[0] === 'L1' && windowLook({ boot: true }) === null);
});

test('つぶやき：3分以上だまっていた時だけ・2分半に1回より少ない・同じ言い方が つづかない・宇宙では言わない', () => {
  let now = 0, inWin = true, lk = LOOK({ night: 0.9, moon: true, cast: ['L1', 'L2'] });
  const said = [], holo = { busy: false, talk: (t, l) => said.push({ at: now, s: l[0] }), timeline() {} };
  const ai = makeAssistant(holo, () => now, { rand: rng(42), look: () => lk });
  const v = VIEW();
  ai.tick(v);
  for (let i = 0; i < 3600; i++) { now += 1000; ai.tick(v, false, inWin); } // 1時間
  assert.ok(said.length >= 12 && said.length <= 20, `1時間に ${said.length}回`);
  assert.ok(said[0].at >= MURMUR_QUIET, `開いてすぐは言わない ${said[0].at}`);
  for (let i = 1; i < said.length; i++) { assert.ok(said[i].at - said[i - 1].at >= Math.max(CHANGE_GAP, MURMUR_QUIET), 'あける'); assert.notEqual(said[i].s, said[i - 1].s, 'つづけて同じ'); }
  assert.ok(new Set(said.map((x) => x.s)).size >= 8, `いろいろ ${new Set(said.map((x) => x.s)).size}`);
  for (const x of said) assert.ok(fontOK(x.s) && !/[{}0-9]/.test(x.s), x.s);
  const n = said.length; inWin = false;
  for (let i = 0; i < 1200; i++) { now += 1000; ai.tick(v, false, false); }
  assert.equal(said.length, n, '宇宙では言わない');
  // 話していた間（ほかの話）は そこから数える
  inWin = true; lk = LOOK({ cast: [] }); const m = said.length;
  for (let i = 0; i < 600; i++) { now += 1000; ai.tick(VIEW({ crisis: { kind: 'ice' } })); }
  assert.ok(said.slice(m).every((x) => !Object.values(T.MURMUR).flat().includes(x.s)), '危機の間は つぶやかない');
});

test('新しい体：窓に来た時に 体型ごと1回・名前つき・開いた時に もういた体型は言わない', () => {
  let now = 0, cast = [];
  const said = [], holo = { busy: false, talk: (t, l) => said.push(l[0]), timeline() {} };
  const ai = makeAssistant(holo, () => now, { rand: rng(9), look: () => LOOK({ cast }) });
  const snake = { id: 'L3', name: 'ナガクネリュウ', dna: { bodyPlan: 'serpent' }, traits: {} }, snake2 = { id: 'L4', name: 'ナガクネモドキ', dna: { bodyPlan: 'serpent' }, traits: {} };
  const bat = { id: 'L5', name: 'ヨルハバタキ', dna: { bodyPlan: 'bat' }, traits: {} };
  let lin = [KIDS[0], bat];
  const v = () => VIEW({ lineages: lin });
  ai.tick(v());
  cast = ['L5'];
  for (let i = 0; i < 60; i++) { now += 1000; ai.tick(v()); }
  assert.deepEqual(said, [], '開いた時に もういた体型（コウモリ）は言わない');
  lin = [KIDS[0], bat, snake]; for (let i = 0; i < 20; i++) { now += 1000; ai.tick(v()); }
  assert.deepEqual(said, [], '窓に来るまでは言わない');
  cast = ['L5', 'L3']; for (let i = 0; i < 20; i++) { now += 1000; ai.tick(v()); }
  assert.equal(said.length, 1); assert.ok(said[0].includes('ナガクネリュウ') && (said[0].includes('ヘビ')), said[0]);
  assert.equal(newBodyLine(snake), 'ナガクネリュウは ヘビみたいな からだだね');
  lin = [KIDS[0], bat, snake, snake2]; cast = ['L4']; for (let i = 0; i < 200; i++) { now += 1000; ai.tick(v()); }
  assert.ok(!said.some((s) => s.includes('ナガクネモドキ') && s.includes('ヘビ')), '同じ体型は 2回め 言わない');
  assert.equal(newBodyLine(KIDS[0]), null, 'はじめの6つの体型は言わない');
});
