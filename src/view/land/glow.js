// 地上のなめらかな光（'lighter' で足す・半分の解像度）：
// 地平のもや（空気の遠近）・太陽のにじみと夕焼けの帯・光の筋・朝の霧・光る物（窓あかり・光る草・溶岩・光る湖・水のきらめき）・月のにじみ
import { glowAt } from '../room.js';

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
    const sx = sun.x * W, sy = HZ - sun.elev * HZ * 0.92, k = Math.min(1, (sun.elev + 0.14) / 0.2), warm = rgb([255, 236 - 70 * L.twi, 190 - 100 * L.twi]);
    glowAt(ctx, sx, sy, 7, 7, '255,250,236', 0.85 * k);
    glowAt(ctx, sx, sy, 30, 30, warm, 0.32 * k);
    glowAt(ctx, sx, sy, 95, 80, warm, (0.1 + 0.14 * L.twi) * k);
    if (L.twi > 0.05) glowAt(ctx, sx, HZ, W * 0.9, H * 0.13, rgb(model.sky.dusk), 0.3 * L.twi);
    if (sun.elev > 0.02) {
      const n = 7, len = H * 1.1;
      for (let j = 0; j < n; j++) {
        const ang = Math.PI / 2 + (j - (n - 1) / 2) * 0.2 - L.dir * 0.35 + Math.sin(info.t * 0.2 + j * 1.3) * 0.03, wid = 3 + (j % 3) * 3;
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang - Math.PI / 2);
        const g = ctx.createLinearGradient(0, 0, 0, len), a = (0.04 + 0.08 * haze) * k * (0.6 + 0.4 * L.twi);
        g.addColorStop(0, `rgba(${warm},${a})`); g.addColorStop(0.55, `rgba(${warm},${a * 0.4})`); g.addColorStop(1, `rgba(${warm},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-1, 0); ctx.lineTo(-wid, len); ctx.lineTo(wid, len); ctx.lineTo(1, 0); ctx.fill();
        ctx.restore();
      }
    }
  }
  // 朝の霧と、しめった日のもや：地面の奥を横にただよう
  const morning = Math.max(0, 1 - Math.abs(phase - 0.06) / 0.12), fog = Math.min(1, model.weather.fog * (0.35 + morning));
  if (fog > 0.03) {
    const fc = rgb(L.hazeC.map((v, j) => v * 0.6 + 255 * 0.4 * (L.amb[j] + L.key[j] * 0.5)));
    for (let k = 0; k < 4; k++) {
      const x = ((info.t * (2 + k) * model.fixed.wind + k * 70) % (W + 120)) - 60;
      glowAt(ctx, x, HZ + H * (0.06 + k * 0.05), W * 0.55, H * 0.035, fc, 0.14 * fog);
    }
  }
  // 光る物
  for (const [x, y, c, r, a] of info.lights) glowAt(ctx, x + 0.5, y + 0.5, r, r, c, a);
  // 月のにじみ（夜）
  if (L.night > 0.2) for (const m of info.moons) glowAt(ctx, m[0], m[1], m[2] * 4, m[2] * 4, '200,214,255', 0.12 * L.night);
  ctx.restore();
}
