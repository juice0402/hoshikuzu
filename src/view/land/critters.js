// 窓の生き物（12/9 things.js から分けた）：見ている場所の系統から えらび、1体ずつ歩かせて list に入れる（描くのは things.js）
//   えらび方（ルール版4〜6）：多い2つ＋かる系統＋40秒ごとに入れかわる1つ＋3分に1度のめったに見えない命＋新しく来た種
//   ルール版8（しくみの約束は life.js の lifeOf・orbitOf だけが読む・季節の形は season.js）：
//     冬のすごし方 winter（きびしい時期＝寒い時期か かわく時期は星と地域しだい）：sleep＝その前に巣か穴へ歩いて土にもぐる → 穴の跡 → あけたら出てくる
//                         migrate＝秋に列になって つづく側のはしから出ていく（つづかない時は 翼は空へ・ヒレは沖へ・ほかは奥へ小さく）→ 春に帰る
//                         stay＝冬も歩く（雪に足あと・少しゆっくり）
//     群れ social：solo 1体・pair 2体で寄りそう・herd group の数で先頭につく・colony 巣や塚のまわりを出入り
//     春の子ども（気温の上がりはじめ・雨季のはじめ）：0.6倍で親のうしろ → 夏の終わりに大きさがそろう（季節のない窓にはない）
//   アクション（acts.js の絵）：食べる・水を飲む・眠る（夜・目の大きい子と光る子は動く）・巣づくり・じゃれあい・かる（今のまま）
//   できごと（events.js の quiet の こまは演出しない）：新しい種＝はしから歩いてくる（水の子は水から・空の子は空から・光の粒）
//                                                    ほろびた種＝最後の1体がはしから出ていく（骨の跡はそのあと・things.js）
//   瞬間移動・ぱっと出る／消えるはしない（tools/motion.mjs で確かめる）
import { drawCreature, FRAMES, isGrounded } from '../../art/creature.js';
import { frogOf } from '../../art/creature-plans2.js';
import { ROLE } from '../../art/palette.js';
import { hashString } from '../../core/rng.js';
import { K } from './terrain.js';
import { lifeOf, nocturnal } from './life.js';
import { poseImg, grassAt, dustAt, sparkleAt, holeAt, printsAt, wakeAt, ringAt, splashAt, bubblesAt } from './acts.js';
import { causeColor } from './touch.js';

const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
// ルール版14：はばたく体型・頭を下げる時に横向きの体型・もぐる子の もぐる／土の中／出てくる 秒
const FLAPPERS = ['avian', 'bat', 'insect'], SIDE_BOW = ['quad', 'theropod', 'hopper', 'digger', 'insect'];
const MOLE_D = 0.9, MOLE_H = 2.6, MOLE_U = 0.7;
// 冬のくらしの暦（12/9 夜：季節の形から）：きびしい時期＝寒い時期（気温の動き t が深い）か かわく時期（wet が深い）＝season.js の se.harsh(y)
//   その少し前に出ていく・もぐる（LEAD は1年のうち）・きびしい間はいない・あけたら出てくる／帰ってくる。どちらの時期もない窓では、みんなふつうに暮らす
const LEAD_SLEEP = 0.07, LEAD_MIG = 0.1, WAKE_Y = 0.03;
export function winterPhase(life, se) {
  if (!se || !se.harsh || life.winter === 'stay') return 'out';
  const y = se.y;
  if (se.harsh(y)) return 'gone';
  if (life.winter === 'sleep') return se.harsh(y + LEAD_SLEEP) ? 'leaving' : se.harsh(y - WAKE_Y) ? 'waking' : 'out';
  return se.harsh(y + LEAD_MIG) ? 'leaving' : 'out';
}
// 春の子どもの大きさ（se.kid＝気温の上がりはじめ か 雨季のはじめ から 0 → 夏の終わりに 1）
export const kidScale = (k) => 0.6 + 0.4 * cl(k ?? 1);

const known = new Set(), arrivals = new Map(), drawn = new Map(), ghosts = new Map(), holes = new Map(), prints = [];
const GHOSTS = 3; // ほろびた種の最後の1体は、一度に3体まで
export const ghostActive = (lid) => ghosts.has(lid);
export const ghostOf = (lid) => ghosts.get(lid)?.l || null; // 12/12：ほろびた種の最後の1体も さわれる（ホログラムの中身は いなくなる前の系統）
export const debugLife = { arrivals, ghosts, holes, prints };

// 行き先へ向かう（向きを変えるのは0.8秒に1回まで・近い時は変えない）。気まぐれのふりむきは しない
function steer(w, tx, t) {
  if (Math.abs(tx - w.x) > 3) { const d = tx > w.x; if (d !== w.dir && t - (w.turnT ?? -9) > 0.8) { w.dir = d; w.turnT = t; } }
  w.next = Math.max(w.next ?? 0, t + 3);
  return Math.abs(tx - w.x) <= 2;
}

