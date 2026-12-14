// 文明（03 の 7・ルール版4）：固定のタイプではなく、いくつかの軸の組み合わせで性質が決まる
//   手段 means：腕・触手・共生（手のかわり）・群れ swarm（1体の脳は小さいが、協調と数で考える＝群体の知性）
//   住み方 habitat：水べ・空・地下・陸（体から）＋ さすらう nomad（よく動く体で、すみかを作らない）
//   材料 material：まわりにある物×体から重みつきで（岩・殻・菌＝育てる建物・結晶）
//   エネルギーの道 energy：火・電気・命の力・結晶の共鳴・地熱・光（星の資源と体から重みつきで・ほかの町から伝わる）
//   技術 techLevel：えらんだ道の深さ。汚れ方は道でちがう（火と電気は汚れ、ほかは少ない）＝道で行く末が分かれる
//   町どうし：同じ地域にいると出会う → 知識と道が伝わる・かる性質どうしは争う・共生の強い町どうしはまざる
// 浮く建物は「低い重力＋浮遊鉱石＋浮く体か技術」のときだけ。滅びた町は遺跡になり、知識の痕跡を次へ残す
import { clamp, makeRng, rngHead } from '../core/rng.js';
import { COEF, NEIGHBORS } from './params.js';
import { addEvent } from './events.js';
import { tryInvent, fuseTech, techEffects, techGuard, techLevelOf, hasFn } from './tech.js';

export const ENERGY = ['fire', 'electric', 'bio', 'crystal', 'geo', 'sun'];
const DIRTY = { fire: 1.4, electric: 1, bio: 0.2, crystal: 0.3, geo: 0.5, sun: 0.1 }; // 道ごとの汚れ方
const pickW = (r, w) => { const ks = Object.keys(w).filter((k) => w[k] > 0); let x = r.next() * ks.reduce((a, k) => a + w[k], 0); for (const k of ks) { x -= w[k]; if (x <= 0) return k; } return ks[0]; };
// 系統を id で引く表（同じ id なら先の物）。12/9 夜：系統の列は後ろに足すか、まるごと作りなおすだけなので、同じ列なら前の表に足すだけ（同じ中身）
const LIDS = new WeakMap();
function lineageIndex(list) {
  let e = LIDS.get(list);
  if (!e || e.n > list.length) { e = { n: 0, m: new Map() }; LIDS.set(list, e); }
  for (; e.n < list.length; e.n++) { const l = list[e.n]; if (!e.m.has(l.id)) e.m.set(l.id, l); }
  return e.m;
}
const homeOf = (L) => { let a = null; for (const r in L.pops) { if (a === null) a = r || 'r1'; else if ((L.pops[r] || 0) > (L.pops[a] || 0)) a = r; } return a ?? 'r1'; }; // いちばん多い地域（12/12：配列を作らない・前の reduce と同じ）

