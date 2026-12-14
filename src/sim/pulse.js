// ルール版11（12/10）：見える変化の脈・見た目が環境に合っていく・くらしの変化
//   しょーくん「最長でも10分くらいで、あ、変わったかもってわかる変化がほしい！町以外にも生物の見た目が環境に合ってきたりとか、本当に様々な分岐」
//   ・どの系統も、すむ所に合わない所があると、世代ごとに少しずつ合う向きへ（adaptAll・world.js の世代の所から）
//   ・窓の景色（窓の地域の多い系統とその見た目・群れ方／窓に出る町／草木／気温の段）が変わらないまま COEF.pulseStart tick たつと、
//     そのあとは しずかなほど起きやすく（pulseStep）：今の星の様子から えらばれた変化（見た目・やってくる種・くらし・草木・町の発明）
//   決まった時間に決まったできごとを出すのではない：どれが起きるかは星の様子（重み）と運。同じ seed・同じ操作なら同じ
import { COEF, NEIGHBORS } from './params.js';
import { makeRng, clamp } from '../core/rng.js';
import { traits, adaptGenome, adaptRoom, ADAPT_KINDS, reachOf, thornOk } from './genome.js';
import { addEvent } from './events.js';
import { tryInvent } from './tech.js';

const COASTOF = { p: 'r4', t: 'r5', e: 'r6' }, LANDOF = { p: 'r0', t: 'r1', e: 'r2' };
const r3 = (v) => Math.round(v * 1000) / 1000;

// 窓に出やすさ（src/view/land/critters.js の local と同じ考え：窓の地域＋となりの岸や陸を少し＋ぜんぶを少し）
export function localPop(L, W, aq) {
  const P = L.pops; let all = 0; for (const k in P) all += P[k];
  let n = P[W.id] || 0;
  if (W.kind === 'land' || W.kind === 'rare') n += (P[COASTOF[W.band]] || 0) * 0.6 + (W.kind === 'rare' ? (P[LANDOF[W.band]] || 0) * 0.4 : 0) + (aq ? (P.r3 || 0) * 0.6 : 0);
  else if (W.kind === 'coast') n += (P[LANDOF[W.band]] || 0) * 0.6 + (P.r3 || 0) * (aq ? 0.7 : 0.05);
  else n += (P[COASTOF[W.band]] || 0) * 0.5 + (P.r7 || 0) * 0.1;
  return n + all * 0.03;
}
// 窓に出ている系統（多い3つ・1より多い物）
export function shownLineages(s, W) {
  const out = [];
  for (const L of s.lineages) { if (L.extinct) continue; const n = localPop(L, W, traits(L.genome).aquatic > 0.55); if (n >= 1) out.push([L, n]); }
  out.sort((a, b) => b[1] - a[1] || (a[0].id < b[0].id ? -1 : 1));
  return out.slice(0, 3).map((x) => x[0]);
}
// 窓の景色のまとめ（変わったら「見える変化」）
export function visSig(s, p, W) {
  const g = p.regions.find((x) => x.id === W.id);
  const sh = shownLineages(s, W).map((L) => { const t = traits(L.genome); return `${L.id}.${L.genome.dna.ad || 0}.${t.social}.${t.winter}`; }).join(',');
  const alive = s.civs.filter((c) => c.state === 'alive').sort((a, b) => (b.buildings || 0) - (a.buildings || 0) || (a.id < b.id ? -1 : 1)).slice(0, 3);
  const ruin = s.civs.filter((c) => c.state === 'ruin').slice(-1);
  const tw = [...alive, ...ruin].map((c) => `${c.id}${c.state[0]}${c.clim || ''}${c.dormant != null ? 'd' : ''}${c.habitat || ''}${Math.min(9, (c.techs || []).length)}${Math.min(5, 1 + Math.floor((c.buildings || 0) / 2))}`).join(',');
  const fl = g ? `${Math.floor((g.thorn || 0) * 3)}${Math.floor((g.toxin || 0) * 3)}${Math.floor((g.tall || 0) * 3)}${Math.floor(Math.min(1, g.plantBiomass) * 4)}${Math.floor((g.temperature + 100) / 8)}` : '';
  return `${sh}|${tw}|${fl}`;
}

