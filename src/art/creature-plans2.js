// 生き物の体型 その2（ルール版14・12/10 しょーくん「生き物をふやす」）：進化でだけ出る6つ。描き方の約束は creature-plans.js と同じ
//   虫 insect・恐竜の二足 theropod・はねる子 hopper・もぐる子 digger・コウモリ bat・けだま fluff
//   どれも枠の中・1つの島・接地する体型は足もとが GROUND（tests/v14.test.mjs）
import { clamp } from '../core/rng.js';
import { ROLE } from './palette.js';
import { SIZE, GROUND, put, line, ellipse, poly, headStack, fitHorn, rim, cx, lw, limb, humpSide } from './creature-plans.js';

const M = ROLE.MAIN, A = ROLE.ACCENT, L = ROLE.LIGHT, S = ROLE.SHADOW;
const AD = 11; // 奥の差し色（creature.js の C_ROLE.ACC_D・palette は creature.js の partsPalette が足す）
const R = Math.round;
const ph4 = (p) => (((p.ph || 0) % 4) + 4) % 4;
// はねる子：頭が平たい子・水かき（ヒレ）のある子はカエル、ほかはウサギ（名前とホログラムも同じ決め方）
export const frogOf = (dna) => dna.headShape === 'flat' || (dna.finDev ?? 0) >= 0.3;
// 虫：翼が大きいと ちょうちょ
export const butterflyOf = (d) => (d.wing || 0) >= 5;