// 12/12 軽く：発明の列から数える物（はたらきの数＝techEffects・段と汚れ方）は、列が変わった時だけ数えなおす（同じ値）
//   列が変わるのは「後ろに新しい物を足す」か「取りのぞく」だけ（civ.js・tech.js・pulse.js）なので、列そのもの・長さ・最後の物が同じなら中身も同じ
const TM = new WeakMap(), NONE = Object.freeze([]);
const sameList = (m, a) => !!m && m.a === a && m.n === a.length && m.last === a[a.length - 1];
function memoOf(c) { let m = TM.get(c); if (!m) TM.set(c, (m = { e: null, s: null })); return m; }
function effOf(c) { const m = memoOf(c), a = c.techs || NONE; if (!sameList(m.e, a)) m.e = { a, n: a.length, last: a[a.length - 1], v: techEffects(c) }; return m.e.v; }
function sumsOf(c) {
  const m = memoOf(c), a = c.techs;
  if (!sameList(m.s, a)) { let lv = 0, dsum = 0; for (const x of a) { lv = Math.max(lv, x.lv); dsum = dsum + (DIRTY[x.en] ?? 0.3); } m.s = { a, n: a.length, last: a[a.length - 1], lv, dsum }; } // 12/9 夜：段（techLevelOf）と汚れ方の合計（reduce と同じ順）を1回で
  return m.s;
}
export function updateCivs(s, d, ctx, k = 1) { // k：まとめて進めた tick の数（world.js の step）
  const p = s.planet, M = ctx.marks || {}, wi = M.wisdom || 0, pr = M.prosper || 0, ex = M.explore || 0; // ルール版9：知恵・繁栄・探求のしるし（world.js）
  // 町のある系統・ほろびてまもない系統（12/9 夜：系統ごとに町の列をさがさず1回で。この先の町の芽で変わるのは、その系統の物だけ）
  const rest = new Set(); for (const c of s.civs) if (c.state === 'alive' || s.tick - (c.ended ?? -1e9) < COEF.civRest) rest.add(c.lineageId);
  // 1. 文明の芽：条件を一定の期間みたした系統だけ（1体がかしこい・または群れで考える）
  let live0 = 0; for (const c of s.civs) if (c.state === 'alive') live0++;
  let wise = 0; const hold = s.wise ? COEF.wiseHold : 1; // ルール版12：かしこい命がいるか（町の前の 文明＝知恵 のボタン）。町の芽の条件の手前（wiseSap・wiseSwarm）・一度なったら少し下がっても そのまま（ボタンが ちらつかない）
  for (const L of ctx.alive) {
    const t = ctx.traits.get(L.id), pop = Math.min(ctx.total.get(L.id), ctx.lo?.get(L.id) ?? Infinity); // ずっと条件をみたしている時だけ（まとめて進める時は刻みのなかでいちばん少ない数）
    const has = rest.has(L.id); // ほろびた系統は、しばらく町を作らない
    let sw; const swarm = () => sw ?? (sw = L.genome.cooperation * (1 + COEF.herdCiv * (t.herd ?? 0) * (1 + 0.5 * (t.builder ?? 0))) * clamp(Math.log10(pop + 1) / 4, 0, 1)); // ルール版8：群れる命は協力と合わさって少し考えやすい（巣を作る命はもう少し）・12/12：要る時だけ数える（同じ値）
    if (!wise && (t.sapience >= COEF.wiseSap * hold || swarm() >= COEF.civSwarm * COEF.wiseSwarm * hold)) wise = 1;
    const ready = !has && t.manipulation >= (t.sapience >= COEF.civSapience ? 0.25 : 0.12) && (t.sapience >= COEF.civSapience || swarm() >= COEF.civSwarm) && pop >= COEF.civPopulation * (1 - COEF.prosperSeed * pr); // smart（かしこい か 群れで考える）・繁栄：町の芽が出やすい
    if (ready) s.civProgress[L.id] = (s.civProgress[L.id] || 0) + k * (1 + pr); else delete s.civProgress[L.id]; // 0 の系統は記録しない（セーブがふくらまない）
    if (s.civProgress[L.id] >= COEF.civTicks) {
      if (live0 >= COEF.civFoundMax) s.civProgress[L.id] = COEF.civTicks; // ルール版15：生きている町が civFoundMax より多い時は、新しい町は待つ（芽はそのまま）
      else { delete s.civProgress[L.id]; foundCiv(s, L, t, d); live0++; }
    }
  }
  s.wise = wise;
  // 2. 生きている文明の歩み
  let aliveN = 0; for (const c of s.civs) if (c.state === 'alive') aliveN++; // ルール版11：しずかな村は 町が civMax より多い時はつくらない・多すぎる時は しずかな村から遺跡に
  const LID = lineageIndex(s.lineages); // 系統を id で引く表（12/9：find のかわり・同じ物）
  const RG = new Map(); for (const x of p.regions) if (!RG.has(x.id)) RG.set(x.id, x); // 地域を id で引く表（12/12：find のかわり・同じ物）
  const stepRng = rngHead('civ-step', s.seed, s.tick); // makeRng('civ-step', s.seed, s.tick, c.id) と同じ（12/12：頭の hash を1回だけ）
  for (const c of s.civs) {
    if (c.state === 'ruin') { c.ruin = Math.round(clamp(c.ruin + 0.002 * k, 0, 1) * 1000) / 1000; continue; }
    const L = LID.get(c.lineageId);
    const pop = L && !L.extinct ? ctx.total.get(L.id) || 0 : 0, popHi = Math.max(pop, L && !L.extinct ? ctx.hi?.get(L.id) ?? 0 : 0); // 少ない日の判定は、刻みのなかでいちばん多い数で
    const eff = effOf(c), hs = eff.keep; // 12/9 夜：治す・すみかの数は、はたらきの数と1回で数える（発明はこの先の効きめまで変わらない）
    c.low = popHi < 40 * (1 - 0.4 * Math.min(1, (hs) / 4)) ? (c.low || 0) + k : 0; // 数が少ない日がつづいたら、ほろびる（すぐにはほろびない・治す／すみかの発明で少し強い）
    if (!L || L.extinct) { // ルール版11：系統がいなくなっても、子や親の系統・その地域で多い手のある命が町を うけつぐ（なければ遺跡に）
      const heir = heirOf(s, c, ctx);
      if (heir) { const from = c.lineageId; c.lineageId = heir.L.id; c.low = 0; c.dormant = null; addEvent(s, 'inherit', c.id, { from, to: heir.L.id, kin: heir.kin, watch: shownTown(s, c) }, false); continue; } // ルール版15：kin＝家族（子・親・きょうだい・まとまった先）がうけついだ（AI は言わない）
    }
    // ルール版11：しずかな村（数がもどるのを待つ）・消える前に うつる／もぐる／しずかな村になる（どれになるかは町と系統と土地の様子しだい）
    if (c.dormant != null) {
      const allPop = L && !L.extinct ? Object.values(L.pops).reduce((a, x) => a + x, 0) : 0;
      if (!L || L.extinct || allPop < 3 || s.tick - c.dormant > COEF.dormantMax || aliveN > COEF.civMax) { aliveN--; freeTame(s, c); c.state = 'ruin'; c.ended = s.tick; c.dormant = null; addEvent(s, 'ruin', c.id, { lineage: c.lineageId, tech: c.techLevel, watch: shownTown(s, c) }, true); continue; }
      c.wake = popHi >= COEF.revivePop ? (c.wake || 0) + k : 0;
      if (c.wake >= COEF.reviveHold) { c.dormant = null; c.wake = 0; c.low = 0; addEvent(s, 'revive', c.id, { watch: shownTown(s, c) }, false); }
      else { c.buildings = 1; continue; }
    }
    if (c.low >= COEF.civFade || !L || L.extinct) {
      const fate = L && !L.extinct ? civFate(s, c, L, ctx, aliveN < COEF.civMax) : null;
      if (fate) { c.low = 0; continue; }
      aliveN--; freeTame(s, c); c.state = 'ruin'; c.ended = s.tick;
      addEvent(s, 'ruin', c.id, { lineage: c.lineageId, tech: c.techLevel, watch: shownTown(s, c) }, true);
      continue;
    }
    // ルール版10：移住は、いちばん多い地域の数が今の町の地域の civMoveGap 倍をこえた時だけ（前はほぼ同じ数の2つの地域を数 tick ごとに行ったり来たりして、遠い時は毎回 知識が1割へっていた）
    const g = L.genome, t = ctx.traits.get(L.id), top = homeOf(L), want = !c.home || top === c.home || (L.pops[top] || 0) > (L.pops[c.home] || 0) * COEF.civMoveGap ? top : c.home;
    // ルール版15：ほかの地域が多いのが civMoveHold tick つづいた時だけ うつる（渡る命の季節の行き来で 町が行ったり来たりしない）
    if (want === c.home || !c.home) c.moveAt = null; else if (c.moveAt == null) c.moveAt = s.tick;
    const home = c.home && want !== c.home && s.tick - c.moveAt < COEF.civMoveHold ? c.home : want;
    if (home !== c.home) c.moveAt = null;
    if (c.home && home !== c.home) { // 移住（ルール版6）：系統のくらす場所が変わると、町もついていく。遠い移住（ちがう緯度・海と陸）は知識が少し失われる
      const far = (RG.get(home)?.band !== RG.get(c.home)?.band) || (RG.get(home)?.ocean !== RG.get(c.home)?.ocean);
      if (far) c.knowledge *= 0.9;
      c.moves = (c.moves || 0) + 1;
      freeTame(s, c); // ルール版17：遠くへうつる町は、家畜を置いていく（野生にもどる）
      addEvent(s, 'migrate', c.id, { from: c.home, to: home }, !s.history.some((e) => e.type === 'migrate'));
    }
    c.home = home;
    // ルール版11：気候に合わせた家（町の地域の気温と湿り気・しばらくつづいたら建てかえ）
    const hg = RG.get(c.home);
    if (hg) {
      const want = climOf(hg, ctx.wet ? ctx.wet(hg) : 0.5, c.clim);
      if (c.clim == null) c.clim = want;
      else if (want !== c.clim) { c.climAt = c.climAt ?? s.tick; if (s.tick - c.climAt >= COEF.climHold) { const from = c.clim; c.clim = want; c.climAt = null; addEvent(s, 'restyle', c.id, { from, to: want, watch: shownTown(s, c) }, false); } }
      else c.climAt = null;
    }
    // ルール版6：技術は発明の組み合わせ（tech.js）。段に終わりはない。はたらきごとの効きめ（ふえる・考える・きれいにする…）
    if (!c.techs) c.techs = []; if (!c.energies) c.energies = [c.energy];
    c.knowledge += (pop / 1000) * (0.4 + g.brainPotential) * 0.06 * (1 + g.cooperation) * (c.means === 'swarm' ? 1.3 : 1) * (1 + eff.knowledge) * (1 + COEF.wisdomKnow * wi) * k;
    const r = stepRng(c.id), rate = 0.012 * (0.5 + g.brainPotential) * clamp(pop / 300, 0.3, 2) * (1 + eff.knowledge) * (1 + COEF.wisdomInvent * wi) * (1 + COEF.exploreInvent * ex); // 知恵：発明が出やすい・探求（ルール版16）：調べに出て 発明が出やすい
    const tries = k === 1 ? (r.chance(rate) ? 1 : 0) : Math.min(4, Math.floor(rate * k + r.next()));
    const ctx2 = { pop, manip: t.manipulation, buoyant: t.buoyancy > 0.4, water: c.habitat === 'water' || t.aquatic > 0.5, hunted: ((ctx.hunted instanceof Map ? ctx.hunted.get(L.id) : ctx.hunted?.[L.id]) || 0) > 1, want: ctx.want, wantW: ctx.wantW, explore: ex };
    for (let i = 0; i < tries; i++) {
      const x = tryInvent(s, c, L, ctx2);
      if (!x) continue;
      c.techs.push(x);
      const best = Math.max(0, ...s.civs.filter((o) => o !== c).map((o) => techLevelOf(o)), s.techMax || 0);
      addEvent(s, 'invent', c.id, { fn: x.fn, mat: x.mat, en: x.en, lv: x.lv }, !s.history.some((e) => e.type === 'invent') || (x.lv > best && x.lv >= 4)); // はじめての発明と、星でいちばん高い段だけ歴史に
      s.techMax = Math.max(s.techMax || 0, x.lv);
    }
    // 弱った町は技術を失う（遺跡にのこる＝あとで再発見されうる）
    if (c.low > 0 && c.techs.length && r.chance(Math.min(1, 0.03 * k))) { const lost = c.techs.splice(r.int(0, c.techs.length - 1), 1)[0]; (c.lost || (c.lost = [])).push(lost); }
    if (c.techs.length > COEF.maxTechs) (c.lost || (c.lost = [])).push(...c.techs.splice(0, c.techs.length - COEF.maxTechs)); // 古い発明は記録だけに（処理の上限）
    if (c.lost && c.lost.length > COEF.maxTechs) c.lost.splice(0, c.lost.length - COEF.maxTechs);
    const { lv, dsum } = sumsOf(c);
    if (lv > c.techLevel) { c.techLevel = lv; addEvent(s, 'tech', c.id, { level: lv, energy: c.energy }, false); }
    c.techLevel = lv;
    c.buildings = clamp(Math.floor(pop / (120 * (1 - COEF.prosperBuild * pr))), 1, 16); // ルール版23：繁栄のしるしの間は 大きな町（見た目と どの町が大きいか だけ）
    const fly = (d.gravity < 0.8 && p.floatMineral > 0.3 && (t.buoyancy > 0.4 || eff.fly || lv >= 3)) || (c.home === 'r8' && p.rare === 'floatRocks' && lv >= 1) || (eff.fly && p.floatMineral > 0.15); // 浮かぶ岩の島の町・飛ぶ発明
    if (fly && !c.floatTech) addEvent(s, 'float', c.id, {}, true);
    c.floatTech = fly;
    const dirty = c.techs.length ? dsum / c.techs.length : DIRTY[c.energy] ?? 1; // 使っているエネルギーで汚れ方がちがう
    const emit = COEF.pollutionRate * Math.min(6, lv) * (pop / 1000) * dirty * k;
    p.pollution += emit;
    if (eff.clean) p.pollution *= (1 - eff.clean) ** k; // きれいにする発明
    // ルール版18：けむり（汚れ方の2乗＝火と電気の町ほど・光や結晶の町はほとんどない）は空にたまって星をあたためる（p.smoke → world.js の targetTemp）。
    //   きれいにする発明があると へる。すすは町の手入れする土地と、そのとなりの陸を暗くする（g.soot → 明るい色の子が見つかりやすい）
    const sm = emit * dirty * (1 - Math.min(0.8, (eff.clean || 0) * COEF.cleanSmoke));
    if (sm > 0) p.smoke = Math.round(((p.smoke || 0) + COEF.smokeUp * sm) * 1e6) / 1e6;
    s.civBoost = s.civBoost || {}; s.civBoost[L.id] = eff.births + COEF.prosperBirth * pr; // 繁栄：町の系統はもっとふえやすい // 町の系統はふえやすい（world.js の出生）
    // 歴史の継承（ルール版6）：同じ場所かとなりの遺跡から、古い発明を再発見する（調べる発明があると見つけやすい）
    if (r.chance(Math.min(1, 0.0015 * k * (1 + eff.rediscover) * (1 + COEF.exploreRuin * ex)))) { // 探求：遺跡を見つけやすい
      const near = s.civs.filter((o) => o.state === 'ruin' && (o.home === c.home || (NEIGHBORS[c.home] || []).includes(o.home)) && [...(o.techs || []), ...(o.lost || [])].length);
      if (near.length) {
        const o = r.pick(near), pool = [...(o.techs || []), ...(o.lost || [])].filter((x) => !c.techs.some((y) => y.sig === x.sig));
        if (pool.length) { const x = r.pick(pool); c.techs.push({ ...x, id: `${c.id}.${(c.nextTech = (c.nextTech || 0) + 1)}`, got: o.id, t: s.tick }); addEvent(s, 'rediscover', c.id, { from: o.id, fn: x.fn, lv: x.lv }, !s.history.some((e) => e.type === 'rediscover')); }
      }
    }
    // ルール版9：前の星の遺跡（地層の下・s.oldRuins）を調べると、古い知恵がよみがえる（調べる発明と探求で見つけやすい）
    if (s.oldRuins?.length && r.chance(Math.min(1, 0.0008 * k * (1 + eff.rediscover) * (1 + COEF.exploreRuin * ex)))) {
      const o = r.pick(s.oldRuins), pool = (o.techs || []).filter((x) => !c.techs.some((y) => y.sig === x.sig));
      if (pool.length) {
        const x = r.pick(pool);
        c.techs.push({ ...x, id: `${c.id}.${(c.nextTech = (c.nextTech || 0) + 1)}`, got: `old${o.cycle}`, t: s.tick });
        c.knowledge += (o.knowledge || 0) * 0.05;
        addEvent(s, 'rediscover', c.id, { old: o.cycle, fn: x.fn, lv: x.lv }, !s.history.some((e) => e.type === 'rediscover' && e.tags?.old === o.cycle));
      }
    }
    // 町のあった土地（ルール版6）：町が大きく技術が進むほど、その地域の土地が変わる（あとまで残り、ゆっくりもどる）
    const hr = RG.get(c.home);
    if (hr) hr.scar = Math.round(clamp((hr.scar || 0) + 0.0002 * k * Math.min(6, lv + 1) * Math.min(2, pop / 500), 0, 1) * 1e5) / 1e5;
    const lr = landOf(c, L, RG);
    if (lr) { // ルール版17：町の手入れが土地に残る（畑・ため池・石の道・木を切る）。大きい町ほど速い。浅い海の町は いちばん多くすむ岸の土地を（深い海の町は なし）
      const sz = 0.5 * Math.min(2, pop / 500) * k, up = (key, w) => { if (w > 0) lr[key] = Math.round(clamp((lr[key] || 0) + COEF.landUp * sz * w * (1 - (lr[key] || 0)), 0, 1) * 1e6) / 1e6; };
      up('field', hasFn(c, 'grow') ? 1 : hasFn(c, 'food') ? 0.6 : 0);
      up('pond', hasFn(c, 'water') ? 0.7 : 0);
      up('road', hasFn(c, 'carry') || hasFn(c, 'move') ? 0.6 : 0);
      up('cut', lr.plantBiomass > 0.05 && (c.material === 'wood' || c.energy === 'fire' || (c.energies || []).includes('fire')) ? 0.8 : 0);
      if (sm > 0) { // ルール版18：すす（町の土地と、となりの陸は その半分）
        const so = (g, w) => { if (g && !g.ocean) g.soot = Math.round(clamp((g.soot || 0) + COEF.sootUp * sm * w * (1 - (g.soot || 0)), 0, 1) * 1e6) / 1e6; };
        so(lr, 1); for (const id of NEIGHBORS[lr.id] || []) so(RG.get(id), 0.5);
      }
      if (hasFn(c, 'grow') || hasFn(c, 'food')) tameOf(s, c, ctx, LID, lr.id); else if (c.tame) freeTame(s, c); // 育てる・食の町は家畜をかう
      if (c.tame) (s.tameB || (s.tameB = {}))[c.tame] = c.tameAt;
    }
  }
  // 3. 町どうし（同じ地域にいる生きている町の組）：出会い・知識と道が伝わる・争い・まざる
  const alive = s.civs.filter((c) => c.state === 'alive' && c.home);
  s.civMet = s.civMet || {};
  const tradeRng = rngHead('civ-trade', s.seed, s.tick), meetRng = rngHead('civ-meet', s.seed, s.tick); // makeRng と同じ並び（12/12）
  const NBC = new Map(), nb = (id) => { let v = NBC.get(id); if (!v) NBC.set(id, (v = id === 'r8' ? p.rareNb || [] : [...(NEIGHBORS[id] || []), ...(p.rareNb?.includes(id) ? ['r8'] : [])])); return v; }; // 12/9 夜：この歩のあいだ同じなので1回だけ
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    const a = alive[i], b = alive[j];
    if (a.home !== b.home) { // 交易（ルール版6）：となりの地域の町どうしは、かる性質どうしでなければ品物と知識をやりとりする（材料がふえ、エネルギーの道も伝わる）
      if (!nb(a.home).includes(b.home) || a.techLevel < 1 || b.techLevel < 1) continue;
      const La = LID.get(a.lineageId), Lb = LID.get(b.lineageId);
      if (!La || !Lb || (La.genome.meat > 0.5 && Lb.genome.meat > 0.5)) continue;
      const key = `${a.id}-${b.id}:trade`;
      if (!s.civMet[key]) { s.civMet[key] = s.tick; addEvent(s, 'trade', a.id, { other: b.id }, !s.history.some((e) => e.type === 'trade')); }
      const [hi, lo] = a.knowledge >= b.knowledge ? [a, b] : [b, a];
      lo.knowledge += (hi.knowledge - lo.knowledge) * COEF.civTrade * k * (1 + COEF.exploreMeet * ex);
      for (const [x, y] of [[a, b], [b, a]]) { const m = x.imports || (x.imports = []); if (y.material !== x.material && !m.includes(y.material)) m.push(y.material); }
      const tr = tradeRng(key);
      shareTech(tr, hi, lo, 0.002 * k * (1 + COEF.exploreMeet * ex)); // 探求：交易で伝わりやすい
      if (tr.chance(Math.min(1, 0.0005 * k))) { const f = fuseTech(s, hi, lo); if (f) { hi.techs.push(f); addEvent(s, 'fuseTech', hi.id, { fn: f.fn, lv: f.lv }, !s.history.some((e) => e.type === 'fuseTech')); } }
      continue;
    }
    const key = `${a.id}-${b.id}`, La = LID.get(a.lineageId), Lb = LID.get(b.lineageId);
    if (!La || !Lb) continue;
    const r = meetRng(key);
    if (!s.civMet[key]) { s.civMet[key] = s.tick; addEvent(s, 'contact', a.id, { other: b.id }, !s.history.some((e) => e.type === 'contact')); }
    const [hi, lo] = a.knowledge >= b.knowledge ? [a, b] : [b, a];
    lo.knowledge += (hi.knowledge - lo.knowledge) * COEF.civShare * k * (1 + COEF.exploreMeet * ex); // 知識が伝わる（探求で速く）
    if (hi.energy !== lo.energy && r.chance(Math.min(1, 0.002 * k))) { lo.energy = hi.energy; addEvent(s, 'adopt', lo.id, { energy: hi.energy, from: hi.id }, false); }
    for (const x of hi.energies || []) if (!(lo.energies || (lo.energies = [])).includes(x) && r.chance(Math.min(1, 0.002 * k))) lo.energies.push(x);
    shareTech(r, hi, lo, 0.004 * k * (1 + COEF.exploreMeet * ex));
    const fierce = La.genome.meat > 0.5 && Lb.genome.meat > 0.5, tight = (RG.get(a.home)?.plantBiomass ?? 1) < 0.2;
    if (fierce || (tight && Math.max(La.genome.meat, Lb.genome.meat) > 0.35)) { // 争い：どちらの数もへる（弱い方が多くへる）
      for (let w = 0; w < 2; w++) { const L = w ? Lb : La, c = w ? b : a; L.pops[a.home] = Math.round((L.pops[a.home] || 0) * (1 - (c === lo ? 0.006 : 0.003) * (1 - techGuard(c)) * k) * 1000) / 1000; } // 守る発明で、へりにくい
      if (!s.civMet[`${key}:war`]) { s.civMet[`${key}:war`] = s.tick; addEvent(s, 'war', a.id, { other: b.id }, true); }
    } else if (La.genome.symbiosis > 0.5 && Lb.genome.symbiosis > 0.5 && !a.blend && !b.blend) { // まざる：たがいの形と色がまじる町に
      a.blend = b.cultureSeed; b.blend = a.cultureSeed;
      addEvent(s, 'merge', a.id, { other: b.id }, true);
      for (const [x, y] of [[a, b], [b, a]]) { const f = fuseTech(s, x, y); if (f) { (x.techs || (x.techs = [])).push(f); addEvent(s, 'fuseTech', x.id, { fn: f.fn, lv: f.lv }, !s.history.some((e) => e.type === 'fuseTech')); } } // まざった町は、2つの技術から新しい発明
    }
  }
}

