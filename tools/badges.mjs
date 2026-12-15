// Game Center の実績のバッジ（12/15・docs/kobo/gamecenter.json）。ゲームの年表・お知らせのドット絵（src/view/icons.js）を
// 星空のメダルにのせる。64×64 のドット絵を16倍して 1024×1024 の PNG（RGB・透明なし・字なし）。Game Center は丸く切るので、メダルは まるの中
// 使い方：node tools/badges.mjs → docs/kobo/achievements/<id>.png（Node の標準だけ・同じ中身なら毎回同じバイト）
// 光は左上・整数ピクセル・アンチエイリアスなし（CLAUDE.md の絵の決まり）。メダルのふちの色は点の高さ（10 銀・25 青・50 金・100 金＋きらめき）
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { ICONS, ICON_COLORS } from '../src/view/icons.js';
import { pngFromGrid } from './icon.mjs';

export const GRID = 64, SCALE = 16;
const hex = ([r, g, b]) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const P = {
  sky: '#17183f', star: '#cfd8ff', starDim: '#7f88c8', gold: '#ffd77a', goldPale: '#fff4c8',
  glass: '#1b2668', glassDeep: '#141d52', glassLit: '#24308a',
  sea: '#1c4f96', seaDeep: '#123a75', seaLit: '#2f7fd6', wave: '#5fb2ff',
  grass: '#5cbf5f', grassDark: '#3f8f48', soil: '#4a3628', sand: '#c8a86a', sandDark: '#9c8050',
};
const RIM = { // [明るい・ふつう・暗い]
  10: ['#e6ecff', '#aab8dc', '#66729c'],
  25: ['#b4e8f6', '#79bcd6', '#4a7fa0'],
  50: ['#fff4c8', '#ffd77a', '#c08a3a'],
  100: ['#fff8dc', '#ffcf5c', '#b0702a'],
};
// 実績ごとの絵：icon＝icons.js の名前・s＝倍率・ground＝足もと（shore 岸・grass 草）・inside＝メダルの中の色（sea 海）・extra＝足す物
export const BADGES = {
  hoshi_planet: { icon: 'planet', s: 3 },
  hoshi_life: { icon: 'sprout', s: 3 },
  hoshi_land: { icon: 'life', s: 2, ground: 'shore' },
  hoshi_town: { icon: 'house', s: 3 },
  hoshi_photo: { icon: 'camera', s: 2 },
  hoshi_contact: { icon: 'prosper', s: 2 },
  hoshi_rare: { icon: 'mystic', s: 2 },
  hoshi_float: { icon: 'float', s: 3 },
  hoshi_sea: { icon: 'house', s: 2, inside: 'sea', extra: 'bubbles' },
  hoshi_nora: { icon: 'life', s: 2, ground: 'grass' },
  hoshi_avert: { icon: 'planet', s: 3, extra: 'shield' },
  hoshi_reborn: { icon: 'gather', s: 2 },
  hoshi_memory: { icon: 'ruin', s: 3, extra: 'starAbove' },
};

function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const seedOf = (id) => [...id].reduce((a, ch) => (Math.imul(a, 31) + ch.charCodeAt(0)) >>> 0, 7);

