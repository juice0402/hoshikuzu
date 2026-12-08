// 地上に置く物：植物（バイオームの表で形をえらび、設計図ごとに場所を決める）・建物（文明ごと）・生き物（系統ごと・毎こま動く）
// 遠近：奥（z が小さい）ほど小さく描き（役わりを見て縮める）、ゆっくり動き、空を飛ぶ物は地平に近く見える
// どれも：光の色をかける → 遠いほどかすむ → 足もとに影（日が低いと長くのびる）→ 日の向きのふちが光る
// 光る色（生き物・植物の GLOW、建物の窓）は暗くしない。夜は窓あかりがともる。遺跡は草にのまれていく
// 場所は地形の座標（g・横に広い）。画面の x は cam.x(地形の x, z)（遠い所と近い所がゆっくりずれる）
import { randomPlant, drawPlant } from '../../art/plant.js';
import { drawCreature, FRAMES } from '../../art/creature.js';
import { B_ROLE } from '../../art/building.js';
import { CIV_GLOW } from '../../art/building-civ.js';
import { buildingSlots, overgrown, townFx, nomadCamp, MOSS_ROLES, DEEP_WL } from './town.js';
import { ROLE } from '../../art/palette.js';
import { drawGiant, G_SIZE } from '../../art/giant.js';
import { drawTrace, drawStrata, T_SIZE, S_SIZE, S_ROLE } from '../../art/traces.js';
import { drawVehicle, V_W, V_H, V_WATER } from '../../art/vehicle.js';
import { makeRng, hashString } from '../../core/rng.js';
import { mix } from '../pixels.js';
import { K } from './terrain.js';
import { pickForms } from './biome.js';

const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) { if (cache.size > 1400) cache.clear(); cache.set(k, f()); } return cache.get(k); };
// エネルギーの道ごとの明かりの色（火・電気・命の力・結晶の共鳴・地熱・光）
export const ENERGY_COL = { fire: [255, 178, 96], electric: [214, 236, 255], bio: [150, 255, 170], crystal: [210, 170, 255], geo: [255, 110, 80], sun: [255, 240, 150] };

// 奥行き z（0 地平・1 手前）→ 大きさの倍率（遠近法）
export const scaleAt = (z) => Math.max(0.14, Math.min(1, 0.06 + 0.94 * z));
// 役わりの絵を m×m に縮める：かたまりの多い色をえらぶ。目・光る所・窓は小さくても残す
function shrinkGrid(px, m, keep) {
  const n = px.length, f = n / m, out = Array.from({ length: m }, () => new Array(m).fill(0));
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const x0 = Math.floor(i * f), x1 = Math.max(x0 + 1, Math.floor((i + 1) * f)), y0 = Math.floor(j * f), y1 = Math.max(y0 + 1, Math.floor((j + 1) * f));
    const cnt = new Map(); let tot = 0, area = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { area++; const v = px[y][x]; if (v) { tot++; cnt.set(v, (cnt.get(v) || 0) + 1); } }
    if (tot / area < 0.38) continue;
    let best = 0, bc = -1;
    for (const [v, c0] of cnt) { const c = keep.includes(v) ? c0 * 2.4 : v === ROLE.OUTLINE ? c0 * 0.7 : c0; if (c > bc) { bc = c; best = v; } }
    out[j][i] = best;
  }
  return out;
}
function sized(key, img, m, keep) {
  const n = img.pixels.length;
  if (m >= n) return img;
  return memo(`sz:${key}:${m}`, () => ({ pixels: shrinkGrid(img.pixels, m, keep), palette: img.palette }));
}

