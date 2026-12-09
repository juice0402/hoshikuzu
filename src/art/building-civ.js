// 文明の見た目（見た目だけ・しくみ src/sim は読むだけ）：町の発明・住み方・場所・年月 → 建物に足す部品
//   用意したタイプを見せるのではなく、組み合わせ（発明のはたらき×段×材料×エネルギー×建物の役目×左右×年月）で毎回ちがう形にする
//   1) 発明の部品（building-techparts.js：風車・水車・アンテナ・灯り・畑・ドーム・壁 など）
//   2) 菌で育つ建物（菌糸・棚のキノコ・屋根の小さなかさ・芽の家・光る胞子。町の年月で少しずつ育つ）
//   3) 地下の町の入り口・4) 深い海の町は building-under.js
// 乱数は 'civ-look'（しくみの乱数とは別の系列）。同じ町・同じ発明なら同じ絵
import { makeRng, hashString } from '../core/rng.js';
import { ROLE } from './palette.js';
import { rect, ellipse, line, put, get, hsl } from './raster.js';
import { B_ROLE } from './building-materials.js';
import { C_ROLE, SIDE, ROOFS, wall, porthole, divingBell } from './building-techparts.js';

export { C_ROLE };
const { PART, PART_D, PART_L, CROP, CROP_D, GLASS, SPORE, MYC, MYC_D, DEEP } = C_ROLE;
const { MAIN: M, SHADOW: SH, LIGHT: LI, ACCENT: AC } = ROLE;
const { WIN, ROOF_D } = B_ROLE;
// いつも光る役わり（夜だけ光る窓 WIN とは別）：胞子・深い海の明かり
export const CIV_GLOW = [SPORE, DEEP];

// 町（しくみの civ・読むだけ）と、いまの tick → 見た目のまとめ（sig が同じなら同じ絵）
export function civLook(c, tick = 0) {
  const techs = c.techs || [], fns = {}, mats = new Set(), ens = new Set();
  let top = null, fungT = 0;
  for (const x of techs) {
    fns[x.fn] = (fns[x.fn] || 0) + 1; mats.add(x.mat); ens.add(x.en);
    if (!top || x.lv > top.lv) top = x;
    if (x.mat === 'fungus' || x.how === 'grow') fungT++;
  }
  const lv = Math.min(9, c.techLevel || 0), partMat = fns.smelt ? 'metal' : top?.mat || c.material || 'stone';
  const fung = c.material === 'fungus' ? 1 : Math.min(0.6, fungT * 0.15 + (c.energy === 'bio' ? 0.1 : 0));
  const age = Math.max(0, tick - (c.born ?? tick)), grown = age > 9000 ? 3 : age > 4500 ? 2 : age > 1800 ? 1 : 0; // 菌の育ち（町の年月で4段）
  const look = {
    fns, lv, partMat, glass: !!fns.glassmake || mats.has('glass'), en: c.energy || 'fire', ens: [...ens].sort(),
    fung: Math.round(fung * 4) / 4, stage: fung > 0.2 && c.state !== 'ruin' ? grown : 0,
    under: c.habitat === 'burrow', deep: c.home === 'r7' && c.habitat === 'water', water: c.habitat === 'water',
  };
  const fk = Object.keys(fns).sort().map((f) => f + Math.min(3, fns[f])).join('.');
  look.base = `${fk}|${lv}|${partMat}|${look.glass ? 'g' : ''}|${look.fung}|${look.stage}|${look.en}|${look.under ? 'u' : ''}${look.deep ? 'd' : ''}`; // 部品のえらび方（乱数）はこちら
  // ルール版11：気候に合わせた家（しくみの c.clim：hot・cold・wet・dry・mild）・しずかな村（c.dormant）。地下と深い海の町は気候の家にしない
  look.clim = c.state === 'alive' && !look.under && !look.deep ? c.clim || 'mild' : 'mild';
  look.dormant = c.dormant != null;
  look.sig = `${look.base}|${look.clim}${look.dormant ? 'z' : ''}`;
  return look;
}