// すむ所の合わなさ（0〜1.5）：寒さ・暑さ・かわき・暗さ・かられる・かる・水・雪
export function envOf(L, g, ctx) {
  const t = traits(L.genome), T = g.temperature, tc = L.genome.tempCenter ?? T;
  const W = ctx.season?.r?.[g.id]?.W || 0, wet = ctx.wet(g), light = ctx.light(g);
  const pop = Math.max(1, Object.values(L.pops).reduce((a, x) => a + x, 0));
  return {
    T, cold: clamp((tc - T) / 14 + W * 0.6, 0, 1.5), hot: clamp((T - tc) / 14, 0, 1.5), dry: g.ocean ? 0 : clamp(1 - wet, 0, 1),
    dark: clamp(1 - light, 0, 1), prey: clamp(((ctx.hunted?.get(L.id) || 0) / pop) * 25, 0, 1), hunter: t.meat > 0.55 ? 1 : 0,
    water: g.ocean ? 1 : 0, land: g.ocean ? 0 : 1, snow: T < -3 ? 1 : 0,
    // ルール版18：すすの土地（暗い子がまぎれる）・すすが流れたあと（すすで暗くなった子が明るくもどる）
    soot: g.ocean ? 0 : clamp(((g.soot || 0) - 0.1) / 0.4, 0, 1), clear: !g.ocean && (g.soot || 0) < 0.06 && (L.genome.dna.sootN || 0) > 0 ? 1 : 0,
    // ルール版13：草を食べる命にとって、とどかない高い木・食べにくい とげの草（首とくちばしの向きに）
    tall: !g.ocean && t.meat < 0.5 ? clamp((g.tall || 0) * (1 - reachOf(t)) * 1.6, 0, 1) : 0, thorn: !g.ocean && t.meat < 0.5 ? clamp((g.thorn || 0) * (1 - thornOk(t)) * 1.6, 0, 1) : 0,
  };
}
const PRESSED = ['plates', 'lamp', 'soot', 'fair']; // ルール版18：すすの色は すすが ある時・もどるのは 流れたあとだけ
// どの向きに変わりやすいか（余地のない物は 0）
export function adaptWeights(L, e) {
  const w = {
    big: e.cold * 1.2, frill: e.cold * 0.8, pale: e.cold * e.snow * 1.1, slim: e.hot * 1.2, bright: e.hot * 0.5 + (1 - e.dark) * 0.1,
    shell: e.dry * 0.5 + e.prey * 0.6, spikes: e.prey * 0.8, horns: e.prey * 0.4, camo: e.prey * 0.6, eyes: e.dark * 1.0 + e.hunter * 0.4,
    fins: e.water * 0.8, legs: e.land * (e.hunter * 0.6 + e.prey * 0.4 + 0.1), neck: e.tall * 1.2, beak: e.thorn * 0.9 + e.hunter * e.land * 0.15,
    plates: e.land * (e.hot * 0.7 + e.prey * 0.3), lamp: e.dark * (e.water ? 0.9 : 0.35), // ルール版14：暑い陸は背中の板・暗い海は光る器官
    soot: e.soot * (0.5 + e.prey) * 2.5, fair: e.clear * (0.5 + e.prey) * 2,
  };
  for (const k of ADAPT_KINDS) w[k] = adaptRoom(L.genome, k) ? w[k] + (PRESSED.includes(k) ? 0 : 0.04) : 0; // ルール版14：板と光る器官は 暑さ・暗さが ある時だけ
  return w;
}
const pickW = (r, w) => { let x = r.next() * Object.values(w).reduce((a, v) => a + v, 0); for (const k of Object.keys(w)) { x -= w[k]; if (x <= 0 && w[k] > 0) return k; } return Object.keys(w).find((k) => w[k] > 0) || null; };
const pressureOf = (e) => Math.max(e.cold, e.hot, e.dry * 0.5, e.dark, e.prey, e.water * 0.4, e.tall, e.thorn * 0.8, e.soot, e.clear * 0.8);

export function adaptLineage(s, L, g, kind, watch, why = 'law') {
  L.genome = adaptGenome(L.genome, kind, g.temperature);
  L.adapt = [...(L.adapt || []).slice(-5), { kind, t: s.tick, region: g.id }]; // 窓のホログラムが読む（さいきんの変わり方）
  addEvent(s, 'adapt', L.id, { kind, region: g.id, watch: !!watch, why }, false);
}

