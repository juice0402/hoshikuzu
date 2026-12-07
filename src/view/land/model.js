// 地上の景色の設計図（04 の 7）：しくみの状態（view）と惑星の seed から、見た目のパラメータを作る
// ・空・太陽・空気の色・水・地形・土・鉱物・植物・天気を、別々の部品として決める（形・色・密度・高さ）
// ・しくみの値がゆっくり変わると、景色もゆっくり変わる：
//     酸素がふえる → 空が青くなる／二酸化炭素が多い → 黄みがかったオレンジの空／空気がうすい → 昼でも星が見える黒い空
//     植物がふえる → 野が緑になり草木がしげる／寒い → 山に雪・湖が凍る／暑い → 草が黄ばみ、とても熱いと地面に溶岩
//     重力が小さい → 山が高くとがる／浮遊鉱石 → 空に浮く島／汚れ → 茶色いもや
// ・値は段にまるめて key にする（key が同じ間は、とっておいた絵をそのまま使う）
import { makeRng } from '../../core/rng.js';
import { hsl, mix } from '../pixels.js';
import { hueMix } from '../planet.js';
import { BIOMES, pickBiome } from './biome.js';

const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const qz = (v, n = 20) => Math.round(v * n) / n;
const CHOICES = ['rock', 'ice', 'mystic'];
const SOIL = { rock: [128, 96, 72], ice: [132, 142, 164], mystic: [108, 90, 128] };
const STONE = { rock: [146, 122, 104], ice: [176, 190, 214], mystic: [140, 118, 176] };
const SEA = { rock: 206, ice: 196, mystic: 168 };
const GH = { rock: 22, ice: 205, mystic: 285 };

