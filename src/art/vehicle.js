// 町の乗り物（24×16・コードのドット絵）：観測の窓から見える、町の人が使う乗り物。右向き・光は左上
// 種類（車・舟・潜水艇・気球・飛行船・はう車）× 素材（体の色と模様）× エネルギー（目に見える小さな印）
// いちばん下の行が地面・水面に触れる所（舟は下4行・潜水艇は V_WATER から下が水の中）
import { makeRng } from '../core/rng.js';
import { ROLE } from './palette.js';
import { get, put, rect, ellipse, line, poly, finish, hsl } from './raster.js';

export const V_W = 24, V_H = 16;
export const VEHICLE_KINDS = ['cart', 'boat', 'sub', 'balloon', 'airship', 'crawler'];
export const VEHICLE_MATERIALS = ['stone', 'shell', 'fungus', 'crystal', 'wood', 'metal', 'bone', 'silk', 'glass', 'clay', 'coral'];
export const VEHICLE_ENERGIES = ['fire', 'electric', 'bio', 'crystal', 'geo', 'sun', 'tide', 'muscle'];
// 足す色の役わり（8 以降）。GLOW（6）は光る所＝夜も暗くしない
export const V_ROLE = { TEX: 8, TEX_L: 9, DARK: 10, FRAME: 11, FRAME_L: 12, SMOKE: 13, STEAM: 14, CLOTH: 15, PANEL: 16, BEAST: 17, VEIN: 18 };
// 水にうかぶ物：この行から下が水の中（舟は下4行。潜水艇は船体＝塔と潜望鏡だけ水の上）
export const V_WATER = { boat: 12, sub: 8 };

const { MAIN: M, ACCENT: A, GLOW: GL, EYE: EY } = ROLE;
const { TEX, TEX_L, DARK, FRAME, FRAME_L, SMOKE, STEAM, CLOTH, PANEL, BEAST, VEIN } = V_ROLE;
const BOT = V_H - 2; // 形のいちばん下の行（その下の1行は輪郭＝地面に触れる）
const LIVING = new Set(['fungus', 'shell', 'bone', 'silk', 'coral']); // 生き物っぽい素材（はう車は足）

const grid = () => Array.from({ length: V_W }, () => new Array(V_W).fill(0)); // finish は正方形を作るので 24×24 に描いて上の16行を使う
const topAt = (g, x) => { for (let y = 0; y < V_H; y++) if (get(g, x, y)) return y; return V_H; };
const topOf = (g, x0, x1) => { let t = V_H; for (let x = x0; x <= x1; x++) t = Math.min(t, topAt(g, x)); return t; };
const inner = (g, x, y) => get(g, x, y) === M && get(g, x - 1, y) && get(g, x + 1, y) && get(g, x, y - 1) && get(g, x, y + 1);
const dab = (g, x, y, v) => { if (inner(g, x, y)) put(g, x, y, v); }; // 体の内がわにだけ模様（ふちの明暗は残す）
const dabLine = (g, x0, y0, x1, y1, v) => {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) dab(g, Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), v);
};
const mixHue = (a, b, t) => a + ((((b - a) % 360) + 540) % 360 - 180) * t;

// ---- 素材：屋根の形（車・はう車・舟の小屋）と表面の模様 ----
// x0〜x1 の上の面（行 y）に素材の形をのせる
function roof(g, mat, x0, x1, y, r) {
  const cx = (x0 + x1) / 2, hw = (x1 - x0) / 2, up = (yy) => yy <= y, k = r.int(0, 1);
  if (mat === 'fungus') ellipse(g, cx, y, hw + 1.5, 2.6, M, (xx, yy) => yy <= y); // 丸いかさ（少しはみ出す）
  else if (mat === 'glass' || mat === 'silk') ellipse(g, cx, y, hw, 2.4, M, up); // 丸い屋根（ガラスの泡・まゆ）
  else if (mat === 'clay') { ellipse(g, cx, y, hw - 0.5, 1.8, M, up); put(g, Math.round(cx), y - 2, M); } // つぼのふた
  else if (mat === 'shell') { ellipse(g, x0 + 1.5, y - 0.5, 2, 2, M); ellipse(g, cx + 1, y, hw - 1, 1.4, M, up); } // うしろに巻き貝のこぶ
  else if (mat === 'crystal') poly(g, [[x0, y], [x0 + 2 + k, y - 2], [x1 - 1, y - 1], [x1, y]], M); // ななめに切った面
  else if (mat === 'stone') { for (let x = x0; x <= x1; x += 3) rect(g, x, y - 1, Math.min(x + 1, x1), y, M); line(g, x0, y, x1, y, M); } // 城のようなぎざぎざ
  else if (mat === 'bone') { line(g, x0, y, x1, y, M); for (let x = x0 + 1; x <= x1 - 1; x += 2) put(g, x, y - 1, M); } // 背骨のとげ
  else if (mat === 'coral') { line(g, x0, y, x1, y, M); for (const x of [x0 + 1, x1 - 1 - k]) line(g, x, y, x + (x > cx ? 1 : -1), y - 2, M); } // ぽこぽこの枝
  else if (mat === 'metal') { line(g, x0, y, x1, y, M); ellipse(g, cx, y, 1.5, 1.4, M, up); } // ふちと丸いハッチ
  else poly(g, [[x0 - 1, y], [x1 + 1, y], [x1 - 1, y - 1], [x0 + 1, y - 1]], M); // 木：低い屋根
}

