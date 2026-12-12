// 発明（ルール版6）：技術は「段」ではなく、困りごと×はたらき×材料×エネルギー×作り方 の組み合わせで生まれる
//   発明は次の発明の部品になる（段 lv は部品のいちばん高い段＋1・終点なし）。町が弱ると失い、遺跡から再発見され、町どうしでまざる
//   むだな増え方を止める：材料がまわりにあるか・エネルギーを知っているか・はたらきと材料と作り方が合うか（相性）・知識が足りるか
//   決めるのは相性の表と法則だけ。どの町がどんな技術の木になるかは、その町の体・場所・まわりの命・歴史しだい
import { makeRng, clamp } from '../core/rng.js';
import { COEF } from './params.js';

// はたらき（解く困りごと）と、合う材料・エネルギー・作り方（相性 0〜1・のっていない物は 0.25）
export const FN = {
  shelter: { m: { stone: 1, shell: 0.9, fungus: 0.9, wood: 1, clay: 1, crystal: 0.6, bone: 0.7, ice: 0.7, metal: 0.8, silk: 0.6, coral: 0.9, glass: 0.5 }, h: { shape: 1, grow: 0.9, weave: 0.8, stack: 1 } },
  warmth: { e: { fire: 1, geo: 1, bio: 0.7, sun: 0.6, electric: 0.8, crystal: 0.4 }, m: { stone: 0.8, clay: 0.9, metal: 0.9, fungus: 0.6, silk: 0.8 } },
  cool: { e: { electric: 0.9, geo: 0.6, crystal: 0.7, sun: 0.5 }, m: { stone: 0.8, ice: 1, shell: 0.6, crystal: 0.8, clay: 0.8 } },
  food: { e: { fire: 0.9, sun: 0.8, bio: 1, geo: 0.5 }, h: { grow: 1, heat: 0.9, mix: 0.8, store: 0.6 } },
  grow: { e: { sun: 1, bio: 1, geo: 0.5, electric: 0.4 }, m: { clay: 1, fungus: 1, wood: 0.9, coral: 0.8 }, h: { grow: 1, mix: 0.8 } },
  water: { m: { clay: 1, stone: 0.9, shell: 0.9, metal: 0.8, glass: 0.8 }, h: { shape: 1, cast: 0.8, stack: 0.8 } },
  move: { e: { fire: 0.8, electric: 0.9, bio: 0.8, crystal: 0.7, sun: 0.6, tide: 0.9, muscle: 0.7 }, m: { wood: 1, shell: 0.8, metal: 0.9, bone: 0.7, silk: 0.6 }, h: { shape: 1, weave: 0.7, cast: 0.8 } },
  carry: { m: { wood: 1, silk: 0.9, shell: 0.8, metal: 0.8, fungus: 0.6 }, h: { weave: 1, shape: 0.9 } },
  fly: { e: { fire: 0.6, electric: 0.7, crystal: 1, bio: 0.7, sun: 0.7 }, m: { silk: 1, fungus: 0.7, crystal: 0.9, glass: 0.6, bone: 0.6 }, need: 'float' },
  dive: { e: { electric: 0.8, bio: 0.8, geo: 0.6, muscle: 0.6 }, m: { shell: 1, glass: 1, metal: 0.9, coral: 0.8 }, need: 'water' },
  light: { e: { fire: 1, electric: 1, bio: 0.9, crystal: 1, sun: 0.7, geo: 0.6 }, m: { glass: 1, crystal: 1, fungus: 0.8, metal: 0.6 } },
  talk: { e: { electric: 1, crystal: 1, bio: 0.8, sun: 0.4 }, h: { resonate: 1, weave: 0.6, shape: 0.6 } },
  compute: { e: { electric: 1, crystal: 1, bio: 0.9 }, m: { crystal: 1, metal: 0.9, glass: 0.8, fungus: 0.7, silk: 0.5 }, h: { resonate: 1, cast: 0.8, grow: 0.7 }, min: 3 },
  heal: { e: { bio: 1, sun: 0.6, crystal: 0.6, fire: 0.5 }, m: { fungus: 1, wood: 0.8, coral: 0.8, silk: 0.6 }, h: { mix: 1, grow: 0.9, heat: 0.7 } },
  defend: { m: { stone: 0.9, metal: 1, bone: 0.9, shell: 0.9, crystal: 0.8 }, h: { shape: 1, cast: 0.9, heat: 0.8 } },
  store: { m: { clay: 1, shell: 0.9, stone: 0.8, glass: 0.9, ice: 0.8, fungus: 0.6 }, h: { shape: 1, cast: 0.8, stack: 0.9 } },
  clean: { e: { sun: 1, bio: 1, crystal: 0.9, electric: 0.7 }, m: { fungus: 1, coral: 0.9, crystal: 0.8, clay: 0.6 }, min: 2, need: 'dirty' },
  sense: { e: { electric: 0.9, crystal: 1, bio: 0.8, sun: 0.6 }, m: { glass: 1, crystal: 1, metal: 0.7, bone: 0.6 }, h: { resonate: 0.9, shape: 0.8, cast: 0.7 } },
  smelt: { e: { fire: 1, geo: 1, electric: 0.8 }, m: { stone: 1, clay: 0.9 }, h: { heat: 1, cast: 1 }, gives: 'metal' }, // 金属を作る
  glassmake: { e: { fire: 1, geo: 0.9, crystal: 0.7 }, m: { stone: 0.8, crystal: 1, clay: 0.6 }, h: { heat: 1, cast: 0.9 }, gives: 'glass' }, // ガラスを作る
};
const HOW = ['shape', 'grow', 'weave', 'stack', 'heat', 'mix', 'cast', 'resonate', 'store'];
const fit = (tbl, k) => (tbl ? tbl[k] ?? 0.25 : 1);
const lv = (c) => (c.techs || []).reduce((a, x) => Math.max(a, x.lv), 0);
export const techLevelOf = lv;
export const hasFn = (c, f) => (c.techs || []).some((x) => x.fn === f);
export const fnCount = (c, f) => (c.techs || []).filter((x) => x.fn === f).length;