// ---- 場所 ----
// 1行の中の、その種類（地面・水など）がつづく所 [はじめ, おわり] を左から
function runs(g, y, kinds) {
  return memo(`rn:${g.key}:${y}:${kinds}`, () => {
    const out = []; let a = -1;
    for (let x = 0; x <= g.W; x++) {
      const ok = x < g.W && kinds.includes(g.mask[y * g.W + x]);
      if (ok && a < 0) a = x;
      if (!ok && a >= 0) { out.push([a, x - 1]); a = -1; }
    }
    return out;
  });
}
// いちばん長くつづく所（同じ長さなら右の方）
function span(g, y, kinds) {
  return memo(`sp:${g.key}:${y}:${kinds}`, () => runs(g, y, kinds).reduce((b, r) => (!b || r[1] - r[0] >= b[1] - b[0] ? r : b), null));
}
// 生き物の歩ける所：いまいる所がまだつづいていればそこ（せまくなりすぎていなければ）、なければいちばん長い所
export function walkSpan(g, y, kinds, x, m) {
  const best = span(g, y, kinds);
  if (!best || x == null) return best;
  const c = Math.max(0, Math.min(g.W - 1, x + (m >> 1))), need = Math.min(m * 2, best[1] - best[0]); // 窓の外にいる時は、そのはしにつづく所
  return runs(g, y, kinds).find((r) => r[0] <= c && c <= r[1] && r[1] - r[0] >= need) || best;
}
// 生き物の歩き：1体ごとに前のこまの場所・向きをおぼえて、そこから少しずつ動く
// （雨や地形が変わって歩ける所が変わっても、瞬間移動せずに歩いて入る）。はじめて見えた時だけ時刻から場所を決める
const walkers = new Map();
export const debugWalkers = () => walkers; // 確かめ用（歩きのとび・群れのつき方を外から見る）
const rnd = (id, k) => (hashString(`${id}:${k}`) % 10007) / 10007; // 見た目だけの気まぐれ（同じ1体・同じ回なら同じ）
// 窓のはし：歩ける所 sp が 窓のはしの先までつづくか（open＝空や雲の上は いつもつづく）。M＝地形の横のゆとり・m＝体・n＝群れの数
export function edgeOf(g, sp, M, m, n, open) {
  const back = m * (2 + 0.85 * (n - 1)); // 先頭が ここまで出ると、群れのいちばんうしろも窓の外
  return { l: open || sp[0] <= 0, r: open || sp[1] >= g.W - 1, L: M - back, R: g.W - M + back - m };
}
// 窓の外から入りなおす：つづいている側（両方なら半々）の外から、窓へ向かって歩いてくる。どちらもつづいていない時は、その場で少しずつあらわれる
function enter(w, id, g, rs, need, edge, lo, hi, t, open) {
  w.k = (w.k || 0) + 1;
  const r = rnd(id, `in${w.k}`), a = rs[0], b = rs[rs.length - 1];
  const okL = open || (a && a[0] <= 0 && a[1] - a[0] >= need), okR = open || (b && b[1] >= g.W - 1 && b[1] - b[0] >= need);
  const side = okL && okR ? (r < 0.5 ? 'l' : 'r') : okL ? 'l' : okR ? 'r' : null;
  w.away = null; w.fx = []; w.next = t + 6 + rnd(id, `next${w.k}`) * 14;
  if (side === 'l') { w.x = edge.L; w.dir = true; } else if (side === 'r') { w.x = edge.R; w.dir = false; }
  else { w.x = lo + r * (hi - lo); w.born = t; }
  return side;
}
let lastSeen = -1e9;
const seen = new Map();
// しばらく見えなかった物が、また見えた時：消えかけていた明るさから少しずつもどる（f は前に見えた時の明るさ）
const reborn = (o, t) => { if (o && t - o.t > 0.3) o.born = t - 1.2 * Math.max(0, Math.min(1, o.f ?? 1) - (t - o.t)); }; // 動かない物の出入り（pid → あらわれた時刻・最後に見えた時刻と絵）
export const debugThings = { onFrame: null }; // 確かめ用：毎こまの描く物の一覧（sx は画面の x） // 前に生き物を描いた時刻（ひらいた時・長く見ていなかった時は、いる物をすぐ見せる）
// edge（12/9 しょーくん「はしで折り返すと、陸が左右に広がって見えない」）：{ l, r }＝歩ける所が窓の左・右のはしの先までつづく。
// L・R＝群れのうしろまで窓の外に出きる所。つづく側へは はしの外まで歩いて出ていく（away＝出ている間・描かない。入りなおすのは drawThings）
export function walk(id, j, lo, hi, speed, t, sinkTo, edge = null) {
  let w = walkers.get(id);
  if (!w) {
    const wspan = hi - lo, pos = (((j * 0.618034) % 1) * wspan * 2 + t * speed) % (wspan * 2), dir = pos < wspan;
    w = { x: lo + (dir ? pos : wspan * 2 - pos), dir, t, sink: sinkTo };
    walkers.set(id, w);
  }
  const dt = Math.min(0.25, Math.max(0, t - w.t)); w.t = t; // 長く止まっていた後も、とばさない
  if (w.away != null) return w;
  const L = edge?.l ? edge.L : lo, R = edge?.r ? edge.R : hi;
  // ときどき気まぐれに向きを変える（6〜20秒ごとに 3回に1回ほど・かる／にげるで向きを変えたすぐ後はしない）
  if (w.next == null || t >= w.next) {
    w.k = (w.k || 0) + 1;
    if (w.next != null && rnd(id, `turn${w.k}`) < 0.35 && t - (w.turnT ?? -9) > 3 && w.x > lo && w.x < hi) { w.dir = !w.dir; w.turnT = t; }
    w.next = t + 6 + rnd(id, `next${w.k}`) * 14;
  }
  if (w.x < L) { w.dir = true; w.x = Math.min(L, w.x + speed * 3 * dt); } // 歩ける所の外にいる時は、急いで歩いて入る
  else if (w.x > R) { w.dir = false; w.x = Math.max(R, w.x - speed * 3 * dt); }
  else {
    w.x += (w.dir ? speed : -speed) * dt;
    if (w.x >= R) { w.x = R; if (edge?.r) w.away = t + 2 + rnd(id, `away${w.k}`) * 8; else w.dir = false; } // 窓の右の外へ出ていった
    else if (w.x <= L) { w.x = L; if (edge?.l) w.away = t + 2 + rnd(id, `away${w.k}`) * 8; else w.dir = true; }
  }
  const inside = w.x >= L && w.x <= R;
  w.sink += ((inside ? sinkTo : 0) - w.sink) * Math.min(1, dt * 2); // 水に入る・出る時は、ゆっくりしずむ・うかぶ
  return w;
}
export const rowOf = (g, z) => Math.min(g.H - 1, g.HZ + 2 + Math.round(z * (g.H - g.HZ - 3)));

function floraSlots(g, model) {
  return memo(`fl:${g.key}`, () => {
    const G = model.ground, r = makeRng('land-flora', model.fixed.floraSeed), out = [];
    if (G.vegNear < 0.03 && !G.crystals) return out;
    const forms = pickForms(model.biome, 6, r);
    if (model.rare === 'mushroomValley') { forms[0] = 'mushroom'; forms[3] = 'glowbulb'; } // 谷の足もとにもキノコ
    if (G.fungi) forms[2] = 'mushroom'; // 枯れた物の多い所（ルール版6）：分解するキノコがまじる
    const species = forms.map((form, k) => randomPlant(`${model.fixed.floraSeed}-${k}`, { ...model.flora, form }));
    const n = Math.round(G.vegNear * 46) + 3 + Math.round(G.crystals * 5);
    for (let tries = 0; tries < n * 6 && out.length < n; tries++) {
      const z = 0.2 + 0.8 * r.next() ** 0.55, y = rowOf(g, z), x = r.int(0, g.W - 4); // 手前に多く、奥に少し
      if (g.mask[y * g.W + x] !== K.GROUND) continue;
      const k = Math.floor(((Math.sin(x * 0.05 + z * 3) + 1) / 2) * 5.99); // 近い所は似た種類（群生）
      out.push({ x, y, z, dna: species[k] });
    }
    return out;
  });
}