// 表面の模様（box の中の体の内がわ）
function texture(g, mat, b, r) {
  const { x0, y0, x1, y1 } = b, mid = Math.round((y0 + y1) / 2) + 1, cx = Math.round((x0 + x1) / 2);
  const each = (f) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) f(x, y); };
  if (mat === 'stone') each((x, y) => { if (y % 3 === 1 || (x + Math.floor(y / 3) * 2) % 4 === 0) dab(g, x, y, TEX); }); // 積んだ石
  else if (mat === 'wood') { each((x, y) => { if (y % 2 === 1) dab(g, x, y, TEX); }); for (let k = 0; k < 3; k++) { const y = 2 * r.int(1, 6); dab(g, r.int(x0 + 2, x1 - 2), y, TEX); } } // 板と継ぎ目
  else if (mat === 'metal') each((x, y) => { if (y === mid) dab(g, x, y, TEX); else if (y === mid - 2 && x % 3 === 0) dab(g, x, y, TEX_L); }); // 継ぎ目とびょう
  else if (mat === 'clay') { each((x, y) => { if (y === mid + ((x >> 1) % 2)) dab(g, x, y, TEX); }); for (let k = 0; k < 3; k++) dab(g, r.int(x0, x1), r.int(y0, mid - 1), TEX_L); } // 焼き物の波の帯
  else if (mat === 'shell') { for (let x = x0 - 2; x <= x1 + 8; x += 3) dabLine(g, x0 - 4, y1 + 3, x, y0 - 2, TEX); } // 扇のすじ
  else if (mat === 'fungus') { for (let k = r.int(5, 7); k > 0; k--) { const x = r.int(x0, x1), y = r.int(y0, mid); dab(g, x, y, TEX_L); dab(g, x + 1, y, TEX_L); } } // 水玉
  else if (mat === 'crystal') { each((x, y) => { const d = (((x - x0) - (y - y0) * 1.5) % 6 + 6) % 6; if (d < 0.8) dab(g, x, y, TEX_L); else if (d >= 3 && d < 3.8) dab(g, x, y, TEX); }); dab(g, cx, mid - 1, GL); dab(g, cx + 3, mid, GL); } // 面と光る芯
  else if (mat === 'bone') each((x, y) => { if (y > y0 && y < y1 && x % 2 === 0) dab(g, x, y, TEX); }); // あばら
  else if (mat === 'silk') each((x, y) => { if ((x + y) % 4 === 0 || (x - y + 40) % 7 === 0) dab(g, x, y, TEX); }); // 巻いた糸
  else if (mat === 'glass') { for (let x = x0; x <= x1; x += 5) dabLine(g, x, y1, x + 4, y0, TEX_L); each((x, y) => { if (x > cx && (x + y) % 5 === 0) dab(g, x, y, TEX); }); } // 光のすじ・映りこみ
  else if (mat === 'coral') { const o = r.int(0, 6); each((x, y) => { const q = (x * 3 + y * 5 + o) % 7; if (q === 0) dab(g, x, y, TEX); else if (q === 4 && (x + y) % 2) dab(g, x, y, TEX_L); }); } // 小さな穴
}

