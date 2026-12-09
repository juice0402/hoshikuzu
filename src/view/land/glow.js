// 地上のなめらかな光（'lighter' で足す・半分の解像度）：
// 地平のもや（空気の遠近）・太陽のにじみと夕焼けの帯・光の筋・朝の霧・光る物（窓あかり・光る草・溶岩・光る湖・水のきらめき）・月のにじみ
import { glowAt } from '../room.js';
// 軽い時（lite）の光は12まで：押したことの光（手ごたえ・しるし・きっかけ＝6つめが 1）を6つまで先に、のこりを ほかの光で（12/9：あとに入る押したことの光が、軽い時は出ていなかった）
export function liteLights(all) {
  const fb = [], other = [];
  for (const l of all) { if (l[5]) { if (fb.length < 6) fb.push(l); } else if (other.length < 12) other.push(l); }
  return [...other.slice(0, 12 - fb.length), ...fb];
}

export function drawLandGlow(ctx, info) {
  const { W, H, HZ, L, model, sun, phase } = info, haze = model.sky.haze;
  const rgb = (c) => c.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(',');
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  // 地平のもや：空と山のさかいがやわらかく光る
  const hc = rgb(L.hazeC), band = ctx.createLinearGradient(0, HZ - H * 0.2, 0, HZ + H * 0.14);
  band.addColorStop(0, `rgba(${hc},0)`); band.addColorStop(0.62, `rgba(${hc},${(0.05 + 0.16 * haze) * (0.35 + 0.65 * L.day)})`); band.addColorStop(1, `rgba(${hc},0)`);
  ctx.fillStyle = band; ctx.fillRect(0, HZ - H * 0.2, W, H * 0.34);
  // 太陽：にじみ・夕焼けの帯・光の筋（もやが多いほどはっきり）
  if (sun.x != null && sun.elev > -0.14) {
    const sx = sun.x * W, sy = HZ - sun.elev * HZ * 0.92, k = Math.min(1, (sun.elev + 0.14) / 0.2) * (1 - L.over * 0.75) * (1 + info.wx.heat * 0.6), warm = rgb([255, 236 - 70 * L.twi, 190 - 100 * L.twi]);
    const vis = info.sunVis ?? 1; // 山のうしろにかくれた太陽は、にじみが山の手前に出ないように（大きなにじみは空の明るさとして少し残す）
    glowAt(ctx, sx, sy, 7, 7, '255,250,236', 0.85 * k * vis);
    glowAt(ctx, sx, sy, 30, 30, warm, 0.32 * k * vis);
    glowAt(ctx, sx, sy, 95, 80, warm, (0.1 + 0.14 * L.twi) * k * (0.35 + 0.65 * vis));
    if (L.twi > 0.05) glowAt(ctx, sx, HZ, W * 0.9, H * 0.13, rgb(model.sky.dusk), 0.3 * L.twi);
    if (sun.elev > 0.02 && !info.lite && vis > 0.05) {
      const n = 7, len = H * 1.1;
      for (let j = 0; j < n; j++) {
        const ang = Math.PI / 2 + (j - (n - 1) / 2) * 0.2 - L.dir * 0.35 + Math.sin(info.t * 0.2 + j * 1.3) * 0.03, wid = 3 + (j % 3) * 3;
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang - Math.PI / 2);
        const g = ctx.createLinearGradient(0, 0, 0, len), a = (0.04 + 0.08 * haze) * k * (0.6 + 0.4 * L.twi) * vis;
        g.addColorStop(0, `rgba(${warm},${a})`); g.addColorStop(0.55, `rgba(${warm},${a * 0.4})`); g.addColorStop(1, `rgba(${warm},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-1, 0); ctx.lineTo(-wid, len); ctx.lineTo(wid, len); ctx.lineTo(1, 0); ctx.fill();
        ctx.restore();
      }
    }
  }
  // 朝の霧と、しめった日のもや：地面の奥を横にただよう
  const morning = Math.max(0, 1 - Math.abs(phase - 0.06) / 0.12), fog = Math.min(1, model.weather.fog * (0.35 + morning) + info.wx.fog * 0.9 + info.wx.rain * 0.3);
  if (fog > 0.03) {
    const fc = rgb(L.hazeC.map((v, j) => v * 0.6 + 255 * 0.4 * (L.amb[j] + L.key[j] * 0.5)));
    for (let k = 0; k < 4; k++) {
      const x = ((info.t * (2 + k) * model.fixed.wind + k * 70) % (W + 120)) - 60;
      glowAt(ctx, x, HZ + H * (0.06 + k * 0.05), W * 0.55, H * 0.035, fc, 0.14 * fog);
    }
  }
  // 光の粒：昼は花粉やちりが日ざしにきらめく／夜はほたる（草が多く、暖かく、雨でない時）
  const G = model.ground, wx = info.wx, calm = 1 - Math.min(1, wx.rain * 2 + wx.snow);
  const hash = (i, s) => { const h = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return h - Math.floor(h); };
  // 季節（season.js）：花粉は春と夏に多く、冬はなし・ほたるは夏の夜に多く、冬と秋はなし
  const se = info.season, pk = se ? Math.max(0, Math.min(2, 1 + se.spring * 1.2 + se.summer * 0.5 - se.winter * 1.4 - se.autumn * 0.6 + Math.max(0, se.wet) * 0.3)) : 1;
  const fk = se ? Math.max(0, Math.min(2, 1 + se.summer * 1.1 - se.winter * 1.6 - se.autumn * 0.9 - se.spring * 0.5)) : 1;
  if (!info.lite && G.vegNear > 0.2 && L.day > 0.4 && calm > 0) for (let i = 0; i < Math.round(16 * pk); i++) {
    const x = ((hash(i, 1) * (W + 20) + info.t * (3 + hash(i, 2) * 4) * model.fixed.wind) % (W + 20) + W + 20) % (W + 20) - 10;
    const y = HZ + H * 0.05 + hash(i, 3) * H * 0.4 + Math.sin(info.t * 0.9 + i) * 3;
    glowAt(ctx, x, y, 1.1, 1.1, '255,246,214', 0.3 * L.day * calm * (0.5 + 0.5 * Math.sin(info.t * 2 + i * 1.7)));
  }
  if (G.vegNear > 0.3 && model.tT > 6 && L.night + L.twi * 0.5 > 0.3 && calm > 0) for (let i = 0; i < Math.round(14 * fk * (info.lite ? 0.5 : 1)); i++) {
    const x = hash(i, 4) * W + Math.sin(info.t * 0.4 + i * 2.1) * 10, y = HZ + H * (0.15 + hash(i, 5) * 0.32) + Math.sin(info.t * 0.7 + i) * 4, blink = Math.max(0, Math.sin(info.t * (1.2 + hash(i, 6)) + i * 3));
    glowAt(ctx, x, y, 2.2, 2.2, '200,255,120', 0.55 * blink * (L.night + L.twi * 0.5) * calm);
  }
  // ゆらぎ（ふしぎな光の雨）：空にオーロラの帯がゆれて、色の粒がふる。しくみの mutagen が残っている間はうっすら続く
  const mut = info.mut || 0, aur = Math.max(mut, info.aurora || 0); // 極夜のオーロラ（info.aurora・季節の昼の長さから）も同じ帯
  if (aur > 0.02) {
    const AUR = ['196,120,255', '110,240,214', '255,150,222'];
    for (let k = 0; k < 3; k++) for (let i = 0; i < 12; i++) { // カーテンのように縦に長い光をならべ、ゆっくり波うたせる
      const x = (i / 11) * W + Math.sin(info.t * 0.3 + k) * 8, y = HZ * (0.2 + 0.16 * k) + Math.sin(info.t * 0.5 + i * 0.8 + k * 2) * H * 0.035;
      const a = 0.3 * aur * (0.6 + 0.4 * Math.sin(info.t * 0.9 + i * 1.3 + k));
      glowAt(ctx, x, y, W * 0.07, H * 0.09, AUR[k], a);
      glowAt(ctx, x, y + H * 0.05, W * 0.05, H * 0.05, '255,255,255', a * 0.25);
    }
    if (!info.lite && mut > 0.02) for (let i = 0; i < 30; i++) {
      const sp = 8 + hash(i, 9) * 10, y = (hash(i, 7) * H + info.t * sp) % (H * 0.85), x = hash(i, 8) * W + Math.sin(info.t + i) * 3;
      glowAt(ctx, x, y, 1.4, 1.4, AUR[i % 3], 0.6 * mut * (0.5 + 0.5 * Math.sin(info.t * 3 + i)));
    }
  }
  // 光る物
  for (const [x, y, c, r, a] of info.lite ? liteLights(info.lights) : info.lights) glowAt(ctx, x + 0.5, y + 0.5, r, r, c, a);
  // ガラス：うっすら斜めのつや。夜は部屋の光の帯が窓にうつる（窓ごしに見ている感じ）
  ctx.save(); ctx.translate(W * 0.3, H * 0.4); ctx.rotate(-0.6);
  const sh = ctx.createLinearGradient(-W * 0.12, 0, W * 0.12, 0);
  sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, `rgba(220,230,255,${0.035 + 0.03 * L.night})`); sh.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sh; ctx.fillRect(-W * 0.12, -H, W * 0.24, H * 2); ctx.restore();
  const rl = (info.lamp ?? 1) * Math.min(1, L.night + L.twi * 0.6 + L.over * 0.4); // 屋内灯がついていて、外が暗いほどガラスにうつる
  if (rl > 0.1) for (const [y, w] of [[2.5, 0.42], [H - 3.5, 0.42]]) { glowAt(ctx, W / 2, y, W * w, 1.6, '255,176,104', 0.18 * rl); glowAt(ctx, W * 0.05, y, 4, 1.4, '255,176,104', 0.14 * rl); glowAt(ctx, W * 0.95, y, 4, 1.4, '255,176,104', 0.14 * rl); }
  // 月のにじみ（夜）
  if (L.night > 0.2) for (const m of info.moons) glowAt(ctx, m[0], m[1], m[2] * 4, m[2] * 4, '200,214,255', 0.12 * L.night);
  ctx.restore();
}
