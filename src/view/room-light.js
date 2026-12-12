// 部屋の明かり：窓の外の光と連動する（12/8 しょーくん「ガラスから外を見ている感じに」）
// 昼：外の光が部屋に入る（壁が明るく・窓のまわりに光がにじむ・床に日だまり。日だまりは太陽の反対がわへ、低い太陽ほど手前へのびる）
// 夕方：光が暖色に・屋内灯がつきはじめる。夜とくもりの日：屋内灯がつく（光の帯・壁と床の暖かい光）。夜は窓から月あかりが少し
// 宇宙の窓（惑星の前・宇宙へ）：屋内灯がついた夜の部屋
// ドット絵の層は低い解像度の画面に色を重ねるだけ（毎こま・軽い）。なめらかな光は、明かりが変わった時だけ描きなおす
import { glowAt, pillars, ROOM } from './room.js';
import { mix } from './pixels.js';

const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const NIGHT = [10, 12, 30]; // 屋内灯だけの部屋が寄る色
const q = (x, n) => Math.round(x * n) / n;

// 外の光 → 部屋の明かり
//   lamp 屋内灯（0 消えている〜1 ついている）・dark 部屋を暗い色へ・lite 部屋を外の光の色へ（liteC）
//   spill 窓のまわりのにじみ（spillC）・sun 床の日だまり { x 0〜1, len 0〜1, a, c }・moon 床の月あかり
export function roomLight(info, inSpace) {
  if (inSpace || !info || !info.L) {
    return finish({ lamp: 1, dark: 0.16, lite: 0, liteC: [0, 0, 0], spill: 0, spillC: [0, 0, 0], sun: null, moon: null });
  }
  const L = info.L, s = info.L.sea ? { x: null, mx: null } : info.sun, over = L.over || 0; // 海の底（12/9 夜）：床に日だまりも月あかりもない・部屋は青み
  const b = L.day * (1 - over * 0.5); // 外の明るさ（くもりは半分）
  const lamp = 1 - ss(0.3, 0.85, b);
  const sky = mix(L.zen, L.hor, 0.65), twi = L.twi || 0;
  // 12/12：部屋の色は 外の空の色を もう少し（緑の空の昼は 緑がかった部屋・金色の朝は 金色の部屋）。夕方は 地平の色（夕焼け）を足す
  const liteC = mix(mix(sky, [255, 246, 228], 0.45), L.hor, Math.min(0.5, twi * 0.6));
  const spillC = mix(L.hor, [255, 236, 200], 0.35 - 0.15 * twi);
  let sun = null, moon = null;
  if (s.x != null && s.elev > 0) {
    const a = ss(0, 0.25, s.elev) * (1 - over * 0.85) * L.day;
    const k = L.key.map((c) => Math.min(1, c));
    if (a > 0.02) sun = { x: 0.5 - (s.x - 0.5) * 0.7, len: 0.35 + 0.65 * (1 - ss(0.1, 0.9, s.elev)), a, c: [255 * k[0], 244 * k[1], 222 * k[2]].map(Math.round) };
  }
  if (s.mx != null && L.night > 0.3) {
    const e = Math.sin(Math.PI * s.mx), a = L.night * ss(0, 0.3, e) * (1 - over * 0.9) * 0.5;
    if (a > 0.02) moon = { x: 0.5 - (s.mx - 0.5) * 0.7, len: 0.5 + 0.5 * (1 - e), a, c: [176, 196, 255] };
  }
  return finish({ lamp, dark: 0.2 * (1 - b) * (1 - 0.3 * twi), lite: 0.26 * b + 0.12 * twi * (1 - over), liteC, spill: 0.6 * b + 0.3 * twi, spillC, sun, moon });
}
function finish(r) {
  // tint：ドット絵の色の重ね方が変わった時だけ、まえの層を塗りなおす。key：なめらかな光を描きなおす目安
  r.tint = [q(r.dark, 40), q(r.lite, 40), ...r.liteC.map((c) => q(c, 0.1))].join();
  const sp = (o) => (o ? [q(o.x, 40), q(o.len, 20), q(o.a, 20), ...o.c.map((c) => q(c, 0.05))].join() : '-');
  r.key = [q(r.lamp, 24), q(r.spill, 24), ...r.spillC.map((c) => q(c, 0.05)), sp(r.sun), sp(r.moon)].join('|');
  return r;
}

