// 生き物のくらし方と、窓の地域の季節の強さ（しくみの約束の名前を読むのは、この2つの関数だけ）
// しくみ（ルール版8）が出す物：
//   L.traits.winter：'stay'（冬も歩く）｜'sleep'（土にもぐって冬ごもり）｜'migrate'（遠くへ渡る）
//   L.traits.social：'solo'（ひとり）｜'pair'（つがい）｜'herd'（群れ）｜'colony'（巣のまわり）・L.traits.group：1〜8（窓に一度に出す数の目安）
//   v.planet.regions[i].season：その地域の季節の強さ 0〜1（0＝常夏）・v.planet.seasonAmp：星ぜんたい
// 無い時（前の版のしくみ）：winter 'stay'・social は今の決め方（草を食べて協調する系統は群れ・ほかはひとり）・group は今の数・season 0.35
// 確かめ用（デバッグだけ）：URL の ?life=sleep,herd などで窓の生き物みんなに仮に当てる・?amp=0.9 で季節の強さ
const WINTER = ['stay', 'sleep', 'migrate'], SOCIAL = ['solo', 'pair', 'herd', 'colony'];
export const SEASON_DEFAULT = 0.35;
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const dbg = { life: [], amp: null };
export function setLifeDebug(life, amp) {
  dbg.life = String(life || '').split(',').filter(Boolean);
  dbg.amp = amp == null || amp === '' || !Number.isFinite(Number(amp)) ? null : cl(Number(amp));
}

// nNow：いまの決め方の数（草を食べる群れは4まで・ほかは3まで）
export function lifeOf(L, nNow = 1) {
  const t = L.traits || {}, g = L.genome || {};
  let winter = WINTER.includes(t.winter) ? t.winter : 'stay';
  let given = SOCIAL.includes(t.social);
  let social = given ? t.social : (t.meat ?? 0) < 0.3 && (g.cooperation ?? 0) > 0.35 ? 'herd' : 'solo';
  let group = Number.isFinite(t.group) ? cl(Math.round(t.group), 1, 8) : Math.max(1, nNow);
  for (const k of dbg.life) {
    if (WINTER.includes(k)) winter = k;
    if (SOCIAL.includes(k)) { social = k; given = true; if (!Number.isFinite(t.group)) group = Math.max(group, k === 'herd' || k === 'colony' ? 4 : 1); }
  }
  // 窓に出す数：しくみが social を出していれば その形（ひとり1・つがい2・群れと巣は group）。無ければ今の数のまま
  const count = !given ? group : social === 'solo' ? 1 : social === 'pair' ? 2 : group;
  return { winter, social, group, count, given };
}

// 窓の地域（model.where.id）の季節の強さ 0〜1
export function seasonOf(v, where) {
  if (dbg.amp != null) return dbg.amp;
  const p = (v && v.planet) || {}, r = (p.regions || []).find((x) => x.id === where);
  const a = r && Number.isFinite(r.season) ? r.season : Number.isFinite(p.seasonAmp) ? p.seasonAmp : SEASON_DEFAULT;
  return cl(a);
}

// 夜に動く子：目の大きい子・光る体の子
export function nocturnal(L) {
  const d = L.dna || {}, t = L.traits || {};
  return (t.detect ?? 0) >= 0.78 || (d.eyeDev ?? 0) >= 0.85 || d.bodyPlan === 'crystal';
}