// 発明が伝わる（出会った町・交易の町）：知っている方から、知らない発明を1つ
function shareTech(r, hi, lo, chance) {
  if (!hi.techs?.length || !r.chance(Math.min(1, chance))) return;
  const x = r.pick(hi.techs);
  if (!(lo.techs || (lo.techs = [])).some((t) => t.sig === x.sig)) lo.techs.push({ ...x, id: `${lo.id}.${(lo.nextTech = (lo.nextTech || 0) + 1)}`, got: hi.id });
}

// 遺跡が多すぎるときは、古い物から「受けつがれる知識」にまとめる（記録の上限・世界の可能性はせばめない）
export function compactRuins(s) {
  // ルール版6：記録の上限（セーブが長い時間でふくらまない）。いない町どうしの出会いの記録・0 の町の進みを消す・遺跡の発明は少しだけ残す
  if (s.civMet && s.tick % 600 === 0) { const ids = new Set(s.civs.map((c) => c.id)); for (const k of Object.keys(s.civMet)) { const [a, b] = k.split(':')[0].split('-'); if (!ids.has(a) || !ids.has(b)) delete s.civMet[k]; } }
  for (const c of s.civs) if (c.state === 'ruin' && c.techs && (c.techs.length + (c.lost?.length || 0)) > COEF.ruinTechs) { const all = [...c.techs, ...(c.lost || [])].sort((a, b) => b.lv - a.lv); c.techs = all.slice(0, COEF.ruinTechs); c.lost = []; }
  const ruins = s.civs.filter((c) => c.state === 'ruin');
  if (ruins.length <= COEF.maxRuins) return;
  const drop = new Set(ruins.slice(0, ruins.length - COEF.maxRuins).map((c) => c.id));
  for (const c of s.civs) if (drop.has(c.id)) { s.legacy = (s.legacy || 0) + c.knowledge * 0.2 * (1 - c.ruin); s.knowTop = Math.max(s.knowTop || 0, c.knowledge || 0); } // ルール版10：消える遺跡の知識も「いちばん物知り」に数える
  s.civs = s.civs.filter((c) => !drop.has(c.id));
}

