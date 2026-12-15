// コロニーの部屋（ずっと同じ部屋。窓の外だけが 暗い宇宙 → 星屑 → 惑星 → 地上 と変わる）
// 縦の割りつけ：上の壁 約1割・窓 約6割（横いっぱい）・下の壁 約1割・つやのある床（のこり。縦長のスマホほど広い）
// ボタンの行は画面のいちばん下（床）から上へつむ（3つより多くてもよい）
// 描き方は2枚がさね：
//   ドット絵の層（低い解像度・整数倍・にじませない）… drawRoomBack（壁・床・鉢植え）／drawRoomFront（窓わく・光の帯・つる）
//   光の層（なめらか・半分の解像度）… drawRoomGlow（光の帯のにじみ・壁と床にうつる光）／drawRoomShade（まわりをほんのり暗く）
// 動かない層なので、画面の大きさが変わった時に1回だけ描いて、とっておく
import { makeRng } from '../core/rng.js';
import { px, rectFill, mix } from './pixels.js';

export const FRAME = 4; // 窓わくの太さ（ゲームの1ピクセル）

// ---- 割りつけ ----
// 12/14（Codex の報告 art-irai#843 の 3）：ボタンの行の間（下のはしから次の行の下のはしまで CSS px）。押せる高さもこれ（.pb の上に すき間ぶん足す・
// 見える線と文字は rowh のまま）。行が rows こ窓の下におさまる中で 44px まで広げる。せまい画面でも rowh＋gap より小さくしない（となりと重ならない）
export function dockPitch({ space, rowh, gap, rows = 5, max = 44 }) {
  return Math.max(rowh + gap, Math.min(max, Math.floor((space - rowh) / Math.max(1, rows - 1))));
}
// css：画面の大きさ（CSS px）・dpr・safe（上と下の安全な余白 CSS px）・ui（ボタンの行の高さ・すき間 CSS px）
export function roomLayout({ cssW, cssH, dpr, safeTop = 0, safeBottom = 0 }) {
  const cvW = Math.round(cssW * dpr), cvH = Math.round(cssH * dpr);
  let scale = Math.max(1, Math.floor(cvW / 180));
  if (cvH / scale < 300) scale = Math.max(1, Math.floor(cvH / 300)); // 横に広い画面（iPad など）は高さで決める
  const W = Math.ceil(cvW / scale), H = Math.ceil(cvH / scale);
  const ox = Math.floor((cvW - W * scale) / 2), oy = Math.floor((cvH - H * scale) / 2);
  const u = scale / dpr; // ゲームの1ピクセル＝CSS の何 px
  const rowh = Math.round(Math.max(28, 14 * u)), gap = Math.round(Math.max(2, u));
  const ip = Math.max(scale, Math.round(2 * dpr)) / dpr, toastH = 22 * ip;
  const F = FRAME, LEDGE = 6;
  // 上の壁：知らせの札と「宇宙へ」が、ノッチより下におさまる高さ
  const top = Math.max(Math.round(H * 0.1), Math.ceil((safeTop + Math.max(toastH, rowh) + 10) / u) + LEDGE);
  const low = Math.max(Math.round(H * 0.1), 26); // 下の壁
  let winH = Math.min(260, Math.max(150, Math.round(H * 0.6)));
  const floorMin = Math.max(10, Math.round(H * 0.06));
  const over = top + F + winH + F + low + floorMin - H;
  if (over > 0) winH = Math.max(120, winH - over);
  const side = 3;
  const winW = Math.min(W - 2 * (F + side), Math.round(winH * 1.25));
  const x0 = Math.floor((W - winW) / 2), y0 = top + F;
  const win = { x0, y0, x1: x0 + winW, y1: y0 + winH, w: winW, h: winH };
  const lowTop = win.y1 + F, floorTop = lowTop + low;
  // 光の帯（左の短い・まんなかの長い・右の短い）。上下で同じ並び
  const segs = [[0.02, 0.07], [0.29, 0.71], [0.91, 0.98]].map(([a, b]) => [Math.round(W * a), Math.round(W * b)]);
  // ボタンの場所（CSS px）
  const css = (g) => g * u;
  const ledgeTopCss = css(top - LEDGE) + oy / dpr;
  // 12/15 codex-irai #4 の 3：ホログラムの根元（holoB）と年表の光の押せる所（projB）は 画面の下の安全域（ホームバー）より内がわ。安全域がない画面は前と同じ所
  const dockB = Math.round(Math.max(14, safeBottom + 8)), holoB = Math.max(dockB - 12, Math.round(safeBottom) + 2), projB = Math.max(holoB - 10, Math.round(safeBottom));
  return {
    scale, dpr, W, H, ox, oy, u, win, top, low, lowTop, floorTop, segs, LEDGE,
    ui: {
      ip, px: Math.max(1, Math.round(dpr)) / dpr, rowh, gap,
      dockR: Math.round(Math.max(12, 9 * u)),
      dockB, holoB, projB, // 画面のいちばん下（床）から上へ
      cornerT: Math.round(safeTop + Math.max(4, (ledgeTopCss - safeTop - rowh) / 2)),
      toastT: Math.round(safeTop + Math.max(2, (ledgeTopCss - safeTop - toastH) / 2)),
    },
  };
}

