// 窓の町（things.js から分けた）：建物の場所・遺跡の草・文明の見た目の動き（胞子・泡）
//   建物の表：建材（文明の素材）× 手・触手・共生（入口の形）× くらす所（土台）× 技術の段 ＋ 文明の見た目（art/building-civ.js）
//   地下の町は 地上に出ている物（入り口・たて穴・換気の口・明かりとり・小屋）、深い海の町は 海面の塔・浮きと海の中のドーム
//   h：things.js の道具 { memo, span, rowOf, scaleAt }（同じとっておきを使う）
import { makeCulture, randomBuilding, drawBuilding, MATERIALS } from '../../art/building.js';
import { civLook, civAdd, C_ROLE } from '../../art/building-civ.js';
import { drawUnder, drawDeep, UNDER_KINDS, DEEP_KINDS, DEEP_WL } from '../../art/building-under.js';
import { B_ROLE } from '../../art/building-materials.js';
import { drawTent } from '../../art/tent.js';
import { makeRng, hashString } from '../../core/rng.js';
import { K } from './terrain.js';

export const MOSS = 31, MOSS_L = 30, MOSS_D = 29, BLOOM = 28; // 遺跡にしげる草（役わりの番号）：ふつう・日のあたる葉・かげ・小さな花
export const MOSS_ROLES = [MOSS, MOSS_L, MOSS_D, BLOOM];
export { DEEP_WL };

// 地下の町の2軒目から：発明で出やすい物がかわる（運ぶ・動かす＝たて穴、暖・涼・金属＝換気、明かり・ガラス＝明かりとり）
function underKind(look, r) {
  const w = { shaft: 1 + (look.fns.carry || look.fns.move ? 2 : 0), vents: 1 + (look.fns.warmth || look.fns.cool || look.fns.smelt ? 2 : 0), skylight: 0.6 + (look.fns.light || look.glass ? 2 : 0), hut: 1, gate: 0.4 };
  let x = r.next() * Object.values(w).reduce((a, b) => a + b, 0);
  for (const k of UNDER_KINDS) if ((x -= w[k]) <= 0) return k;
  return 'hut';
}

// 深い海の町の場所：海の行で、ドームがのびる下の行も海の所（なければ null＝前のまま地上か水の上に）
function deepSpot(g, z0, frac, h) {
  for (const dz of [0, 0.05, -0.05, 0.1, -0.1, 0.16, 0.22]) {
    const z = Math.min(0.85, Math.max(0.3, z0 + dz)), y = h.rowOf(g, z), m = Math.max(8, Math.round(64 * h.scaleAt(z) * 1.3));
    const sp = h.span(g, y, [K.WATER]);
    if (!sp || sp[1] - sp[0] < m) continue;
    const x = Math.round(sp[0] + frac * (sp[1] - sp[0] - m)), below = Math.min(g.H - 1, y + Math.round(((63 - DEEP_WL) * m) / 64));
    if ([0.2, 0.5, 0.8].every((f) => g.mask[below * g.W + Math.round(x + m * f)] === K.WATER)) return { x, y, z };
  }
  return null;
}