// ---- 虫：まるい ドームの おなか（下は平ら）・小さな頭・大きな目・2本の触角・見える脚は3本だけ（かわいく・体は小さめ）----
//   甲虫は頭が1段暗く、背に はねの さかいめ。翼が大きいと ちょうちょ（正面・butterfly）。飛ぶこま p.air：脚をたたみ、翼を上下に
// ちょうちょ（正面）：細い体・まるい頭・長い触角・左右に ひらいた翼（前翅は大きく差し色＋明るい もよう・うしろ翅は1段暗く）
//   k：翼の ひらき（1 ひらく 〜 0.2 とじかけ）。飛ぶこまは ひらく・とじるを くりかえす・休む時は ゆっくり
function butterfly(g, dna, d, p) {
  const air = !!p.air, W = d.wing || 5, k = air ? [1, 0.55, 0.2, 0.55][ph4(p)] : [1, 0.85, 1, 0.85][ph4(p)];
  const x = 16, by = air ? 15 : GROUND - 5, span = Math.max(1.5, Math.min(3 + W * 0.9, 12) * k), up = R(2 + W * 0.35), hr = 1.4 + dna.headSize * 0.6;
  for (const s of [-1, 1]) {
    ellipse(g, x + s * (1 + span * 0.45), by + 2.5, Math.max(1, span * 0.42), 2.2, AD); // うしろ翅
    poly(g, [[x + s, by - 2], [x + s * (1 + span), by - 2 - up], [x + s * (1 + span * 0.95), by + 1], [x + s, by + 1]], A); // 前翅
    if (span >= 4) { put(g, x + s * (1 + span * 0.6), by - 1 - R(up * 0.4), L); put(g, x + s * (1 + span * 0.6), by - R(up * 0.4), L); } // もよう
  }
  ellipse(g, x, by, 1.2, 3.5 + dna.bodyH, M); // 細い体
  if (!air) for (const s of [-1, 1]) line(g, x + s, by + 3, x + s * 2, GROUND, S); // 細い脚
  const hy = R(by - 4 - dna.bodyH);
  for (const s of [-1, 1]) { line(g, x + s * 0.5, hy - 1, x + s * 2.5, hy - 5, S); put(g, x + s * 2.5, hy - 5, A); } // 長い触角
  const { o } = fitHorn({ horn: d.horn, crest: 0 }, hr, hr, hy - 3);
  headStack(g, x, hy, hr, hr, o);
  const sprout = [[x - 1, hy - 1, -115], [x + 1, hy - 1, -65], [x - 2, by - 2, -140], [x + 2, by - 2, -40], [x, hy - 1, -90]];
  const an = { side: false, float: air, body: [x, by, 1.5, 3.5], head: [x, hy, hr, hr], legs: 8, horns: o.horn ? 2 : 0, hang: [x, hy + 1, 1], wing: null, tail: null, air, bug: 1 };
  return { eye: [x, hy, 1.4], area: [x - 2, by - 4, x + 2, by + 4], sprout, an };
}
function insect({ g, dna, d, p }) {
  if (butterflyOf(d)) return butterfly(g, dna, d, p);
  const air = !!p.air, W = d.wing || 0;
  const arx = 3.2 + dna.bodyW * 2.2, ary = 3 + dna.bodyH * 1.6, flat = ary * 0.4;
  const leg = 2, ax = 13, ay = R(GROUND - leg - flat) + (air ? -4 : p.bob), bot = R(ay + flat);
  const hr = 1.5 + dna.headSize * 0.9, hx = R(ax + arx + hr * 0.4), hy = Math.min(bot - R(hr) + 1, R(ay));
  if (W && !air) ellipse(g, ax - 1, ay - ary + 0.5, arx * 0.65, 1.2 + W * 0.1, A); // 甲虫の うすい うしろ翅
  if (W && air) { const k = [1, 0.3, -0.6, 0.3][ph4(p)]; ellipse(g, ax - 1, ay - ary + 1 - 2 * k, W * 0.3, Math.max(1, W * 0.3 * Math.abs(k) + 0.5), A); } // 飛ぶ甲虫：うしろ翅を上下に
  ellipse(g, ax, ay, arx, ary, M); // おなか
  for (let y = bot + 1; y <= Math.ceil(ay + ary); y++) for (let x = Math.floor(ax - arx); x <= Math.ceil(ax + arx); x++) put(g, x, y, 0); // 下は平ら
  line(g, R(ax + arx * 0.45), R(ay - ary * 0.85), R(ax + arx * 0.55), bot - 1, S); // 背の はねの さかいめ
  for (let i = 0; i < 3; i++) { // 脚：手前の3本（ひざで まがる・奥は かくれる）。歩くこまで まん中と はしを交互に上げる
    const lx = R(ax - arx * 0.45 + i * arx * 0.5), kx = i ? 1 : -1;
    if (air) { line(g, lx, bot + 1, lx - 1, bot + 2, S); continue; }
    const up = p.step && (i % 2 ? p.step > 0 : p.step < 0);
    line(g, lx, bot, lx + kx, bot + 1, S); line(g, lx + kx, bot + 1, lx + kx, up ? GROUND - 1 : GROUND, S);
  }
  const al = 3; // 触角：先に小さな玉
  for (const [dx, v] of [[-1, S], [0.5, S]]) { const x0 = hx + dx, y0 = hy - R(hr) + 1, x1 = x0 + 1 + (dx > 0 ? 1 : 0); line(g, x0, y0, x1, y0 - al, v); put(g, x1, y0 - al, A); }
  const { o } = fitHorn({ horn: d.horn, crest: d.crest, side: true }, hr, hr, hy - 3);
  headStack(g, hx, hy, hr, hr, o);
  ellipse(g, hx, hy, hr, hr, S); // 甲虫の頭は1段暗く
  const sprout = [rim(ax, ay, arx, ary, -0.3, -115), rim(ax, ay, arx, ary, 0.2, -80), rim(ax, ay, arx, ary, -0.7, -150), rim(ax, ay, arx, ary, 0.6, -60), [hx, hy - R(hr) + 1, -95]];
  const an = { side: true, body: [ax, ay, arx, ary], head: [hx, hy, hr, hr], legs: 8, horns: o.horn ? 1 : 0, hang: [hx, hy + R(hr) - 1, hr * 0.5], wing: null, tail: null, air, bug: 1 };
  return { eye: [hx + 0.5, hy - 0.3, Math.min(hr, 1.5)], area: [ax - arx, ay - ary, hx + hr, bot], sprout, an };
}