// 足す色（部品の材料・畑・ガラス・胞子・菌糸・深い海の明かり）
const MAT_HSL = { wood: [30, 38, 40], metal: [212, 12, 60], stone: [34, 8, 56], glass: [190, 35, 74], shell: [36, 32, 78], bone: [44, 20, 80], silk: [48, 16, 86], coral: [8, 50, 62], clay: [18, 46, 48], ice: [195, 32, 80] };
export function civPalette(pal, cu, look) {
  const r = makeRng('civ-look-pal', cu.seed);
  const [h, s, l] = MAT_HSL[look.partMat] || (look.partMat === 'crystal' ? [cu.accentHue, 45, 64] : look.partMat === 'fungus' ? [cu.hue + 25, 24, 68] : MAT_HSL.stone);
  pal[PART] = hsl(h, s, l); pal[PART_D] = hsl(h + 6, s, l - 18); pal[PART_L] = hsl(h - 6, Math.max(0, s - 6), Math.min(92, l + 14));
  const crop = r.pick([96, 84, 48, 132, 300]);
  pal[CROP] = hsl(crop, 52, 50); pal[CROP_D] = hsl(crop + 12, 48, 33);
  pal[GLASS] = hsl(188, 48, 80);
  pal[SPORE] = hsl(r.pick([118, 168, 290, 52, 200]), 90, 74);
  pal[MYC] = hsl(cu.hue + 20, 22, 82); pal[MYC_D] = hsl(cu.hue + 30, 20, 58);
  pal[DEEP] = hsl(cu.windowHue, 90, 72);
  return pal;
}

// ---- 部品のえらび方：町の発明のはたらき → 部品。建物の役目に合う物は出やすい ----
// slot：side（わき）・roof（屋根の上）・front（前）・wallmount（壁）。ok：その町で作れる形か
const PART_LIST = [
  { k: 'windmill', fn: 'move', slot: 'side', w: 9, h: 22, aff: ['power', 'home', 'store'], ok: (L) => !L.water || L.lv >= 4 },
  { k: 'waterwheel', fn: 'move', slot: 'side', w: 14, h: 14, aff: ['power', 'workshop'], ok: (L) => L.water || L.ens.includes('tide') },
  { k: 'waterwheel', fn: 'water', slot: 'side', w: 14, h: 14, aff: ['power'], ok: (L) => L.water },
  { k: 'watertower', fn: 'water', slot: 'side', w: 10, h: 18, aff: ['store', 'home'] },
  { k: 'lamps', fn: 'light', slot: 'side', w: 5, h: 11, aff: ['home', 'shrine', 'tower'] },
  { k: 'beacon', fn: 'light', slot: 'roof', w: 5, h: 9, aff: ['tower', 'shrine'] },
  { k: 'field', fn: 'grow', slot: 'side', w: 13, h: 8, aff: ['home', 'store'] },
  { k: 'field', fn: 'food', slot: 'side', w: 11, h: 7, aff: ['home'] },
  { k: 'oven', fn: 'food', slot: 'side', w: 15, h: 9, aff: ['home', 'workshop'] },
  { k: 'observatory', fn: 'sense', slot: 'side', w: 11, h: 14, aff: ['tower', 'shrine'] },
  { k: 'dome', fn: 'sense', slot: 'roof', w: 7, h: 6, aff: ['tower', 'shrine', 'workshop'] },
  { k: 'dome', fn: 'compute', slot: 'roof', w: 7, h: 8, aff: ['shrine', 'workshop', 'tower'] },
  { k: 'antenna', fn: 'talk', slot: 'roof', w: 6, h: 14, aff: ['tower', 'shrine', 'home'] },
  { k: 'wall', fn: 'defend', slot: 'front', aff: ['home', 'store', 'tower'] },
  { k: 'silo', fn: 'store', slot: 'side', w: 9, h: 19, aff: ['store', 'workshop'] },
  { k: 'furnace', fn: 'smelt', slot: 'side', w: 10, h: 18, aff: ['workshop', 'power'] },
  { k: 'kiln', fn: 'glassmake', slot: 'side', w: 13, h: 9, aff: ['workshop'] },
  { k: 'vents', fn: 'cool', slot: 'roof', w: 5, h: 9, aff: ['workshop', 'power', 'store'] },
  { k: 'chimney', fn: 'warmth', slot: 'roof', w: 4, h: 14, aff: ['home', 'workshop'] },
  { k: 'crane', fn: 'carry', slot: 'side', w: 11, h: 22, aff: ['store', 'workshop'] },
  { k: 'mooring', fn: 'fly', slot: 'side', w: 6, h: 26, aff: ['tower', 'store'] },
  { k: 'porthole', fn: 'dive', slot: 'wallmount', aff: ['home', 'tower', 'store'] },
  { k: 'herbs', fn: 'heal', slot: 'side', w: 11, h: 8, aff: ['home', 'shrine'] },
  { k: 'solar', fn: 'clean', slot: 'roof', w: 8, h: 7, aff: ['power', 'home', 'workshop'] },
  { k: 'annex', fn: 'shelter', slot: 'side', w: 10, h: 13, aff: ['home', 'store'] },
];