// 新しい町（12/9）：はじめはテント1つから（発明がなく、生まれて TENT_TICKS より若い町の1軒目）。年月で1軒ずつふえる（buildings）
const TENT_TICKS = 400;
const youngCiv = (c, tick) => c.state === 'alive' && tick - (c.born ?? -1e9) < TENT_TICKS && !(c.techLevel > 0) && !(c.techs || []).length;
// 深い海の町の絵から、海の中の所だけ（海面より上を消す・下にそろったまま）
const seabed = (img) => ({ ...img, pixels: img.pixels.map((row, y) => (y < DEEP_WL - 1 ? row.map(() => 0) : row)) });
// 12/12 軽く：町の見た目 civLook を 毎こま 全部の町で作りなおしていた（大きい町の星で 1こま 約0.18ms）→ 見た目に効く値が同じ間は とっておく（絵は同じ）。
//   効く値：発明（中身は書きかえられず、足す・けずるだけ＝数と はじめ・おわりの id）・段・材料・エネルギー・すみか・場所・気候・しずか・菌の育ちの段（年月）
const lookMemo = new Map();
const growStage = (c, tick) => { const age = Math.max(0, tick - (c.born ?? tick)); return age > 9000 ? 3 : age > 4500 ? 2 : age > 1800 ? 1 : 0; }; // building-civ.js の grown と同じ
export function civLookOf(c, tick, gk = '') {
  const T = c.techs || [], k = `${c.state}|${T.length}|${T[0]?.id}|${T[T.length - 1]?.id}|${c.techLevel}|${c.material}|${c.energy}|${c.habitat}|${c.home}|${c.clim}|${c.dormant != null}|${growStage(c, tick)}`;
  const id = `${gk}:${c.id}`, m = lookMemo.get(id);
  if (m && m.k === k) return m.look;
  const look = civLook(c, tick);
  if (lookMemo.size > 300) lookMemo.clear();
  lookMemo.set(id, { k, look });
  return look;
}
export function buildingSlots(g, model, v, h) {
  const civs = v.civs, looks = new Map(civs.map((c) => [c.id, civLookOf(c, v.tick, g.key)]));
  const sig = civs.map((c) => `${c.id}${youngCiv(c, v.tick) ? 'y' : ''}${c.state}${c.buildings}${c.floatTech ? 'f' : ''}${c.material}${Math.round(c.ruin * 5)}${c.habitat}${c.techLevel}${c.energy}${c.blend ? 'b' : ''}${looks.get(c.id).sig}`).join(',');
  return h.memo(`bd:${g.key}:${sig}`, () => {
    // 場所は「町と何軒目か」だけで決める（12/8：どこかの町が大きくなると、ほかの町の家がぜんぶとんでいた）
    const out = [], memo = h.memo;
    // 見せる町：生きている大きな町から3つ＋いちばん新しい遺跡1つ（前は最後の2つだけ）
    const alive = civs.filter((c) => c.state === 'alive').sort((a, b) => b.buildings - a.buildings || (a.id < b.id ? -1 : 1));
    const pick = [...alive.slice(0, 3), ...civs.filter((c) => c.state === 'ruin').slice(-1)];
    // 海の見える窓：深い海の町が3つに入らなくても、沖に1つ（海の中の明かり）。海の場所がなければ出さない
    const off = g.water.length > 40 && !pick.some((c) => looks.get(c.id).deep) ? alive.find((c) => looks.get(c.id).deep) : null;
    if (off) pick.push(off);
    for (const c of pick) {
      const material = MATERIALS.includes(c.material) ? c.material : MATERIALS[0], look = looks.get(c.id);
      // 技術が4段をこえると、同じ色の機械の建物がまじる（文明が進んだしるし）
      const tech = Math.min(6, c.techLevel ?? 0), habitat = c.habitat || undefined; // ルール版6：技術の段に終わりはないが、建物の表は6段まで
      const cul = memo(`cul:${c.cultureSeed}:${material}:${c.floatTech}:${c.hands}:${habitat}:${tech}`, () => makeCulture(c.cultureSeed, { material, floatTech: c.floatTech, hands: c.hands, habitat, tech }));
      const mach = tech >= 4 && material !== 'machine' ? memo(`cul:${c.cultureSeed}:machine:${c.floatTech}:${c.hands}:${habitat}:${tech}`, () => makeCulture(c.cultureSeed, { material: 'machine', hue: cul.hue, floatTech: c.floatTech, hands: c.hands, habitat, tech })) : null;
      const n = c === off ? 2 : c.state === 'ruin' ? 2 : Math.min(5, 1 + Math.floor(c.buildings / 2)); // 町が大きいほど、奥まで家が広がる
      const h0 = (hashString(String(c.id)) % 1000) / 1000;
      for (let i = 0; i < n; i++) {
        const r = makeRng('land-town', model.fixed.terrainSeed, c.id, i), k = h0 * 7 + i;
        const z = 0.36 + ((k * 0.37 + r.next() * 0.08) % 0.36), y = h.rowOf(g, z), w = Math.round(64 * h.scaleAt(z) * 1.3);
        const ruin = c.state === 'ruin' ? Math.min(1, 0.5 + c.ruin * 0.5) : 0, base = { cid: c.id, i, energy: c.energy, ruin };
        // 深い海の町：海面の塔・浮きと、海の中のドーム（文明の色）
        if (look.deep && g.water.length > 40) {
          const d = deepSpot(g, c === off ? 0.3 + 0.05 * i : z, (k * 0.618) % 1, h); // 12/12：沖の町は 沖（地平に近い・小さく）に。手前の水に大きく浮かない
          if (d) {
            const kind = i === 0 ? 'spire' : DEEP_KINDS[hashString(`${c.cultureSeed}:${i}`) % DEEP_KINDS.length], key = `dp:${c.cultureSeed}:${i}:${kind}:${look.sig}`;
            out.push({ ...base, ...d, key, bd: memo(key, () => ({ d: { foundation: 'underwater' }, img: drawDeep(cul, look, kind, `w${i}`) })), float: false, deep: true, nomad: false });
            continue;
          }
        }
        if (c === off) continue; // 沖の町は海の上だけ
        if (model.under) { // 海の底の窓（12/9 夜）：町は深い海のドーム（海の中の所だけ）を底に
          const sp0 = h.span(g, y, [K.GROUND]);
          if (!sp0 || sp0[1] - sp0[0] < w) continue;
          const x = Math.round(sp0[0] + ((k * 0.618 + r.next() * 0.2) % 1) * (sp0[1] - sp0[0] - w)), kind = i === 0 ? 'domes' : DEEP_KINDS[hashString(`${c.cultureSeed}:${i}`) % DEEP_KINDS.length], key = `sea:${c.cultureSeed}:${i}:${kind}:${look.sig}`;
          out.push({ ...base, x, y, z, key, bd: memo(key, () => ({ d: { foundation: 'ground' }, img: seabed(drawDeep(cul, look, kind, `w${i}`)) })), float: false, deep: false, nomad: false });
          continue;
        }
        const sp = h.span(g, y, habitat === 'water' ? [K.GROUND, K.WATER] : [K.GROUND]); // 水べの町は水の上にも（柱で立つ）
        if (!sp || sp[1] - sp[0] < w) continue;
        const x = Math.round(sp[0] + ((k * 0.618 + r.next() * 0.2) % 1) * (sp[1] - sp[0] - w));
        // まざった町（ルール版4）：1つおきに相手の町の形と色
        const other = c.blend && i % 2 === 1 ? memo(`cul:${c.blend}:${material}:${c.floatTech}:${c.hands}:${habitat}:${tech}`, () => makeCulture(c.blend, { material, floatTech: c.floatTech, hands: c.hands, habitat, tech })) : null;
        const cu = other || (mach && i % 3 === 2 ? mach : cul);
        let key, bd;
        if (look.under) { // 地下の町：1軒目は丘の入り口、ほかは発明しだい
          const kind = i === 0 ? 'gate' : underKind(look, makeRng('civ-under-pick', c.cultureSeed, i));
          key = `ud:${cu.seed}:${i}:${kind}:${look.sig}`;
          bd = memo(key, () => ({ d: { foundation: 'ground' }, img: drawUnder(cu, look, kind, `w${i}`) }));
        } else if (i === 0 && !other && !look.deep && youngCiv(c, v.tick)) {
          key = `tent:${c.cultureSeed}`;
          bd = memo(key, () => ({ d: { foundation: 'ground' }, img: drawTent(cu, c.cultureSeed) }));
        } else {
          key = `bd:${other ? c.blend : c.cultureSeed}:${i}:${cu.material}:${c.floatTech}:${habitat}:${tech}:${look.sig}`;
          bd = memo(key, () => { const d = randomBuilding(cu, `w${i}`); return { d, img: drawBuilding(d, cu, civAdd(look, `w${i}`)) }; });
        }
        out.push({ ...base, x, y, z, key, bd, float: bd.d.foundation === 'floating', nomad: c.nomad && c.state === 'alive' && !look.under, lo: sp[0], hi: sp[1] - w });
      }
    }
    return out;
  });
}