// ---- 色（外の光と屋内灯は room-light.js が重ねる）----
export const ROOM = {
  wall: [54, 56, 104], wallHi: [70, 73, 128], wallLo: [44, 45, 86], seam: [32, 33, 66], seamHi: [80, 84, 146],
  ledge: [36, 37, 74], ledgeHi: [66, 69, 122], trough: [24, 24, 50],
  frameO: [20, 20, 42], frameM: [34, 35, 68], frameI: [60, 63, 114], frameS: [14, 14, 32],
  strip: [255, 238, 206], stripE: [255, 170, 96], tubeOff: [138, 142, 172], tubeOffE: [96, 98, 132],
  floorTop: [50, 50, 98], floorLow: [22, 22, 50], base: [28, 28, 58], baseHi: [62, 64, 118],
  leaf: [104, 176, 70], leafHi: [150, 212, 92], leafLo: [62, 120, 56], stem: [52, 96, 50],
  pot: [184, 108, 80], potHi: [214, 140, 104], potLo: [140, 78, 62], potS: [104, 58, 52], soil: [64, 42, 40],
};

// ---- ドット絵の層：うしろ（壁・床・鉢植え）。窓の中は描かない（窓の外の景色を毎こま重ねる）----
export function drawRoomBack(b, L, opts = {}) { // opts.noLeaves：鉢植えの葉を描かない（12/15 降り立つ時に葉だけ ゆらすための下じき）
  const { W, H, top, lowTop, floorTop, LEDGE } = L, C = ROOM;
  // 上の壁のパネル（縦の継ぎ目・ふちに小さな段）
  panels(b, 0, top - LEDGE, W, [0.38, 0.62, 0.875]);
  // 上の出っぱり（光の帯が入る）
  ledge(b, top - LEDGE, W, LEDGE);
  // 窓のまわり（左右の細い壁）
  rectFill(b, 0, top, W, lowTop - top, C.wallLo);
  // 下の出っぱりと下の壁のパネル
  ledge(b, lowTop, W, LEDGE);
  panels(b, lowTop + LEDGE, floorTop - 3, W, [0.26, 0.74]);
  // 幅木
  rectFill(b, 0, floorTop - 3, W, 1, C.baseHi);
  rectFill(b, 0, floorTop - 2, W, 2, C.base);
  // 鉢植え（下の壁の左・床の上）
  drawPot(b, Math.max(5, Math.round(W * 0.05)), floorTop, !opts.noLeaves);
  // つやのある床：奥（上）ほど明るい段・壁の映りこみ・光の帯の映りこみ
  const fh = H - floorTop;
  for (let y = floorTop; y < H; y++) {
    const k = Math.floor(((y - floorTop) / Math.max(1, fh)) * 7) / 7;
    rectFill(b, 0, y, W, 1, mix(C.floorTop, C.floorLow, k));
  }
  rectFill(b, 0, floorTop, W, 1, mix(C.floorTop, C.baseHi, 0.5));
  // 下の壁と鉢植えが床にうつる（上下さかさ・遠いほど薄い）
  const refl = Math.min(fh, floorTop - lowTop);
  for (let i = 1; i < refl; i++) {
    const y = floorTop + i, sy = floorTop - 1 - i, a = 0.34 * (1 - i / refl);
    if (a <= 0.02) break;
    for (let x = 0; x < W; x++) {
      const si = (sy * b.W + x) * 4, di = (y * b.W + x) * 4, d = b.d;
      d[di] += (d[si] - d[di]) * a; d[di + 1] += (d[si + 1] - d[di + 1]) * a; d[di + 2] += (d[si + 2] - d[di + 2]) * a;
    }
  }
  // 光の帯の映りこみ（床の光の柱）は屋内灯の層（room-light.js の drawRoomLamp）
}
// 壁のパネル：y0〜y1 を、はばの割合 cuts で区切る。パネルの上と左は明るく、下と右は暗い
function panels(b, y0, y1, W, cuts) {
  const C = ROOM, xs = [0, ...cuts.map((f) => Math.round(W * f)), W];
  for (let k = 0; k < xs.length - 1; k++) {
    const a = xs[k] + (k ? 1 : 0), e = xs[k + 1] - 1;
    rectFill(b, a, y0, e - a + 1, y1 - y0, C.wall);
    rectFill(b, a, y0, e - a + 1, 1, C.wallHi);
    rectFill(b, a, y1 - 1, e - a + 1, 1, C.wallLo);
    if (k) rectFill(b, a, y0, 1, y1 - y0, C.wallHi);
    if (k < xs.length - 2) { rectFill(b, e, y0, 1, y1 - y0, C.wallLo); rectFill(b, e + 1, y0, 1, y1 - y0, C.seam); }
  }
}
function ledge(b, y, W, h) {
  const C = ROOM;
  rectFill(b, 0, y, W, 1, C.ledgeHi);
  rectFill(b, 0, y + 1, W, h - 2, C.ledge);
  rectFill(b, 0, y + h - 1, W, 1, C.seam);
}
// 光の帯が床にうつる柱：[まんなかの x, 半分のはば]。長い帯は2本
export function pillars(L) {
  const out = [];
  for (const [a, b] of L.segs) {
    const w = b - a;
    if (w > 40) { out.push([Math.round(a + w * 0.22), 5]); out.push([Math.round(b - w * 0.22), 5]); } else out.push([Math.round((a + b) / 2), Math.max(3, Math.round(w / 2))]);
  }
  return out;
}