function foundCiv(s, L, t, d) {
  const p = s.planet, n = s.nextCiv++, g = L.genome, r = makeRng('civ', s.seed, n);
  const hands = (g.dna.armDev ?? 0) >= 0.25, plants = p.regions.reduce((a, x) => a + x.plantBiomass, 0) / p.regions.length;
  const has = (m) => p.choice === m || p.accent === m;
  const means = t.sapience < COEF.civSapience ? 'swarm' : hands ? 'arms' : (g.dna.tentacleDev ?? 0) * 0.8 >= 0.25 ? 'tentacle' : 'symbiosis';
  // ルール版5：町を作った場所（地域）も材料・エネルギー・くらし方に効く。めったに出ない地形では、その地形の物を使う
  const home = homeOf(L), hk = p.regions.find((x) => x.id === home)?.kind || 'land', rare = home === 'r8' ? p.rare : null;
  // 材料：まわりにある物×体（水の体は殻・共生と植物は菌＝育てる建物・浮遊鉱石は結晶・岩の星は石）
  const material = pickW(r, { stone: 1 + (has('rock') ? 1 : 0), shell: t.aquatic * 2.5 + (hk === 'coast' ? 0.6 : 0), fungus: g.symbiosis * 2 + plants * 1.2 + (means === 'symbiosis' ? 1 : 0) + (rare === 'mushroomValley' ? 4 : 0), crystal: p.floatMineral * 3 + (has('mystic') ? 1 : 0) + (rare === 'crystalForest' ? 4 : 0) });
  // エネルギーの道：星の資源と体から（電気だけが道ではない）
  let energy = pickW(r, {
    fire: d.o2ratio > 0.12 ? 1 + plants : 0.05, electric: (has('rock') ? 1 : 0.3) * t.manipulation, bio: g.symbiosis * 1.5 + plants * 0.5,
    crystal: p.floatMineral * 2.5 + (rare === 'crystalForest' ? 3 : 0) + (rare === 'glowLake' ? 1.5 : 0), geo: p.internalHeat * 1.5 + (p.rugged || 0) + (hk === 'deep' ? 2 : 0), sun: d.light * 0.6 + g.photo * 1.5 + (rare === 'glowLake' ? 1 : 0),
  });
  if (rare === 'mushroomValley') energy = r.chance(0.6) ? 'bio' : energy; // キノコの谷：命の力
  // ルール版10：受けつぐ知識は、いちばん物知りだった町（今の町・遺跡・前に見た s.knowTop）より多くしない
  //   （前は12の遺跡の2割ずつを足すので、町ができては ほろびるたびに ふくらみ、10時間で10倍ほど＝いつか Infinity になって危機を防げなくなった）
  const top = s.civs.reduce((a, c) => Math.max(a, c.knowledge || 0), s.knowTop || 0);
  s.knowTop = top;
  const legacy = Math.min(top, (s.legacy || 0) * 0.5 + s.civs.filter((c) => c.state === 'ruin').reduce((a, c) => a + c.knowledge * 0.2 * (1 - c.ruin), 0));
  const c = {
    id: `C${n}`, lineageId: L.id, born: s.tick, ended: null, cultureSeed: `${s.seed}-C${n}`,
    material, hands, means, energy,
    // くらす所は、その生き物の体から（水にすむ・浮く・脚がない → 水べ・空・穴）。建物の土台と形の表に使う
    // ルール版5：海の町は水べ、陸の町は体しだい（泳ぐ体でも脚で陸にいれば陸の町）・浮かぶ岩の島は空
    habitat: hk === 'sea' || hk === 'deep' || (hk === 'coast' && t.aquatic > 0.6 && (t.legs ?? 0) < 0.25) ? 'water' : t.buoyancy > 0.5 || rare === 'floatRocks' ? 'sky' : (t.legs ?? 1) < 0.2 && t.aquatic < 0.6 ? 'burrow' : t.aquatic > 0.6 && (t.legs ?? 0) < 0.2 ? 'water' : 'land',
    nomad: t.mobility > 0.7 && g.builder < 0.35 && r.chance(0.6), // よく動く体ですみかを作らない → 町ごとさすらう
    floatTech: false, knowledge: legacy, techLevel: 0, buildings: 1, state: 'alive', ruin: 0, home, techs: [], energies: [energy],
  };
  if (s.lore) { c.lore = s.lore; c.knowledge += COEF.loreKnow * s.lore; s.lore = 0; } // ルール版12：町の前の知恵 → この町の向き（tech.js の needs）と はじめの知識
  s.civs.push(c);
  addEvent(s, 'civ', c.id, { lineage: L.id, material, means: c.means, energy, nomad: c.nomad }, true);
}

