// 体の部位（ルール版7・14）：体を「部位のリスト」で遺伝させる。部位ごとに 種類 t・数 n・大きさ s・つく場所 at・左右の対 sym
//   変異：大きく／小さく・ふえる（複製）・分かれる（分裂）・まとまる（結合）・つく場所が変わる・左右が変わる・なくなる・まれに新しい部位
//   働きとコスト：脚→歩く・翼→飛ぶ（体と殻が重いほど飛びにくい）・ヒレ→泳ぐ・腕と触手→つかむ・目と触角→見つける
//                 角・とげ・殻→守る（殻は重く遅い）・しっぽ→速さ・えり→目立つ。部位が多く大きいほど、生きるためのエネルギーがいる
//   どの体がよいかは決めない（場所と、まわりの命との関係が選ぶ）。絵は前の器官の値（armDev など）にも写すので、前の絵の道具でも描ける
import { makeRng, clamp } from '../core/rng.js';
import { COEF } from './params.js';

export const PART_TYPES = ['leg', 'arm', 'wing', 'fin', 'tentacle', 'eye', 'horn', 'tail', 'spike', 'shell', 'antenna', 'frill', 'neck', 'beak', 'plate', 'lamp']; // neck・beak：ルール版13・plate 背中の板・lamp 光る器官：ルール版14
export const ANCHORS = ['head', 'front', 'mid', 'back', 'top', 'under', 'tail'];
const OLD_TYPES = PART_TYPES.slice(0, 14); // ルール版14：背中の板・光る器官は 変異では生えず、暑さ・暗さに合っていく時だけ（pulse.js）。腕や触手が生える割合は前と同じ（100星で町がへった）
const DEV = { leg: 'legDev', arm: 'armDev', wing: 'wingDev', fin: 'finDev', tentacle: 'tentacleDev', eye: 'eyeDev', horn: 'hornDev', tail: 'tailDev', neck: 'neckDev' };
const HOME = { leg: 'under', arm: 'front', wing: 'back', fin: 'mid', tentacle: 'under', eye: 'head', horn: 'head', tail: 'tail', spike: 'top', shell: 'top', antenna: 'head', frill: 'head', neck: 'front', beak: 'head', plate: 'top', lamp: 'head' };
const MAXN = { leg: 8, arm: 6, wing: 4, fin: 6, tentacle: 6, eye: 8, horn: 4, tail: 3, spike: 6, shell: 1, antenna: 2, frill: 1, neck: 2, beak: 1, plate: 4, lamp: 2 }; // 首は2つまで（ルール版14：ふえると頭が2つ＝ヒドラ）
const UPKEEP = { leg: 0.6, arm: 0.7, wing: 1.2, fin: 0.5, tentacle: 0.6, eye: 0.5, horn: 0.5, tail: 0.4, spike: 0.3, shell: 0.8, antenna: 0.2, frill: 0.3, neck: 0.5, beak: 0.15, plate: 0.3, lamp: 0.15 };
export const LEGLESS = ['blob', 'floater', 'plantoid', 'crystal', 'serpent', 'fish']; // ルール版13：ヘビ・魚も脚で歩かない
export const NECKY = ['quad', 'biped', 'avian', 'serpent', 'theropod'], BEAKLESS = ['plantoid', 'crystal']; // 首が描かれる体型・くちばしが描かれない体型（描かれない部位は働かない）
// ルール版16（12/12）：はたらかない（絵に出ない）首・くちばしは子に受けつがない（体型が変わった子・新しく生えた部位・まざる子・のっとり。genome.js）
export const idlePart = (t, plan) => (t === 'neck' && !NECKY.includes(plan)) || (t === 'beak' && BEAKLESS.includes(plan));
export const dropIdle = (parts, plan) => (parts && parts.some((x) => idlePart(x.t, plan)) ? parts.filter((x) => !idlePart(x.t, plan)) : parts);
const r2 = (v) => Math.round(v * 100) / 100;
// ルール版14：体型の はたらき（体型 その2）。LIGHT 翼で浮きやすい・HIDE まぎれる（ヘビは草に・もぐる子は土に）・FUR 毛（寒さに強い）
const LIGHT = { avian: 1.35, bat: 1.4, insect: 1.6 }, HIDE = { serpent: 0.2, digger: 0.35 }, FUR = { fluff: 0.9, digger: 0.45, bat: 0.35, hopper: 0.25 };