// ---- 部品 ----
function wheel(g, cx, cy, frame) { // 5×5 の車輪：タイヤ・円盤・回るスポーク（右へ進む＝時計回り）
  ellipse(g, cx, cy, 2.3, 2.3, DARK);
  rect(g, cx - 1, cy - 1, cx + 1, cy + 1, FRAME);
  put(g, cx, cy, FRAME_L);
  const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][frame & 3];
  put(g, cx + dx, cy + dy, FRAME_L);
}
function window2(g, x, y) { rect(g, x, y, x + 1, y + 1, DARK); put(g, x, y, TEX_L); } // 2×2 の窓（左上に光）

// ---- 種類ごとの体：返り値は印を付ける場所 ----
// box 光の線・血管の範囲・mast 上の印の x・chim 煙突の x・vents 噴き出し口の x・rear 水車 [x, y, 半径]・eye 目・lights 窓・oar かい [支点 x, y, 先 x, y]・pull 引く物をつなぐ所
function cart(g, r, o, frame) {
  const pull = o.energy === 'muscle', a = r.int(0, 1), b = r.int(0, 1), c = r.int(0, 1);
  const x0 = pull ? 1 : 2 + a, x1 = pull ? 13 : 20 + b, yt = 8;
  rect(g, x0, yt, x1, 11, M); // 荷台
  const cx0 = x1 - 5 - c, cx1 = x1 - 1; // 前の小屋
  rect(g, cx0, yt - 3, cx1, yt - 1, M);
  put(g, cx1, yt - 3, 0); // 前の角を落とす（向きが分かる）
  roof(g, o.material, cx0, cx1, yt - 4, r);
  texture(g, o.material, { x0, y0: 1, x1, y1: 11 }, r);
  for (let x = x0 + 1; x < x1; x++) dab(g, x, 10, A); // 町の色の帯
  window2(g, cx1 - 3, yt - 3);
  const w0 = x0 + 3, w1 = x1 - 3;
  wheel(g, w0, 12, frame); wheel(g, w1, 12, frame);
  if (w1 - w0 > 11) wheel(g, Math.round((w0 + w1) / 2), 12, frame);
  return { box: { x0, y0: yt, x1: cx0 - 1, y1: 11 }, mast: x0 + 4, chim: x0 + 2, vents: [x0 + 1, x0 + 5], rear: [x0, 9, 3], eye: [cx1 - 2, yt - 3], lights: [[cx1 - 3, yt - 3]], pull: [x1, 9] };
}

function boat(g, r, o) {
  const a = r.int(0, 1), b = r.int(0, 1), x0 = 2 + (o.energy === 'tide' || o.energy === 'muscle' ? 3 : 0), x1 = 20 + a, deck = 9;
  poly(g, [[x0, deck - 1], [x1 + 1, deck - 2], [x1 - 2, deck + 3], [x1 - 5, BOT], [x0 + 3, BOT], [x0, deck + 2]], M); // 船体（へさきが上がる）
  const cx0 = x0 + 2 + b, cx1 = cx0 + 4; // 小屋はうしろ寄り
  rect(g, cx0, deck - 3, cx1, deck - 1, M);
  roof(g, o.material, cx0, cx1, deck - 4, r);
  texture(g, o.material, { x0, y0: 1, x1: x1 + 1, y1: BOT }, r);
  for (let x = x0; x <= x1; x++) { dab(g, x, V_WATER.boat - 1, A); for (let y = V_WATER.boat + 1; y <= BOT; y++) dab(g, x, y, TEX); } // 水面の上の帯・水の中は濃い色（水の色がかかっても形が分かる）
  window2(g, cx0 + 2, deck - 3);
  return { box: { x0: cx1 + 1, y0: deck - 1, x1, y1: V_WATER.boat - 1 }, mast: cx1 + 4, chim: cx1 + 3, rear: [x0 - 1, 11, 3], eye: [x1 - 1, deck - 1], lights: [[cx0 + 2, deck - 3]], oar: [x0 + 2, deck - 1, x0 - 4, 12] };
}

