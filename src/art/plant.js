// 植物のドット絵（04 の 6）：PlantDNA → 16×16
// 惑星の環境（env）で形の出やすさ・色・密度・高さを決める。架空の形（結晶草・きのこ・発光草）も入る
// 根元は いちばん下の行（y=15）に接地：形の最下段を y=14 にして、その下の輪郭が y=15 にくる
import { makeRng, clamp } from '../core/rng.js';
import { ROLE, makePalette } from './palette.js';
import { makeGrid, put, rect, ellipse, line, poly, get, finish, hsl, inspectPixels } from './raster.js';

export const P_SIZE = 16;
export const PLANT_FORMS = ['grass', 'shrub', 'sapling', 'mushroom', 'crystal', 'glowbulb', 'kelp'];
export const P_ROLE = { STEM: 8, PALE: 9, TOXIC: 10 }; // 茎・幹／きのこの柄（白っぽい）／毒の実（あざやか）
// 食べられて進化した守り（DNA の thorn・toxin・tall）が見えはじめる値。キーのない古い DNA は前と同じ絵
export const EVO_MIN = { thorn: 0.3, toxin: 0.3, tall: 0.5 };
const BASE = 14;
const SWAYS = { grass: true, shrub: true, sapling: true, mushroom: false, crystal: false, glowbulb: true, kelp: true };
const HEIGHT = { grass: [5, 11], shrub: [5, 9], sapling: [9, 13], mushroom: [5, 12], crystal: [6, 13], glowbulb: [7, 12], kelp: [8, 13] };
const HUE = { grass: [80, 140], shrub: [70, 150], sapling: [60, 150], mushroom: [0, 359], crystal: [170, 300], glowbulb: [150, 320], kelp: [100, 190] };

// env：{ hue（惑星の色 0〜359）, water 0〜1, temp -1〜1（寒い〜暑い）, light 0〜1（日ざし）, alien 0〜1（ふしぎさ）, form（形の指定）,
//        evo（なくてよい）：{ thorn, toxin, tall } 0〜1＝その土地で食べられて進化した守り（とげ・毒・背の高さ） }
function weights(env) {
  const light = env.light ?? 0.7, water = env.water ?? 0.2, alien = env.alien ?? 0.3;
  const cold = Math.max(0, -(env.temp ?? 0));
  const w = {
    grass: 2 + light * 2 - cold, shrub: 1.4 + light - cold * 0.6, sapling: 1.2 + light - cold,
    mushroom: 0.8 + (1 - light) * 3, crystal: 0.6 + cold * 3 + alien * 1.5,
    glowbulb: 0.5 + (1 - light) * 2 + alien * 2, kelp: 0.2 + water * 6,
  };
  if (env.evo) { const t = clamp(env.evo.tall ?? 0, 0, 1); w.sapling += t * 2.4; w.kelp += t * water * 4; } // 背がのびた所は高い形が出やすい
  for (const k in w) w[k] = Math.max(0.05, w[k]);
  return w;
}