// ---- 恐竜の二足：大きな頭・ちいさな腕・太いしっぽで つりあう（横向き・頭は右）。首があると頭が高い ----
function theropod({ g, dna, d, p }) {
  const bm = d.bm || 1, ry = Math.min(R(2.5 + dna.bodyH * 2.5), 5), rx = bm === 1 ? Math.min(4 + dna.bodyW * 3, 7) : Math.min((4 + dna.bodyW * 3) * bm, 8), sw = p.swim || 0; // ルール版19：胴の長さ
  const leg = clamp(d.legLen || 3, 3, 6), cy0 = GROUND - leg - ry + 1, cxx = 13, cy = cy0 + p.bob;
  const hr = 2.4 + dna.headSize * 1.5, hrx = hr * 1.3, hry = hr * 0.85, nk = d.neck || 0;
  const { o, up } = fitHorn({ horn: d.horn, crest: d.crest, side: true }, hrx, hry, cy0 - ry - 3 - nk);
  const po = d.po || 0; // ルール版19：頭の高さ
  const hy = Math.max(Math.min(R(cy0 - ry - 1 - nk - po), cy0 + ry - 2), up + 2) + p.bob, hx = Math.min(R(cxx + rx + hrx * 0.55 + nk * 0.2 + Math.max(0, -po) * 0.5), Math.floor(29.5 - hrx));
  const tl = 4 + R((d.tail || 2) * 0.8), tx0 = R(cxx - rx) + 1, tail = [tx0, cy - 1, cx(tx0 - tl), cy - 1 - R(tl * 0.25) + sw];
  poly(g, [[tx0 + 1, cy - R(ry * 0.6)], [tx0 + 1, cy + R(ry * 0.4)], [tail[2], tail[3]]], M); // しっぽ：太く、先へ細く
  const W = d.wing ? Math.min(d.wing, cy0 - ry - 2) : 0;
  if (W) for (let i = 0; i < W; i++) line(g, cxx, cy - ry + 1, cxx - i, cy - ry + 1 - W + i, A); // 羽毛の翼（背に）
  if (d.fin) poly(g, [[cxx - 3, cy - ry + 1], [cxx + 2, cy - ry + 1], [cxx - 1 - sw, cy - ry - d.fin - 1]], A); // 背の帆
  { const off = -p.step; line(g, cxx - 1, cy + 1, cxx - 1 + off, off > 0 ? GROUND - 1 : GROUND, S, lw(d, 2)); put(g, cxx + 1 + off, off > 0 ? GROUND - 1 : GROUND, S); } // 奥の脚
  ellipse(g, cxx, cy, rx, ry, M);
  humpSide(g, cxx, cy, rx, ry, d.hump, M); // ルール版19
  ellipse(g, cxx + 1, cy + ry * 0.35, 1.8, 2.2, M); // 手前の もも
  { const off = p.step; line(g, cxx + 1, cy + 1, cxx + 1 + off, off > 0 ? GROUND - 1 : GROUND, M, lw(d, 2)); put(g, cxx + 3 + off, off > 0 ? GROUND - 1 : GROUND, M); } // 手前の脚・つま先
  limb(g, cxx + rx - 2, cy - 1, hx - 1, hy + 1, M, d, 3); // 太い首
  headStack(g, hx, hy, hrx, hry, o);
  const my = hy + R(hry * 0.4); line(g, hx - R(hrx * 0.3), my, hx + R(hrx) - 1, my, S); // 大きな口
  const al = 1 + R((d.arm || 0) * 0.35); line(g, cxx + R(rx) - 1, cy + 1, cxx + R(rx) - 1 + al, cy + 1 + al, M); // ちいさな腕
  const sprout = [rim(cxx, cy, rx, ry, -0.4, -120), rim(cxx, cy, rx, ry, 0.1, -95), rim(cxx, cy, rx, ry, -0.75, -150), rim(cxx, cy, rx, ry, 0.5, -75), [hx, hy - R(hry) + 1, -95]];
  const an = { side: true, body: [cxx, cy, rx, ry], head: [hx, hy, hrx, hry], legs: 2, horns: o.horn ? (o.horn >= 3 ? 2 : 1) : 0, hang: [hx, hy + R(hry) - 1, hrx * 0.5],
    wing: W ? ['back', cxx, cy - ry + 1, W] : null, tail };
  return { eye: [hx + R(hrx * 0.2), hy - R(hry * 0.3), 1.6], area: [cxx - rx, cy - ry, cxx + rx, cy + ry], sprout, an };
}