function sub(g, r, o) {
  const pull = o.energy === 'muscle', a = r.int(0, 1), x0 = o.energy === 'tide' ? 6 : 4, x1 = pull ? 15 : 21, cy = 10.5;
  ellipse(g, (x0 + x1) / 2, cy, (x1 - x0) / 2, 3.6, M); // 船体
  poly(g, [[x0 + 1, 9], [x0 + 1, 12], [x0 - 2, 11.5], [x0 - 2, 9.5]], M); // うしろのしぼり
  if (o.energy !== 'tide') { rect(g, x0 - 3, 8, x0 - 2, 13, FRAME); put(g, x0 - 3, 10, FRAME_L); put(g, x0 - 3, 11, FRAME_L); } // かじ
  const tx = Math.round((x0 + x1) / 2) + a;
  rect(g, tx, 5, tx + 3, 8, M); // 塔
  texture(g, o.material, { x0: x0 - 2, y0: 5, x1, y1: BOT }, r);
  line(g, tx + 3, 5, tx + 3, 2, FRAME); put(g, tx + 4, 2, FRAME_L); // 潜望鏡
  const lights = [];
  for (let x = x0 + 3; x < x1 - 2; x += 4) { window2(g, x, 10); lights.push([x, 10]); }
  return { box: { x0, y0: 8, x1, y1: 13 }, mast: x0 + 3, chim: x0 + 2, rear: [x0 - 1, 10, 3], eye: [x1 - 2, 9], lights, pull: [x1, 10] };
}

function balloon(g, r, o) {
  const a = r.int(0, 1), cx = o.energy === 'muscle' ? 7 + a : 10 + a, rx = 5 + r.int(0, 1) * 0.5;
  ellipse(g, cx, 4.8, rx, 4, M, (x, y) => y <= 7); // 丸い袋
  poly(g, [[cx - rx + 1.5, 7], [cx + rx - 1.5, 7], [cx + 1, 9], [cx - 1, 9]], M); // 口へしぼる
  for (let y = 2; y <= 8; y++) { // 袋の縫い目（たての2本の弧）
    const hw = Math.sqrt(Math.max(0, 1 - ((y - 4.8) / 4) ** 2)) * rx * (y > 6 ? 0.8 : 1);
    for (const k of [-1, 1]) dab(g, Math.round(cx + k * hw * 0.5), y, TEX);
  }
  texture(g, o.material, { x0: cx - rx, y0: 1, x1: cx + rx, y1: 9 }, r);
  for (let x = cx - rx; x <= cx + rx; x++) dab(g, x, 6, A); // 町の色の帯
  put(g, cx - 1, 10, FRAME); put(g, cx + 1, 10, FRAME); put(g, cx - 2, 11, FRAME); put(g, cx + 2, 11, FRAME); // つな（下へ広がる）
  put(g, cx, 10, DARK); // バーナー
  rect(g, cx - 2, 12, cx + 2, BOT, FRAME); line(g, cx - 2, 13, cx + 2, 13, FRAME_L); // 小さなかご
  return { box: { x0: cx - rx, y0: 1, x1: cx + rx, y1: 8 }, mast: cx, chim: cx, mouth: [cx, 10], rear: [cx - 5, 12, 2], eye: [cx + 3, 4], lights: [[cx - 1, 12]], pull: [cx + 2, 12], bag: { cx, rx } };
}

function airship(g, r, o) {
  const a = r.int(0, 1), x0 = 3, x1 = o.energy === 'muscle' ? 16 : 21, cy = 8.5;
  ellipse(g, (x0 + x1) / 2, cy, (x1 - x0) / 2, 3, M); // 長い船体
  poly(g, [[x0 + 2, cy - 1], [x0 - 1, cy - 4], [x0 - 2, cy - 4], [x0 - 1, cy]], M); // 上のひれ
  poly(g, [[x0 + 2, cy + 1], [x0 - 1, cy + 4], [x0 - 2, cy + 4], [x0 - 1, cy]], M); // 下のひれ
  texture(g, o.material, { x0: x0 - 2, y0: 4, x1, y1: 12 }, r);
  const bx = Math.round((x0 + x1) / 2) + 1 + a;
  for (let x = x1 - 4; x <= x1 - 3; x++) for (let y = 6; y <= 11; y++) dab(g, x, y, A); // 町の色の帯（へさき）
  rect(g, bx - 3, 12, bx + 3, BOT - 1, FRAME); rect(g, bx - 2, BOT, bx + 2, BOT, FRAME); // ゴンドラ
  const lights = [[bx - 2, 12], [bx + 1, 12]];
  for (const [x, y] of lights) window2(g, x, y);
  return { box: { x0, y0: 6, x1, y1: 11 }, mast: bx - 3, chim: x0 + 5, rear: [bx - 7, 10, 3], eye: [x1 - 2, 8], lights, pull: [x1, 8] };
}