// 描いてある所のはし（rows y0〜y1 の中でいちばん外）
function edges(g, y0, y1) {
  let a = 64, b = -1;
  for (let y = Math.max(0, y0); y <= Math.min(63, y1); y++) { const row = g[y]; for (let x = 0; x < 64; x++) if (row[x]) { a = Math.min(a, x); break; } for (let x = 63; x >= 0; x--) if (row[x]) { b = Math.max(b, x); break; } }
  return [a, b];
}
function topAt(g, x) { for (let y = 0; y < 64; y++) if (g[y][x]) return y; return 64; }
// 屋根の上で、幅 w がほぼ平らで上に h あいている所（左のはし x と上の行 base）。ほかの部品とは重ねない
function roofSpot(g, c, w, h, r, used) {
  const out = [];
  for (let x = c.x0 + 1; x + w - 1 <= c.x1 - 1; x++) {
    if (used.some(([a, b]) => x <= b + 2 && x + w - 1 >= a - 2)) continue;
    let lo = 99, hi = -1;
    for (let k = 0; k < w; k++) { const t = topAt(g, x + k); lo = Math.min(lo, t); hi = Math.max(hi, t); }
    if (hi - lo <= 1 && lo - h >= 2 && lo < c.y1 - 2) out.push([x, lo]);
  }
  return out.length ? r.pick(out) : null;
}

// drawBuilding の add（building.js）：本体を描いたあと、輪郭をつける前に呼ばれる
export function civAdd(look, key) {
  return {
    draw(c, door) {
      const r = makeRng('civ-look', c.dna.seed, key, look.base ?? look.sig); // 気候で建てかえても、発明の部品の場所は同じ
      c.fx = { spores: [], bubbles: [] };
      addParts(c, look, r, door);
      if (look.fung > 0.2) fungusGrowth(c, look, r);
      if (look.clim && look.clim !== 'mild') climateParts(c, look, makeRng('civ-clim', c.dna.seed, key, look.clim), door);
    },
    done(out, c) { civPalette(out.palette, c.cu, look); climatePalette(out.palette, c.cu, look); out.fx = c.fx; return out; },
  };
}

