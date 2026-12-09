// 海の底のコロニー（12/9 夜・ルール版9・水の星）：colonySpot の under の時、窓の外がまるごと海の中
//   上に水面のゆらめきと光の筋（昼と夜で明るさ）・青いかすみで奥がうすい・海の底の砂と岩と海草・泡・ただよう粒
//   生き物：泳ぐ子は水の中をただよい、ほかの子は底をはう（critters.js）・海の町は深い海のドームを底に（town.js）
//   寒い冬は上が氷でふさがり光が弱い・季節は弱め・雨は水面の波紋・温める/冷やすは水の色と氷
//   地形は terrain.js と同じ形（mask・alb・面の向き・遠さ）で作る＝光の当て方と重ね方（lightLand・composeLand）はそのまま
import { K } from './terrain.js';
import { makeNoise2 } from './noise.js';
import { mix } from '../pixels.js';
import { dither } from '../planet.js';
import { liteLights } from './glow.js';
import { softDot } from '../room.js';

const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hash = (i, s) => { const h = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return h - Math.floor(h); };

// 海の底（scene.js が少しずつ作る・buildLandSteps と同じ形・key も同じ形＝model.key に海の底のしるし under が入っている）
export function* seaFloorSteps(model, W, H) {
  const HZ = Math.round(H * 0.5), n = W * H, S = model.sea;
  const g = { W, H, HZ, blades: [], key: `${model.key}|${W}x${H}`, mask: new Uint8Array(n), alb: new Uint8ClampedArray(n * 3), face: new Float32Array(n), far: new Float32Array(n), edge: new Uint8Array(n), z: new Float32Array(n), emit: [], water: [], cls: null, rank: new Uint8Array(n), sea: true };
  const nf = makeNoise2(`${model.fixed.terrainSeed}:sea`, 3), nr = makeNoise2(`${model.fixed.terrainSeed}:rock`, 4), nw = makeNoise2(`${model.fixed.floraSeed}:weed`, 3);
  const farTop = new Int16Array(W), relief = model.terrain.relief * (S.deep ? 1.3 : 0.8);
  for (let x = 0; x < W; x++) farTop[x] = HZ - 1 - Math.round(H * 0.09 * relief * (0.25 + 0.75 * nf((x / W) * 3.1, 0.4) ** 1.6));
  g.farTop = farTop; g.midTop = farTop;
  const put = (i, c) => { g.alb[i * 3] = c[0]; g.alb[i * 3 + 1] = c[1]; g.alb[i * 3 + 2] = c[2]; };
  const rows = (y0, y1) => { for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (y < farTop[x]) { g.mask[i] = K.SKY; continue; }
    if (y <= HZ + 1) { // 遠い岩の山（青くかすむ）
      const into = (y - farTop[x]) / Math.max(1, HZ + 2 - farTop[x]), sl = cl((farTop[Math.min(W - 1, x + 1)] - farTop[Math.max(0, x - 1)]) * 0.5, -1, 1);
      g.mask[i] = K.FAR; put(i, mix(S.rock, S.sand, into * 0.4)); g.face[i] = sl; g.far[i] = 0.7; g.edge[i] = y === farTop[x] ? 1 : 0;
      continue;
    }
    const z = (y - HZ) / (H - HZ), D = 1 / (z * 0.94 + 0.06), X = ((x - W / 2) / W) * D * 2.2;
    g.mask[i] = K.GROUND; g.z[i] = z; g.far[i] = (1 - z) ** 1.5 * 0.55;
    const rip = Math.sin(X * 6 + D * 1.3 + nf(X, D) * 5), rk = nr(X * 1.4, D * 2.2), wd = nw(X * 1.2, D * 2.4);
    let c = mix(S.sand, [255, 255, 255], rip > 0.6 ? 0.08 : 0);
    if (rip < -0.75) c = mix(c, [0, 0, 0], 0.1); // 砂の波もよう
    if (wd > 0.66 - S.veg * 0.18) c = dither(x, y) > 0 ? S.weed : mix(S.weed, [0, 0, 0], 0.18); // 海草の原
    if (rk > 0.7) { c = mix(S.rock, [0, 0, 0], rk > 0.8 ? 0.25 : 0.08); g.face[i] = rk > 0.8 ? -0.3 : 0.4; } // 岩
    put(i, c);
    if (wd > 0.66 - S.veg * 0.18 && z > 0.3 && hash(x, y) < 0.05 + 0.1 * z) g.blades.push(x, y, 2 + Math.round(z * 4), Math.round(z * 100)); // ゆれる海草
  } };
  for (let y = 0; y < H; y += 8) { yield; rows(y, Math.min(H, y + 8)); }
  return g;
}

