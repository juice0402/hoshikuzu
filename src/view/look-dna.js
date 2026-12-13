// 生き物の見た目に、しくみの性質を少し足す（ルール版5）：光合成する系統は葉や光る膜・毒があって目立つ系統は警告の色
// 窓（land/critters.js）と写す（share.js）の両方が使う（12/13 まで2つあったのを1つに）
const r2 = (x) => Math.round(x * 100) / 100;
export function lookDna(dna, genome, t) {
  const photo = genome?.photo ?? 0, warn = (t?.toxin ?? 0) * (0.35 + 0.65 * (t?.colorful ?? 0));
  if (photo < 0.35 && warn < 0.35) return dna;
  return { ...dna, ...(photo >= 0.35 ? { leaf: r2(photo) } : {}), ...(warn >= 0.35 ? { warn: r2(warn) } : {}) };
}
