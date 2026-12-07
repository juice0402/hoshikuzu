// 描く道具（大きさを選べる）とラスタ検査（04 の 10）
// 値は色の「役わり」（palette.js の ROLE、8 以降は各ファイルで足す）。0 は透明
import { ROLE } from './palette.js';

export function makeGrid(size) {
  return Array.from({ length: size }, () => new Array(size).fill(0));
}
const inside = (g, x, y) => x >= 0 && y >= 0 && y < g.length && x < g[0].length;
export function get(g, x, y) {
  x = Math.round(x); y = Math.round(y);
  return inside(g, x, y) ? g[y][x] : 0;
}
export function put(g, x, y, v) {
  x = Math.round(x); y = Math.round(y);
  if (inside(g, x, y)) g[y][x] = v;
}
export function rect(g, x0, y0, x1, y1, v) {
  x0 = Math.round(x0); x1 = Math.round(x1); y0 = Math.round(y0); y1 = Math.round(y1);
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) put(g, x, y, v);
}
// clip(x, y) が false の所は描かない（半円など）
export function ellipse(g, cx, cy, rx, ry, v, clip) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / Math.max(rx, 0.5), dy = (y - cy) / Math.max(ry, 0.5);
      if (dx * dx + dy * dy <= 1.0 && (!clip || clip(x, y))) put(g, x, y, v);
    }
}
// だ円のふちだけ（内側 inner〜1 の帯）。only を渡すと、その役わりの上にだけ描く
export function ellipseRing(g, cx, cy, rx, ry, v, clip, inner = 0.72, only) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / Math.max(rx, 0.5), dy = (y - cy) / Math.max(ry, 0.5);
      const d = dx * dx + dy * dy;
      if (d <= 1 && d > inner && (!clip || clip(x, y)) && (only == null || get(g, x, y) === only)) put(g, x, y, v);
    }
}
// 線（w は太さ。正方形の筆で塗る）。only を渡すと、その役わりの上にだけ描く
export function line(g, x0, y0, x1, y1, v, w = 1, only) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  const a = -Math.floor((w - 1) / 2), b = Math.ceil((w - 1) / 2);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps), y = Math.round(y0 + ((y1 - y0) * i) / steps);
    for (let yy = y + a; yy <= y + b; yy++)
      for (let xx = x + a; xx <= x + b; xx++)
        if (only == null || get(g, xx, yy) === only) put(g, xx, yy, v);
  }
}
// 多角形（ピクセルの中心で内外を決め、ふちも線で描く＝細い先も欠けない）
export function poly(g, pts, v) {
  const ys = pts.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= y && y < by) || (by <= y && y < ay)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2)
      for (let x = Math.ceil(xs[i]); x <= Math.floor(xs[i + 1]); x++) put(g, x, y, v);
  }
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    line(g, ax, ay, bx, by, v);
  }
}
// 文字の絵（'#' の所だけ v で描く）
export function stamp(g, rows, x, y, v) {
  rows.forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') put(g, x + i, y + j, v); }));
}
// 範囲の中で from の役わりを to に塗りかえる
export function recolor(g, from, to, x0 = 0, y0 = 0, x1 = g.length - 1, y1 = g.length - 1) {
  for (let y = Math.max(0, y0); y <= Math.min(g.length - 1, y1); y++)
    for (let x = Math.max(0, x0); x <= Math.min(g[0].length - 1, x1); x++) if (g[y][x] === from) g[y][x] = to;
}
// その四角がぜんぶ「描いてある」（許す役わりだけ）なら true＝窓や紋を本体の内側に置けるか
export function fits(g, x0, y0, x1, y1, allowed) {
  for (let y = Math.round(y0); y <= Math.round(y1); y++)
    for (let x = Math.round(x0); x <= Math.round(x1); x++) {
      const v = get(g, x, y);
      if (!v || (allowed && !allowed.includes(v))) return false;
    }
  return true;
}
// その列で y から下へ最初に描いてある行（なければ size）
export function dropTo(g, x, y) {
  for (let yy = Math.max(0, Math.round(y)); yy < g.length; yy++) if (get(g, x, yy)) return yy;
  return g.length;
}

