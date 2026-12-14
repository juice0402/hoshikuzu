// ルール版22（12/14 しょーくん「A と B を徹底的に」）：絵で見えている 体つき（ルール版19）と 部品（ルール版20）を ことばにする
//   名前（sim/naming.js）とホログラム（view/creature-info.js）が使う。絵と同じ決め方（drawBits・look20Of）＝見えない物は言わない
//   見た目だけ・しくみは見ない・乱数なし
import { clamp } from '../core/rng.js';
import { drawBits, SHAPE_KEYS, VISIBLE } from './creature.js';
import { look20Of } from './creature-parts3.js';

// つり合いが 絵に出る体型（creature-plans*.js が d.legLen・d.neck・d.bm・d.lw・d.hump・d.po を使う体型）
const SHAPE_VIS = {
  legK: ['avian', 'biped', 'quad', 'theropod'],
  neckK: ['avian', 'biped', 'quad', 'theropod'],
  bodyK: ['avian', 'biped', 'fish', 'quad', 'serpent', 'theropod', 'myriapod', 'snail', 'turtle'],
  limbW: ['avian', 'biped', 'quad', 'theropod', 'serpent', 'myriapod', 'turtle'],
  taper: ['avian', 'biped', 'fish', 'quad', 'theropod'],
  poise: ['avian', 'quad', 'theropod', 'hermit', 'snail', 'turtle'],
};
const SHOW = 0.2; // まん中（0.5）から これだけ はなれたら「目立つ」
const num = (dna, k) => (typeof dna[k] === 'number' ? clamp(dna[k], 0, 1) : 0.5);

// DNA → { plan, shape: [{ k, up, amt }]（目立つ順）, parts: [{ g, f, s }]（目立つ順） }
export function lookFacts(dna) {
  if (!dna) return { plan: null, shape: [], parts: [] };
  const { plan, d, P } = drawBits(dna), shape = [], parts = [];
  for (const k of SHAPE_KEYS) {
    if (!(k in dna) || !SHAPE_VIS[k].includes(plan)) continue;
    const v = num(dna, k) - 0.5;
    let ok = Math.abs(v) >= SHOW;
    if (k === 'legK') ok = ok && d.legLen > 0;
    if (k === 'neckK') ok = ok && d.neck > 0 && (v > 0 || (dna.neckDev ?? 0) >= VISIBLE);
    if (k === 'limbW') ok = d.lw !== 0 && (['serpent', 'myriapod', 'turtle'].includes(plan) || d.legLen > 0 || d.arm > 0);
    if (k === 'taper') ok = ok && d.hump !== 0;
    if (k === 'poise') ok = Math.abs(d.po) >= 2;
    if (ok) shape.push({ k, up: v > 0, amt: Math.abs(v) });
  }
  shape.sort((a, b) => b.amt - a.amt || SHAPE_KEYS.indexOf(a.k) - SHAPE_KEYS.indexOf(b.k));
  const L = look20Of(dna, plan, P);
  if (L) {
    const q = L.parts || {};
    if (q.ear20) parts.push({ g: 'ear', f: q.ear20.f, s: q.ear20.s * 1.2 });
    if (q.fur20) parts.push({ g: 'fur', f: 0, s: q.fur20.s * 1.1 });
    if (q.tail20) parts.push({ g: 'tail', f: q.tail20.f, s: 0.9 });
    if (q.ant20) parts.push({ g: 'ant', f: q.ant20.f, s: q.ant20.s });
    if (q.mouth20) parts.push({ g: 'mouth', f: q.mouth20.f, s: q.mouth20.s * 0.9 });
    if (L.eye && (dna.eyeDev ?? 0) >= VISIBLE) parts.push({ g: 'eye', f: L.eye, s: 1 }); // 目のない子は 目の数も なし（絵と同じ）
    if (L.pat && (dna.warn ?? 0) < 0.35) parts.push({ g: 'pat', f: L.pat, s: 0.8 }); // 警告色の子は もようが 警告色の形（絵と同じ）
  }
  parts.sort((a, b) => b.s - a.s);
  return { plan, shape, parts };
}

