// 地上の景色の設計図（04 の 7）：しくみの状態（view）と惑星の seed から、見た目のパラメータを作る
// ・空・太陽・空気の色・水・地形・土・鉱物・植物・天気を、別々の部品として決める（形・色・密度・高さ）
// ・窓から見るのは、景色の地図5枚（look.js）の1か所 spot：
//     気温と湿り気 → バイオーム／陸か海か（海の高さとのちがい）→ 海が近いか／平らか山か → 山の高さ／ふしぎさ → 結晶の野
// ・色は星ごとの色の組み合わせ（look.js・毎回ガラッと変わる）。宇宙から見た星と同じ色
// ・しくみの値がゆっくり変わると、景色もゆっくり変わる：
//     酸素がふえる → 空が明るく澄む／二酸化炭素が多い → 黄みがかったオレンジの空／空気がうすい → 昼でも星が見える黒い空
//     植物がふえる → 野に草木がしげる／寒い → 山に雪・湖が凍る／暑い → 草が黄ばみ、とても熱いと地面に溶岩
//     水がふえる → 海が近づく／重力が小さい → 山が高くとがる／浮遊鉱石 → 空に浮く島／汚れ → 茶色いもや
// ・めったに出ない地形（結晶の森・巨大キノコの谷・浮かぶ岩の島・光る湖）は rare に入れて、地形と物で描く
// ・値は段にまるめて key にする（key が同じ間は、とっておいた絵をそのまま使う）
import { makeRng } from '../../core/rng.js';
import { hsl, mix } from '../pixels.js';
import { planetLook, rareShown, regionsOf, climateAt, seaLevel, tintHue } from '../look.js';
import { BIOMES, pickBiome } from './biome.js';
import { regionAt } from '../../sim/geo.js';
import { colonyOf } from './life.js';
import { landNow } from './marks.js';

const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const qz = (v, n = 20) => Math.round(v * n) / n;
const CHOICES = ['rock', 'ice', 'mystic'];