function crawler(g, r, o, frame) {
  const pull = o.energy === 'muscle', legs = LIVING.has(o.material) || o.energy === 'bio', a = r.int(0, 1);
  const x0 = pull ? 1 : 2 + a, x1 = pull ? 13 : 20, cy = 8.5, ry = 2.8, mid = Math.round((x0 + x1) / 2);
  ellipse(g, (x0 + x1) / 2, cy, (x1 - x0) / 2, ry, M); // 胴
  ellipse(g, x1 - 1, cy + 0.5, 2.2, 2, M); // 頭（前）
  roof(g, o.material, mid, x1 - 3, 6, r); // 前寄りのこぶ（素材の形）
  texture(g, o.material, { x0, y0: 2, x1: x1 + 1, y1: 11 }, r);
  for (let x = x0 + 2; x <= x1 - 3; x++) dab(g, x, 10, A); // 町の色の帯
  if (legs) { // 足：となりどうしで交互に前後
    const n = pull ? 3 : 4, step = (x1 - x0 - 4) / (n - 1);
    for (let k = 0; k < n; k++) {
      const hx = Math.round(x0 + 2 + k * step), off = [-1, 0, 1, 0][(frame + k * 2) & 3];
      line(g, hx, 11, hx + off, 12, FRAME); line(g, hx + off, 12, hx + off, BOT, FRAME); put(g, hx + off + 1, BOT, FRAME);
    }
  } else { // キャタピラ：くり返しの点が流れる
    rect(g, x0 + 1, 12, x1 - 1, BOT, DARK); rect(g, x0 + 2, 11, x1 - 2, 11, DARK);
    for (let x = x0 + 2; x <= x1 - 2; x++) if ((x + frame) % 3 === 0) put(g, x, 13, FRAME_L);
  }
  return { box: { x0, y0: 6, x1, y1: 11 }, mast: x0 + 5, chim: x0 + 3, rear: [x0 + 1, 9, 3], eye: [x1, 8], lights: [[x1, 9]], pull: [x1 + 1, 9] };
}

const KIND = { cart, boat, sub, balloon, airship, crawler };

// ---- エネルギーの印 ----
function smoke(g, cx, ty, frame, v) { // 煙：上へのぼりながら少し左（うしろ）へ流れる。新しい玉が下から生まれる
  for (let k = 0; k < 3; k++) {
    const t = k + frame / 4, x = cx - 0.3 - t * 0.9, y = ty - 1.3 - t * 1.4, rr = 0.7 + t * 0.26;
    if (y - rr < 0.3 || x - rr < 1) break;
    ellipse(g, x, y, rr, rr, v);
  }
}

function fire(g, s, o, frame) {
  if (o.kind === 'balloon') { // バーナーの火
    const [mx, my] = s.mouth;
    put(g, mx, my + 1, GL); put(g, mx - 1, my + 1, frame & 1 ? A : GL); put(g, mx + 1, my + 1, frame & 1 ? GL : A); put(g, mx, my, frame % 2 ? GL : A);
    for (let x = mx - 4; x <= mx + 4; x++) for (const y of [7, 8]) if ((x + y + frame) % 2 === 0) dab(g, x, y, A); // 袋の下が火で赤く照らされる
    return;
  }
  const x = s.chim, t = topOf(g, x, x + 1), h = Math.max(1, Math.min(3, t - 6));
  rect(g, x, t - h, x + 1, t - 1, FRAME); // 煙突
  smoke(g, x + 1, t - h - 1, frame, SMOKE);
  put(g, x - 1, t - h - 1, DARK); put(g, x + 2, t - h - 1, DARK); // 口のふち・中で火がゆれる
  put(g, x, t - h - 1, frame & 1 ? GL : A); put(g, x + 1, t - h - 1, frame & 1 ? A : GL);
}

function electric(g, s, o, frame) {
  for (const [x, y] of s.lights) { rect(g, x, y, x + 1, y + 1, GL); put(g, x, y, frame === 3 ? TEX_L : GL); } // 窓が光る
  const b = s.box, y = Math.round((b.y0 + b.y1) / 2);
  for (let x = b.x0; x <= b.x1; x++) if (inner(g, x, y)) put(g, x, y, (x + frame) % 3 === 0 ? GL : DARK); // 光が流れる線
  if (o.kind !== 'balloon') { const x = s.mast + 1, t = topAt(g, x); line(g, x, t - 1, x, Math.max(2, t - 3), FRAME); put(g, x, Math.max(1, t - 4), GL); } // アンテナ
}

