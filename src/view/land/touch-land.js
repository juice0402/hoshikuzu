// 地面の手ごたえ（12/12 しょーくん「窓の絵を足す」・見た目だけ・しくみの結果は変えない・数字なし）
//   押して数秒のうちに、窓で「あ、効いた」とわかる絵。生き物と建物の下に描く（scene.js が 草のゆれのあと・things の前に呼ぶ）
//   雨＝地面に水たまりと波紋・草が少しのびる（海の底：上から粒がふり、底の草がのびる）
//   広げる＝足あとが まんなかから窓のはしへ・はしから芽が広がる（種が流れるのは touch.js）
//   温める＝雪と岸の氷のふちが とける・花がひらく（海の底：底から あたたかい泡）
//   光は押したボタンの色（touch.js の ACT_COL＝あとから来る しるしの光と同じ色）。同じボタンを続けた時（fatigue）は弱い
//   もう一度押した時は、いまの広がりから続ける（carry：ぱっと消えない）
import { ACT_COL, LIGHTS } from './touch.js';
import { fatigueOf } from './life.js';
import { K } from './terrain.js';
import { hsl } from '../../art/palette.js';

export const LAND_SEC = { rain: 24, spread: 9, warm: 13 };
export const debugLand = { puddles: 0, sprouts: 0, prints: 0, melt: 0, flowers: 0, bubbles: 0 }; // 1こまで描いた数（テスト用）
const ACTS = Object.keys(LAND_SEC);
// 広がり（0〜1）：rise 秒でのびて、おわりの fall 秒で ひく
const SHAPE = { rain: [0.4, 4, 7], spread: [0.2, 4.5, 2.5], warm: [0.4, 4.5, 5] };
export function landActive(fx, now) { if (!fx) return false; for (const k of ACTS) { const a = fx[k] ? now - fx[k] : -1; if (a >= 0 && a < LAND_SEC[k] * 1000) return true; } return false; }
const hash = (i, s) => { const h = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return h - Math.floor(h); };
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v) => { const x = cl(v); return x * x * (3 - 2 * x); };
// なめらかなゆらぎ 0〜1（ふちを角ばらせない・6×3 ドットのます目をつなぐ）
function jit(x, y) {
  const gx = x / 6, gy = y / 3, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0 * 1.7), b = hash(x0 + 1, y0 * 1.7), c = hash(x0, (y0 + 1) * 1.7), d = hash(x0 + 1, (y0 + 1) * 1.7);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
// 押した時刻ごとの広がり（もう一度押した時は、前の広がりから続ける）
const memo = {};
function levelOf(act, t0, age) {
  const [d0, rise, fall] = SHAPE[act], dur = LAND_SEC[act];
  const raw = smooth((age - d0) / rise) * smooth((dur - age) / fall);
  let m = memo[act];
  if (!m || m.t0 !== t0) { m = memo[act] = { t0, carry: m && m.t0 < t0 ? m.last : 0, last: 0 }; }
  if (raw >= m.carry) m.carry = 0;
  m.last = Math.max(raw, m.carry);
  return { lv: m.last, up: Math.max(smooth((age - d0) / rise), m.carry), out: smooth((dur - age) / fall) };
}

