// 生き物どうしの関係（ルール版4）：決まったイベントではなく、1 tick ごとの出生と死の式に入る項
//   すみ分け：生き方（食べ方・大きさ・水・空・光合成・好きな気温）が近いほど、同じ場所で押し合う
//   食べる・食べられる：かる側は、見つけられて・追いつけて・守りの弱い・自分より小さい（群れなら大きくても）相手を食べる
//   毒と警告色：毒のある目立つ系統はさけられる。毒のない系統でも、その色と模様に似ていれば少しさけられる＝擬態
//   共生と寄生：共生の強い系統は、同じ場所でいちばん多い系統を相手にする（たすけあう／すみつく）
// どれも「どの系統がどうなるか」は決めていない。決めるのは法則だけ。計算は系統の組×地域で軽い
import { clamp } from '../core/rng.js';
import { COEF } from './params.js';

const hueDist = (a, b) => { const d = Math.abs((a ?? 0) - (b ?? 0)) % 360; return Math.min(d, 360 - d) / 180; };

// 2つの系統の生き方の近さ（0〜1・同じなら1）
function overlap(a, b, ga, gb) {
  const t = (ga.tempCenter - gb.tempCenter) / 35;
  const e = (2.2 * (a.meat - b.meat)) ** 2 + (1.6 * (a.size - b.size)) ** 2 + (1.5 * (a.aquatic - b.aquatic)) ** 2 + (1.5 * (a.buoyancy - b.buoyancy)) ** 2 + (2 * (a.photo - b.photo)) ** 2 + t * t;
  return Math.exp(-e);
}
// i が j をどれだけ食べやすいか（0〜1）。毒・擬態でさける分は avoid で別に
function catchable(a, b, ga) {
  const big = b.size <= a.size * (1.25 + 0.6 * ga.cooperation) ? 1 : 0.15; // 群れでかると大きな相手も
  const find = 0.35 + 0.65 * a.detect, hide = b.camo * 0.5 * (1 - a.detect * 0.7);
  const escape = clamp(0.5 + b.speed - a.speed, 0, 1) * 0.6, guard = b.defense * 0.7;
  const medium = b.aquatic > 0.6 && a.aquatic < 0.3 && a.buoyancy < 0.4 ? 0.25 : 1; // 水の中の相手は、泳げない・飛べない側には取りにくい
  const herd = 1 - COEF.herdGuard * (b.herd ?? 0) * (1 - 0.5 * ga.cooperation); // ルール版8：群れは数で守る（群れでかる相手には少し弱い）
  return big * find * (1 - hide) * (1 - escape) * (1 - guard) * medium * herd;
}
// ルール版8：自分どうしの押し合い（群れるほど混みやすい・巣を作る体は少しまし）
const selfCrowd = (t) => 1 + COEF.herdCrowd * (t.herd ?? 0) * (1 - 0.6 * (t.builder ?? 0));
const looksLike = (da, db) => clamp(1 - hueDist(da.hue, db.hue) * 3, 0, 1) * (da.pattern === db.pattern ? 1 : 0.6);

