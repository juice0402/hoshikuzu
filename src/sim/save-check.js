// セーブを使ってよいか（12/14・Codex の報告 art-irai#843 の 2）。
// 形のこわれたセーブ（JSON としては正しいが中身が足りない）で、起動のたびに止まらないように。
// うつしで1歩だけ進めて見てみる（もとのセーブは変えない・結果も変えない）。だめなら呼んだ側が新しい宇宙にする。
// うつしは JSON で（セーブはもともと JSON。structuredClone のない古い Safari でも同じに動く）
import { step, view } from './world.js';

export function usableUniverse(u) {
  if (!u || typeof u !== 'object' || u.schemaVersion !== 1) return false;
  if (typeof u.seed !== 'string' || !Number.isFinite(u.tick) || !Number.isFinite(u.stardust)) return false;
  try {
    const t = JSON.parse(JSON.stringify(u));
    step(t, 1);
    view(t);
    return Number.isFinite(t.tick) && Number.isFinite(t.stardust);
  } catch {
    return false;
  }
}