// 前の DNA（器官の値だけ）から、同じ見た目になる部位のリストを作る
export function partsFromDna(d) {
  const out = [], add = (t, n, s, at = HOME[t], sym = 0) => { if (s >= 0.15) out.push({ t, n, s: r2(s), at, sym }); };
  add('leg', LEGLESS.includes(d.bodyPlan) ? 0 : d.bodyPlan === 'quad' ? 2 : 1, d.legDev ?? 0, 'under', 1);
  add('arm', (d.armCount ?? 2) >= 4 ? 2 : 1, d.armDev ?? 0, 'front', 1);
  add('wing', 1, d.wingDev ?? 0, 'back', 1);
  add('fin', 1, d.finDev ?? 0, 'mid', 1);
  add('tentacle', 3, d.tentacleDev ?? 0, 'under', 0);
  add('eye', Math.max(1, d.eyeCount ?? 1), d.eyeDev ?? 0, 'head', 0);
  add('horn', 1, d.hornDev ?? 0, 'head', 0);
  add('tail', 1, d.tailDev ?? 0, 'tail', 0);
  return out.filter((x) => x.n > 0);
}
const count = (parts, t, pred = () => true) => parts.filter((x) => x.t === t && pred(x)).reduce((a, x) => a + x.n * (x.sym ? 2 : 1), 0);
const amount = (parts, t) => parts.filter((x) => x.t === t).reduce((a, x) => a + x.n * (x.sym ? 2 : 1) * x.s, 0);
const biggest = (parts, t) => parts.filter((x) => x.t === t).reduce((a, x) => Math.max(a, x.s), 0);

// 部位 → 前の器官の値（絵の道具がそのまま使える）
export function syncDevs(d) {
  const P = d.parts;
  if (!P) return d;
  const o = { ...d };
  for (const [t, k] of Object.entries(DEV)) o[k] = r2(biggest(P, t));
  if (LEGLESS.includes(o.bodyPlan)) o.legDev = 0;
  o.armCount = count(P, 'arm') >= 4 ? 4 : 2;
  o.eyeCount = clamp(count(P, 'eye', (x) => x.at === 'head') || 1, 1, 3);
  return o;
}

