// 一般建築のドット絵（04 の 7）：文明（Culture）→ BuildingDNA → 64×64
// 建物ごとに色をくじ引きしない。文明が素材・基本色・窓・戸・紋・屋根の形を持ち、同じ文明の建物はそろう
// 地上の建物は いちばん下の行（y=63）に接地：形の最下段を y=62 にして、その下の輪郭が y=63 にくる
import { makeRng, clamp } from '../core/rng.js';
import { ROLE, makePalette } from './palette.js';
import { makeGrid, rect, line, finish, hsl } from './raster.js';
import { B_ROLE, MATERIAL_SPEC, BODY, TEXTURE, ROOF, SPIRE, shadeSides, crystalTowerTop } from './building-materials.js';
import { MOTIFS, emblem, door, doorSize, windowRow, lookoutBand, energyDevice, chimney, decorate, foundationBack, mound, ripples } from './building-parts.js';

export const B_SIZE = 64;
export const MATERIALS = Object.keys(MATERIAL_SPEC); // stone 石・fungus 菌類・crystal 結晶・machine 機械・shell 殻
export const FOUNDATIONS = ['ground', 'underground', 'underwater', 'floating']; // 地上・地下・水中（水の上の柱）・浮遊
export const FUNCTIONS = ['home', 'store', 'shrine', 'workshop', 'power', 'tower']; // 住まい・倉・祈りの塔・工房・発電・見張り
export const HABITATS = ['land', 'burrow', 'water', 'sky']; // 文明のくらす所（陸・穴・水べ・空）
export const WINDOW_SHAPES = ['square', 'round', 'arch', 'slit', 'diamond'];
export { B_ROLE, MOTIFS };

const GROUND_Y = 62;
const FN_WEIGHT = [3, 1.5, 1, 1.5, 1, 1]; // 町らしく住まいを多めに（FUNCTIONS と同じ並び）
// 建物の表（03 の 7・機能の条件）：技術の段で建てられる物がふえる。住まい・倉 → 祈りの塔 → 工房 → 見張りの塔 → 発電
const FN_TECH = [0, 0, 1, 2, 3, 4];
// 役目ごとの大きさ（scaleTier 0〜2 で広がる）。h＝本体の高さ・roof＝屋根の高さ
const DIM = {
  home: { w: [24, 34], h: [16, 22], roof: [9, 13] },
  store: { w: [42, 52], h: [16, 20], roof: [5, 8] },
  shrine: { w: [16, 22], h: [20, 26], roof: [18, 24] },
  workshop: { w: [42, 52], h: [14, 18], roof: [5, 8] },
  power: { w: [24, 32], h: [9, 12], roof: [0, 0] },
  tower: { w: [9, 13], h: [28, 34], roof: [5, 7] },
};

// opts：{ material, hue, habitat, floatTech, hands, tech }（指定がなければ seed から決める。tech は技術の段 0〜6）
export function makeCulture(seed, opts = {}) {
  const r = makeRng('culture', seed);
  const pickOr = (v, list, roll) => (list.includes(v) ? v : roll);
  const material = pickOr(opts.material, MATERIALS, r.pick(MATERIALS));
  const spec = MATERIAL_SPEC[material];
  const hueRoll = r.int(0, 359);
  const hue = opts.hue == null ? hueRoll : ((Math.round(opts.hue) % 360) + 360) % 360;
  const sat = r.int(...spec.sat), light = r.int(...spec.light);
  const accentHue = (hue + r.int(100, 220)) % 360;
  const habitat = pickOr(opts.habitat, HABITATS, r.pick(['land', 'land', 'burrow', 'water', 'sky']));
  const techRoll = r.chance(habitat === 'sky' ? 0.6 : 0.2), handsRoll = r.chance(0.75);
  const bodies = [...spec.bodies], drop = r.int(0, bodies.length - 1);
  bodies.splice(drop, 1); // 文明は本体の形を3つのうち2つだけ使う
  const decor = [...spec.decor], d1 = decor.splice(r.int(0, decor.length - 1), 1)[0], d2 = decor.splice(r.int(0, decor.length - 1), 1)[0];
  const warm = r.chance(0.6);
  return {
    v: 1, seed: String(seed), material, habitat, tech: Number.isFinite(opts.tech) ? opts.tech : null,
    floatTech: typeof opts.floatTech === 'boolean' ? opts.floatTech : techRoll,
    hands: typeof opts.hands === 'boolean' ? opts.hands : handsRoll,
    floatStyle: r.pick(['rock', 'device']),
    hue, sat, light, accentHue,
    windowHue: material === 'crystal' ? accentHue : warm ? r.int(38, 55) : r.int(170, 200),
    groundHue: r.int(20, 40),
    windowShape: r.pick(WINDOW_SHAPES), doorStyle: spec.door, motif: r.pick(MOTIFS),
    roofStyle: r.pick(spec.roofs), bodyShapes: bodies, decorSet: [d1, d2], energyDevice: spec.energy,
  };
}