let memoKey = '', memo = null;
export function landModel(v, seed) {
  const p = v.planet;
  const choice = CHOICES.includes(p.choice) ? p.choice : 'rock';
  const acc = CHOICES.includes(p.accent) ? p.accent : null;
  const look = planetLook(p, `${seed}:${p.name}`), C = look.colors, rare = rareShown(look, p), reg = regionsOf(p), M = look.maps;

  // ---- 窓から見る場所（景色の地図5枚の1か所）：海からの高さ・気温・湿り気・植物 ----
  const sl = seaLevel(look, p), s0 = Math.max(0, sl), hS = M.elev[look.spot], ero = M.ero[look.spot];
  const above = hS < sl ? 0 : Math.min(1, ((hS - s0) / (1 - s0)) * (1 + (p.rugged || 0) * 0.6) * (0.6 + 0.8 * (1 - ero)));
  const w = climateAt(look, p, reg, look.spot, above), tT = w.T, tP = reg.tP, tE = reg.tE;
  // 12/12（ルール版16 の COEF.winterKeep に合わせて）：季節の冬の見た目（雪・氷・霜）は 温めた分（heatBias のプラス）を引いた気温で＝連打しても冬は雪が残る
  const up = Math.max(0, p.heatBias || 0), tSnow = tT - up, tempSnow = p.temperature - up;
  // 窓の場所の地域（ルール版5・しくみと同じ地図で）：そこにいる系統を窓に出す・その地域の植物の進化（とげ・毒・高い木）を草木に
  // 12/9 夜（ルール版9）：コロニーが海の底（colonySpot の under）なら、窓の場所は海の地域（浅い海 r3・深い海 r7）
  const under = colonyOf(v).under;
  const whereId = under ? (under === 'deep' ? 'r7' : 'r3') : p.oceanFrac != null ? regionAt(M, look.spot, p.oceanFrac, rare) : 'r1';
  const wr = (p.regions || []).find((g) => g.id === whereId) || {}, fungi = (wr.detritus || 0) > 0.12, evo = { thorn: qz(wr.thorn || 0, 10), toxin: qz(wr.toxin || 0, 10), tall: qz(wr.tall || 0, 10) };
  // ルール版18：町のすす（陸と岸の いちばん多い所＝marks.js の landNow と同じ考え）で、地面・岩・草木が くすんで暗く
  const soot = under ? 0 : qz(Math.max(0, ...(p.regions || []).filter((g) => !g.ocean).map((g) => g.soot || 0)), 10);
  const raw = [look.mk, rare, p.name, qz(p.o2ratio), qz(p.co2), qz(p.pressure), qz(p.humidity), qz(p.pollution), qz(p.smoke || 0, 5), qz(p.liquidCover, 40), qz(p.iceCover),
    Math.round(tP / 4), Math.round(tT / 4), Math.round(tE / 4), Math.round(tSnow / 4), qz(reg.pP), qz(w.plant), qz(reg.pE),
    qz(p.floatMineral), qz(p.light), qz(p.gravity), Math.round(p.temperature / 8), qz(p.rugged || 0), whereId, evo.thorn, evo.toxin, evo.tall, fungi, under || '', soot];
  const key = `${seed}|${raw.join('|')}`;
  if (key === memoKey) { if (memo.landT !== v.tick) { memo.land = landNow(v); memo.landT = v.tick; } return memo; } // ルール版17：土地のしるし（畑・ため池・道・切り株・草原・夜の海の光）は key に入れず、毎 tick 見る（景色を作りなおさない）

  // ---- 惑星ごとに決まっていて変わらないもの（地形の形・植物の種類の種）----
  const r = makeRng('land', seed, p.name);
  const fixed = { terrainSeed: `${seed}:${p.name}:t`, floraSeed: `${seed}:${p.name}:f`, waterSeed: `${seed}:${p.name}:w`, dayOffset: r.next(), wind: r.range(0.6, 1.4) * (r.next() < 0.5 ? -1 : 1) };

  // ---- 空気：昼の空の色・もや・星（星ごとの空気の色に寄せる）----
  const o2 = cl((p.o2ratio - 0.04) / 0.16), co2 = cl((p.co2 - 0.2) / 0.5) * (1 - o2 * 0.7);
  const thin = cl(1 - p.pressure / 0.12), smog = cl(p.pollution * 0.45 + (p.smoke || 0) * 0.04); // ルール版18：空にたまった けむりも 少し かすむ
  let zen = mix(hsl(258, 30, 44), hsl(26, 50, 46), co2); zen = mix(zen, hsl(214, 64, 50), o2);
  let hor = mix(hsl(292, 36, 76), hsl(38, 70, 74), co2); hor = mix(hor, hsl(198, 62, 82), o2);
  const tint = C.skyK * (1 - thin);
  zen = tintHue(zen, C.air, tint); hor = tintHue(hor, C.air + 14, tint * 0.8); // 色相だけ回す（灰色にしない）
  zen = mix(zen, [8, 10, 24], thin); hor = mix(hor, [46, 46, 70], thin);
  zen = mix(zen, [112, 104, 90], smog * 0.7); hor = mix(hor, [168, 150, 122], smog * 0.8);
  let dusk = mix(mix([236, 122, 170], [226, 86, 56], co2), [255, 146, 86], o2); // 夕方の地平の色
  dusk = tintHue(dusk, C.air + 40, tint * 0.6);
  const haze = cl(0.16 + p.pressure * 0.18 + w.hum * 0.34 + smog * 0.45, 0.06, 0.9) * (1 - thin * 0.8);

  // ---- 地形：重力が小さいほど高くとがる。材料で形がかわる。平らな所（ero が大きい）ほど低い ----
  let style = choice === 'ice' ? 'dome' : choice === 'mystic' ? 'spire' : 'range';
  if (rare === 'crystalForest') style = 'spire';
  if (rare === 'mushroomValley') style = 'valley';
  const relief = cl((1.3 - p.gravity * 0.32 + (p.rugged || 0) * 0.45) * (0.6 + 0.8 * (1 - ero)), 0.35, 1.9); // 衝突と火山（rugged）で山が高く
  // ---- バイオーム（気温×湿り気の表・biome.js）：近くの野は窓の場所、遠くの丘は極地と赤道 ----
  const plantNear = w.plant, plantFar = (reg.pP + reg.pE) / 2;
  const mysticNear = (C.mystic && w.weird > 0.45) || rare === 'crystalForest', mysticFar = C.mystic && w.weird > 0.3;
  const biome = pickBiome(tT, w.hum, plantNear, p.temperature, mysticNear), biomeFar = pickBiome((tP + tE) / 2, p.humidity, plantFar, p.temperature, mysticFar), B = BIOMES[biome];
  const snowFar = cl((6 - tP) / 34), snowNear = Math.max(cl((-3 - tT) / 18), (B.snow ?? 0) * 0.6);

  // ---- 植物：量はしくみの値×バイオーム。色は星ごとの草の色＋バイオームのずれ ----
  const vegNear = cl(plantNear * 1.35 * B.veg), vegFar = cl(plantFar * 1.35 * BIOMES[biomeFar].veg + vegNear * 0.3);
  const hot = cl((tT - 28) / 30), cold = cl((4 - tT) / 24);
  const vegHue = C.grass + (B.hue ?? 0) - hot * 12 + cold * 10;
  const grass = hsl(vegHue, (38 + 12 * vegNear + B.sat) * C.satK, 38 + B.light), grassLo = hsl(vegHue + 8, (32 + B.sat * 0.6) * C.satK, 28 + B.light * 0.6);
  const lava = Math.max(cl((p.temperature - 100) / 90), biome === 'lava' ? 0.4 : 0);
  let soil = mix(C.soil, C.sand, B.dry * 0.65);
  if (B.ash) soil = mix(soil, [62, 54, 52], 0.65);

  // ---- 水：窓の場所が海の高さに近いほど岸が近い（水がふえると海が近づく）。凍ると氷の原 ----
  let cover = 0;
  if (sl >= 0) { const dh = hS - sl; cover = dh < 0 ? 0.62 + Math.min(0.14, -dh * 2) : cl(0.5 - dh * 3.2, 0, 0.5); }
  cover = Math.max(cover, (B.puddles ?? 0) * 0.1 + (p.liquidCover > 0.02 ? w.hum * 0.06 : 0));
  if (rare === 'glowLake') cover = Math.max(cover, 0.34);
  cover = cl(cover, 0, 0.76);
  const frozen = cl(p.iceCover * 1.4 - p.liquidCover * 0.4) * (rare === 'glowLake' ? 0 : 1);
  const water = hsl(C.sea - co2 * 20, (46 + o2 * 12) * C.satK, 34 + o2 * 4);
  const glow = rare === 'glowLake' ? 1 : choice === 'mystic' ? 0.65 : acc === 'mystic' ? 0.3 : 0;

  const model = {
    key, choice, fixed, o2, co2, thin, smog, temp: p.temperature, tT, tSnow, tempSnow, biome, biomeFar, rare,
    where: { id: whereId, band: wr.band || 't', kind: wr.kind || (under ? (under === 'deep' ? 'deep' : 'sea') : 'land') }, under,
    // 海の底の窓（sea.js）：砂・岩・海藻の色と、海草の量（地域の植物）
    sea: under ? { sand: mix(C.sand, water, 0.25), rock: mix(C.stone, water, 0.35), weed: hsl(vegHue + 10, 40 * C.satK, 30), veg: cl((wr.plant ?? 0.3) * 1.3 + 0.15), deep: under === 'deep' } : null,
    spot: { above, ero, weird: w.weird, hum: w.hum },
    sky: { zen, hor, dusk, haze, starsDay: thin, clouds: cl(w.hum * 1.25 - thin * 0.8), sun: Math.round(cl(2 + p.light * 2.4, 2, 6)) },
    terrain: {
      style, relief, hills: 0.5 + (1 - ero), snowFar, snowNear, stone: C.stone, far: mix(C.stone, soil, 0.3), crystal: mix(C.glowCol, [255, 255, 255], 0.2),
      floatIslands: rare === 'floatRocks' ? 5 : p.floatMineral > 0.25 ? 1 + Math.round(p.floatMineral * 2.4) : 0, islandStyle: rare === 'floatRocks' ? 'rock' : 'grass',
    },
    ground: { fungi, scar: qz(wr.scar || 0, 5), soil, grass, grassLo, sand: mix(soil, C.sand, 0.55), snow: [234, 240, 250], vegNear, vegFar, lava, crystals: rare === 'crystalForest' ? 1 : B.crystals ? 0.5 + p.floatMineral * 0.5 : 0, dunes: B.dunes ?? 0, pebbles: B.pebbles ?? 0, puddles: B.puddles ?? 0 },
    water: { cover, frozen, col: water, glow, glowCol: C.glowCol },
    weather: { rain: cl((w.hum - 0.3) * 1.8) * (tT > 1 ? 1 : 0), snow: cl((w.hum - 0.2) * 1.6) * cl((4 - tSnow) / 24), fog: Math.max(cl(w.hum * 0.9 - 0.15), rare === 'mushroomValley' ? 0.45 : 0) },
    flora: { hue: vegHue, water: p.liquidCover, temp: cl(tT / 40, -1, 1), light: cl(p.light / 1.2), alien: choice === 'mystic' ? 0.75 : choice === 'ice' ? 0.4 : 0.15, near: vegNear, ...(evo.thorn + evo.toxin + evo.tall > 0 ? { evo } : {}) },
    giant: { glowH: C.glow, glow: C.glowCol, cap: C.capH, stone: C.stone, pale: mix(C.sand, [255, 255, 255], 0.4) },
  };
  if (soot > 0.05) { // ルール版18：すすの色へ（遠い山は少しだけ）
    const k = Math.min(0.72, soot * 0.9), S = [44, 40, 38], G = model.ground, T = model.terrain;
    G.soil = mix(G.soil, S, k * 0.8); G.sand = mix(G.sand, S, k * 0.7); G.grass = mix(G.grass, S, k * 0.6); G.grassLo = mix(G.grassLo, S, k * 0.7);
    T.stone = mix(T.stone, S, k * 0.75); T.far = mix(T.far, S, k * 0.35); model.flora.soot = k; model.soot = soot;
  }
  if (under) { model.sky.haze = under === 'deep' ? 0.95 : 0.75; model.sky.clouds = 0; model.ground.vegNear = model.sea.veg; } // 海の中は奥ほど青くかすむ
  model.land = landNow(v); model.landT = v.tick;
  memoKey = key; memo = model;
  return model;
}
