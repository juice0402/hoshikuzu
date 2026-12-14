// 宇宙のシミュレーション（03 の 3）：固定の tick・同じ seed と操作の列なら同じ結果。描画とは分ける
import { makeRng, clamp } from '../core/rng.js';
import { COEF, REGIONS, NEIGHBORS, RULE_VERSION, SCHEMA_VERSION } from './params.js';
import { relationsIx } from './ecology.js';
import { firstGenome, mutateGenome, fuseGenome, takeoverGenome, traits, withGenes, withoutIdle, reachOf, thornOk, feralGenome } from './genome.js';
import { regionGeo, rollRare, lookMaps, rareBandOf, LAND, COAST, TW, TH, lowElev, colonySpot } from './geo.js';
import { updateCivs, compactRuins } from './civ.js';
import { addEvent, eventText, markOf, markPower, milestonesFromHistory, milestoneText } from './events.js';
import { nature, applyStar, seasonMap, planetSeason, seasonKindOf, winterFx, orbitOf, tiltOf, crisisStep, crisisView, arkOf, CRISIS as CRISIS_FNS } from './nature.js';
import { rootName, childName, lineageName, uniqueNames } from './naming.js';
import { adaptAll, pulseStep } from './pulse.js';
import { lifeBias, shapeChild } from './shape.js';
import { partsBias, partsChild } from './body-parts.js';
import { formsBias, formChild } from './forms.js';

export { eventText };
const r3 = (v) => Math.round(v * 1000) / 1000;
// ルール版6：空気・水・植物・栄養はこまかく丸める（1 tick の変化が 0.0005 より小さいと、r3 では毎 tick 丸めて消え、1 tick ずつ進めた時だけ止まっていた）
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const r5 = (v) => Math.round(v * 1e5) / 1e5;

export function createUniverse(seed) {
  return {
    schemaVersion: SCHEMA_VERSION, ruleVersion: RULE_VERSION, seed: String(seed), tick: 0,
    stardust: 0, totalGathered: 0, collectors: 0, phase: 'dust',
    planet: null, lineages: [], civs: [], events: [], history: [], log: [], queue: [],
    nextLineage: 1, nextCiv: 1, civProgress: {}, tempMark: null, firstPick: null,
    cycle: 0, marks: [], fatigue: {}, crisis: null, era: 'planet', // ルール版9：生まれ変わりの回・しるし・連打の疲れ・星の危機・時代
  };
}

// ---- 操作（03 の 3 の 1）：すぐには変えず、次の tick のはじめに入れる。操作の列は log に残す ----
export function collectorCost(s) { return Math.round(COEF.costs.collector * 1.45 ** s.collectors); }
// 生まれかけの星にだけ使える4つのスパイス（ルール版3）。回数と順番で星が変わる
export const SPICES = ['comet', 'impact', 'tilt', 'volcano'];
export const isForming = (s) => !!(s.planet && s.planet.formStart != null && !s.planet.cooled);
// まだ効く余地があるか（月は3つまで・傾きは80度まで・水と空気にも上限）
export function spiceOpen(s, type) {
  const p = s.planet;
  if (!p || !isForming(s)) return false;
  if (type === 'comet') return p.water < 1.85;
  if (type === 'impact') return (p.moons || []).length < 3;
  if (type === 'tilt') return (p.tilt || 0) < 78;
  if (type === 'volcano') return p.co2 < 3;
  return false;
}
// ルール版9：時代（状態から決まる・行ったり来たり）。'planet' 命なし｜'life' 命あり・生きている町なし｜'civ' 生きている町あり
export function eraOf(s) {
  const p = s.planet;
  if (!p || p.shatter || isForming(s)) return 'planet';
  return s.civs.some((c) => c.state === 'alive') ? 'civ' : s.lineages.some((L) => !L.extinct) ? 'life' : 'planet';
}
// 時代ごとの操作（ルール版9）：育む・広げる＝命の時代／知恵・繁栄・探求＝文明の時代（空＝温める・冷やす・雨 はどの時代でも）
export const ERA_ACTS = { nurture: 'life', spread: 'life', wisdom: 'civ', prosper: 'civ', explore: 'civ' };
export const NEW_ACTS = Object.keys(ERA_ACTS);
// ルール版12（12/10 しょーくん・親の階層）：生命の操作（育む・広げる）は文明の時代も。知恵は町の前でも、かしこい命がいれば（s.wise）
export function eraOk(s, type) {
  const e = eraOf(s);
  if (type === 'nurture' || type === 'spread') return e === 'life' || e === 'civ';
  if (type === 'wisdom') return e === 'civ' || (e === 'life' && !!s.wise);
  return e === ERA_ACTS[type];
}
// 12/9：同じ tick にもう押して、まだ払っていない星屑（足りない2回めを「押せた」にしない＝押したのに何も起きない、をなくす）
function owed(s) { let a = 0; for (const q of s.queue || []) if (q.type !== 'gather' && q.type !== 'collector') a += COEF.costs[q.type] || 0; return a; }
export function canAct(s, type) {
  if (type === 'gather') return true;
  if (s.planet?.shatter && type !== 'collector') return false; // 星がくだけている間は、集めるだけ
  const dust = s.stardust - owed(s);
  if (ERA_ACTS[type]) return !!s.planet && eraOk(s, type) && dust >= COEF.costs[type];
  if (type === 'collector') return dust >= collectorCost(s);
  if (type === 'form' || type === 'pick') return !s.planet && s.totalGathered >= COEF.formAt;
  if (SPICES.includes(type)) return spiceOpen(s, type) && dust >= COEF.costs[type];
  if (isForming(s)) return false; // 生まれかけの間は、ほかの操作はまだ
  if (type === 'mutate') return !!s.planet && s.lineages.some((L) => !L.extinct) && dust >= COEF.costs.mutate;
  if (['warm', 'cool', 'rain', 'enrich'].includes(type)) return !!s.planet && dust >= COEF.costs[type];
  return false;
}
export function act(s, type, arg = null) {
  if (!canAct(s, type)) return false;
  s.queue.push({ type, arg });
  s.log.push({ t: s.tick, type, arg });
  return true;
}

function apply(s, a) {
  const p = s.planet;
  if (a.type === 'gather') { s.stardust += 1; s.totalGathered += 1; }
  else if (a.type === 'collector' && s.stardust >= collectorCost(s)) { s.stardust -= collectorCost(s); s.collectors++; }
  else if (a.type === 'form' && !p) formPlanet(s, a.arg); // すぐできる（ラボとテスト用・生まれかけなし）
  else if (a.type === 'pick' && !p) { // 材料を2つえらぶ：1つめが主・2つめがまぜる物（同じ物を2回で、その性質が強い星）
    if (!s.firstPick) s.firstPick = CHOICES.includes(a.arg) ? a.arg : 'rock';
    else { formPlanet(s, s.firstPick, a.arg, true); s.firstPick = null; }
  }
  else if (SPICES.includes(a.type)) {
    if (spiceOpen(s, a.type) && s.stardust >= COEF.costs[a.type]) { s.stardust -= COEF.costs[a.type]; spice(s, p, a.type); }
  }
  else if (p && ERA_ACTS[a.type] && eraOk(s, a.type) && s.stardust >= COEF.costs[a.type]) { // ルール版9：時代ごとの操作（ルール版12：eraOk）
    s.stardust -= COEF.costs[a.type];
    const fat = s.fatigue || (s.fatigue = {}), f = fat[a.type] || 0, pw = r3((1 - f) ** COEF.fatigueCurve); // 連打：同じ操作を続けると効き目が弱い（時間でもどる）
    fat[a.type] = r3(Math.min(1, f + COEF.fatigueAdd));
    addMark(s, a.type, pw);
    if (a.type === 'nurture') p.regions.forEach((g) => { g.nutrient = r6(clamp(g.nutrient + COEF.nurtureSoil * pw, 0, 1)); g.plantBiomass = r6(clamp(g.plantBiomass + COEF.nurturePlant * pw * (1 - g.plantBiomass), 0, 1)); });
    if (a.type === 'spread') spreadNow(s, p, COEF.spreadMove * pw);
    if (a.type === 'prosper') p.pollution = r6(p.pollution + COEF.prosperDirt * pw);
    if (a.type === 'wisdom' && eraOf(s) === 'life') { s.lore = r6(Math.min(1, (s.lore || 0) + COEF.loreAdd * pw)); wiseUp(s, pw); } // ルール版12：町の前の知恵＝次の町の向き（伝える・考える・調べる）と はじめの知識（civ.js）。町の早さは変えない
  }
  else if (p && !isForming(s) && !ERA_ACTS[a.type] && s.stardust >= (COEF.costs[a.type] ?? Infinity)) {
    s.stardust -= COEF.costs[a.type];
    if (a.type === 'warm') p.heatBias = clamp(p.heatBias + COEF.actionHeat, -COEF.heatBiasMax, COEF.heatBiasMax);
    if (a.type === 'cool') p.heatBias = clamp(p.heatBias - COEF.actionHeat, -COEF.heatBiasMax, COEF.heatBiasMax);
    if (a.type === 'rain') { p.water = clamp(p.water + COEF.actionRain, 0, 2); p.regions.forEach((g) => { if (!g.ocean) g.plantBiomass = r6(clamp(g.plantBiomass + COEF.rainPlant * (1 - g.plantBiomass), 0, 1)); }); } // ルール版16：雨の陸は すぐ少し緑に（水のいっぱいの星でも 雨が見える）
    if (a.type === 'enrich') p.regions.forEach((r) => { r.nutrient = clamp(r.nutrient + COEF.actionEnrich, 0, 1); });
    if (a.type === 'mutate') p.mutagen = clamp((p.mutagen || 0) + COEF.mutagenAdd, 0, 1); // ふしぎな光の雨：しばらく変異と枝分かれが起きやすい
    if (COEF.markTicks[a.type]) addMark(s, a.type, 1); // しるし（あとから来る効き目の「もと」・cause に使う）
  }
}
// ルール版16（しょーくん「押した時は体感で方向が変わって欲しい」）：町の前の知恵 → かしこい命（知性が wiseSap×wiseHold 以上・いなければ いちばんかしこい系統）が もっとかしこく・協力しあう
//   ＝かしこい命が早く町の芽に（町ができるかは 手・数・場所しだい＝決め打ちで町を作らない）
function wiseUp(s, pw) {
  const A = s.lineages.filter((L) => !L.extinct), T = A.map((L) => traits(L.genome).sapience);
  let ids = A.filter((L, i) => T[i] >= COEF.wiseSap * COEF.wiseHold);
  if (!ids.length && A.length) ids = [A[T.indexOf(Math.max(...T))]];
  for (const L of ids) { const g = L.genome; L.genome = { ...g, brainPotential: r3(clamp(g.brainPotential + COEF.wisdomBrain * pw, 0, 1)), cooperation: r3(clamp(g.cooperation + COEF.wisdomCoop * pw, 0, 1)) }; }
}
function addMark(s, act, power) {
  const m = s.marks || (s.marks = []);
  m.push({ act, tick: s.tick, until: s.tick + COEF.markTicks[act], power });
  if (m.length > 16) m.splice(0, m.length - 16);
}
// 広げる：どの系統も、すめる となりの地域へ数の一部を運ぶ（星ぜんたい）
function spreadNow(s, p, frac) {
  const d = derive(p), RG = Object.fromEntries(p.regions.map((g) => [g.id, g]));
  for (const L of s.lineages) {
    if (L.extinct) continue;
    const t = traits(L.genome), add = {};
    for (const [id, P] of Object.entries(L.pops)) {
      if (!(P > 2) || !RG[id]) continue;
      const to = nbrs(p, id).filter((nb) => RG[nb] && d.area[nb] > 0.002 && habitatFit(t, RG[nb], L.genome, p) >= 0.45);
      if (!to.length) continue;
      const move = P * frac;
      L.pops[id] = r3(P - move);
      for (const nb of to) add[nb] = (add[nb] || 0) + move / to.length;
    }
    for (const [nb, v] of Object.entries(add)) L.pops[nb] = r3((L.pops[nb] || 0) + v);
  }
}

// ---- 惑星の誕生：えらんだ材料と集めた星屑の量で変わる（01 の最初の5分）----
const KANA = ['ア', 'ル', 'ミ', 'ナ', 'セ', 'オ', 'リ', 'ト', 'ヴ', 'エ', 'ソ', 'ラ', 'ノ', 'キ', 'ユ', 'カ', 'シ', 'メ'];
export const CHOICES = ['rock', 'ice', 'mystic'];

// accent：2つめにまぜた材料（なければ1つだけの星）。同じ材料を2回で、その性質がいっそう強い星になる。
// 同じ材料でも、恒星のきょり・水・空気・内部の熱などは seed で少しずつちがう（裏の数値・画面には出さない）
const PURE = { rock: { mass: 0.2, heat: 0.15, co2: 0.2 }, ice: { water: 0.35, co2: -0.15, heat: -0.05 }, mystic: { fm: 0.25, mag: -0.1 } };
export function formPlanet(s, choice, accent = null, forming = false) {
  if (!CHOICES.includes(choice)) choice = 'rock';
  if (s.lore) s.lore = 0; // ルール版12：新しい星では 町の前の知恵は0から
  const A = CHOICES.includes(accent) ? accent : null;
  const cy = s.cycle || 0, r = cy ? makeRng('planet', s.seed, `c${cy}`, choice, A || '') : A ? makeRng('planet', s.seed, choice, A) : makeRng('planet', s.seed, choice); // ルール版9：生まれ変わりの星は、回ごとに新しい星
  const bonus = clamp(Math.max(s.totalGathered, COEF.formMassAt) / 800, 0, 0.6); // 12/14：60 回でえらんでも 150 集めた時と同じ星（150 より多く集めた分は前と同じに重くなる）
  const BASE = {
    rock: { mass: 1.05 + bonus, rad: 1.0, heat: 0.75, water: 0.38, co2: 0.95, n2: 0.55, fm: 0.05, mag: 0.7 },
    ice: { mass: 0.85 + bonus, rad: 1.08, heat: 0.4, water: 0.95, co2: 0.55, n2: 0.6, fm: 0.08, mag: 0.5 },
    mystic: { mass: 0.5 + bonus * 0.5, rad: 0.95, heat: 0.55, water: 0.62, co2: 0.7, n2: 0.4, fm: 0.65, mag: 0.3 },
  };
  const base = { ...BASE[choice] };
  if (A === choice) for (const [k2, v2] of Object.entries(PURE[choice])) base[k2] = Math.max(0.02, base[k2] + v2);
  else if (A) for (const k2 of Object.keys(base)) base[k2] = base[k2] * 0.7 + BASE[A][k2] * 0.3;
  const name = Array.from({ length: r.int(2, 3) }, () => r.pick(KANA)).join('') + (r.chance(0.3) ? 'ン' : '');
  const mass = r3(base.mass + r.range(0, 0.2)), radius = r3(base.rad + r.range(-0.05, 0.08)), luminosity = r3(r.range(0.9, 1.1));
  // ここから下は、星ごとのちがい（前の版の値の並びのあとに引くので、上の3つは前と同じ）
  const v = (lo, hi) => r.range(lo, hi);
  const p = {
    name, choice, accent: A, formedAt: s.tick,
    mass, radius, luminosity, distance: r3(v(0.95, 1.07)), internalHeat: r3(clamp(base.heat + v(-0.08, 0.08), 0.2, 1)), magnetic: r3(clamp(base.mag + v(-0.15, 0.15), 0.05, 1)),
    oxygen: 0, co2: r3(base.co2 * v(0.85, 1.18)), nitrogen: r3(base.n2 * v(0.8, 1.2)), water: r3(clamp(base.water * v(0.85, 1.2), 0.05, 2)), floatMineral: r3(clamp(base.fm + v(0, 0.06), 0, 1)),
    hue: r.int(-12, 12), mutagen: 0, // hue：見た目だけの色のずれ（陸・海・草）
    pollution: 0, heatBias: 0, temperature: 0, prevTemp: 0,
    regions: REGIONS.filter((g) => g.kind !== 'rare').map(newRegion),
    key: `${s.seed}:${name}${cy ? `#${cy}` : ''}`, // 景色の地図の key（ルール版5：地域の面積・気温のくせは地図から・ルール版9：生まれ変わりは回の数つき＝地形と色がガラッと変わる）
    cycle: cy,
  };
  if (forming) { // ルール版3：生まれかけ（formTicks のあいだ）。軸の傾きは下の自然の傾き（12/9 から・前は 0〜24度をここで引いていた）
    Object.assign(p, { formStart: s.tick, formedAt: s.tick + COEF.formTicks, cooled: false, rugged: 0, steam: 0, moons: [], spices: [] });
  } else setRare(p);
  p.tilt = tiltOf(p.key); // 自然の軸の傾き（12/9・生まれかけの「かたむける」はここから足す）
  Object.assign(p, orbitOf(p.key)); // 軌道のゆがみ（12/9・別の乱数の系列なので、上の値は前と同じ）
  s.planet = p;
  s.phase = forming ? 'forming' : 'planet';
  const d = derive(p);
  p.temperature = p.prevTemp = r3(targetTemp(p, d, s.tick));
  p.regions.forEach((g) => { g.temperature = regionTemp(p, g, s.tick); g.plantCenter = g.temperature; });
  s.tempMark = p.temperature;
  if (cy) addEvent(s, 'reborn', 'p0', { name, choice, cycle: cy }, true); else addEvent(s, 'planet', 'p0', { name, choice }, true);
  s.wreck = null;
  if (!forming) decideUnder(s, p);
}