// ルール版11：町の地域の気候 → 家の作り（hot 暑い・cold 寒い・wet しめった・dry かわいた・mild おだやか）。境い目では前の物を少し長く
export function climOf(g, wet, prev = null) {
  const T = g.temperature, gap = COEF.climGap;
  if (T > COEF.climHot + (prev === 'hot' ? -gap : gap)) return 'hot';
  if (T < COEF.climCold + (prev === 'cold' ? gap : -gap)) return 'cold';
  if (wet > COEF.climWet + (prev === 'wet' ? -0.05 : 0.05)) return 'wet';
  if (!g.ocean && wet < COEF.climDry + (prev === 'dry' ? 0.05 : -0.05)) return 'dry';
  return 'mild';
}
// ルール版11：数が少ない日がつづいた町の行く先（消える前に）。どれもなければ遺跡に
//   うつる：系統がほかの地域に civMovePop より多い／もぐる：地上の気温が合わない・陸の町・手か脚がある／しずかな村：系統がまだ dormantPop より多い
// ルール版17：育てる町は、そのそばで草を食べる命を1つ家畜にする（町の系統・植物と結晶の体・水の体・大きすぎ／小さすぎはのぞく。いちばん多い子・同じなら id の小さい方）
// 町が手入れする土地（陸と岸はその地域・浅い海の町は いちばん多くすむ岸〈同じなら温帯〉・深い海の町は なし）
const COASTS = ['r5', 'r4', 'r6'];
function landOf(c, L, RG) {
  const h = RG.get(c.home);
  if (!h) return null;
  if (!h.ocean) return h;
  if (h.kind === 'deep' || c.home === 'r7') return null;
  let best = null, bp = -1;
  for (const id of COASTS) { const g = RG.get(id), v = L ? L.pops[id] || 0 : 0; if (g && v > bp) { best = g; bp = v; } }
  return best;
}
function tameOf(s, c, ctx, LID, at) {
  const T = c.tame && LID.get(c.tame);
  if (T && !T.extinct && c.tameAt === at && (T.pops[at] || 0) >= COEF.tamePop * 0.5) return;
  if (c.tame) freeTame(s, c); // 前の家畜は、その土地で野生にもどる
  let best = null, bp = 0;
  for (const o of ctx.alive) {
    if (o.id === c.lineageId || o.extinct) continue;
    const t = ctx.traits.get(o.id), op = o.pops[at] || 0, plan = o.genome.dna.bodyPlan;
    if (!t || op < COEF.tamePop || t.meat > 0.35 || t.size < 0.15 || t.size > 0.85 || t.aquatic > 0.6 || plan === 'plantoid' || plan === 'crystal') continue;
    if (op > bp || (op === bp && best && o.id < best.id)) { best = o; bp = op; }
  }
  const prev = c.tame || null; c.tame = best ? best.id : null; c.tameAt = best ? at : null;
  if (best && best.id !== prev) addEvent(s, 'tame', best.id, { civ: c.id, watch: shownTown(s, c) }, !s.history.some((e) => e.type === 'tame'));
}
// ルール版17：町が遺跡になる・遠くへうつる時、家畜は その土地に のこって野生にもどる（world.js が新しい系統「ノラ〇〇」にする）
function freeTame(s, c) {
  if (!c.tame || !c.tameAt) { c.tame = null; c.tameAt = null; return; }
  (s.noraQ || (s.noraQ = [])).push({ lid: c.tame, home: c.tameAt, civ: c.id });
  c.tame = null; c.tameAt = null;
}