export function randomPlant(seed, env = {}) {
  const r = makeRng('plant-dna', seed);
  const w = weights(env);
  let roll = r.next() * PLANT_FORMS.reduce((s, f) => s + w[f], 0);
  let form = PLANT_FORMS.find((f) => (roll -= w[f]) < 0) ?? 'grass';
  if (PLANT_FORMS.includes(env.form)) form = env.form;
  const [h0, h1] = HUE[form];
  const own = r.int(h0, h1), shift = r.int(-28, 28);
  const hue = env.hue == null ? own : (((env.hue + shift) % 360) + 360) % 360;
  const cold = Math.max(0, -(env.temp ?? 0));
  const soot = env.soot || 0; // ルール版18：町のすすで 木も草も くすんで暗く（乱数の順は前と同じ）
  const sat = clamp(r.int(38, 72) - Math.round(cold * 18) - Math.round(soot * 34), 14, 80);
  const light = r.int(42, 58) - Math.round(soot * 22);
  const accentHue = (hue + r.int(110, 230)) % 360;
  const round2 = (v) => Math.round(v * 100) / 100;
  const dna = {
    v: 1, seed: String(seed), form, hue, sat, light, accentHue,
    height: round2(r.next()), density: round2(r.next()), lean: r.int(-1, 1),
    bloom: r.chance(0.45), glow: form === 'glowbulb' || r.chance((env.alien ?? 0.3) * 0.4), variant: r.int(0, 2),
  };
  if (env.evo) { // 守りは種ごとに少しずつちがう。前からの乱数のあとで引く（evo のない DNA は前と同じ）
    for (const k of ['thorn', 'toxin', 'tall']) dna[k] = round2(clamp((env.evo[k] ?? 0) + r.range(-0.08, 0.08), 0, 1));
  }
  return dna;
}

// 毒の色：「あぶない色」（赤・橙・黄・紫・赤紫・紅）から、葉の色と花（差し色）の色の両方から遠いもの
const WARN_HUES = [0, 22, 48, 285, 308, 332];
const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
export function toxicHue(hue, accentHue = hue + 180) {
  const score = (h) => Math.min(hueDist(h, hue), hueDist(h, accentHue) * 1.5) + (h === 0 ? 8 : 0); // 同じくらいなら赤
  return WARN_HUES.reduce((b, h) => (score(h) > score(b) ? h : b));
}

function plantPalette(dna) {
  const pal = makePalette(dna);
  pal[P_ROLE.STEM] = dna.form === 'crystal' ? hsl(dna.hue, 12, 34) : hsl(dna.hue - 45, clamp(dna.sat * 0.55, 18, 45), 30);
  pal[P_ROLE.PALE] = hsl(dna.hue + 25, 18, 80);
  if ((dna.toxin ?? 0) >= EVO_MIN.toxin) pal[P_ROLE.TOXIC] = hsl(toxicHue(dna.hue, dna.accentHue), 100, 52);
  return pal;
}

// 中身（MAIN）だけで四方がうまっている所に点を置く（ふちを崩さない）
function dots(g, r, n, v, y0 = 1, y1 = BASE) {
  for (let i = 0, tries = 0; i < n && tries < 60; tries++) {
    const x = r.int(2, 13), y = r.int(y0, y1);
    if (get(g, x, y) !== ROLE.MAIN) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !get(g, x + dx, y + dy))) continue;
    put(g, x, y, v); i++;
  }
}