// ---- 4つのスパイス（生まれかけの間だけ）。同じボタンでも、前に何を押したかで効き方が変わる ----
// 彗星→火山：湯気で雲の多い星／火山→彗星：あたたかい海（栄養）／彗星→衝突：海の一部が飛んで氷の月／衝突→かたむける：大きくかたむく
function spice(s, p, type) {
  const done = p.spices || (p.spices = []);
  const had = (k) => done.includes(k);
  const r = makeRng('spice', s.seed, s.tick, type, done.length);
  if (type === 'comet') { // 水と、こおった粒（窒素）
    p.water = r3(clamp(p.water + COEF.spiceWater * r.range(0.85, 1.15), 0, 2));
    p.nitrogen = r3(p.nitrogen + 0.04);
    if (had('volcano')) { const sea = p.regions.find((g) => g.ocean); sea.nutrient = r3(clamp(sea.nutrient + 0.12, 0, 1)); }
    p.ecc = r3(clamp((p.ecc || 0) + r.range(0.005, 0.02), 0, COEF.eccMax)); // 軌道が少しゆがむ
  } else if (type === 'impact') { // 月が1つ・山が高くけわしく・熱くなる・軸がゆれる
    const icy = had('comet') && p.water > 0.5;
    if (had('comet')) p.water = r3(p.water * 0.8);
    p.moons = [...(p.moons || []), icy ? 'ice' : 'rock'];
    p.mass = r3(Math.min(3, p.mass + 0.04));
    p.rugged = r3(clamp((p.rugged || 0) + 0.25, 0, 1));
    p.internalHeat = r3(clamp(p.internalHeat + 0.1, 0, 1));
    p.tilt = r3(clamp((p.tilt || 0) + r.range(-8, 14), 0, 80));
    p.ecc = r3(clamp((p.ecc || 0) + r.range(0.04, 0.12), 0, COEF.eccMax)); // 軌道が大きくゆがむ（長い冬と短い夏）
  } else if (type === 'tilt') { // 季節（気候のうねり）が強く・極が夏に照らされる
    p.tilt = r3(clamp((p.tilt || 0) + (had('impact') ? 18 : 12), 0, 80));
  } else if (type === 'volcano') { // 空気がこく・あたたかく・陸がゆたか・山がふえる
    p.co2 = r3(p.co2 + 0.18);
    p.internalHeat = r3(clamp(p.internalHeat + 0.04, 0, 1));
    p.rugged = r3(clamp((p.rugged || 0) + 0.12, 0, 1));
    p.regions.forEach((g) => { if (!g.ocean) g.nutrient = r3(clamp(g.nutrient + 0.08, 0, 1)); });
    if (had('comet')) p.steam = r3(clamp((p.steam || 0) + 0.12, 0, 0.5));
  }
  addEvent(s, type, 'p0', {}, !had(type)); // はじめての1回だけ歴史に（シェアの歴史にも出る）
  done.push(type);
}

// 派生値（D）：毎回ここから計算し、保存しない
export function derive(p) {
  const gravity = p.mass / (p.radius * p.radius);
  const light = p.luminosity / (p.distance * p.distance);
  const atmos = p.oxygen + p.co2 + p.nitrogen;
  const pressure = atmos * gravity;
  const T = p.temperature;
  const retention = clamp(0.55 + 0.4 * gravity + 0.1 * p.magnetic - 0.15 * Math.max(0, T - 60) / 60, 0, 0.998);
  const greenhouse = clamp(p.co2 * 0.9 + pressure * 0.08, 0, 3);
  const lf = clamp((T + 12) / 14, 0, 1) * clamp((115 - T) / 25, 0, 1);
  const liquidCover = clamp(p.water * lf, 0, 0.95);
  const iceCover = clamp(p.water * (1 - clamp((T + 12) / 14, 0, 1)), 0, 0.95);
  // 湯気（ルール版3）：火山の湯気で雲の多い星・生まれかけの熱い星では水が湯気になって雲に
  const steam = (p.steam || 0) * 0.5 + (p.formStart != null && T > 100 ? clamp(p.water * 0.35, 0, 0.5) : 0);
  const humidity = clamp(liquidCover * clamp((T + 10) / 40, 0, 1) + 0.05 + steam, 0, 1);
  const o2ratio = atmos > 0 ? p.oxygen / atmos : 0;
  // 地域の広さ（ルール版5）：景色の地図の上で、水の量（こおった海もふくむ）まで海・そのまわりが岸。前の版の星（key なし）は前のまま
  const oceanFrac = clamp(liquidCover + iceCover, 0, 0.95);
  let area, geo = null;
  if (p.key) { geo = regionGeo(p.key, oceanFrac, p.rare || null, p.terra || null); area = geo.area; }
  else { area = { r3: Math.max(liquidCover, 0.001) }; ['r0', 'r1', 'r2'].forEach((id) => { area[id] = (1 - area.r3) / 3; }); }
  return { gravity, light, atmos, pressure, retention, greenhouse, liquidCover, iceCover, humidity, o2ratio, area, oceanFrac, geo };
}

// ---- 地域（ルール版5）----
const KIND = Object.fromEntries(REGIONS.map((g) => [g.id, g]));
function newRegion(g) {
  const k = g.kind;
  return { id: g.id, name: g.name, band: g.band, kind: k, offset: g.offset, ocean: g.ocean, temperature: 0, nutrient: k === 'deep' ? 0.4 : g.ocean ? 0.35 : k === 'coast' ? 0.26 : 0.2, plantBiomass: 0, plantCenter: 20, thorn: 0, toxin: 0, tall: 0 };
}
// めったに出ない地形（星の運とスパイスで決まる・できあがった星だけ）。ある星は地域 r8 がふえ、その緯度の陸と岸につながる
function setRare(p) {
  if (!p.key || p.rare !== undefined) return;
  p.rare = rollRare(p.key, p);
  if (!p.rare || p.regions.some((g) => g.id === 'r8')) return;
  const band = rareBandOf(lookMaps(p.key)), land = p.regions.find((g) => g.id === LAND[band]);
  p.rareNb = [LAND[band], COAST[band]];
  p.regions.push({ ...newRegion(KIND.r8), band, temperature: land?.temperature ?? p.temperature, plantCenter: land?.plantCenter ?? p.temperature, nutrient: p.rare === 'mushroomValley' ? 0.45 : 0.3 });
}
const nbrs = (p, id) => (id === 'r8' ? p.rareNb || [] : p.rareNb && p.rareNb.includes(id) ? [...NEIGHBORS[id], 'r8'] : NEIGHBORS[id] || []);
export const regionKind = (g) => g.kind || (g.ocean ? 'sea' : 'land');
// 前のセーブ（ルール版4まで）の星に、岸・深い海・めったに出ない地形を足す（r0〜r3 の数・植物はそのまま）
function migrate5(s, p) {
  if (!p.key) p.key = `${s.seed}:${p.name}`;
  for (const g of p.regions) { const k = KIND[g.id]; Object.assign(g, { band: k.band, kind: k.kind, name: k.name, thorn: g.thorn ?? 0, toxin: g.toxin ?? 0, tall: g.tall ?? 0 }); }
  for (const id of ['r4', 'r5', 'r6', 'r7']) {
    if (p.regions.some((g) => g.id === id)) continue;
    const from = p.regions.find((g) => g.id === (id === 'r7' ? 'r3' : `r${Number(id[1]) - 4}`)), g = newRegion(KIND[id]);
    g.temperature = from.temperature; g.plantCenter = from.plantCenter; g.plantBiomass = r3(from.plantBiomass * (id === 'r7' ? 0.3 : 0.8));
    p.regions.push(g);
  }
  if (p.formStart == null || p.cooled) setRare(p);
}

// ---- 地域の気温（ルール版5：地図の緯度・気温のくせ・山の高さから）----
const latOff = (lat) => (lat < 0.45 ? 16 * (1 - lat / 0.45) : -34 * Math.min(1, (lat - 0.45) / 0.4));
const RARE_T = { mushroomValley: 3, crystalForest: -2, glowLake: 1, floatRocks: -3 };
// 生まれかけの熱：はじめ formHeat、できあがりで0（どろどろ → 海ができる）
export function formProgress(p, tick) { return p && p.formStart != null && !p.cooled ? clamp((tick - p.formStart) / Math.max(1, p.formedAt - p.formStart), 0, 1) : null; }
// ルール版18：町のけむり（civ.js が p.smoke にためる）で星があたたまる（上限 smokeMax 度）
export const smokeHeat = (p) => Math.min(COEF.smokeMax, COEF.smokeHeat * (p.smoke || 0));
function targetTemp(p, d, tick) {
  const fp = formProgress(p, tick), molten = fp == null ? 0 : COEF.formHeat * (1 - fp) ** 1.6;
  return COEF.tempBase + COEF.tempLight * d.light + COEF.tempGreenhouse * d.greenhouse + COEF.tempInternal * p.internalHeat + p.heatBias + (p.crisisHeat || 0) + smokeHeat(p) + molten; // ルール版9：星の危機の暑さ・寒さ・ルール版18：町のけむり
}
// 軸の傾き（ルール版3・傾きのない星は前と同じ）：極は夏に照らされて温まり、赤道は少し涼しい。できあがってからは陸の気温がゆっくりうねる
function seasonSwing(p, g, tick) {
  if (!p.tilt || !p.cooled) return 0;
  const k = regionKind(g), polar = g.band ? g.band === 'p' : g.id === 'r0';
  return p.tilt * COEF.tiltSwing * Math.sin(((tick - p.formedAt) * Math.PI * 2) / COEF.tiltCycle + (polar ? 1.2 : 0)) * (k === 'deep' ? 0.1 : g.ocean ? 0.3 : k === 'coast' ? 0.7 : 1);
}
function regionTemp(p, g, tick = 0, geo = null) {
  const tl = p.tilt || 0;
  if (!g.kind || !p.key) { // 前の版の星（移しかえの前）
    const off = g.offset + (g.id === 'r0' ? tl * 0.22 : g.id === 'r2' ? -tl * 0.06 : 0);
    return r3((g.ocean ? p.temperature * 0.85 + off : p.temperature + off) + seasonSwing(p, g, tick));
  }
  const st = (geo || derive(p).geo).stat[g.id] || { lat: 0.45, tN: 0, hN: 0, above: 0.2 };
  const tilt = g.band === 'p' ? tl * 0.22 : g.band === 'e' ? -tl * 0.06 : 0, sw = seasonSwing(p, g, tick);
  let T;
  if (g.kind === 'deep') T = p.temperature * 0.6 - 2 + p.internalHeat * 5; // 深い海：ゆれが小さく、底の熱であたたかい
  else if (g.kind === 'sea') T = p.temperature * 0.85 - 3 + latOff(st.lat) * 0.25 + tilt * 0.3;
  else if (g.kind === 'coast') T = p.temperature * 0.92 + latOff(st.lat) * 0.8 + st.tN * 8 + tilt * 0.8;
  else T = p.temperature + latOff(st.lat) + st.tN * 10 - st.above * 8 + tilt + (g.kind === 'rare' ? RARE_T[p.rare] || 0 : 0); // 陸：緯度・地図のくせ・山ほど寒い
  return r3(T + sw);
}
// 地域の湿り気（植物の水）：星の湿り気＋地図のくせ。岸と光る湖・キノコの谷はしめっている
function regionWet(p, g, d, life = true, raw = false) { // life：命と町の分（ルール版17）を入れる・raw：陸の 1.6 倍する前の湿り気（0〜1・ルール版23 町の家）
  const k = regionKind(g);
  if (k === 'deep') return d.oceanFrac > 0.02 ? 1 : 0;
  if (k === 'sea') return d.liquidCover > 0.02 ? clamp((d.liquidCover / Math.max(0.02, d.oceanFrac)) * 1.3, 0, 1) : 0;
  const st = d.geo?.stat[g.id];
  if (!st) return clamp(d.humidity * (raw ? 1 : 1.6), 0, 1);
  const wet = d.humidity + st.hN * 0.4 - st.above * 0.1 + (k === 'coast' ? 0.12 : 0) + (k === 'rare' ? { mushroomValley: 0.25, glowLake: 0.2, crystalForest: -0.1 }[p.rare] || 0 : 0)
    + (life ? COEF.forestWet * (g.plantBiomass || 0) + COEF.pondWet * (g.pond || 0) - COEF.cutDry * (g.cut || 0) : 0); // ルール版17：森が雨をよぶ・ため池はしめる・木を切るとかわく（草の育ちと命の暮らし。植物の守りの進化には入れない）
  return clamp(clamp(wet, 0, 1) * (raw ? 1 : 1.6), 0, 1);
}
// ルール版23（12/15 art-irai#849 の B2 を測って見つけた）：町の家の湿り気。前は regionWet/1.6 で 0.625 までしか とどかず「しめった家」が出なかった
//   陸と岸は 1.6 倍する前の湿り気（0〜1）・海の町は 空気の湿り気（雨の星は しめった家に）
export const townWet = (p, g, d) => { const k = regionKind(g); return k === 'sea' || k === 'deep' ? clamp(d.humidity ?? 0.5, 0, 1) : regionWet(p, g, d, true, true); };
// ルール版17：その土地に合う命（系統ごと・歩のあいだ同じ）。畑のあと＝草を食べる小さめの子・ため池＝水の体・石の道＝小さい子（すき間）・草原＝群れて草を食べる子
//   pb：水べのすみか作り（すみかを作る×半分水の体）＝ため池を作る力
function landFitOf(t) {
  const herb = clamp((0.4 - t.meat) / 0.4, 0, 1);
  return { xf: herb * clamp(1.2 - t.size, 0, 1), xp: clamp(t.aquatic * 2, 0, 1), xr: clamp(1 - t.size * 1.6, 0, 1), xm: herb * (t.herd ?? 0), pb: t.builder * clamp(1 - Math.abs(t.aquatic - 0.5) * 3, 0, 1) };
}
// ルール版17：土地がもどる（畑・木を切ったあとは landBack・ため池はその半分・石の道は roadBack）と、窓に見えるほどになった時のできごと
//   見えるしきい LAND_SHOW をこえた時に1回（0.1 より下にもどったら、また言える）。木を切ったあとが もどった時は regrow
export const LAND_KEYS = ['field', 'pond', 'road', 'cut', 'meadow'];
const LAND_SHOW = 0.2;
function landBack(s, g, per, watch = true) {
  if (g.ocean) return;
  const rate = { field: COEF.landBack, pond: COEF.landBack * 0.5, road: COEF.roadBack, cut: COEF.landBack, meadow: 0 };
  const seen = (s.eco.land = s.eco.land || {});
  for (const k of LAND_KEYS) {
    let v = g[k] || 0;
    if (!v) continue;
    if (rate[k]) v = r6(v * (1 - per(rate[k])));
    if (v < 1e-5) { delete g[k]; v = 0; } else g[k] = v;
    const key = `${g.id}:${k}`;
    if (v >= LAND_SHOW && !seen[key]) {
      seen[key] = s.tick;
      const by = k === 'pond' && !s.civs.some((c) => c.state === 'alive' && c.home === g.id && (c.techs || []).some((x) => x.fn === 'water')) ? 'life' : k === 'meadow' ? 'life' : 'town';
      addEvent(s, 'land', 'p0', { kind: k, by, region: g.id, watch }, !s.eco.seen[`land_${k}`]);
      s.eco.seen[`land_${k}`] = s.eco.seen[`land_${k}`] || s.tick;
    } else if (v < 0.1 && seen[key]) {
      if (k === 'cut') addEvent(s, 'land', 'p0', { kind: 'regrow', region: g.id, watch }, false); // 森がもどってきた
      delete seen[key];
    }
  }
}
// ルール版18：すすが窓に見えるほど（SOOT_SHOW）になった時・雨で流れてもどった時のできごと（窓は いちばん すすの多い陸を描く＝marks.js の landNow と同じ考え）
const SOOT_SHOW = 0.3;
function sootWatch(s, g, watch) {
  if (g.ocean) return;
  const seen = (s.eco.land = s.eco.land || {}), key = `${g.id}:soot`, v = g.soot || 0;
  if (v >= SOOT_SHOW && !seen[key]) {
    seen[key] = s.tick;
    addEvent(s, 'land', 'p0', { kind: 'soot', region: g.id, watch }, !s.eco.seen.land_soot);
    s.eco.seen.land_soot = s.eco.seen.land_soot || s.tick;
  } else if (v < 0.08 && seen[key]) { delete seen[key]; addEvent(s, 'land', 'p0', { kind: 'sootClear', region: g.id, watch }, false); }
}
// ルール版18：町のけむりで星があたたまった（smokeShow 度より上）・はれた（1度より下）時（空のもやと雪の線で窓に見える）
function smokeWatch(s, p, watch) {
  const h = smokeHeat(p), e = s.eco;
  if (h >= COEF.smokeShow && !e.smokeW) { e.smokeW = s.tick; addEvent(s, 'land', 'p0', { kind: 'smokeWarm', watch }, !e.seen.land_smokeWarm); e.seen.land_smokeWarm = e.seen.land_smokeWarm || s.tick; }
  else if (h < 1 && e.smokeW) { delete e.smokeW; addEvent(s, 'land', 'p0', { kind: 'smokeCool', watch }, false); }
}
// 地域の光：深い海はほとんど届かない・キノコの谷は暗い・結晶の森は光が増える
const regionLight = (p, g) => (g.kind === 'deep' ? 0.12 : g.kind === 'rare' ? { mushroomValley: 0.45, crystalForest: 1.15, glowLake: 1.1 }[p.rare] || 1 : 1);

