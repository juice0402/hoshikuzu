// 生き物のくらし方と、窓の地域の季節の形の元（しくみの約束の名前を読むのは、この2つの関数だけ）
// しくみ（ルール版8）が出す物：
//   L.traits.winter：'stay'（冬も歩く）｜'sleep'（土にもぐって冬ごもり）｜'migrate'（遠くへ渡る）
//   L.traits.social：'solo'（ひとり）｜'pair'（つがい）｜'herd'（群れ）｜'colony'（巣のまわり）・L.traits.group：1〜8（窓に一度に出す数の目安）
//   v.planet.tilt（軸の傾き 度）・ecc（軌道のゆがみ 0〜0.6）・peri（太陽にいちばん近い時期 0〜1）・regions[i].lat（緯度 0 赤道〜1 極）
//   → 1年の動きは src/sim/nature.js の seasonCurve（しくみと窓で同じ式・season.js が使う）
// 無い時（前の版のしくみ）：winter 'stay'・social は今の決め方（草を食べて協調する系統は群れ・ほかはひとり）・group は今の数・
//   tilt・ecc・peri は 0（季節なし）・lat は latOfBand（極 0.8・温帯 0.47・赤道 0.15）
// 確かめ用（デバッグだけ）：URL の ?life=sleep,herd などで窓の生き物みんなに仮に当てる・?tilt= ?ecc= ?peri= ?lat= で星の形を仮に
import { latOfBand, crisisView } from '../../sim/nature.js';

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

// ---- ルール版9（しくみの約束・12/9 夜）：時代・効き目のしるし・つかれ・きっかけ・窓の場所 ----
//   v.era：'planet'｜'life'｜'civ'（無い時は 町がある→civ・命がいる→life・ほか→planet）
//   v.marks：[{ act, tick, until, power }]（無い時は []）・v.fatigue[act]：0〜1（無い時は 0）・ev.cause：{ act, tick }
//   colonySpot(p).under（geo.js・無い時は false）＝コロニーが海の底。確かめ用：?era= ?under=1|deep ?marks=nurture,spread
const cdbg = { era: null, under: null, marks: [], acts: false, crisis: null, avert: false, moves: [], only: [] };
export function setContractDebug(o = {}) {
  cdbg.era = ['planet', 'life', 'civ'].includes(o.era) ? o.era : null;
  cdbg.under = o.under == null || o.under === '' || o.under === '0' ? null : o.under === 'deep' ? 'deep' : 'shallow';
  cdbg.marks = String(o.marks || '').split(',').filter(Boolean);
  cdbg.acts = o.acts === true || o.acts === '1' || o.acts === 1;
  // ?crisis=sun|asteroid|core|hot|ice&stage=omen|peak&cp=0〜1（危機を仮に）・?avert=1（防いだ時の光を仮に）
  const k = ['sun', 'asteroid', 'core', 'hot', 'ice'].includes(o.crisis) ? o.crisis : null, st = o.stage === 'peak' ? 'peak' : 'omen', cp = Math.max(0, Math.min(1, Number(o.cp ?? 0.6) || 0));
  cdbg.crisis = k ? crisisView({ kind: k, stage: st, start: 0, peakAt: 100, end: 200, defense: 0 }, st === 'omen' ? cp * 100 : 100 + cp * 100) : null;
  cdbg.avert = o.avert === true || o.avert === '1' || o.avert === 1;
  cdbg.only = String(o.only || '').split(',').filter(Boolean);
  cdbg.moves = String(o.moves || '').split(',').filter(Boolean); // 12/12：?moves=perch,roar…＝その動きを すぐ・くり返し（確かめ用・critters.js）
}
export const movesDebug = () => cdbg.moves;
// ?only=avian,quad＝窓に出す生き物を その体型だけ（3系統まで・群れは2体まで）＝確かめ用に まわりを少なく（12/12）
export const onlyDebug = () => cdbg.only;
// 操作の値段（しくみの COEF.costs）。確かめ用 ?acts=1 で、まだしくみに無い ルール版9 の操作も仮に（押してもしくみは動かない）
export const NEW_ACTS = { nurture: 30, spread: 30, wisdom: 40, prosper: 40, explore: 45 };
export const costsOf = (v) => (cdbg.acts ? { ...NEW_ACTS, ...(v?.costs || {}) } : v?.costs || {});
export function eraOf(v) {
  if (cdbg.era) return cdbg.era;
  if (['planet', 'life', 'civ'].includes(v?.era)) return v.era;
  return (v?.civs || []).some((c) => c.state === 'alive') ? 'civ' : (v?.lineages || []).length ? 'life' : 'planet';
}
export function marksOf(v) {
  const m = Array.isArray(v?.marks) ? v.marks.filter((x) => x && x.act && (x.until ?? Infinity) > (v.tick ?? 0)) : [];
  return cdbg.marks.length ? [...m, ...cdbg.marks.map((act) => ({ act, tick: (v?.tick ?? 0) - 5, until: (v?.tick ?? 0) + 60, power: 0.8 }))] : m;
}
export const fatigueOf = (v, act) => cl(Number(v?.fatigue?.[act]) || 0);
export const causeOf = (ev) => (ev && ev.cause && ev.cause.act ? ev.cause : null);
// 窓がある所（海の底か）：{ under: false | 'shallow' | 'deep' }（陸の時は同じ物をかえす＝毎こま作らない）
const ON_LAND = Object.freeze({ under: false });
export function colonyOf(v) {
  if (cdbg.under) return { under: cdbg.under };
  const p = v?.planet; // ルール版9：view の planet.under と planet.colony（geo.js の colonySpot）
  if (p?.under) { const r = p.colony?.region; return { under: r === 'r7' ? 'deep' : 'shallow', region: r || 'r3' }; }
  return ON_LAND;
}
// 星の危機：null か { kind, stage, progress, signs: { sky, quake, sea, sun, air, cold, heat, rock }, defense }（くだけている間はなし）
export const crisisOf = (v) => (cdbg.crisis ? cdbg.crisis : v?.crisis && v.planet && !v.planet.shatter ? v.crisis : null);
export const avertDebug = () => cdbg.avert;
// くだけた前の星（星屑の間）・生まれ変わりの回・くだけている途中
export const wreckOf = (v) => v?.wreck || null;
export const cycleOf = (v) => Math.max(0, Number(v?.cycle ?? v?.planet?.cycle) || 0);
export const shatterOf = (v) => v?.planet?.shatter || null;
export const debugContract = cdbg;

// 夜に動く子：目の大きい子・光る体の子（ルール版14：コウモリ・光る器官の子）
export function nocturnal(L) {
  const d = L.dna || {}, t = L.traits || {};
  return (t.detect ?? 0) >= 0.78 || (d.eyeDev ?? 0) >= 0.85 || d.bodyPlan === 'crystal' || d.bodyPlan === 'bat' || (t.lamp ?? 0) >= 0.3; // ルール版14：コウモリ・光る器官の子も
}