// どの系統にも（世代ごと）：いちばん多くすむ所の合わなさが強いほど、合う向きに少し変わる
export function adaptAll(s, p, alive, gens, ctx, W) {
  for (const L of alive) {
    if (L.extinct) continue;
    let home = null, hp = 0; for (const k in L.pops) if (L.pops[k] > hp) { hp = L.pops[k]; home = k; }
    if (hp < 15) continue;
    const g = p.regions.find((x) => x.id === home); if (!g) continue;
    sootLook(s, p, L, hp, gens, ctx, W); // ルール版18
    const e = envOf(L, g, ctx), c1 = COEF.adaptChance * pressureOf(e), r = makeRng('adapt', s.seed, s.tick, L.id);
    if (!r.chance(gens === 1 ? c1 : 1 - (1 - Math.min(1, c1)) ** gens)) continue;
    const kind = pickW(r, adaptWeights(L, e));
    if (kind) adaptLineage(s, L, g, kind, W && shownLineages(s, W).includes(L));
  }
}

// ルール版18（工業暗化）：すすの土地（陸と岸・sootLand より多い）に まとまって すむ子たち（家の地域の1/5より多く・10より多い）は、
//   世代ごとに sootAdapt×すす×(0.5＋かられる) の確率で すすの色に（明るさ −12）。すすが流れた土地（sootClear より少ない）では、すすの色だった子が もとの明るさへ もどる
function sootLook(s, p, L, hp, gens, ctx, W) {
  let at = null, bv = 0, clear = null;
  for (const x of p.regions) {
    if (x.ocean || (L.pops[x.id] || 0) < Math.max(10, hp * 0.2)) continue;
    const v = x.soot || 0;
    if (v > COEF.sootLand && v > bv) { at = x; bv = v; } else if (v < COEF.sootClear && !clear) clear = x;
  }
  const d = L.genome.dna, kind = at && adaptRoom(L.genome, 'soot') ? 'soot' : !at && clear && (d.sootN || 0) > 0 ? 'fair' : null;
  if (!kind) return;
  const g = at || clear, e = envOf(L, g, ctx), c1 = COEF.sootAdapt * (kind === 'soot' ? e.soot : 0.6) * (0.5 + e.prey), r = makeRng('adapt-soot', s.seed, s.tick, L.id);
  if (r.chance(gens === 1 ? c1 : 1 - (1 - Math.min(1, c1)) ** gens)) adaptLineage(s, L, g, kind, W && shownLineages(s, W).includes(L), 'soot');
}

// 見える変化の脈：窓の景色がしずかなほど変わりやすく
export function pulseStep(s, p, k, ctx, W) {
  if (!W) return;
  const sig = visSig(s, p, W), v = s.vis || (s.vis = { sig, at: s.tick, n: 0 });
  if (v.sig !== sig) { v.sig = sig; v.at = s.tick; return; }
  const e1 = s.tick - v.at - COEF.pulseStart, e0 = e1 - k;
  if (e1 <= 0) return;
  const h = (COEF.pulseRate / 2) * (e1 * e1 - Math.max(0, e0) ** 2), r = makeRng('pulse', s.seed, s.tick);
  if (!r.chance(1 - Math.exp(-h))) return;
  const what = pulsePick(s, p, ctx, W, r);
  v.n++;
  if (!what) { v.at = s.tick; return; } // 変われる物がない（命のいない星など）：また しばらく待つ
  v.sig = visSig(s, p, W); v.at = s.tick;
}