function bio(g, s, o, frame) {
  const b = s.box, cx = Math.round((b.x0 + b.x1) / 2), cy = Math.round((b.y0 + b.y1) / 2);
  for (const [dx, dy] of [[-6, -2], [-5, 2], [5, -2], [4, 3], [-1, -3], [1, 3]]) dabLine(g, cx, cy, cx + dx, cy + dy, VEIN);
  const pulse = frame === 1 || frame === 2 ? GL : VEIN; // 脈うつ
  dab(g, cx, cy, pulse); dab(g, cx + 1, cy, pulse); dab(g, cx, cy + 1, pulse);
  const [ex, ey] = s.eye; // 目：前を見る。4こま目でまばたき
  if (frame === 3) { put(g, ex - 1, ey + 1, DARK); put(g, ex, ey + 1, DARK); put(g, ex - 1, ey, TEX); put(g, ex, ey, TEX); }
  else { put(g, ex - 1, ey, EY); put(g, ex, ey, EY); put(g, ex - 1, ey + 1, EY); put(g, ex, ey + 1, DARK); }
}

function crystal(g, s, o, frame) {
  const bob = [0, 1, 1, 0][frame];
  if (o.kind === 'balloon') { // 袋の中に浮かぶ大きな結晶（上下にゆれる）
    const { cx } = s.bag, y0 = 2 + bob;
    for (const [dx, dy] of [[0, 0], [-1, 1], [0, 1], [1, 1], [-1, 2], [0, 2], [1, 2], [-1, 3], [0, 3], [1, 3], [0, 4]]) { const x = cx + dx, y = y0 + dy; if (get(g, x, y)) put(g, x, y, dx === 0 && dy > 0 && dy < 4 ? GL : dx < 0 ? TEX_L : TEX); }
    return;
  }
  const x = s.mast, t = topOf(g, x - 1, x + 1);
  rect(g, x - 1, t - 1, x + 1, t - 1, FRAME); put(g, x - 1, t - 2, FRAME); put(g, x + 1, t - 2, FRAME); // 受け台
  const sb = t - 3 - bob, h = Math.min(5, sb); // 浮いた結晶（上下にゆれる）
  poly(g, [[x, sb - h + 1], [x + 1, sb - 2], [x, sb], [x - 1, sb - 2]], TEX_L);
  line(g, x, sb - h + 2, x, sb - 1, GL);
  put(g, x + 1, sb - 2, TEX);
}

function geo(g, s, o, frame) {
  if (o.kind === 'balloon') { // 湯気で浮く：口から湯気・かごの横の噴き出し口
    const [mx, my] = s.mouth; put(g, mx, my + 1, GL); put(g, mx - 1, my + 1, STEAM); put(g, mx + 1, my + 1, STEAM); put(g, mx, my, frame & 1 ? STEAM : A);
    const vx = mx - 5; line(g, vx + 1, my + 2, vx, my + 2, FRAME); put(g, vx, my + 1, GL);
    ellipse(g, vx - (frame & 1), my - 0.6 - (frame & 1) * 0.5, 0.9 + (frame & 1) * 0.3, 0.9 + (frame & 1) * 0.3, STEAM);
    return;
  }
  for (const [k, x] of (s.vents ?? [s.mast - 2, s.mast + 2]).entries()) { // 2本の噴き出し口と湯気（2こまずつ交互に噴く）
    const t = topOf(g, x, x);
    put(g, x, t - 1, FRAME); put(g, x, t - 2, GL);
    if (frame >> 1 !== k) continue;
    const rr = 0.9 + (frame & 1) * 0.3;
    ellipse(g, x, Math.max(1 + rr, t - 3.5 - (frame & 1) * 0.6), rr, rr, STEAM);
  }
}