// 命の跡の場所：すみかを作る系統（builder）の塚・巣・サンゴと、最近ほろびた系統の骨。数は系統の数の大きさから
function traceSlots(g, model, v) {
  const sig = v.civs.filter((c) => c.state === 'alive' && c.means === 'swarm').map((c) => c.id + c.techLevel).join(',') + '|' + v.lineages.filter((l) => l.traits.builder > 0.45).map((l) => `${l.id}${Math.round(Math.log10(l.pop + 1))}`).join(',') + '|' + (v.fossils || []).filter((f) => v.tick - f.t < 4000).map((f) => f.id).join(',');
  return memo(`ts:${g.key}:${sig}`, () => {
    const out = [];
    const place = (kind, seed, dna, size, k, n, water) => {
      const r = makeRng('land-trace', model.fixed.terrainSeed, seed);
      for (let tries = 0, got = 0; tries < n * 12 && got < n; tries++) {
        const z = 0.28 + 0.55 * r.next(), y = rowOf(g, z), x = r.int(4, g.W - 5);
        if (g.mask[y * g.W + x] !== (water ? K.WATER : K.GROUND)) continue;
        out.push({ kind, seed: `${seed}:${got}`, dna, size, k, x, y, z }); got++;
      }
    };
    for (const l of v.lineages) {
      if (l.traits.builder <= 0.45 || l.pop < 20) continue;
      const kind = l.traits.aquatic > 0.6 ? 'reef' : l.traits.buoyancy > 0.5 ? 'nest' : 'mound';
      place(kind, l.dna.seed, l.dna, l.traits.size, kind === 'nest' ? 0.7 : 1.1, 1 + Math.min(3, Math.floor(Math.log10(l.pop))), kind === 'reef');
    }
    for (const f of (v.fossils || []).filter((f) => v.tick - f.t < 4000).slice(-3)) place('bones', f.dna.seed, f.dna, f.size, 0.5 + f.size * 0.5, 1, false);
    for (const c of v.civs.filter((c) => c.state === 'alive' && c.means === 'swarm')) { const l = v.lineages.find((x) => x.id === c.lineageId); if (l) place('mound', `${c.cultureSeed}:hive`, l.dna, 1, 1.6, 2 + Math.min(3, c.techLevel), false); } // 群れで考える町の大きな塚
    return out;
  });
}

// 地層の崖（ルール版5）：古い絶滅系統の化石が層に見える（古いほど下）。命の歴史が長い星の、陸の景色だけ
function strataSlots(g, model, v) {
  const L = v.strata || [], k = model.where?.kind;
  if (L.length < 2 || k === 'sea' || k === 'deep') return [];
  const sig = L.map((l) => `${l.plan}${l.n}${Math.round(l.hue / 30)}`).join(',');
  return memo(`ss:${g.key}:${sig}`, () => {
    const r = makeRng('land-strata', model.fixed.terrainSeed);
    for (let tries = 0; tries < 40; tries++) {
      const z = 0.3 + 0.22 * r.next(), y = rowOf(g, z), side = r.chance(0.5), x = side ? r.int(10, Math.round(g.W * 0.22)) : r.int(Math.round(g.W * 0.78), g.W - 11); // 町や生き物のじゃまにならないよう、左右のはしの奥に
      if (g.mask[y * g.W + x] === K.GROUND && g.mask[y * g.W + x - 6] === K.GROUND && g.mask[y * g.W + x + 6] === K.GROUND) return [{ x, y, z, layers: L, seed: `${model.fixed.terrainSeed}:strata:${sig}` }];
    }
    return [];
  });
}
// 乗り物（ルール版6）：生きている町の発明（動かす・運ぶ・飛ぶ・もぐる）が、窓の中を行き来する。材料とエネルギーは発明から
const V_MAT = { ice: 'glass', stone: 'stone', shell: 'shell', fungus: 'fungus', crystal: 'crystal', wood: 'wood', metal: 'metal', bone: 'bone', silk: 'silk', glass: 'glass', clay: 'clay', coral: 'coral' };
function vehiclesOf(civs) {
  const out = [];
  for (const c of civs.filter((c) => c.state === 'alive').slice(-3)) {
    const ts = (c.techs || []).filter((x) => ['move', 'carry', 'fly', 'dive'].includes(x.fn)).sort((a, b) => b.lv - a.lv).slice(0, 2);
    for (const x of ts) {
      const kind = x.fn === 'fly' ? (x.lv >= 4 ? 'airship' : 'balloon') : x.fn === 'dive' ? 'sub' : c.habitat === 'water' || x.en === 'tide' ? 'boat' : x.en === 'bio' || ['fungus', 'silk', 'bone'].includes(x.mat) ? 'crawler' : 'cart';
      out.push({ kind, mat: V_MAT[x.mat] || 'wood', en: x.en, hue: hashString(c.cultureSeed) % 360, seed: `${c.cultureSeed}:${x.sig}` });
      if (out.length >= 4) return out;
    }
  }
  return out;
}
// 24×16 の絵を、下をそろえた 24×24 にする（縮める道具が正方形の絵を使うため）
const squareV = (img) => ({ pixels: [...Array.from({ length: V_W - V_H }, () => new Array(V_W).fill(0)), ...img.pixels], palette: img.palette });

// 生き物の見た目に、しくみの性質を少し足す（ルール版5）：光合成する系統は葉や光る膜・毒があって目立つ系統は警告の色
const r2 = (x) => Math.round(x * 100) / 100;
function lookDna(l) {
  const photo = l.genome?.photo ?? 0, warn = l.traits.toxin * (0.35 + 0.65 * l.traits.colorful);
  if (photo < 0.35 && warn < 0.35) return l.dna;
  return { ...l.dna, ...(photo >= 0.35 ? { leaf: r2(photo) } : {}), ...(warn >= 0.35 ? { warn: r2(warn) } : {}) };
}

// めったに出ない地形の大きな物（結晶の森＝結晶の木・巨大キノコの谷＝巨大キノコ）。キノコは植物が育ってから、ふえていく
function giantSlots(g, model) {
  return memo(`gs:${g.key}`, () => {
    const kind = model.rare === 'crystalForest' ? 'crystal' : model.rare === 'mushroomValley' && model.ground.vegNear > 0.02 ? 'mushroom' : null, out = [];
    if (!kind) return out;
    const r = makeRng('land-giant', model.fixed.terrainSeed), n = kind === 'crystal' ? 7 : 4 + Math.round(Math.min(1, model.ground.vegNear * 1.5) * 5);
    for (let tries = 0; tries < n * 10 && out.length < n; tries++) {
      const z = 0.12 + 0.7 * r.next() ** 0.8, y = rowOf(g, z), x = kind === 'mushroom' ? Math.round(g.W / 2 + (r.next() - 0.5) * g.W * 0.62) : r.int(0, g.W - 4), v = r.int(0, 3); // キノコは谷のまんなかに
      if (g.mask[y * g.W + x] !== K.GROUND) continue;
      out.push({ x, y, z, v, kind });
    }
    return out;
  });
}