// まわりにある材料：星の材料・町の場所・植物・化石・交易・作った材料
export function materialsOf(s, c, L) {
  const p = s.planet, has = (m) => p.choice === m || p.accent === m, home = p.regions.find((g) => g.id === c.home) || {}, out = new Set([c.material, ...(c.imports || [])]);
  out.add('stone');
  if (has('ice') || p.temperature < 0) out.add('ice');
  if (p.floatMineral > 0.2 || has('mystic') || p.rare === 'crystalForest') out.add('crystal');
  if ((home.plantBiomass || 0) > 0.15) { out.add('wood'); out.add('fungus'); }
  if (home.kind === 'coast' || home.ocean) { out.add('clay'); out.add('shell'); }
  if ((s.strata || []).length + (s.eras || []).length > 3) out.add('bone'); // 化石の骨
  if (L && L.genome.builder > 0.4) out.add(home.ocean ? 'coral' : 'silk');
  if (L && L.genome.dna.bodyPlan === 'crystal') out.add('crystal');
  for (const x of c.techs || []) if (FN[x.fn]?.gives) out.add(FN[x.fn].gives);
  return [...out].filter(Boolean);
}
// 知っているエネルギー：町のエネルギーの道＋伝わった道＋筋肉（いつも）＋月の潮（月のある星）
export function energiesOf(s, c) {
  const out = new Set(['muscle', c.energy, ...(c.energies || [])]);
  if ((s.planet.moons || []).length) out.add('tide');
  return [...out].filter(Boolean);
}
// 困りごと：まわりの様子から（重み）
function needs(s, c, L, ctx) {
  const p = s.planet, home = p.regions.find((g) => g.id === c.home) || {}, T = home.temperature ?? p.temperature, w = {};
  for (const f of Object.keys(FN)) w[f] = 0.4;
  w.shelter += 1; w.food += 0.8;
  if (T < 2) w.warmth += 2; if (T > 32) w.cool += 2;
  if ((home.plantBiomass || 0) < 0.2) { w.food += 1.5; w.grow += 1.5; }
  if (home.ocean || home.kind === 'coast') { w.dive += 1; w.move += 0.8; }
  if (ctx.hunted) w.defend += 1.5;
  if (p.pollution > 0.4) w.clean += 2;
  if ((ctx.pop || 0) > 800) { w.store += 1; w.talk += 1; w.compute += 0.6; }
  if (p.floatMineral > 0.25) w.fly += 1;
  if ((s.civs || []).some((o) => o !== c && o.state === 'alive')) { w.talk += 0.6; w.move += 0.6; w.carry += 0.6; }
  if ((s.civs || []).some((o) => o.state === 'ruin')) w.sense += 0.8;
  if (ctx.want) for (const f of ctx.want) w[f] = (w[f] || 0) + (ctx.wantW || 1); // ルール版9：星の危機の時は、効く発明に向きやすい（知恵でもっと）
  if (c.lore) { const k = COEF.loreNeed * c.lore; w.talk += k; w.compute += k * 0.7; w.sense += k * 0.7; } // ルール版12：町の前の知恵 → 伝える・考える・調べる に向きやすい町
  if (ctx.explore) { const k = COEF.exploreNeed * ctx.explore; w.move += k; w.carry += k; w.fly += k * 0.6; w.dive += k * 0.5; w.sense += k * 0.6; } // ルール版16：探求 → 遠くへ行く発明（動かす・運ぶ・飛ぶ・もぐる・調べる）
  return w;
}
const pickW = (r, w) => { const ks = Object.keys(w).filter((k) => w[k] > 0); let x = r.next() * ks.reduce((a, k) => a + w[k], 0); for (const k of ks) { x -= w[k]; if (x <= 0) return k; } return ks[0]; };