let memoKey = '', memo = null;
export function landModel(v, seed) {
  const p = v.planet, R = {};
  for (const g of p.regions) R[g.id] = g;
  const choice = CHOICES.includes(p.choice) ? p.choice : 'rock';
  const acc = CHOICES.includes(p.accent) ? p.accent : null, hue = p.hue || 0; // 2つめにまぜた材料（3割）と星ごとの色のずれ
  const mixA = (tab, k = 0.3) => (acc ? mix(tab[choice], tab[acc], k) : tab[choice]);
  const tP = R.r0?.temperature ?? p.temperature - 30, tT = R.r1?.temperature ?? p.temperature, tE = R.r2?.temperature ?? p.temperature + 14;
  const raw = [choice, acc, hue, p.name, qz(p.o2ratio), qz(p.co2), qz(p.pressure), qz(p.humidity), qz(p.pollution), qz(p.liquidCover), qz(p.iceCover),
    Math.round(tP / 4), Math.round(tT / 4), Math.round(tE / 4), qz(R.r0?.plant ?? 0), qz(R.r1?.plant ?? p.plant), qz(R.r2?.plant ?? 0),
    qz(p.floatMineral), qz(p.light), qz(p.gravity), Math.round(p.temperature / 8), qz(p.rugged || 0)];
  const key = `${seed}|${raw.join('|')}`;
  if (key === memoKey) return memo;

  // ---- 惑星ごとに決まっていて変わらないもの（地形の形・植物の種類の種）----
  const r = makeRng('land', seed, p.name);
  const fixed = { terrainSeed: `${seed}:${p.name}:t`, floraSeed: `${seed}:${p.name}:f`, waterSeed: `${seed}:${p.name}:w`, dayOffset: r.next(), wind: r.range(0.6, 1.4) * (r.next() < 0.5 ? -1 : 1) };

  // ---- 空気：昼の空の色・もや・星 ----
  const o2 = cl((p.o2ratio - 0.04) / 0.16), co2 = cl((p.co2 - 0.2) / 0.5) * (1 - o2 * 0.7);
  const thin = cl(1 - p.pressure / 0.12), smog = cl(p.pollution * 0.45);
  let zen = mix(hsl(258, 30, 44), hsl(26, 50, 46), co2); zen = mix(zen, hsl(214, 64, 50), o2);
  let hor = mix(hsl(292, 36, 76), hsl(38, 70, 74), co2); hor = mix(hor, hsl(198, 62, 82), o2);
  zen = mix(zen, [8, 10, 24], thin); hor = mix(hor, [46, 46, 70], thin);
  zen = mix(zen, [112, 104, 90], smog * 0.7); hor = mix(hor, [168, 150, 122], smog * 0.8);
  const dusk = mix(mix([236, 122, 170], [226, 86, 56], co2), [255, 146, 86], o2); // 夕方の地平の色
  const haze = cl(0.16 + p.pressure * 0.18 + p.humidity * 0.34 + smog * 0.45, 0.06, 0.9) * (1 - thin * 0.8);

  // ---- 地形：重力が小さいほど高くとがる。材料で形がかわる ----
  const style = choice === 'ice' ? 'dome' : choice === 'mystic' ? 'spire' : 'range';
  const relief = cl(1.3 - p.gravity * 0.32 + (p.rugged || 0) * 0.45, 0.45, 1.6); // 衝突と火山（rugged）で山が高く
  // ---- バイオーム（気温×湿り気の表・biome.js）：近くの野は温帯、遠くの丘は極地と赤道 ----
  const plantNear = R.r1?.plant ?? p.plant, plantFar = ((R.r0?.plant ?? 0) + (R.r2?.plant ?? 0)) / 2, mystic = choice === 'mystic';
  const biome = pickBiome(tT, p.humidity, plantNear, p.temperature, mystic), biomeFar = pickBiome((tP + tE) / 2, p.humidity, plantFar, p.temperature, mystic), B = BIOMES[biome];
  const snowFar = cl((6 - tP) / 34), snowNear = Math.max(cl((-3 - tT) / 18), (B.snow ?? 0) * 0.6);

  // ---- 植物：量はしくみの値×バイオーム。色は惑星の材料（葉の色素）＋バイオームのずれ ----
  const vegNear = cl(plantNear * 1.35 * B.veg), vegFar = cl(plantFar * 1.35 * BIOMES[biomeFar].veg + vegNear * 0.3);
  const hot = cl((tT - 28) / 30), cold = cl((4 - tT) / 24);
  const vegHue = hueMix(GH[choice], acc && GH[acc], 0.3) + hue + (mystic ? -110 : 85) + (B.hue ?? 0) - hot * 12 + cold * 10;
  const grass = hsl(vegHue, 38 + 12 * vegNear + B.sat, 38 + B.light), grassLo = hsl(vegHue + 8, 32 + B.sat * 0.6, 28 + B.light * 0.6);
  const lava = Math.max(cl((p.temperature - 100) / 90), biome === 'lava' ? 0.4 : 0);
  let soil = mix(mixA(SOIL), [184, 156, 112], B.dry * 0.65);
  if (B.ash) soil = mix(soil, [62, 54, 52], 0.65);

  // ---- 水：多いほど岸が近い。凍ると氷の原。ふしぎな石の星は光る湖 ----
  const cover = cl(p.liquidCover * 0.85 + (B.puddles ?? 0) * 0.1, 0, 0.76), frozen = cl(p.iceCover * 1.4 - p.liquidCover * 0.4);
  const water = hsl(hueMix(SEA[choice], acc && SEA[acc], 0.3) + hue * 0.6 - co2 * 20, 46 + o2 * 12, 34 + o2 * 4);

  const model = {
    key, choice, fixed, o2, co2, thin, smog, temp: p.temperature, tT, biome, biomeFar,
    sky: { zen, hor, dusk, haze, starsDay: thin, clouds: cl(p.humidity * 1.25 - thin * 0.8), sun: Math.round(cl(2 + p.light * 2.4, 2, 6)) },
    terrain: { style, relief, snowFar, snowNear, stone: mixA(STONE), far: mix(mixA(STONE), soil, 0.3), floatIslands: p.floatMineral > 0.25 ? 1 + Math.round(p.floatMineral * 2.4) : 0 },
    ground: { soil, grass, grassLo, sand: mix(soil, [226, 206, 160], 0.55), snow: [234, 240, 250], vegNear, vegFar, lava, crystals: B.crystals ? 0.5 + p.floatMineral * 0.5 : 0, dunes: B.dunes ?? 0, pebbles: B.pebbles ?? 0, puddles: B.puddles ?? 0 },
    water: { cover, frozen, col: water, glow: choice === 'mystic' ? 0.65 : acc === 'mystic' ? 0.3 : 0 },
    weather: { rain: cl((p.humidity - 0.3) * 1.8) * (tT > 1 ? 1 : 0), snow: cl((p.humidity - 0.2) * 1.6) * cold, fog: cl(p.humidity * 0.9 - 0.15) },
    flora: { hue: vegHue, water: p.liquidCover, temp: cl(tT / 40, -1, 1), light: cl(p.light / 1.2), alien: choice === 'mystic' ? 0.75 : choice === 'ice' ? 0.4 : 0.15, near: vegNear },
  };
  memoKey = key; memo = model;
  return model;
}