// 住む場所の合いかた（ルール版5）：海は泳ぐ体・陸は歩く体・岸はどちらでもそこそこ（海から陸へのふみ台）
// めったに出ない地形：浮かぶ岩の島は飛ぶ体・結晶の森は結晶の体・光る湖は岸と同じ
function habitatFit(t, reg, g, p) {
  const k = regionKind(reg), walk = Math.max(t.legs, t.buoyancy);
  if (reg.ocean) return clamp(0.25 + 0.75 * t.aquatic, 0, 1);
  const land = clamp(1 - 0.75 * t.aquatic * (1 - walk), 0, 1), shore = clamp(0.45 + 0.35 * t.aquatic + 0.35 * walk, 0, 1);
  if (k === 'coast') return shore;
  if (k !== 'rare') return land;
  if (p.rare === 'floatRocks') return clamp(land * (0.45 + 0.7 * t.buoyancy), 0, 1);
  if (p.rare === 'crystalForest') return clamp(land * 0.85 + (g.dna.bodyPlan === 'crystal' ? 0.35 : 0), 0, 1);
  if (p.rare === 'glowLake') return shore;
  return land;
}
// 植物にとどくか（ルール版5）：とげは守りの強い体なら平気・高い木は大きな体か飛ぶ体ならとどく
// ルール版13：首が長いと高い木にとどく（キリンのように）・くちばしは とげの草もついばめる（genome.js の reachOf・thornOk）
function plantReach(t, reg) {
  return (1 - (reg.thorn || 0) * 0.6 * (1 - thornOk(t))) * (1 - (reg.tall || 0) * 0.7 * (1 - reachOf(t)));
}

// 植物の進化（ルール版5・地域ごと・世代ごと）：食べられるほど、とげ・毒・高い木 のどれかがのびる（どれがのびるかは運と
// その場所：かわいた所はとげ・しめった所は毒・しげった所は高い木が少し出やすい）。食べられないと、ゆっくりもとにもどる。まれに大きく跳ぶ
const PLANT_EVO = ['thorn', 'toxin', 'tall'], PLANT_EV = { thorn: 'thorns', toxin: 'poisonPlant', tall: 'tallTrees' };
function plantEvolve(s, g, press, d, gens) {
  const r = makeRng('plant-evo', s.seed, s.tick, g.id), wet = regionWet(s.planet, g, d, false) / 1.6;
  const open = clamp((g.meadow || 0) + (g.cut || 0), 0, 1); // ルール版17：草原と木を切った所は、高い木がのびにくく へっていく
  const w = { thorn: 0.3 + (1 - wet) + (g.thorn || 0) * 2, toxin: 0.3 + wet + (g.toxin || 0) * 2, tall: (0.2 + g.plantBiomass * 1.2 + (g.tall || 0) * 2) * (1 - 0.8 * open) }; // 一度のびた守りは、その場所でのびつづけやすい
  let x = r.next() * (w.thorn + w.toxin + w.tall), pick = 'tall';
  for (const k of PLANT_EVO) { x -= w[k]; if (x <= 0) { pick = k; break; } }
  const up = (COEF.plantEvo * press * 1.5 + (pick === 'tall' ? 0.004 * g.plantBiomass : 0)) * r.range(0.3, 1.7) * gens; // 高い木は、しげった所の光のとりあいでも少しずつ
  for (const k of PLANT_EVO) g[k] = r3(clamp((g[k] || 0) * (1 - COEF.plantEvoCost * (1 - press * 0.7) * gens) + (k === pick ? up * (1 - (g[k] || 0) * 0.7) : 0), 0, 1));
  if (r.chance(Math.min(1, 0.0015 * gens))) g[r.pick(PLANT_EVO)] = r3(r.next() * 0.7);
  if (open > 0 && g.tall) g.tall = r3(g.tall * (1 - 0.15 * open) ** gens);
  const seen = (s.eco = s.eco || { host: {}, seen: {} }).seen;
  for (const k of PLANT_EVO) if (g[k] > 0.6 && !seen[PLANT_EV[k]]) { seen[PLANT_EV[k]] = s.tick; addEvent(s, PLANT_EV[k], 'p0', { region: g.id }, false); } // 景色に出るので、歴史には入れない
}

// 適応度（03 の 4）：気温・空気・住む場所・食べ物・重力・汚れ。いちばん低い項目が「理由」
// 12/9 夜：歩のあいだ（刻みをまたいで）変わらない部分は前もって F に（気温・住む場所・植物へのとどき・光合成の光は地域ごと、空気（酸素の命）・重力・汚れ・知恵は系統ごと）。
//   刻みで変わるのは 栄養・植物・枯れた物・かりの獲物 だけなので、そこだけ毎回。式と値は前と同じ
function fitPre(g, t, d, p, regs, F) {
  for (let ri = 0; ri < regs.length; ri++) {
    const reg = regs[ri];
    const ins = reg.temperature < g.tempCenter ? 1 + 0.5 * (t.fur || 0) + 0.2 * (t.burrow || 0) : 1 + 0.35 * (t.plate || 0) + 0.2 * (t.burrow || 0); // ルール版14：毛は寒さ・背中の板は暑さ・土の中は どちらも（ない子は 1）
    F.temp[ri] = clamp(1 - Math.abs(reg.temperature - g.tempCenter) / (g.tempWidth * (1 + 0.6 * g.brainPotential * (0.5 + g.cooperation)) * (0.85 + 0.3 * t.size) * ins), 0, 1); // 知恵と協力・大きな体で暑さ寒さをしのぐ
    F.hab[ri] = habitatFit(t, reg, g, p); // 12/9：物を作らずに同じ式で（同じ値）
    F.reach[ri] = plantReach(t, reg);
    F.sun[ri] = t.photo * clamp(d.light * 1.2 * regionLight(p, reg), 0, 1);
  }
  F.airO = g.respiration === 'oxygen' ? clamp(d.o2ratio / 0.16, 0, 1) * clamp(d.pressure / 0.25, 0, 1) : 0;
  F.brain = clamp(0.8 + 0.4 * g.brainPotential, 0, 1);
  F.grav = t.buoyancy > 0.5 ? clamp(1.5 - 0.6 * d.gravity, 0, 1) : clamp(1.3 - 0.25 * d.gravity * (0.5 + t.size), 0, 1);
  F.tox = 1 - clamp(p.pollution * 0.3, 0, 0.9);
}
// 地域 ri の合いかたを F.fv[ri]（値）・F.fw[ri]（いちばん低い項目＝理由）に書く
function fitness(g, t, reg, prey, F, ri) {
  const temp = F.temp[ri];
  const air = g.respiration === 'oxygen' ? F.airO : clamp(0.45 + reg.nutrient * 2, 0, 1) * 0.85;
  const habitat = F.hab[ri];
  // 食べ物（ルール版4）：植物（1−meat）＋かり（meat・まわりの食べやすい相手 prey）・光合成・化学合成のいちばんよい物
  // ルール版5：植物のとげと高さで、食べられる量が変わる（plantReach）・光は地域ごと（深い海は暗い）。ルール版6：枯れた物を分解して食べる（decomp）
  const food = Math.max(g.respiration === 'chemo' ? clamp(0.35 + reg.nutrient * 2.5, 0, 1) : (1 - t.meat) * clamp(reg.plantBiomass * 1.6, 0, 1) * F.reach[ri] + t.meat * (0.15 + 0.85 * prey), F.sun[ri], t.decomp * clamp((reg.detritus || 0) * 4, 0, 1)) * F.brain;
  const grav = F.grav;
  const tox = F.tox;
  const v = Math.sqrt(temp * air * habitat * (0.35 + 0.65 * food) * grav * tox); // 掛け算だと低くなりすぎるので平方根
  let why = 'temp', m = temp; // いちばん低い項目（同じなら先の物）
  if (air < m) { why = 'air'; m = air; } if (habitat < m) { why = 'habitat'; m = habitat; } if (food < m) { why = 'food'; m = food; } if (grav < m) { why = 'grav'; m = grav; } if (tox < m) { why = 'tox'; m = tox; }
  F.fv[ri] = v; F.fw[ri] = why;
}

// 12/9 夜：0 の並び（小さな数の表。Float64Array より作るのが軽い・入れた数はそのまま）
const zeros = (n) => { const a = []; for (let i = 0; i < n; i++) a.push(0); return a; };
// 地域の順に足す（12/9：reduce より軽い・同じ値）。12/9 夜：数の物の名前を1回だけ見て地域の順の表に入れてから、地域の順に足す
//   （名前で1つずつ引くより軽い。足す順・|| 0 は前と同じ＝同じ値）
const RPOS = Object.fromEntries(REGIONS.map((g, i) => [g.id, i])), TV = new Array(REGIONS.length).fill(undefined);
export function total(L) {
  const P = L.pops, n = TV.length;
  for (const k in P) { const i = RPOS[k]; if (typeof i === 'number') TV[i] = P[k]; }
  let a = 0;
  for (let i = 0; i < n; i++) { a += TV[i] || 0; TV[i] = undefined; }
  return a;
}
const living = (s) => s.lineages.filter((L) => !L.extinct);

// よく似た2つの系統を1つにまとめる（ルール版6・処理の上限で多様性をへらさない工夫）：生き方と体と好きな気温が近い組のうち、
// 小さい方の数を大きい方へ足す。小さい方は「まとめられた」として記録から消える（絶滅のできごとにはしない）。ルール版8：冬のすごし方や群れ方がちがう物はまとめない
function mergeSimilar(s, list) {
  const T = list.map((L) => traits(L.genome));
  // 似ている度合い（左から順に足す・とちゅうで今いちばん近い組より遠くなったら、その先は数えない＝0 以上の数を足すだけなので結果は同じ・12/9）。知恵と協力のちがう系統はまとめない（文明のたねを消さない）
  const dist = (i, j, bd) => {
    const a = T[i], b = T[j], A = list[i].genome, B = list[j].genome;
    if (a.winter !== b.winter || a.social !== b.social) return Infinity;
    let x = Math.abs(a.meat - b.meat) * 2 + Math.abs(a.size - b.size) + Math.abs(a.aquatic - b.aquatic) + Math.abs(a.buoyancy - b.buoyancy) + Math.abs(a.photo - b.photo) * 2 + Math.abs((a.decomp ?? 0) - (b.decomp ?? 0));
    if (x >= bd) return x;
    x = x + Math.abs(A.tempCenter - B.tempCenter) / 15 + (A.dna.bodyPlan !== B.dna.bodyPlan ? 0.5 : 0) + Math.abs(A.parasite - B.parasite);
    if (x >= bd) return x;
    return x + Math.abs(A.brainPotential - B.brainPotential) * 3 + Math.abs(A.cooperation - B.cooperation) * 2 + Math.abs(A.symbiosis - B.symbiosis);
  };
  let best = null, bd = COEF.mergeDist;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const x = dist(i, j, bd); if (x < bd) { bd = x; best = [list[i], list[j]]; } }
  if (!best) return false;
  const [big, small] = total(best[0]) >= total(best[1]) ? best : [best[1], best[0]];
  for (const [r, v] of Object.entries(small.pops)) big.pops[r] = r3((big.pops[r] || 0) + v);
  small.extinct = s.tick; small.why = 'merged'; small.mergedInto = big.id;
  if (!s.civs.some((c) => c.state === 'alive' && c.lineageId === big.id)) for (const c of s.civs) if (c.state === 'alive' && c.lineageId === small.id) { c.lineageId = big.id; break; } // 町は大きい方が受けつぐ
  if (s.eco?.host) for (const [k, v] of Object.entries(s.eco.host)) if (v === small.id) s.eco.host[k] = big.id;
  return true;
}