// 鉢植え：x は左のはし、y は床の高さ（鉢の底）
function drawPot(b, x, y, leaves = true) {
  const C = ROOM;
  const pw = POT_W, ph = POT_H;
  // 鉢（上が広く、下がすこしすぼむ）
  for (let j = 0; j < ph; j++) {
    const inset = j < 3 ? 0 : Math.round(((j - 3) / (ph - 3)) * 2) + 1;
    for (let i = inset; i < pw - inset; i++) {
      const col = j < 3 ? (j === 0 ? C.potHi : i === inset ? C.potHi : C.pot) : i === inset ? C.potHi : i >= pw - inset - 3 ? C.potLo : C.pot;
      px(b, x + i, y - ph + j, col);
    }
  }
  rectFill(b, x + 1, y - ph + 1, pw - 2, 1, C.soil);
  rectFill(b, x + 3, y - 1, pw - 6, 1, C.potS);
  if (leaves) drawPotLeaves(b, x, y);
}
// 12/15 降り立つ：鉢植えの葉の四角（ゆれる所・左右に ゆれの はば SWAY を足す）。x,y は鉢の左のはしと床の高さ
const POT_W = 15, POT_H = 12, SWAY = 4;
export function potLeafBox(L) {
  const x = Math.max(5, Math.round(L.W * 0.05)), y = L.floorTop;
  return { x, y, x0: x - SWAY, y0: y - POT_H - 19, w: POT_W + 2 * SWAY, h: 20 }; // 葉の上から土の上まで
}
// 芽（茎と、左右に大きな葉っぱ）
export function drawPotLeaves(b, x, y) {
  const C = ROOM, ph = POT_H;
  const sx = x + 7, top = y - ph - 19;
  for (let yy = top + 3; yy < y - ph + 1; yy++) { px(b, sx, yy, C.stem); px(b, sx + 1, yy, C.leafLo); }
  leaf(b, sx - 6, y - ph - 8, 6, 5);
  leaf(b, sx + 2, y - ph - 12, 6, 5);
  leaf(b, sx - 6, y - ph - 17, 6, 5);
  leaf(b, sx - 2, top, 5, 4);
}
// 葉っぱ：四角いかたまり。左上が明るく、下のはしが暗い
function leaf(b, x, y, w, h) {
  const C = ROOM;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if ((i === 0 || i === w - 1) && (j === 0 || j === h - 1) && w > 3) continue; // 角を落とす
    px(b, x + i, y + j, j === h - 1 || i === w - 1 ? C.leafLo : (i <= 1 && j <= 1) ? C.leafHi : C.leaf);
  }
}

