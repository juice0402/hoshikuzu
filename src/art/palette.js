// パレット：色の「役わり」で持つ（04 の 3・4）。0 は透明
export const ROLE = { NONE: 0, OUTLINE: 1, SHADOW: 2, MAIN: 3, LIGHT: 4, ACCENT: 5, GLOW: 6, EYE: 7 };

export function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

// 主色の明るさを 38〜62 にしぼり、輪郭（暗）・影・明・差し色の明度差を必ず取る＝背景に埋もれない
export function makePalette({ hue, sat = 55, light = 50, accentHue }) {
  const l = Math.min(62, Math.max(38, light));
  const s = Math.min(80, Math.max(25, sat));
  const pal = [];
  pal[ROLE.NONE] = null;
  pal[ROLE.OUTLINE] = hsl(hue, Math.min(60, s), 12);
  pal[ROLE.SHADOW] = hsl(hue + 8, s, l - 16);
  pal[ROLE.MAIN] = hsl(hue, s, l);
  pal[ROLE.LIGHT] = hsl(hue - 8, Math.max(20, s - 10), l + 16);
  pal[ROLE.ACCENT] = hsl(accentHue ?? hue + 150, Math.min(85, s + 15), 55);
  pal[ROLE.GLOW] = hsl(accentHue ?? hue + 150, 90, 78);
  pal[ROLE.EYE] = [245, 245, 235];
  return pal;
}