// 1回の発明のこころみ。できたら発明を返す（なければ null）
export function tryInvent(s, c, L, ctx, salt = null) { // salt：同じ tick にもう一度ためす時（ルール版11 の脈・ふだんは なし＝前と同じ乱数）
  const r = salt == null ? makeRng('invent', s.seed, s.tick, c.id) : makeRng('invent', s.seed, s.tick, c.id, salt), p = s.planet;
  const fn = pickW(r, needs(s, c, L, ctx)), F = FN[fn];
  if (F.need === 'float' && !(p.floatMineral > 0.25 || ctx.buoyant || p.rare === 'floatRocks')) return null;
  if (F.need === 'water' && !ctx.water) return null;
  if (F.need === 'dirty' && p.pollution < 0.2) return null;
  const mats = materialsOf(s, c, L), ens = energiesOf(s, c), techs = c.techs || [];
  // 部品：持っている発明から0〜2こ（同じはたらき・材料・エネルギーが合う物が選ばれやすい）
  const parts = [];
  for (let i = r.int(0, Math.min(2, techs.length)); i > 0; i--) {
    const cand = techs.filter((x) => !parts.includes(x));
    if (!cand.length) break;
    const w = Object.fromEntries(cand.map((x, j) => [j, 1 + (x.fn === fn ? 2 : 0) + x.lv * 0.3]));
    parts.push(cand[Number(pickW(r, w))]);
  }
  const mat = r.chance(0.5) && parts.length ? parts[0].mat : r.pick(mats);
  const en = r.chance(0.5) && parts.length ? parts[parts.length - 1].en : r.pick(ens);
  const how = r.pick(HOW);
  if (!mats.includes(mat) || !ens.includes(en)) return null;
  const level = 1 + parts.reduce((a, x) => Math.max(a, x.lv), 0);
  if (F.min && level < F.min) return null;
  // 相性（はたらき×材料×エネルギー×作り方）と、知識の重さ（段が上がるほど知識がいる）
  const ok = fit(F.m, mat) * fit(F.e, en) * fit(F.h, how) * (0.6 + 0.4 * Math.min(1, ctx.manip + 0.3));
  if (r.next() > ok || c.knowledge < 2 * level * level) return null;
  const sig = `${fn}:${mat}:${en}:${how}:${parts.map((x) => x.fn).sort().join('+')}`;
  if (techs.some((x) => x.sig === sig)) return null;
  return { id: `${c.id}.${(c.nextTech = (c.nextTech || 0) + 1)}`, fn, mat, en, how, lv: level, n: parts.length, sig, t: s.tick }; // 部品は sig の中に（セーブを小さく）
}