// ---- はねる子：かがんだ体・大きな うしろ脚。カエル（平たい頭・目は上・ひろい口）か ウサギ（まるい頭・長い耳・まるい しっぽ）----
//   はねるこま p.hop：0 すわる・1 かがむ・2 けりだす（体が上がり、うしろ脚が のびる）・3 着地（前脚を出す）。
//   どのこまも足は地面（とぶ高さは窓が決める・critters.js）。泳ぐこまは うしろ脚で水をける
function hopper({ g, dna, d, p }) {
  const frog = frogOf(dna), sw = p.swim || 0, hp = p.swim != null ? (sw ? 2 : 0) : p.hop || 0;
  const rx = frog ? 4.5 + dna.bodyW * 2.5 : 3.5 + dna.bodyW * 2.5, ry = frog ? 2.8 + dna.bodyH * 1.5 : 2.5 + dna.bodyH * 1.8, cxx = 14;
  const cy = GROUND - R(ry) - 1 + (hp === 1 ? 1 : 0) - (hp === 2 ? 2 : 0), bk = cxx - rx * 0.45;
  let head, eye;
  if (!frog) ellipse(g, cxx - rx + 0.5, cy - R(ry * 0.3), 1.3, 1.3, L); // ウサギの まるい しっぽ
  if (hp === 2) { line(g, bk, cy + 1, bk - 3, GROUND, M, 2); line(g, bk - 3, GROUND, bk - 5, GROUND, M); } // けりだす うしろ脚
  else line(g, bk - 1, GROUND, bk + 3 + R(dna.bodyW), GROUND, M); // 地面にそった 長い足
  if (d.tail && !frog) line(g, cxx - rx + 1, cy, cx(cxx - rx - d.tail * 0.4), cy - 1, M);
  ellipse(g, cxx, cy, rx, ry, M);
  if (hp !== 2) { // もも（カエルは大きく・前と上のふちに すじ）
    const tr = frog ? 2.8 : 2.2, ty = cy + ry * 0.35;
    ellipse(g, bk, ty, tr, Math.max(1.8, ry * 0.6), M);
    if (frog) for (let a = -150; a <= -20; a += 12) put(g, bk + Math.cos((a * Math.PI) / 180) * (tr - 0.4), ty + Math.sin((a * Math.PI) / 180) * (Math.max(1.8, ry * 0.6) - 0.4), S);
  }
  const fx = cxx + rx * 0.6;
  line(g, fx, cy + R(ry * 0.4), fx + (hp === 3 ? 1.5 : hp === 2 ? 1 : 0), hp === 2 ? GROUND - 1 : GROUND, M); // 前脚
  if (frog) {
    const hrx = 2.8 + dna.headSize * 1.2, hry = 2 + dna.headSize * 0.5, hx = Math.min(R(cxx + rx * 0.5 + hrx * 0.5), Math.floor(29.5 - hrx)), hy = R(cy - ry * 0.1);
    const { o } = fitHorn({ horn: d.horn, crest: d.crest, side: true }, hrx, hry, hy - 4);
    headStack(g, hx, hy, hrx, hry, o);
    for (const dx of [-0.8, 1.2]) ellipse(g, hx + dx, hy - hry - 0.4, 1.6, 1.5, M); // 目の こぶ（上に2つ・とびだす）
    line(g, R(cxx - rx) + 2, R(cy + ry) - 1, hx + R(hrx) - 2, R(cy + ry) - 1, L); // 明るい おなか
    const my = hy + R(hry * 0.45); line(g, hx - R(hrx * 0.2), my, hx + R(hrx) - 1, my - 1, S); // ひろい口
    head = [hx, hy, hrx, hry, o]; eye = [hx + 0.2, hy - hry - 0.6, 1.2];
  } else {
    const hr = 1.9 + dna.headSize * 1.1, hx = Math.min(R(cxx + rx * 0.7 + hr * 0.5), Math.floor(29.5 - hr)), hy = R(cy - ry * 0.55 - hr * 0.35);
    const el = 3 + R(dna.bodyH * 2 + dna.headSize), bkk = hp === 2 ? 2 : 0; // 耳：長さ・けりだす時は うしろへ
    line(g, hx - 1, hy - hr + 1, hx - 2 - bkk, hy - hr - el + bkk * 0.5, S); // 奥の耳
    line(g, hx, hy - hr + 1, hx - 1 - bkk, hy - hr - el + 1 + bkk * 0.5, M, 2); // 手前の耳
    line(g, hx + 0.5, hy - hr, hx - 0.5 - bkk, hy - hr - el + 2.5 + bkk * 0.5, A); // 耳の内がわ
    const { o } = fitHorn({ horn: d.horn, crest: d.crest, side: true }, hr, hr, hy - 3);
    headStack(g, hx, hy, hr, hr, o);
    head = [hx, hy, hr, hr, o]; eye = [hx + 0.5, hy - 0.3, 1.2];
  }
  const [hx, hy, hrx, hry, o] = head;
  const sprout = [rim(cxx, cy, rx, ry, -0.4, -120), rim(cxx, cy, rx, ry, 0.1, -95), rim(cxx, cy, rx, ry, -0.75, -150), rim(cxx, cy, rx, ry, 0.5, -75), [hx, hy - R(hry) + 1, -95]];
  const an = { side: true, body: [cxx, cy, rx, ry], head: [hx, hy, hrx, hry], legs: 8, horns: o.horn ? 1 : 0, hang: [hx, hy + R(hry) - 1, hrx * 0.5], wing: null, tail: null, frog };
  return { eye, area: [cxx - rx, cy - ry, cxx + rx, cy + ry], sprout, an };
}