// 文明の暮らす所で土台を決める。浮く技術がなければ浮遊の建物は作らない
function chooseFoundation(cu, roll) {
  const t = cu.floatTech;
  if (cu.habitat === 'sky') return t && roll < 0.7 ? 'floating' : 'ground';
  if (cu.habitat === 'water') return roll < 0.6 ? 'underwater' : roll > 0.92 && t ? 'floating' : 'ground';
  if (cu.habitat === 'burrow') return roll < 0.6 ? 'underground' : roll > 0.92 && t ? 'floating' : 'ground';
  return roll < 0.75 ? 'ground' : roll < 0.88 ? 'underground' : t ? 'floating' : 'ground';
}

// opts：{ fn, foundation }（ラボで役目や土台を決めて並べるとき用。浮遊は floatTech がなければ地上にもどす）
export function randomBuilding(culture, key, opts = {}) {
  const r = makeRng('building-dna', culture.seed, key);
  const tech = culture.tech, wts = FN_WEIGHT.map((w, i) => (tech == null || FN_TECH[i] <= tech ? w : 0)); // まだ建てられない物は0
  let roll = r.next() * wts.reduce((a, b) => a + b, 0);
  const fnRoll = FUNCTIONS.find((f, i) => (roll -= wts[i]) < 0) ?? 'home', fRoll = r.next(), shapeRoll = r.pick(culture.bodyShapes);
  const scaleTier = Math.min(r.int(0, 2), tech == null ? 2 : tech >= 3 ? 2 : tech >= 1 ? 1 : 0), decor = culture.decorSet.filter(() => r.chance(0.6)); // はじめは小さな建物だけ
  const fn = FUNCTIONS.includes(opts.fn) ? opts.fn : fnRoll;
  let foundation = FOUNDATIONS.includes(opts.foundation) ? opts.foundation : chooseFoundation(culture, fRoll);
  if (foundation === 'floating' && !culture.floatTech) foundation = 'ground';
  const spec = MATERIAL_SPEC[culture.material];
  return {
    v: 1, seed: `${culture.seed}/${key}`, cultureSeed: culture.seed,
    material: culture.material, foundation,
    bodyShape: fn === 'tower' ? spec.tower : shapeRoll,
    roof: fn === 'shrine' ? 'spire' : fn === 'power' ? 'none' : culture.roofStyle,
    opening: { door: culture.doorStyle, lowWide: !culture.hands, window: fn === 'store' ? 'none' : culture.windowShape },
    decor: fn === 'shrine' ? [...new Set(['emblem', ...decor])] : decor,
    scaleTier, energyDevice: fn === 'power' ? culture.energyDevice : 'none',
    culturePalette: { hue: culture.hue, sat: culture.sat, light: culture.light, accentHue: culture.accentHue, windowHue: culture.windowHue },
    functionTags: [fn],
  };
}

// 文明だけで決まるパレット（同じ文明の建物は同じ色）
export function buildingPalette(cu) {
  const pal = makePalette(cu);
  pal[B_ROLE.WIN] = hsl(cu.windowHue, 85, 72);
  pal[B_ROLE.DARK] = hsl(cu.hue, 28, 20);
  pal[B_ROLE.TRIM] = hsl(cu.hue + 20, clamp(cu.sat * 0.6 + 10, 10, 50), clamp(cu.light - 22, 24, 36));
  pal[B_ROLE.EARTH] = hsl(cu.groundHue, 32, 36);
  pal[B_ROLE.EARTH_D] = hsl(cu.groundHue + 8, 32, 24);
  pal[B_ROLE.WATER] = hsl(205, 60, 44);
  pal[B_ROLE.FOAM] = hsl(195, 70, 78);
  pal[B_ROLE.ROOF_D] = hsl(cu.accentHue + 8, Math.min(85, cu.sat + 15), 38);
  pal[B_ROLE.SMOKE] = hsl(cu.hue, 8, 74);
  return pal;
}