// ---- ドット絵の層：まえ（窓わく・光の帯・垂れるつる）。すきとおった所は描かない ----
export function drawRoomFront(b, L) {
  const { W, win, top, lowTop, segs, LEDGE } = L, C = ROOM, F = FRAME;
  const { x0, y0, x1, y1 } = win;
  // 窓わく：外がわから 濃い・中・明るい（左上）／影（右下）
  for (let i = 1; i <= F; i++) {
    const c = i === F ? C.frameO : i === 1 ? C.frameS : C.frameM;
    rectFill(b, x0 - i, y0 - i, x1 - x0 + 2 * i, 1, i === 2 ? C.frameI : c);
    rectFill(b, x0 - i, y1 + i - 1, x1 - x0 + 2 * i, 1, c);
    rectFill(b, x0 - i, y0 - i, 1, y1 - y0 + 2 * i, i === 2 ? C.frameI : c);
    rectFill(b, x1 + i - 1, y0 - i, 1, y1 - y0 + 2 * i, c);
  }
  // 光の帯（上と下）：ここは消えている時の管。点いた色は屋内灯の層（room-light.js）で外の明るさに合わせて重ねる
  for (const y of [top - LEDGE + 2, lowTop + 2]) {
    for (const [a, c] of segs) {
      rectFill(b, a, y - 1, c - a, 1, C.trough);
      rectFill(b, a, y, c - a, 1, C.tubeOff);
      rectFill(b, a, y + 1, c - a, 1, C.tubeOffE);
    }
  }
  // 垂れるつる（左上から窓わくにかかる。長いのと短いの）
  vine(b, 'a', Math.max(9, Math.round(W * 0.08)), y0 + Math.round(win.h * 0.17));
  vine(b, 'b', Math.max(20, Math.round(W * 0.15)), top - 2);
}
function vine(b, key, x, y1) {
  const C = ROOM, r = makeRng('room', 'vine', key);
  let side = r.next() < 0.5 ? -1 : 1;
  for (let y = 0; y < y1; y++) {
    const xx = x + Math.round(Math.sin(y * 0.09) * 1.5);
    px(b, xx, y, C.stem);
    if (y > 1 && y % 6 === 0) {
      const w = r.next() < 0.5 ? 5 : 4, h = 4;
      leaf(b, side > 0 ? xx + 1 : xx - w, y - 2, w, h);
      side = -side;
    }
  }
  leaf(b, x - 2, y1 - 1, 4, 4); // さきっぽ
}

