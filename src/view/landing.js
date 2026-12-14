// 12/15 しょーくん「星に降り立った時だけの特別な揺れとかモーションがほしい！ウィンドウが、ざっ、ざざっってなってからフォーンって世界が点くとか、植木鉢が揺れるとか！」
// 降り立つ演出（見た目と音だけ・しくみは読まない）。td＝着地した時刻（ms）
//   着地まで（2回めから：景色が下から上がってくる間）：窓は暗め・うすい砂あらし
//   ざっ（着地・部屋が下へ2ドット・窓に砂あらし）→ ざざっ（小さく2回）→ フォーン（砂あらしが消えて 暗い窓が明るく・白い光がひろがって消える）
//   鉢植えの葉：着地から ゆれて だんだん おさまる（上ほど大きく・整数ドット）
import { makeRng } from '../core/rng.js';

export const LAND = { zap1: 0, zap2: 300, zap3: 460, on: 560, onMs: 750, swayMs: 2600, end: 2600, first: 0.75 }; // first：はじめて降りる時は 部屋が見えてから（引く長さの 0.75）着地

const ramp = (x) => Math.max(0, Math.min(1, x));
// いまの演出の強さ。a＝着地からの ms（マイナスは着地の前）・pre＝着地の前の窓の暗さ（true＝0.55・数ならその暗さ・はじめては 0.8）
//   12/15 しょーくん「砂嵐は画面全体じゃなくて、窓に」：はじめての時も 部屋が見えてから ざっ（窓に寄っている間は 暗い窓だけ）
export function landFx(a, pre = true) {
  const pd = pre === true ? 0.55 : Number(pre) || 0, base = Math.max(0.6, pd);
  const o = { dim: 0, noise: 0, bloom: 0, jx: 0, jy: 0, active: false };
  if (a == null || a > LAND.end) return o;
  o.active = true;
  if (a < 0) { if (pd) { o.dim = pd; o.noise = 0.06; } return o; }
  const { zap2, zap3, on, onMs } = LAND;
  // 暗さ：フォーンまで 0.6（着地の前が もっと暗ければ その暗さ）、そのあと なめらかに 0 へ
  o.dim = a < on ? base : base * (1 - ramp((a - on) / onMs)) ** 2;
  // 砂あらし：ざっ（強く 140ms）・ざざっ（2回）・あいだは うすく
  o.noise = a < 140 ? 0.9 - a / 400 : a < zap2 ? 0.14 : a < zap2 + 90 ? 0.75 : a < zap3 ? 0.18 : a < zap3 + 80 ? 0.6 : a < on + 120 ? 0.12 * (1 - ramp((a - on) / 120)) : 0;
  // フォーン：白い光が ひろがって消える
  o.bloom = a >= on ? 0.22 * Math.sin(Math.PI * ramp((a - on) / (onMs * 0.7))) : 0;
  // 部屋のゆれ（ドット）：ざっ＝下へ2・ざざっ＝下へ1と 左右に1
  if (a < 70) o.jy = 2; else if (a < 140) o.jy = 1;
  else if (a >= zap2 && a < zap2 + 60) { o.jy = 1; o.jx = 1; } else if (a >= zap3 && a < zap3 + 60) { o.jx = -1; }
  return o;
}
// 鉢植えの葉のずれ（上からの段 j・h 段）：着地から ゆれて おさまる。整数ドット
export function leafSway(a, j, h) {
  if (a == null || a < 0 || a > LAND.swayMs) return 0;
  const up = 1 - j / Math.max(1, h - 1); // 上ほど 1
  return Math.round(3 * up * Math.sin((2 * Math.PI * a) / 520) * Math.exp(-a / 800)) || 0; // -0 を 0 に
}
// 砂あらしの絵（窓の大きさ・3まい。灰色の点と よこ線）。canvas は呼ぶ側が作る（mk(w,h) → { c, ctx }）
export function makeNoise(mk, w, h) {
  return [0, 1, 2].map((n) => {
    const r = makeRng('land-noise', w, h, n), b = mk(w, h), img = b.ctx.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) {
      const line = r.next() < 0.12 ? 0.6 : 0; // ときどき 明るい よこ線
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4, v = r.next(), k = Math.min(1, v * v * 1.3 + line * r.next());
        d[o] = d[o + 1] = d[o + 2] = 120 + 135 * k; d[o + 3] = Math.round(255 * Math.min(1, k * 1.2));
      }
    }
    b.ctx.putImageData(img, 0, 0);
    return b;
  });
}
// 窓の上に重ねる（部屋の低い解像度の p に・窓わくの下）。win：{ x0, y0, w, h }
export function drawLandWindow(p, win, fx, noise, now) {
  if (!fx.active) return;
  const { x0, y0, w, h } = win;
  if (fx.dim > 0.01) { p.globalAlpha = fx.dim; p.fillStyle = '#05060d'; p.fillRect(x0, y0, w, h); }
  if (fx.noise > 0.01 && noise) { p.globalAlpha = fx.noise; p.drawImage(noise[Math.floor(now / 45) % noise.length].c, x0, y0); }
  if (fx.bloom > 0.01) { p.globalAlpha = fx.bloom; p.fillStyle = '#e8f0ff'; p.fillRect(x0, y0, w, h); }
  p.globalAlpha = 1;
}
// 鉢植えの葉を ゆらす（下じき bg＝葉のない部屋・spr＝葉だけ。どちらも box の大きさ）
export function drawLeafSway(p, box, bg, spr, a) {
  if (a == null || a < 0 || a > LAND.swayMs) return;
  p.drawImage(bg.c, box.x0, box.y0);
  for (let j = 0; j < box.h; j++) p.drawImage(spr.c, 0, j, box.w, 1, box.x0 + leafSway(a, j, box.h), box.y0 + j, box.w, 1);
}