// 2つの町の技術から、まざった発明（融合）を1つ（まざった町・交易の町）
export function fuseTech(s, a, b) {
  const r = makeRng('fuse-tech', s.seed, s.tick, a.id, b.id), A = a.techs || [], B = b.techs || [];
  if (!A.length || !B.length) return null;
  const x = r.pick(A), y = r.pick(B), fn = r.chance(0.5) ? x.fn : y.fn, lv = 1 + Math.max(x.lv, y.lv);
  const sig = `${fn}:${x.mat}:${y.en}:mix:${[x.fn, y.fn].sort().join('+')}`;
  if (A.some((t) => t.sig === sig)) return null;
  return { id: `${a.id}.${(a.nextTech = (a.nextTech || 0) + 1)}`, fn, mat: x.mat, en: y.en, how: 'mix', lv, n: 2, sig, t: s.tick, fused: true };
}

// 技術の効きめ（はたらきの数で、少しずつ・上がりきらない）
// 12/9 夜：数えるはたらきに番号（数は整数なので、数え方を変えても同じ値）
const EFN = ['food', 'grow', 'shelter', 'heal', 'warmth', 'cool', 'talk', 'compute', 'store', 'sense', 'clean', 'defend', 'move', 'carry', 'fly', 'dive', 'light'];
const EFX = new Map(EFN.map((f, i) => [f, i])), ECNT = new Int32Array(EFN.length);
export function techEffects(c) {
  const cnt = ECNT; cnt.fill(0); // 12/9：はたらきの数を1回で数える（同じ値）
  for (const x of c.techs || []) { const i = EFX.get(x.fn); if (i !== undefined) cnt[i]++; }
  const n = (i) => Math.min(1, cnt[i] / 3);
  return {
    births: 0.12 * n(0) + 0.1 * n(1) + 0.06 * n(2) + 0.05 * n(3), // 町の系統がふえやすい（food・grow・shelter・heal）
    tolerance: 0.15 * n(4) + 0.15 * n(5) + 0.1 * n(2), // 暑さ寒さに強い（warmth・cool・shelter）
    knowledge: 0.25 * n(6) + 0.35 * n(7) + 0.1 * n(8) + 0.1 * n(9), // talk・compute・store・sense
    clean: 0.004 * n(10), guard: 0.5 * n(11), reach: n(12) + n(13) * 0.5 + n(14), rediscover: 0.5 * n(9), // clean・defend・move・carry・fly・sense
    fly: cnt[14] > 0, dive: cnt[15] > 0, light: cnt[16] > 0,
    keep: cnt[2] + cnt[3], // すみか・治すの数（町がほろびにくい）
  };
}
// 守る発明の効きめだけ（techEffects(c).guard と同じ値・争いのとき用）
export function techGuard(c) {
  let k = 0;
  for (const x of c.techs || []) if (x.fn === 'defend') k++;
  return 0.5 * Math.min(1, k / 3);
}
export const techName = (x) => `${x.fn}/${x.mat}/${x.en}`;
export { clamp };