// 押した手ごたえ（地面）。fx＝押した時刻（ms）
export function drawTouchLand(b, vm, info, fx, v, now) {
  for (const k in debugLand) debugLand[k] = 0;
  if (!landActive(fx, now) || info.fast || info.shatter > 0) return; // 早回しのこま・くだける時は出さない
  const { W, H, HZ, L } = info, d = b.d;
  const lk = [0, 1, 2].map((q) => Math.min(1.3, L.amb[q] + L.key[q] * 0.6)), lit = (c) => [c[0] * lk[0], c[1] * lk[1], c[2] * lk[2]];
  const put = (x, y, c, a) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return; const o = (y * W + x) * 4; a = Math.min(1, a); d[o] += (c[0] - d[o]) * a; d[o + 1] += (c[1] - d[o + 1]) * a; d[o + 2] += (c[2] - d[o + 2]) * a; };
  const get = (x, y) => { const o = ((y | 0) * W + (x | 0)) * 4; return [d[o], d[o + 1], d[o + 2]]; };
  const kind = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : vm[(y | 0) * W + (x | 0)]);
  const snow = (x, y) => !!(info.snowAt && info.snowAt(x | 0, y | 0));
  const light = (x, y, c, r, a) => { if (a > 0.01 && info.lights.length < LIGHTS) info.lights.push([Math.round(x), Math.round(y), `${c[0]},${c[1]},${c[2]}`, r, a, 1]); };
  const G = info.model?.ground?.grass || [96, 150, 80], grass = lit(info.under && info.model?.sea?.weed ? info.model.sea.weed : G).map((q) => Math.min(255, q * 1.25));
  const h = { W, H, HZ, L, t: info.t, lite: info.lite, under: !!info.under, put, get, kind, snow, light, lit, info, grass };
  for (const act of ACTS) {
    const t0 = fx?.[act];
    if (!t0) continue;
    const age = (now - t0) / 1000;
    if (age < 0 || age > LAND_SEC[act]) continue;
    const e = levelOf(act, t0, age), str = 1 - 0.7 * fatigueOf(v, act);
    if (e.lv < 0.004) continue;
    if (act === 'rain') rainLand(h, e, str, age);
    else if (act === 'spread') spreadLand(h, e, str, age);
    else warmLand(h, e, str, age, vm, b, !!(v.lineages || []).length);
  }
}

// 地面の点をえらぶ（窓の地面の所だけ）：i 番目・s＝系列
function spot(h, i, s, lo = 0.08) {
  const y = Math.round(h.HZ + 3 + (lo + (1 - lo) * hash(i, s + 1)) * (h.H - h.HZ - 4)), x = Math.round(hash(i, s) * (h.W - 2)) + 1;
  return { x, y, z: cl((y - h.HZ) / (h.H - h.HZ)) };
}
// 草がのびる（雨・広げる）：足もとの色を明るく、少し緑へ（草のゆれ wind.js と同じ考え）
//   12/12：草と地面が同じような色の星（紫の草など）では 見えにくかった → 足もとより はっきり明るく（明るい地面では こく）。
//   dew＝雨の草：先に ときどき しずくの光（雨のボタンの色）
const luma = (c) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;
function sprout(h, x, y, z, g, a, leaf = false, dew = null) {
  if (g <= 0) return;
  const base = h.get(x, y), gr = h.grass, lb = luma(base);
  let c = [0, 1, 2].map((q) => Math.min(255, base[q] * 0.3 + gr[q] * 0.8 + 8)); // 星の草の色（明るめ）に足もとの色を少し
  if (lb > 190) c = base.map((q) => q * 0.62); // 明るい地面：こい草
  else { const dl = luma(c) - lb; if (dl < 44) c = c.map((q) => Math.min(255, q + 44 - dl)); } // 足もとより はっきり明るく
  const hm = Math.max(1, Math.round((1 + 4 * z) * g));
  debugLand.sprouts++;
  for (let k = 1; k <= hm; k++) h.put(x, y - k, k === hm ? c.map((q) => Math.min(255, q * 1.12)) : c, a);
  if (leaf && hm >= 2) { h.put(x - 1, y - hm + 1, c, a * 0.8); if (z > 0.5) h.put(x + 1, y - hm, c, a * 0.7); }
  if (dew && hm >= 2) h.put(x, y - hm - 1, dew, a * 0.75);
}