// alive：生きている系統・tr：traits・regions：地域の id。もどり値は系統ごと・地域ごとの項
// pairs：体どうしの相性（押し合う・かれる）は数によらないので、同じ歩のなかで数だけ変えて計算しなおす時は前の物を使う（ルール版7）
// sea：地域ごとの季節の強さ amp・雨季と乾季の強さ wet・冬と乾季のきびしさ S（ルール版8・nature.js の seasonMap）。冬のすごし方がちがうと押し合いが弱い（時間のすみ分け）・ねむる命は冬と乾季に隠れてかられにくい
let PAIR_CACHE = null;
// 体どうしの相性（数によらない）：押し合う ov・かれる vul・見た目の近さ look（12/9 夜：地域ごとに looksLike を計算しなおさない・同じ値）
function pairsOf(G, T, pairs) {
  const n = G.length;
  if (pairs?.ov) { if (!pairs.look) pairs.look = lookOf(G); return pairs; }
  // 12/9：同じ系統の顔ぶれ（同じゲノムと派生値・同じ順）なら、前の歩の相性をそのまま使う（ゲノムは変えないので同じ値。1 tick ずつの時は系統が変わる時だけ計算）
  const c = PAIR_CACHE;
  if (c && c.G.length === n && c.G.every((g, i) => g === G[i] && c.T[i] === T[i])) return c.pairs;
  // 12/9 夜：顔ぶれが少し変わった時は、前の顔ぶれにもいた系統どうしの値を写す（同じゲノムと派生値の組なら同じ式で同じ値）。新しい系統の組だけ計算
  const at = new Int32Array(n).fill(-1);
  if (c) { const was = new Map(); c.G.forEach((g, k) => { if (!was.has(g)) was.set(g, k); }); for (let i = 0; i < n; i++) { const k = was.get(G[i]); if (k !== undefined && c.T[k] === T[i]) at[i] = k; } }
  const same = (i, j) => at[i] >= 0 && at[j] >= 0 && (i === j) === (at[i] === at[j]); // 前の表の同じ組（同じ系統どうしかどうかも同じ）
  // 12/9 夜：表は i×n＋j の1本（行ごとに作らない・値は前と同じ Float32）
  const ov = new Float32Array(n * n), vul = new Float32Array(n * n), look = new Float64Array(n * n), m = c ? c.G.length : 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const q = i * n + j;
    if (same(i, j)) { const a = at[i] * m + at[j]; ov[q] = c.pairs.ov[a]; vul[q] = c.pairs.vul[a]; if (i !== j) look[q] = c.pairs.look[a]; continue; }
    ov[q] = i === j ? selfCrowd(T[i]) : overlap(T[i], T[j], G[i], G[j]);
    vul[q] = i === j || T[i].meat < 0.3 ? 0 : catchable(T[i], T[j], G[i]);
    if (i !== j) look[q] = looksLike(G[i].dna, G[j].dna);
  }
  const out = { ov, vul, look };
  PAIR_CACHE = { G, T, pairs: out };
  return out;
}
function lookOf(G) {
  const n = G.length, look = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) if (k !== j) look[j * n + k] = looksLike(G[j].dna, G[k].dna);
  return look;
}

// 前からの形（系統の id ごと・地域の id ごとの物）。テストや外から使う時はこちら。中身は relationsIx と同じ計算
export function relations(alive, tr, regions, prevHost = {}, pairs = null, sea = null) {
  const ids = alive.map((L) => L.id), T = ids.map((id) => tr.get(id)), G = alive.map((L) => L.genome), R = regions.length;
  const P = alive.map((L) => { const a = new Float64Array(R); for (let ri = 0; ri < R; ri++) a[ri] = L.pops[regions[ri]] || 0; return a; });
  const amp = regions.map((r) => Math.max(sea?.amp?.[r] || 0, sea?.wet?.[r] || 0)), W = regions.map((r) => sea?.S?.[r] || 0);
  const x = relationsIx(ids, G, T, P, R, prevHost, pairs, amp, W);
  const out = { crowd: {}, prey: {}, kill: {}, hurt: {}, symB: {}, symD: {}, host: x.host, mimic: {}, hunted: {}, pairs: x.pairs };
  ids.forEach((id, i) => {
    for (const k of ['crowd', 'prey', 'kill', 'hurt', 'symB', 'symD']) { const o = (out[k][id] = {}); for (let ri = 0; ri < R; ri++) o[regions[ri]] = x[k][i * R + ri]; }
    out.mimic[id] = x.mimic[i]; out.hunted[id] = x.hunted[i];
  });
  return out;
}