function civFate(s, c, L, ctx, room = true) { // room：しずかな村をつくれる（町が多すぎない）
  const p = s.planet, t = ctx.traits.get(L.id) || {}, pops = L.pops;
  let best = null; for (const r in pops) if (r !== c.home && (pops[r] || 0) >= COEF.civMovePop && pops[r] > 2 * (pops[c.home] || 0) && (!best || pops[r] > pops[best])) best = r;
  if (best) {
    const from = c.home, a = p.regions.find((x) => x.id === from), b = p.regions.find((x) => x.id === best);
    if (a && b && (a.band !== b.band || a.ocean !== b.ocean)) c.knowledge *= 0.9;
    freeTame(s, c); c.home = best; c.moves = (c.moves || 0) + 1;
    addEvent(s, 'migrate', c.id, { from, to: best, fate: 'move', watch: shownTown(s, c) }, !s.history.some((e) => e.type === 'migrate'));
    return 'move';
  }
  const hg = p.regions.find((x) => x.id === c.home), tc = L.genome.tempCenter ?? 15, tw = L.genome.tempWidth ?? 20;
  if (hg && !hg.ocean && c.habitat !== 'burrow' && c.habitat !== 'water' && c.habitat !== 'sky' && Math.abs(hg.temperature - tc) > tw * 0.45 && Math.max(t.legs || 0, t.manipulation || 0) > 0.3) {
    const from = c.habitat || 'land'; c.habitat = 'burrow';
    addEvent(s, 'dig', c.id, { from, hot: hg.temperature > tc, watch: shownTown(s, c) }, false);
    return 'dig';
  }
  const all = Object.values(pops).reduce((a, x) => a + x, 0);
  if (room && all >= COEF.dormantPop) { const w = shownTown(s, c); c.dormant = s.tick; c.wake = 0; c.buildings = 1; addEvent(s, 'dormant', c.id, { watch: w }, false); return 'dormant'; }
  return null;
}