// ---- 雨：水たまり（空がうつる）と波紋・草が少しのびる。海の底：上から粒がふり、底の草がのびる ----
function rainLand(h, e, str, age) {
  const { W, H, HZ, L, t, put, get, kind, snow, light, lit, info } = h, C = ACT_COL.rain;
  const n = Math.round((h.lite ? 7 : 14) * (0.5 + 0.5 * str)), m = Math.round((h.lite ? 12 : 30) * (0.5 + 0.5 * str));
  // 草（水たまりより先に・足もとの色を読む）
  const dew = lit(C.map((q) => q * 0.5 + 255 * 0.5));
  for (let i = 0; i < m; i++) {
    const p = spot(h, i, 40, 0.15);
    if (kind(p.x, p.y) !== K.GROUND || snow(p.x, p.y)) continue;
    sprout(h, p.x, p.y, p.z, smooth((e.up - 0.25 - hash(i, 43) * 0.35) / 0.4), 0.9 * e.out * str, hash(i, 44) > 0.5, hash(i, 45) > 0.55 ? dew : null);
  }
  if (h.under) { // 海の底：上から 光る粒が ゆっくりふる（雨の色）
    const c = lit([200, 226, 255]);
    for (let i = 0; i < (h.lite ? 18 : 40); i++) {
      const sp = 5 + hash(i, 46) * 6, y = (hash(i, 47) * H + t * sp) % H, x = hash(i, 48) * W + Math.sin(t * 0.7 + i) * 2;
      if (kind(x, y) === K.GROUND) continue;
      put(x, y, c, 0.8 * e.lv * str); if (i % 3 === 0) put(x, y - 1, c, 0.4 * e.lv * str);
      if (i % 6 === 0) light(x, y, C, 2, 0.25 * e.lv * str);
    }
    return;
  }
  const refl = lit([...(L.hor || [150, 170, 200])].map((q) => q * 0.8 + 26)), hi = refl.map((q) => Math.min(255, q * 1.2 + 40)), rain = info.wx?.rain || 0;
  for (let i = 0; i < n; i++) {
    const p = spot(h, i, 30, 0.14), hw = (2.5 + 7 * p.z) * (0.8 + 0.5 * hash(i, 33)), g = smooth((e.up - hash(i, 35) * 0.45) / 0.4), w = Math.round(hw * g);
    if (w < 1) continue;
    // だ円：奥は1行・手前ほど行がふえる（行ごとの半分のはば）
    const R = p.z < 0.3 ? [w] : p.z < 0.7 ? [w, w - 1] : [w - 1, w, w - 2], full = p.z < 0.3 ? [hw] : p.z < 0.7 ? [hw, hw] : [hw, hw, hw];
    if (full.some((f, r) => kind(p.x - f - 1, p.y + r) !== K.GROUND || kind(p.x + f + 1, p.y + r) !== K.GROUND || kind(p.x, p.y + r) !== K.GROUND)) continue;
    const a = 0.9 * e.out * (0.6 + 0.4 * str);
    debugLand.puddles++;
    R.forEach((ww, r) => {
      if (ww < 0) return;
      const y = p.y + r, dk = 1 - 0.1 * r; // 下の行ほど暗い（空がうつるのは奥の方）
      put(p.x - ww - 1, y, get(p.x - ww - 1, y).map((v) => v * 0.8), a * 0.6); put(p.x + ww + 1, y, get(p.x + ww + 1, y).map((v) => v * 0.8), a * 0.6); // ぬれた土のふち
      for (let x = -ww; x <= ww; x++) { const q = get(p.x + x, y), c = [0, 1, 2].map((j) => (q[j] * 0.42 * 0.5 + refl[j] * 0.5) * dk); put(p.x + x, y, c, a * (Math.abs(x) === ww ? 0.75 : 1)); }
    });
    for (let x = -R[0] + 1; x <= R[0] - 1; x++) put(p.x + x, p.y - 1, get(p.x + x, p.y - 1).map((v) => v * 0.86), a * 0.5); // 奥のふち
    for (let x = -R[0] + 1; x < R[0]; x++) put(p.x + x, p.y, refl.map((v) => Math.min(255, v * 1.12 + 10)), a * 0.5); // 奥の行に空がうつる
    put(p.x - R[0] + 1, p.y, hi, a * 0.9); if (w > 2) put(p.x - R[0] + 2, p.y, hi, a * 0.6); // 光は左上
    // 波紋（雨のふっている間）：だ円の輪が広がる
    if (rain > 0.08) for (let j = 0; j < (R.length > 1 ? 2 : 1); j++) {
      const P = 0.8 + hash(i, 36 + j) * 0.5, cyc = t / P + hash(i, 37 + j), u = cyc % 1, cx = p.x + Math.round((hash(i, 38 + Math.floor(cyc) * 7 + j) - 0.5) * w), rr = u * (w * 0.8 + 1), cy = p.y + (R.length > 2 ? 1 : 0), ra = a * (1 - u) * 0.95 * Math.min(1, rain * 1.5);
      put(cx - rr, cy, hi, ra); put(cx + rr, cy, hi, ra);
      if (R.length > 1 && rr > 1.5) { put(cx - rr * 0.6, cy + (R.length > 2 ? 1 : 1), hi, ra * 0.7); put(cx + rr * 0.6, cy + 1, hi, ra * 0.7); if (R.length > 2) { put(cx - rr * 0.6, cy - 1, hi, ra * 0.7); put(cx + rr * 0.6, cy - 1, hi, ra * 0.7); } }
    }
    if (i % 2 === 0) light(p.x, p.y, C, 2 + 2 * p.z, 0.26 * g * e.out * str * (0.4 + 0.6 * cl(1 - age / 10)));
  }
}