const M = ROLE.MAIN, A = ROLE.ACCENT, GL = ROLE.GLOW;
const FORMS = {
  // 草：根元のかたまりから葉が扇に開く
  grass(g, d, r, H, sw) {
    const n = 3 + Math.round(d.density * 3), x0 = 8 - (n - 1);
    for (let i = 0; i < n; i++) {
      const bx = x0 + 2 * i, t = i - (n - 1) / 2;
      const h = Math.max(3, Math.round(H * (0.55 + 0.45 * (1 - Math.abs(t) / (n / 2))) * r.range(0.75, 1)));
      const tx = clamp(bx + Math.round(t * 0.9) + d.lean, 2, 12) + sw, ty = BASE - h;
      line(g, bx, BASE, tx, ty, M);
      if (d.bloom && r.chance(0.5)) { put(g, tx, ty, d.glow ? GL : A); put(g, tx, ty - 1, d.glow ? GL : A); }
    }
    rect(g, x0, BASE - 1, x0 + 2 * (n - 1), BASE, M);
  },
  // 低木：平らな根元の丸いしげみ＋小さなこぶ。実は差し色。lift（背の高さ）があれば幹でしげみを持ち上げる
  shrub(g, d, r, H, sw, lift = 0) {
    const rx = 3 + d.density * 1.5, ry = clamp(H / 2, 2.5, 4.5), cy = BASE - ry - lift;
    ellipse(g, 8, cy, rx, ry, M);
    const lobes = 1 + Math.round(d.density * 2);
    for (let k = 0; k < lobes; k++) {
      const side = k % 2 ? 1 : -1, lr = r.range(1.8, 2.4);
      const lx = 8 + side * r.range(rx * 0.4, rx * 0.6), ly = cy - r.range(0, ry * 0.5);
      ellipse(g, lx + (ly < cy - 1 ? sw : 0), ly, lr, lr * 0.9, M);
    }
    ellipse(g, 8 + sw, cy - ry * 0.55, rx * 0.6, ry * 0.6, M);
    rect(g, 8 - Math.floor(rx * 0.6), BASE - 1 - lift, 8 + Math.floor(rx * 0.6), BASE - lift, M);
    if (lift) { line(g, 8, BASE, 8, BASE - lift, P_ROLE.STEM); put(g, 7, BASE, P_ROLE.STEM); put(g, 9, BASE, P_ROLE.STEM); }
    dots(g, r, 2, ROLE.SHADOW, Math.round(cy), BASE - 1 - lift);
    if (d.bloom) dots(g, r, 3 + Math.round(d.density * 2), d.glow ? GL : A);
  },
  // 若木：細い幹と葉の冠（丸・とがり・かさ）
  sapling(g, d, r, H, sw) {
    const top = BASE - H, topX = 8 + d.lean;
    let crownBottom;
    if (d.variant === 1) {
      const hw = 3 + Math.round(d.density * 1.5), ch = Math.round(H * 0.6);
      const cx = clamp(topX, 3 + hw, 12 - hw) + sw;
      poly(g, [[cx, top], [cx + hw, top + ch], [cx - hw, top + ch]], M);
      poly(g, [[cx, top + Math.round(ch * 0.45)], [cx + hw + 1, top + ch + 2], [cx - hw - 1, top + ch + 2]], M);
      crownBottom = top + ch + 2;
    } else {
      const rx = d.variant === 2 ? 4.5 : 3 + d.density * 1.5, ry = d.variant === 2 ? 1.6 : 2.5 + d.density;
      const cx = clamp(topX, 2 + rx, 13 - rx) + sw, cy = top + ry;
      ellipse(g, cx, cy, rx, ry, M);
      if (d.variant === 2) ellipse(g, cx, cy - 1, rx * 0.5, 1.2, M);
      crownBottom = Math.round(cy + ry);
    }
    const tw = H > 11 ? 2 : 1; // 太さ2の筆は右下へ広がるので、1段上から描く
    line(g, 8, BASE - tw + 1, topX + sw, crownBottom - 1, P_ROLE.STEM, tw);
    put(g, 7, BASE, P_ROLE.STEM); put(g, 9, BASE, P_ROLE.STEM);
    if (d.bloom) for (let i = 0; i < 3; i++) { const x = r.int(3, 12), y = r.int(top + 1, crownBottom - 1); if (get(g, x, y) === M && get(g, x, y - 1) && get(g, x + 1, y)) put(g, x, y, d.glow ? GL : A); }
  },
  // きのこ：白い柄とかさ。かさの下にひだの影。高ければ小さな子きのこがそばに
  mushroom(g, d, r, H) {
    const kids = H >= 8 ? (d.density > 0.66 ? 2 : d.density > 0.33 ? 1 : 0) : 0;
    const side = kids === 1 ? (d.lean >= 0 ? -1 : 1) : 0;
    const cx = 8 - side, sw2 = H > 8 ? 1 : 0;
    const capRx = clamp(2.5 + d.density * 1.5 + H * 0.15, 3, 5.5), capRy = d.variant === 2 ? 1.6 : clamp(H * 0.3, 2, 3.5);
    const stalkTop = BASE - H + Math.ceil(capRy);
    rect(g, cx - sw2, stalkTop, cx + 1, BASE, P_ROLE.PALE);
    if (d.variant === 1) poly(g, [[cx, BASE - H], [cx + capRx, stalkTop], [cx - capRx, stalkTop]], M);
    else ellipse(g, cx, stalkTop, capRx, capRy, M, (x, y) => y <= stalkTop);
    rect(g, Math.ceil(cx - capRx + 1), stalkTop + 1, Math.floor(cx + capRx - 1), stalkTop + 1, ROLE.SHADOW);
    for (const s of side ? [side] : kids === 2 ? [-1, 1] : []) {
      const left = cx - sw2, right = cx + 1;
      const sx = s < 0 ? left - 3 : right + 3, sh = r.int(3, Math.min(5, BASE - stalkTop - 3));
      rect(g, sx, BASE - sh + 1, sx, BASE, P_ROLE.PALE);
      ellipse(g, sx, BASE - sh + 1, 2, 1.5, M, (x, y) => y <= BASE - sh + 1);
    }
    for (let i = 0; i < 2 + Math.round(d.density * 2); i++) {
      const x = r.int(Math.ceil(cx - capRx + 1), Math.floor(cx + capRx - 1)), y = r.int(BASE - H + 1, stalkTop - 1);
      if (get(g, x, y) === M && get(g, x, y - 1) === M) put(g, x, y, d.glow ? GL : A);
    }
  },
  // 結晶草：根元の岩から角ばった柱が外へ開く。左の内側に光の筋（光が透ける）
  crystal(g, d, r, H) {
    const n = 1 + Math.round(d.density * 3);
    const shards = [
      { bx: 8, h: H, tilt: 0, hw: H > 9 ? 2 : 1 },
      { bx: 6, h: Math.round(H * r.range(0.55, 0.8)), tilt: -2 - (H > 9 ? 1 : 0), hw: 1 },
      { bx: 10, h: Math.round(H * r.range(0.5, 0.75)), tilt: 2 + (H > 9 ? 1 : 0), hw: 1 },
      { bx: 5, h: Math.round(H * r.range(0.35, 0.5)), tilt: -3, hw: 1 },
    ].slice(0, n).reverse();
    for (const s of shards) {
      const tip = BASE - s.h, shoulder = tip + Math.max(1, s.hw + 1);
      poly(g, [[s.bx - s.hw, BASE], [s.bx + s.hw, BASE], [s.bx + s.hw + s.tilt, shoulder], [s.bx + s.tilt, tip], [s.bx - s.hw + s.tilt, shoulder]], M);
      line(g, s.bx - s.hw + 1, BASE - 1, s.bx - s.hw + 1 + s.tilt, shoulder, ROLE.LIGHT);
      put(g, s.bx + s.tilt, tip + 1, d.glow ? GL : ROLE.LIGHT);
    }
    rect(g, 5, BASE - 1, 11, BASE, P_ROLE.STEM);
  },
  // 発光草：曲がった茎の先に光る玉。根元に葉
  glowbulb(g, d, r, H, sw) {
    const n = 1 + Math.round(d.density * 2);
    const stems = n === 1 ? [{ bx: 8, dx: d.lean * 2, h: H, br: 2 }]
      : n === 2 ? [{ bx: 7, dx: -4, h: H, br: 1.5 }, { bx: 9, dx: 4, h: Math.round(H * 0.75), br: 1.5 }]
        : [{ bx: 8, dx: d.lean, h: H, br: 2 }, { bx: 7, dx: -5, h: Math.min(Math.round(H * 0.5), H - 6), br: 1 }, { bx: 9, dx: 5, h: Math.min(Math.round(H * 0.45), H - 6), br: 1 }];
    for (const s of stems) {
      const lim = Math.ceil(s.br) + 1;
      const tx = clamp(s.bx + s.dx, lim + 1, 14 - lim - 1) + sw, ty = Math.max(BASE - Math.max(4, s.h), 1 + Math.ceil(s.br));
      let px = s.bx, py = BASE;
      for (let i = 1; i <= 6; i++) {
        const t = i / 6, u = 1 - t;
        const x = u * u * s.bx + 2 * u * t * s.bx + t * t * tx, y = u * u * BASE + 2 * u * t * ((BASE + ty) / 2) + t * t * ty;
        line(g, px, py, x, y, P_ROLE.STEM);
        px = x; py = y;
      }
      ellipse(g, tx, ty, s.br, s.br, GL);
      if (s.br >= 1.5) put(g, tx - 1, ty - 1, ROLE.EYE);
    }
    ellipse(g, 8, BASE, 4, 2, M, (x, y) => y <= BASE);
  },
  // 水草：同じ波で揺れる帯（波をそろえて、帯どうしのすき間を一定に）
  kelp(g, d, r, H, sw) {
    const n = 1 + Math.round(d.density * 2), x0 = 8 - 2 * (n - 1) - 1, lean = n === 3 ? 0 : d.lean;
    const p = d.variant * 1.3, cut = BASE - Math.round(H * 0.5);
    const off = (y) => Math.round(Math.sin((BASE - y) / 2.2 + p)) + (y < cut ? sw : 0) + (y < BASE - 6 ? lean : 0);
    for (let i = 0; i < n; i++) {
      const x = x0 + 4 * i, t = Math.abs(i - (n - 1) / 2);
      const h = Math.round(H * (1 - t * 0.2) * r.range(0.85, 1));
      for (let y = BASE; y >= BASE - h; y--) rect(g, x + off(y), y, x + off(y) + (y === BASE - h ? 0 : 1), y, M);
      if (d.bloom) for (let k = 0; k < 2; k++) { const y = r.int(BASE - h + 2, BASE - 2); put(g, x + off(y), y, d.glow ? GL : A); }
    }
    rect(g, x0 - 1, BASE, x0 + 4 * (n - 1) + 2, BASE, P_ROLE.STEM);
  },
};