// ---- 光の層（なめらか）：ctx はゲームの1ピクセル＝k の大きさに合わせて描く ----
// 光の玉は、色ごとに1回だけ小さな絵（128 ドット）に描いてとっておき、drawImage と globalAlpha で置く
// （12/9：毎回 丸いグラデーションと色の文字を作るのが重かった〈1こまに数十〜150回〉。色の段は同じ・ちがいは 1/255 ほどで見えない）
// kind 0：glowAt の段（1・0.35・0 を 0・0.45・1 に）／kind 1：まん中から外へまっすぐ消える（1 → 0）
const SPR = 128, SPR_MAX = 40, sprites = new Map(), seen = new Map();
function glowSprite(rgb, kind) {
  const key = kind + rgb;
  let c = sprites.get(key);
  if (c) { sprites.delete(key); sprites.set(key, c); return c; } // よく使う色は のこる（消すのは長く使っていない色から）
  // 0.5秒より長く使う色だけ絵にする（部屋に入る光や夕方の色のように 少しずつ変わる色は、もとのグラデーションで＝絵を作っては消すのをふせぐ）
  const now = performance.now(), t0 = seen.get(key);
  if (t0 === undefined) { if (seen.size > 256) seen.clear(); seen.set(key, now); return null; }
  if (now - t0 < 500) return null;
  seen.delete(key);
  c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(SPR, SPR) : typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: SPR, height: SPR }) : null;
  const x = c && c.getContext('2d');
  if (!x) return null;
  const h = SPR / 2, g = x.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, `rgba(${rgb},1)`); if (!kind) g.addColorStop(0.45, `rgba(${rgb},0.35)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, SPR, SPR);
  if (sprites.size >= SPR_MAX) sprites.delete(sprites.keys().next().value); // 色が多い時は古い物から（とっておく数に上限）
  sprites.set(key, c);
  return c;
}
// 絵で置けない時（明るさが 1 をこえる・なめらかにしない ctx）は、もとのグラデーションで
const spriteOk = (ctx, a) => a <= 1 && ctx.imageSmoothingEnabled !== false;
export const glowAt = (ctx, cx, cy, rx, ry, rgb, a) => {
  if (!(a > 0)) return; // 見えない光（'lighter' でも ふつうの重ね方でも 何も変わらない）
  const s = spriteOk(ctx, a) && glowSprite(rgb, 0);
  if (s) {
    const ga = ctx.globalAlpha, w = Math.abs(rx), h = Math.abs(ry);
    ctx.globalAlpha = ga * a; ctx.drawImage(s, cx - w, cy - h, w * 2, h * 2); ctx.globalAlpha = ga;
    return;
  }
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.45, `rgba(${rgb},${a * 0.35})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
};
// 光る点（海の中の光）：まん中 (x+0.5, y+0.5)・半径 2r で a → 0。四角 (x-2r, y-2r, 4r, 4r) で切る（もとの fillRect と同じ所だけ）
export const softDot = (ctx, x, y, r, rgb, a) => {
  if (!(a > 0)) return;
  const R = r * 2, s = R > 0.5 && spriteOk(ctx, a) && glowSprite(rgb, 1);
  if (s) {
    const ga = ctx.globalAlpha, k = (2 * R - 0.5) / (2 * R); // 右と下は 0.5 だけ切れる
    ctx.globalAlpha = ga * a; ctx.drawImage(s, 0, 0, SPR * k, SPR * k, x + 0.5 - R, y + 0.5 - R, 2 * R - 0.5, 2 * R - 0.5); ctx.globalAlpha = ga;
    return;
  }
  const gr = ctx.createRadialGradient(x + 0.5, y + 0.5, 0, x + 0.5, y + 0.5, R); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = gr; ctx.fillRect(x - R, y - R, R * 2, R * 2);
};
// 'lighter' で足す光：光の帯のにじみ・壁にあたる光・床の光の柱
export function drawRoomGlow(ctx, L) {
  const { top, lowTop, floorTop, segs, LEDGE, H } = L;
  const warm = '255,168,96', core = '255,226,186';
  for (const y of [top - LEDGE + 2.5, lowTop + 2.5]) {
    for (const [a, b] of segs) {
      const cx = (a + b) / 2, w = (b - a) / 2;
      glowAt(ctx, cx, y, w + 6, 2.2, core, 0.55);
      glowAt(ctx, cx, y, w + 14, 9, warm, 0.32);
    }
    // 壁がうっすら照らされる
    glowAt(ctx, L.W / 2, y + (y > top ? 10 : -8), L.W * 0.6, 16, warm, 0.1);
  }
  // 床の光の柱（ドット絵の柱の上に、やわらかく）
  const fh = H - floorTop;
  for (const [cx, w] of pillars(L)) glowAt(ctx, cx, floorTop + 4, w + 5, Math.min(fh, 44), warm, 0.22);
}
// ふつうに重ねる影：まわりをほんのり暗く・床の手前を暗く
export function drawRoomShade(ctx, L) {
  const { W, H, win } = L;
  const cx = W / 2, cy = (win.y0 + win.y1) / 2, r = Math.hypot(W, H) * 0.62;
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(1, 1.25);
  const g = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r);
  g.addColorStop(0, 'rgba(8,8,24,0)'); g.addColorStop(0.7, 'rgba(8,8,24,0.22)'); g.addColorStop(1, 'rgba(8,8,24,0.5)');
  ctx.fillStyle = g; ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
  ctx.restore();
}
