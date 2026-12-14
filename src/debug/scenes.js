// 場面のセーブ：見た目の確かめ（tools/shot.mjs）とデバッグの「場面へジャンプ」（src/debug/panel.js）で同じ物を使う
// 場面はしくみ（src/sim）を進めて作るだけ。ゲームのコードは変えない
// tap・wait・wait0・card・away は tools/shot.mjs だけが使う（撮る前におす文字・待つ時間・シェア画像も保存・留守の長さ）
import { createUniverse, act, step, runFor, canAct, colonyOf } from '../sim/world.js';
import { shownLineages, adaptLineage } from '../sim/pulse.js';
import { COEF } from '../sim/params.js';
import { syncDevs } from '../sim/body.js';
import { FORM_BASE } from '../art/creature.js';

// すぐ終わる下ごしらえ（集める・引き寄せる・材料）。のこりの ticks は呼ぶ側が進める（デバッグでは少しずつ）
export function prepare(seed, { gather = 0, collectors = 0, form = null, pick = null, first = null, spices = [], ticks = 0, then = null, calm = false } = {}) {
  const s = createUniverse(seed);
  for (let i = 0; i < gather; i++) act(s, 'gather');
  step(s);
  for (let i = 0; i < collectors; i++) { s.stardust += 400; act(s, 'collector'); step(s); }
  if (form) { act(s, 'form', form); step(s); }
  if (pick) { act(s, 'pick', pick[0]); act(s, 'pick', pick[1]); step(s); } // 材料を2つ（主＋まぜる物）
  if (first) { act(s, 'pick', first); step(s); } // 1つめだけえらんだところ
  for (const k of spices) { s.stardust += 40; act(s, k); step(s); step(s); } // 生まれかけのスパイス（順に）
  return { s, left: ticks, then, calm };
}
// 進める（もどり値はのこり）。おわったら星屑を少し足す（ボタンが押せる場面にする）
export function advanceScene(job, maxTicks = Infinity) {
  let budget = maxTicks;
  const rate = COEF.crisisRate; if (job.calm) COEF.crisisRate = 0; // calm：危機を起こさない（ルール版9 より前に作った場面の見た目を守る）
  try { while (job.left > 0 && budget > 0) { const n = runFor(job.s, Math.min(job.left, budget)); job.left -= n; budget -= n; if (!n) break; } } finally { COEF.crisisRate = rate; }
  if (job.left <= 0 && job.then) { if (String(job.then).startsWith('v11:')) rule11Flow(job.s, job.then); else crisisFlow(job.s, job.then); job.then = null; }
  if (job.left <= 0) job.s.stardust = Math.max(job.s.stardust, 30);
  return job.left;
}
// ルール版11（12/10）：見た目の変化（窓にいちばん多い系統を、えらんだ向きに）・気候の家（生きている町ぜんぶ）・しずかな村
//   then＝'v11:adapt:big,shell'｜'v11:clim:hot'｜'v11:dormant'。しくみの道具（pulse.js の adaptLineage）を使うだけ
export function rule11Flow(s, then) {
  const [, what, arg = ''] = then.split(':'), p = s.planet, col = colonyOf(p), g = p.regions.find((x) => x.id === col.region);
  const W = { id: g.id, kind: g.kind || (g.ocean ? 'sea' : 'land'), band: g.band || null };
  if (what === 'adapt') { const L = shownLineages(s, W)[0]; if (L) for (const k of arg.split(',')) adaptLineage(s, L, g, k, true, 'scene'); }
  if (what === 'body') { const sh = shownLineages(s, W), tot = (L) => Object.values(L.pops || {}).reduce((a, x) => a + x, 0) + (L.pops?.[W.id] || 0) * 3, more = s.lineages.filter((L) => !sh.includes(L) && tot(L) > 0).sort((a, b) => tot(b) - tot(a) || (a.id < b.id ? -1 : 1)); [...sh, ...more].forEach((L, i) => { const tok = arg.split(',')[i]; if (tok) L.genome = sceneBody(L.genome, tok); if (tok && tok.includes('+sap')) { L.genome = { ...L.genome, brainPotential: 1 }; L.traits = { ...L.traits, sapience: Math.max(L.traits?.sapience ?? 0, 0.8) }; } }); } // 見せる系統のあとは その地域に多い順（12/12）・+sap＝かしこい命（12/12 動きの場面） // ルール版14：窓の系統の体型を見るため（場面だけ・しくみは変えない）
  if (what === 'body') { // 12/13 ルール版17：体と動きを見る場面は、窓の系統が窓の地域にいて、草原や切ったあとのない 木のある窓で（場面だけ・しくみは変えない）
    for (const L of shownLineages(s, W).slice(0, 3)) { if ((L.pops[W.id] || 0) < 30) L.pops[W.id] = 60; if (s.eco?.host) delete s.eco.host[L.id]; } // 体をかえた系統が 窓の地域にいて、ほかの命に すみつかない（ひとりで歩く）
    for (const x of p.regions) { delete x.meadow; delete x.cut; }
    if (!g.ocean) g.tall = Math.max(g.tall || 0, 0.5);
  }
  if (what === 'clim') for (const c of s.civs) if (c.state === 'alive') c.clim = arg;
  if (what === 'land') { // ルール版17：土地のしるし（'field=0.7,pond=0.5,road=0.6,cut=0.5,meadow=1'・nociv＝町を遺跡に〈町のあとの畑と芽〉・lamp＝海の命に光る器官）
    const lg = g.ocean ? p.regions.find((x) => x.id === 'r1') : g;
    for (const kv of arg.split(',')) {
      const [k, v] = kv.split('=');
      if (['field', 'pond', 'road', 'cut', 'meadow', 'soot'].includes(k)) lg[k] = Number(v);
      if (k === 'soot') for (const id of ['r1', 'r4', 'r5', 'r6']) { const x = p.regions.find((y) => y.id === id); if (x && x !== lg) x.soot = Number(v) * 0.6; } // ルール版18：すすは となりの陸にも
      if (k === 'smoke') p.smoke = Number(v); // ルール版18：空にたまった けむり
      if (k === 'darken') for (const L of shownLineages(s, W).slice(0, 2)) for (let i = 0; i < Number(v); i++) adaptLineage(s, L, lg, 'soot', true, 'scene'); // すすの色の子
      if (k === 'nociv') for (const c of s.civs) if (c.state === 'alive') { c.state = 'ruin'; c.ended = s.tick; }
      if (k === 'lamp') for (const L of s.lineages.filter((x) => !x.extinct && ((x.pops.r3 || 0) + (x.pops.r7 || 0)) > 0)) L.genome = sceneBody(L.genome, `${L.genome.dna.bodyPlan}+lamp`);
    }
  }
  if (what === 'dormant') for (const c of s.civs) if (c.state === 'alive') { c.dormant = s.tick; c.buildings = 1; }
  return s;
}
// 場面の体：'insect+wing'｜'bat+wing'｜'quad+plate'｜'fish+lamp'｜'quad+neck2'（体型＋足す部位）。歩く体型には脚も
const SCENE_PART = { shell: { t: 'shell', n: 1, s: 0.7, at: 'top', sym: 0 }, tent: { t: 'tentacle', n: 3, s: 0.7, at: 'under', sym: 1 }, fin: { t: 'fin', n: 1, s: 0.7, at: 'mid', sym: 1 }, wing: { t: 'wing', n: 1, s: 0.9, at: 'back', sym: 1 }, plate: { t: 'plate', n: 2, s: 0.8, at: 'top', sym: 0 }, lamp: { t: 'lamp', n: 1, s: 0.8, at: 'head', sym: 0 }, neck2: { t: 'neck', n: 2, s: 0.8, at: 'front', sym: 0 } };
// ルール版21：新しい体型（見た目だけ）は 名前で（'jelly'・'turtle+fin' など）＝もとの体型と form21。ほかの体型の名前は form21 を けす
function sceneBody(g, tok) {
  const [tok0, ...adds] = tok.split('+'), fm = FORM_BASE[tok0] ? tok0 : null, plan = fm ? FORM_BASE[fm][0] : tok0, parts = (g.dna.parts || []).filter((x) => !(adds.includes('neck2') && x.t === 'neck')).map((x) => ({ ...x }));
  if (!['blob', 'floater', 'plantoid', 'crystal', 'serpent', 'fish'].includes(plan) && !parts.some((x) => x.t === 'leg')) parts.push({ t: 'leg', n: 2, s: 0.5, at: 'under', sym: 1 });
  for (const k of adds) if (SCENE_PART[k]) parts.push({ ...SCENE_PART[k], at: k === 'lamp' && plan === 'insect' ? 'tail' : SCENE_PART[k].at });
  const frog = plan === 'hopper' && !adds.includes('rabbit') ? { headShape: 'flat' } : {}; // 12/13：場面の はねる子は カエル（舌の得意技を見る・+rabbit でウサギ）
  if (frog.headShape) for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t === 'fin') parts.splice(i, 1); // 陸の カエル（泳がない）
  const dna = syncDevs({ ...g.dna, bodyPlan: plan, parts, ad: (g.dna.ad || 0) + 1, ...frog });
  if (fm) dna.form21 = fm; else delete dna.form21;
  return { ...g, ...(frog.headShape ? { herd: Math.min(g.herd ?? 0, 0.2) } : {}), dna }; // カエルは ひとりで（まわりが あいている時に舌）
}
// ルール版9 の2回め：星の危機 → くだける → 星屑 → 生まれかけ → 生まれかわった星（then＝'shatter'｜'late'｜'dust'｜'forming'｜'reborn'）
//   危機の山場の終わりにして、しくみをふつうに進めるだけ（しくみは変えない）。ルール版10：生きている町のある星で使う（町がないと危機は止まって待つ）
export function crisisFlow(s, then) {
  s.crisis = { kind: 'hot', stage: 'peak', start: s.tick - 10, peakAt: s.tick - 5, end: s.tick + 2, defense: 0 };
  for (let i = 0; i < 30 && !s.planet?.shatter; i++) step(s);
  if (!s.planet?.shatter) return s;
  if (then === 'shatter' || then === 'late') { runFor(s, Math.round(COEF.shatterTicks * (then === 'late' ? 0.86 : 0.45))); return s; }
  runFor(s, COEF.shatterTicks + 2);
  if (then === 'dust') { runFor(s, 20); return s; }
  for (let i = 0; i < 5000 && !canAct(s, 'pick'); i++) { act(s, 'gather'); step(s); }
  act(s, 'pick', 'ice'); step(s); act(s, 'pick', 'rock'); step(s);
  if (then === 'forming') { runFor(s, 30); return s; }
  for (let i = 0; i < 4000 && s.ark?.length; i++) step(s); // 前の星の子が もどるまで
  runFor(s, 30);
  return s;
}
export function grow(seed, opts) { const job = prepare(seed, opts); advanceScene(job); return job.s; }