function newLineage(s, genome, parent, pops, mate = null, how = '', boost = 1) {
  const id = `L${s.nextLineage++}`;
  const dna0 = shapeChild(genome.dna, { root: !parent, mate: how === 'fusion' && mate ? mate.genome.dna : null, bias: s.planet?.key ? lifeBias(s.planet.key) : null, r: makeRng('shape19', s.seed, id), boost }); // ルール版19：つり合い（見た目だけ・星のくせへ）
  const dna1 = partsChild(dna0, { root: !parent, mate: how === 'fusion' && mate ? mate.genome.dna : null, bias: s.planet?.key ? partsBias(s.planet.key) : null, r: makeRng('parts20', s.seed, id), boost, genome, t: traits(genome) }); // ルール版20：体の部品（見た目だけ・星のくせへ・すむ所に少し合う）
  const dna = formChild(dna1, { root: !parent, bias: s.planet?.key ? formsBias(s.planet.key) : null, r: makeRng('form21', s.seed, id), boost, genome, t: traits(genome) }); // ルール版21：新しい体型（見た目だけ・進化でだけ・星のくせへ）
  genome = { ...genome, dna: { ...dna, seed: `${s.seed}-${id}`, parentIds: parent ? [parent.genome.dna.seed, ...(mate ? [mate.genome.dna.seed] : [])] : [] } };
  const L = { id, parentId: parent ? parent.id : null, gen: parent ? parent.gen + 1 : 0, born: s.tick, extinct: null, genome, pops, low: 0, peak: 0, why: null };
  L.name = parent ? childName(parent, genome, pops, mate, s.planet?.rare, how) : rootName(genome, pops, s.planet?.rare); // 名前（見た目だけ・naming.js）
  s.lineages.push(L);
  return L;
}

// ルール版17：町の家畜が、町のあとの土地で野生にもどる → 新しい系統「ノラ〇〇」（数の一部が分かれる）。系統がいっぱいなら、よく似た組をまとめて あける（あかなければ そのまま）
function freeNora(s, W) {
  const q = s.noraQ; s.noraQ = [];
  for (const x of q) {
    const L = s.lineages.find((o) => o.id === x.lid && !o.extinct), here = L ? L.pops[x.home] || 0 : 0;
    if (!L || here < COEF.noraPop) continue;
    const now = living(s);
    if (now.length >= COEF.maxLineages + Math.round((s.planet.mutagen || 0) * COEF.mutagenRoom) && !mergeSimilar(s, now.filter((o) => o !== L))) continue;
    const share = r3(here * COEF.noraShare);
    L.pops[x.home] = r3(here - share);
    const child = newLineage(s, feralGenome(L.genome), L, { [x.home]: share }, null, 'nora');
    child.nora = x.civ;
    addEvent(s, 'nora', child.id, { parent: L.id, civ: x.civ, region: x.home, watch: !!W && W.id === x.home }, !s.history.some((e) => e.type === 'nora'));
  }
}