// ---- 広げる：足あとが まんなかから窓のはしへ・はしから 緑が広がって芽が出る ----
function spreadLand(h, e, str, age) {
  const { W, H, HZ, put, get, kind, snow, light, lit, grass } = h, C = ACT_COL.spread, a0 = e.out * (0.6 + 0.4 * str), seed = lit(C);
  // はしから緑：前線 D がはしから まんなかへ（ふちはゆらぐ・前線は明るい）
  const D = smooth((e.up - 0.15) / 0.8) * W * 0.36;
  if (D > 0.5) for (let y = HZ + 2; y < H; y++) {
    const z = cl((y - HZ) / (H - HZ)), xs = Math.ceil(D * 1.3) + 2;
    for (let k = 0; k < xs; k++) for (const side of [-1, 1]) {
      const x = side < 0 ? k : W - 1 - k, lim = D * (0.75 + 0.5 * jit(x * 0.7, y * 1.3 + side * 40));
      if (k > lim || kind(x, y) !== K.GROUND || snow(x, y)) continue;
      const f = cl((lim - k) / 3), front = lim - k < 2.2 && e.up < 0.97;
      if (front) { if (hash(x * 1.3 + Math.floor(h.t * 6), y) < 0.55) put(x, y, seed, a0 * 0.85); continue; } // 前線：種のきらめき
      put(x, y, grass, a0 * (0.3 + 0.12 * z) * f); // うしろは 星の草の色で明るく
    }
  }
  const n = Math.round((h.lite ? 16 : 36) * (0.5 + 0.5 * str));
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, ed = hash(i, 51) * W * 0.36, x = Math.round(side < 0 ? ed : W - 1 - ed), y = Math.round(HZ + 3 + (0.1 + 0.9 * hash(i, 52)) * (H - HZ - 4)), z = cl((y - HZ) / (H - HZ));
    if (D <= ed || kind(x, y) !== K.GROUND) continue;
    const g = cl((D - ed) / 7);
    if (snow(x, y)) { put(x, y, seed, a0 * 0.8 * (1 - g * 0.5)); continue; } // 雪の上は種だけ
    sprout(h, x, y, z, g, 0.95 * a0, true);
    if (g < 1) put(x, y - 1, seed, 0.9 * a0 * (1 - g)); // 落ちた種が芽を出す
  }
  if (D > 1 && e.up < 0.97) for (let k = 0; k < (h.lite ? 4 : 8); k++) { const side = k % 2 ? 1 : -1, y = HZ + 4 + hash(k, 55) * (H - HZ - 6); light(side < 0 ? D : W - 1 - D, y, C, 3, 0.35 * a0); }
  // 足あと：2本（まんなかから 左のはしへ・右のはしへ）
  for (const dir of [-1, 1]) {
    const y0 = HZ + (H - HZ) * (0.42 + 0.22 * hash(dir, 61)), x0 = W / 2 + dir * (3 + hash(dir, 62) * 6), len = W / 2 + 2, sl = (hash(dir, 63) - 0.5) * 0.18;
    let head = null;
    for (let s = 0, j = 0; s < len; j++) {
      const x = x0 + dir * s, y = y0 + s * sl + Math.sin(s * 0.09 + dir) * 2, z = cl((y - HZ) / (H - HZ)), step = 2.5 + 2.5 * z;
      s += step;
      if (e.up * 1.12 < s / len) break;
      const fy = Math.round(y) + (j % 2), fx = Math.round(x);
      if (kind(fx, fy) !== K.GROUND) continue;
      const q = get(fx, fy), sn = snow(fx, fy), c = sn ? [q[0] * 0.62, q[1] * 0.68, q[2] * 0.82] : q.map((v) => v * 0.5);
      put(fx, fy, c, a0); if (z > 0.35) put(fx + dir, fy, c, a0 * 0.7);
      if (j % 4 === 1) put(fx, fy - 1, seed, a0 * 0.6); // 足あとに こぼれた種
      head = [fx, fy]; debugLand.prints++;
    }
    if (head && e.up < 0.98) { put(head[0] + dir, head[1] - 1, seed, 0.8 * a0); light(head[0], head[1] - 1, C, 2.5, 0.4 * a0); }
  }
}