// ---- 描く ----
function litPalette(pal, L, hz, glowRoles, ruin = 0) {
  return pal.map((c, role) => {
    if (!c) return c;
    if (glowRoles.includes(role)) return ruin ? mix(c, [60, 60, 70], 0.7) : c;
    let o = [0, 1, 2].map((j) => c[j] * (L.amb[j] + L.key[j] * 0.78));
    if (ruin && !MOSS_ROLES.includes(role)) o = mix(o, [96, 98, 104], ruin * 0.8);
    return mix(o, L.hazeC, hz);
  });
}
let shMark = null, shGen = 0;
function lastRow(px) { for (let y = px.length - 1; y >= 0; y--) if (px[y].some((v) => v)) return y; return px.length - 1; }
// 影：足もとから日の反対へのびる。地面・氷・水の上だけ（vm は画面の種類）
// あらわれる・消える時は、網の目で少しずつ（ドット絵のまま。fade 0〜1）
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((k) => (k + 0.5) / 16);
const hidden = (fade, X, Y) => fade < 1 && fade <= BAYER[((Y & 3) << 2) | (X & 3)];
function castShadow(b, vm, img, x, y, L, flip, flat, fade = 1) {
  const n = img.pixels.length, bottom = img.bottom ?? (img.bottom = lastRow(img.pixels));
  if (!shMark || shMark.length !== b.W * b.H) shMark = new Uint32Array(b.W * b.H);
  shGen++;
  const up = Math.min(1, L.key[1] * 1.3), shx = -L.dir * (0.4 + 1.8 * (1 - up)) * up, shy = flat ? 0 : 0.18 + 0.2 * up, base = y + bottom;
  const dark = 0.5 + 0.25 * (1 - up) + 0.2 * L.night;
  for (let yy = 0; yy <= bottom; yy++) for (let xx = 0; xx < n; xx++) {
    if (!img.pixels[yy][flip ? n - 1 - xx : xx]) continue;
    const h = bottom - yy, X = Math.round(x + xx + h * shx), Y = Math.round(base - h * shy);
    if (X < 0 || Y < 0 || X >= b.W || Y >= b.H || hidden(fade, X, Y)) continue;
    const i = Y * b.W + X, m = vm[i];
    if ((m !== K.GROUND && m !== K.ICE && m !== K.WATER) || shMark[i] === shGen) continue;
    shMark[i] = shGen;
    const o = i * 4; b.d[o] *= dark; b.d[o + 1] *= dark; b.d[o + 2] *= dark * 1.05 + 0.02;
  }
}
// 絵を置く（左上 x, y・画面の座標）。rim：日の向きのふちを光らせる。waterY より下は水につかる
function blit(b, img, pal, x, y, flip, L, rim, waterY = Infinity, wcol = null, fade = 1, wk = 0.85) {
  const n = img.pixels.length, d = b.d, side = L.dir > 0.15 ? 1 : L.dir < -0.15 ? -1 : 0, rk = rim ? (0.35 + L.twi * 0.9) * Math.abs(L.dir) : 0;
  for (let yy = 0; yy < n; yy++) {
    const Y = y + yy;
    if (Y < 0 || Y >= b.H) continue;
    const row = img.pixels[yy];
    for (let xx = 0; xx < n; xx++) {
      const v = row[flip ? n - 1 - xx : xx];
      if (!v || !pal[v]) continue;
      const X = x + xx;
      if (X < 0 || X >= b.W || hidden(fade, X, Y)) continue;
      let c = pal[v];
      if (rk && side) { const nx = xx + side, nv = nx < 0 || nx >= n ? 0 : row[flip ? n - 1 - nx : nx]; if (!nv) c = c.map((q, j) => q + L.key[j] * 90 * rk); } // 日の向きのとなりが空いている＝ふち
      if (Y > waterY) c = mix(c, wcol, Math.min(wk, 0.45 + (Y - waterY) * 0.08));
      const o = (Y * b.W + X) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2];
    }
  }
}

// タップで見る生き物（12/9 しょーくん「生き物をタップしたら簡単な情報」）：前のこまに描いた生き物から、指の近くの1体をえらぶ。
// えらんだ1体には、窓の中で水色のかぎ（ホログラムと同じ色）。focus は main.js が入れる（lid＝系統・wid＝その1体）
const hits = [];
export const focus = { lid: null, wid: null };
export function pickCreature(x, y) {
  let best = null, bd = Infinity;
  for (const s of hits) {
    const n = s.img.pixels.length, pad = Math.max(4, n * 0.35), cx = s.sx + n / 2, cy = s.top + n / 2;
    if (x < s.sx - pad || x > s.sx + n + pad || y < s.top - pad || y > s.top + n + pad) continue;
    const dd = Math.hypot(x - cx, y - cy) / (n + 8); // 小さい物も えらびやすく
    if (dd < bd) { bd = dd; best = s; }
  }
  return best && { lid: best.lid, wid: best.wid };
}
function markFocus(b, t) {
  if (!focus.lid) return;
  const s = hits.find((h) => h.wid === focus.wid) || hits.find((h) => h.lid === focus.lid); // 群れの1体が見えなくなったら、同じ系統のほかの1体
  if (!s) return;
  focus.wid = s.wid;
  if ((t * 2.2) % 1 > 0.78) return; // ゆっくり点めつ
  const n = s.img.pixels.length, x0 = s.sx - 2, y0 = s.top - 2, x1 = s.sx + n + 1, y1 = s.top + n + 1, k = Math.max(2, Math.round(n / 5));
  const dot = (X, Y) => { if (X < 0 || Y < 0 || X >= b.W || Y >= b.H) return; const o = (Y * b.W + X) * 4; b.d[o] = 150; b.d[o + 1] = 244; b.d[o + 2] = 255; };
  for (let i = 0; i < k; i++) { dot(x0 + i, y0); dot(x0, y0 + i); dot(x1 - i, y0); dot(x1, y0 + i); dot(x0 + i, y1); dot(x0, y1 - i); dot(x1 - i, y1); dot(x1, y1 - i); }
}