// 大きさと置き場所：本体の下の行 y1（土台で変わる）と、上に使える高さに収める
function layout(dna, cu) {
  const fn = dna.functionTags[0], d = DIM[fn], t = dna.scaleTier / 2, r = makeRng('building-draw', dna.seed, 'size');
  const lerp = ([a, b]) => a + (b - a) * t;
  const spec = MATERIAL_SPEC[cu.material];
  let w = Math.round(lerp(d.w) + r.int(-1, 2)), h = Math.round(lerp(d.h) + r.int(-1, 1)), roofH = Math.round(lerp(d.roof) + r.int(0, 1));
  w = Math.min(w, 60 - 2 * spec.overhang - 2);
  if (!cu.hands && fn === 'tower') w += 2; // 広い入口のぶん柱を太く
  if (fn === 'tower' && cu.material === 'crystal') roofH += 7; // 結晶の見張りの塔は、上を高くとがらせる（低いと丸く見える）
  const y1 = { ground: GROUND_Y, underground: GROUND_Y, underwater: 48, floating: 46 }[dna.foundation] ?? GROUND_Y;
  let devR = 6 + dna.scaleTier, look = 10; // 12/12：発電の装置は 本体と つり合う大きさに（前は 8〜10 で本体の2倍あった）
  const need = fn === 'workshop' ? h + roofH + 9 : fn === 'power' ? h + 4 + 2 * devR : fn === 'tower' ? h + look + roofH + 2 : h + roofH + 2;
  const k = Math.min(1, (y1 - 2) / need);
  if (k < 1) { h = Math.max(8, Math.floor(h * k)); roofH = Math.max(fn === 'power' ? 0 : 4, Math.floor(roofH * k)); devR = Math.max(5, Math.floor(devR * k)); look = Math.max(7, Math.floor(look * k)); }
  const cx = 32, x0 = cx - Math.floor(w / 2);
  return { cx, w, h, roofH, devR, look, x0, x1: x0 + w - 1, y1, y0: y1 - h + 1, side: Math.max(1, Math.round(w * 0.12)) };
}

// 本体（素材の形）＋左右の面の明暗＋模様。屋根を置く幅を返す
function body(c, shape, box = c) {
  const mat = c.cu.material, b = { ...c, ...box };
  const top = BODY[mat](b, shape);
  shadeSides(c.g, b.y0, b.y1, 0, b.side ?? c.side);
  TEXTURE[mat](b);
  return top;
}
function roof(c, style, box = c) {
  const [tx0, tx1] = box.top;
  const R = { g: c.g, r: c.r, x0: tx0, x1: tx1, y0: box.y0, y1: box.y1, cx: (tx0 + tx1) / 2, w: box.w, H: box.roofH, body: box, leftOnly: c.fn === 'workshop' };
  if (style === 'spire') return SPIRE[c.cu.material](R);
  return (ROOF[style] ?? ROOF.flat)(R);
}