// 12/9 夜：番号の表で計算する本体（系統の物や地域の物を作らない・計算の順と値は前と同じ）
//   ids・G・T：系統の id・ゲノム・派生値（同じ順）。P[i][ri]：系統 i の地域 ri の数（足りない所・NaN は 0 とみなす＝前の `|| 0`）。R：地域の数
//   amp[ri]・W[ri]：季節の強さ（気温か雨の大きい方）・冬と乾季のきびしさ。もどり値の crowd・prey・kill・hurt・symB・symD は i×R＋ri の表
//   slot：0 か 1 なら、もどり値の表をその番の使いまわしの表に書く（world.js の step が、歩のはじめ＝0・刻みごと＝1 で使う。前の同じ番の中身は消える）
const BUF = [null, null];
let SCR = null; // 中だけで使う表（毎回ぜんぶ書くか 0 にしてから使う）
function bufOf(slot, NR, n) {
  let b = slot == null ? null : BUF[slot];
  if (!b || b.crowd.length < NR || b.mimic.length < n) {
    const m = Math.max(NR, 1), k = Math.max(n, 1);
    b = { crowd: new Float64Array(m), prey: new Float64Array(m), kill: new Float64Array(m), hurt: new Float64Array(m), symB: new Float64Array(m), symD: new Float64Array(m), mimic: new Float64Array(k), hunted: new Float64Array(k) };
    if (slot != null) BUF[slot] = b;
  } else { b.mimic.fill(0); b.hunted.fill(0); }
  return b;
}
export function relationsIx(ids, G, T, P, R, prevHost = {}, pairs = null, amp = null, W = null, slot = null) {
  const n = ids.length, pr = pairsOf(G, T, pairs), ov = pr.ov, vul = pr.vul, look = pr.look;
  const NR = n * R;
  if (!SCR || SCR.Q.length < NR || SCR.avoid.length < n) { const m = Math.max(NR, 1), k = Math.max(n, 1); SCR = { Q: new Float64Array(m), avoid: new Float32Array(k), kills: new Float32Array(k), hurt: new Float32Array(k), hostIx: new Int32Array(k), WI: new Int32Array(k), Pr: new Float64Array(k), here: new Int32Array(k), vv: new Float64Array(k) }; }
  const Q = SCR.Q; // 数（|| 0 をすませた物）
  for (let i = 0; i < n; i++) { const a = P[i]; for (let ri = 0; ri < R; ri++) Q[i * R + ri] = a[ri] || 0; }
  const B = bufOf(slot, NR, n); // 12/9 夜：表を毎回作らず使いまわす（どの場所もこの先で書くか、0 にしてある）
  const crowdA = B.crowd, preyA = B.prey, killA = B.kill, hurtA = B.hurt, symB = B.symB, symD = B.symD;
  const mimic = B.mimic, hunted = B.hunted, host = {}, hostIx = SCR.hostIx; hostIx.fill(-1);
  // 共生の相手：前の相手がまだ生きていれば続ける。いなければ、いちばん多い場所でいちばん多いほかの系統
  for (let i = 0; i < n; i++) {
    if (G[i].symbiosis < COEF.symbiosisMin) continue;
    let home = 0;
    for (let ri = 0; ri < R; ri++) if (Q[i * R + ri] > Q[i * R + home]) home = ri;
    let h = ids.indexOf(prevHost[ids[i]]);
    if (h < 0 || !(Q[h * R + home] > 0)) { h = -1; for (let j = 0; j < n; j++) if (j !== i && Q[j * R + home] > (h < 0 ? 0 : Q[h * R + home])) h = j; }
    if (h >= 0) { host[ids[i]] = ids[h]; hostIx[i] = h; }
  }
  // 毒と警告色：毒があって目立つ系統ほどさけられる。にた見た目の系統も（その場所で毒の系統が多いほど）
  const warn = T.map((t) => t.toxin * (0.35 + 0.65 * t.colorful)), TX = T.map((t) => t.toxin), ME = T.map((t) => t.meat);
  const warnK = []; for (let k = 0; k < n; k++) if (warn[k] > 0.2) warnK.push(k); // 毒で目立つ系統だけ（順は同じ）
  const avoid = SCR.avoid, kills = SCR.kills, hurt = SCR.hurt, WIn = new Map(), WI = SCR.WI; // 12/9：地域ごとに作りなおさず使いまわす（同じ値）
  for (let i = 0; i < n; i++) { const w = T[i].winter; if (!WIn.has(w)) WIn.set(w, WIn.size); WI[i] = WIn.get(w); } // 冬のすごし方を番号に（同じかどうかだけ使う）
  const Pr = SCR.Pr, here = SCR.here, vv = SCR.vv;
  for (let ri = 0; ri < R; ri++) {
    for (let j = 0; j < n; j++) Pr[j] = Q[j * R + ri];
    const P = Pr;
    for (let j = 0; j < n; j++) {
      let m = 0;
      if (P[j] > 0) for (const k of warnK) if (k !== j && P[k] > 0) m = Math.max(m, look[j * n + k] * warn[k] * (P[k] / (P[k] + P[j]))); // 毒で目立つ系統だけ見る（順は同じ）
      avoid[j] = clamp(warn[j] * 0.9 + m * 0.7 * (1 - TX[j]), 0, 0.95);
      if (P[j] > 0) mimic[j] = Math.max(mimic[j], m * (1 - TX[j]));
    }
    kills.fill(0); hurt.fill(0);
    // ルール版8：ねむる命は冬と乾季に隠れる（そのきびしさ S の分だけ見つかりにくい）・冬のすごし方がちがうと押し合いが弱い（気温か雨の季節の大きい方）
    const am = amp ? amp[ri] : 0, Wr = W ? W[ri] : 0, niche = 1 - COEF.wayNiche * am;
    if (Wr > 0) for (let j = 0; j < n; j++) if (T[j].winter === 'sleep') avoid[j] = 1 - (1 - avoid[j]) * (1 - COEF.sleepHide * Wr * (0.4 + 0.6 * T[j].hibernate));
    let nh = 0; // この地域にいる系統だけ（0 の数を足しても同じなので、とばす・12/9）
    for (let j = 0; j < n; j++) if (P[j] > 0) here[nh++] = j;
    for (let i = 0; i < n; i++) {
      let crowd = 0;
      const oi = i * n; // ov・vul の i の行のはじめ
      if (am > 0) { const wi = WI[i]; for (let q = 0; q < nh; q++) { const j = here[q]; crowd += P[j] * ov[oi + j] * (WI[j] !== wi ? niche : 1); } } else for (let q = 0; q < nh; q++) { const j = here[q]; crowd += P[j] * ov[oi + j] * 1; }
      crowdA[i * R + ri] = crowd;
      if (!P[i] || ME[i] < 0.3) { preyA[i * R + ri] = 0; continue; }
      // かる：まわりの食べやすい相手の量 → 食べ物の足りぐあい・相手の死
      let A = 0;
      for (let q = 0; q < nh; q++) { const j = here[q], v = P[j] * vul[oi + j] * (1 - avoid[j]); vv[j] = v; A += v; } // 12/9 夜：同じ式の値を下でも使う
      const need = P[i] * 2 + 20;
      preyA[i * R + ri] = clamp(A / need, 0, 1);
      if (A <= 0) continue;
      const K = COEF.huntRate * T[i].meat * P[i] * (A / (A + need)); // 1 tick に食べる数（お腹がいっぱいになると増えない）
      for (let q = 0; q < nh; q++) {
        const j = here[q], share = vv[j] / A;
        if (share <= 0) continue;
        kills[j] += K * share; hurt[i] += K * share * TX[j] * 0.6; // 毒のある相手を食べると、かる側も弱る
        hunted[j] += K * share;
      }
    }
    for (let j = 0; j < n; j++) { killA[j * R + ri] = Math.min(kills[j], P[j] * 0.3); hurtA[j * R + ri] = hurt[j]; symB[j * R + ri] = 1; symD[j * R + ri] = 0; }
    // 共生と寄生（同じ場所にいるときだけ）
    for (let i = 0; i < n; i++) {
      const h = hostIx[i], s = G[i].symbiosis;
      if (h < 0 || !P[i]) continue;
      const here = P[h] > 0, rel = clamp(P[i] / (P[h] + 1), 0, 1);
      if (!here) { if (s > 0.75) symB[i * R + ri] *= 0.7; continue; } // 相手なしでは生きにくい
      if (G[i].parasite < 0.5) { symB[i * R + ri] *= 1 + 0.35 * s; symB[h * R + ri] *= 1 + 0.12 * s * rel; } // たすけあう
      else { symB[i * R + ri] *= 1 + 0.45 * s; symD[h * R + ri] += 0.05 * s * P[h] * rel; } // すみつく
    }
  }
  return { crowd: crowdA, prey: preyA, kill: killA, hurt: hurtA, symB, symD, host, mimic, hunted, pairs: pr };
}