// ルール版11：町を うけつぐ系統（いなくなった系統の子・親・きょうだい → その地域に多い手のある命）。町のある系統はのぞく
function heirOf(s, c, ctx) {
  const gone = s.lineages.find((x) => x.id === c.lineageId), kin = new Set([c.lineageId, gone?.parentId, gone?.mergedInto].filter(Boolean));
  const busy = new Set(s.civs.filter((o) => o !== c && o.state === 'alive').map((o) => o.lineageId));
  let best = null, bw = 0, bf = 1;
  for (const L of ctx.alive) {
    if (L.extinct) continue;
    const t = ctx.traits.get(L.id); if (!t) continue;
    const here = L.pops[c.home] || 0, family = L.id === gone?.mergedInto ? 4 : kin.has(L.parentId) || kin.has(L.id) ? 2 : 1;
    if (here < 10 || (family === 1 && t.manipulation < 0.12 && t.sapience < 0.3)) continue;
    const w = here * family * (busy.has(L.id) ? 0.5 : 1); // 町のある系統も うけつげる（ひとつの種に町がいくつか）
    if (w > bw) { best = L; bw = w; bf = family; }
  }
  return best && { L: best, kin: bf > 1 };
}

// ルール版11：窓に出る町か（src/view/land/town.js と同じ：生きている大きな町3つ＋いちばん新しい遺跡）→ AI が話すか
export function shownTown(s, c) {
  if (c.state === 'ruin') return s.civs.filter((o) => o.state === 'ruin').at(-1) === c;
  const alive = s.civs.filter((o) => o.state === 'alive').sort((a, b) => (b.buildings || 0) - (a.buildings || 0) || (a.id < b.id ? -1 : 1));
  return alive.slice(0, 3).includes(c);
}