// 12/10 泳ぐ（しょーくん「泳ぐ動きを豊かに」）：よく泳ぐ子は ときどき もぐって 少しはなれた所に出てくる・脚のない子は 水からはねる
//   1体ずつの周期（こまの速さによらない）。d：もぐり 0〜1・jump：はねる高さ 0〜1・ring：波紋の年（秒）・splash：しぶきの年
function swimPhase(rnd, id, i, t, deep, leap) {
  const P = 15 + rnd(id, `sw${i}`) * 12, u = ((t + rnd(id, `sp${i}`) * P) % P) / P, JL = 1.4 / P; // はねるのは1.4秒（1こま3ドットより速く動かない）
  let d = 0, jump = 0, ring = null, splash = null;
  if (deep && u >= 0.62 && u < 0.86) d = u < 0.67 ? (u - 0.62) / 0.05 : u > 0.81 ? (0.86 - u) / 0.05 : 1;
  if (leap && u >= 0.3 && u < 0.3 + JL) jump = Math.sin((Math.PI * (u - 0.3)) / JL);
  for (const [e, sp] of [...(deep ? [[0.645, 0], [0.835, 0]] : []), ...(leap ? [[0.3, 1], [0.3 + JL, 1]] : [])]) {
    const a = (u - e) * P;
    if (a >= 0 && a < 1.4) { ring = a; if (sp && a < 0.7) splash = a; }
  }
  return { d, jump, ring, splash };
}