function sun(g, s, o, frame) {
  if (o.kind === 'balloon') { // 袋の上の板
    const { cx, rx } = s.bag;
    for (let y = 2; y <= 4; y++) for (let x = cx - rx + 1; x <= cx + 1; x++) if (inner(g, x, y)) put(g, x, y, y === 3 && (x - cx - frame * 2 + 40) % 8 === 0 ? GL : x % 3 === 0 ? DARK : PANEL);
    return;
  }
  if (o.kind === 'boat' || o.kind === 'cart') { // 帆
    const m = s.mast, t = topOf(g, m, m), top = 2, w = Math.min(6, m - 2), belly = frame === 1 || frame === 2 ? 1 : 0;
    line(g, m, t - 1, m, top, FRAME);
    poly(g, [[m - 1, top + 1], [m - 1, t - 2], [m - 1 - w - belly, t - 2]], CLOTH);
    for (let y = top + 3; y < t - 2; y += 2) line(g, m - 1, y, m - 1 - w, y, A, 1, CLOTH);
    put(g, m - 1, top, A); put(g, m - 2, top + (frame & 1), A); // 旗（うしろへなびく）
    return;
  }
  const x = s.mast, t = topOf(g, x - 3, x + 2); // 板（光をあつめる）
  put(g, x, t - 1, FRAME);
  rect(g, x - 3, t - 3, x + 2, t - 2, PANEL);
  for (let xx = x - 2; xx <= x + 2; xx += 2) put(g, xx, t - 2, DARK);
  put(g, x - 3 + ((frame * 2) % 6), t - 3, GL);
}

function tide(g, s, o, frame) { // 水車：円盤・3本の軸・ふちの6枚の羽根（4こまで1枚ぶん回る）
  const [x, cy, rad] = s.rear, cx = Math.max(x, rad + 2); // 羽根が左の外わくで切れない
  ellipse(g, cx, cy, rad, rad, DARK);
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3 + (frame * Math.PI) / 12, c = Math.cos(a), sn = Math.sin(a);
    if (k % 2 === 0) line(g, cx, cy, Math.round(cx + c * (rad - 0.5)), Math.round(cy + sn * (rad - 0.5)), FRAME_L);
    put(g, Math.round(cx + c * (rad + 1)), Math.round(cy + sn * (rad + 1)), FRAME);
  }
  put(g, cx, cy, FRAME);
}

function muscle(g, s, o, frame) {
  const [px, py] = s.pull ?? [0, 0];
  if (o.kind === 'cart' || o.kind === 'crawler') { // 引く獣（4本足）と引き棒
    const x = px + 1;
    line(g, px, py, x + 1, py, FRAME);
    ellipse(g, x + 3, 10, 3, 1.6, BEAST);
    line(g, x + 5, 9, x + 6, 7, BEAST, 2); rect(g, x + 6, 6, x + 8, 7, BEAST); put(g, x + 7, 6, DARK); // 首と頭
    for (const [k, lx] of [[0, x + 1], [1, x + 5]]) { const off = [-1, 0, 1, 0][(frame + k * 2) & 3]; line(g, lx, 11, lx + off, BOT, BEAST); }
    return;
  }
  if (o.kind === 'balloon' || o.kind === 'airship') { // 鳥が綱で引く
    const bx = V_W - 5, by = o.kind === 'balloon' ? 10 : 7;
    line(g, px, py, bx - 2, by + 1, FRAME);
    rect(g, bx - 1, by, bx + 1, by + 1, BEAST); put(g, bx + 2, by, BEAST); put(g, bx + 2, by - 1, DARK); put(g, bx + 3, by - 1, A); // 体・頭（目）・くちばし
    const wy = [-3, -1, 2, -1][frame], wx = wy > 0 ? 0 : -1;
    line(g, bx, by, bx + wx, by + wy, BEAST); put(g, bx + wx - 1, by + wy, BEAST); // はばたく羽
    return;
  }
  if (o.kind === 'sub') { // 大きな魚が綱で引く
    const fx = px + 5, fy = 10, tail = [-1, 0, 1, 0][frame];
    line(g, px, py, fx - 2, fy, FRAME);
    ellipse(g, fx + 1.5, fy, 2.5, 1.6, BEAST); put(g, fx + 3, fy - 1, DARK);
    line(g, fx - 2, fy - 1 + tail, fx - 2, fy + 1 + tail, BEAST); put(g, fx - 1, fy, BEAST); // しっぽ
    return;
  }
  const [ox, oy, ex0, ey0] = s.oar, ey = Math.min(BOT, ey0 + [-1, 0, 1, 0][frame]), ex = ex0 + [0, 0, 1, 0][frame]; // かい（舟）：こぐたびに角度が変わる
  line(g, ox, oy, ex, ey, FRAME);
  line(g, ex, ey, ex - 1, ey, FRAME_L); put(g, ex - 1, ey - 1, FRAME_L);
  put(g, ox, oy, FRAME_L);
}