function addParts(c, look, r, door) {
  const { g, fn, dna } = c, P = { r, lv: look.lv, en: look.en, glass: look.glass, light: !!look.fns.light };
  const onGround = dna.foundation === 'ground', base = 62;
  // 何こ足すか：段が上がるほど多い（建物ごとに少しちがう）
  const want = look.lv <= 0 ? (Object.keys(look.fns).length ? 1 : 0) : Math.min(4, 1 + Math.floor(look.lv / 2)) - (r.chance(0.35) ? 1 : 0);
  if (want <= 0) return;
  const cands = PART_LIST.filter((p) => look.fns[p.fn] && (!p.ok || p.ok(look))).map((p) => ({ p, w: Math.min(3, look.fns[p.fn]) * (p.aff.includes(fn) ? 3 : 1) * (0.6 + r.next()) }));
  const sides = r.chance(0.5) ? ['L', 'R'] : ['R', 'L'], usedRoof = [];
  let placed = 0, front = false, mount = false;
  while (placed < want && cands.length) {
    let x = r.next() * cands.reduce((a, q) => a + q.w, 0), i = 0;
    for (; i < cands.length - 1; i++) if ((x -= cands[i].w) <= 0) break;
    const { p } = cands.splice(i, 1)[0];
    if (cands.some((q) => q.p.k === p.k)) for (let j = cands.length - 1; j >= 0; j--) if (cands[j].p.k === p.k) cands.splice(j, 1); // 同じ部品は1つ
    P.side = null; P.fn = p.fn;
    if (p.slot === 'side') {
      if (!onGround || !sides.length) continue;
      const side = sides[0], [ea, eb] = edges(g, base - p.h, base), gap = r.int(1, 3);
      const span = side === 'L' ? [1, ea - gap - 1] : [eb + gap + 1, 62];
      if (span[1] - span[0] + 1 < p.w) continue;
      const x0 = side === 'L' ? span[1] - p.w + 1 : span[0];
      P.side = side;
      if (SIDE[p.k](g, x0, x0 + p.w - 1, base, P)) { sides.shift(); placed++; }
    } else if (p.slot === 'roof') {
      const s = roofSpot(g, c, p.w, p.h, r, usedRoof);
      if (!s) continue;
      for (let k = 0; k < p.w; k++) for (let y = s[1] - 1; y < topAt(g, s[0] + k); y++) put(g, s[0] + k, y, PART_D); // 屋根との間をうめる
      if (ROOFS[p.k](g, s[0], s[1] - 1, P)) { usedRoof.push([s[0], s[0] + p.w]); placed++; }
    } else if (p.slot === 'front') {
      if (front || !onGround) continue;
      const [ea, eb] = edges(g, base - 6, base), d = door ? [door.x0 - 1, door.x1 + 1] : null; // 地上の建物の戸は足もと
      if (wall(g, Math.max(1, ea - r.int(1, 4)), Math.min(62, eb + r.int(1, 4)), base, P, d)) { front = true; placed++; }
    } else if (p.slot === 'wallmount' && !mount) {
      const ok = dna.foundation === 'underwater' && c.stilts?.length > 1 && r.chance(0.6) ? divingBell(g, c.stilts[0], c.y1, P) : porthole(g, c.x0, c.x1, c.y0, c.y1, r);
      if (ok) { mount = true; placed++; }
    }
  }
}