// さすらう町の地面の家（12/9 しょーくん：家がすべると生き物と見分けにくい）：その場で動かず、CAMP 秒ごとに たたむ
// → GAP 秒だけ見えない → もとの場所の となり（家1つぶんほど）に建てなおす。家ごとに時をずらす。浮く家は things.js でただよう
const CAMP = 70, GAP = 4;
export function nomadCamp(s, m, t) {
  const u = t / CAMP + (hashString(`camp:${s.cid}:${s.i}`) % 1000) / 1000, e = Math.floor(u);
  if ((u - e) * CAMP > CAMP - GAP) return { away: true, e };
  const f = makeRng('town-camp', s.cid, s.i, e).next() * 2 - 1;
  return { away: false, e, x: Math.max(s.lo, Math.min(s.hi, Math.round(s.x + f * m * 1.2))) };
}

// 遺跡：建物の下のほうから草とつたがしげる（ruin が進むほど上まで）。上のほうは古い建物の形が残る（12/8：ぜんぶ緑の影絵に見えていた）
// 草は3つの明るさ（ふちは かげ・上と左は日のあたる葉）＋ところどころ小さな花。上からはつたが垂れる
export function overgrown(key, img, ruin, memo) {
  const step = Math.round(ruin * 4);
  return memo(`ov:${key}:${step}`, () => {
    const n = img.pixels.length, src = img.pixels, px = src.map((row) => row.slice()), level = n * (1 - (step / 4) * 0.62);
    const hash = (x, y) => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5; return h - Math.floor(h); };
    const on = (x, y) => x >= 0 && y >= 0 && x < n && y < n && !!src[y][x];
    const vine = (x) => hash(x, 7) < 0.1 + step * 0.05; // つたが垂れる列
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (!src[y][x]) continue;
      const f = hash(x, y);
      let top = -1; for (let yy = 0; yy <= y; yy++) if (src[yy][x]) { top = yy; break; } // この列の屋根
      const grown = y > level + f * 8 - 4, hanging = vine(x) && y - top < 2 + step * 2 + Math.floor(f * 3), spot = f < 0.035 * step && (x + y) % 3 === 0;
      if (!grown && !hanging && !spot) continue;
      const edge = !on(x - 1, y) || !on(x + 1, y) || !on(x, y + 1), lit = !on(x, y - 1) || !on(x - 1, y) || (y > 0 && px[y - 1][x] !== MOSS && px[y - 1][x] !== MOSS_L && px[y - 1][x] !== MOSS_D && px[y - 1][x] !== BLOOM);
      px[y][x] = edge && !lit ? MOSS_D : lit && f > 0.3 ? MOSS_L : f > 0.93 && grown ? BLOOM : (x + y) % 4 === 0 && f < 0.5 ? MOSS_D : f > 0.72 ? MOSS_L : MOSS;
    }
    const palette = img.palette.slice();
    palette[MOSS] = [74, 112, 62]; palette[MOSS_L] = [118, 156, 80]; palette[MOSS_D] = [44, 72, 46]; palette[BLOOM] = [226, 210, 150];
    return { pixels: px, palette };
  });
}