// ドット絵の層に重ねる色（ctx の今の合成のしかたで、画面ぜんたいに）
export function tintRoom(ctx, w, h, r) {
  if (r.dark > 0.004) { ctx.fillStyle = `rgba(${NIGHT},${r.dark})`; ctx.fillRect(0, 0, w, h); }
  if (r.lite > 0.004) { ctx.fillStyle = `rgba(${r.liteC},${r.lite})`; ctx.fillRect(0, 0, w, h); }
}

// 屋内灯の層（ドット絵・すきとおった所は描かない）：光の帯の点いた色と、床にうつる光の柱。lamp の強さで重ねる
export function drawRoomLamp(b, L) {
  const { W, H, top, lowTop, floorTop, segs, LEDGE } = L, C = ROOM, d = b.d;
  const put = (x, y, c, a) => {
    if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
    const i = (y * b.W + x) * 4, a0 = d[i + 3] / 255, a1 = Math.min(1, a), out = a1 + a0 * (1 - a1);
    for (let k = 0; k < 3; k++) d[i + k] = Math.round((c[k] * a1 + d[i + k] * a0 * (1 - a1)) / out);
    d[i + 3] = Math.round(out * 255);
  };
  for (const y of [top - LEDGE + 2, lowTop + 2]) {
    for (const [a, c] of segs) {
      for (let x = a; x < c; x++) { put(x, y, x === a || x === c - 1 ? C.stripE : C.strip, 1); put(x, y + 1, C.stripE, 1); }
    }
  }
  const fh = H - floorTop, warm = [C.stripE[0], Math.round(C.stripE[1] * 0.92), Math.round(C.stripE[2] * 0.8)];
  for (const [cx, w] of pillars(L)) {
    const len = Math.min(fh - 2, 46);
    for (let i = 2; i < len; i++) {
      const a = 0.5 * (1 - i / len) ** 1.6, y = floorTop + i;
      for (let x = cx - w; x <= cx + w; x++) {
        if (Math.abs(x - cx) > w - 2 && (x + y) & 1) continue;
        const edge = Math.abs(x - cx) / (w + 1);
        put(x, y, warm, a * (1 - edge * edge));
      }
    }
  }
}

// なめらかな光（'lighter' で足す）：窓のまわりのにじみ・壁の明るさ・床の日だまりと月あかり・床にうつる窓
export function drawRoomDay(ctx, L, r) {
  const { W, H, win, floorTop } = L, fh = H - floorTop;
  if (r.spill > 0.01) {
    const c = r.spillC.join(), cx = (win.x0 + win.x1) / 2, cy = (win.y0 + win.y1) / 2;
    glowAt(ctx, cx, cy, win.w * 0.62 + 16, win.h * 0.56 + 14, c, 0.42 * r.spill); // 窓わくと、まわりの壁
    glowAt(ctx, cx, win.y1 + 10, win.w * 0.7, 18, c, 0.3 * r.spill); // 下の壁（窓の光が落ちる）
    glowAt(ctx, cx, floorTop + 2, win.w * 0.55, Math.min(fh, 30), c, 0.22 * r.spill); // つやのある床にうつる窓
  }
  for (const p of [r.sun, r.moon]) if (p) patch(ctx, L, p);
}
// 床の光だまり：窓の形が床に落ちた台形（奥が細く、手前が広い）。x は奥のはしのまんなか
function patch(ctx, L, p) {
  const { W, H, win, floorTop } = L, fh = H - floorTop;
  const len = Math.max(8, fh * p.len), x0 = W * p.x, w0 = win.w * 0.36, w1 = win.w * 0.6;
  const lean = (p.x - 0.5) * W * 0.5; // 手前ほど外へかたむく
  ctx.save();
  const g = ctx.createLinearGradient(0, floorTop, 0, floorTop + len);
  g.addColorStop(0, `rgba(${p.c},${0.1 * p.a})`); g.addColorStop(0.55, `rgba(${p.c},${0.06 * p.a})`); g.addColorStop(1, `rgba(${p.c},0)`);
  ctx.fillStyle = g;
  for (let i = 0; i < 4; i++) { // ふちをぼかす：少しずつ広い台形を薄く重ねる
    const e = i * 5;
    ctx.beginPath();
    ctx.moveTo(x0 - w0 / 2 - e, floorTop); ctx.lineTo(x0 + w0 / 2 + e, floorTop);
    ctx.lineTo(x0 + lean + w1 / 2 + e * 1.6, floorTop + len); ctx.lineTo(x0 + lean - w1 / 2 - e * 1.6, floorTop + len);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  glowAt(ctx, x0 + lean * 0.4, floorTop + len * 0.3, w1 * 0.7, len * 0.45, p.c.join(), 0.16 * p.a);
}