// vm：画面の種類（地面・水など）。cam.x(gx, z)：地形の x → 画面の x
export function drawThings(b, g, vm, cam, model, v, L, sun, t, info) {
  const list = [], haze = model.sky.haze;
  const hz = (z) => Math.min(0.8, haze * (1 - z) ** 1.7 * 0.45 * (0.55 + 0.45 * L.day));
  for (const p of floraSlots(g, model)) {
    const f = Math.floor(t * 1.2 + p.x * 0.1) % 2, key = `pli:${p.dna.seed}:${f}`, img = memo(key, () => drawPlant(p.dna, f));
    const m = Math.max(4, Math.round(16 * scaleAt(p.z)));
    list.push({ pid: `pl:${p.dna.seed}:${p.x}:${p.y}`, y: p.y, img: sized(key, img, m, [ROLE.GLOW]), gx: p.x - (m >> 1), top: p.y - m + 1, z: p.z, glow: p.dna.glow });
  }
  for (const s of giantSlots(g, model)) {
    const key = `gimg:${model.fixed.terrainSeed}:${s.kind}:${s.v}`, img = memo(key, () => drawGiant(s.kind, `${model.fixed.terrainSeed}:${s.v}`, model.giant));
    const m = Math.min(G_SIZE, Math.max(6, Math.round(G_SIZE * scaleAt(s.z) * (s.kind === 'mushroom' ? 1.7 : 1.3)))); // 建物よりも大きい（絵より大きくはしない）
    list.push({ pid: `gi:${s.kind}:${s.v}:${s.x}:${s.y}`, y: s.y, kind: 'gi', img: sized(key, img, m, [ROLE.GLOW]), gx: s.x - (m >> 1), top: s.y - m + 1, z: s.z, glow: true });
  }
  for (const s of buildingSlots(g, model, v, { memo, span, rowOf, scaleAt })) { // 町の場所と絵は town.js
    const sc = scaleAt(s.z), m = Math.max(8, Math.round(64 * sc * 1.3)), lift = s.float ? Math.round((30 + Math.sin(t * 0.7 + s.i) * 2) * sc) : 0;
    const base = s.ruin ? overgrown(s.key, s.bd.img, s.ruin, memo) : s.bd.img, key = s.ruin ? `ov:${s.key}:${Math.round(s.ruin * 4)}` : s.key;
    // さすらう町：浮く家は空をゆっくりただよう・地面の家はときどき たたんで となりに建てなおす（town.js の nomadCamp）
    const camp = s.nomad && !s.float && s.lo != null ? nomadCamp(s, m, t) : null;
    if (camp && camp.away) continue; // たたんでいる間（前の場所の家は網の目で消える）
    const drift = s.nomad && s.float ? Math.round(Math.sin(t * 0.05 + s.i * 1.7) * 18 * sc) : 0;
    // 深い海の町は 海面の行（s.y）から下が海の中：水の色に少しそめる（明かりが見えるように 0.5 まで）・影なし
    const top = s.deep ? s.y - Math.round((DEEP_WL * m) / 64) : s.y - m + 1 - lift;
    list.push({ pid: camp ? `bd:${s.cid}:${s.i}:c${camp.e}` : `bd:${s.cid}:${s.i}`, y: s.y, kind: 'bd', img: sized(key, base, m, [B_ROLE.WIN, ROLE.GLOW, ...CIV_GLOW]), gx: camp ? camp.x : s.x + drift, top, z: s.z, ruin: s.ruin, lift, energy: s.energy, i: s.i, fx: s.ruin ? null : s.bd.img.fx, swim: !!s.deep, wy: s.deep ? s.y : Infinity, wk: s.deep ? 0.5 : 0.85 });
  }
  // 命の跡（ルール版4）：すみか（塚・巣・サンゴ）と、最近ほろびた系統の骨。町のない星でも、命のくらしが景色に残る
  for (const s of traceSlots(g, model, v)) {
    const key = `trimg:${s.kind}:${s.seed}`, img = memo(key, () => drawTrace(s.kind, s.seed, s.dna, s.size));
    const m = Math.max(5, Math.round(T_SIZE * scaleAt(s.z) * s.k));
    list.push({ pid: `tr:${s.kind}:${s.seed}`, y: s.y, kind: 'tr', img: sized(key, img, m, [ROLE.GLOW]), gx: s.x - (m >> 1), top: s.y - m + 1 + (s.kind === 'reef' ? Math.round(m * 0.3) : 0), z: s.z, glow: s.kind === 'reef', wy: s.kind === 'reef' ? s.y - Math.round(m * 0.1) : Infinity });
  }
  for (const s of strataSlots(g, model, v)) {
    const key = `stimg:${s.seed}`, img = memo(key, () => drawStrata(s.seed, s.layers, { stone: model.terrain.stone, soil: model.ground.soil }));
    const m = Math.max(10, Math.round(S_SIZE * scaleAt(s.z) * 1.3));
    list.push({ pid: `st:${s.seed}`, y: s.y, kind: 'tr', img: sized(key, img, m, [S_ROLE.FOSSIL]), gx: s.x - (m >> 1), top: s.y - m + 1, z: s.z });
  }
  vehicles(list, g, v, t, cam.M);
  // 生き物（ルール版4）：見ている場所にいる系統から。多い2つ＋かる系統1つ＋40秒ごとに入れかわる1つ（いつか全部が見える）
  // ルール版5：見ている場所＝窓の場所の地域（model.where）。陸ならその緯度の岸、岸なら陸と浅い海、海なら岸からも少し
  // 草を食べる系統は群れで・かる系統は近くの獲物へかけより、獲物はにげる・共生の小さな系統は相手の背に乗る
  // 1体ごとの数（奥行き・速さ・出だし）は「系統と何体目か」から決める（多い順が入れかわっても、同じ1体は同じ所に）
  const W = model.where || { id: 'r1', kind: 'land', band: 't' }, COASTOF = { p: 'r4', t: 'r5', e: 'r6' }, LANDOF = { p: 'r0', t: 'r1', e: 'r2' }, seaNear = model.water.cover > 0.2;
  const local = (l) => {
    const P = l.pops, aq = l.traits.aquatic > 0.55, all = Object.values(P).reduce((a, x) => a + x, 0);
    let n = P[W.id] || 0;
    if (W.kind === 'land' || W.kind === 'rare') n += (P[COASTOF[W.band]] || 0) * 0.6 + (W.kind === 'rare' ? (P[LANDOF[W.band]] || 0) * 0.4 : 0) + (seaNear && aq ? (P.r3 || 0) * 0.6 : 0);
    else if (W.kind === 'coast') n += (P[LANDOF[W.band]] || 0) * 0.6 + (P.r3 || 0) * (aq ? 0.7 : 0.05);
    else n += (P[COASTOF[W.band]] || 0) * 0.5 + (P.r7 || 0) * 0.1;
    return n + all * 0.03;
  };
  const riders = v.lineages.filter((l) => l.host && l.traits.size < 0.45 && v.lineages.some((h) => h.id === l.host && h.traits.size > l.traits.size));
  const here = v.lineages.filter((l) => local(l) >= 1 && !riders.includes(l)).sort((a, b) => local(b) - local(a) || (a.id < b.id ? -1 : 1));
  const picks = here.slice(0, 2), hunter = here.find((l) => l.traits.meat > 0.55 && !picks.includes(l));
  if (hunter) picks.push(hunter);
  const rest = here.filter((l) => !picks.includes(l));
  if (rest.length) picks.push(rest[Math.floor(t / 40) % rest.length]);
  // めったに見えない命（ルール版6）：3分に1度、25秒だけ、星でいちばん少ない系統のどれかが窓にあらわれる
  if (t % 180 < 25) { const rares = v.lineages.filter((l) => !picks.includes(l) && !riders.includes(l) && l.pop >= 1).sort((a, c) => a.pop - c.pop || (a.id < c.id ? -1 : 1)); if (rares.length) picks.push(rares[Math.floor(t / 180) % Math.min(3, rares.length)]); }
  let count = 0;
  for (const l of picks) {
    const herd = l.traits.meat < 0.3 && (l.genome?.cooperation ?? 0) > 0.35, n = Math.max(1, Math.min(herd ? 4 : 3, Math.round(Math.log10(local(l) + 1)) + (herd ? 1 : 0)));
    const id = `${l.id}:0`, j = hashString(id) % 997, prev = walkers.get(id), px = prev ? prev.x : null;
    const fly = l.traits.buoyancy > 0.5 || l.dna.bodyPlan === 'floater', swim = !fly && l.traits.aquatic > 0.55 && g.water.length > 40;
    // 奥行き：ほとんどは手前〜なかほど、ときどき遠くに小さく。泳ぐ物は水、歩く物は陸の行だけ（その奥行きになければ近い奥行きをさがす・なければ出さない）
    const kinds = swim ? [K.WATER] : [K.GROUND, K.ICE];
    // 前のこまに決めた奥行きを先にためす（こまごとに別の行へ飛ばない。行が変わる時は下の zs で、すっと移る）
    let z = prev && prev.zk != null ? prev.zk : j % 4 === 3 ? 0.26 + ((j * 0.21) % 0.2) : 0.58 + ((j * 0.371) % 1) * 0.42, sp = null, m = 0;
    // 歩く場所は、まず体の2倍より広い所（せまい所だと、行ったり来たりばかりで、ぶるぶるして見える）。なければ1.3倍
    for (const need of fly ? [0] : [2.2, 1.3]) {
      for (const dz of fly ? [0] : [0, 0.06, -0.06, 0.12, -0.12, 0.2, -0.2, 0.3, -0.3]) {
        const z2 = Math.min(1, Math.max(0.26, z + dz)), m2 = Math.max(6, Math.round(32 * scaleAt(z2)));
        const s2 = fly ? [0, g.W - 1] : walkSpan(g, rowOf(g, z2), kinds, px, m2);
        if (s2 && (fly || s2[1] - s2[0] >= m2 * need)) { z = z2; sp = s2; m = m2; break; }
      }
      if (sp) break;
    }
    if (!sp) continue;
    const dtz = prev ? Math.min(0.25, Math.max(0, t - prev.t)) : 0;
    reborn(prev, t); // しばらく見えなかった1体は、また少しずつあらわれる
    const sc = scaleAt(z), lo = sp[0], hi = Math.max(lo + 1, sp[1] - m), edge = edgeOf(g, sp, cam.M, m, n, fly);
    let speed = (3 + ((j * 7) % 5) * 1.4) * sc;
    if (!fly && hi - lo < m * 1.2) speed *= Math.max(0.25, (hi - lo) / (m * 1.2)); // せまい所では、ゆっくり
    // かる・にげる：前のこまの、近い奥行きの相手を見て向きと速さを決める
    // 向きを変えるのは 0.8秒に1回まで・重なっている時と、にげる先が行き止まりの時は変えない（12/8：ぶるぶるふりむいていた）
    if (prev && prev.away == null) {
      let want = null, wd = 0, ox = 0, hunt = false;
      for (const [, o] of walkers) {
        if (o === prev || o.lid === l.id || o.z == null || o.away != null || Math.abs(o.z - z) > 0.15 || Math.abs(o.t - t) > 1) continue;
        const dx = o.x - prev.x, dist = Math.abs(dx);
        if (l.traits.meat > 0.55 && o.meat < 0.45 && dist < 90) { want = dx > 0; wd = dist; ox = o.x; hunt = true; speed *= 1.7; break; }
        if (o.meat > 0.55 && l.traits.meat < 0.45 && dist < 45) { want = dx < 0; wd = dist; speed *= 1.5; break; }
      }
      // 行き止まり：その向きにもう体1つぶんも歩けない・追う相手が歩ける所の外にいる（12/8：はしで行ったり来たりしていた）
      const wall = (want ? (edge.r ? Infinity : hi - prev.x) : (edge.l ? Infinity : prev.x - lo)) < Math.max(m, 12) || (hunt && (want ? ox > hi : ox < lo));
      if (want != null && want !== prev.dir && !wall && wd > 4 && t - (prev.turnT ?? -9) > 0.8) { prev.dir = want; prev.turnT = t; }
    }
    const w = walk(id, j, lo, hi, speed, t, swim ? m * 0.38 : 0, edge), rows = () => (fly ? [] : runs(g, rowOf(g, z), kinds));
    // ひらいた時からいる物はすぐ。あとから来た物は、つづく側の窓の外から歩いてくる（つづく側がなければ、その場で少しずつ）
    if (w.born == null) w.born = t - lastSeen > 5 ? t - 9 : enter(w, id, g, rows(), m * 2, edge, lo, hi, t, fly) ? t - 9 : t;
    if (w.away != null) { if (t < w.away) { w.zk = z; w.last = []; continue; } enter(w, id, g, rows(), m * 2, edge, lo, hi, t, fly); } // 窓の外へ出ている間
    w.zk = z; w.zs = w.zs == null ? z : w.zs + (z - w.zs) * Math.min(1, dtz * 1.5);
    const zd = fly ? z : w.zs, fade = Math.min(1, (t - w.born) / 1.2);
    w.f = fade;
    w.z = zd; w.lid = l.id; w.meat = l.traits.meat; w.last = []; w.fx = w.fx || [];
    w.fv = w.fv || [];
    for (let i = 0; i < Math.max(n, w.fv.length); i++) { // 群れが小さくなった時は、うしろの子から少しずつ消える
      // 群れ：2体めからは先頭のうしろへ、自分の足で歩いてついていく（先頭がふりむいても、とばない）
      const zi = fly ? zd : Math.min(1, Math.max(0.26, zd + (i ? ((i % 2 ? 1 : -1) * 0.04 * Math.ceil(i / 2)) : 0))), mi = Math.max(6, Math.round(32 * scaleAt(zi))), ground = rowOf(g, zi), sci = scaleAt(zi);
      const y0 = fly ? Math.round(g.HZ - (0.12 + (((j + i * 37) * 0.29) % 0.4)) * g.H * 0.9 * sci) : ground; // 遠い空の物は地平に近く見える
      let x = Math.round(w.x), dir = w.dir; // 先頭は歩いた所そのまま（歩ける所が変わった時も、歩いて入る）
      if (i) {
        const tx = Math.max(edge.l ? edge.L : lo, Math.min(edge.r ? edge.R : hi, w.x + (w.dir ? -1 : 1) * i * mi * 0.85)), fx = w.fx[i] ?? tx, step = speed * 2.2 * dtz;
        const nx = fx + Math.max(-step, Math.min(step, tx - fx));
        w.fx[i] = nx; x = Math.round(nx);
        if (Math.abs(tx - nx) > 4) dir = tx > nx; // 少しおくれているだけなら先頭と同じ向き
      }
      const f = Math.floor(t * 5 + j + i * 2) % FRAMES;
      // 群れの子が歩けない所（水・崖）にいる時と、窓の生き物が10体をこえた時は、少しずつ消える（ぱっと消えない）
      const cell = g.mask[ground * g.W + Math.min(g.W - 1, Math.max(0, x + (mi >> 1)))], want = (fly || !i || cell === (swim ? K.WATER : K.GROUND) || cell === K.ICE) && count < 10 && i < n ? 1 : 0;
      const fv0 = w.fv[i] ?? (prev ? 0 : want), fv = (w.fv[i] = fv0 + Math.max(-dtz * 2, Math.min(dtz * 2, want - fv0)));
      if (want) count++;
      if (fv <= 0.02) continue;
      const key = `cr:${l.dna.seed}:${f}`, img = memo(key, () => drawCreature(lookDna(l), f));
      const bob = fly ? Math.round(Math.sin(t * 1.3 + j + i) * 3 * sci) : 0, sink = Math.round(w.sink), top = y0 - mi + 1 + bob + sink;
      const it = { wid: `${id}:${i}`, lid: l.id, y: ground, kind: 'cr', img: sized(key, img, mi, [ROLE.EYE, ROLE.GLOW]), gx: x, top, z: zi, flip: !dir, fly, swim, wy: swim ? y0 - 1 : Infinity, fade: Math.min(fade, fv) };
      list.push(it); w.last.push(it);
      // 共生：小さな系統が、先頭の背に乗る。すみつく系統（ルール版5）は、相手の体のわきに生えるように小さくくっつく
      // 乗る・すみつく系統が来た時・はなれた時も、少しずつ（rv）
      const rdNow = i === 0 ? riders.find((o) => o.host === l.id) : null;
      if (i === 0) { if (rdNow) w.rd = rdNow; const want2 = rdNow ? 1 : 0, rv0 = w.rv ?? (prev ? 0 : want2); w.rv = rv0 + Math.max(-dtz * 2, Math.min(dtz * 2, want2 - rv0)); }
      const rd = i === 0 && w.rv > 0.02 && w.rd;
      if (rd) {
        const grow = (rd.genome?.parasite ?? 0) >= 0.5, m2 = Math.max(4, Math.round(mi * (grow ? 0.36 : 0.45))), rk = `cr:${rd.dna.seed}:${(f + 1) % FRAMES}`, rimg = memo(rk, () => drawCreature(lookDna(rd), (f + 1) % FRAMES));
        const gx = grow ? x + (dir ? Math.round(mi * 0.08) : mi - m2 - Math.round(mi * 0.08)) : x + ((mi - m2) >> 1), gy = grow ? top + Math.round(mi * 0.38) : top - Math.round(m2 * 0.55);
        const ri = { wid: `${id}:r`, lid: rd.id, y: ground + 0.1, kind: 'cr', img: sized(rk, rimg, m2, [ROLE.EYE, ROLE.GLOW]), gx, top: gy, z: zi, flip: grow ? dir : !dir, fly: true, swim: false, wy: Infinity, fade: Math.min(fade, fv, w.rv) };
        list.push(ri); w.last.push(ri);
      }
    }
  }
  // 動かない物（植物・大きな物・建物・跡・地層）も、あらわれる・消える時は網の目で少しずつ（町ができる・ほろびる・景色が変わる時）
  const fresh = t - lastSeen > 5;
  for (const it of list) if (it.pid) {
    let p = seen.get(it.pid);
    if (!p) { p = { born: fresh ? t - 9 : t, t }; seen.set(it.pid, p); }
    reborn(p, t);
    p.t = t; p.item = it; it.fade = p.f = Math.min(1, (t - p.born) / 1.2);
  }
  for (const [k, p] of seen) { const gone = t - p.t; if (gone > 0 && gone < 1) list.push({ ...p.item, fade: Math.min(p.item.fade, 1 - gone) }); else if (gone >= 1) seen.delete(k); }
  // 窓から外れた1体（40秒の入れかわり・めったに見えない命の帰り・歩ける所がなくなった）は、その場で少しずつ消える
  for (const w of walkers.values()) {
    const gone = t - w.t;
    if (gone > 0 && gone < 1 && w.last) for (const it of w.last) list.push({ ...it, fade: Math.min(it.fade ?? 1, 1 - gone) });
  }
  lastSeen = t;
  for (const [k, w] of walkers) if (Math.abs(t - w.t) > 10) walkers.delete(k); // しばらく見えない1体はわすれる
  list.sort((a, c) => a.y - c.y); // 奥から順に
  hits.length = 0;
  const wcol = model.water.col.map((c, j) => c * (L.amb[j] + L.key[j] * 0.6));
  for (const s of list) {
    const glowRoles = s.kind === 'bd' ? (L.night + L.twi * 0.5 > 0.35 && !s.ruin ? [B_ROLE.WIN, ROLE.GLOW, ...CIV_GLOW] : [ROLE.GLOW, ...CIV_GLOW]) : s.glow || s.kind === 'cr' ? [ROLE.GLOW, ROLE.EYE] : []; // 胞子と海の中の明かりは昼も光る
    const pal = litPalette(s.img.palette, L, hz(s.z), glowRoles, s.ruin), x = cam.x(s.gx, s.z);
    if (s.kind === 'bd' && !s.ruin && ENERGY_COL[s.energy] && glowRoles.includes(B_ROLE.WIN)) pal[B_ROLE.WIN] = ENERGY_COL[s.energy]; // 夜の窓の明かりは、エネルギーの道の色
    if (!s.fly && !s.swim) castShadow(b, vm, s.img, x, s.top + (s.lift || 0), L, s.flip, !!s.lift, s.fade ?? 1);
    blit(b, s.img, pal, x, s.top, s.flip, L, !s.ruin, s.wy, wcol, s.fade ?? 1, s.wk);
    if (s.fx) townFx(b, s, x, t, L, info); // 胞子・泡（town.js）
    s.sx = x;
    if (s.lid && (s.fade ?? 1) > 0.5) hits.push(s);
    if (glowRoles.length && info.lights.length < 50) collectGlow(s, x, glowRoles, L, info);
  }
  markFocus(b, t);
  if (debugThings.onFrame) debugThings.onFrame(list, t);
}
function vehicles(list, g, v, t, M) {
  vehiclesOf(v.civs).forEach((q, i) => {
    const j = hashString(q.seed) % 997, f = Math.floor(t * 4 + j) % 4, key = `vh:${q.seed}:${q.kind}:${f}`, img = memo(key, () => squareV(drawVehicle(q.kind, q.seed, { material: q.mat, energy: q.en, hue: q.hue }, f)));
    const sky = q.kind === 'balloon' || q.kind === 'airship', wet = q.kind === 'boat' || q.kind === 'sub';
    const id = `vh:${q.seed}`, prev = walkers.get(id);
    let z = prev && prev.zk != null ? prev.zk : sky ? 0.35 + ((j * 0.13) % 0.3) : 0.45 + ((j * 0.37) % 0.4), sp = null, m = 0; // 生き物と同じく、前の奥行きを先に
    for (const dz of sky ? [0] : [0, 0.08, -0.08, 0.16, -0.16, 0.24]) {
      const z2 = Math.min(1, Math.max(0.3, z + dz)), m2 = Math.max(10, Math.round(V_W * scaleAt(z2) * 1.4));
      const s2 = sky ? [0, g.W - m2] : walkSpan(g, rowOf(g, z2), wet ? [K.WATER] : [K.GROUND], null, m2);
      if (s2 && s2[1] - s2[0] >= m2 * 2) { z = z2; sp = s2; m = m2; break; }
    }
    if (!sp) return;
    const dtz = prev ? Math.min(0.25, Math.max(0, t - prev.t)) : 0;
    reborn(prev, t);
    const lo = sp[0], hi = Math.max(lo + 1, sp[1] - m), edge = edgeOf(g, sky ? [0, g.W - 1] : sp, M, m, 1, sky), rows = () => (sky ? [] : runs(g, rowOf(g, z), wet ? [K.WATER] : [K.GROUND]));
    const w = walk(id, j, lo, hi, (sky ? 4 : 7) * scaleAt(z), t, 0, edge); // 乗り物も、つづく側は窓の外へ出ていき、また入ってくる
    if (w.born == null) w.born = t - lastSeen > 5 ? t - 9 : enter(w, id, g, rows(), m * 2, edge, lo, hi, t, sky) ? t - 9 : t;
    if (w.away != null) { if (t < w.away) { w.zk = z; w.last = []; return; } enter(w, id, g, rows(), m * 2, edge, lo, hi, t, sky); }
    w.zk = z; w.zs = w.zs == null ? z : w.zs + (z - w.zs) * Math.min(1, dtz * 1.5);
    if (!sky) z = w.zs;
    const ground = rowOf(g, z);
    const y0 = sky ? Math.round(g.HZ - (0.25 + ((j * 0.29) % 0.35)) * g.H * 0.5) : ground, sink = wet ? Math.round((m * (V_H - V_WATER[q.kind])) / V_W) : 0;
    const it = { wid: id, y: ground - 0.2, kind: 'cr', img: sized(key, img, m, [ROLE.GLOW]), gx: Math.round(w.x), top: y0 - m + 1 + sink, z, flip: !w.dir, fly: sky, swim: wet, wy: wet ? y0 - 1 : Infinity, fade: Math.min(1, (t - w.born) / 1.2) };
    w.f = it.fade; list.push(it); w.last = [it];
  });
}
function collectGlow(s, x0, roles, L, info) {
  const px = s.img.pixels, n = px.length, pal = s.img.palette, step = Math.max(1, Math.round(n / (s.kind === 'bd' ? 16 : 12)));
  for (let y = 0; y < n; y += step) for (let x = 0; x < n; x += step) {
    const v = px[y][s.flip ? n - 1 - x : x];
    if (!roles.includes(v) || v === ROLE.EYE) continue;
    const c = pal[v], a = (s.kind === 'bd' ? 0.28 * (L.night + L.twi * 0.5) : 0.2 + 0.25 * L.night) * (s.fade ?? 1), r = Math.max(1.5, (s.kind === 'bd' ? 4 : 3) * scaleAt(s.z));
    if (info.lights.length < 50) info.lights.push([x0 + x, s.top + y, `${c[0]},${c[1]},${c[2]}`, r, a]);
  }
}