// 文明の見た目の動き（毎こま・数ドットだけ）：菌の町の胞子はかさから ゆれながら上へ、深い海の町の泡は明かりから海面へ
// 出る時も消える時も うすく（とばない・ぱっと出ない）。夜の胞子は小さな光も足す
export function townFx(b, s, x, t, L, info) {
  const fx = s.fx, k = s.img.pixels.length / 64, pal = s.img.palette, fade = s.fade ?? 1, seed = (s.i ?? 0) * 0.13;
  if (fade < 0.3) return;
  const dot = (X, Y, c, a) => {
    X = Math.round(X); Y = Math.round(Y);
    if (X < 0 || Y < 0 || X >= b.W || Y >= b.H || a <= 0.02) return;
    const o = (Y * b.W + X) * 4; b.d[o] += (c[0] - b.d[o]) * a; b.d[o + 1] += (c[1] - b.d[o + 1]) * a; b.d[o + 2] += (c[2] - b.d[o + 2]) * a;
  };
  const sp = pal[C_ROLE.SPORE];
  if (sp) fx.spores.slice(0, 6).forEach(([px, py], j) => {
    for (let q = 0; q < 2; q++) {
      const ph = (t * 0.08 + j * 0.37 + q * 0.5 + seed) % 1, X = x + px * k + Math.sin(t * 0.7 + j * 2.1 + q * 3) * 2 * k, Y = s.top + py * k - ph * 18 * k;
      const a = Math.min(1, ph * 5, (1 - ph) * 2.5) * 0.85 * fade;
      dot(X, Y, sp, a);
      if (q === 0 && j < 3 && L.night > 0.3 && info.lights.length < 50) info.lights.push([Math.round(X), Math.round(Y), `${sp[0]},${sp[1]},${sp[2]}`, 1.8, 0.3 * L.night * a]);
    }
  });
  // 海の中の明かり：ドームのまわりがぼんやり光る（昼もうっすら・ゆっくり息をするように）
  const dc = pal[C_ROLE.DEEP];
  if (fx.glows && dc) fx.glows.forEach(([px, py, rw], j) => {
    if (info.lights.length < 50) info.lights.push([Math.round(x + px * k), Math.round(s.top + py * k), `${dc[0]},${dc[1]},${dc[2]}`, Math.max(2, rw * k * 0.9), (0.12 + 0.26 * L.night) * fade * (0.85 + 0.15 * Math.sin(t * 0.5 + j * 1.7))]);
  });
  if (fx.bubbles.length) {
    const wl = s.top + (fx.wl ?? 30) * k, col = pal[B_ROLE.FOAM];
    fx.bubbles.slice(0, 8).forEach(([px, py], j) => {
      const y0 = s.top + py * k, ph = (t * 0.2 + j * 0.31 + seed) % 1, Y = y0 + (wl - y0) * ph, X = x + px * k + Math.sin(t * 2.3 + j) * 0.8;
      if (Y > wl + 1) dot(X, Y, col, 0.6 * fade * Math.min(1, ph * 6));
      else { dot(X - 1, wl, col, 0.5 * fade); dot(X + 1, wl, col, 0.5 * fade); }
    });
  }
}
