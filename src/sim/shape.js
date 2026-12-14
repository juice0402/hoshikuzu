// ルール版19：体のつり合い（見た目だけ）と 星ごとの顔ぶれのくせ
//   つり合いの遺伝子（src/art/creature.js の SHAPE_KEYS：脚の長さ・首の長さ・手足の太さ・胴のかたち・頭の高さ）は しくみの働きに入れない
//   （traits・合いかた・まとめる・見た目が合っていく は前と同じ）。だから町・テンポ・体型のかたよりは前と同じ
//   星ごとに「くせ」があり、子は親の値から くせの向きへ少しずつよる（その星らしい顔ぶれ）。まれに大きく跳ぶ子もいる（予想できなさ）
//   くせは星の key だけで決まる（保存しない）。生まれ変わった星は くせも新しい＝前の星から来た子の すえは、少しずつ新しい星の顔になる
import { makeRng, clamp } from '../core/rng.js';
import { SHAPE_KEYS } from '../art/creature.js';
import { COEF } from './params.js';

const r2 = (v) => Math.round(v * 100) / 100;
const num = (v) => (typeof v === 'number' ? clamp(v, 0, 1) : 0.5);
const BIAS = new Map();

// 星のくせ：2〜3この向きは はっきり（まん中から strong）・ほかは まん中のそば（soft まで）
export function lifeBias(key, S = COEF.shape) {
  const ck = `${key}|${S.strong}|${S.soft}`;
  if (BIAS.has(ck)) return BIAS.get(ck);
  const r = makeRng('life-bias19', key ?? '');
  const order = SHAPE_KEYS.map((k) => [k, r.next()]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  const strong = r.chance(0.5) ? 2 : 3, t = {};
  order.forEach((k, i) => {
    const dir = r.chance(0.5) ? 1 : -1, amt = i < strong ? r.range(S.strong[0], S.strong[1]) : r.range(0, S.soft);
    t[k] = r2(clamp(0.5 + dir * amt, 0.02, 0.98));
  });
  if (BIAS.size > 200) BIAS.clear();
  BIAS.set(ck, t);
  return t;
}

// 新しい系統の つり合い：root（親なし＝はじめの命）は くせのそば・ほかは 受けついだ値（dna にあるもの・まざる子は相手と半分ずつ）から くせへ少しよる
export function shapeChild(dna, { root = false, mate = null, bias, r, boost = 1, S = COEF.shape }) {
  const o = { ...dna };
  for (const k of SHAPE_KEYS) {
    const b = bias ? bias[k] : 0.5;
    let v;
    if (root) v = b + r.range(-S.start, S.start);
    else {
      v = mate ? (num(dna[k]) + num(mate[k])) / 2 : num(dna[k]);
      v += (b - v) * S.pull + r.range(-S.noise, S.noise) * boost;
      if (r.chance(S.jump * boost)) v = r.next();
    }
    o[k] = r2(clamp(v, 0, 1));
  }
  return o;
}