// h：things.js の道具（walkers・walk・enter・edgeOf・walkSpan・runs・rowOf・scaleAt・memo・sized・reborn・rnd・lookDna・traceSlots・fresh）
// 背に乗る子の高さ（12/9：生き物の絵は四角の下のほう〈上は4〜6割が空〉なので、四角のてっぺんからだと背の上に浮いていた）
//   乗る子：その子の足もとの行を、真下の相手の背（列ごとのいちばん上）にのせる。すみつく子：わきの高さ・相手の背より上には出ない
const colMemo = new WeakMap();
function inkCols(img) {
  let k = colMemo.get(img);
  if (k) return k;
  const px = img.pixels, n = px.length, top = new Int16Array(n).fill(-1);
  let l = n, r = -1, t = n, b = -1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (px[y][x]) { if (top[x] < 0) top[x] = y; if (x < l) l = x; if (x > r) r = x; if (t === n) t = y; b = y; }
  k = { top, l, r, t, b, n };
  colMemo.set(img, k);
  return k;
}
function riderTop(host, hostFlip, rider, riderFlip, ro, top, grow, mi, m2) {
  const H = inkCols(host), R = inkCols(rider);
  if (R.b < 0 || H.b < 0) return grow ? top + Math.round(mi * 0.38) : top - Math.round(m2 * 0.55);
  if (grow) return Math.max(top + Math.round(mi * 0.38), top + H.t - R.t); // すみつく子は体のわき（相手の背より上に出ない）
  let back = null;
  for (let c = R.l; c <= R.r; c++) {
    const sc = ro + (riderFlip ? R.n - 1 - c : c), hc = hostFlip ? H.n - 1 - sc : sc;
    if (hc < 0 || hc >= H.n || H.top[hc] < 0) continue;
    if (back == null || H.top[hc] < back) back = H.top[hc];
  }
  return top + (back ?? H.t) - R.b; // 足もとの行が背の行にかさなる（すわっている）
}
export function drawCritters(b, list, g, cam, model, v, L, t, info, h, quiet) {
  const { walkers, walk, enter, edgeOf, walkSpan, runs, rowOf, scaleAt, memo, sized, reborn, rnd, lookDna } = h;
  const se = info.season, soil = model.ground.soil, grassC = model.ground.grass;
  const W = model.where || { id: 'r1', kind: 'land', band: 't' }, COASTOF = { p: 'r4', t: 'r5', e: 'r6' }, LANDOF = { p: 'r0', t: 'r1', e: 'r2' }, seaNear = model.water.cover > 0.2;
  const locMemo = new Map(), local = (l) => { let n = locMemo.get(l); if (n == null) { n = local0(l); locMemo.set(l, n); } return n; };
  const local0 = (l) => {
    const P = l.pops, aq = l.traits.aquatic > 0.55, all = Object.values(P).reduce((a, x) => a + x, 0);
    let n = P[W.id] || 0;
    if (W.kind === 'land' || W.kind === 'rare') n += (P[COASTOF[W.band]] || 0) * 0.6 + (W.kind === 'rare' ? (P[LANDOF[W.band]] || 0) * 0.4 : 0) + (seaNear && aq ? (P.r3 || 0) * 0.6 : 0);
    else if (W.kind === 'coast') n += (P[LANDOF[W.band]] || 0) * 0.6 + (P.r3 || 0) * (aq ? 0.7 : 0.05);
    else n += (P[COASTOF[W.band]] || 0) * 0.5 + (P.r7 || 0) * 0.1;
    return n + all * 0.03;
  };
  const nNow = (l) => { const herd = l.traits.meat < 0.3 && (l.genome?.cooperation ?? 0) > 0.35; return Math.max(1, Math.min(herd ? 4 : 3, Math.round(Math.log10(local(l) + 1)) + (herd ? 1 : 0))); };
  const lifeMemo = new Map(), lifeAt = (l) => { let x = lifeMemo.get(l.id); if (!x) { const life = lifeOf(l, nNow(l)); x = { life, wp: winterPhase(life, se) }; lifeMemo.set(l.id, x); } return x; };
  const riders = v.lineages.filter((l) => l.host && l.traits.size < 0.45 && v.lineages.some((o) => o.id === l.host && o.traits.size > l.traits.size));
  const hereAll = v.lineages.filter((l) => local(l) >= 1 && !riders.includes(l)).sort((a, c) => local(c) - local(a) || (a.id < c.id ? -1 : 1));
  // 新しい種：窓の地域にはじめて出た系統（quiet の こまは おぼえるだけ）
  if (quiet) { known.clear(); arrivals.clear(); ghosts.clear(); drawn.clear(); }
  if (known.size > 400) { const ids = new Set(v.lineages.map((o) => o.id)); for (const id of known) if (!ids.has(id)) known.delete(id); } // ほろびた系統は わすれる（長く開いたまま）
  for (const l of hereAll) if (!known.has(l.id)) { known.add(l.id); if (!quiet) arrivals.set(l.id, t); }
  for (const [lid, t0] of arrivals) if (t - t0 > 60) arrivals.delete(lid);
  // 冬ごもり・渡りの系統は、冬は窓に出ない（冬に強い stay の系統が出る）
  const here = hereAll.filter((l) => lifeAt(l).wp !== 'gone');
  const picks = here.slice(0, 2), hunter = here.find((l) => l.traits.meat > 0.55 && !picks.includes(l));
  if (hunter) picks.push(hunter);
  const rest = here.filter((l) => !picks.includes(l));
  if (rest.length) picks.push(rest[Math.floor(t / 40) % rest.length]);
  const arr = here.find((l) => arrivals.has(l.id) && !picks.includes(l)); // 来たばかりの種は、しばらく窓に出す
  if (arr) picks.push(arr);
  // めったに見えない命（ルール版6）：3分に1度、25秒だけ、星でいちばん少ない系統のどれかが窓にあらわれる
  if (t % 180 < 25) { const rares = v.lineages.filter((l) => !picks.includes(l) && !riders.includes(l) && l.pop >= 1 && lifeAt(l).wp !== 'gone').sort((a, c) => a.pop - c.pop || (a.id < c.id ? -1 : 1)); if (rares.length) picks.push(rares[Math.floor(t / 180) % Math.min(3, rares.length)]); }
  // ほろびた種：前に描いていた系統がいなくなった → 最後の1体が、つづく側のはしから出ていく
  // 一度に3体まで（12/9：たくさん ほろびた時に、いない種で窓がうまって、生き物をさわれなかった）
  if (!quiet) for (const [lid, d] of drawn) if (ghosts.size < GHOSTS && t - d.t < 1.5 && !ghosts.has(lid) && !v.lineages.some((o) => o.id === lid)) ghosts.set(lid, { l: d.l, t0: t });
  for (const [lid, d] of drawn) if (t - d.t > 3) drawn.delete(lid);
  for (const [lid, gh] of ghosts) if (t - gh.t0 > 25) ghosts.delete(lid);
  const todo = [...[...ghosts.values()].map((gh) => ({ l: gh.l, ghost: gh })), ...picks.map((l) => ({ l }))]; // 最後の1体を先に（10体の上限で消さない）

  // 冬ごもりの穴（雪の上）：もぐった所。おぼえていなければ（冬に開いた時）、その系統のいつもの行に
  const snowAt = (gx, y) => !!(g.snowy && g.snowy[y * g.W + Math.max(0, Math.min(g.W - 1, gx))]);
  let nh = 0;
  for (const l of hereAll) {
    const { life, wp } = lifeAt(l);
    if (life.winter !== 'sleep' || (wp !== 'gone' && wp !== 'waking' && wp !== 'leaving')) continue;
    let ho = holes.get(l.id);
    if (!ho && wp === 'gone' && nh < 4) { // おぼえていない穴は、多い系統から4つまで
      const j = hashString(`${l.id}:0`) % 997, z = 0.4 + ((j * 0.371) % 1) * 0.55, m0 = Math.max(6, Math.round(32 * scaleAt(z))), sp = walkSpan(g, rowOf(g, z), [K.GROUND, K.ICE], null, m0);
      if (sp) { ho = { gx: Math.round(sp[0] + ((j * 0.618) % 1) * Math.max(1, sp[1] - sp[0] - m0)) + (m0 >> 1), z, m: m0, dug: t }; holes.set(l.id, ho); }
    }
    if (ho) nh++;
    if (ho && (wp === 'gone' || (wp === 'waking' && t - (ho.out ?? t) < 2.5) || (wp === 'leaving' && t > ho.dug))) holeAt(b, cam.x(ho.gx, ho.z), rowOf(g, ho.z), ho.m, L);
  }
  for (const [lid, ho] of holes) { const l = hereAll.find((o) => o.id === lid); if (!l || lifeAt(l).wp === 'out') holes.delete(lid); }
  if (se && se.snow > 0.05) printsAt(b, prints, t, null, snowAt);
  while (prints.length && (prints.length > 160 || t - prints[0].t > 14 || prints[0].t > t)) prints.shift();

  let count = 0;
  const nests = h.traceSlots(g, model, v).filter((s) => s.kind === 'mound' || s.kind === 'nest');
  for (const { l, ghost } of todo) {
    const { life, wp } = ghost ? { life: { winter: 'stay', social: 'solo', count: 1 }, wp: 'out' } : lifeAt(l);
    const id = `${l.id}:0`, j = hashString(id) % 997, prev = walkers.get(id), px = prev ? prev.x : null;
    if (!prev && wp === 'leaving' && t - h.lastSeen <= 5) continue; // 出ていく季節に、あとから入ってはこない
    const fly = l.traits.buoyancy > 0.5 || l.dna.bodyPlan === 'floater' || (info.under && l.traits.aquatic > 0.45), swim = !fly && l.traits.aquatic > 0.55 && g.water.length > 40; // 海の底の窓：泳ぐ子は水の中をただよう・ほかは底をはう
    const kinds = swim ? [K.WATER] : [K.GROUND, K.ICE];
    // 12/10 泳ぐこま：水面の子と、海の底の窓で水の中をおよぐ子（浮く体・翼の子はのぞく）。よく泳ぐ子は もぐる・脚のない子は はねる
    const paddle = swim || (fly && info.under && l.traits.aquatic > 0.45 && l.traits.buoyancy <= 0.5 && l.dna.bodyPlan !== 'floater');
    const deep = swim && l.traits.aquatic > 0.7, leap = swim && l.traits.aquatic > 0.65 && (l.traits.legs ?? 0) < 0.2;
    const plan = l.dna.bodyPlan, bouncy = plan === 'hopper' || plan === 'fluff'; // ルール版14：はねる子・けだま
    const planK = plan === 'hopper' ? (frogOf(l.dna) ? 1.3 : 1.15) : 1; // 12/12：はねる子は かがんだ絵で ほかより小さく見えた（カエルは とくに）
    const flap = !paddle && fly && FLAPPERS.includes(plan), fishy = plan === 'fish'; // ルール版13：空の鳥は はばたくこま（ルール版14：コウモリ・虫も）・魚は水に深く（背びれと背中が見える）
    const motion = paddle ? 'swim' : flap ? 'flap' : null;
    // 巣と塚（この系統の）：colony はそのまわり・巣づくりはそこへ。巣の行のすぐ手前を歩く
    const myNests = fly || swim ? [] : nests.filter((s) => s.seed.startsWith(`${l.dna.seed}:`));
    // 奥行き：前のこまに決めた奥行きを先に。巣のある系統は巣の手前。ほとんどは手前〜なかほど、ときどき遠くに小さく
    let z = prev && prev.zk != null ? prev.zk : myNests.length ? Math.min(1, myNests[j % myNests.length].z + 0.03) : j % 4 === 3 ? 0.26 + ((j * 0.21) % 0.2) : 0.58 + ((j * 0.371) % 1) * 0.42, sp = null, m = 0;
    for (const need of fly ? [0] : [2.2, 1.3]) {
      for (const dz of fly ? [0] : [0, 0.06, -0.06, 0.12, -0.12, 0.2, -0.2, 0.3, -0.3]) {
        const z2 = Math.min(1, Math.max(0.26, z + dz)), m2 = Math.max(6, Math.round(32 * scaleAt(z2)));
        const s2 = fly ? [0, g.W - 1] : walkSpan(g, rowOf(g, z2), kinds, px, m2);
        if (s2 && (fly || s2[1] - s2[0] >= m2 * need)) { z = z2; sp = s2; m = m2; break; }
      }
      if (sp) break;
    }
    if (!sp) continue;
    const dtz = prev ? Math.min(0.25, Math.max(0, t - prev.t)) : 0;
    reborn(prev, t);
    const lo0 = sp[0], hi0 = Math.max(lo0 + 1, sp[1] - m);
    const nest = myNests.map((s) => ({ x: s.x - (m >> 1), z: s.z })).filter((s) => Math.abs(s.z - z) < 0.12 && s.x >= lo0 - 2 && s.x <= hi0 + 2).sort((a, c) => Math.abs(a.z - z) - Math.abs(c.z - z))[0] || null;
    const colony = life.social === 'colony' && nest && !ghost;
    let n = ghost ? 1 : Math.max(1, Math.min(8, life.count));
    let lo = lo0, hi = hi0;
    if (colony) { lo = Math.max(lo0, nest.x - m * 3); hi = Math.min(hi0, nest.x + m * 3); if (hi - lo < m) { lo = lo0; hi = hi0; } }
    // 窓の外へ出きる所は、いちばん大きい子と子どもまで数えて（12/9：先頭が遠い行へ移ると、うしろの子が窓のはしに残ってぱっと消えた）
    let edge = edgeOf(g, sp, cam.M, Math.max(m, prev?.ms ?? 0), n + (se && se.kid != null ? 2 : 0), fly);
    if (colony || (wp === 'leaving' && life.winter === 'sleep')) edge = { ...edge, l: false, r: false };
    let speed = (3 + ((j * 7) % 5) * 1.4) * scaleAt(z);
    if (!fly && hi - lo < m * 1.2) speed *= Math.max(0.25, (hi - lo) / (m * 1.2)); // せまい所では、ゆっくり
    if (se && se.winter > 0.05 && !fly && !swim) speed *= 1 - 0.35 * cl(se.winter * 2); // 冬は少しゆっくり
    const sleepy = L.night > 0.55 && !nocturnal(l) && rnd(l.id, 'sleepy') < 0.85 && !ghost;
    if (sleepy && (fly || swim)) speed *= 0.4; // 飛ぶ子・泳ぐ子の夜は、ゆっくりただよう
    // かる・にげる：前のこまの、近い奥行きの相手を見て向きと速さを決める（0.8秒に1回まで・行き止まりへは向かない）
    let chase = false;
    if (prev && prev.away == null && !ghost && wp === 'out') {
      let want = null, wd = 0, ox = 0, hunt = false;
      for (const [, o] of walkers) {
        if (o === prev || o.lid === l.id || o.z == null || o.away != null || o.rest || Math.abs(o.z - z) > 0.15 || Math.abs(o.t - t) > 1) continue;
        const dx = o.x - prev.x, dist = Math.abs(dx);
        if (l.traits.meat > 0.55 && o.meat < 0.45 && dist < 90 && !sleepy) { want = dx > 0; wd = dist; ox = o.x; hunt = true; speed *= 1.7; break; }
        if (o.meat > 0.55 && l.traits.meat < 0.45 && dist < 45) { want = dx < 0; wd = dist; speed *= 1.5; break; }
      }
      const wall = (want ? (edge.r ? Infinity : hi - prev.x) : (edge.l ? Infinity : prev.x - lo)) < Math.max(m, 12) || (hunt && (want ? ox > hi : ox < lo));
      // かる子は獲物を少し追いこしてからふりむく（すぐ戻ると、追いこしては戻るをくり返してぶるぶるする）
      if (want != null && want !== prev.dir && !wall && wd > (hunt ? Math.max(m, 12) : 4) && t - (prev.turnT ?? -9) > (hunt ? 2 : 0.8)) { prev.dir = want; prev.turnT = t; }
      chase = want != null;
    }
    // ---- アクション（先頭が決める）：眠る・水を飲む・食べる・巣づくり・じゃれあい ----
    let act = prev && prev.act && t < prev.act.until && !chase && !ghost && wp === 'out' ? prev.act : null;
    if (prev && !chase && !ghost && wp === 'out' && !fly && !swim) {
      if (sleepy) act = act && act.k === 'rest' ? act : { k: 'rest', until: t + 1e9 };
      else if (act && act.k === 'rest') act = null; // 朝になった
      if (!act && t >= (prev.actNext ?? 0)) {
        prev.ak = (prev.ak || 0) + 1;
        const r = rnd(id, `act${prev.ak}`), r2 = rnd(id, `ad${prev.ak}`), row = rowOf(g, prev.zs ?? z), front = Math.round(prev.x + (prev.dir ? m * 0.9 : m * 0.1));
        prev.actNext = t + 6 + r2 * 10;
        const cell = (x, y) => g.mask[Math.min(g.H - 1, Math.max(0, y)) * g.W + Math.min(g.W - 1, Math.max(0, x))];
        const water = [0, 1, 2, -1, 3].some((dy) => [0, 2, 4, -1].some((dx) => cell(front + (prev.dir ? dx : -dx), row + dy) === K.WATER));
        const fi = row * g.W + Math.min(g.W - 1, Math.max(0, front)), grass = g.cls && g.cls[fi] === 4 && !snowAt(front, row);
        const grazer = l.traits.meat < 0.3 && (l.genome?.photo ?? 0) < 0.5;
        if (water && r < 0.6) act = { k: 'drink', until: t + 2.5 + r2 * 2 };
        else if (grazer && grass && r < 0.65) act = { k: 'eat', until: t + 3 + r2 * 3 };
        else if (nest && l.traits.builder > 0.45 && r < 0.8) act = { k: 'build', until: t + 25, tx: nest.x, stay: 7 + r2 * 5 };
        else if (n >= 2 && r > 0.8) act = { k: 'play', t0: t, until: t + 2.4 };
      }
    }
    if (prev) { prev.act = act; prev.rest = act && act.k === 'rest'; }
    // ---- 行き先：巣づくり・冬ごもり（巣か穴へ）・渡り（つづく側へ）・ほろびた最後の1体（つづく側へ）----
    let target = null, hold = false, migSide = null, hx = null;
    if (act && prev) {
      if (act.k === 'build') { if (Math.abs(prev.x - act.tx) <= 2) { if (!act.at) { act.at = t; act.until = t + act.stay; } hold = true; } else target = act.tx; }
      else hold = true;
    }
    if (wp === 'leaving' && life.winter === 'sleep') {
      hold = false; target = hx = nest ? nest.x : Math.round(lo0 + ((j * 0.618) % 1) * (hi0 - lo0));
    }
    if ((wp === 'leaving' && life.winter === 'migrate') || ghost) {
      migSide = edge.l && edge.r ? (j % 2 ? 'r' : 'l') : edge.l ? 'l' : edge.r ? 'r' : null;
      hold = false; speed *= 1.25;
      if (migSide) target = migSide === 'l' ? -1e6 : 1e6;
      else if (prev && prev.goAt == null) prev.goAt = t; // はしがつづかない：空へ・沖へ・奥へ小さくなって消える
    }
    if (prev && prev.dug != null) hold = true;
    if (target != null && prev) steer(prev, target, t);
    const w = walk(id, j, lo, hi, hold ? 0 : speed, t, swim ? m * (fishy ? 0.5 : 0.38) : 0, edge);
    const rows = () => (fly ? [] : runs(g, rowOf(g, z), kinds));
    // 冬ごもりから出てくる：穴の所から少しずつ（子は穴から歩いて出る）
    const ho = holes.get(l.id);
    if (!prev && wp === 'waking' && ho) { w.x = Math.max(lo, Math.min(hi, ho.gx - (m >> 1))); w.born = t; w.fx = []; ho.out = t; w.wake = t; }
    // ひらいた時からいる物はすぐ。あとから来た物は、つづく側の窓の外から歩いてくる（新しい種：水の子は水から・空の子は空から）
    const arrive = arrivals.get(l.id);
    if (w.born == null) {
      if (t - h.lastSeen > 5) w.born = t - 9;
      else {
        const side = enter(w, id, g, rows(), m * 2, edge, lo, hi, t, fly);
        w.born = side ? t - 9 : t; if (side) w.ent = t;
        if (arrive != null && swim) { w.sink = m * 1.3; w.born = t; }
        if (arrive != null && fly) { w.drop = t; w.born = t; }
      }
    }
    if (w.away != null) { if (t < w.away || wp !== 'out' || ghost) { w.zk = z; w.last = []; if (ghost) ghosts.delete(l.id); continue; } if (enter(w, id, g, rows(), m * 2, edge, lo, hi, t, fly)) w.ent = t; } // 窓の外へ出ている間（渡り・ほろびた子は帰らない）
    w.zk = z; w.zs = w.zs == null ? z : w.zs + (z - w.zs) * Math.min(1, dtz * 1.5);
    const zd = fly ? z : w.zs;
    let fade = Math.min(1, (t - w.born) / 1.2);
    // はしがつづかない時の渡り・ほろびた子：6秒で 空へ・沖へ・奥へ小さくなって消える
    const goP = w.goAt != null ? cl((t - w.goAt) / 6) : 0;
    if (goP >= 1) { w.last = []; if (ghost) ghosts.delete(l.id); continue; }
    if (w.goAt != null && wp === 'out' && !ghost) w.goAt = null;
    fade = Math.min(fade, 1 - goP);
    w.f = fade;
    w.z = zd; w.lid = l.id; w.meat = l.traits.meat; w.last = []; w.ms = 0; w.fx = w.fx || []; w.fv = w.fv || []; w.fd = w.fd || []; w.lx = w.lx || []; w.dg = w.dg || []; w.cs = w.cs || [];
    // 冬ごもり：穴に着いた子から、土にもぐる（2秒・網の目で）
    if (hx != null && Math.abs(w.x - hx) <= 2 && w.dg[0] == null) { w.dg[0] = t; w.dug = t; holes.set(l.id, { gx: Math.round(hx + (m >> 1)), z: zd, m, dug: t + 2 }); }
    // 春の子ども（ほろびる子・冬に出ていく子にはない）
    const kids = !ghost && se && se.kid != null && wp === 'out' ? (life.social === 'herd' || life.social === 'colony' ? 2 : 1) : 0, ks = se ? kidScale(se.kid) : 1;
    const total = n + kids, line = (wp === 'leaving' && life.winter === 'migrate') || ghost;
    const playing = act && act.k === 'play' ? t - act.t0 : -1, hop = playing >= 1.2 && playing < 1.6;
    if (!ghost && fade > 0.3) drawn.set(l.id, { l, t });
    for (let i = 0; i < Math.max(total, w.fv.length); i++) { // 群れが小さくなった時は、うしろの子から少しずつ消える
      const kid = i >= n && i < total, kk = kid ? ks : 1;
      const zt = fly ? zd : Math.min(1, Math.max(0.26, zd + (i ? ((i % 2 ? 1 : -1) * 0.04 * Math.ceil(i / 2)) : 0) + (life.social === 'pair' && i === 1 ? 0.05 : 0)));
      w.fz = w.fz || []; // 12/10：ついていく子の奥行きも ゆっくり（つがい⇔群れが変わった時に、1こまで7行とんでいた）
      const zi0 = fly || !i ? zt : (w.fz[i] = w.fz[i] == null || !prev ? zt : w.fz[i] + (zt - w.fz[i]) * Math.min(1, dtz * 1.5));
      const zi = fly ? zi0 : Math.max(0.2, zi0 - goP * (swim ? 0.18 : 0.3)), sci = scaleAt(zi), mi = Math.max(4, Math.round(32 * sci * kk * planK * (1 + 0.1 * (l.dna.grow || 0)))), ground = rowOf(g, zi);
      const y0 = fly ? Math.round(g.HZ - (0.12 + (((j + i * 37) * 0.29) % 0.4)) * g.H * 0.9 * sci) : ground; // 遠い空の物は地平に近く見える
      let x = Math.round(w.x), dir = w.dir;
      if (i) {
        // ついていく先：群れ＝先頭のうしろ（渡りは1列にせまく）・つがい＝となり・子ども＝親のうしろ・巣＝巣のまわりをめぐる
        let tx = w.x + (w.dir ? -1 : 1) * i * mi * (line ? 0.7 : 0.85) / kk;
        if (life.social === 'pair' && i === 1) tx = w.x + (w.dir ? -1 : 1) * mi * 0.45;
        if (kid) tx = w.x + (w.dir ? -1 : 1) * (Math.min(n, 2) * 0.85 + (i - n) * 0.55) * Math.round(32 * sci);
        let st = null;
        if (colony && !kid) {
          const P = 12 + rnd(id, `cy${i}`) * 8, c = ((t + rnd(id, `cp${i}`) * P) % P) / P;
          tx = nest.x + Math.sin(t * (0.12 + 0.04 * i) + i * 2.1) * m * 2.4;
          if (c > 0.78 || (w.cs[i] === 'in' && c < 0.14)) tx = nest.x;
          const near = Math.abs((w.fx[i] ?? tx) - nest.x) < 3;
          w.cs[i] = (c > 0.9 || c < 0.14) && near ? 'in' : w.cs[i] === 'in' && c < 0.14 ? 'in' : 'out';
          st = w.cs[i];
        }
        if (playing >= 0 && playing < 1.2 && i === 1) tx = w.x + (w.dir ? 1 : -1) * mi * 0.3; // じゃれあい：かけよって
        if (w.dg[0] != null && hx != null) tx = hx; // 先にもぐった穴へ
        tx = Math.max(edge.l ? edge.L : lo, Math.min(edge.r ? edge.R : hi, tx));
        // はじめの場所：穴から出る子は穴の所・窓の外から入る群れは先頭のうしろ（窓の外）。12/9：歩ける所の内がわに ぱっと出ていた
        const fx = w.fx[i] ?? (w.wake === t ? w.x : w.ent === t ? w.x + (w.dir ? -1 : 1) * i * mi * 0.85 : tx), step = speed * (playing >= 0 && i === 1 ? 3 : 2.2) * dtz * (st === 'in' ? 0 : 1);
        const nx = fx + Math.max(-step, Math.min(step, tx - fx));
        w.fx[i] = nx; x = Math.round(nx);
        if (Math.abs(tx - nx) > 4) dir = tx > nx; else if (w.fd[i] != null) dir = colony ? w.fd[i] : w.dir;
        w.fd[i] = dir;
        if (hx != null && w.dg[0] != null && Math.abs(nx - hx) <= 2 && w.dg[i] == null) w.dg[i] = t;
      }
      const moving = Math.abs((w.lx[i] ?? x) - (i ? w.fx[i] : w.x)) > 0.01; w.lx[i] = i ? w.fx[i] : w.x;
      const grounded = isGrounded(l.dna), still = !moving && grounded && !fly && !swim;
      // ルール版14：はねる子は ぴょんぴょん（こまと高さを はねの位相から・とぶ間は けりだす こま）・けだまは ぽよんと小さく
      let jy = 0, fj = null;
      if (bouncy && moving && !fly && !swim && wp === 'out' && !ghost) {
        const P = plan === 'hopper' ? 0.85 : 0.6, ph = ((t + rnd(id, `hp${i}`) * P) / P) % 1, air = ph < 0.5 ? Math.sin((ph / 0.5) * Math.PI) : 0;
        jy = -Math.round(air * mi * (plan === 'hopper' ? 0.3 : 0.12));
        fj = plan === 'hopper' ? (air > 0 ? 2 : ph < 0.62 ? 3 : ph < 0.85 ? 0 : 1) : air > 0.15 ? 3 : 1;
      }
      // もぐる子：しばらく歩くと 地面にもぐり（下から消える）、少し先で 顔を出す（穴と土ぼこり）
      let mole = 0;
      if (plan === 'digger' && !fly && !swim && wp === 'out' && !ghost && w.dg[i] == null) {
        const C = 15, ph = (t + rnd(id, `mo${i}`) * C) % C, t0 = C - MOLE_D - MOLE_H - MOLE_U, q = ph - t0;
        if (q > 0) mole = q < MOLE_D ? q / MOLE_D : q < MOLE_D + MOLE_H ? 1 : 1 - (q - MOLE_D - MOLE_H) / MOLE_U;
      }
      const f = fj ?? (still ? 0 : Math.floor(t * (paddle ? 4 : flap ? 6 : 5) + j + i * 2) % FRAMES);
      // 群れの子が歩けない所（水・崖）にいる時と、窓の生き物が10体をこえた時は、少しずつ消える（ぱっと消えない）
      const cell = g.mask[ground * g.W + Math.min(g.W - 1, Math.max(0, x + (mi >> 1)))];
      const inNest = colony && w.cs[i] === 'in';
      const want = (fly || !i || cell === (swim ? K.WATER : K.GROUND) || cell === K.ICE) && count < 10 && i < total && !inNest ? 1 : 0;
      const fv0 = w.fv[i] ?? (prev ? 0 : want), fv = (w.fv[i] = fv0 + Math.max(-dtz * 2, Math.min(dtz * 2, want - fv0)));
      const digF = w.dg[i] != null ? 1 - (t - w.dg[i]) / 2 : 1;
      if (want && digF > 0) count++;
      if (fv <= 0.02 || digF <= 0) continue;
      const key = `cr:${l.dna.seed}:${l.dna.ad || 0}:${f}${paddle ? 's' : flap ? 'f' : ''}`, base = memo(key, () => drawCreature(lookDna(l), f, motion)), simg = sized(key, base, mi, [ROLE.EYE, ROLE.GLOW]);
      // 姿：眠る（体を低く・ゆっくり上下）・食べる（頭を上下）・水を飲む（頭を下げる）・巣づくり・土にもぐる
      let pose = null;
      if (digF < 1) pose = 'dig';
      else if (act && still) pose = act.k === 'rest' ? 'rest' : act.k === 'drink' && i === 0 ? 'drink' : act.k === 'eat' && l.traits.meat < 0.3 ? 'eat' : act.k === 'build' && i === 0 && act.at ? 'build' : null;
      const img = pose ? poseImg(memo, key, simg, pose, t, i, SIDE_BOW.includes(plan)) : simg;
      const sw = swim ? swimPhase(rnd, id, i, t, deep, leap) : null, swk = cl(1 - Math.abs(w.sink - m * (fishy ? 0.5 : 0.38)) / (m * 0.5)) * (1 - goP); // 水から来たばかり（うきあがる間）と出ていく間は 少しずつ小さく
      if (sw) { sw.d *= swk; sw.jump *= swk; }
      const wob = swim ? Math.sin(t * 1.7 + j + i * 1.3) * 0.8 : 0; // 水面で小さくゆれる・もぐる・はねる
      const bob = fly ? Math.round(Math.sin(t * 1.3 + j + i) * 3 * sci) : 0, sink = Math.round(w.sink + (swim ? goP * mi * 0.6 : 0) + wob + (sw ? sw.d * mi * 0.72 - sw.jump * mi * 0.6 : 0)); // まとめて1回だけ丸める（別々に丸めると 同じこまで4ドットとんだ）
      const drop = w.drop != null ? Math.round(-(1 - cl((t - w.drop) / 4)) * g.H * 0.22) : 0; // 新しい空の子は、空から降りてくる
      const lift = fly && goP > 0 ? Math.round(-goP * g.H * 0.3) : 0, hp = hop && i <= 1 ? -Math.max(1, Math.round(2 * sci)) : 0;
      const top = y0 - mi + 1 + bob + sink + drop + lift + hp + jy + Math.round(mole * mi);
      const sx = cam.x(x, zi);
      if (mole > 0) { holeAt(b, sx + mi / 2, ground, mi, L); if (mole < 1) dustAt(b, sx + mi / 2, ground, t, L, soil); } // もぐる子の穴（もぐる間・出てくる間）
      if (mole >= 1) continue; // 土の中（窓には出ない）
      const it = { wid: `${id}:${i}`, lid: l.id, y: ground, kind: 'cr', img, gx: x, top, z: zi, flip: !dir, fly, swim, wy: swim ? y0 - 1 : Infinity, fade: Math.min(fade, fv, digF), cut: mole > 0 ? ground : Infinity };
      if (mi > w.ms) w.ms = mi;
      list.push(it); w.last.push(it);
      // 水面：水を切るあと・もぐる／出る／はねる時の波紋としぶき・もぐっている間のあわ（海の底の窓は ときどき あわ）
      if (sw && fade > 0.3) {
        const wc = model.water.col, mx = sx + mi / 2;
        if (sw.d < 0.3 && !sw.jump && moving) { const k = inkCols(img); if (k.b >= 0) wakeAt(b, Math.round(dir ? sx + k.l + 1 : sx + k.n - 2 - k.l), Math.round(dir ? sx + k.r : sx + k.n - 1 - k.r), y0, mi, dir ? -1 : 1, t, L, wc); } // 体のうしろのはしから・前のはしに小さな波
        if (sw.ring != null) ringAt(b, mx, y0, mi, sw.ring, L, wc);
        if (sw.splash != null) splashAt(b, mx, y0, mi, sw.splash, L, wc);
        if (sw.d > 0.6) bubblesAt(b, mx, top + mi * 0.55, y0, t + i, L, wc, 2);
      }
      if (paddle && fly && fade > 0.3 && (t + j * 0.37 + i) % 5 < 1.6) bubblesAt(b, sx + (dir ? mi * 0.75 : mi * 0.25), top + mi * 0.5, top - mi * 0.6, t + i, L, model.water.col, 3);
      // 小さな粒：食べる草のゆれ・土ぼこり・新しい種の光・雪の足あと
      if (pose === 'eat') grassAt(b, sx + (dir ? mi * 0.85 : mi * 0.15), ground, mi, t, L, grassC);
      if (pose === 'build' || pose === 'dig') dustAt(b, sx + mi / 2, ground, t, L, soil);
      if (arrive != null && i === 0) sparkleAt(b, info, sx + mi / 2, top + mi * 0.6, mi, t - arrive, causeColor(v, 'speciation', l.id)); // きっかけのある新しい種は、その操作の色の光
      w.pts = w.pts || [];
      if (moving && se && se.snow > 0.05 && !fly && !swim && snowAt(x + (mi >> 1), ground) && t - (w.pts[i] ?? -9) > 0.45) { w.pts[i] = t; prints.push({ gx: x + (mi >> 1) + (Math.floor(t * 2.5) % 2), sx: Math.round(sx + mi / 2) + (Math.floor(t * 2.5) % 2), y: ground, t }); }
      // 共生：小さな系統が、先頭の背に乗る。すみつく系統（ルール版5）は、相手の体のわきに生えるように小さくくっつく（来た時・はなれた時も少しずつ）
      const rdNow = i === 0 && !ghost && !bouncy ? riders.find((o) => o.host === l.id) : null; // ルール版14：はねる子・けだまの背には乗らない（はねると とんだ）
      if (i === 0) { if (rdNow) w.rd = rdNow; const want2 = rdNow ? 1 : 0, rv0 = w.rv ?? (prev ? 0 : want2); w.rv = rv0 + Math.max(-dtz * 2, Math.min(dtz * 2, want2 - rv0)); }
      const rd = i === 0 && w.rv > 0.02 && w.rd;
      if (rd) {
        const grow = (rd.genome?.parasite ?? 0) >= 0.5, m2 = Math.max(4, Math.round(mi * (grow ? 0.36 : 0.45))), rk = `cr:${rd.dna.seed}:${rd.dna.ad || 0}:${(f + 1) % FRAMES}`, rimg = memo(rk, () => drawCreature(lookDna(rd), (f + 1) % FRAMES));
        // すみつく子は体のわき：相手がふりむいた時は、反対のわきへ数こまかけてすべるように（12/9 夜：8ドットとんでいた）
        const off = grow ? (dir ? Math.round(mi * 0.08) : mi - m2 - Math.round(mi * 0.08)) : (mi - m2) >> 1;
        w.ro = w.ro == null || !prev ? off : w.ro + Math.max(-mi * 2 * dtz, Math.min(mi * 2 * dtz, off - w.ro));
        const rimgS = sized(rk, rimg, m2, [ROLE.EYE, ROLE.GLOW]), gx = x + Math.round(w.ro), gy = riderTop(img, !dir, rimgS, grow ? dir : !dir, Math.round(w.ro), top, grow, mi, m2);
        const ri = { wid: `${id}:r`, lid: rd.id, y: ground + 0.1, kind: 'cr', img: rimgS, gx, top: gy, z: zi, flip: grow ? dir : !dir, fly: true, swim: false, wy: Infinity, fade: Math.min(fade, fv, w.rv, digF) };
        list.push(ri); w.last.push(ri);
      }
    }
  }
}