// 役目ごとの形：見て役目が分かるように（戸・窓・屋根・煙突・装置・上の窓）
const FN = {
  home(c) {
    c.top = body(c, c.dna.bodyShape);
    roof(c, c.dna.roof, c);
    const [dw, dh] = doorSize(c, 5 + (c.w >= 28 ? 1 : 0), Math.min(9, c.h - 4));
    const dcx = c.cx + c.r.pick([-1, 0, 1]) * Math.round(c.w * 0.18);
    return { doorCx: dcx, dw, dh, windows: { y: c.y0 + Math.max(2, Math.round(c.h * 0.28)), s: c.w >= 28 ? 4 : 3, n: 2 } };
  },
  store(c) {
    c.top = body(c, c.dna.bodyShape);
    roof(c, c.dna.roof, c);
    rect(c.g, c.x0 + 1, c.y0 + 2, c.x1 - c.side, c.y0 + 2, B_ROLE.TRIM);
    const [dw, dh] = doorSize(c, clamp(Math.round(c.w * 0.34), 10, 18), Math.min(c.h - 3, Math.round(c.h * 0.75)));
    return { doorCx: c.cx, dw, dh, big: true, windows: null };
  },
  shrine(c) {
    c.top = body(c, c.dna.bodyShape);
    const top = roof(c, 'spire', c);
    const [dw, dh] = doorSize(c, 5, Math.min(9, c.h - 11));
    c.shrineEmblem = () => emblem(c.g, c.cx, c.y0 + 2, c.cu.motif, true, [ROLE.MAIN, ROLE.SHADOW, ROLE.LIGHT, B_ROLE.TRIM, ROLE.ACCENT, B_ROLE.ROOF_D])
      || emblem(c.g, c.cx, Math.round((top + c.y0) / 2), c.cu.motif, false, [ROLE.ACCENT, B_ROLE.ROOF_D, ROLE.MAIN, ROLE.LIGHT, ROLE.SHADOW, B_ROLE.TRIM])
      || emblem(c.g, c.cx, c.y0 + 1, c.cu.motif, false);
    return { doorCx: c.cx, dw, dh, windows: null };
  },
  workshop(c) {
    c.top = body(c, c.dna.bodyShape);
    const top = roof(c, c.dna.roof, c);
    chimney(c.g, Math.round(c.x1 - c.w * 0.28), Math.max(8, top - 3), c.y0, c.x0 + 4, c.x1 - 6);
    const [dw, dh] = doorSize(c, 10, Math.min(c.h - 3, 9));
    const dcx = Math.round(c.x0 + c.w * 0.28);
    return { doorCx: dcx, dw, dh, big: true, windows: { y: c.y0 + Math.max(2, Math.round(c.h * 0.3)), s: 4, n: 3 } };
  },
  power(c) {
    c.top = body(c, c.dna.bodyShape);
    line(c.g, c.x0 + 1, c.y0 + 2, c.x1 - c.side, c.y0 + 2, ROLE.GLOW, 1, ROLE.MAIN);
    const dcy = c.y0 - 3 - c.devR;
    rect(c.g, c.cx - 2, dcy, c.cx + 2, c.y0 + 1, B_ROLE.TRIM);
    rect(c.g, c.cx - 4, c.y0 - 1, c.cx + 4, c.y0 + 1, B_ROLE.TRIM);
    energyDevice(c.g, c.cx, dcy, c.devR, c.dna.energyDevice);
    const [dw, dh] = doorSize(c, 4, Math.min(6, c.h - 3));
    return { doorCx: Math.round(c.x0 + c.w * 0.25), dw, dh, windows: null };
  },
  tower(c) {
    const spec = MATERIAL_SPEC[c.cu.material];
    const lw = c.w + 8, ly1 = c.y0 + 1, ly0 = ly1 - c.look + 1, lx0 = c.cx - Math.floor(lw / 2);
    const look = { x0: lx0, x1: lx0 + lw - 1, y0: ly0, y1: ly1, w: lw, h: c.look, cx: c.cx, side: Math.max(1, Math.round(lw * 0.12)), roofH: c.roofH };
    c.top = body(c, c.dna.bodyShape);
    look.top = body(c, spec.lookout, look);
    if (c.cu.material === 'crystal') crystalTowerTop({ g: c.g, x0: look.x0, x1: look.x1, y0: look.y0, cx: look.cx, w: look.w, H: look.roofH }, c.dna.roof);
    else roof(c, c.dna.roof, look);
    // 張り出した床（手すり）と、柱へ続く持ち送り＝見張り台の形
    // 持ち送りは柱のまん中まで描く（柱が細くくびれる形でも、すき間ができない）
    const T = B_ROLE.TRIM, sx0 = c.x0, sx1 = c.x1;
    rect(c.g, look.x0 - 1, ly1 + 1, look.x1 + 1, ly1 + 2, T);
    for (const [ex, sx] of [[look.x0 - 1, sx0], [look.x1 + 1, sx1]]) {
      const y = ly1 + 3;
      for (let yy = y; yy <= y + 4; yy++) {
        const xe = Math.round(ex + ((sx - ex) * (yy - y)) / 4), step = ex < c.cx ? 1 : -1;
        for (let x = xe; step > 0 ? x <= c.cx : x >= c.cx; x += step) { if (c.g[yy][x]) break; c.g[yy][x] = T; }
      }
    }
    const bandTop = ly0 + Math.max(2, Math.floor(c.look / 2) - 2);
    lookoutBand(c.g, look.x0 + 1, look.x1 - 1, bandTop, Math.min(ly1 - 1, bandTop + 4));
    const [dw, dh] = doorSize(c, Math.min(4, c.w - 4), Math.min(7, c.h - 6));
    return { doorCx: c.cx, dw, dh, windows: null };
  },
};

// BuildingDNA → { pixels: 64×64, palette }。add（building-civ.js の civAdd）：町の発明の部品・菌の育ちを、輪郭の前に足す
export function drawBuilding(dna, culture, add = null) {
  const g = makeGrid(B_SIZE);
  const r = makeRng('building-draw', dna.seed);
  const fn = dna.functionTags[0];
  const c = { g, r, cu: culture, dna, fn, ...layout(dna, culture) };
  foundationBack(c);
  const plan = FN[fn](c);
  if (dna.foundation === 'underground') mound(c);
  const d = door(c, plan.doorCx, plan.dw, plan.dh, { big: plan.big });
  if (plan.windows) {
    const { y, s, n } = plan.windows;
    const k = windowRow(c, y, s, n, [d.x0, d.x1]);
    if (!k && fn === 'home') windowRow(c, y, s, 1, [d.x0, d.x1]) || windowRow(c, c.y0 + 2, 3, 1, [d.x0, d.x1]);
  }
  if (c.shrineEmblem) c.shrineEmblem();
  for (const item of dna.decor) if (item !== 'emblem' || fn !== 'shrine') decorate(c, item, { door: d, doorCx: plan.doorCx, doorTop: d.top });
  if (add) add.draw(c, d);
  if (dna.foundation === 'underwater') ripples(c);
  const out = { pixels: finish(g), palette: buildingPalette(culture) };
  return add ? add.done(out, c) : out;
}