// ルール版16（しょーくん「浮遊をばらけさせる」）：浮く体（浮遊）も翼と同じく、体と殻が重いほど浮きにくく・浮き袋のぶんエネルギーがいる（前は大きさによらず 0.85 でただ＝陸にもすぐ広がって 100星中34星でいちばん多かった）
// ルール版13：首（描かれる体型だけ）→ 高い木にとどく reach・遠くが見える／くちばし → ついばむ（とげの草を食べやすい・つかむ）
//   ヘビの体 → 草にまぎれる hide・少し泳げる／鳥の体 → かるくて飛びやすい／魚の体 → よく泳ぐ
// 部位から働きを数える（genome.js の traits が使う）。前の器官の値の式と同じ見た目なら同じくらいの働きになるよう合わせ、
// 数がふえるほど少しずつ強く（脚がふえると歩きやすい・目がふえると見つけやすい・角がふえると守りやすい）
export function partTraits(d, size) {
  const P = d.parts, legless = LEGLESS.includes(d.bodyPlan), big = (t) => biggest(P, t), cnt = (t) => count(P, t);
  const shell = clamp(amount(P, 'shell'), 0, 1);
  const legs = legless ? 0 : clamp(big('leg') * (0.85 + 0.075 * Math.min(6, cnt('leg'))), 0, 1);
  const plan = d.bodyPlan, neck = NECKY.includes(plan) ? big('neck') : 0, beak = BEAKLESS.includes(plan) ? 0 : big('beak');
  const buoyancy = clamp(plan === 'floater' ? 0.85 * Math.min(1, 1.05 / (0.55 + size + shell * 0.8)) : big('wing') * 0.7 * (1 + 0.075 * Math.max(0, cnt('wing') - 2)) * (1.05 / (0.55 + size + shell * 0.8)) * (LIGHT[plan] || 1), 0, 1); // 体と殻が重いほど飛びにくい・鳥・コウモリ・虫はかるい
  const aquatic = clamp(Math.max(big('fin') * (0.9 + 0.05 * Math.min(4, cnt('fin'))), plan === 'blob' ? 0.35 : plan === 'fish' ? 0.7 : plan === 'serpent' ? 0.4 : plan === 'hopper' ? 0.3 : 0, big('tentacle') * 0.3), 0, 1); // ルール版14：はねる子（カエル）も少し泳ぐ
  const grip = Math.max(big('arm') * clamp(cnt('arm') / 2, 0.5, 1.3), big('tentacle') * 0.8 * (0.8 + 0.07 * Math.min(6, cnt('tentacle'))), beak * 0.55);
  const heads = neck > 0 && cnt('neck') >= 2 ? 2 : 1, lamp = big('lamp'), plate = clamp(amount(P, 'plate') * 0.5, 0, 1); // ルール版14：頭が2つ・光る器官・背中の板
  const eyes = cnt('eye'), detect = clamp(big('eye') * (0.6 + 0.2 * Math.min(3, eyes)) + Math.max(0, eyes - 3) * 0.04 + amount(P, 'antenna') * 0.2 + neck * 0.15 + (heads - 1) * 0.12 + (plan === 'bat' ? 0.2 : 0), 0, 1); // コウモリは耳で さがす
  const defense = clamp(big('horn') * 0.55 * (1 + 0.1 * Math.max(0, cnt('horn') - 1)) + amount(P, 'spike') * 0.15 + shell * 0.55 + plate * 0.25, 0, 1);
  const show = clamp(amount(P, 'frill') * 0.4, 0, 0.4), tail = clamp(big('tail') * (1 + 0.1 * Math.max(0, cnt('tail') - 1)), 0, 1);
  const upkeep = 0.85 * P.reduce((a, x) => a + x.n * (x.sym ? 2 : 1) * x.s * UPKEEP[x.t], 0) * (plan === 'insect' ? 0.75 : 1) + (plan === 'floater' ? COEF.floatUpkeep * (0.4 + size) : 0); // 部位が多く大きいほどエネルギーがいる・虫の体は少なくてすむ・浮く体は浮き袋のぶん（ルール版16）
  return { legs, buoyancy, aquatic, fin: big('fin'), grip: clamp(grip, 0, 1), detect, defense, show, tail, shell, upkeep, count: P.reduce((a, x) => a + x.n * (x.sym ? 2 : 1), 0), neck, beak,
    hide: HIDE[plan] || 0, jump: plan === 'hopper' ? 1 : 0, fur: FUR[plan] || 0, burrow: plan === 'digger' ? 0.7 : 0, plate, lamp, heads };
}
// ルール版11：部位を1つ育てる（環境に合っていく向き・genome.js の adaptGenome）。いちばん大きい物を by だけ大きく、なければ小さく生やす
export const partSize = (parts, t) => biggest(parts, t);
export function growPart(parts0, t, by) {
  const P = parts0.map((x) => ({ ...x })), xs = P.filter((x) => x.t === t);
  if (xs.length) { const x = xs.reduce((a, y) => (y.s > a.s ? y : a)); x.s = r2(clamp(x.s + by, 0.15, 1)); if (x.s >= 1 && x.n < MAXN[t] && t !== 'shell' && t !== 'neck') { x.n++; x.s = 0.85; } } // 首は のびるだけ（頭が2つになるのは変異だけ）
  else if (by > 0) P.push({ t, n: 1, s: r2(clamp(0.3 + by * 0.5, 0.15, 1)), at: HOME[t], sym: ['leg', 'arm', 'wing', 'fin'].includes(t) ? 1 : 0 });
  return P;
}
// 変異（向きを決めずランダム）：どの体が残るかは環境と関係が決める
export function mutateParts(parts0, key, boost = 1) {
  const r = makeRng('body-mutate', key), P = parts0.map((x) => ({ ...x }));
  const ops = r.int(1, 2);
  for (let i = 0; i < ops; i++) {
    const roll = r.next(), x = P.length ? P[r.int(0, P.length - 1)] : null;
    if (!x || roll < 0.06 * boost) { // 新しい部位（まれ）：小さく生える（ルール版13までの部位から）
      const t = r.pick(OLD_TYPES);
      P.push({ t, n: 1, s: r2(r.range(0.15, 0.35)), at: r.chance(0.7) ? HOME[t] : r.pick(ANCHORS), sym: ['leg', 'arm', 'wing', 'fin'].includes(t) ? 1 : 0 });
    } else if (roll < 0.5) x.s = r2(clamp(x.s + r.range(-0.22, 0.22) * boost, 0, 1)); // 大きく・小さく
    else if (roll < 0.62) x.n = Math.min(MAXN[x.t], x.n + 1); // ふえる（複製）
    else if (roll < 0.7) { if (x.n < MAXN[x.t] && x.s >= 0.4) { x.n = Math.min(MAXN[x.t], x.n * 2); x.s = r2(x.s * 0.6); } } // 分かれる
    else if (roll < 0.78) { if (x.n >= 2) { x.n = Math.ceil(x.n / 2); x.s = r2(Math.min(1, x.s * 1.3)); } } // まとまる
    else if (roll < 0.86) x.at = r.pick(ANCHORS); // つく場所が変わる
    else if (roll < 0.9) x.sym = x.sym ? 0 : 1; // 左右が変わる
    else if (roll < 0.95) { const y = { ...x, at: r.pick(ANCHORS), s: r2(x.s * 0.7) }; P.push(y); } // 別の場所に同じ部位（複製）
    else x.s = 0; // なくなる
  }
  return P.filter((x) => x.s >= 0.12 && x.n > 0).slice(0, 14); // 小さくなりすぎた部位は消える（退化）
}
// まざる子：部位は半分ずつどちらかから（同じ種類が重なったら大きい方）
export function mixParts(a, b, key) {
  const r = makeRng('body-mix', key), out = [];
  for (const x of [...a, ...b]) if (r.chance(0.5)) { const y = out.find((o) => o.t === x.t && o.at === x.at); if (y) { if (x.s > y.s) Object.assign(y, x); } else out.push({ ...x }); }
  return out.length ? out.slice(0, 14) : a.map((x) => ({ ...x }));
}
// 体のしるし（長期検証の「新しい体」を数える）
export const partsSig = (parts) => parts.map((x) => `${x.t[0]}${x.t[1]}${x.n}${Math.round(x.s * 3)}${x.at[0]}${x.sym}`).sort().join('');