// ---- 菌で育つ建物：菌糸（足もと・壁をのぼる）→ 棚のキノコ → 屋根の小さなかさ・芽の家 → 垂れる光る糸。胞子は view が動かす ----
function fungusGrowth(c, look, r) {
  const { g, x0, x1, y0, y1, cx } = c, s = look.stage, strong = look.fung >= 1, base = y1;
  const isWall = (v) => v === M || v === SH || v === LI || v === ROLE.ACCENT || v === B_ROLE.TRIM || v === ROOF_D;
  // 菌糸：足もとから左右へ（枝分かれ）
  const [ea, eb] = edges(g, base - 3, base);
  for (const d of [-1, 1]) {
    let x = d < 0 ? ea - 1 : eb + 1;
    const n = 3 + s * 2 + (strong ? 2 : 0);
    for (let k = 0; k < n && x > 1 && x < 62; k++, x += d) {
      if (!get(g, x, base)) put(g, x, base, k === n - 1 && s >= 2 ? SPORE : MYC); // 年月がたつと、菌糸の先が光る
      if (r.chance(0.3) && !get(g, x, base - 1)) { put(g, x, base - 1, MYC_D); if (s >= 2 && r.chance(0.5) && !get(g, x, base - 2)) put(g, x, base - 2, MYC); }
    }
  }
  // 壁をのぼる菌糸（くねくね）
  for (let k = 0, n = 1 + s; k < n; k++) {
    const x = r.int(x0 + 2, x1 - 2), len = 3 + s * 2 + r.int(0, 3);
    for (let i = 0; i < len; i++) { const xx = x + Math.round(Math.sin(i * 0.9 + k) * 1), yy = base - 1 - i; if (isWall(get(g, xx, yy))) put(g, xx, yy, MYC_D); }
  }
  // かさの光る点（年月でふえる・胞子の光）：かさの色の上だけ
  for (let k = 0, n = [1, 3, 5, 8][s] + (strong ? 1 : 0), tries = 0; k < n && tries < 200; tries++) {
    const x = r.int(2, 61), y = r.int(2, base - 2), v = get(g, x, y);
    if ((v === AC || v === ROOF_D) && get(g, x + 1, y) === v && get(g, x, y + 1) && get(g, x, y - 1)) { put(g, x, y, SPORE); if (s >= 2) put(g, x + 1, y, SPORE); k++; }
  }
  if (s >= 1) { // 棚のキノコ（壁のはしから横に出る半円・下にひだ）
    for (let k = 0, n = s + (strong ? 1 : 0); k < n; k++) {
      const y = r.int(y0 + 3, Math.max(y0 + 4, base - 4)), d = k % 2 ? 1 : -1, row = g[y];
      let ex = -1;
      if (d < 0) ex = row.findIndex((v) => v); else for (let x = 63; x >= 0; x--) if (row[x]) { ex = x; break; }
      if (ex < 3 || ex > 60) continue;
      const w = 2 + (s >= 2 ? 1 : 0), bx = ex + d * Math.ceil(w / 2);
      if (bx - w < 1 || bx + w > 62) continue;
      ellipse(g, bx, y, w, 1.6, AC, (x, yy) => yy <= y && !get(g, x, yy));
      line(g, bx - w + 1, y + 1, bx + w - 1, y + 1, MYC_D);
      put(g, bx, y - 1, s >= 2 ? SPORE : MYC);
      c.fx.spores.push([bx, y - 1]);
    }
  }
  if (s >= 2) { // 屋根の小さなかさ（2〜4こ）
    for (let k = 0, n = s + (strong ? 1 : 0) - 1; k < n; k++) {
      const x = r.int(Math.max(3, x0 - 2), Math.min(60, x1 + 2)), t = topAt(g, x);
      if (t >= 60 || t < 5) continue;
      const hh = r.int(2, 3);
      line(g, x, t - 1, x, t - hh, MYC);
      ellipse(g, x, t - hh - 1, 2, 1.2, AC, (xx, yy) => yy <= t - hh - 1 + 0.5);
      put(g, x - 1, t - hh - 1, SPORE);
      c.fx.spores.push([x, t - hh - 2]);
    }
    // 芽の家：わきに生えた小さなキノコの家（年月でふくらむ）
    if (strong && c.dna.foundation === 'ground') {
      const d = r.chance(0.5) ? -1 : 1, [la, lb] = edges(g, base - 10, base), sx = d < 0 ? la - 5 : lb + 5, sw = s >= 3 ? 3 : 2, sh = s >= 3 ? 7 : 5;
      if (sx - sw - 3 >= 1 && sx + sw + 3 <= 62) {
        rect(g, sx - sw + 1, base - sh, sx + sw - 1, base, MYC);
        ellipse(g, sx, base - sh, sw + 2, 2.5 + (s >= 3 ? 0.5 : 0), AC, (x, y) => y <= base - sh + 0.5);
        put(g, sx, base - 2, WIN); put(g, sx, base - 3, WIN);
        put(g, sx - 1, base - sh - 1, SPORE);
        c.fx.spores.push([sx, base - sh - 2]);
      }
    }
  }
  if (s >= 3) { // 屋根のふちから垂れる光る糸
    for (let k = 0; k < 4; k++) {
      const x = r.int(x0 - 3, x1 + 3);
      if (x < 2 || x > 61) continue;
      const t = topAt(g, x); let y = t;
      while (y < 62 && get(g, x, y)) y++;
      if (y >= base - 2 || y - t > 12) continue;
      const len = r.int(2, 4);
      for (let i = 0; i < len && !get(g, x, y + i); i++) put(g, x, y + i, i === len - 1 ? SPORE : MYC_D);
    }
  }
  // 胞子が出る所：大きなかさの上（いちばん上の行のあたり）
  const tops = [];
  for (let x = Math.max(1, cx - 10); x <= Math.min(62, cx + 10); x += 5) { const t = topAt(g, x); if (t < 60) tops.push([x, t]); }
  for (const t of tops.slice(0, 1 + s)) c.fx.spores.push(t);
}