// ホログラムのことば（ひらがな・フォントにある漢字だけ）
// つり合い：[つなぐ形, おわりの形, 名詞の形]（up＝値が大きい向き）
const SHAPE_SAY = {
  legK: { up: ['あしが ながく', 'あしが ながい', 'ながい あし'], down: ['あしが みじかく', 'あしが みじかい', 'みじかい あし'] },
  neckK: { up: ['くびが ながく', 'くびが ながい', 'ながい くび'], down: ['くびが みじかく', 'くびが みじかい', 'みじかい くび'] },
  bodyK: { up: ['どうが ながく', 'どうが ながい', 'ながい どう'], down: ['どうが みじかく', 'どうが みじかい', 'みじかい どう'] },
  limbW: { up: ['てあしが ふとく', 'てあしが ふとい', 'ふとい てあし'], down: ['てあしが ほそく', 'てあしが ほそい', 'ほそい てあし'] },
  taper: { up: ['おしりが おおきく', 'おしりが おおきい', 'おおきな おしり'], down: ['むねが あつく', 'むねが あつい', 'あつい むね'] },
  poise: { up: ['あたまを たかく もたげ', 'あたまを たかく もたげる', 'たかく もたげた あたま'], down: ['あたまを ひくく さげ', 'あたまを ひくく さげる', 'ひくく さげた あたま'] },
};
const BODY_SAY = { up: ['からだが ながく', 'からだが ながい', 'ながい からだ'], down: ['からだが みじかく', 'からだが みじかい', 'みじかい からだ'] }; // ヘビ：胴＝体
const THICK_SAY = { up: ['からだが ふとく', 'からだが ふとい', 'ふとい からだ'], down: ['からだが ほそく', 'からだが ほそい', 'ほそい からだ'] }; // ヘビ：手足の太さ＝体の太さ
const LEGW_SAY = { up: ['あしが ふとく', 'あしが ふとい', 'ふとい あし'], down: ['あしが ほそく', 'あしが ほそい', 'ほそい あし'] }; // 多足・カメ
export function shapeSay(f, plan) {
  const set = f.k === 'bodyK' && plan === 'serpent' ? BODY_SAY : f.k === 'limbW' && plan === 'serpent' ? THICK_SAY : f.k === 'limbW' && (plan === 'myriapod' || plan === 'turtle') ? LEGW_SAY : SHAPE_SAY[f.k];
  return set[f.up ? 'up' : 'down'];
}
const PART_SAY = {
  ear: ['とがった みみ', 'まるい みみ', 'たれた みみ', 'ながい みみ'],
  ant: ['のびた しょっかく', 'まいた しょっかく', 'ひかる しょっかく', 'ふさの しょっかく'],
  mouth: ['するどい きば', 'ながい くち', 'ストローの くち', 'にっこり くち'],
  tail: ['', 'ふさふさの しっぽ', 'こんぼうの しっぽ', 'まいた しっぽ', 'ヒレの しっぽ', 'ふたまたの しっぽ'],
  pat: ['', 'しまもよう', 'ぶちもよう', 'みずたまもよう', 'しろい おなか'],
};
export function partSay(p) {
  if (p.g === 'fur') return 'りっぱな たてがみ';
  if (p.g === 'eye') return p.f === 'one' ? 'おおきな ひとつ目' : 'たくさんの 目';
  return PART_SAY[p.g]?.[p.f] || '';
}

// 名前の部品（カタカナ）：look（体つき・部品）と mark（もよう）と eye（目の数＝部位の所）
const SHAPE_NAME = { legK: ['ズングリ', 'アシナガ'], neckK: ['', 'クビナガ'], bodyK: ['マル', 'ドウナガ'], limbW: ['ホソ', 'フト'], taper: ['', ''], poise: ['', 'ノッポ'] };
const PART_NAME = {
  ear: ['トガリミミ', 'マルミミ', 'タレミミ', 'ミミナガ'], ant: ['ヒゲ', 'マキヒゲ', 'ヒカリヒゲ', 'フサヒゲ'], mouth: ['キバ', 'クチナガ', 'スイクチ', 'ニコ'],
  tail: ['', 'フサオ', 'コンボウ', 'マキオ', 'ヒレオ', 'フタマタ'],
};
const PAT_NAME = ['', 'シマ', 'ブチ', 'ミズタマ', 'ハラジロ'];
export const LOOK_WORDS = new Set([...Object.values(SHAPE_NAME).flat(), ...Object.values(PART_NAME).flat(), 'タテガミ', 'ヒトツメ', 'ヤツメ'].filter(Boolean));
// いちばん目立つ 体つきか部品の名前（つり合いは まん中から遠いほど・部品は大きいほど）。もようと目の数は べつ
export function lookNames(facts) {
  const c = [];
  for (const f of facts.shape) { const w = SHAPE_NAME[f.k][f.up ? 1 : 0]; if (w) c.push([w, 0.6 + f.amt * 1.2]); }
  for (const p of facts.parts) {
    const w = p.g === 'fur' ? 'タテガミ' : PART_NAME[p.g]?.[p.f];
    if (w) c.push([w, 0.4 + p.s]);
  }
  c.sort((a, b) => b[1] - a[1]);
  const pat = facts.parts.find((p) => p.g === 'pat'), eye = facts.parts.find((p) => p.g === 'eye');
  return { looks: c.map((x) => x[0]), mark: pat ? PAT_NAME[pat.f] || '' : '', eye: eye ? (eye.f === 'one' ? 'ヒトツメ' : 'ヤツメ') : '' };
}

// 親と子の見た目が どれだけ大きく変わったか（体型が変わる・つり合いが跳ぶ・部品の形が かわる／生える／なくなる）。1.5 からが「大きく変わった」（naming.js の JUMP）
export function lookJump(pd, cd) {
  const a = lookFacts(pd), b = lookFacts(cd);
  if (a.plan !== b.plan) return 3;
  let sc = 0;
  for (const k of SHAPE_KEYS) {
    if (!SHAPE_VIS[k].includes(b.plan) || !(k in cd)) continue;
    const vis = a.shape.some((f) => f.k === k) || b.shape.some((f) => f.k === k);
    if (vis) sc += Math.min(1.5, Math.abs(num(cd, k) - num(pd, k)) / 0.3);
  }
  const key = (p) => `${p.g}:${p.f}`;
  for (const p of b.parts) { const q = a.parts.find((x) => x.g === p.g); sc += !q ? 0.7 : key(q) !== key(p) ? 1 : 0; }
  for (const q of a.parts) if (!b.parts.some((x) => x.g === q.g)) sc += 0.7;
  return sc;
}