// ---- もぐる子（モグラ）：ひくく長い体・とがった鼻・小さな目・大きな前足のつめ（土をかく）・みじかい しっぽ ----
function digger({ g, dna, d, p }) {
  const rx = 4.5 + dna.bodyW * 2.5, ry = 3 + dna.bodyH * 1.5, cxx = 14, cy = GROUND - R(ry) - 1 + p.bob, sw = p.swim || 0;
  line(g, R(cxx - rx) + 1, cy, cx(R(cxx - rx) - 1 - R((d.tail || 0) * 0.4)), cy - 1 + sw, M); // しっぽ
  for (const s of [-1, 1]) { const off = s * p.step, x0 = R(cxx - rx * 0.5) + (s < 0 ? -1 : 0); line(g, x0, cy + 1, x0 - off, off > 0 ? GROUND - 1 : GROUND, s < 0 ? S : M); } // うしろ足
  ellipse(g, cxx, cy, rx, ry, M);
  const hrx = rx * 0.45, hry = ry * 0.85, hx = cxx + rx * 0.55, hy = cy - 0.5;
  const { o } = fitHorn({ horn: d.horn, crest: d.crest, side: true }, hrx, hry, hy - 3);
  headStack(g, hx, hy, hrx, hry, o);
  const nx = Math.min(R(cxx + rx + 2 + dna.headSize * 2), SIZE - 4); // 鼻先（差し色）
  poly(g, [[R(cxx + rx) - 2, cy - R(ry * 0.6)], [R(cxx + rx) - 2, cy + R(ry * 0.4)], [nx, cy]], M); put(g, nx, cy, A); put(g, nx, cy + 1, A);
  const px = R(cxx + rx * 0.45), dig = p.step || 0; // 前足：ひらいた大きな つめ（明るい色）
  poly(g, [[px - 1, cy + 1], [px + 2, cy + 1], [px + 3 + dig, GROUND], [px - 1 + dig, GROUND]], L); for (let i = 0; i < 3; i++) put(g, px + dig + i, GROUND, S); // つめの先
  const sprout = [rim(cxx, cy, rx, ry, -0.4, -120), rim(cxx, cy, rx, ry, 0.1, -95), rim(cxx, cy, rx, ry, -0.75, -150), rim(cxx, cy, rx, ry, 0.5, -75), rim(cxx, cy, rx, ry, -0.1, -90)];
  const an = { side: true, body: [cxx, cy, rx, ry], head: [hx, hy, hrx, hry], legs: 8, horns: o.horn ? 1 : 0, hang: [hx, hy + R(hry) - 1, hrx * 0.5], wing: null, tail: [R(cxx - rx) + 1, cy, cx(R(cxx - rx) - 1), cy - 1 + sw] };
  return { eye: [hx + R(hrx * 0.35), hy - R(hry * 0.4), 1], area: [cxx - rx, cy - ry, cxx + rx, cy + ry], sprout, an };
}

