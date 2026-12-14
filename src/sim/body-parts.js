// ルール版20：体の部品（見た目だけ）と 星ごとの部品のくせ（12/14 しょーくん「生命の多様性」の②・「環境に少し合う」）
//   部品の遺伝子（src/art/creature-parts3.js の PART20_KEYS：耳・触角・目の数・口・しっぽの先・もよう・毛）は しくみの働きに入れない
//   （traits・合いかた・まとめる・見た目が合っていく は前と同じ）。だから町・テンポ・体型のかたよりは前と同じ
//   星ごとに 2〜3この「目じるしの部品」があり、子は親の部品から くせの向きへ少しずつよる。まれに跳ぶ子もいる
//   そのうえで、すむ所と生き方に少しだけ合う（寒い→毛・暑い→大きい耳・水→ヒレのしっぽ・肉食→きば・暗い→光る触角 など）
//   くせは星の key だけで決まる（保存しない・① の くせとは別の乱数の系列 life-bias20）。生まれ変わった星は くせも新しい
import { makeRng, clamp } from '../core/rng.js';
import { COEF } from './params.js';

export const PART_GROUPS = ['ear', 'ant', 'eye', 'mouth', 'tail', 'pat', 'fur'];
// 部品ごとの遺伝子：k＝大きさ（0〜1・ないとき 0＝描かない。目は 0.5＝前と同じ）・f＝形（整数・ないとき 0）
const AMT = { ear: 'earK', ant: 'antK', eye: 'eyeN', mouth: 'mouK', fur: 'furK' };
const FORM = { ear: ['earF', 4], ant: ['antF', 4], mouth: ['mouF', 4], tail: ['tailF', 5], pat: ['patF', 4] }; // tail・pat の形は 1 から（0＝前と同じ）
const ZERO = { ear: 0, ant: 0, eye: 0.5, mouth: 0, fur: 0 };
const r2 = (v) => Math.round(v * 100) / 100;
const BIAS = new Map();

// 星のくせ：目じるしの部品（2〜3こ）は はっきり・ほかは ほとんど出ない
export function partsBias(key, S = COEF.parts) {
  const ck = `${key}|${S.strong}|${S.soft}|${S.three}`;
  if (BIAS.has(ck)) return BIAS.get(ck);
  const r = makeRng('life-bias20', key ?? '');
  const order = PART_GROUPS.map((g) => [g, r.next()]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  const sigN = r.chance(S.three) ? 3 : 2, t = {};
  order.forEach((g, i) => {
    const sig = i < sigN, fn = FORM[g]?.[1] ?? 0, base = g === 'tail' || g === 'pat' ? 1 : 0;
    const f = fn ? base + r.int(0, fn - 1) : 0;
    let k;
    if (g === 'eye') k = sig ? (r.chance(0.5) ? r.range(0.04, 0.16) : r.range(0.84, 0.96)) : 0.5;
    else if (g === 'tail' || g === 'pat') k = sig ? 1 : 0;
    else k = sig ? r.range(S.strong[0], S.strong[1]) : r.range(0, S.soft);
    t[g] = { k: r2(k), f, sig };
  });
  if (BIAS.size > 200) BIAS.clear();
  BIAS.set(ck, t);
  return t;
}

// すむ所と生き方からの「少しだけ合う」向き（しくみの値を読むだけ・変えない）。k は大きさへの足し（-1〜1）・f は合う形
function envPush(genome, t) {
  const d = genome.dna || {}, tc = genome.tempCenter ?? 15;
  const cold = clamp((8 - tc) / 16, 0, 1), hot = clamp((tc - 24) / 12, 0, 1), wet = clamp(t?.aquatic ?? 0, 0, 1);
  const dark = (d.parts || []).some((q) => q && q.t === 'lamp' && q.s >= 0.15) ? 1 : 0, meat = t?.meat ?? genome.meat ?? 0;
  const o = {
    ear: { k: hot * 0.6 - cold * 0.4 - wet * 0.6 },
    fur: { k: cold * 0.7 - hot * 0.4 - wet * 0.5 },
    ant: { k: dark * 0.6 + wet * 0.15, f: dark ? 2 : null },
    eye: { k: dark * 0.5 },
    mouth: { k: meat > 0.55 ? 0.4 : (t?.photo ?? 0) > 0.5 ? -0.4 : 0, f: meat > 0.55 ? 0 : meat < 0.25 && (t?.size ?? 0) > 0.55 ? 1 : null },
    tail: { f: wet > 0.5 ? 4 : t?.social === 'herd' ? 1 : (t?.defense ?? 0) > 0.6 ? 2 : null },
    pat: { f: wet > 0.5 ? 4 : (t?.camo ?? 0) > 0.6 ? 2 : (t?.colorful ?? 0) > 0.6 ? 3 : null },
  };
  return o;
}

const numOr = (v, z) => (typeof v === 'number' ? clamp(v, 0, 1) : z);
const intOr = (v, n, lo) => (Number.isInteger(v) && v >= lo && v < lo + n ? v : null);

// 新しい系統の部品：root（はじめの命）は くせのそば・ほかは 受けついだ部品（まざる子は相手と半分ずつ）から くせへ少しよる・すむ所に少し合う
export function partsChild(dna, { root = false, mate = null, bias, r, boost = 1, genome = null, t = null, S = COEF.parts }) {
  const o = { ...dna }, env = genome ? envPush(genome, t) : {};
  for (const g of PART_GROUPS) {
    const b = bias ? bias[g] : null, e = env[g] || {};
    if (AMT[g]) {
      const key = AMT[g], z = ZERO[g], bk = clamp((b ? b.k : z) + (e.k || 0) * S.env, 0, 1); // めざす値＝星のくせ＋すむ所（少し・たまらない）
      let v;
      if (root) v = bk + r.range(-S.start, S.start);
      else {
        v = mate ? (numOr(dna[key], z) + numOr(mate[key], z)) / 2 : numOr(dna[key], z);
        v += (bk - v) * S.pull + r.range(-S.noise, S.noise) * boost;
        if (r.chance(S.jump * boost)) v = r.next();
      }
      o[key] = r2(clamp(v, 0, 1));
    }
    if (FORM[g]) {
      const [key, n] = FORM[g], lo = g === 'tail' || g === 'pat' ? 1 : 0, bf = b ? b.f : lo;
      let f;
      if (root) f = b && (b.sig || (lo === 0) || r.chance(S.stray)) ? bf : 0;
      else {
        const mine = intOr(dna[key], n, lo), theirs = mate ? intOr(mate[key], n, lo) : null;
        f = theirs != null && r.chance(0.5) ? theirs : mine;
        if (f == null) f = lo === 0 ? bf : 0;
        if (b?.sig && r.chance(S.pull)) f = bf;
        else if (b && !b.sig && lo === 1 && f && r.chance(S.pull * 0.5)) f = 0; // 目じるしでない しっぽの先・もようは 少しずつ消える
        if (r.chance(S.jump * boost)) f = lo === 0 ? r.int(0, n - 1) : r.chance(0.5) ? 0 : r.int(1, n);
      }
      if (e.f != null && !b?.sig && r.chance(S.envF)) f = e.f; // すむ所に合う形（目じるしの部品は かえない）
      o[key] = f;
    }
  }
  return o;
}