// 町の見た目の確かめ用：同じ町・同じ部品の組み合わせなら同じ数（テスト）
export const lookKey = (look) => hashString(look.sig);

// ---- ルール版11（12/10）：気候に合わせた家（しくみの c.clim）。見てわかる所：壁の色・日よけ・煙突・石の腰壁・苔の屋根・雨水のたる・土の壁の上のでこぼこ ----
//   暑い＝白い壁と しまの日よけ／寒い＝あたたかい色の壁・石の腰壁・煙突のけむり／雨＝苔の屋根・雨どい・雨水のたる／かわき＝土の壁・屋根のふちのでこぼこ・水がめ
export const CLIM_WALL = { hot: (cu) => hsl(cu.hue, 10, 88), cold: (cu) => hsl(22, 38, 40), wet: (cu) => hsl(cu.hue + 40, 26, 42), dry: () => hsl(24, 44, 62) };
function climatePalette(pal, cu, look) {
  const f = CLIM_WALL[look.clim];
  if (!f) return pal;
  pal[M] = f(cu);
  if (look.clim === 'hot') { pal[SH] = hsl(cu.hue, 10, 70); pal[LI] = hsl(cu.hue, 8, 96); }
  if (look.clim === 'cold') { pal[SH] = hsl(20, 36, 28); pal[LI] = hsl(26, 40, 52); }
  if (look.clim === 'wet') pal[ROOF_D] = hsl(104, 34, 34);
  if (look.clim === 'dry') { pal[SH] = hsl(20, 42, 46); pal[LI] = hsl(30, 46, 74); }
  return pal;
}
function climateParts(c, look, r, door) {
  const { g, x0, x1, y0, y1 } = c, onGround = c.dna.foundation === 'ground';
  if (x1 - x0 < 6) return;
  if (look.clim === 'hot' && door) { // 戸の上の しまの日よけ
    const top = Math.max(y0 + 1, door.top - 3), a = Math.max(x0, door.x0 - 3), b = Math.min(x1, door.x1 + 3);
    for (let x = a; x <= b; x++) { put(g, x, top, (x - a) % 2 ? LI : AC); put(g, x, top + 1, (x - a) % 2 ? AC : LI); if ((x - a) % 2 === 0) put(g, x, top + 2, SH); }
  }
  if (look.clim === 'cold') { // 石の腰壁と煙突
    if (onGround) for (let x = x0; x <= x1; x++) for (let y = y1 - 2; y <= y1; y++) if (get(g, x, y)) put(g, x, y, (x + y) % 3 ? PART_D : PART);
    const sp = roofSpot(g, c, 3, 10, r, []);
    if (sp && sp[1] >= y0 - 3) { for (let k = 0; k < 3; k++) for (let y = sp[1] - 1; y < topAt(g, sp[0] + k); y++) put(g, sp[0] + k, y, PART_D); ROOFS.chimney(g, sp[0], sp[1] - 1, { r, en: look.en }); }
  }
  if (look.clim === 'wet' && onGround) { // 雨どいと雨水のたる
    const gy = Math.min(y1 - 3, y0 + 2);
    for (let x = x0 - 1; x <= x1 + 1; x++) if (x >= 1 && x <= 62 && !get(g, x, gy)) put(g, x, gy, PART_D);
    const bx = r.chance(0.5) ? x0 - 5 : x1 + 2;
    if (bx >= 1 && bx + 3 <= 62) { rect(g, bx, y1 - 4, bx + 3, y1, PART); line(g, bx, y1 - 2, bx + 3, y1 - 2, PART_D); line(g, bx + 1, y1 - 5, bx + 2, y1 - 5, PART_D); }
  }
  if (look.clim === 'dry') { // 屋根のふちのでこぼこと水がめ
    for (let x = x0; x <= x1; x += 2) { const t = topAt(g, x); if (t < 64 && t - 2 >= 1) { put(g, x, t - 1, M); put(g, x, t - 2, LI); } }
    if (onGround) { const jx = r.chance(0.5) ? x0 - 4 : x1 + 2; if (jx >= 1 && jx + 2 <= 62) { ellipse(g, jx + 1, y1 - 1, 1, 2, PART); put(g, jx + 1, y1 - 3, PART_D); } }
  }
}