// ---- コウモリ：大きな耳・まくの翼（正面）。休む時は翼で体をつつむ・飛ぶこま p.air で翼を ひろげて上下に ----
function bat({ g, dna, d, p }) {
  const air = !!p.air, W = Math.max(3, d.wing || 0), rx = 2.6 + dna.bodyW * 1.4, ry = 3 + dna.bodyH * 1.6, hr = 2.2 + dna.headSize;
  const by = air ? 16 : GROUND - 1 - R(ry), x = 16;
  if (air) { // ひろげた翼：先は上下に・下のふちは ぎざぎざ・指の骨は1段暗く
    const k = [1, 0.2, -0.8, 0.2][ph4(p)], span = Math.min(5 + W * 0.7, 13 - rx), ty = R(by - 2 - 4 * k);
    for (const s of [-1, 1]) {
      const sx = x + s * (rx - 1), sy = by - R(ry * 0.4), pts = [[sx, sy], [x + s * (rx + span), ty], [x + s * (rx + span * 0.75), ty + 3], [x + s * (rx + span * 0.45), by + 1 - R(k)], [x + s * (rx + span * 0.15), by + 2], [sx, by + R(ry * 0.5)]];
      poly(g, pts, A);
      for (const q of [pts[2], pts[3]]) line(g, sx, sy, q[0], q[1] - 1, AD);
    }
  } else for (const s of [-1, 1]) line(g, x + s, by + R(ry) - 1, x + s, GROUND, S); // 小さな足
  const hy = R(by - ry - hr + 2);
  for (const s of [-1, 1]) { // 大きな耳（内がわは差し色）
    const tip = [x + s * (hr + 1.5), hy - hr - 2.5 - dna.headSize * 1.5];
    poly(g, [[x + s * hr * 0.2, hy - hr + 1], [x + s * (hr * 0.2 + 2.5), hy - hr + 1.5], tip], M);
    line(g, x + s * (hr * 0.2 + 1), hy - hr + 1, tip[0] - s * 0.5, tip[1] + 1.5, A);
  }
  ellipse(g, x, by, rx, ry, M);
  if (!air) for (const s of [-1, 1]) { // たたんだ翼で体をつつむ（歩くこまで少しゆれる）
    const o = p.step === s ? 1 : 0;
    poly(g, [[x + s * (rx - 1), by - R(ry) + 1], [x + s * (rx + 1.5 + o), by - 1], [x + s * (rx + 0.5 + o), GROUND - 1], [x + s * rx * 0.35, GROUND - 1]], A);
  }
  const { o } = fitHorn({ horn: d.horn, crest: d.crest }, hr, hr, hy - 3);
  headStack(g, x, hy, hr, hr, o);
  put(g, x, hy + 1, S); // 口
  const sprout = [[x - 1, hy - hr + 1, -115], [x + 1, hy - hr + 1, -65], rim(x, by, rx, ry, -0.65, -140), rim(x, by, rx, ry, 0.65, -40), [x, hy - hr + 1, -90]];
  const an = { side: false, float: air, body: [x, by, rx, ry], head: [x, hy, hr, hr], legs: 8, horns: o.horn ? 2 : 0, hang: [x, hy + R(hr) - 1, hr * 0.6], wing: null, tail: null, air };
  return { eye: [x, hy, 1.6], area: [x - rx, by - ry, x + rx, by + ry], sprout, an };
}