const sc = (name, mode, seed, opts, more = {}) => ({ name, mode, seed, opts, ...more });
export const SCENES = [
  sc('宇宙のはじめ', 'space', 'shot-a', { gather: 40 }),
  sc('惑星', 'space', 'shot-b', { gather: 200, collectors: 3, form: 'rock', ticks: 40 }),
  sc('地上（命）', 'window', 'shot-c', { gather: 400, collectors: 4, form: 'rock', ticks: 3000 }),
  sc('地上（町）', 'window', 'land-rock-1', { gather: 300, form: 'rock', ticks: 10000 }),
  sc('宇宙（育った星）', 'space', 'shot-c', { gather: 400, collectors: 4, form: 'rock', ticks: 3000 }),
  sc('宇宙（氷の星）', 'space', 'shot-e', { gather: 300, collectors: 5, form: 'ice', ticks: 2000 }),
  sc('宇宙（ふしぎな石）', 'space', 'shot-f', { gather: 250, collectors: 2, form: 'mystic', ticks: 1500 }),
  // 地上（7〜）：time は時間帯（0 日の出・0.33 昼・0.66 日の入り・0.83 夜）
  sc('若い星・朝', 'window', 'land-rock-0', { gather: 300, form: 'rock', ticks: 30 }, { time: 0.12 }),
  sc('緑の星・昼', 'window', 'land-rock-0', { gather: 300, form: 'rock', ticks: 2000 }, { time: 0.33 }),
  sc('町・夕方', 'window', 'land-rock-1', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.635 }),
  sc('水べの町・夜', 'window', 'land-rock-8', { gather: 300, form: 'rock', ticks: 20000 }, { time: 0.8 }),
  sc('海の星（氷）・朝', 'window', 'land-ice-2', { gather: 300, form: 'ice', ticks: 16000 }, { time: 0.22 }),
  sc('ふしぎな石・夜', 'window', 'land-mystic-2', { gather: 300, form: 'mystic', ticks: 26000 }, { time: 0.78 }),
  // 13〜：天気とボタンの手ごたえ（wx：rain 雨・cool 冷やす・warm 温める）
  sc('雨をふらせた', 'window', 'land-rock-0', { gather: 300, form: 'rock', ticks: 2000 }, { time: 0.3, wx: 'rain' }),
  sc('冷やした', 'window', 'land-rock-2', { gather: 300, form: 'rock', ticks: 8000 }, { time: 0.2, wx: 'cool' }),
  sc('温めた', 'window', 'land-mystic-1', { gather: 300, form: 'mystic', ticks: 8000 }, { time: 0.4, wx: 'warm' }),
  sc('遺跡と浮く島', 'window', 'land-mystic-5', { gather: 300, form: 'mystic', ticks: 16000, calm: true }, { time: 0.45 }),
  sc('町（大きい）・朝', 'window', 'land-ice-6', { gather: 300, form: 'ice', ticks: 28000 }, { time: 0.1 }),
  // （ルール版2の seed で町ができる場面にした）
  // 18〜：はじめて降りるまでは窓の外いっぱいに寄る → 降りると、すっと引いて部屋が現れる
  sc('寄った宇宙', 'space', 'shot-a', { gather: 40 }, { revealed: false }),
  sc('寄った惑星', 'space', 'shot-b', { gather: 200, collectors: 3, form: 'rock', ticks: 600 }, { revealed: false }),
  sc('降りて引くとちゅう', 'space', 'shot-b', { gather: 200, collectors: 3, form: 'rock', ticks: 600 }, { revealed: false, tap: '降りる', wait: 1500 }),
  sc('引きおわり', 'space', 'shot-b', { gather: 200, collectors: 3, form: 'rock', ticks: 600 }, { revealed: false, tap: '降りる', wait: 3800 }),
  // 22〜：材料を2つ・ゆらぎ
  sc('1つめ（氷）をえらんだ', 'space', 'shot-a', { gather: 200, first: 'ice' }),
  sc('岩＋氷', 'space', 'mix-1', { gather: 300, pick: ['rock', 'ice'], ticks: 1500 }),
  sc('氷＋ふしぎな石', 'space', 'mix-2', { gather: 300, pick: ['ice', 'mystic'], ticks: 1500 }),
  sc('ふしぎな石×2', 'space', 'mix-3', { gather: 300, pick: ['mystic', 'mystic'], ticks: 1500 }),
  sc('岩＋ふしぎな石・昼', 'window', 'mix-4', { gather: 300, pick: ['rock', 'mystic'], ticks: 2500 }, { time: 0.3 }),
  sc('ゆらぎ・夜', 'window', 'land-rock-0', { gather: 300, form: 'rock', ticks: 2000 }, { time: 0.8, wx: 'mutate' }),
  sc('空にくらす町', 'window', 'land-mystic-11', { gather: 300, form: 'mystic', ticks: 22000 }, { time: 0.4 }),
  // 29〜：写す（シェア画像）。card はシェア画像そのものを 出す-card.png にも保存
  sc('写す（町）', 'window', 'land-rock-1', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.635, tap: '写す', wait: 4500, card: true }),
  sc('8時間の留守（晴れたあと）', 'window', 'land-rock-0', { gather: 300, form: 'rock', ticks: 2000 }, { time: 0.3, away: 8 * 3600e3, wait0: 8000 }), // 12/10：早回しはなし（くもり → 晴れる）
  sc('写す（宇宙から）', 'space', 'mix-2', { gather: 300, pick: ['ice', 'mystic'], ticks: 1500 }, { tap: '写す', wait: 4500, card: true }),
  // 32〜：生まれかけ（ルール版3）と4つのスパイス
  sc('生まれかけ（はじめ）', 'space', 'form-1', { gather: 300, pick: ['rock', 'ice'], ticks: 4 }, { revealed: false }),
  sc('生まれかけ（彗星→火山→衝突）', 'space', 'form-1', { gather: 300, pick: ['rock', 'ice'], spices: ['comet', 'volcano', 'impact'], ticks: 30 }, { revealed: false }),
  sc('衝突の瞬間', 'space', 'form-2', { gather: 300, pick: ['rock', 'rock'], ticks: 15 }, { revealed: false, tap: '衝突', wait: 1250 }),
  sc('火山の瞬間', 'space', 'form-2', { gather: 300, pick: ['rock', 'rock'], ticks: 15 }, { revealed: false, tap: '火山', wait: 900 }),
  sc('できあがり（月3つ・かたむいた星）', 'space', 'form-3', { gather: 600, pick: ['ice', 'rock'], spices: ['impact', 'tilt', 'impact', 'tilt', 'impact', 'tilt'], ticks: 130 }),
  sc('かたむいた星の地上・昼', 'window', 'form-3', { gather: 600, pick: ['ice', 'rock'], spices: ['impact', 'tilt', 'impact', 'tilt', 'impact', 'tilt'], ticks: 2500 }, { time: 0.3 }),
  sc('写す（彗星→火山の星）', 'window', 'form-1', { gather: 300, pick: ['rock', 'ice'], spices: ['comet', 'volcano', 'impact'], ticks: 3000 }, { time: 0.45, tap: '写す', wait: 4500, card: true }),
  // 39〜：めったに出ない地形（src/view/look.js・seed は出る物をさがした）
  sc('結晶の森・夕方', 'window', 'rare-29', { gather: 300, form: 'mystic', ticks: 3000 }, { time: 0.62 }),
  sc('巨大キノコの谷・夜', 'window', 'rare-114', { gather: 300, form: 'rock', ticks: 4000 }, { time: 0.8 }),
  sc('浮かぶ岩の島・昼', 'window', 'rare-330', { gather: 300, form: 'rock', ticks: 3000 }, { time: 0.35 }),
  sc('光る湖・夜', 'window', 'rare-18', { gather: 300, form: 'rock', ticks: 3000 }, { time: 0.82 }),
  sc('光る湖の星（宇宙）', 'space', 'rare-18', { gather: 300, form: 'rock', ticks: 3000 }),
  sc('写す（結晶の森）', 'window', 'rare-29', { gather: 300, form: 'mystic', ticks: 3000 }, { time: 0.4, tap: '写す', wait: 4500, card: true }),
  // 45〜：生き物どうしの関係（ルール版4）：町のないにぎやかな星・すみかと骨・たくさんの町
  sc('町のないにぎやかな星・昼', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.35 }),
  sc('すみかと骨・夕方', 'window', 'eco-0', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.6 }),
  sc('光合成の星・朝', 'window', 'eco-6', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.15 }),
  sc('町の多い氷の星', 'window', 'eco-4', { gather: 300, form: 'ice', ticks: 12000 }, { time: 0.4 }),
  // 49〜：ルール版5（地域を地図から・まざる子・すみつく命・植物の進化・化石の地層・深い海・めったに出ない地形のくらし）
  sc('陸の町・昼', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000 }, { time: 0.4 }),
  sc('まざる子の海', 'window', 'v5i-6', { gather: 300, form: 'ice', ticks: 14000 }, { time: 0.35 }),
  sc('すみつく命', 'window', 'v5i-7', { gather: 300, form: 'ice', ticks: 14000 }, { time: 0.45 }),
  sc('とげと毒の草・岸', 'window', 'v5-0', { gather: 300, form: 'rock', ticks: 14000 }, { time: 0.4 }),
  sc('地層と化石・夕方', 'window', 'v5-1', { gather: 300, form: 'rock', ticks: 14000 }, { time: 0.6 }),
  sc('深い海の星', 'window', 'v5i-0', { gather: 300, form: 'ice', ticks: 14000 }, { time: 0.3 }),
  sc('キノコの谷のくらし', 'window', 'v5-9', { gather: 300, form: 'rock', ticks: 14000 }, { time: 0.75 }),
  sc('光合成と警告色', 'window', 'v5i-1', { gather: 300, form: 'ice', ticks: 14000 }, { time: 0.4 }),
  // 57〜：ルール版6（体の部位・発明と乗り物・枯れた物とキノコ・サンゴの島・深い海の町）
  sc('陸の町と乗り物・昼', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.4 }),
  sc('体の部位いろいろ', 'window', 'v6-3', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.35 }),
  sc('発明の多い海の町', 'window', 'v6i-1', { gather: 300, form: 'ice', ticks: 16000 }, { time: 0.45 }),
  sc('町のない星の命・夕方', 'window', 'v6-7', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.6 }),
  sc('町と分解のキノコ', 'window', 'v6-12', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.7 }),
  // 12/13：62・64・68 は ルール版6 のころの seed のままで、いまのしくみでは名前の物が窓に出なかった（サンゴのすみかを作る命がいない・町がない）→ 出る seed にえらびなおした
  // 12/13 その2：60（町があった）・61・66（町がなかった）・69（石の町が小さかった）も えらびなおした。63 は乗り物が出ているので そのまま。tests/scenes.test.mjs が見張る
  sc('サンゴの島の海', 'window', 'v6i-9', { gather: 300, form: 'ice', ticks: 16000 }, { time: 0.35 }),
  sc('乗り物の夜', 'window', 'v6-5', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.82 }),
  sc('深い海の町', 'window', 'v6i-4', { gather: 300, form: 'ice', ticks: 16000 }, { time: 0.3 }),
  // 65〜：文明の見た目（菌で育つ建物・地下の町の入り口・深い海の町・発明に合わせた部品）
  sc('菌で育つ町・夜', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.8 }),
  sc('地下の町の入り口・夕方', 'window', 'v6-4', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.66 }),
  sc('深い海の町の明かり', 'window', 'v6i-6', { gather: 300, form: 'ice', ticks: 16000 }, { time: 0.74 }),
  sc('発明に合わせた建物・昼', 'window', 'v6-8', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.4 }),
  sc('発明の町（石）・昼', 'window', 'v6-9', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.35 }),
  // 70〜：季節（12/9 夜：季節の形は星から＝sim/nature.js の seasonCurve）。season＝0〜3 → 1年の 0・0.25・0.5・0.75・year＝1年の中の位置 0〜1
  //   tilt・ecc・peri・lat＝星と窓の季節の形を仮に（しくみの値がまだ無い所の確かめ用・URL と同じ）・life＝生き物のくらしを仮に
  // 季節の強い窓：time は それぞれの季節の昼ごろ（冬は昼が短い）
  ...['春', '夏', '秋', '冬'].map((k, i) => sc(`季節の強い窓・${k}`, 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: [0.3, 0.4, 0.3, 0.12][i], season: i, tilt: 45, lat: 0.45 })),
  ...['春', '夏', '秋', '冬'].map((k, i) => sc(`季節のない窓・${k}`, 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.3, season: i, tilt: 0, ecc: 0 })),
  sc('かたむいた星の冬', 'window', 'form-3', { gather: 600, pick: ['ice', 'rock'], spices: ['impact', 'tilt', 'impact', 'tilt', 'impact', 'tilt'], ticks: 2500 }, { time: 0.3, season: 3 }),
  sc('冬ごもり（寒くなる前）', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.12, year: 0.65, tilt: 40, lat: 0.5, life: 'sleep', wait0: 9000 }),
  sc('冬ごもりの穴（冬）', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.12, year: 0.75, tilt: 40, lat: 0.5, life: 'sleep' }),
  sc('渡り（寒くなる前）', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.12, year: 0.63, tilt: 40, lat: 0.5, life: 'migrate,herd', wait0: 6000 }),
  sc('夜に眠る', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.8, season: 1, wait0: 4000 }),
  sc('巣のまわり', 'window', 'eco-0', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.35, season: 1, life: 'colony', wait0: 8000 }),
  sc('春の子ども・食べる', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.25, year: 0.12, tilt: 40, lat: 0.5, life: 'herd', wait0: 12000 }),
  sc('冬も歩く（足あと）', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.12, year: 0.75, tilt: 40, lat: 0.5, life: 'stay', wait0: 9000 }),
  // 86〜：季節の形いろいろ（季節なし・白夜と極夜・長い冬・雨季と乾季）
  sc('季節なし（傾き0）', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.3, year: 0.75, tilt: 0, ecc: 0 }),
  sc('極の夏（白夜・夜の時間）', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.8, year: 0.25, tilt: 60, lat: 0.9 }),
  sc('極の冬（極夜・昼）', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.0, year: 0.75, tilt: 60, lat: 0.9 }),
  sc('長い冬（ゆがんだ軌道）', 'window', 'eco-0', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.25, year: 0.7, tilt: 10, ecc: 0.45, peri: 0.25, lat: 0.47 }),
  sc('赤道の雨季', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.3, year: 0.0, tilt: 40, lat: 0.05 }),
  sc('赤道の乾季', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.3, year: 0.75, tilt: 40, lat: 0.05 }),
  // 92〜：ルール版9 の窓（12/9 夜）：era＝時代・acts＝まだしくみに無い操作のボタンも仮に・sky＝空を開く・marks＝効き目のしるし・wx＝押した手ごたえ（押した時刻）
  //   under＝海の底のコロニー（1 浅い・deep 深い）・tapSel＝撮る前にさわる所（#proj＝床の投影機で年表）・away＝留守（おかえり）
  sc('時代のボタン・惑星', 'window', 'land-rock-0', { gather: 300, form: 'rock', ticks: 30 }, { time: 0.3, era: 'planet', acts: 1 }),
  sc('時代のボタン・生命', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.3, era: 'life', acts: 1 }),
  sc('時代のボタン・文明', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.3, era: 'civ', acts: 1 }),
  sc('空を開いた所', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.3, era: 'civ', acts: 1, sky: 1 }),
  sc('しるしの光（夕方）', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.7, era: 'civ', acts: 1, marks: 'nurture,wisdom,explore,rain' }),
  sc('押した手ごたえ・育む', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.3, era: 'life', acts: 1, wx: 'nurture', wait0: 1800 }),
  sc('押した手ごたえ・知恵', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.75, era: 'civ', acts: 1, wx: 'wisdom', wait0: 1800 }),
  sc('AIのおかえり', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.3, away: 12 * 60e3, wait0: 6000 }),
  sc('AIの年表', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.3, tapSel: '#proj', wait: 1400 }),
  sc('海の底（浅い）', 'window', 'v6i-1', { gather: 300, form: 'ice', ticks: 16000 }, { time: 0.35, under: '1' }),
  sc('海の底（深い）', 'window', 'v6i-6', { gather: 300, form: 'ice', ticks: 16000 }, { time: 0.35, under: 'deep' }),
  sc('海の底（冬の氷）', 'window', 'eco-6', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.15, under: '1', tilt: 40, lat: 0.6, year: 0.75 }),
  // 104〜：星の危機（ルール版9 の2回め）：crisis＝種類・stage＝omen（予兆）｜peak（山場）・cp＝進み 0〜1・avert＝防いだ光（URL と同じ・しくみの値を仮に）
  //   then＝しくみを本当に進めて くだける（shatter・late）・星屑（dust）・生まれかけ（forming）・生まれかわった星（reborn）
  ...['sun', 'asteroid', 'core', 'hot', 'ice'].map((k) => sc(`危機の予兆・${{ sun: '太陽', asteroid: '星', core: '星の芯', hot: '暑さ', ice: '寒さ' }[k]}`, 'window', ...(k === 'hot' ? ['eco-3', { gather: 300, form: 'rock', ticks: 12000 }] : k === 'ice' ? ['land-rock-3', { gather: 300, form: 'rock', ticks: 6000 }] : ['v6-2', { gather: 300, form: 'rock', ticks: 16000 }]), { time: k === 'asteroid' ? 0.88 : 0.35, season: 1, crisis: k, stage: 'omen', cp: 0.8 })),
  sc('危機の山場・星（流れ星）', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.8, season: 1, crisis: 'asteroid', stage: 'peak', cp: 0.7 }),
  sc('危機の山場・地ゆれ', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.35, season: 1, crisis: 'core', stage: 'peak', cp: 0.6, wait0: 3000 }),
  sc('危機を防いだ（町の上の光）', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.7, season: 1, avert: 1 }),
  sc('くだける（窓）', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'shatter' }, { time: 0.4, season: 1, wait0: 2000 }),
  sc('くだける（宇宙へ）', 'space', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'late' }, { wait0: 2500, revealed: true }),
  sc('星屑にもどった（前の星のかけら）', 'space', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'dust' }, { revealed: true }),
  sc('2回めの生まれかけ', 'space', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'forming' }, { revealed: true }),
  sc('生まれかわった星に降りた', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'reborn' }, { time: 0.35, season: 1 }),
  sc('生まれかわった海の底', 'window', 'v6i-1', { gather: 300, form: 'ice', ticks: 16000, then: 'reborn' }, { time: 0.35, season: 1, under: '1' }),
  sc('星の回の年表', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'reborn' }, { time: 0.35, tapSel: '#proj', wait: 1400 }),
  sc('海の底の危機（寒さ・地ゆれ）', 'window', 'v6i-1', { gather: 300, form: 'ice', ticks: 16000 }, { time: 0.35, under: '1', crisis: 'ice', stage: 'peak', cp: 0.5, wait0: 2600 }),
  // 120〜（12/10）：留守のあいだを進めている間の くもり・海の底で 温める・冷やす・雨
  sc('8時間の留守（くもっている間）', 'window', 'land-rock-0', { gather: 300, form: 'rock', ticks: 2000 }, { time: 0.3, away: 8 * 3600e3, wait0: 700 }),
  sc('海の底で温める', 'window', 'v6i-1', { gather: 300, form: 'ice', ticks: 16000 }, { time: 0.35, under: '1', wx: 'warm' }),
  sc('海の底で冷やす', 'window', 'v6i-1', { gather: 300, form: 'ice', ticks: 16000 }, { time: 0.35, under: '1', wx: 'cool' }),
  sc('海の底で雨', 'window', 'v6i-1', { gather: 300, form: 'ice', ticks: 16000 }, { time: 0.35, under: '1', wx: 'rain' }),
  // 124〜（12/10・ルール版11）：見た目が環境に合っていく（まえ・あと）・気候に合わせた家・しずかな村
  sc('見た目の変化・まえ', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.4, season: 1 }),
  sc('見た目の変化・大きく・殻・とげ', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000, then: 'v11:adapt:big,big,shell,spikes' }, { time: 0.4, season: 1 }),
  sc('見た目の変化・しろっぽく・えり', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000, then: 'v11:adapt:pale,frill,big' }, { time: 0.4, season: 1 }),
  sc('気候の家・暑い', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'v11:clim:hot' }, { time: 0.35, season: 1 }),
  sc('気候の家・寒い', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'v11:clim:cold' }, { time: 0.35, season: 1 }),
  sc('気候の家・雨', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'v11:clim:wet' }, { time: 0.35, season: 1 }),
  sc('気候の家・かわき', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'v11:clim:dry' }, { time: 0.35, season: 1 }),
  sc('しずかな村', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'v11:dormant' }, { time: 0.35, season: 1 }),
  // 132〜（12/10・ルール版12）：くもりの水のすじと「まってね」・親の階層（大気・生命・文明）・町の前の文明
  sc('8時間の留守（水のすじ・まってね）', 'window', 'land-rock-0', { gather: 300, form: 'rock', ticks: 2000 }, { time: 0.3, away: 8 * 3600e3, wait0: 3200 }),
  sc('親のボタン・文明の時代', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.3 }),
  sc('生命を開いた所（文明の時代）', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.3, menu: 'life' }),
  sc('町の前の文明（かしこい命）', 'window', 'a3', { gather: 300, form: 'rock', ticks: 4000 }, { time: 0.3 }),
  sc('町の前の文明を開いた所', 'window', 'a3', { gather: 300, form: 'rock', ticks: 4000 }, { time: 0.3, menu: 'civ' }),
  sc('町の前の知恵の手ごたえ', 'window', 'a3', { gather: 300, form: 'rock', ticks: 4000 }, { time: 0.3, menu: 'civ', wx: 'wisdom', wait0: 1800 }),
  // 138〜（12/10・ルール版14）：体型 その2・背中の板・光る器官・頭が2つ（窓にいる系統の体を かえて見る）
  sc('はねる子・もぐる子・虫', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000, then: 'v11:body:hopper,digger,insect' }, { time: 0.4, season: 1 }),
  sc('ちょうちょ・コウモリ・けだま', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000, then: 'v11:body:insect+wing,bat+wing,fluff' }, { time: 0.4, season: 1 }),
  sc('夜：コウモリ・ホタル・ちょうちん', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000, then: 'v11:body:bat+wing,insect+lamp,quad+lamp' }, { time: 0.85, season: 1 }),
  sc('恐竜：二足・背中の板・頭が2つ', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000, then: 'v11:body:theropod,quad+plate,quad+neck2' }, { time: 0.4, season: 1 }),
  // 142〜（12/12 しょーくん「窓の絵を足す」）：手ごたえの弱かったボタン（雨・広げる・温める）の地面の手ごたえ（land/touch-land.js）
  sc('雨の手ごたえ（水たまり）', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000 }, { time: 0.4, season: 1, wx: 'rain', wait0: 4500 }),
  sc('広げるの手ごたえ（足あと・芽）', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000 }, { time: 0.4, season: 1, wx: 'spread', wait0: 2300 }),
  sc('冬に温める（雪どけ・花）', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.12, season: 3, tilt: 45, lat: 0.45, wx: 'warm', wait0: 5000 }),
  sc('寒さの危機で温める（氷のふち）', 'window', 'land-rock-3', { gather: 300, form: 'rock', ticks: 6000 }, { time: 0.35, season: 1, crisis: 'ice', stage: 'omen', cp: 0.8, wx: 'warm', wait0: 5000 }),
  sc('海の底で広げる', 'window', 'v6i-1', { gather: 300, form: 'ice', ticks: 16000 }, { time: 0.35, under: '1', wx: 'spread', wait0: 3800 }),
  // 147〜（12/12 しょーくん「生物がいろんな動作やアクションを」）：moves＝その動きを すぐ・くり返し（?moves）・only＝その体型だけ窓に出す（まわりを少なく・群れは2体まで）。地ゆれは しくみのまま
  sc('動き：鳥・ヘビ・カエル', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000, then: `v11:body:avian,hopper,${Array(10).fill('serpent')}` }, { time: 0.4, season: 1, moves: 'perch,tongue,coil', only: 'avian,hopper,serpent', wait0: 2500 }),
  sc('動き：恐竜・けだま・四つ足', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000, then: `v11:body:theropod,fluff,${Array(10).fill('quad')}` }, { time: 0.4, season: 1, moves: 'roar,roll,wag', only: 'theropod,fluff,quad', wait0: 2500 }),
  sc('動き：コウモリ・虫（昼）', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000, then: 'v11:body:bat+wing,insect+wing' }, { time: 0.4, season: 1, moves: 'hang,flower', only: 'bat,insect', wait0: 3000 }),
  sc('動き：もぐる子・四つ足（のび）', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000, then: 'v11:body:digger,quad' }, { time: 0.4, season: 1, moves: 'mound,stretch', only: 'digger,quad', wait0: 2500 }),
  sc('動き：かしこい命（石で木の実）', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000, then: 'v11:body:quad,quad+sap' }, { time: 0.4, season: 1, moves: 'tool', only: 'quad', wait0: 2500 }),
  sc('動き：雨やどり', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000, then: `v11:body:theropod,fluff,${Array(10).fill('quad')}` }, { time: 0.35, season: 1, wx: 'rain', moves: 'shelter', only: 'quad,theropod', wait0: 5000 }),
  sc('動き：暑い日の水浴び', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000 }, { time: 0.45, season: 1, wx: 'warm', moves: 'bathe', wait0: 2500 }),
  sc('動き：雪ではしゃぐ', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000, then: `v11:body:theropod,fluff,${Array(10).fill('quad')}` }, { time: 0.12, year: 0.75, tilt: 40, lat: 0.5, life: 'stay', moves: 'frolic', only: 'quad,fluff', wait0: 2500 }),
  sc('動き：オーロラを見上げる', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000, then: `v11:body:theropod,fluff,${Array(10).fill('quad')}` }, { time: 0.0, year: 0.75, tilt: 60, lat: 0.9, moves: 'gaze', only: 'quad,theropod', wait0: 2500 }),
  sc('動き：地ゆれで びっくり', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000, then: `v11:body:theropod,fluff,${Array(10).fill('quad')}` }, { time: 0.35, season: 1, crisis: 'core', stage: 'peak', cp: 0.6, only: 'quad,theropod', wait0: 1200 }),
  sc('動き：追いかけっこ・求愛ダンス（春）', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000, then: `v11:body:theropod,fluff,${Array(10).fill('quad')}` }, { time: 0.35, season: 0, life: 'pair', moves: 'court,tag', only: 'quad', wait0: 2500 }),
  // 158〜（12/13・ルール版17 しょーくん「町が星を変える→次の命・命が景色を変える」）：町と命が変えた土地（land/marks.js）
  sc('町の土地：畑・ため池・石の道', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'v11:land:field=0.8,pond=0.6,road=0.8' }, { time: 0.4, season: 1 }),
  sc('木を切る町：切り株・かわいた土地', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'v11:land:cut=0.8,field=0.4' }, { time: 0.4, season: 1 }),
  sc('町のあと：花の畑・芽の出た切り株・古い道', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'v11:land:field=0.6,cut=0.5,road=0.3,nociv=1' }, { time: 0.4, season: 0 }),
  sc('群れの草原', 'window', 'v5-4', { gather: 300, form: 'rock', ticks: 14000, then: 'v11:land:meadow=1' }, { time: 0.4, season: 1 }),
  sc('夜の海が光る', 'window', 'land-rock-0', { gather: 300, form: 'rock', ticks: 12000, then: 'v11:land:lamp=1' }, { time: 0.9, season: 1 }),
  // 163〜（12/13 その2）：写すの窓の切り方（空の高い物も入る）・主役は町をつくった子
  sc('写す（遺跡と浮く島）', 'window', 'land-mystic-5', { gather: 300, form: 'mystic', ticks: 16000, calm: true }, { time: 0.45, tap: '写す', wait: 4500, card: true }),
  sc('写す（光る湖・夜）', 'window', 'rare-18', { gather: 300, form: 'rock', ticks: 3000 }, { time: 0.82, tap: '写す', wait: 4500, card: true }),
  sc('写す（町の多い星）', 'window', 'v6-5', { gather: 300, form: 'rock', ticks: 16000 }, { time: 0.4, tap: '写す', wait: 4500, card: true }),
  // 166〜（12/14・ルール版18 しょーくん「1〜3をバランスよく」）：町のけむりとすす・すすの色の子・前の星の遺跡
  sc('すすの土地（けむりの町）', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'v11:land:soot=0.8,smoke=5' }, { time: 0.4, season: 1 }),
  sc('すすの色の子', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'v11:land:soot=0.8,darken=2' }, { time: 0.4, season: 1 }),
  sc('前の星の遺跡（生まれかわった星）', 'window', 'v6-2', { gather: 300, form: 'rock', ticks: 16000, then: 'reborn' }, { time: 0.4, season: 1 }),
  // 169〜（12/14 ルール版21 しょーくん「生命の多様性」の③）：新しい体型（見た目だけ）と 得意技（moves＝すぐ・くり返し・only＝その体型だけ）
  sc('新しい体型：カメ・カタツムリ・ヤドカリ', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000, then: 'v11:body:turtle+shell,snail+shell,hermit+shell' }, { time: 0.4, season: 1, only: 'turtle,snail,hermit' }),
  sc('新しい体型：ヒトデ・タコ・多足', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000, then: 'v11:body:starfish,octopus+tent,myriapod' }, { time: 0.4, season: 1, only: 'starfish,octopus,myriapod' }),
  sc('新しい体型：空の クラゲ（夜）', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000, then: 'v11:body:jelly+tent,jelly,jelly' }, { time: 0.85, season: 1, moves: 'glow', only: 'jelly' }),
  sc('動き：殻に かくれる・まるくなる', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000, then: 'v11:body:turtle+shell,snail+shell,myriapod' }, { time: 0.4, season: 1, moves: 'hide', only: 'turtle,snail,myriapod', wait0: 2500 }),
  sc('動き：タコの すみ・ヒトデ ころころ', 'window', 'eco-3', { gather: 300, form: 'rock', ticks: 12000, then: 'v11:body:octopus+tent,starfish,hermit+shell' }, { time: 0.4, season: 1, moves: 'ink,roll', only: 'octopus,starfish', wait0: 2500 }),
];