// ---- 1 tick（03 の 3 の 1〜8）----
// k は「まとめて進める tick の数」（長い放置の近似・03 の 8）。k=1 がふつう。k>1 のときは、ゆっくり変わる物
// （大気・内部熱・汚れ・水・植物のなれ・世代・命の発生・文明の知識と遺跡）だけを k 倍にし、すぐ落ち着く物
// （気温・植物の量・個体数）はいつもの1歩で進める。k=1 の計算は前とまったく同じ
export function step(s, k = 1) {
  s.tick += k;
  const per = (rate) => (k === 1 ? rate : 1 - (1 - Math.min(1, rate)) ** k); // k tick のあいだに減る割合
  const q = s.queue; s.queue = [];
  q.forEach((a) => apply(s, a));
  // ルール版9：連打の疲れは時間でもどる・終わったしるしは消す・前の星のかけらで星屑が少し早くたまる
  if (s.fatigue) for (const a of Object.keys(s.fatigue)) { const f = s.fatigue[a] * (1 - per(COEF.fatigueRecover)); if (f < 0.001) delete s.fatigue[a]; else s.fatigue[a] = r6(f); }
  if (s.marks?.length) s.marks = s.marks.filter((m) => m.until > s.tick);
  if (s.shards > 0) { const x = Math.min(s.shards, COEF.shardRate * k); s.shards = r3(s.shards - x); s.stardust = r3(s.stardust + x); s.totalGathered = r3(s.totalGathered + x); }
  // ルール版8：地上に降りたあとは宇宙へ戻れないので、惑星ができあがったら（cooled）引力がなくても1つあるのと同じだけ自然にたまる
  const landed = s.planet && (s.planet.formStart == null || s.planet.cooled);
  s.stardust = r3(s.stardust + (landed ? Math.max(s.collectors, 1) : s.collectors) * 0.4 * k);
  const p = s.planet;
  if (!p) return s;
  if (p.ecc == null) Object.assign(p, orbitOf(p.key || `${s.seed}:${p.name}`));
  if (p.tilt == null) p.tilt = tiltOf(p.key || `${s.seed}:${p.name}`); // 前のセーブで傾きのない星：自然の傾きを seed から（12/9）
  if (p.shatter) { if (s.tick >= p.shatter.until) finishCollapse(s, p); return s; } // ルール版9：星がくだけている間（そのあと星屑へ）
  if ((s.ruleVersion || 0) < RULE_VERSION) { // 前のセーブ：系統に新しい遺伝子を・星にルール版5の地域を足して、新しいルールでそのまま続く
    s.lineages.forEach((L) => { L.genome = withGenes(L.genome); });
    if ((s.ruleVersion || 0) < 16) s.lineages.forEach((L) => { L.genome = withoutIdle(L.genome); }); // ルール版16：はたらかない首・くちばし
    if ((s.ruleVersion || 0) < 5) migrate5(s, p);
    if ((s.ruleVersion || 0) < 9) { // ルール版9：回0・しるしと疲れなし。町のあったセーブは、ここから危機が来うる（陸の命はもういる）
      s.cycle = s.cycle || 0; s.marks = s.marks || []; s.fatigue = s.fatigue || {};
      if (s.cycleCiv == null && s.civs.length) s.cycleCiv = s.tick;
      s.crisisCalm = s.tick + COEF.crisisGrace; // 移しかえてすぐには危機が始まらない
      if (!s.milestones) s.milestones = milestonesFromHistory(s); // 回ごとの節目は、今の history から作れる物だけ
      if (s.lineages.some((L) => !L.extinct && LANDISH.some((r) => (L.pops[r] || 0) > 5))) s.landAt = s.tick;
      s.era = eraOf(s);
    }
    if ((s.ruleVersion || 0) < 18 && s.milestones) s.milestones = s.milestones.filter((m) => !(m.type === 'land' && m.tags?.kind)); // ルール版18：景色の変化が「命が陸へ」の節目になっていた分をのぞく
    s.ruleVersion = RULE_VERSION;
  }
  if (p.formStart != null && !p.cooled) { // 生まれかけ（ルール版3）：熱が冷えていくだけ（命・植物・大気の収支はまだ）
    if (s.tick < p.formedAt) { coolDown(s, p, k); return s; }
    p.cooled = true; // できあがり：ここから命の時間（植物は、いまの気温になれた所から）。めったに出ない地形もここで決まる
    setRare(p);
    p.regions.forEach((g) => { g.temperature = regionTemp(p, g, s.tick); g.plantCenter = g.temperature; });
    s.tempMark = p.temperature; s.phase = 'planet';
    decideUnder(s, p);
  }
  if (p.under == null) decideUnder(s, p); // 前のセーブの星
  s.eco = s.eco || { host: {}, seen: {} };
  const R = makeRng('sim', s.seed, s.tick);
  let d = derive(p);
  const alive = living(s);
  const tr = new Map(), tot = new Map(); // 12/9 夜：Map を配列から作らず1つずつ入れる（同じ中身・同じ順・軽い）
  for (const L of alive) { tr.set(L.id, traits(L.genome)); tot.set(L.id, total(L)); }
  const breathers = alive.reduce((a, L) => a + (L.genome.respiration === 'oxygen' ? tot.get(L.id) : 0), 0);

  // ルール版7：星の明るさのゆっくりしたうねり・めったに起きる自然のできごと（nature.js）
  applyStar(s, p);
  nature(s, p, k, per);
  // ルール版9：しるしの今の効き目（星ぜんたい）と星の危機（町ができてから・防げなければ星がくだける）
  const MK = Object.fromEntries(NEW_ACTS.map((a) => [a, markOf(s, a)]));
  if (crisisStep(s, p, k, per, MK) === 'collapse') { collapse(s, p); return s; }
  if (p.mutagen) p.mutagen = p.mutagen < 0.01 ? 0 : Math.round(p.mutagen * (1 - per(COEF.mutagenDecay)) * 1e5) / 1e5; // 小さな数で止まらないよう細かく丸める
  // 2. 大気と資源の収支（生成 − 消費 − 散逸。マイナスにしない）
  // 光合成する系統も空気を変える（数はすぐゆれるので、ゆっくりならした値で＝長い留守のまとめでもずれにくい）
  const lp = alive.reduce((a, L) => a + tot.get(L.id) * tr.get(L.id).photo, 0);
  s.eco.photo = r3((s.eco.photo || 0) + (lp - (s.eco.photo || 0)) * per(0.01));
  const lifePhoto = s.eco.photo * COEF.photoLife;
  const photo = Math.min(p.co2, (p.regions.reduce((a, g) => a + g.plantBiomass * d.area[g.id], 0) * COEF.photosynthesis + lifePhoto) * d.light * (p.co2 / (p.co2 + 0.05)) * k);
  const resp = Math.min(p.oxygen, breathers * COEF.respiration * k);
  const loss = per((1 - d.retention) * COEF.atmosLoss);
  const hadO2 = d.o2ratio;
  // 岩の風化（ルール版6）：あたたかく、しめった陸ほど二酸化炭素を岩にとじこめる＝気候をゆっくり元にもどす力（小さな差がたまって星がこわれない）
  const weather = Math.min(p.co2, COEF.weathering * p.co2 * clamp((p.temperature + 10) / 50, 0, 2) * (1 - d.liquidCover) * clamp(d.humidity * 1.5, 0.1, 1) * k);
  p.co2 = r6(Math.max(0, p.co2 + p.internalHeat * COEF.volcanism * k + resp + p.pollution * 0.0004 * k - photo - weather) * (1 - loss));
  p.oxygen = r6(Math.max(0, p.oxygen + photo - resp - p.oxygen * per(0.0015)) * (1 - loss)); // 岩が酸素を吸う
  // ルール版7：窒素は「k tick ぶんの散逸」を2回かけていた（放置だと12倍の速さで消えていた）のを直す。
  //   火山の息（ルール版7）：底の熱が、地下の水と窒素を少しずつ地上へもどす＝星ごとの重さ・磁場・気温で決まる、つりあいの空気と海（長い時間で、どの星も同じ干からびた星にならない）
  p.nitrogen = r6(p.nitrogen * (1 - per((1 - d.retention) * COEF.atmosLoss * 0.5)) + p.internalHeat * COEF.outgasN2 * k);
  p.internalHeat = r6(Math.max(0.15, p.internalHeat * (k === 1 ? 0.99997 : 0.99997 ** k)));
  p.pollution = r6(Math.max(0, p.pollution * (k === 1 ? 0.999 : 0.999 ** k)));
  // ルール版18：けむりは ゆっくり空からぬける（smokeBack）・草木が吸う（smokeSink×星の草木の量）
  if (p.smoke) { const pl = p.regions.reduce((a, g) => a + g.plantBiomass * d.area[g.id], 0); p.smoke = p.smoke < 1e-4 ? 0 : r6(p.smoke * (1 - per(COEF.smokeBack + COEF.smokeSink * pl))); }
  p.water = r6(Math.min(2, Math.max(0, p.water - (k === 1 ? p.water * (1 - d.retention) * 0.0008 * (p.temperature > 70 ? 3 : 1) : p.water * per((1 - d.retention) * 0.0008 * (p.temperature > 70 ? 3 : 1)))) + p.internalHeat * COEF.outgasWater * k));

  // 3. 気温（目標へ少しずつ）・地域の気温
  d = derive(p);
  p.prevTemp = p.temperature;
  p.temperature = r3(p.temperature + (targetTemp(p, d, s.tick) - p.temperature) * per(COEF.tempFollow)); // ルール版6：まとめて進める時も k tick ぶん追う（前は1歩ぶんで、放置すると気温がおくれていた）
  p.heatBias = r3(p.heatBias * (1 - per(COEF.heatBiasDecay)));
  // 前の気温（急な変化の死に使う）。まとめて進めた時は、変わった分を1 tick あたりにならす（ルール版6：気候のうねりも気温の追いかけも）
  const prevRegT = p.regions.map((g) => g.temperature); // 地域の順（12/9 夜：番号で引く）
  p.regions.forEach((g) => { g.temperature = regionTemp(p, g, s.tick); });
  d = derive(p);
  const SEA = seasonMap(p, d); // ルール版8：地域ごとの季節の形（緯度は景色の地図から）・冬と乾季のきびしさ（nature.js）
  if (Math.abs(p.temperature - s.tempMark) >= 12) { addEvent(s, 'climate', 'p0', { dir: Math.sign(p.temperature - s.tempMark), temp: Math.round(p.temperature) }, true); s.tempMark = p.temperature; }
  // ルール版10：酸素のできごとは、一度 o2Rearm より少なくなってから（はじめは そのまま）また 0.12 をこえた時だけ（しきいのまわりのゆれで、60時間に100回も歴史に出ていた）
  if (d.o2ratio < COEF.o2Rearm) p.o2Low = true;
  if (hadO2 < 0.12 && d.o2ratio >= 0.12 && p.o2Low !== false) { addEvent(s, 'oxygen', 'p0', {}, true); p.o2Low = false; }

  // 4〜5. 植物と個体群（ルール版6：まとめて進める時も、1 tick ずつ小さく積む＝通常と放置で同じ法則。
  //   ちがうのは「関係（かる・押し合う・共生）と合いかたを k tick のあいだ同じとみなす」ことだけ。k=1 は1回だけ回る）
  // 植物：成長・枯れる・食べられる。枯れた物と死んだ命は「枯れた物」になり、ゆっくり、または分解する命が栄養にもどす（ルール版6）
  // 個体群：すみ分け・かる／かられる・毒と擬態・共生と寄生（ecology.js）・移る（合っているか×あいているか）
  // 12/9 夜：ここから刻みの終わりまで、地域は番号 ri（p.regions の順）・数は系統ごとの数の並び（地域の番号の順）で持つ（名前で引かない＝軽い。
  //   計算の式・順・丸めは前と同じなので、結果も同じ）。地域の表にない数の名前（前の星の物など）も番号をつけて運び、
  //   数の物の名前の順（セーブの形）は ord でおぼえて、最後に前と同じ順で物にもどす
  const regs = p.regions, RN = regs.length, regIds = regs.map((g) => g.id), nA = alive.length;
  const IX = new Map(regIds.map((id, ri) => [id, ri])), KEY = regIds.slice();
  const PK = alive.map((L) => Object.keys(L.pops)); // 数の物の名前（前の順）
  for (const ks of PK) for (const id of ks) if (!IX.has(id)) { IX.set(id, KEY.length); KEY.push(id); }
  const U = KEY.length, cur0 = [], ord = [], HAS = [];
  for (let i = 0; i < nA; i++) {
    const pops = alive[i].pops, a = zeros(U), o = [], h = new Uint8Array(U);
    for (const id of PK[i]) { const x = IX.get(id); a[x] = pops[id]; o.push(x); h[x] = 1; }
    cur0.push(a); ord.push(o); HAS.push(h);
  }
  const ids = alive.map((L) => L.id), GA = alive.map((L) => L.genome), TA = ids.map((id) => tr.get(id));
  const SEA_A = regIds.map((r) => Math.max(SEA?.amp?.[r] || 0, SEA?.wet?.[r] || 0)), SEA_W = regIds.map((r) => SEA?.S?.[r] || 0); // 季節の強さ（関係の計算・この歩のあいだ同じ）
  const eco = relationsIx(ids, GA, TA, cur0, RN, s.eco.host, null, SEA_A, SEA_W, 0); // 表は使いまわしの0番（この歩の終わりまで使う）
  let ec = eco; // 刻みのなかで使う関係（ルール版7：まとめて進める時は、刻みごとに数に合わせて計算しなおす）
  s.eco.host = eco.host;
  const gens0 = Math.floor(s.tick / COEF.generation) - Math.floor((s.tick - k) / COEF.generation);
  const sub = k === 1 ? 1 : Math.min(k, COEF.subSteps), dt = k / sub; // 小さな刻みの数と、1刻みの tick
  const capOf = (g) => Math.max(1, (COEF.capBase + COEF.capPlants * g.plantBiomass) * d.area[g.id] * 4);
  // となりの番号（この歩のあいだ同じ・地域の表にある物だけ＝ない物は 0 なので、とばしても同じ）。NBM：さらに移れる広さのある物（順と重なりはそのまま）
  const NB = regIds.map((id) => nbrs(p, id).map((nb) => IX.get(nb)).filter((x) => x !== undefined && x < RN));
  const NBM = NB.map((l) => l.filter((x) => d.area[regIds[x]] > 0.002));
  const civL = new Set(s.civs.filter((c) => c.state === 'alive').map((c) => c.lineageId));
  const TAME = {}; for (const id in s.tameB || {}) { const x = IX.get(s.tameB[id]); if (x !== undefined && x < RN) TAME[id] = x; } // ルール版17：町の家畜（civ.js）は町の地域でふえやすい
  const FX = alive.map((L, i) => {
    const g = L.genome, t = tr.get(L.id), fv = zeros(RN), fw = new Array(RN);
    const F = { fv, fw, temp: zeros(RN), hab: zeros(RN), reach: zeros(RN), sun: zeros(RN), airO: 0, brain: 0, grav: 0, tox: 0 }; // 合いかたの表（fitPre・fitness）
    fitPre(g, t, d, p, regs, F);
    for (let ri = 0; ri < RN; ri++) fitness(g, t, regs[ri], eco.prey[i * RN + ri] || 0, F, ri);
    const cost = (1 - t.organCost * COEF.organCost) * (1 - 0.1 * g.brainPotential) * (1 - 0.25 * t.toxin) * (1 - 0.2 * t.photo * t.mobility); // 器官・脳・毒・動く光合成は重い
    // 系統ごとに、この歩のあいだ同じ値（前は地域ごとに計算していた・同じ式）
    const moveK = 1 + COEF.spreadRate * MK.spread + (civL.has(L.id) ? COEF.exploreMeet * 0.5 * MK.explore : 0); // 広げる・探求（町の系統は遠くへ）
    return { L, g, t, F, fv, fw, cost, P0: cur0[i], moveK, c09: 0.9 + 0.2 * g.cooperation, civB: 1 + (s.civBoost?.[L.id] || 0), scK: g.cooperation * 0.5 + t.builder * 0.5 - 0.25, ...landFitOf(t), tameR: TAME[L.id] ?? -1, lt: clamp(((g.dna.light ?? 50) - 38) / 24, 0, 1), // ルール版18：明るい色ほど すすの土地で見つかりやすい（窓の絵の明るさの はば 38〜62）
      om: 1 - t.meat, ot: 1 - t.toxin, mig: t.winter === 'migrate', WF: t.winter === 'migrate' ? null : new Array(RN) };
  });
  const sumOf = (P) => { const o = zeros(RN); for (let ri = 0; ri < RN; ri++) { let a = 0; for (let i = 0; i < nA; i++) a = a + (P[i][ri] || 0); o[ri] = a; } return o; };
  let tot0 = sumOf(cur0);
  let cur = cur0, died = zeros(RN);
  const press = zeros(RN);
  const huntOf = (P) => { const o = zeros(RN); for (let ri = 0; ri < RN; ri++) { let a = 0; for (let i = 0; i < nA; i++) { const x = FX[i]; a = a + (x.t.meat >= 0.3 ? (P[i][ri] || 0) * x.t.meat : 0); } o[ri] = a; } return o; };
  let hunt0 = huntOf(cur0);
  // ルール版7：刻みのなかでいちばん少なかった数・多かった数（「ずっと〜だった」の判定を、まとめて進める時も刻みごとに）
  const lo = FX.map(() => Infinity), hi = FX.map(() => -Infinity), lastT = zeros(nA); // lastT：最後の刻みの合計（＝ total(L)・同じ順に足した物）
  const REGI = REGIONS.map((g) => IX.get(g.id)).filter((x) => x !== undefined); // 地域の順に足す（表にない地域は 0）
  // 地域ごとに、この歩のあいだ同じ値（急な気温の変化の死・陸の育む・冬と乾季）
  const SHOCK = regs.map((reg, ri) => clamp((Math.abs(reg.temperature - prevRegT[ri]) / k) * COEF.shockDeath, 0, 0.5));
  const landV = (key) => regs.map((reg) => (reg.ocean ? 0 : reg[key] || 0)), FLD = landV('field'), PND = landV('pond'), RD = landV('road'), MDW = landV('meadow'), SOOT = landV('soot'); // ルール版17：その土地に合う命（歩のあいだ同じ）
  const LANDF = regs.map((reg) => (reg.ocean ? 1 : 1 + COEF.nurtureLand * MK.nurture)), SR = regIds.map((id) => SEA.S[id]), SEAR = regIds.map((id) => SEA.r[id]);
  const thr = 0.06 * (1 - 0.6 * MK.spread), nurtB = 1 + COEF.nurtureBirth * MK.nurture, nurtG = 1 + COEF.nurtureGrow * MK.nurture, rainG = 1 + COEF.rainGrow * markOf(s, 'rain'); // ルール版16：雨のあとしばらく 陸の草がよく育つ
  const ROOM = zeros(RN), SC = zeros(RN), WFm = new Array(RN); // 系統ごとの覚え（NaN＝まだ）
  for (let j = 0; j < sub; j++) {
    // ルール版7：まとめて進める時は、刻みごとに関係（かる・押し合う・共生）と合いかた（植物・枯れた物・かりの獲物）を、
    //   その時の数と景色で計算しなおす（前は k tick のあいだ同じとみなしていて、放置の方が少しあたたかく、植物が多くなっていた）
    if (j > 0 && COEF.relRefresh) {
      ec = relationsIx(ids, GA, TA, cur, RN, ec.host, ec.pairs, SEA_A, SEA_W, 1); // 刻みごとの物は1番（前の刻みの物はもう使わない）
      for (let i = 0; i < nA; i++) { const x = FX[i], pr = ec.prey; for (let ri = 0; ri < RN; ri++) fitness(x.g, x.t, regs[ri], pr[i * RN + ri] || 0, x.F, ri); x.P0 = cur[i]; } // cur はこのあと書きかえない
      tot0 = sumOf(cur);
      hunt0 = huntOf(cur);
    }
    // 4. 植物と枯れた物
    const bioPrev = regs.map((g) => g.plantBiomass);
    for (let ri = 0; ri < RN; ri++) {
      const g = regs[ri];
      if (!nA && !bioPrev[ri] && !g.detritus) continue;
      let eat = 0, build = 0, dec = 0, dig = 0, herdG = 0;
      for (let i = 0; i < nA; i++) { const P = cur[i][ri] || 0; if (P) { const x = FX[i]; const e = P * (1 - x.t.meat) * x.F.reach[ri]; eat += e; herdG += e * (x.t.herd ?? 0); build += P * x.t.builder; dec += P * x.t.decomp; dig += P * x.pb; } }
      let near = 0; for (const n of NB[ri]) near = Math.max(near, bioPrev[n] || 0);
      const b = Math.max(g.plantBiomass, near * 0.02);
      const tf = clamp(1 - Math.abs(g.temperature - g.plantCenter) / COEF.plantWidth, 0, 1);
      const wf = regionWet(p, g, d), kind = regionKind(g), cap = capOf(g);
      const def = 1 - 0.12 * (g.thorn || 0) - 0.12 * (g.toxin || 0) + 0.06 * (g.tall || 0); // 身を守る草はそだちが少しおそい・高い木は光をとる
      const grow = COEF.plantGrowth * clamp(d.light * 1.2 * regionLight(p, g), 0, 1) * wf * clamp(g.nutrient * 2, 0, 1) * tf * b * (1 - b) * def * dt * nurtG * (g.ocean ? 1 : rainG) * (1 - COEF.cutGrow * (g.cut || 0)); // ルール版17：木を切った分だけ育ちがへる // 育む：草がよく育つ・雨（ルール版16）：陸の草も
      press[ri] = clamp(eat / cap, 0, 1);
      if (!g.ocean) { // ルール版17：よく食べられる陸は草原へ（高い木がへる）・水べのすみか作りが ため池を作る
        const mt = clamp((herdG / cap - COEF.meadowHerd) / COEF.meadowSpan, 0, 1), m0 = g.meadow || 0; // 群れて草を食べる命が多いほど
        if (mt > 0 || m0) g.meadow = r6(m0 + (mt - m0) * Math.min(1, COEF.meadowRate * dt));
        if (dig > 0) g.pond = r6(clamp((g.pond || 0) + COEF.pondLife * dt * clamp(dig / cap / COEF.pondDig, 0, 1) * (1 - (g.pond || 0)), 0, 1));
      }
      const graze = press[ri] * 0.02 * g.plantBiomass * dt;
      const die = COEF.plantDeath * g.plantBiomass * (tf < 0.2 ? 3 : 1) * dt;
      g.plantBiomass = r6(clamp(g.plantBiomass + grow - die - graze, 0, 1));
      // 枯れた物（ルール版6）：枯れた草と死んだ命 → ゆっくりくさる・分解する命がはやく栄養にもどす（分解する命の食べ物）
      const det0 = g.detritus || 0, rot = det0 * COEF.rot * dt, eaten = Math.min(det0, det0 * clamp(dec / cap, 0, 1) * COEF.decompRate * dt);
      g.detritus = r6(clamp(det0 + die * 0.5 + (died[ri] || 0) * COEF.corpse - rot - eaten, 0, 1));
      const inflow = kind === 'deep' ? 0.0008 + p.internalHeat * 0.0025 : g.ocean ? 0.0015 + 0.0004 * (p.moons?.length || 0) : kind === 'coast' ? 0.001 : kind === 'rare' && p.rare === 'mushroomValley' ? 0.0016 : 0.0006; // 深い海は底の熱から・衝突でできた月の潮が海をまぜる
      g.nutrient = r6(clamp(g.nutrient - grow * 0.5 + die * 0.1 + rot + eaten * 0.8 + (p.internalHeat * 0.0012 + inflow + build * COEF.builderNutrient + (g.scar || 0) * 0.0004) * dt, 0, 1)); // 町のあった土地は、耕された土のように栄養が多い
    }
    // 5. 個体群（前の刻みの値を読み、次へ書く＝処理の順で結果が変わらない）
    // かる側の数（かられる数は、かる側の数にも合わせる）・この刻みの広さ（12/9：まとめて1回）。系統によらない地域ごとの値も、ここで1回だけ
    const regTot = zeros(RN), hunt = zeros(RN), CAP = zeros(RN), SCL = zeros(RN), ROOM2 = zeros(RN), HR = zeros(RN), TOXP = zeros(RN), PLB = zeros(RN);
    for (let ri = 0; ri < RN; ri++) {
      const g = regs[ri];
      let a = 0, h = 0; for (let i = 0; i < nA; i++) { const v = cur[i][ri] || 0; a += v; h += FX[i].t.meat >= 0.3 ? v * FX[i].t.meat : 0; }
      regTot[ri] = a; hunt[ri] = h; const c = (CAP[ri] = capOf(g));
      SCL[ri] = tot0[ri] > 0 ? regTot[ri] / tot0[ri] : 1; ROOM2[ri] = Math.max(0, 1 - regTot[ri] / (c * COEF.nicheRoom));
      HR[ri] = hunt0[ri] > 0 ? hunt[ri] / hunt0[ri] : 1; // 関係の数は、そのときの数に合わせる
      TOXP[ri] = (g.toxin || 0) * COEF.plantToxin; PLB[ri] = clamp(g.plantBiomass * 3, 0, 1);
    }
    const next = cur.map((P) => P.slice());
    died = zeros(RN);
    const crowd = ec.crowd, symB = ec.symB, symD = ec.symD, kill = ec.kill, hurt = ec.hurt;
    for (let i = 0; i < nA; i++) {
      const x = FX[i], { g, t, fv, cost, P0, moveK, c09, civB, scK, om, ot } = x, Pn = cur[i], nx = next[i], hs = HAS[i], od = ord[i], o = i * RN;
      ROOM.fill(NaN); SC.fill(NaN); // あいている度合い・移る先の点は、系統ごとに1回だけ（12/9）
      const roomOf = (ri) => { let v = ROOM[ri]; if (v === v) return v; v = Math.max(0, 1 - ((crowd[o + ri] || 0) * SCL[ri]) / CAP[ri]) * ROOM2[ri]; ROOM[ri] = v; return v; };
      // ルール版8：渡る先＝となりのうち、住めて（合いかたが足りて）冬と乾季のいちばんおだやかな地域・季節の効き方（nature.js）は要る地域だけ
      //   渡らない系統の季節の効き方は、合いかたによらないので この歩のあいだ使いまわす（同じ値）
      const refugeOf = (ri) => { let b = null; for (const nb of NBM[ri]) if (fv[nb] > 0.3 && (!b || SR[nb] < b.S)) b = { id: regIds[nb], S: SR[nb] }; return b; };
      const WF = x.mig ? WFm.fill(undefined) : x.WF;
      const wfOf = (ri) => WF[ri] || (WF[ri] = winterFx(g, t, regs[ri], SEAR[ri], x.mig ? refugeOf(ri) : null));
      const score = (ri) => { let v = SC[ri]; if (v === v) return v; v = fv[ri] * (0.35 + 0.65 * roomOf(ri)) * (1 - clamp(wfOf(ri).die * COEF.winterAvoid, 0, 0.9)) * LANDF[ri]; SC[ri] = v; return v; }; // 冬と乾季にきびしい所へは移りにくい
      for (let ri = 0; ri < RN; ri++) {
        const P = Pn[ri] || 0;
        if (P <= 0) continue;
        const reg = regs[ri], wf = wfOf(ri);
        const f = fv[ri], rel = P0[ri] > 0 ? P / P0[ri] : 0, hr = HR[ri];
        const scar = (reg.scar || 0) * scK; // 町のあった土地は、むれる命・すみかを作る命にくらしやすく、ほかには少しくらしにくい
        const births = P * g.birthRate * f * roomOf(ri) * cost * c09 * symB[o + ri] * civB * (1 + scar * 0.6) * (wf.birth + nurtB - 1) * (1 + COEF.landFit * (FLD[ri] * x.xf + PND[ri] * x.xp + RD[ri] * x.xr + MDW[ri] * x.xm)) * (ri === x.tameR ? 1 + COEF.tameBirth : 1); // 町の発明（食べ物・育てる・すみか・治す）でふえやすい・ねむる命は少ない・ルール版16：育むでふえる分は ねむる命にも同じだけ（前はかけ算で、育むの連打で ねむる命が損をした＝季節の差が小さくなった）
        const shock = SHOCK[ri];
        const poison = TOXP[ri] * om * ot * PLB[ri]; // 毒の草：毒に強い体（毒をもつ系統）は平気
        const deaths = P * (COEF.baseDeath + COEF.misfitDeath * (1 - f) ** 2 + shock + poison + wf.die) + (kill[o + ri] * hr * (SOOT[ri] ? 1 + COEF.sootSeen * SOOT[ri] * (2 * x.lt - 1) : 1) + hurt[o + ri] + symD[o + ri]) * rel; // ルール版18：すすの土地は 暗い子がまぎれる
        nx[ri] = (nx[ri] || 0) + (births - deaths) * dt;
        died[ri] = (died[ri] || 0) + deaths * dt;
        if (wf.to) { const out = P * wf.out * dt, ti = IX.get(wf.to); nx[ri] -= out; if (!hs[ti]) { hs[ti] = 1; od.push(ti); } nx[ti] = (nx[ti] || 0) + out; } // 渡る：数の一部がおだやかなとなりへ（すむ所が広がる）
        if (t.mobility > 0.2) {
          const here = score(ri);
          for (const nb of NBM[ri]) {
            if (fv[nb] > 0.3 && score(nb) > here + thr) { const out = P * COEF.migrate * t.mobility * dt * moveK; nx[ri] -= out; if (!hs[nb]) { hs[nb] = 1; od.push(nb); } nx[nb] = (nx[nb] || 0) + out; }
          }
        }
      }
    }
    for (let i = 0; i < nA; i++) { const n = next[i]; for (const q of ord[i]) n[q] = r3(Math.max(0, n[q])); }
    cur = next;
    cur.forEach((P, i) => { let T = 0; for (const q of REGI) T += P[q] || 0; lo[i] = Math.min(lo[i], T); hi[i] = Math.max(hi[i], T); lastT[i] = T; });
  }
  s.eco.host = ec.host;
  const landSeen = !colonyOf(p, d)?.under; // ルール版17：海の底のコロニーの窓には土地のしるしが出ない（AIも言わない）
  for (let ri = 0; ri < RN; ri++) {
    const g = regs[ri];
    if (g.scar) g.scar = g.scar < 0.001 ? 0 : Math.round(g.scar * (1 - per(0.00005)) * 1e5) / 1e5; // 町のあった土地は、ゆっくりもとにもどる
    landBack(s, g, per, landSeen); // ルール版17：畑・ため池・木を切ったあと・石の道は、町がなくても ゆっくりもどる
    if (g.soot) g.soot = g.soot < 1e-4 ? 0 : r6(g.soot * (1 - per(COEF.sootBack * (0.5 + clamp(regionWet(p, g, d) / 1.6, 0, 1))))); // ルール版18：すすは雨で少しずつ流れる
    if (g.soot || s.eco.land?.[`${g.id}:soot`]) sootWatch(s, g, landSeen);
    g.plantCenter = r3(g.plantCenter + (g.temperature - g.plantCenter) * per(COEF.plantAdapt));
    if (gens0 > 0 && g.plantBiomass > 0.02) plantEvolve(s, g, press[ri] || 0, d, gens0);
  }
  if (p.smoke || s.eco.smokeW) smokeWatch(s, p, landSeen);
  const totLo = new Map(), totHi = new Map();
  FX.forEach((x, i) => {
    const L = x.L;
    let best = -1;
    for (let ri = 0; ri < RN; ri++) if (best < 0 || (x.P0[ri] || 0) > (x.P0[best] || 0)) best = ri;
    L.why = Math.abs(p.temperature - p.prevTemp) / k > 1.5 ? 'shock' : x.fw[best];
    const o = {}, a = cur[i]; for (const q of ord[i]) o[KEY[q]] = a[q]; // 前と同じ名前の順で物にもどす
    L.pops = o;
    const T = lastT[i]; // total(L) と同じ値（同じ数を同じ順に足した物・12/9 夜）
    tot.set(L.id, T); totLo.set(L.id, lo[i]); totHi.set(L.id, hi[i]);
    L.peak = Math.max(L.peak, Math.round(T));
  });

  // 関係から生まれたことを、はじめての時だけ歴史に（決めて起こすのではなく、起きたのを見つけて書く）
  const seen = s.eco.seen, mark = (key, type, target, tags = {}) => { if (!seen[key]) { seen[key] = s.tick; addEvent(s, type, target, tags, true); } };
  const hunter = alive.filter((L) => tr.get(L.id).meat > 0.55 && tot.get(L.id) > 30).sort((a, b) => tot.get(b.id) - tot.get(a.id))[0];
  if (hunter && alive.reduce((a, L, i) => a + eco.hunted[i], 0) > 2) mark('hunt', 'hunt', hunter.id);
  for (let i = 0; i < nA; i++) {
    const L = alive[i], h = eco.host[L.id];
    if (h && tot.get(L.id) > 20) mark(L.genome.parasite < 0.5 ? 'mutual' : 'parasite', L.genome.parasite < 0.5 ? 'mutual' : 'parasite', L.id, { host: h });
    if (eco.mimic[i] > 0.3 && tr.get(L.id).toxin < 0.2 && tot.get(L.id) > 30) mark('mimic', 'mimic', L.id);
    if (tr.get(L.id).builder > 0.5 && tot.get(L.id) > 100) mark('build', 'build', L.id, { water: tr.get(L.id).aquatic > 0.6 });
  }
  // 大きな絶滅のあと、短いあいだにたくさん枝分かれしたら「いっきに広がった」
  const bigLoss = s.events.some((e) => e.type === 'extinct' && e.major && s.tick - e.t < 400), burst = s.events.filter((e) => e.type === 'speciation' && s.tick - e.t < 80).length;
  if (bigLoss && burst >= 5 && s.tick - (seen.radiation || -1e9) > 2000) { seen.radiation = s.tick; addEvent(s, 'radiation', 'p0', {}, true); }

  // 6. 世代：絶滅の判定・変異と分岐・命の発生
  for (const L of alive) {
    if (totHi.get(L.id) < 1) { // どの刻みでも1より少ない
      L.low += k;
      if (L.low >= COEF.extinctGrace) {
        L.extinct = s.tick;
        const others = alive.some((o) => o !== L && !o.extinct);
        addEvent(s, 'extinct', L.id, { cause: L.why || 'compete', peak: L.peak }, L.peak >= 150 || !others);
      }
    } else L.low = 0;
  }
  const gens = Math.floor(s.tick / COEF.generation) - Math.floor((s.tick - k) / COEF.generation); // この歩でこえた世代の数
  if (gens > 0) {
    // 空き（ルール版4）：数が場所の広さより少ないほど（大量絶滅のあとなど）、いっきに枝分かれしやすい＝適応放散
    const capAll = p.regions.reduce((a, g) => a + (COEF.capBase + COEF.capPlants * g.plantBiomass) * d.area[g.id] * 4, 0);
    const open = clamp(1 - alive.reduce((a, L) => a + tot.get(L.id), 0) / Math.max(1, capAll), 0, 1);
    for (const L of alive) {
      if (L.extinct || tot.get(L.id) < 15) continue;
      const lake = p.rare === 'glowLake' ? (L.pops.r8 || 0) / Math.max(1, tot.get(L.id)) : 0; // 光る湖にすむ系統は、ゆらぎやすい
      const boost = (1 + p.pollution * 0.5) * (1 + (p.mutagen || 0) * COEF.mutagenBoost) * (1 + lake * 0.8); // 汚れと「変異をうながす」で枝分かれしやすく
      const c1 = COEF.speciationChance * (L.genome.mutationRate / 0.06) * boost * (1 + COEF.radiation * open);
      if (!R.chance(gens === 1 ? c1 : 1 - (1 - Math.min(1, c1)) ** gens)) continue;
      // 系統の数は処理の上限。いっぱいのときは、まず「よく似た2つの系統」を1つにまとめる（数はそのまま・ルール版6）。
      // 似た組がなければ、いちばん少ない系統が押し出される。どちらでも新しい枝分かれは止めない
      const now = living(s);
      if (now.length >= COEF.maxLineages + Math.round((p.mutagen || 0) * COEF.mutagenRoom)) {
        // 枝分かれできるのは、いちばん少ない系統の2倍より多い系統だけ（前と同じ）。あきは「よく似た組のまとめ」で作り、なければ少ない系統が押し出される
        let weak = null, wt = 0; // いちばん少ない系統（同じ数なら id の小さい方）。12/9：並べかえずに1回で
        for (const o of now) { if (o === L) continue; const ot = total(o); if (!weak || ot < wt || (ot === wt && o.id < weak.id)) { weak = o; wt = ot; } }
        if (!weak || total(weak) >= tot.get(L.id) * 0.5) continue;
        if (!mergeSimilar(s, now.filter((o) => o !== L))) {
          weak.extinct = s.tick; weak.why = 'compete';
          addEvent(s, 'extinct', weak.id, { cause: 'compete', peak: weak.peak }, weak.peak >= 150);
        }
      }
      const where = p.regions.map((g) => g.id).sort((a, b) => (L.pops[b] || 0) - (L.pops[a] || 0))[R.int(0, 1)];
      const share = (L.pops[where] || 0) * 0.15;
      if (share < 2) continue;
      L.pops[where] = r3(L.pops[where] - share);
      // まざる子（ルール版5）：共生の相手がその場所にいると、ときどき相手と体の部品・色・性質がまざった子が生まれる。
      // すみつく命は、相手の体をのっとった子を生むことがある（どちらも決まったイベントではなく、共生の強さと運しだい）
      const key = `L${s.nextLineage}`, H = s.eco.host[L.id] && s.lineages.find((o) => o.id === s.eco.host[L.id] && !o.extinct);
      let genome = null, kind = '';
      if (H && (H.pops[where] || 0) > 5) {
        const fr = makeRng('fuse', s.seed, s.tick, L.id), sym = L.genome.symbiosis;
        if (L.genome.parasite < 0.5 && fr.chance(COEF.fuseChance * sym)) { genome = fuseGenome(L.genome, H.genome, key, boost); kind = 'fusion'; }
        else if (L.genome.parasite >= 0.5 && fr.chance(COEF.takeoverChance * sym * L.genome.parasite)) { genome = takeoverGenome(L.genome, H.genome, key, boost); kind = 'takeover'; }
      }
      const child = newLineage(s, genome || mutateGenome(L.genome, key, boost), L, { [where]: r3(share) }, kind ? H : null, kind, boost);
      if (kind) { child.mix = { kind, with: H.id }; addEvent(s, kind, child.id, { parent: L.id, host: H.id }, !s.eco.seen[kind]); s.eco.seen[kind] = s.eco.seen[kind] || s.tick; }
      else addEvent(s, 'speciation', child.id, { parent: L.id, plan: child.genome.dna.bodyPlan !== L.genome.dna.bodyPlan ? child.genome.dna.bodyPlan : '', ...(child.genome.dna.form21 && child.genome.dna.form21 !== L.genome.dna.form21 ? { form: child.genome.dna.form21 } : {}) }, false); // ルール版21：新しい体型（見た目だけ）になった子は form も
    }
  }
  // ルール版11：見た目が環境に合っていく（どの系統にも・世代ごと・pulse.js）。窓の地域は コロニーの場所（view と同じ colonyOf）
  const col11 = colonyOf(p, d), g11 = col11 && p.regions.find((x) => x.id === col11.region), W11 = g11 ? { id: g11.id, kind: regionKind(g11), band: g11.band || null } : null;
  const ctx11 = { season: SEA, wet: (g) => regionWet(p, g, d) / 1.6, light: (g) => regionLight(p, g) * (1 - 0.5 * (SEA.r[g.id]?.polar || 0)), hunted: new Map(ids.map((id, i) => [id, eco.hunted[i]])) };
  if (gens > 0) adaptAll(s, p, living(s), gens, ctx11, W11);
  // ルール版9：生まれ変わりの星が住めるようになったら、前の星を生きのびた命 → コロニーの保管庫 の順にもどる（系統の id・名前・遺伝子はそのまま）
  if (s.ark?.length) releaseArk(s, p, d);
  if (s.seeds && (s.seeds.open || !s.ark?.length) && p.cooled) plantSeeds(s, p, d); // ルール版18：保管庫をあけたら（もどる子が いない時は 星が冷えたら）草の種をまく
  if (!living(s).length && !s.ark?.length) {
    // 命の発生：ふつうは浅い海で。底の熱が強い星では、ときどき深い海の熱水のそばで（空気を使わない命から）
    const deepStart = p.key && makeRng('origin', s.seed, s.tick).chance(p.internalHeat * 0.4);
    const sea = p.regions.find((g) => g.id === (deepStart ? 'r7' : 'r3')) || p.regions.find((g) => g.ocean);
    if (d.liquidCover > 0.05 && sea.temperature > -5 && sea.temperature < 75 && sea.nutrient > 0.08 && R.chance(per(COEF.lifeChance))) {
      const first = !s.lineages.length;
      let g0 = firstGenome(`${s.seed}-${s.tick}`, { temperature: sea.temperature, o2ratio: deepStart ? 0 : d.o2ratio }), ancient = false;
      const rec = [...(s.strata || []), ...(s.eras || [])];
      if (!first && rec.length && makeRng('ancient', s.seed, s.tick).chance(0.5)) { // 眠っていた命（ルール版6）：ふたたび生まれる命が、地層の古い命の形と色ににる
        const a = rec[makeRng('ancient-pick', s.seed, s.tick).int(0, rec.length - 1)];
        g0 = { ...g0, dna: { ...g0.dna, bodyPlan: ['blob', 'floater'].includes(a.plan) ? a.plan : g0.dna.bodyPlan, hue: a.hue ?? g0.dna.hue } };
        ancient = true;
      }
      newLineage(s, g0, null, { [sea.id]: 20 });
      for (const g of p.regions) if (g === sea || g.id === 'r3') g.plantBiomass = Math.max(g.plantBiomass, 0.05); // 光のとどく浅い海には、いつも小さな藻
      addEvent(s, first ? 'life' : 'revival', 'p0', { deep: !!deepStart, ancient }, true);
      s.phase = s.civs.some((c) => c.state === 'alive') ? 'civ' : 'life';
    }
  }

  // 6.5 地形（ルール版6）：terraEvery tick ごとに、火山・隆起・侵食と堆積・サンゴの島で高さが少しずつ変わる
  const tUp = Math.floor(s.tick / COEF.terraEvery) - Math.floor((s.tick - k) / COEF.terraEvery);
  if (tUp > 0 && p.key && (p.formStart == null || p.cooled)) terraform(s, p, d, tUp, alive);

  // 7. 文明
  const alive2 = living(s);
  s.civBoost = {}; s.tameB = {}; // ルール版17：家畜（civ.js がこの歩で書く・次の歩の births が読む）
  const tr2 = new Map(), tot2 = new Map(), hunted = new Map(); // 12/9 夜：1つずつ入れる（同じ中身・同じ順）。かられた数は Map で（id ごとの物を作らない）
  for (const L of alive2) { tr2.set(L.id, tr.get(L.id) || traits(L.genome)); tot2.set(L.id, total(L)); }
  for (let i = 0; i < nA; i++) hunted.set(ids[i], eco.hunted[i]);
  updateCivs(s, d, { alive: alive2, traits: tr2, total: tot2, lo: totLo, hi: totHi, hunted, marks: MK, want: s.crisis ? CRISIS_FNS[s.crisis.kind] : null, wantW: 1 + 4 * MK.wisdom, wet: (g) => townWet(p, g, d) }, k); // ルール版23：町の家は townWet（ctx11.wet は草と命のまま）
  if (s.noraQ?.length) freeNora(s, W11);
  pulseStep(s, p, k, ctx11, W11); // ルール版11：窓の景色が しずかなほど変わりやすく（pulse.js）
  s.phase = s.civs.some((c) => c.state === 'alive') ? 'civ' : alive2.length ? 'life' : 'planet';
  milestones(s, totLo);

  // 8. 制約の検証（有限・マイナスなし）。古い絶滅系統は少しずつ整理
  const bad = checkInvariants(s);
  if (bad.length) { sanitize(s); addEvent(s, 'error', 'p0', { what: bad[0] }, false); }
  compactRuins(s);
  const dead = s.lineages.filter((L) => L.extinct);
  if (dead.length > 80) { const old = dead.slice(0, dead.length - 80), drop = new Set(old.map((L) => L.id)); bury(s, old); s.lineages = s.lineages.filter((L) => !drop.has(L.id)); }
  return s;
}