// 形を描いたあと：外に1ピクセルの輪郭・MAIN の左上を明るく・右下を影に（光は左上）
// 輪郭どうしにはさまれた1〜2ピクセルの小さなすき間（細い線のぎざぎざで出る）は輪郭でうめる。
// それより大きい穴はうめない（inspectPixels で見つかる＝形の作りを直す）
export function finish(g, pocket = 2) {
  const H = g.length, W = g[0].length;
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? g[y][x] : 0);
  const out = makeGrid(H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = g[y][x];
      if (v) {
        out[y][x] = v;
        if (v === ROLE.MAIN) {
          if (!at(x, y - 1) || !at(x - 1, y)) out[y][x] = ROLE.LIGHT;
          else if (!at(x, y + 1) || !at(x + 1, y)) out[y][x] = ROLE.SHADOW;
        }
      } else if (at(x + 1, y) || at(x - 1, y) || at(x, y + 1) || at(x, y - 1)) out[y][x] = ROLE.OUTLINE;
    }
  if (pocket > 0) for (const cells of transparentPockets(out)) if (cells.length <= pocket) for (const [x, y] of cells) out[y][x] = ROLE.OUTLINE;
  return out;
}

// 外わくとつながらない透明の塊（穴）を、塊ごとのピクセルの並びで返す
function transparentPockets(p) {
  const H = p.length, W = p[0].length, seen = new Uint8Array(W * H), res = [];
  const flood = (sx, sy) => {
    const st = [[sx, sy]], cells = [];
    seen[sy * W + sx] = 1;
    while (st.length) {
      const [x, y] = st.pop();
      cells.push([x, y]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H || seen[yy * W + xx] || p[yy][xx]) continue;
        seen[yy * W + xx] = 1;
        st.push([xx, yy]);
      }
    }
    return cells;
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if ((x === 0 || y === 0 || x === W - 1 || y === H - 1) && !p[y][x] && !seen[y * W + x]) flood(x, y);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if (!p[y][x] && !seen[y * W + x]) res.push(flood(x, y));
  return res;
}

// 色の道具（palette.js と同じ式。役わり 8 以降の色を作るとき用）
export function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.min(100, Math.max(0, s)) / 100; l = Math.min(100, Math.max(0, l)) / 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

// 検査：島（4方向でつながる塊）の数・透過の穴（外とつながらない透明のすき間）の数・はみ出し
// edge＝外わくの行・列に輪郭以外の色がある数（形が切れている＝はみ出し）
export function inspectPixels(pixels) {
  const H = pixels.length, W = pixels[0]?.length ?? 0;
  let top = -1, bottom = -1, left = -1, right = -1, filled = 0, edge = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = pixels[y][x];
      if (!v) continue;
      filled++;
      if (top < 0) top = y;
      bottom = y;
      if (left < 0 || x < left) left = x;
      if (x > right) right = x;
      if ((x === 0 || y === 0 || x === W - 1 || y === H - 1) && v !== ROLE.OUTLINE) edge++;
    }
  const seen = new Uint8Array(W * H);
  const flood = (sx, sy, solid) => {
    const st = [[sx, sy]];
    seen[sy * W + sx] = 1;
    while (st.length) {
      const [x, y] = st.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H || seen[yy * W + xx]) continue;
        if (!!pixels[yy][xx] !== solid) continue;
        seen[yy * W + xx] = 1;
        st.push([xx, yy]);
      }
    }
  };
  let islands = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if (pixels[y][x] && !seen[y * W + x]) { islands++; flood(x, y, true); }
  // 外わくの透明から塗って、届かない透明が「穴」
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if ((x === 0 || y === 0 || x === W - 1 || y === H - 1) && !pixels[y][x] && !seen[y * W + x]) flood(x, y, false);
  let holes = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if (!pixels[y][x] && !seen[y * W + x]) { holes++; flood(x, y, false); }
  return { ok: filled > 0 && islands === 1 && holes === 0, islands, holes, filled, top, bottom, left, right, edge };
}
