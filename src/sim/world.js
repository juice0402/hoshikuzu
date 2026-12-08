// 宇宙のシミュレーション（03 の 3）：固定の tick・同じ seed と操作の列なら同じ結果。描画とは分ける
import { makeRng, clamp } from '../core/rng.js';
import { COEF, REGIONS, NEIGHBORS, RULE_VERSION, SCHEMA_VERSION } from './params.js';
import { relations } from './ecology.js';
import { firstGenome, mutateGenome, traits, withGenes } from './genome.js';
import { updateCivs, compactRuins } from './civ.js';
import { addEvent, eventText } from './events.js';

export { eventText };
const r3 = (v) => Math.round(v * 1000) / 1000;

export function createUniverse(seed) {
  return {
    schemaVersion: SCHEMA_VERSION, ruleVersion: RULE_VERSION, seed: String(seed), tick: 0,
    stardust: 0, totalGathered: 0, collectors: 0, phase: 'dust',
    planet: null, lineages: [], civs: [], events: [], history: [], log: [], queue: [],
    nextLineage: 1, nextCiv: 1, civProgress: {}, tempMark: null, firstPick: null,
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
export function canAct(s, type) {
  if (type === 'gather') return true;
  if (type === 'collector') return s.stardust >= collectorCost(s);
  if (type === 'form' || type === 'pick') return !s.planet && s.totalGathered >= COEF.formAt;
  if (SPICES.includes(type)) return spiceOpen(s, type) && s.stardust >= COEF.costs[type];
  if (isForming(s)) return false; // 生まれかけの間は、ほかの操作はまだ
  if (type === 'mutate') return !!s.planet && s.lineages.some((L) => !L.extinct) && s.stardust >= COEF.costs.mutate;
  if (['warm', 'cool', 'rain', 'enrich'].includes(type)) return !!s.planet && s.stardust >= COEF.costs[type];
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
  else if (p && !isForming(s) && s.stardust >= (COEF.costs[a.type] ?? Infinity)) {
    s.stardust -= COEF.costs[a.type];
    if (a.type === 'warm') p.heatBias = clamp(p.heatBias + COEF.actionHeat, -COEF.heatBiasMax, COEF.heatBiasMax);
    if (a.type === 'cool') p.heatBias = clamp(p.heatBias - COEF.actionHeat, -COEF.heatBiasMax, COEF.heatBiasMax);
    if (a.type === 'rain') p.water = clamp(p.water + COEF.actionRain, 0, 2);
    if (a.type === 'enrich') p.regions.forEach((r) => { r.nutrient = clamp(r.nutrient + COEF.actionEnrich, 0, 1); });
    if (a.type === 'mutate') p.mutagen = clamp((p.mutagen || 0) + COEF.mutagenAdd, 0, 1); // ふしぎな光の雨：しばらく変異と枝分かれが起きやすい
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
  const A = CHOICES.includes(accent) ? accent : null;
  const r = A ? makeRng('planet', s.seed, choice, A) : makeRng('planet', s.seed, choice);
  const bonus = clamp(s.totalGathered / 800, 0, 0.6);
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
    regions: REGIONS.map((g) => ({ id: g.id, name: g.name, offset: g.offset, ocean: g.ocean, temperature: 0, nutrient: g.ocean ? 0.35 : 0.2, plantBiomass: 0, plantCenter: 20 })),
  };
  if (forming) { // ルール版3：生まれかけ（formTicks のあいだ）。軸の傾きは星ごとに少しちがう（ここで引くので、上の値は前と同じ）
    Object.assign(p, { formStart: s.tick, formedAt: s.tick + COEF.formTicks, cooled: false, tilt: r3(v(0, 24)), rugged: 0, steam: 0, moons: [], spices: [] });
  }
  s.planet = p;
  s.phase = forming ? 'forming' : 'planet';
  const d = derive(p);
  p.temperature = p.prevTemp = r3(targetTemp(p, d, s.tick));
  p.regions.forEach((g) => { g.temperature = regionTemp(p, g, s.tick); g.plantCenter = g.temperature; });
  s.tempMark = p.temperature;
  addEvent(s, 'planet', 'p0', { name, choice }, true);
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
  } else if (type === 'impact') { // 月が1つ・山が高くけわしく・熱くなる・軸がゆれる
    const icy = had('comet') && p.water > 0.5;
    if (had('comet')) p.water = r3(p.water * 0.8);
    p.moons = [...(p.moons || []), icy ? 'ice' : 'rock'];
    p.mass = r3(Math.min(3, p.mass + 0.04));
    p.rugged = r3(clamp((p.rugged || 0) + 0.25, 0, 1));
    p.internalHeat = r3(clamp(p.internalHeat + 0.1, 0, 1));
    p.tilt = r3(clamp((p.tilt || 0) + r.range(-8, 14), 0, 80));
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
  const area = { r3: Math.max(liquidCover, 0.001) };
  ['r0', 'r1', 'r2'].forEach((id) => { area[id] = (1 - area.r3) / 3; });
  return { gravity, light, atmos, pressure, retention, greenhouse, liquidCover, iceCover, humidity, o2ratio, area };
}
// 生まれかけの熱：はじめ formHeat、できあがりで0（どろどろ → 海ができる）
export function formProgress(p, tick) { return p && p.formStart != null && !p.cooled ? clamp((tick - p.formStart) / Math.max(1, p.formedAt - p.formStart), 0, 1) : null; }
function targetTemp(p, d, tick) {
  const fp = formProgress(p, tick), molten = fp == null ? 0 : COEF.formHeat * (1 - fp) ** 1.6;
  return COEF.tempBase + COEF.tempLight * d.light + COEF.tempGreenhouse * d.greenhouse + COEF.tempInternal * p.internalHeat + p.heatBias + molten;
}
// 軸の傾き（ルール版3・傾きのない星は前と同じ）：極は夏に照らされて温まり、赤道は少し涼しい。できあがってからは陸の気温がゆっくりうねる
function seasonSwing(p, g, tick) {
  if (!p.tilt || !p.cooled) return 0;
  return p.tilt * COEF.tiltSwing * Math.sin(((tick - p.formedAt) * Math.PI * 2) / COEF.tiltCycle + (g.id === 'r0' ? 1.2 : 0)) * (g.ocean ? 0.3 : 1);
}
function regionTemp(p, g, tick = 0) {
  const tl = p.tilt || 0, off = g.offset + (g.id === 'r0' ? tl * 0.22 : g.id === 'r2' ? -tl * 0.06 : 0);
  return r3((g.ocean ? p.temperature * 0.85 + off : p.temperature + off) + seasonSwing(p, g, tick));
}

// 適応度（03 の 4）：気温・空気・住む場所・食べ物・重力・汚れ。いちばん低い項目が「理由」
function fitness(g, t, reg, d, p, prey = 0) {
  const f = {
    temp: clamp(1 - Math.abs(reg.temperature - g.tempCenter) / (g.tempWidth * (1 + 0.6 * g.brainPotential * (0.5 + g.cooperation)) * (0.85 + 0.3 * t.size)), 0, 1), // 知恵と協力・大きな体で暑さ寒さをしのぐ
    air: g.respiration === 'oxygen' ? clamp(d.o2ratio / 0.16, 0, 1) * clamp(d.pressure / 0.25, 0, 1) : clamp(0.45 + reg.nutrient * 2, 0, 1) * 0.85,
    habitat: reg.ocean ? clamp(0.25 + 0.75 * t.aquatic, 0, 1) : clamp(1 - 0.75 * t.aquatic * (1 - Math.max(t.legs, t.buoyancy)), 0, 1),
    // 食べ物（ルール版4）：植物（1−meat）＋かり（meat・まわりの食べやすい相手 prey）・光合成・化学合成のいちばんよい物
    food: Math.max(g.respiration === 'chemo' ? clamp(0.35 + reg.nutrient * 2.5, 0, 1) : (1 - t.meat) * clamp(reg.plantBiomass * 1.6, 0, 1) + t.meat * (0.15 + 0.85 * prey), t.photo * clamp(d.light * 1.2, 0, 1)) * clamp(0.8 + 0.4 * g.brainPotential, 0, 1),
    grav: t.buoyancy > 0.5 ? clamp(1.5 - 0.6 * d.gravity, 0, 1) : clamp(1.3 - 0.25 * d.gravity * (0.5 + t.size), 0, 1),
    tox: 1 - clamp(p.pollution * 0.3, 0, 0.9),
  };
  const v = Math.sqrt(f.temp * f.air * f.habitat * (0.35 + 0.65 * f.food) * f.grav * f.tox); // 掛け算だと低くなりすぎるので平方根
  let why = 'temp';
  for (const k of Object.keys(f)) if (f[k] < f[why]) why = k;
  return { v, why };
}

export function total(L) { return REGIONS.reduce((a, g) => a + (L.pops[g.id] || 0), 0); }
const living = (s) => s.lineages.filter((L) => !L.extinct);

function newLineage(s, genome, parent, pops) {
  const id = `L${s.nextLineage++}`;
  genome = { ...genome, dna: { ...genome.dna, seed: `${s.seed}-${id}`, parentIds: parent ? [parent.genome.dna.seed] : [] } };
  const L = { id, parentId: parent ? parent.id : null, gen: parent ? parent.gen + 1 : 0, born: s.tick, extinct: null, genome, pops, low: 0, peak: 0, why: null };
  s.lineages.push(L);
  return L;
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
  s.stardust = r3(s.stardust + s.collectors * 0.4 * k);
  const p = s.planet;
  if (!p) return s;
  if (p.formStart != null && !p.cooled) { // 生まれかけ（ルール版3）：熱が冷えていくだけ（命・植物・大気の収支はまだ）
    if (s.tick < p.formedAt) { coolDown(s, p, k); return s; }
    p.cooled = true; // できあがり：ここから命の時間（植物は、いまの気温になれた所から）
    p.regions.forEach((g) => { g.temperature = regionTemp(p, g, s.tick); g.plantCenter = g.temperature; });
    s.tempMark = p.temperature; s.phase = 'planet';
  }
  if ((s.ruleVersion || 0) < 4) { s.lineages.forEach((L) => { L.genome = withGenes(L.genome); }); s.ruleVersion = RULE_VERSION; } // 前のセーブの系統に、ルール版4の遺伝子を足す
  s.eco = s.eco || { host: {}, seen: {} };
  const R = makeRng('sim', s.seed, s.tick);
  let d = derive(p);
  const alive = living(s);
  const tr = new Map(alive.map((L) => [L.id, traits(L.genome)]));
  const tot = new Map(alive.map((L) => [L.id, total(L)]));
  const breathers = alive.reduce((a, L) => a + (L.genome.respiration === 'oxygen' ? tot.get(L.id) : 0), 0);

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
  p.co2 = r3(Math.max(0, p.co2 + p.internalHeat * COEF.volcanism * k + resp + p.pollution * 0.0004 * k - photo) * (1 - loss));
  p.oxygen = r3(Math.max(0, p.oxygen + photo - resp - p.oxygen * per(0.0015)) * (1 - loss)); // 岩が酸素を吸う
  p.nitrogen = r3(p.nitrogen * (1 - per(loss * 0.5)));
  p.internalHeat = r3(Math.max(0.15, p.internalHeat * (k === 1 ? 0.99997 : 0.99997 ** k)));
  p.pollution = r3(Math.max(0, p.pollution * (k === 1 ? 0.999 : 0.999 ** k)));
  p.water = r3(Math.max(0, p.water - (k === 1 ? p.water * (1 - d.retention) * 0.0008 * (p.temperature > 70 ? 3 : 1) : p.water * per((1 - d.retention) * 0.0008 * (p.temperature > 70 ? 3 : 1)))));

  // 3. 気温（目標へ少しずつ）・地域の気温
  d = derive(p);
  p.prevTemp = p.temperature;
  p.temperature = r3(p.temperature + (targetTemp(p, d, s.tick) - p.temperature) * COEF.tempFollow);
  p.heatBias = r3(p.heatBias * (1 - per(COEF.heatBiasDecay)));
  // 前の気温（急な変化の死に使う）。気候のうねりの分は1 tick あたりにならす（まとめて進めても死にすぎない）
  const prevRegT = Object.fromEntries(p.regions.map((g) => [g.id, g.temperature + (k > 1 ? (seasonSwing(p, g, s.tick) - seasonSwing(p, g, s.tick - k)) * (1 - 1 / k) : 0)]));
  p.regions.forEach((g) => { g.temperature = regionTemp(p, g, s.tick); });
  d = derive(p);
  if (Math.abs(p.temperature - s.tempMark) >= 12) { addEvent(s, 'climate', 'p0', { dir: Math.sign(p.temperature - s.tempMark), temp: Math.round(p.temperature) }, true); s.tempMark = p.temperature; }
  if (hadO2 < 0.12 && d.o2ratio >= 0.12) addEvent(s, 'oxygen', 'p0', {}, true);

  // 4. 植物（成長・枯れる・食べられる・分解して栄養にもどる）
  const eaters = Object.fromEntries(p.regions.map((g) => [g.id, alive.reduce((a, L) => a + (L.pops[g.id] || 0) * (1 - tr.get(L.id).meat), 0)]));
  const builders = Object.fromEntries(p.regions.map((g) => [g.id, alive.reduce((a, L) => a + (L.pops[g.id] || 0) * tr.get(L.id).builder, 0)])); // すみか（塚・巣・サンゴ）が土と海をゆたかに
  const bioPrev = Object.fromEntries(p.regions.map((g) => [g.id, g.plantBiomass]));
  for (const g of p.regions) {
    if (!alive.length && !bioPrev[g.id]) continue;
    const near = Math.max(...NEIGHBORS[g.id].map((n) => bioPrev[n]));
    const b = Math.max(g.plantBiomass, near * 0.02);
    const tf = clamp(1 - Math.abs(g.temperature - g.plantCenter) / COEF.plantWidth, 0, 1);
    const wf = g.ocean ? (d.liquidCover > 0.02 ? 1 : 0) : clamp(d.humidity * 1.6, 0, 1);
    const grow = COEF.plantGrowth * clamp(d.light * 1.2, 0, 1) * wf * clamp(g.nutrient * 2, 0, 1) * tf * b * (1 - b);
    const cap = (COEF.capBase + COEF.capPlants * g.plantBiomass) * d.area[g.id] * 4;
    const graze = clamp(eaters[g.id] / Math.max(cap, 1), 0, 1) * 0.02 * g.plantBiomass;
    const die = COEF.plantDeath * g.plantBiomass * (tf < 0.2 ? 3 : 1);
    g.plantBiomass = r3(clamp(g.plantBiomass + grow - die - graze, 0, 1));
    g.plantCenter = r3(g.plantCenter + (g.temperature - g.plantCenter) * per(COEF.plantAdapt));
    g.nutrient = r3(clamp(g.nutrient - grow * 0.5 + die * 0.4 + p.internalHeat * 0.0012 + (g.ocean ? 0.0015 + 0.0004 * (p.moons?.length || 0) : 0.0006) + builders[g.id] * COEF.builderNutrient * k, 0, 1)); // 衝突でできた月の潮が海をまぜる
  }

  // 5. 個体群（適応・繁殖・死・移動）。前の tick の値を読み、次へ書く＝処理の順で結果が変わらない
  // ルール版4：すみ分け（生き方が近いほど押し合う）・かる／かられる・毒と擬態・共生と寄生（ecology.js）
  const eco = relations(alive, tr, p.regions.map((g) => g.id), s.eco.host);
  const regTot = Object.fromEntries(p.regions.map((g) => [g.id, alive.reduce((a, L) => a + (L.pops[g.id] || 0), 0)]));
  s.eco.host = eco.host;
  const next = new Map(alive.map((L) => [L.id, { ...L.pops }]));
  for (const L of alive) {
    const g = L.genome, t = tr.get(L.id);
    const fit = Object.fromEntries(p.regions.map((reg) => [reg.id, fitness(g, t, reg, d, p, eco.prey[L.id][reg.id] || 0)]));
    let best = null;
    for (const reg of p.regions) {
      const P = L.pops[reg.id] || 0;
      if (best === null || P > (L.pops[best] || 0)) best = reg.id;
      if (P <= 0) continue;
      const f = fit[reg.id].v;
      const cap = (COEF.capBase + COEF.capPlants * reg.plantBiomass) * d.area[reg.id] * 4;
      const room = Math.max(0, 1 - (eco.crowd[L.id][reg.id] || 0) / Math.max(cap, 1)) * Math.max(0, 1 - regTot[reg.id] / Math.max(cap * COEF.nicheRoom, 1)); // 生き方がちがえば同じ場所にくらせるが、場所ぜんたいの広さ（nicheRoom 倍）はこえない
      const cost = (1 - t.organCost * COEF.organCost) * (1 - 0.1 * g.brainPotential) * (1 - 0.25 * t.toxin) * (1 - 0.2 * t.photo * t.mobility); // 器官・脳・毒・動く光合成は重い
      const births = P * g.birthRate * f * room * cost * (0.9 + 0.2 * g.cooperation) * eco.symB[L.id][reg.id];
      const shock = clamp(Math.abs(reg.temperature - prevRegT[reg.id]) * COEF.shockDeath, 0, 0.5);
      const deaths = P * (COEF.baseDeath + COEF.misfitDeath * (1 - f) ** 2 + shock) + eco.kill[L.id][reg.id] + eco.hurt[L.id][reg.id] + eco.symD[L.id][reg.id];
      const n = next.get(L.id);
      n[reg.id] = (n[reg.id] || 0) + births - deaths;
      if (t.mobility > 0.2) {
        for (const nb of NEIGHBORS[reg.id]) {
          if (fit[nb].v > f + 0.1) { const out = P * COEF.migrate * t.mobility; n[reg.id] -= out; n[nb] = (n[nb] || 0) + out; }
        }
      }
    }
    L.why = Math.abs(p.temperature - p.prevTemp) > 1.5 ? 'shock' : fit[best].why;
  }
  for (const L of alive) {
    const n = next.get(L.id);
    for (const id of Object.keys(n)) n[id] = r3(Math.max(0, n[id]));
    L.pops = n;
    const T = total(L);
    tot.set(L.id, T);
    L.peak = Math.max(L.peak, Math.round(T));
  }

  // 関係から生まれたことを、はじめての時だけ歴史に（決めて起こすのではなく、起きたのを見つけて書く）
  const seen = s.eco.seen, mark = (key, type, target, tags = {}) => { if (!seen[key]) { seen[key] = s.tick; addEvent(s, type, target, tags, true); } };
  const hunter = alive.filter((L) => tr.get(L.id).meat > 0.55 && tot.get(L.id) > 30).sort((a, b) => tot.get(b.id) - tot.get(a.id))[0];
  if (hunter && alive.reduce((a, L) => a + eco.hunted[L.id], 0) > 2) mark('hunt', 'hunt', hunter.id);
  for (const L of alive) {
    const h = eco.host[L.id];
    if (h && tot.get(L.id) > 20) mark(L.genome.parasite < 0.5 ? 'mutual' : 'parasite', L.genome.parasite < 0.5 ? 'mutual' : 'parasite', L.id, { host: h });
    if (eco.mimic[L.id] > 0.3 && tr.get(L.id).toxin < 0.2 && tot.get(L.id) > 30) mark('mimic', 'mimic', L.id);
    if (tr.get(L.id).builder > 0.5 && tot.get(L.id) > 100) mark('build', 'build', L.id, { water: tr.get(L.id).aquatic > 0.6 });
  }
  // 大きな絶滅のあと、短いあいだにたくさん枝分かれしたら「いっきに広がった」
  const bigLoss = s.events.some((e) => e.type === 'extinct' && e.major && s.tick - e.t < 400), burst = s.events.filter((e) => e.type === 'speciation' && s.tick - e.t < 80).length;
  if (bigLoss && burst >= 5 && s.tick - (seen.radiation || -1e9) > 2000) { seen.radiation = s.tick; addEvent(s, 'radiation', 'p0', {}, true); }

  // 6. 世代：絶滅の判定・変異と分岐・命の発生
  for (const L of alive) {
    if (tot.get(L.id) < 1) {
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
      const boost = (1 + p.pollution * 0.5) * (1 + (p.mutagen || 0) * COEF.mutagenBoost); // 汚れと「変異をうながす」で枝分かれしやすく
      const c1 = COEF.speciationChance * (L.genome.mutationRate / 0.06) * boost * (1 + COEF.radiation * open);
      if (!R.chance(gens === 1 ? c1 : 1 - (1 - Math.min(1, c1)) ** gens)) continue;
      // 系統の数は処理の上限。いっぱいのときは、いちばん少ない系統が押し出される（新しい枝分かれは止めない）
      const now = living(s);
      if (now.length >= COEF.maxLineages + Math.round((p.mutagen || 0) * COEF.mutagenRoom)) {
        const weak = now.filter((o) => o !== L).sort((a, b) => total(a) - total(b) || (a.id < b.id ? -1 : 1))[0];
        if (!weak || total(weak) >= tot.get(L.id) * 0.5) continue;
        weak.extinct = s.tick; weak.why = 'compete';
        addEvent(s, 'extinct', weak.id, { cause: 'compete', peak: weak.peak }, weak.peak >= 150);
      }
      const where = p.regions.map((g) => g.id).sort((a, b) => (L.pops[b] || 0) - (L.pops[a] || 0))[R.int(0, 1)];
      const share = (L.pops[where] || 0) * 0.15;
      if (share < 2) continue;
      L.pops[where] = r3(L.pops[where] - share);
      const child = newLineage(s, mutateGenome(L.genome, `L${s.nextLineage}`, boost), L, { [where]: r3(share) });
      addEvent(s, 'speciation', child.id, { parent: L.id, plan: child.genome.dna.bodyPlan !== L.genome.dna.bodyPlan ? child.genome.dna.bodyPlan : '' }, false);
    }
  }
  if (!living(s).length) {
    const sea = p.regions.find((g) => g.ocean);
    if (d.liquidCover > 0.05 && sea.temperature > -5 && sea.temperature < 75 && sea.nutrient > 0.08 && R.chance(per(COEF.lifeChance))) {
      const first = !s.lineages.length;
      newLineage(s, firstGenome(`${s.seed}-${s.tick}`, { temperature: sea.temperature, o2ratio: d.o2ratio }), null, { r3: 20 });
      sea.plantBiomass = Math.max(sea.plantBiomass, 0.05);
      addEvent(s, first ? 'life' : 'revival', 'p0', {}, true);
      s.phase = s.civs.some((c) => c.state === 'alive') ? 'civ' : 'life';
    }
  }

  // 7. 文明
  const alive2 = living(s);
  updateCivs(s, d, { alive: alive2, traits: new Map(alive2.map((L) => [L.id, tr.get(L.id) || traits(L.genome)])), total: new Map(alive2.map((L) => [L.id, total(L)])) }, k);
  s.phase = s.civs.some((c) => c.state === 'alive') ? 'civ' : alive2.length ? 'life' : 'planet';

  // 8. 制約の検証（有限・マイナスなし）。古い絶滅系統は少しずつ整理
  const bad = checkInvariants(s);
  if (bad.length) { sanitize(s); addEvent(s, 'error', 'p0', { what: bad[0] }, false); }
  compactRuins(s);
  const dead = s.lineages.filter((L) => L.extinct);
  if (dead.length > 80) { const drop = new Set(dead.slice(0, dead.length - 80).map((L) => L.id)); s.lineages = s.lineages.filter((L) => !drop.has(L.id)); }
  return s;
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
  while (s.tick < ticks) {
    while (i < log.length && log[i].t <= s.tick) {
      const e = log[i++];
      if (e.type === 'idle') { for (let j = 0; j < e.arg; j++) step(s, COEF.coarse); } else act(s, e.type, e.arg);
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
  const host = s.eco?.host || {};
  const alive = living(s).map((L) => ({ id: L.id, parentId: L.parentId, gen: L.gen, dna: L.genome.dna, genome: L.genome, pop: Math.round(total(L)), pops: L.pops, why: L.why, traits: traits(L.genome), host: host[L.id] || null })).sort((a, b) => b.pop - a.pop);
  // 骨になって景色に残る系統：最近ほろびた、ある程度ふえた系統（見た目の DNA と大きさだけ）
  const fossils = s.lineages.filter((L) => L.extinct && L.peak >= 60).slice(-8).map((L) => ({ id: L.id, dna: L.genome.dna, size: traits(L.genome).size, t: L.extinct }));
  return {
    tick: s.tick, phase: s.phase, stardust: Math.floor(s.stardust), collectors: s.collectors, collectorCost: collectorCost(s),
    canForm: canAct(s, 'form'), formAt: COEF.formAt, totalGathered: s.totalGathered, costs: COEF.costs, firstPick: s.firstPick || null,
    planet: p && {
      name: p.name, choice: p.choice, age: s.tick - p.formedAt, temperature: p.temperature, gravity: d.gravity, light: d.light,
      o2ratio: d.o2ratio, pressure: d.pressure, co2: p.co2, liquidCover: d.liquidCover, iceCover: d.iceCover, humidity: d.humidity,
      pollution: p.pollution, floatMineral: p.floatMineral, heatBias: p.heatBias, accent: p.accent || null, hue: p.hue || 0, mutagen: p.mutagen || 0,
      // ルール版3：生まれかけ（forming＝0..1・できあがったら null）・できあがった星か（cooled）・スパイスの結果
      forming: formProgress(p, s.tick), born3: p.formStart != null, tilt: p.tilt ?? null, rugged: p.rugged || 0, steam: p.steam || 0, moons: p.moons || [], spices: p.spices || [],
      plant: p.regions.reduce((a, g) => a + g.plantBiomass * d.area[g.id], 0),
      regions: p.regions.map((g) => ({ id: g.id, name: g.name, ocean: g.ocean, temperature: g.temperature, plant: g.plantBiomass, nutrient: g.nutrient, area: d.area[g.id] })),
    },
    lineages: alive, fossils,
    extinctCount: s.lineages.filter((L) => L.extinct).length,
    civs: s.civs.map((c) => ({ ...c })),
    events: s.events.slice(-20).map((e) => ({ ...e, text: eventText(e) })),
    history: s.history.map((e) => ({ ...e, text: eventText(e) })),
  };
}