// 海の中の光：水面からの光（昼は明るい青緑・夜は暗い）・深い海はもっと暗く青い・氷の冬は光が弱い
export function seaLight(L, model, ice = 0) {
  const w = model.water.col, deep = model.sea.deep, day = L.day;
  const br = (deep ? 0.42 : 0.85) * (0.18 + 0.82 * day) * (1 - ice * 0.45) * (1 - L.over * 0.3);
  const zen = mix(mix(w, [190, 236, 255], 0.45), [8, 14, 30], 1 - br), hor = mix(mix(w, [6, 18, 36], deep ? 0.75 : 0.5), [4, 8, 18], 1 - br * 0.9);
  const key = [0.5, 0.78, 0.95].map((c) => c * br * 1.1), amb = [0.2, 0.3, 0.44].map((c) => c * (0.45 + 0.55 * br) + 0.06);
  return { ...L, zen, hor, key, amb, hazeC: mix(hor, zen, 0.25), stars: 0, twi: 0, dir: L.dir * 0.25, day: day * br, sea: true };
}

// 底の光のゆらめき用：x ごとの sin・cos の表（画面のはばごとに1回）
let CT = null;
function causticTables(W) {
  if (CT && CT.W === W) return CT;
  const f = (k, fn) => Float64Array.from({ length: W }, (_, x) => fn(x * k));
  CT = { W, s42: f(0.42, Math.sin), c42: f(0.42, Math.cos), s10: f(0.1, Math.sin), c10: f(0.1, Math.cos) };
  return CT;
}
// ドット：水面（ゆらめき・氷）・雨の波紋・底の光のゆらめき・泡・ただよう粒
export function drawSeaFx(b, vm, info, model, wx, se) {
  const { W, H, HZ, L, t, lite } = info, d = b.d, ice = info.seaIce;
  const put = (x, y, c, a) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; for (let q = 0; q < 3; q++) d[o + q] += (c[q] - d[o + q]) * a; };
  const top = mix(L.zen, [255, 255, 255], 0.35);
  // 水面：上のはしのゆらめく光の帯（氷の冬は白くふさがる）
  for (let x = 0; x < W; x++) {
    const wav = Math.sin(x * 0.35 + t * 1.6) + Math.sin(x * 0.13 - t * 0.9);
    if (ice > 0.05) { const h = 2 + Math.round(ice * 4 + (Math.sin(x * 0.4) + 1)); for (let y = 0; y < h; y++) put(x, y, (x * 7 + y * 3) % 23 === 0 ? [150, 180, 210] : [214, 230, 246].map((c) => c * (0.5 + 0.5 * L.day + 0.2)), 0.85); }
    else { put(x, 0, top, 0.7); if (wav > 0.6) put(x, 1, top, 0.5 * L.day + 0.15); if (wav > 1.4) put(x, 2, top, 0.35); }
  }
  if (wx.rain > 0.05 && ice < 0.05) for (let i = 0; i < Math.round(18 * wx.rain); i++) { // 雨は水面の波紋（12/10：海の底でも見えるように 数と大きさを ふやした）
    const ph = (t * 1.3 + hash(i, 1)) % 1, x = hash(i, 2) * W + Math.floor(t * 1.3 + hash(i, 1)) * 13 % W, r = 1 + ph * 6, a = 0.75 * (1 - ph);
    put(x - r, 1, top, a); put(x + r, 1, top, a); put(x - r * 0.6, 2, top, a * 0.6); put(x + r * 0.6, 2, top, a * 0.6);
    for (let k = 0; k < 4; k++) { const y = 3 + ph * 40 - k * 3; if (y > 2) put(x + Math.sin(ph * 9 + k) , y, top, 0.6 * (1 - ph) * (1 - k / 4)); } // 雨つぶが水に入って しずむ 泡のすじ
  }
  if (wx.rain > 0.05) for (let y = 0; y < HZ; y += 2) for (let x = (y >> 1) & 1; x < W; x += 2) put(x, y, [70, 90, 110], 0.1 * wx.rain); // 雨の日は 上の水が くもる
  // 底の光のゆらめき（浅い海の昼ほど強い）
  const ca = (model.sea.deep ? 0.25 : 0.7) * L.day * (1 - ice);
  // 行ごとの角度は行で1回・x の分は表から：sin(a + b) = sin a・cos b + cos a・sin b（12/9：ドットごとに sin を4回で重かった。もとの式とのちがいは 1e-12 ほどで見えない）
  if (ca > 0.08) {
    const T = causticTables(W), s42 = T.s42, c42 = T.c42, s10 = T.s10, c10 = T.c10, t11 = t * 1.1, t08 = t * 0.8;
    for (let y = HZ + 3; y < H; y += lite ? 2 : 1) {
      const A = t11 + Math.sin(y * 0.31 + t * 0.7) * 2, B = y * 0.5 - t08, sA = Math.sin(A), cA = Math.cos(A), sB = Math.sin(B), cB = Math.cos(B);
      for (let x = (y & 1); x < W; x += 2) {
        if (vm[y * W + x] !== K.GROUND) continue;
        const v = sA * c42[x] + cA * s42[x] + (sB * c10[x] + cB * s10[x]);
        if (v > 1.45) put(x, y, top, 0.22 * ca);
      }
    }
  }
  // 泡（底から上へ）とただよう粒
  for (let i = 0; i < (lite ? 6 : 12); i++) { const P = 5 + hash(i, 3) * 6, ph = (t / P + hash(i, 4)) % 1, x = hash(i, 5) * W + Math.sin(t * 2 + i) * 1.5, y = H - 4 - ph * (H - 8); put(x, y, top, 0.55 * (1 - ph * 0.5)); if (hash(i, 6) > 0.6) put(x + 1, y - 1, top, 0.3); }
  for (let i = 0; i < (lite ? 10 : 22); i++) { const x = (hash(i, 7) * W + t * (0.6 + hash(i, 8))) % W, y = (hash(i, 9) * H + t * (0.8 + hash(i, 10) * 0.8)) % H; put(x, y, mix(top, L.hor, 0.4), 0.25); }
  // 温める：上の水があたたかい色に・ゆらめく光の粒が上る／冷やす：水面に氷が はり、白い粒が しずんでくる（12/10：海の底では見えにくかった）
  if (wx.heat > 0.05) {
    for (let y = 0; y < HZ; y++) { const a = 0.16 * wx.heat * (1 - y / HZ); if (a < 0.01) break; for (let x = (y & 1); x < W; x += 2) put(x, y, [150, 215, 160], a); }
    for (let i = 0; i < Math.round(10 * wx.heat); i++) { const ph = (t / 2.5 + hash(i, 11)) % 1, x = hash(i, 12) * W + Math.sin(t * 3 + i) * 2, y = HZ * (1 - ph); put(x, y, [255, 236, 170], 0.6 * (1 - ph)); }
  }
  const cold = Math.max(wx.frost || 0, (wx.snow || 0) * 1.2);
  if (cold > 0.05 && ice < 0.5) {
    for (let x = 0; x < W; x++) { const h = Math.round(cold * (2 + (Math.sin(x * 0.5) + Math.sin(x * 0.17 + 1)) * 0.8)); for (let y = 0; y < h; y++) put(x, y, (x * 5 + y) % 11 === 0 ? [170, 200, 230] : [226, 238, 250], 0.75 * cold); }
    for (let i = 0; i < Math.round(16 * cold); i++) { const P = 6 + hash(i, 13) * 5, ph = (t / P + hash(i, 14)) % 1, x = hash(i, 15) * W + Math.sin(t * 0.8 + i) * 2, y = 3 + ph * (H - 8), a = 0.85 * (1 - ph * 0.6); put(x, y, [235, 244, 255], a); if (hash(i, 16) > 0.5) put(x + 1, y, [235, 244, 255], a * 0.7); }
    for (let y = 0; y < HZ; y += 2) for (let x = (y >> 1) & 1; x < W; x += 2) put(x, y, [190, 215, 245], 0.07 * cold);
  }
}

