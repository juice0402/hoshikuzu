// 生き物のくらし方と、窓の地域の季節の形の元（しくみの約束の名前を読むのは、この2つの関数だけ）
// しくみ（ルール版8）が出す物：
//   L.traits.winter：'stay'（冬も歩く）｜'sleep'（土にもぐって冬ごもり）｜'migrate'（遠くへ渡る）
//   L.traits.social：'solo'（ひとり）｜'pair'（つがい）｜'herd'（群れ）｜'colony'（巣のまわり）・L.traits.group：1〜8（窓に一度に出す数の目安）
//   v.planet.tilt（軸の傾き 度）・ecc（軌道のゆがみ 0〜0.6）・peri（太陽にいちばん近い時期 0〜1）・regions[i].lat（緯度 0 赤道〜1 極）
//   → 1年の動きは src/sim/nature.js の seasonCurve（しくみと窓で同じ式・season.js が使う）
// 無い時（前の版のしくみ）：winter 'stay'・social は今の決め方（草を食べて協調する系統は群れ・ほかはひとり）・group は今の数・
//   tilt・ecc・peri は 0（季節なし）・lat は latOfBand（極 0.8・温帯 0.47・赤道 0.15）
// 確かめ用（デバッグだけ）：URL の ?life=sleep,herd などで窓の生き物みんなに仮に当てる・?tilt= ?ecc= ?peri= ?lat= で星の形を仮に
import { latOfBand } from '../../sim/nature.js';

const WINTER = ['stay', 'sleep', 'migrate'], SOCIAL = ['solo', 'pair', 'herd', 'colony'];
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const num = (x) => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
const dbg = { life: [], orbit: {} };
export function setLifeDebug(life, orbit = {}) {
  dbg.life = String(life || '').split(',').filter(Boolean);
  dbg.orbit = { tilt: num(orbit.tilt), ecc: num(orbit.ecc), peri: num(orbit.peri), lat: num(orbit.lat) };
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

// 季節の形の元：星（傾き・ゆがみ・近い時期）と窓の地域（緯度・陸か海か）。where＝model.where（{ id, kind, band }）か地域の id
export function orbitOf(v, where) {
  const p = (v && v.planet) || {}, id = typeof where === 'string' ? where : where?.id;
  const r = (p.regions || []).find((x) => x.id === id) || (typeof where === 'object' && where ? where : { id });
  const o = dbg.orbit;
  const planet = { tilt: o.tilt ?? (Number.isFinite(p.tilt) ? p.tilt : 0), ecc: o.ecc ?? (Number.isFinite(p.ecc) ? p.ecc : 0), peri: o.peri ?? (Number.isFinite(p.peri) ? p.peri : 0) };
  const region = { id: r.id, kind: r.kind, band: r.band, ocean: r.ocean };
  const lat = cl(o.lat ?? (Number.isFinite(r.lat) ? r.lat : latOfBand(region)));
  return { planet, region, lat, key: `${planet.tilt}|${planet.ecc}|${planet.peri}|${region.id}|${region.kind}|${lat}` };
}

// 夜に動く子：目の大きい子・光る体の子
export function nocturnal(L) {
  const d = L.dna || {}, t = L.traits || {};
  return (t.detect ?? 0) >= 0.78 || (d.eyeDev ?? 0) >= 0.85 || d.bodyPlan === 'crystal';
}