// ---- 進化した守り（ゆれても同じ所に出るように、場所は「行」と「その行の何番め」で決める） ----
const TOX = P_ROLE.TOXIC;
const rowPick = (xs, f) => xs[Math.min(xs.length - 1, Math.floor(f * xs.length))];
// 毒：葉の上のあざやかな点。強いと、しげみの下に実がぶら下がる（輪郭つきの1ピクセル）
function toxic(g, d, re) {
  const k = (d.toxin - EVO_MIN.toxin) / (1 - EVO_MIN.toxin), n = 2 + Math.round(k * 4);
  const picks = Array.from({ length: 24 }, () => [re.int(1, BASE - 1), re.next()]);
  const near = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => get(g, x + dx, y + dy) === TOX);
  for (let i = 0, j = 0; i < n && j < picks.length; j++) {
    const [y, f] = picks[j], xs = [];
    for (let x = 1; x < P_SIZE - 1; x++) if (get(g, x, y) === M && !near(x, y)) xs.push(x);
    if (xs.length) { put(g, rowPick(xs, f), y, TOX); i++; }
  }
  const berries = d.toxin >= 0.55 ? 1 + Math.round(((d.toxin - 0.55) / 0.45) * 2) : 0, hang = [];
  const free = (x, y) => !get(g, x, y) && !get(g, x - 1, y) && !get(g, x + 1, y) && !get(g, x, y + 1) && !get(g, x - 1, y + 1) && !get(g, x + 1, y + 1);
  for (let y = 2; y <= BASE - 3; y++) for (let x = 2; x <= P_SIZE - 3; x++) if (get(g, x, y - 1) === M && free(x, y)) hang.push([x, y]);
  const put2 = [];
  for (let b = 0; b < berries && hang.length; b++) {
    const [x, y] = rowPick(hang, re.next());
    if (!get(g, x, y) && free(x, y)) { put(g, x, y, TOX); put2.push([x, y]); }
  }
  return put2;
}
// とげ：茎や葉のふちから外へ1ピクセル。根もとは淡い色、先は輪郭の色（小さくても形でわかる）
function thorns(px, d, re) {
  const k = (d.thorn - EVO_MIN.thorn) / (1 - EVO_MIN.thorn), n = 2 + Math.round(k * 6);
  const top = px.findIndex((row) => row.some(Boolean));
  const picks = Array.from({ length: n * 3 }, () => [re.next(), re.chance(0.5) ? -1 : 1]);
  let placed = 0;
  for (const [f, s] of picks) {
    if (placed >= n || top < 0) break;
    const y = top + 1 + Math.floor(f * Math.max(1, BASE - 2 - top));
    if (y > BASE - 2) continue;
    let o = s < 0 ? 0 : P_SIZE - 1;
    while (o >= 0 && o < P_SIZE && !px[y][o]) o -= s;
    const t = o + s, inner = px[y][o - s];
    if (t < 1 || t > P_SIZE - 2 || px[y][o] !== ROLE.OUTLINE || !inner || inner === ROLE.OUTLINE || inner === P_ROLE.PALE) continue;
    if (px[y - 1][t] || px[y + 1][t] || px[y][t + s] || px[y - 1][o] === P_ROLE.PALE || px[y + 1][o] === P_ROLE.PALE) continue;
    px[y][o] = P_ROLE.PALE; px[y][t] = ROLE.OUTLINE;
    const c = inspectPixels(px);
    if (c.ok && !c.edge) placed++; else { px[y][o] = ROLE.OUTLINE; px[y][t] = 0; } // 穴ができたら戻す
  }
}