// なめらかな光（光の層）：水面からさしこむ光の筋・水面のにじみ・光る物
export function drawSeaGlow(ctx, info) {
  const { W, H, L, t } = info, ice = info.seaIce || 0, k = L.day * (1 - ice * 0.7) * (info.model?.sea?.deep ? 0.45 : 1) * (1 + 1.3 * (info.wx?.heat || 0)) * (1 - 0.4 * (info.wx?.rain || 0)); // 温めると光の筋が強く・雨は弱く
  if (k > 0.03) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < (info.lite ? 3 : 6); j++) {
      const x0 = ((j + 0.5) / 6) * W + Math.sin(t * 0.25 + j * 1.7) * W * 0.06, wd = W * (0.05 + 0.03 * Math.sin(t * 0.4 + j)), a = 0.1 * k * (0.6 + 0.4 * Math.sin(t * 0.7 + j * 2.1));
      const gr = ctx.createLinearGradient(0, 0, 0, H * 0.85); gr.addColorStop(0, `rgba(200,240,255,${a})`); gr.addColorStop(1, 'rgba(200,240,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(x0 - wd * 0.4, 0); ctx.lineTo(x0 + wd * 0.4, 0); ctx.lineTo(x0 + wd * 1.6 + W * 0.08, H * 0.85); ctx.lineTo(x0 - wd * 0.2 + W * 0.08, H * 0.85); ctx.fill();
    }
    const top = ctx.createLinearGradient(0, 0, 0, H * 0.12); top.addColorStop(0, `rgba(210,245,255,${0.22 * k})`); top.addColorStop(1, 'rgba(210,245,255,0)');
    ctx.fillStyle = top; ctx.fillRect(0, 0, W, H * 0.12);
    ctx.restore();
  }
  for (const [x, y, c, r, a] of info.lite ? liteLights(info.lights) : info.lights) softDot(ctx, x, y, r, c, a); // 色ごとにとっておいた光の絵で（room.js）
  const gl = ctx.createLinearGradient(0, 0, W, H); gl.addColorStop(0, 'rgba(160,220,255,0.05)'); gl.addColorStop(0.5, 'rgba(160,220,255,0)'); gl.addColorStop(1, 'rgba(160,220,255,0.03)'); // 窓ガラスのつや
  ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
}