// ---- けだま：まんまるの毛（ふちは もこもこ・明るい毛のすじ）・大きな目・小さな足。はうこまで ぽよんと つぶれる ----
function fluff({ g, dna, d, p }) {
  const r = Math.min(4.5 + (dna.bodyW + dna.bodyH) * 1.6, 8), sq = p.squash || 0, rx = r + sq * 0.7, ry = r - sq * 0.7, x = 16, cy = GROUND - 1 - ry, sw = p.swim || 0;
  for (const s of [-1, 1]) line(g, x + s * R(rx * 0.4), GROUND - 1, x + s * (R(rx * 0.4) + 1), GROUND, S); // 小さな足
  if (d.wing) { const w = Math.min(d.wing, 5); for (const s of [-1, 1]) for (let i = 0; i < w; i++) line(g, x + s * rx * 0.6, cy - ry * 0.4, x + s * (rx * 0.6 + i + 1), cy - ry * 0.4 - w + i, A); }
  if (d.arm) for (const s of [-1, 1]) line(g, x + s * (rx - 0.5), cy + 1, cx(x + s * (rx + 1 + d.arm * 0.4)), cy + 2 + sw, M);
  const { o } = fitHorn({ horn: d.horn, crest: d.crest }, rx, ry, cy - 3);
  headStack(g, x, cy, rx, ry, o);
  for (let k = 0; k < 16; k++) { const a = ((k * 22.5 - 80) * Math.PI) / 180; ellipse(g, x + Math.cos(a) * (rx - 0.2), cy + Math.sin(a) * (ry - 0.2), 0.9, 0.9, M); } // もこもこの ふち（小さな こぶを たくさん）
  for (const [dx, dy] of [[-0.5, -0.5], [-0.15, -0.7], [-0.65, -0.1]]) line(g, x + dx * rx, cy + dy * ry, x + dx * rx + 1, cy + dy * ry + 1, L); // 明るい毛のすじ（光は左上）
  const sprout = [rim(x, cy, rx, ry, -0.3, -115), rim(x, cy, rx, ry, 0.3, -65), rim(x, cy, rx, ry, 0, -90), rim(x, cy, rx, ry, -0.65, -145), rim(x, cy, rx, ry, 0.65, -35)];
  const e = [x, cy, rx, ry], an = { side: false, body: e, head: e, legs: 8, horns: o.horn ? 2 : 0, hang: [x, cy + R(ry) - 2, rx * 0.4], wing: null, tail: null };
  return { eye: [x, cy - R(ry * 0.1), r * 0.6], area: [x - rx, cy - ry, x + rx, cy + ry], sprout, an };
}

export const PLANS2 = { insect, theropod, hopper, digger, bat, fluff };