// 地形の変化（ルール版6）：低い解像度の「変わった分」p.terra.d（TW×TH）を、もとの景色の地図に重ねる（geo.js の terraMaps）
//   火山：底の熱で、星ごとの熱い点（ゆっくり動く）がもりあがる／隆起：ゆっくり動く帯がもちあがる（底の熱しだい）
//   侵食と堆積：高い所がけずれて低い所へ（雨の多い星ほど速い）／サンゴの島：浅い海ですみかを作る命が多いと、岸ぎわの海が浅く、やがて陸に
function terraform(s, p, d, n, alive) {
  const T = p.terra || (p.terra = { v: 0, d: new Array(TW * TH).fill(0), hot: null });
  const r = makeRng('terra', s.seed, s.tick), low = lowElev(p.key), D = T.d;
  if (!T.hot) { const hr = makeRng('terra-hot', p.key); T.hot = Array.from({ length: hr.int(2, 4) }, () => [hr.int(0, TW - 1), hr.int(1, TH - 2)]); }
  const heat = p.internalHeat, idx = (u, v) => ((v + TH) % TH) * TW + ((u + TW) % TW), add = (u, v, x) => { if (v >= 0 && v < TH) D[idx(u, v)] += x; };
  for (const h of T.hot) { // 火山
    const up = COEF.terraVolcano * heat * n * (1 + (p.spices || []).filter((x) => x === 'volcano').length * 0.3);
    add(h[0], h[1], up); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) add(h[0] + a, h[1] + b, up * 0.4);
    if (r.chance(Math.min(1, 0.04 * n))) { h[0] = (h[0] + r.int(-1, 1) + TW) % TW; h[1] = Math.max(1, Math.min(TH - 2, h[1] + r.int(-1, 1))); } // 熱い点がゆっくり動く
  }
  const ph = s.tick / COEF.terraCycle; // 隆起の帯
  for (let v = 0; v < TH; v++) for (let u = 0; u < TW; u++) if (Math.sin(((u / TW) * 2 + v / TH * 0.6 + ph) * Math.PI * 2) > 0.92) D[idx(u, v)] += COEF.terraUplift * heat * n;
  const wet = clamp(d.humidity * 1.5, 0.1, 1), H = D.map((x, i) => x + low[i]), out = D.slice(); // 侵食と堆積（全体の高さの合計は変えない）
  for (let v = 0; v < TH; v++) for (let u = 0; u < TW; u++) {
    const i = idx(u, v), nb = [idx(u + 1, v), idx(u - 1, v), ...(v > 0 ? [idx(u, v - 1)] : []), ...(v < TH - 1 ? [idx(u, v + 1)] : [])];
    const avg = nb.reduce((a, j) => a + H[j], 0) / nb.length;
    out[i] += (avg - H[i]) * COEF.terraErode * wet * Math.min(4, n);
  }
  const reef = alive.reduce((a, L) => a + (L.pops.r3 || 0) * traits(L.genome).builder * (traits(L.genome).aquatic > 0.6 ? 1 : 0), 0);
  let newLand = false;
  if (reef > 150) { // サンゴの島：岸ぎわの浅い海（海の高さのすぐ下）がもちあがる
    const sea = [...low].map((x, i) => x + out[i]).sort((a, b) => a - b)[Math.floor(clamp(d.oceanFrac, 0, 0.95) * (TW * TH - 1))];
    for (let i = 0; i < TW * TH; i++) { const h = low[i] + out[i]; if (h < sea && h > sea - 0.05 && r.chance(0.3)) { out[i] += COEF.terraReef * Math.min(1, reef / 1000) * n; if (low[i] + out[i] >= sea) newLand = true; } }
  }
  for (let i = 0; i < D.length; i++) D[i] = Math.round(clamp(out[i], -0.3, 0.3) * 1e4) / 1e4;
  T.v++;
  const seen = s.eco.seen, top = Math.max(...D);
  if (top > 0.12 && !seen.uplift) { seen.uplift = s.tick; addEvent(s, 'uplift', 'p0', {}, true); }
  if (newLand && !seen.island) { seen.island = s.tick; addEvent(s, 'island', 'p0', {}, true); }
}