/** 64×64 の色（'#rrggbb'）の表 */
export function drawBadge(id, points) {
  const b = BADGES[id];
  if (!b) throw new Error(`バッジの絵がない：${id}`);
  const px = Array.from({ length: GRID }, () => Array(GRID).fill(P.sky));
  const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < GRID && y < GRID) px[y][x] = c; };
  const R = rng(seedOf(id));
  // 夜空（まるの外・切られても すみまで絵）
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const v = R(); if (v < 0.03) put(x, y, P.star); else if (v < 0.05) put(x, y, P.starDim); }
  const cx = 32, cy = 32, inR = 25.2, rimR = 28.4, rim = RIM[points] || RIM[25], sea = b.inside === 'sea';
  // メダルの中（上が明るい3段）とふち（左上が明るい）
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
    if (d <= inR) {
      const band = y < 20 ? 0 : y < 44 ? 1 : 2;
      put(x, y, sea ? [P.seaLit, P.sea, P.seaDeep][band] : [P.glassLit, P.glass, P.glassDeep][band]);
    } else if (d <= rimR) put(x, y, dx + dy < -10 ? rim[0] : dx + dy > 10 ? rim[2] : rim[1]);
  }
  const inside = (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= inR;
  // メダルの中の小さな星（海の中は あわ）
  for (let i = 0; i < 26; i++) { const x = Math.floor(R() * GRID), y = Math.floor(R() * 40) + 8; if (inside(x, y) && R() < 0.7) put(x, y, sea ? P.wave : P.starDim); }
  // 足もと
  if (b.ground) {
    for (let y = 42; y < GRID; y++) for (let x = 0; x < GRID; x++) {
      if (!inside(x, y)) continue;
      if (b.ground === 'grass') put(x, y, y === 42 ? P.grass : y < 45 ? P.grassDark : P.soil);
      else { const water = x < 26 + (y - 42); put(x, y, water ? (y === 42 || (x + y) % 7 === 0 ? P.wave : P.sea) : y === 42 ? P.sand : P.sandDark); }
    }
    if (b.ground === 'grass') for (const [x, h] of [[14, 2], [17, 1], [45, 2], [48, 1], [40, 1]]) for (let i = 1; i <= h; i++) put(x, 42 - i, P.grass);
  }
  // 絵（icons.js のドット絵を s 倍・まんなか。足もとがある時は足もとの上に立つ）
  const rows = ICONS[b.icon], w = rows[0].length * b.s, h = rows.length * b.s;
  const x0 = Math.round(cx - w / 2), y0 = b.ground ? 42 - h : b.extra === 'starAbove' ? Math.round(cy - h / 2) + 4 : Math.round(cy - h / 2);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const c = ICON_COLORS[ch];
    if (!c) return;
    for (let dy = 0; dy < b.s; dy++) for (let dx = 0; dx < b.s; dx++) put(x0 + x * b.s + dx, y0 + y * b.s + dy, hex(c));
  }));
  // 足す物
  const sparkle = (x, y, big) => { put(x, y, P.goldPale); for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + ax, y + ay, P.gold); if (big) for (const [ax, ay] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) put(x + ax, y + ay, P.gold); };
  if (b.extra === 'bubbles') for (const [x, y, r] of [[44, 20, 2], [40, 13, 1], [47, 10, 1], [19, 16, 1]]) for (let a = 0; a < 16; a++) put(Math.round(x + r * Math.cos((a / 16) * Math.PI * 2)), Math.round(y + r * Math.sin((a / 16) * Math.PI * 2)), P.wave);
  if (b.extra === 'shield') { // 星をまもる光の輪（左上が明るい）
    for (let a = 0; a < 120; a++) { const t = (a / 120) * Math.PI * 2, x = Math.round(cx + 19 * Math.cos(t)), y = Math.round(cy + 15 * Math.sin(t)); put(x, y, Math.cos(t) + Math.sin(t) < -0.6 ? P.goldPale : P.gold); }
  }
  if (b.extra === 'starAbove') sparkle(cx, y0 - 7, true);
  if (points >= 100) for (const [x, y] of [[10, 12], [53, 9], [56, 50], [7, 47]]) sparkle(x, y, false); // やりこみ：メダルのまわりに きらめき
  return px;
}

export const ACH_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../docs/kobo/achievements');
export const GC_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '../docs/kobo/gamecenter.json');

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const gc = JSON.parse(readFileSync(GC_PATH, 'utf8'));
  mkdirSync(ACH_DIR, { recursive: true });
  for (const a of gc.achievements) {
    const png = pngFromGrid(drawBadge(a.id, a.points), SCALE);
    writeFileSync(resolve(ACH_DIR, `${a.id}.png`), png);
    console.log(`achievements/${a.id}.png ${(png.length / 1024).toFixed(1)}KB`);
  }
}
