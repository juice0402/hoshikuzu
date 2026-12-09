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
export function relations(alive, tr, regions, prevHost = {}, pairs = null, sea = null) {
  const n = alive.length, ids = alive.map((L) => L.id), T = ids.map((id) => tr.get(id)), G = alive.map((L) => L.genome);
  let ov = pairs?.ov, vul = pairs?.vul;
  if (!ov) {
    // 12/9：同じ系統の顔ぶれ（同じゲノムと派生値・同じ順）なら、前の歩の相性をそのまま使う（ゲノムは変えないので同じ値。1 tick ずつの時は系統が変わる時だけ計算）
    const c = PAIR_CACHE;
    if (c && c.G.length === n && c.G.every((g, i) => g === G[i] && c.T[i] === T[i])) { ov = c.ov; vul = c.vul; }
    else {
      ov = []; vul = [];
      for (let i = 0; i < n; i++) { ov.push(new Float32Array(n)); vul.push(new Float32Array(n)); }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        ov[i][j] = i === j ? selfCrowd(T[i]) : overlap(T[i], T[j], G[i], G[j]);
        vul[i][j] = i === j || T[i].meat < 0.3 ? 0 : catchable(T[i], T[j], G[i]);
      }
      PAIR_CACHE = { G, T, ov, vul };
    }
  }
  const out = { crowd: {}, prey: {}, kill: {}, hurt: {}, symB: {}, symD: {}, host: {}, mimic: {}, hunted: {}, pairs: { ov, vul } };
  for (const id of ids) { out.crowd[id] = {}; out.prey[id] = {}; out.kill[id] = {}; out.hurt[id] = {}; out.symB[id] = {}; out.symD[id] = {}; out.mimic[id] = 0; out.hunted[id] = 0; }
  // 共生の相手：前の相手がまだ生きていれば続ける。いなければ、いちばん多い場所でいちばん多いほかの系統
  for (let i = 0; i < n; i++) {
    if (G[i].symbiosis < COEF.symbiosisMin) continue;
    const pops = alive[i].pops, home = regions.reduce((a, r) => ((pops[r] || 0) > (pops[a] || 0) ? r : a), regions[0]);
    let h = ids.indexOf(prevHost[ids[i]]);
    if (h < 0 || !(alive[h].pops[home] > 0)) { h = -1; for (let j = 0; j < n; j++) if (j !== i && (alive[j].pops[home] || 0) > (h < 0 ? 0 : alive[h].pops[home] || 0)) h = j; }
    if (h >= 0) out.host[ids[i]] = ids[h];
  }
  // 毒と警告色：毒があって目立つ系統ほどさけられる。にた見た目の系統も（その場所で毒の系統が多いほど）
  const warn = T.map((t) => t.toxin * (0.35 + 0.65 * t.colorful));
  const avoid = new Float32Array(n), kills = new Float32Array(n), hurt = new Float32Array(n), WI = T.map((t) => t.winter); // 12/9：地域ごとに作りなおさず使いまわす（同じ値）
  for (const r of regions) {
    const P = alive.map((L) => L.pops[r] || 0);
    for (let j = 0; j < n; j++) {
      let m = 0;
      if (P[j] > 0) for (let k = 0; k < n; k++) if (k !== j && P[k] > 0 && warn[k] > 0.2) m = Math.max(m, looksLike(G[j].dna, G[k].dna) * warn[k] * (P[k] / (P[k] + P[j])));
      avoid[j] = clamp(warn[j] * 0.9 + m * 0.7 * (1 - T[j].toxin), 0, 0.95);
      if (P[j] > 0) out.mimic[ids[j]] = Math.max(out.mimic[ids[j]], m * (1 - T[j].toxin));
    }
    kills.fill(0); hurt.fill(0);
    // ルール版8：ねむる命は冬と乾季に隠れる（そのきびしさ S の分だけ見つかりにくい）・冬のすごし方がちがうと押し合いが弱い（気温か雨の季節の大きい方）
    const amp = Math.max(sea?.amp?.[r] || 0, sea?.wet?.[r] || 0), W = sea?.S?.[r] || 0, niche = 1 - COEF.wayNiche * amp;
    if (W > 0) for (let j = 0; j < n; j++) if (T[j].winter === 'sleep') avoid[j] = 1 - (1 - avoid[j]) * (1 - COEF.sleepHide * W * (0.4 + 0.6 * T[j].hibernate));
    const here = []; // この地域にいる系統だけ（0 の数を足しても同じなので、とばす・12/9）
    for (let j = 0; j < n; j++) if (P[j] > 0) here.push(j);
    for (let i = 0; i < n; i++) {
      let crowd = 0;
      const oi = ov[i];
      if (amp > 0) { const wi = WI[i]; for (const j of here) crowd += P[j] * oi[j] * (WI[j] !== wi ? niche : 1); } else for (const j of here) crowd += P[j] * oi[j] * 1;
      out.crowd[ids[i]][r] = crowd;
      if (!P[i] || T[i].meat < 0.3) { out.prey[ids[i]][r] = 0; continue; }
      // かる：まわりの食べやすい相手の量 → 食べ物の足りぐあい・相手の死
      let A = 0;
      for (const j of here) A += P[j] * vul[i][j] * (1 - avoid[j]);
      const need = P[i] * 2 + 20;
      out.prey[ids[i]][r] = clamp(A / need, 0, 1);
      if (A <= 0) continue;
      const K = COEF.huntRate * T[i].meat * P[i] * (A / (A + need)); // 1 tick に食べる数（お腹がいっぱいになると増えない）
      for (const j of here) {
        const share = (P[j] * vul[i][j] * (1 - avoid[j])) / A;
        if (share <= 0) continue;
        kills[j] += K * share; hurt[i] += K * share * T[j].toxin * 0.6; // 毒のある相手を食べると、かる側も弱る
        out.hunted[ids[j]] += K * share;
      }
    }
    for (let j = 0; j < n; j++) { out.kill[ids[j]][r] = Math.min(kills[j], P[j] * 0.3); out.hurt[ids[j]][r] = hurt[j]; out.symB[ids[j]][r] = 1; out.symD[ids[j]][r] = 0; }
    // 共生と寄生（同じ場所にいるときだけ）
    for (let i = 0; i < n; i++) {
      const hid = out.host[ids[i]], s = G[i].symbiosis;
      if (!hid || !P[i]) continue;
      const h = ids.indexOf(hid), here = P[h] > 0, rel = clamp(P[i] / (P[h] + 1), 0, 1);
      if (!here) { if (s > 0.75) out.symB[ids[i]][r] *= 0.7; continue; } // 相手なしでは生きにくい
      if (G[i].parasite < 0.5) { out.symB[ids[i]][r] *= 1 + 0.35 * s; out.symB[hid][r] *= 1 + 0.12 * s * rel; } // たすけあう
      else { out.symB[ids[i]][r] *= 1 + 0.45 * s; out.symD[hid][r] += 0.05 * s * P[h] * rel; } // すみつく
    }
  }
  return out;
}