// 化石（ルール版5）：古い絶滅系統は消さず、分かれ目の特徴（体型・色・大きさ・どこから分かれたか・まざった子か）だけ地層に残す。
// 地層がいっぱいになったら、古い物から「時代」にまとめる（記録の上限・世界の可能性はせばめない）
function bury(s, list) {
  const st = s.strata || (s.strata = []), eras = s.eras || (s.eras = []);
  for (const L of list) {
    if (L.peak < 10 || L.why === 'merged') { s.buriedSmall = (s.buriedSmall || 0) + 1; continue; }
    const d = L.genome.dna;
    st.push({ id: L.id, parentId: L.parentId, born: L.born, t: L.extinct, peak: L.peak, gen: L.gen, plan: d.bodyPlan, hue: d.hue ?? 0, size: r3(traits(L.genome).size), mix: L.mix?.kind || '' });
  }
  while (st.length > COEF.strataMax) {
    const chunk = st.splice(0, 20), top = chunk.reduce((a, b) => (b.peak > a.peak ? b : a));
    eras.push({ from: chunk[0].born, to: chunk[chunk.length - 1].t, n: chunk.length, peak: chunk.reduce((a, b) => a + b.peak, 0), plan: top.plan, hue: top.hue, size: top.size });
  }
  while (eras.length > COEF.eraMax) {
    const [a, b] = eras.splice(0, 2), top = a.peak >= b.peak ? a : b;
    eras.unshift({ from: a.from, to: b.to, n: a.n + b.n, peak: a.peak + b.peak, plan: top.plan, hue: top.hue, size: top.size });
  }
}
// 地層の絵に渡す層（古い順・2〜6）：まとめた時代＋残した化石＋まだ系統の表にある古い絶滅系統を、時間で分ける
export function strataLayers(s) {
  const rec = [...(s.strata || []), ...s.lineages.filter((L) => L.extinct && L.peak >= 10 && s.tick - L.extinct > 1500).map((L) => ({ t: L.extinct, born: L.born, peak: L.peak, plan: L.genome.dna.bodyPlan, hue: L.genome.dna.hue ?? 0, size: traits(L.genome).size }))].sort((a, b) => a.t - b.t);
  const layers = (s.eras || []).map((e) => ({ collapse: e.collapse || 0, plan: e.plan, hue: e.hue, size: e.size, n: Math.min(3, 1 + Math.floor(Math.log10(e.peak + 1) / 1.5)), t: e.to }));
  const per = Math.max(3, Math.ceil(rec.length / Math.max(1, 6 - layers.length)));
  for (let i = 0; i + 3 <= rec.length; i += per) {
    const chunk = rec.slice(i, i + per), top = chunk.reduce((a, b) => (b.peak > a.peak ? b : a));
    layers.push({ plan: top.plan, hue: top.hue, size: r3(top.size), n: Math.min(3, chunk.filter((x) => x.peak >= 40).length || 1), t: chunk[chunk.length - 1].t });
  }
  while (layers.length > 6) { const [a, b] = layers.splice(0, 2); layers.unshift({ ...(a.n >= b.n ? a : b), t: b.t, n: Math.min(3, a.n + b.n) }); }
  return layers.length >= 2 ? layers : [];
}

// ---- 星の一生（ルール版9）----
const LANDISH = ['r0', 'r1', 'r2', 'r4', 'r5', 'r6', 'r8'];
// コロニーの場所（geo.js の colonySpot）。under＝海の底：陸がほとんどない星・生まれ変わりで海に降りた時（回ごとに seed で）
export const colonyOf = (p, d = derive(p)) => colonySpot({ key: p.key, rare: p.rare || null, terra: p.terra || null, oceanFrac: d.oceanFrac, under: p.under });
function decideUnder(s, p) {
  if (!p.key) { p.under = false; return; }
  p.under = 1 - derive(p).oceanFrac < COEF.underLand || ((s.cycle || 0) > 0 && makeRng('sea-landing', p.key).chance(COEF.seaLanding));
}
// 崩壊：生きのびる系統と保管庫を選び、町の知識と発明は地層の下の「古い遺跡」に、化石の地層に崩壊の層を1つ。星はくだけはじめる（shatterTicks）
function collapse(s, p) {
  const kind = s.crisis?.kind || 'asteroid', col = colonyOf(p), ark = arkOf(s, col?.region || 'r1');
  // ルール版18：保管庫は 町の家畜と ノラの子も 守る（数の多い順に stockMax まで・stock）・草の種も（前の星の陸の草木が多いほど 多い）
  const LIVE = new Map(s.lineages.filter((L) => !L.extinct).map((L) => [L.id, L])), tot = (L) => Object.values(L.pops).reduce((a, b) => a + b, 0);
  const stock = [...new Set([...s.civs.filter((c) => c.state === 'alive' && c.tame).map((c) => c.tame), ...[...LIVE.values()].filter((L) => L.nora).map((L) => L.id)])]
    .filter((id) => LIVE.has(id) && !ark.some((a) => a.id === id)).sort((x, y) => tot(LIVE.get(y)) - tot(LIVE.get(x)) || (x < y ? -1 : 1)).slice(0, COEF.stockMax);
  for (const id of stock) ark.push({ id, how: 'stock' });
  const landG = p.regions.filter((g) => !g.ocean), landPlant = landG.reduce((a, g) => a + g.plantBiomass, 0) / Math.max(1, landG.length);
  s.seeds = landPlant > 0.02 ? { amt: r3(clamp(0.4 + landPlant, 0.4, 1)), from: s.cycle || 0 } : null;
  const keep = new Set(ark.map((a) => a.id));
  s.ark = ark.map((a) => { const L = s.lineages.find((x) => x.id === a.id); return { how: a.how, L: { ...L, pops: {} } }; });
  s.lineages = s.lineages.filter((L) => !keep.has(L.id));
  let top = null;
  for (const L of s.lineages) { if (!L.extinct) { L.extinct = s.tick; L.why = 'collapse'; } if (!top || L.peak > top.peak) top = L; }
  if (s.civs.length) {
    const techs = [];
    for (const c of s.civs) for (const x of [...(c.techs || []), ...(c.lost || [])]) if (!techs.some((y) => y.sig === x.sig)) techs.push(x);
    techs.sort((a, b) => b.lv - a.lv);
    const old = s.oldRuins || (s.oldRuins = []);
    // ルール版18：前の星の遺跡が窓に出るよう、いちばん大きかった町の見た目のもと（look）も のこす（窓の town.js が 半分うもれた家に）
    const big = [...s.civs].sort((x, y) => (y.buildings || 0) - (x.buildings || 0) || (x.id < y.id ? -1 : 1))[0];
    const look = big ? { id: big.id, cultureSeed: big.cultureSeed, material: big.material, energy: big.energy, habitat: big.habitat || null, hands: big.hands, floatTech: !!big.floatTech, techLevel: Math.min(6, big.techLevel || 0), clim: big.clim || null, techs: (big.techs || []).slice(-6).map((x) => ({ ...x })) } : null;
    old.push({ cycle: s.cycle || 0, name: p.name, n: s.civs.length, knowledge: r3(s.civs.reduce((a, c) => a + (c.knowledge || 0), 0) * 0.3), techs: techs.slice(0, 12).map((x) => ({ ...x })), ...(look ? { look } : {}) });
    if (old.length > COEF.oldRuinsMax) old.splice(0, old.length - COEF.oldRuinsMax);
  }
  bury(s, s.lineages.filter((L) => L.extinct));
  (s.eras || (s.eras = [])).push({ from: p.formedAt ?? 0, to: s.tick, n: s.lineages.length, peak: s.lineages.reduce((a, L) => a + (L.peak || 0), 0), plan: top?.genome.dna.bodyPlan || 'blob', hue: top?.genome.dna.hue ?? 0, size: top ? r3(traits(top.genome).size) : 0.3, collapse: (s.cycle || 0) + 1 });
  s.lineages = [];
  addEvent(s, 'collapse', 'p0', { kind, cycle: s.cycle || 0, name: p.name, saved: ark.length }, true);
  s.crisis = null; s.crisisLast = null; s.cycleCiv = null;
  s.marks = []; // ルール版10：しるしはその星の物（くだけた星で押した繁栄・育む が、次の星の町や命のもどりに効いて cause もついていた）
  for (const c of s.civs) s.knowTop = Math.max(s.knowTop || 0, c.knowledge || 0); // ルール版10：次の星の町が受けつぐ知識の上限（くだけた星の いちばん物知りだった町まで）
  s.civs = []; s.civProgress = {}; s.civMet = {}; s.civBoost = {};
  p.shatter = { start: s.tick, until: s.tick + COEF.shatterTicks, kind };
  s.phase = 'shatter';
}
// くだけ終わり：星屑へ（前の星のかけら s.shards で少し早くたまる）。材料2つ → 生まれかけ → できあがり は、ふつうの星と同じ
function finishCollapse(s, p) {
  s.wreck = { name: p.name, key: p.key, choice: p.choice, accent: p.accent || null, hue: p.hue || 0, cycle: s.cycle || 0, kind: p.shatter.kind };
  s.planet = null; s.cycle = (s.cycle || 0) + 1; s.phase = 'dust'; s.era = 'planet';
  s.totalGathered = 0; s.firstPick = null; s.shards = COEF.shardDust; s.landAt = null;
  s.eco = { host: {}, seen: s.eco?.seen || {} };
}
// 生きのびた命（深い海・もぐる）→ コロニーの保管庫 の順にもどる。住めるようになったら（命の発生と同じしきい）
function releaseArk(s, p, d) {
  const sea = p.regions.find((g) => g.id === 'r3') || p.regions.find((g) => g.ocean);
  if (!(sea && d.liquidCover > 0.05 && sea.temperature > -5 && sea.temperature < 75 && sea.nutrient > 0.08)) return;
  const wild = s.ark.filter((a) => a.how !== 'vault' && a.how !== 'stock'); // ルール版18：家畜とノラ（stock）は 保管庫と いっしょに
  const list = wild.length ? wild : s.arkAt == null || s.tick - s.arkAt >= COEF.vaultDelay ? s.ark : [];
  if (!list.length) return;
  const col = colonyOf(p, d), RG = Object.fromEntries(p.regions.map((g) => [g.id, g]));
  for (const a of list) {
    const t = traits(a.L.genome);
    let rid = a.how === 'deep' && RG.r7 && d.area.r7 > 0.002 ? 'r7' : null;
    if (!rid && (a.how === 'vault' || a.how === 'stock') && RG[col?.region] && habitatFit(t, RG[col.region], a.L.genome, p) >= 0.4) rid = col.region;
    if (!rid) rid = ['r3', 'r5', 'r1'].filter((id) => RG[id]).sort((x, y) => habitatFit(t, RG[y], a.L.genome, p) - habitatFit(t, RG[x], a.L.genome, p))[0] || 'r3';
    s.lineages.push({ ...a.L, pops: { [rid]: 20 }, extinct: null, low: 0, why: null, back: s.cycle || 0 });
  }
  s.ark = s.ark.filter((a) => !list.includes(a));
  if (s.arkAt == null) s.arkAt = s.tick;
  if (!s.ark.length) s.arkAt = null;
  for (const g of p.regions) if (g.id === 'r3' || g.id === 'r7') g.plantBiomass = Math.max(g.plantBiomass, 0.05);
  const nStock = list.filter((a) => a.how === 'stock').length, vault = list.some((a) => a.how === 'vault' || a.how === 'stock');
  addEvent(s, 'return', 'p0', { how: vault ? 'vault' : 'wild', n: list.length, ...(nStock ? { stock: nStock } : {}) }, true);
  if (vault && s.seeds) s.seeds.open = true; // ルール版18：保管庫をあけたら、草の種もまく（plantSeeds）
  s.phase = 'life';
}
// ルール版18：保管庫の草の種：コロニーのまわり（コロニーの地域と となり）の 陸と岸のうち、草が育てる気温と水のある所に まく（まけなければ待つ）
function plantSeeds(s, p, d) {
  const col = colonyOf(p, d), near = new Set([col?.region, ...(NEIGHBORS[col?.region] || [])]);
  let at = p.regions.filter((g) => !g.ocean && (near.has(g.id) || col?.under) && g.temperature > -8 && g.temperature < 48 && d.liquidCover > 0.05);
  if (!at.length) at = p.regions.filter((g) => !g.ocean && g.temperature > -8 && g.temperature < 48 && d.liquidCover > 0.05);
  if (!at.length) return;
  const amt = s.seeds.amt;
  for (const g of at) { g.plantBiomass = Math.max(g.plantBiomass, r6(COEF.seedPlant * amt)); g.nutrient = Math.max(g.nutrient, 0.2); }
  addEvent(s, 'seeds', 'p0', { n: at.length, from: s.seeds.from, watch: !col?.under }, true);
  s.seeds = null;
}
// できごとの目じるし（ルール版9）：時代のかわり目・はじめて陸に・絶滅をまぬがれた（育む・広げるのしるしの間）・その回のはじめての町
function milestones(s, totLo) {
  const era = eraOf(s);
  if (era !== s.era) {
    const seen = s.eraSeen || (s.eraSeen = {}), key = `${s.cycle || 0}:${era}`, long = s.tick - (s.eraAt ?? -1e9) >= 1800;
    const major = !seen[key] || (long && (era === 'life' || era === 'planet') && s.era === (era === 'life' ? 'civ' : 'life'));
    addEvent(s, 'era', 'p0', { from: s.era || 'planet', to: era }, major);
    seen[key] = s.tick; s.era = era; s.eraAt = s.tick;
    for (const k of Object.keys(seen)) if (Number(k.split(':')[0]) < (s.cycle || 0)) delete seen[k];
  }
  const alive = living(s);
  if (s.landAt == null) { const L = alive.find((x) => LANDISH.some((r) => (x.pops[r] || 0) > 5)); if (L) { s.landAt = s.tick; addEvent(s, 'land', L.id, {}, true); } }
  const help = markOf(s, 'nurture') + markOf(s, 'spread') > 0;
  for (const L of alive) {
    const lo = totLo.get(L.id);
    if (lo != null && lo < 5 && L.dip == null && !L.rescued) L.dip = s.tick;
    if (L.dip == null) continue;
    if (s.tick - L.dip > 1200) { delete L.dip; continue; }
    if (total(L) > 30) { delete L.dip; if (help) { L.rescued = true; addEvent(s, 'rescue', L.id, {}, true); } }
  }
  if (s.cycleCiv == null && s.civs.some((c) => c.state === 'alive')) s.cycleCiv = s.tick;
}