const ENERGY = { fire, electric, bio, crystal, geo, sun, tide, muscle };

// ---- 色 ----
// h：素材の色相（なし＝町の色）・mix：町の色へ寄せる割合
const MAT = {
  stone: { s: 12, l: 54 }, shell: { h: 30, mix: 0.5, s: 38, l: 70 }, fungus: { s: 52, l: 54 }, crystal: { s: 50, l: 70 },
  wood: { h: 30, mix: 0.2, s: 42, l: 44 }, metal: { s: 9, l: 56 }, bone: { h: 44, mix: 0.12, s: 26, l: 80 }, silk: { s: 30, l: 80 },
  glass: { s: 45, l: 74 }, clay: { h: 18, mix: 0.3, s: 48, l: 50 }, coral: { s: 62, l: 62 },
};
const GLOWS = { fire: [38, 95, 62], electric: [190, 95, 72], bio: [140, 80, 64], geo: [22, 95, 58], sun: [50, 95, 68], tide: [190, 70, 72], muscle: [45, 60, 72] };

function palette(o, r) {
  const m = MAT[o.material], hue = o.hue;
  const h = m.h == null ? hue : mixHue(m.h, hue, m.mix), s = m.s, l = m.l + r.int(-3, 3);
  const pal = [];
  pal[ROLE.NONE] = null;
  pal[ROLE.OUTLINE] = hsl(h, Math.min(45, s + 10), 12);
  pal[ROLE.SHADOW] = hsl(h + 6, s, l - 16);
  pal[M] = hsl(h, s, l);
  pal[ROLE.LIGHT] = hsl(h - 6, s, Math.min(94, l + 14));
  pal[A] = hsl(hue + (m.h == null && s > 40 ? 150 : 0), 70, 52); // 町の色（体がもう町の色なら反対の色）
  pal[GL] = hsl(...(GLOWS[o.energy] ?? [hue + 160, 85, 76]));
  pal[EY] = [245, 245, 235];
  pal[TEX] = hsl(h + 4, s, l - 11);
  pal[TEX_L] = hsl(h - 4, s * 0.8, Math.min(96, l + 20));
  pal[DARK] = hsl(hue, 18, 19);
  const hard = ['metal', 'glass', 'crystal', 'stone'].includes(o.material);
  pal[FRAME] = hard ? hsl(hue, 10, 36) : hsl(mixHue(28, hue, 0.15), 36, 34);
  pal[FRAME_L] = hard ? hsl(hue, 10, 62) : hsl(mixHue(32, hue, 0.15), 40, 56);
  pal[SMOKE] = hsl(hue, 6, 60);
  pal[STEAM] = [232, 238, 242];
  pal[CLOTH] = hsl(hue, 30, 88);
  pal[PANEL] = hsl(222, 50, 32);
  pal[BEAST] = hsl(mixHue(28, hue, 0.15), 32, 42);
  pal[VEIN] = hsl(mixHue(345, hue, 0.3), 55, 40);
  return pal;
}

// kind：VEHICLE_KINDS。opts：{ material, energy, hue 0〜359 }。frame 0〜3（車輪・足・水車・煙・光の小さな動き）
// 同じ kind・seed・opts・frame なら同じ絵。返り値の pixels は V_H 行 × V_W 列の役わり
export function drawVehicle(kind, seed, opts = {}, frame = 0) {
  const k = KIND[kind] ? kind : 'cart';
  const o = { kind: k, material: MAT[opts.material] ? opts.material : 'wood', energy: ENERGY[opts.energy] ? opts.energy : 'muscle', hue: ((Math.round(opts.hue ?? 30) % 360) + 360) % 360 };
  const f = ((Math.round(frame) % 4) + 4) % 4, g = grid();
  const s = KIND[k](g, makeRng('vehicle', k, seed, o.material), o, f);
  ENERGY[o.energy](g, s, o, f);
  for (let y = 0; y < V_W; y++) for (let x = 0; x < V_W; x++) if (y === 0 || y > BOT || x === 0 || x === V_W - 1) g[y][x] = 0; // 外わくは輪郭だけ
  const pixels = finish(g, 3).slice(0, V_H); // 印と小屋のあいだの3ピクセルまでのすき間は輪郭でうめる
  return { pixels, palette: palette(o, makeRng('vehicle-pal', k, seed, o.material)) };
}