// 今の星の様子から、変化の候補と重み → 1つ
function pulsePick(s, p, ctx, W, r) {
  const g = p.regions.find((x) => x.id === W.id); if (!g) return null;
  const shown = shownLineages(s, W), top = shown[0] || null, cand = {};
  if (top) { const w = adaptWeights(top, envOf(top, g, ctx)); if (Object.values(w).some((x) => x > 0)) cand.adapt = 3; }
  const near = [W.id, ...(NEIGHBORS[W.id] || [])], ids = new Set(shown.map((L) => L.id));
  const comers = s.lineages.filter((L) => !L.extinct && !ids.has(L.id) && near.some((id) => (L.pops[id] || 0) > 4));
  if (comers.length) cand.arrive = 1.5;
  if (top && traits(top.genome).social !== 'colony') cand.behave = 1;
  if (!g.ocean && g.plantBiomass > 0.05) cand.plant = 1;
  const towns = s.civs.filter((c) => c.state === 'alive' && c.dormant == null);
  if (towns.length) cand.town = 1.5;
  let tries = 0;
  while (Object.keys(cand).length && tries++ < 5) {
    const kind = pickW(r, cand); delete cand[kind];
    if (kind === 'adapt') { const a = pickW(r, adaptWeights(top, envOf(top, g, ctx))); if (a) { adaptLineage(s, top, g, a, true, 'pulse'); return kind; } }
    if (kind === 'arrive') { // となりの地域から やってくる（数の一部が窓の地域へ）
      const L = comers.sort((a, b) => (b.pops[W.id] || 0) + near.reduce((x, id) => x + (b.pops[id] || 0), 0) - ((a.pops[W.id] || 0) + near.reduce((x, id) => x + (a.pops[id] || 0), 0)) || (a.id < b.id ? -1 : 1))[0];
      const from = near.filter((id) => id !== W.id).sort((a, b) => (L.pops[b] || 0) - (L.pops[a] || 0))[0];
      const m = from ? (L.pops[from] || 0) * 0.3 : 0;
      if (m >= 3) { L.pops[from] = r3(L.pops[from] - m); L.pops[W.id] = r3((L.pops[W.id] || 0) + m); addEvent(s, 'arrive', L.id, { region: W.id, from, watch: true }, false); return kind; }
    }
    if (kind === 'behave') { // くらし方：群れ（群れる傾きが上がる）か、季節のきびしい所なら冬ごもり／渡り
      const t = traits(top.genome), S = ctx.season?.r?.[g.id]?.W || 0, G = { ...top.genome };
      let how;
      if (S > 0.25 && t.winter === 'stay') { if (t.move >= COEF.wayMove && r.chance(0.5)) { G.roam = Math.max(G.roam ?? 0, COEF.wayMin + 0.12); G.winter = Math.min(G.winter ?? 0, G.roam - 0.05); how = 'migrate'; } else { G.winter = Math.max(G.winter ?? 0, COEF.wayMin + 0.12); G.roam = Math.min(G.roam ?? 0, G.winter - 0.05); how = 'sleep'; } }
      else { G.herd = Math.round(Math.min(1, (G.herd ?? 0) + 0.25) * 100) / 100; how = traits(G).social; }
      G.dna = { ...G.dna, ad: (G.dna.ad || 0) + 1 };
      if (traits(G).social !== t.social || traits(G).winter !== t.winter) { top.genome = G; addEvent(s, 'behave', top.id, { how, region: g.id, watch: true }, false); return kind; }
    }
    if (kind === 'plant') { // 草木：かわいた所は とげ・しめった所は 毒の色・しげった所は 高い木（一段のびる）
      const wet = ctx.wet(g), w = { thorn: 0.3 + (1 - wet), toxin: 0.3 + wet, tall: 0.2 + g.plantBiomass };
      const k2 = pickW(r, w), before = Math.floor((g[k2] || 0) * 3);
      if (before < 2) { g[k2] = r3(Math.min(1, (before + 1) / 3 + 0.05)); addEvent(s, 'plantGrow', 'p0', { kind: k2, region: g.id, watch: true }, false); return kind; }
    }
    if (kind === 'town') { // 町の発明（窓に出る町から・作り方は いつもの tryInvent）
      const c = towns.sort((a, b) => (b.buildings || 0) - (a.buildings || 0) || (a.id < b.id ? -1 : 1))[0], L = s.lineages.find((x) => x.id === c.lineageId && !x.extinct);
      if (L) {
        const t = traits(L.genome), pop = Object.values(L.pops).reduce((a, x) => a + x, 0);
        for (let i = 0; i < 3; i++) {
          const x = tryInvent(s, c, L, { pop, manip: t.manipulation, buoyant: t.buoyancy > 0.4, water: c.habitat === 'water' || t.aquatic > 0.5, hunted: false, want: null, wantW: 1 }, `pulse${i}`);
          if (x) { (c.techs || (c.techs = [])).push(x); addEvent(s, 'invent', c.id, { fn: x.fn, mat: x.mat, en: x.en, lv: x.lv, watch: true }, false); return kind; }
        }
      }
    }
  }
  return null;
}