// 生まれかけの1歩：気温が目標（熱が引いていく）へ近づき、地域の気温も合わせる。まとめて進めた時は k 歩ぶん
function coolDown(s, p, k) {
  const d = derive(p), f = 1 - (1 - COEF.tempFollow * 3) ** k; // 生まれかけは、ふだんの3倍の速さで熱を追う
  p.prevTemp = p.temperature;
  p.temperature = r3(p.temperature + (targetTemp(p, d, s.tick) - p.temperature) * f);
  p.regions.forEach((g) => { g.temperature = regionTemp(p, g, s.tick); });
  s.phase = 'forming';
}

export function runFor(s, n) { const m = Math.min(Math.max(0, Math.floor(n)), COEF.maxCatchUp); for (let i = 0; i < m; i++) step(s); return m; }

// 放置のあと（03 の 8）：経った時間ぶん。時計がもどっていたら進めない。
// 短い留守（exactCatchUp まで）は1 tick ずつ。それより長い分は coarse tick ずつまとめて近似し、最後の exactCatchUp は1 tick ずつ。
// maxAway（およそ1日）をこえた分は進めない（長い留守で、取り返しのつかない災害が続かないように）
export function catchUpPlan(ticks) {
  const n = Math.min(Math.max(0, Math.floor(ticks || 0)), COEF.maxAway);
  const coarse = Math.floor((n - Math.min(n, COEF.exactCatchUp)) / COEF.coarse);
  const exact = n - coarse * COEF.coarse; // あまりも1 tick ずつ（経った時間ぴったり進める）
  return { coarse, exact, ticks: n };
}
// 少しずつ進める用（画面を止めずに、窓の外が早回しで変わっていく）。まとめた歩は log に残して、replay で同じにもどせる
export function beginCatchUp(s, elapsedMs, tickMs) {
  const plan = elapsedMs > 0 ? catchUpPlan(elapsedMs / tickMs) : catchUpPlan(0);
  if (plan.coarse) s.log.push({ t: s.tick, type: 'idle', arg: plan.coarse });
  return plan;
}
export function advance(s, job, maxSteps = Infinity) {
  for (let n = 0; n < maxSteps && (job.coarse > 0 || job.exact > 0); n++) {
    if (job.coarse > 0) { step(s, COEF.coarse); job.coarse--; } else { step(s); job.exact--; }
  }
  return job.coarse <= 0 && job.exact <= 0;
}
export const jobTicksLeft = (job) => (job ? Math.max(0, job.coarse) * COEF.coarse + Math.max(0, job.exact) : 0);
export function catchUp(s, elapsedMs, tickMs) { const job = beginCatchUp(s, elapsedMs, tickMs); advance(s, job); return job.ticks; }

// 同じ seed と操作の列から、同じ世界をもう一度（まとめて進めた留守 idle もそのとおりに）
export function replay(seed, log, ticks) {
  const s = createUniverse(seed);
  let i = 0;
  // 12/9：留守のまとめの途中で押した操作（早回しの間も画面はさわれる）は、その時のまとめの歩の前に入れる（前は まとめを先に全部進めてから入れていて、同じにもどらなかった）
  const during = () => { while (i < log.length && log[i].t <= s.tick && log[i].type !== 'idle') { const e = log[i++]; act(s, e.type, e.arg); } };
  while (s.tick < ticks) {
    while (i < log.length && log[i].t <= s.tick) {
      const e = log[i++];
      if (e.type === 'idle') { for (let j = 0; j < e.arg; j++) { during(); step(s, COEF.coarse); } } else act(s, e.type, e.arg);
    }
    if (s.tick < ticks) step(s);
  }
  return s;
}

const NONNEG = ['oxygen', 'co2', 'nitrogen', 'water', 'floatMineral', 'pollution', 'internalHeat'];
export function checkInvariants(s) {
  const bad = [];
  if (!Number.isFinite(s.stardust) || s.stardust < 0) bad.push('stardust');
  const p = s.planet;
  if (!p) return bad;
  for (const k of NONNEG) if (!Number.isFinite(p[k]) || p[k] < 0) bad.push(k);
  if (!Number.isFinite(p.temperature)) bad.push('temperature');
  for (const g of p.regions) for (const k of ['nutrient', 'plantBiomass']) if (!Number.isFinite(g[k]) || g[k] < 0 || g[k] > 1) bad.push(`${g.id}.${k}`);
  for (const L of s.lineages) for (const v of Object.values(L.pops)) if (!Number.isFinite(v) || v < 0) { bad.push(`${L.id}.pops`); break; }
  return bad;
}
function sanitize(s) {
  const p = s.planet;
  const fix = (v, lo = 0, hi = 1e9) => (Number.isFinite(v) ? clamp(v, lo, hi) : lo);
  s.stardust = fix(s.stardust);
  for (const k of NONNEG) p[k] = fix(p[k]);
  p.temperature = fix(p.temperature, -150, 250);
  p.regions.forEach((g) => { g.nutrient = fix(g.nutrient, 0, 1); g.plantBiomass = fix(g.plantBiomass, 0, 1); });
  s.lineages.forEach((L) => { for (const k of Object.keys(L.pops)) L.pops[k] = fix(L.pops[k]); });
}

// ---- 描画やシェアに渡す形（数字の管理画面には出さない。開発者の観測とシェアの文に使う）----
export function view(s) {
  const p = s.planet;
  const d = p ? derive(p) : null;
  const pk = p && (p.key || `${s.seed}:${p.name}`);
  const po = p && (p.ecc != null && p.tilt != null ? p : { ...p, ...(p.ecc != null ? {} : orbitOf(pk)), tilt: p.tilt ?? tiltOf(pk) }); // 前のセーブの星（まだ ecc・傾きがない）も同じ値で見せる
  const SEA = p ? seasonMap(po, d) : null; // ルール版8：季節の形（12/9）
  const host = s.eco?.host || {};
  const alive = living(s).map((L) => ({ id: L.id, parentId: L.parentId, gen: L.gen, name: lineageName(L, p?.rare), dna: L.genome.dna, genome: L.genome, pop: Math.round(total(L)), pops: L.pops, why: L.why, nora: L.nora || null, traits: { ...traits(L.genome) }, host: host[L.id] || null, mix: L.mix || null, adapt: L.adapt?.length ? { ...L.adapt[L.adapt.length - 1] } : null })).sort((a, b) => b.pop - a.pop); // adapt：さいきんの見た目の変わり方（ルール版11）
  uniqueNames(alive); // 同じ名前がいっしょに生きている時は、数の少ない方を〇〇モドキに
  // 骨になって景色に残る系統：最近ほろびた、ある程度ふえた系統（見た目の DNA と大きさだけ）
  const fossils = s.lineages.filter((L) => L.extinct && L.peak >= 60 && L.why !== 'merged').slice(-8).map((L) => ({ id: L.id, dna: L.genome.dna, size: traits(L.genome).size, t: L.extinct }));
  return {
    tick: s.tick, phase: s.phase, stardust: Math.floor(s.stardust), collectors: s.collectors, collectorCost: collectorCost(s),
    // ルール版9：時代・連打の疲れ（0〜1）・しるし（いま効いている操作と強さ）・生まれ変わりの回・星の危機・くだけた前の星（星屑の間）
    era: eraOf(s), cycle: s.cycle || 0, wise: !!s.wise, // ルール版12：かしこい命がいる（町の前の 文明＝知恵）
    fatigue: Object.fromEntries(NEW_ACTS.map((a) => [a, r3(s.fatigue?.[a] || 0)])),
    marks: (s.marks || []).filter((m) => m.until > s.tick).map((m) => ({ act: m.act, tick: m.tick, until: m.until, power: m.power, now: r3(markPower(m, s.tick)) })),
    crisis: crisisView(s.crisis, s.tick), wreck: !p && s.wreck ? { ...s.wreck } : null, shards: r3(s.shards || 0),
    canForm: canAct(s, 'form'), formAt: COEF.formAt, totalGathered: s.totalGathered, costs: COEF.costs, firstPick: s.firstPick || null,
    planet: p && {
      key: p.key, // ルール版22：ホログラムの「星に多い すがた」（星のくせ）
      name: p.name, choice: p.choice, age: s.tick - p.formedAt, temperature: p.temperature, gravity: d.gravity, light: d.light,
      o2ratio: d.o2ratio, pressure: d.pressure, co2: p.co2, liquidCover: d.liquidCover, iceCover: d.iceCover, humidity: d.humidity,
      pollution: p.pollution, smoke: p.smoke || 0, smokeHeat: r3(smokeHeat(p)), floatMineral: p.floatMineral, heatBias: p.heatBias, accent: p.accent || null, hue: p.hue || 0, mutagen: p.mutagen || 0,
      // ルール版3：生まれかけ（forming＝0..1・できあがったら null）・できあがった星か（cooled）・スパイスの結果
      forming: formProgress(p, s.tick), born3: p.formStart != null, tilt: po.tilt ?? null, rugged: p.rugged || 0, steam: p.steam || 0, moons: p.moons || [], spices: p.spices || [],
      plant: p.regions.reduce((a, g) => a + g.plantBiomass * d.area[g.id], 0),
      regions: p.regions.map((g) => ({ id: g.id, name: g.name, ocean: g.ocean, kind: regionKind(g), band: g.band || null, temperature: g.temperature, plant: g.plantBiomass, nutrient: g.nutrient, area: d.area[g.id] ?? 0, thorn: g.thorn || 0, toxin: g.toxin || 0, tall: g.tall || 0, detritus: g.detritus || 0, scar: g.scar || 0, field: g.field || 0, pond: g.pond || 0, road: g.road || 0, cut: g.cut || 0, meadow: g.meadow || 0, soot: g.soot || 0, wet: r3(regionWet(p, g, d) / 1.6), season: SEA.r[g.id].amp, lat: SEA.r[g.id].lat, seasonShape: { ...SEA.r[g.id].shape } })),
      oceanFrac: d.oceanFrac, rare: p.rare ?? null, // ルール版5：地域を決めた水の高さ・めったに出ない地形（しくみの値）
      seasonAmp: planetSeason(po, d.area, SEA), // ルール版8：季節の強さ（0〜1）。regions[].season は地域ごと・lat 緯度・seasonShape 季節の形のまとめ（窓の担当との約束）
      ecc: po.ecc, peri: po.peri, seasonKind: seasonKindOf(po, d.area, SEA),
      cycle: p.cycle || 0, under: !!po.under, colony: colonyOf(po, d), // ルール版9：コロニーの場所 { i, x, y, region, under }（海の底のコロニーもある）
      shatter: p.shatter ? { kind: p.shatter.kind, progress: r3(clamp((s.tick - p.shatter.start) / Math.max(1, p.shatter.until - p.shatter.start), 0, 1)) } : null, // 星がくだけている間 // 12/9：軌道のゆがみ・太陽にいちばん近い時期・星の季節のかたち（none｜mild｜four｜polar｜orbit｜wetdry）
      terra: p.terra ? { v: p.terra.v, d: p.terra.d } : null, // ルール版6：地形の変わった分（見た目も同じ地図を使う）
    },
    lineages: alive, fossils, strata: strataLayers(s),
    oldRuins: (s.oldRuins || []).filter((o) => o.look).map((o) => ({ cycle: o.cycle, name: o.name, look: { ...o.look } })), // ルール版18：前の星の遺跡の見た目のもと（窓の town.js）
    extinctCount: s.lineages.filter((L) => L.extinct).length,
    civs: s.civs.map((c) => ({ ...c })),
    events: s.events.slice(-20).map((e) => ({ ...e, text: eventText(e) })),
    history: s.history.map((e) => ({ ...e, text: eventText(e) })),
    // ルール版9：回ごとの節目（major の80件とは別に残る）。[{ type, tick, cycle, tags, cause?, text }]
    milestones: (s.milestones || milestonesFromHistory(s)).map((m) => ({ type: m.type, tick: m.t, cycle: m.cycle, target: m.target ?? 'p0', tags: { ...m.tags }, ...(m.cause ? { cause: m.cause } : {}), text: milestoneText(m) })), // 文に数字は入れない（数は tags に）
  };
}
