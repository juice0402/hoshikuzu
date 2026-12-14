// ルール版21：体型 その3（見た目だけ）と 星ごとの体型のくせ（12/14 しょーくん「生命の多様性」の③・「タコもカメもヤドカリもたくさん！」）
//   クラゲ・カタツムリ・多足・ヒトデ・タコ・カメ・ヤドカリ（絵は src/art/creature-plans3.js）。しくみの体は もとの体型のまま
//   （dna.form21 は plainDna で のぞく＝traits・合いかた・見た目が合っていく は前と同じ＝町・テンポ・体型のかたよりは前と同じ）
//   進化でだけ出る（はじめの命には つかない）・もとの体型が合う子だけ（creature.js の FORM_BASE）・体の部位が合うほど なりやすい
//   星ごとに 2〜3この「目じるしの体型」があり、その星では はっきり出る（12/14「B はっきり」）。ほかの体型も まれに跳ぶ。子は親の体型を受けつぐ
//   くせは星の key だけで決まる（保存しない・乱数の系列 life-bias21）。生まれ変わった星は くせも新しい
import { makeRng, clamp } from '../core/rng.js';
import { FORMS, FORM_BASE, formOf } from '../art/creature.js';
import { COEF } from './params.js';

const BIAS = new Map();
// 星のくせ：目じるしの体型（2こ、three の割合で3こ）
export function formsBias(key, S = COEF.form) {
  const ck = `${key}|${S.three}`;
  if (BIAS.has(ck)) return BIAS.get(ck);
  const r = makeRng('life-bias21', key ?? '');
  const order = FORMS.map((f) => [f, r.next()]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  const n = r.chance(S.three) ? 3 : 2, t = Object.fromEntries(FORMS.map((f) => [f, order.indexOf(f) < n]));
  if (BIAS.size > 200) BIAS.clear();
  BIAS.set(ck, t);
  return t;
}

// 体の部位・すむ所が その体型に どれだけ合うか（0〜1・しくみの値を読むだけ）
const amount = (P, t) => P.filter((x) => x && x.t === t && x.s >= 0.15).reduce((a, x) => a + x.s * Math.min(3, x.n || 1) * (x.sym ? 2 : 1), 0);
export function formFit(form, dna, genome = null, t = null) {
  const P = dna.parts || [], has = (k, v = 1) => clamp(amount(P, k) / v, 0, 1), sz = ((dna.bodyW ?? 0.5) + (dna.bodyH ?? 0.5)) / 2, wet = clamp(t?.aquatic ?? 0, 0, 1);
  switch (form) {
    case 'jelly': return clamp(0.45 + has('tentacle', 1.2) * 0.5 - has('wing', 1) * 0.6, 0, 1);
    case 'snail': return clamp(0.25 + has('shell', 0.6) * 0.7 - has('arm', 1) * 0.4 + (1 - wet) * 0.15, 0, 1);
    case 'myriapod': return clamp(has('leg', 6) * 0.7 + (sz <= 0.45 ? 0.3 : 0), 0, 1);
    case 'starfish': return clamp(0.2 + Math.max(has('spike', 1), has('arm', 1)) * 0.5 + wet * 0.3 - has('shell', 0.6) * 0.3 - has('tentacle', 1) * 0.3, 0, 1);
    case 'octopus': return clamp(has('tentacle', 1.5) * 0.6 + wet * 0.2 + clamp(genome?.brainPotential ?? 0, 0, 1) * 0.2 - has('shell', 0.6) * 0.3, 0, 1);
    case 'turtle': return clamp(has('shell', 0.6) * 0.8 + clamp(t?.defense ?? 0, 0, 1) * 0.2, 0, 1);
    case 'hermit': return clamp(has('shell', 0.6) * 0.5 + has('arm', 0.8) * 0.4 + (sz <= 0.45 ? 0.1 : 0), 0, 1);
    default: return 0;
  }
}

// 新しい系統の体型：root（はじめの命）は もとの体型のまま。子は親の体型を受けつぎ（keep）、ときどき えらびなおす
//   えらびなおす時：もとの体型が合う体型ごとに「目じるしなら fav・ほかは rare」×（fit0＋合う度合い）。合計（max まで）の割合で どれかになる
export function formChild(dna, { root = false, bias = null, r, boost = 1, genome = null, t = null, S = COEF.form }) {
  const o = { ...dna };
  delete o.form21;
  if (root) return o;
  const cur = formOf(dna);
  if (cur && r.chance(S.keep)) { o.form21 = cur; return o; }
  const cands = FORMS.filter((f) => FORM_BASE[f].includes(dna.bodyPlan));
  if (!cands.length) return o;
  const w = cands.map((f) => (bias?.[f] ? S.fav : S.rare * boost) * (S.fit0 + formFit(f, dna, genome, t)));
  const tot = w.reduce((a, b) => a + b, 0), roll = r.next();
  if (roll >= Math.min(S.max, tot)) return o;
  let x = r.next() * tot;
  for (let i = 0; i < cands.length; i++) { x -= w[i]; if (x <= 0 || i === cands.length - 1) { o.form21 = cands[i]; break; } }
  return o;
}