// ---- 温める：雪と岸の氷のふちが とける・花がひらく（海の底：底から あたたかい泡）----
let MB = null, MS = null, MT = null;
function warmLand(h, e, str, age, vm, b, life) {
  const { W, H, HZ, t, put, get, kind, snow, light, lit } = h, C = ACT_COL.warm, a0 = e.out * (0.6 + 0.4 * str);
  if (!h.under) meltEdges(h, vm, b, e.lv * (0.6 + 0.4 * str));
  else for (let i = 0; i < (h.lite ? 7 : 14); i++) { // 海の底：底から あたたかい泡がのぼる
    const p = spot(h, i, 70, 0.2);
    if (kind(p.x, p.y) !== K.GROUND) continue;
    const sp = 7 + hash(i, 72) * 7, P = 2.4, u = (t / P + hash(i, 73)) % 1, y = p.y - 2 - u * sp * P, x = p.x + Math.sin(t * 3 + i) * 1.2;
    put(x, y, lit([232, 240, 250]), 0.75 * e.lv * (1 - u * 0.6)); debugLand.bubbles++;
    if (i % 3 === 0) light(x, y, C, 1.6, 0.3 * e.lv * (1 - u));
  }
  if (!life) return;
  // 花がひらく（命のいる星）：つぼみ → ひらく。明るさは足もとの光に合わせる
  const n = Math.round((h.lite ? 10 : 22) * (0.5 + 0.5 * str)), HUES = h.under ? [330, 18, 285, 350] : [345, 48, 290, 18, 200];
  for (let i = 0; i < n; i++) {
    const p = spot(h, i, 80, 0.12);
    if (kind(p.x, p.y) !== K.GROUND || snow(p.x, p.y)) continue;
    const g = smooth((e.up - 0.15 - hash(i, 83) * 0.55) / 0.3);
    if (g <= 0) continue;
    const q = get(p.x, p.y), s = cl((q[0] + q[1] + q[2]) / 270, 0.22, 1.05), sc = (c) => c.map((v) => Math.min(255, v * s));
    const pet = sc(hsl(HUES[Math.floor(hash(i, 84) * HUES.length)], 62, 58)), mid = sc(hsl(48, 74, 56)), stem = [Math.min(255, q[0] * 1.1 + 4), Math.min(255, q[1] * 1.28 + 12), q[2]];
    const tall = p.z > 0.35 ? 2 : 1, y = p.y - tall;
    debugLand.flowers++;
    for (let k = 1; k < tall; k++) put(p.x, p.y - k, stem, a0);
    if (g < 0.5 || p.z < 0.3) { put(p.x, y, pet, a0 * (g < 0.5 ? 0.7 : 1)); continue; } // つぼみ・遠くの花は1つぶ
    put(p.x, y, mid, a0); put(p.x - 1, y, pet, a0); put(p.x + 1, y, pet, a0); put(p.x, y - 1, pet, a0);
    if (p.z > 0.6) put(p.x, y + 1, pet, a0 * 0.8);
    if (i % 3 === 0 && g < 0.98) light(p.x, y, C, 1.8, 0.35 * a0); // ひらいた時に、温めるの色の光
  }
}
// 雪（地面の雪）と岸の氷の ふちから R ドットとける（ゆらぎで角ばらない）。とけた所は となりの地面か水の色・ふちは光る水
function meltEdges(h, vm, b, k) {
  const { W, H, HZ, snow, light, info } = h, d = b.d, y0 = Math.max(1, HZ + 2), n = W * H;
  if (k < 0.02) return;
  const se = info.season || {};
  if (!MB || MB.length !== n) { MB = new Uint8Array(n); MS = new Int32Array(n); MT = new Uint8Array(n); }
  const ice = !(se.dry > 0.02); // 暑さの危機の 干あがった岸（同じ K.ICE）は とかさない
  let any = 0;
  for (let y = y0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, kk = vm[i];
    // MT：1＝地面の雪・2＝岸の氷・3＝地面（雪をとかす元）・4＝水（氷をとかす元）・0＝空や山
    const ty = kk === K.ICE ? (ice ? 2 : 0) : kk === K.GROUND ? (snow(x, y) ? 1 : 3) : kk === K.WATER ? 4 : 0;
    MT[i] = ty; MB[i] = ty === 1 || ty === 2 ? 255 : ty ? 0 : 254; MS[i] = i;
    if (ty === 1 || ty === 2) any++;
  }
  if (!any) return;
  const R = 4.6 * k;
  for (let p = 1; p <= Math.ceil(R * 1.45); p++) {
    for (let y = y0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (MB[i] !== 255) continue;
      const ty = MT[i], ok = (j) => MB[j] === p - 1 && (MT[j] === ty || MT[j] === ty + 2); // 雪は地面から・氷は水から
      const s = x > 0 && ok(i - 1) ? i - 1 : x < W - 1 && ok(i + 1) ? i + 1 : y > y0 && ok(i - W) ? i - W : y < H - 1 && ok(i + W) ? i + W : -1;
      if (s >= 0) { MB[i] = p + 100; MS[i] = MS[s]; } // この回の分（同じ回で2つ進まないように +100）
    }
    for (let i = y0 * W; i < n; i++) if (MB[i] > 100 && MB[i] < 254) MB[i] -= 100;
  }
  let lights = 0;
  for (let y = y0; y < H; y++) {
    const z = cl((y - HZ) / (H - HZ)), rz = R * (0.55 + 0.9 * z);
    for (let x = 0; x < W; x++) {
      const i = y * W + x, p = MB[i];
      if (p === 0 || p >= 254 || !(MT[i] === 1 || MT[i] === 2)) continue;
      const lim = rz * (0.55 + 0.9 * jit(x, y));
      if (p > lim + 1) continue;
      const o = i * 4, so = MS[i] * 4, water = vm[MS[i]] === K.WATER;
      debugLand.melt++;
      if (p > lim) { d[o] *= 0.93; d[o + 1] *= 0.94; d[o + 2] *= 0.97; continue; } // ぬれた雪のふち
      const w = water ? 1 : 0.84, edge = p > lim - 1 ? 0.3 : 0;
      d[o] = Math.min(255, d[so] * w + (255 - d[so] * w) * edge * 0.6); d[o + 1] = Math.min(255, d[so + 1] * w + (255 - d[so + 1] * w) * edge * 0.6); d[o + 2] = Math.min(255, d[so + 2] * (w + 0.04) + (255 - d[so + 2]) * edge * 0.7);
      if (edge && lights < (h.lite ? 3 : 8) && hash(x, y * 3.1) < 0.025) { light(x, y, ACT_COL.warm, 1.8, 0.32 * k); lights++; }
    }
  }
}