// PlantDNA → { pixels: 16×16, palette }。frame 0/1 で先が1ピクセルゆれる（結晶・きのこはゆれない）
// dna.thorn・toxin・tall（なくてよい）：とげ・毒の点と実・高い幹。キーがなければ前と同じ絵
export function drawPlant(dna, frame = 0) {
  const [h0, h1] = HEIGHT[dna.form] ?? HEIGHT.grass;
  const H0 = Math.round(h0 + dna.height * (h1 - h0));
  const lean = dna.lean > 0 ? -1 : 1, sw = SWAYS[dna.form] && frame % 2 ? lean : 0;
  const shrub = dna.form === 'shrub', draw = FORMS[dna.form] ?? FORMS.grass;
  const run = (up, s) => {
    const g = makeGrid(P_SIZE);
    draw(g, dna, makeRng('plant-draw', dna.seed), up ? Math.min(shrub ? h1 : 13, H0 + up) : H0, s, shrub ? up : 0);
    return g;
  };
  // 背の高さ：2〜5 ピクセル高く（低木は幹がのびる）。どちらのこまでも上の枠に当たらない高さまで下げる
  let up = (dna.tall ?? 0) >= EVO_MIN.tall ? 2 + Math.round(((dna.tall - EVO_MIN.tall) / (1 - EVO_MIN.tall)) * 3) : 0;
  while (up > 0 && (SWAYS[dna.form] ? [0, lean] : [0]).some((s) => run(up, s)[0].some(Boolean))) up--;
  const g = run(up, sw);
  const re = makeRng('plant-evo', dna.seed);
  const berries = (dna.toxin ?? 0) >= EVO_MIN.toxin ? toxic(g, dna, re) : [];
  let px = finish(g);
  if (berries.length && !inspectPixels(px).ok) { for (const [x, y] of berries) put(g, x, y, 0); px = finish(g); } // 実で穴ができたら実をやめる
  if ((dna.thorn ?? 0) >= EVO_MIN.thorn) thorns(px, dna, makeRng('plant-thorn', dna.seed));
  return { pixels: px, palette: plantPalette(dna) };
}
