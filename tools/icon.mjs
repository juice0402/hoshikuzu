// アプリのアイコン（12/14 しょーくんが B「ガラスの中の星」をえらんだ）。
// 32×32 のドット絵をコードで描き、32倍して 1024×1024 の PNG（透明なし・字なし・四すみまで絵）にする。
// 使い方：node tools/icon.mjs → docs/kobo/icon.png（Node の標準だけ・同じ中身なら毎回同じバイト）
// 光は左上。整数ピクセル・アンチエイリアスなし（CLAUDE.md の絵の決まり）。
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

export const GRID = 32;
export const SCALE = 32;
export const SIZE = GRID * SCALE; // 1024

const C = {
  sky: '#17183f', star: '#cfd8ff', starDim: '#7f88c8', gold: '#ffd77a', goldPale: '#fff4c8',
  glass: '#1b2668', rim: '#79bcd6', rimLit: '#b4e8f6', rimDark: '#4a7fa0', shine: '#e8faff',
  grass: '#5cbf5f', grassDark: '#3f8f48', soil: '#4a3628', soilDark: '#3a2a1f', pebble: '#6b5240', sprout: '#8fdc6a',
  cork: '#a8713f', corkLit: '#d8a46a', corkDark: '#7a4c2a', corkSide: '#6e4527',
  oceanLit: '#5fb2ff', ocean: '#2f7fd6', oceanDark: '#1c4f96', landLit: '#7fd26a', land: '#4fae4f', landDark: '#2f6e3a',
  ice: '#f2f8ff', iceDark: '#c4d4ec', rimLight: '#bfe6ff', rimShade: '#122f66',
};

function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

/** 32×32 の色（'#rrggbb'）の表を返す */
export function drawIcon() {
  const px = Array.from({ length: GRID }, () => Array(GRID).fill(C.sky));
  const put = (x, y, col) => { if (x >= 0 && y >= 0 && x < GRID && y < GRID) px[y][x] = col; };

  // 夜空：星と星屑
  const R = rng(11);
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    let col = C.sky;
    const v = R();
    if (v < 0.035) col = C.star; else if (v < 0.06) col = C.starDim; else if (v < 0.072) col = C.gold;
    put(x, y, col);
  }
  for (const [x, y] of [[4, 4], [27, 6]]) { put(x, y, C.goldPale); put(x - 1, y, C.gold); put(x + 1, y, C.gold); put(x, y - 1, C.gold); put(x, y + 1, C.gold); }

  // ガラスの球（中心 16,18.5・半径 11）と首
  const gx = 16, gy = 18.5, gr = 10.4, rimR = 11.3;
  const inNeck = (x, y) => x >= 12 && x <= 19 && y >= 5 && y <= 9;
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const dx = x + 0.5 - gx, dy = y + 0.5 - gy, d = Math.hypot(dx, dy);
    if (d <= gr || inNeck(x, y)) {
      let col = C.glass;
      if (d <= gr && y >= 25) col = y === 25 ? C.grass : y === 26 ? C.grassDark : (x * 7 + y * 3) % 11 === 0 ? C.pebble : y >= 28 ? C.soilDark : C.soil;
      put(x, y, col);
    }
    if (d > gr && d <= rimR && !(x >= 13 && x <= 18 && y <= 9)) put(x, y, dx + dy < -6 ? C.rimLit : dx + dy > 6 ? C.rimDark : C.rim);
  }
  for (let y = 5; y <= 9; y++) { if (Math.hypot(12.5 - gx, y + 0.5 - gy) > gr) put(12, y, C.rimLit); if (Math.hypot(19.5 - gx, y + 0.5 - gy) > gr) put(19, y, C.rim); }
  for (let x = 11; x <= 20; x++) put(x, 4, x === 11 ? C.rimLit : x === 20 ? C.rimDark : C.rim); // びんの口
  // コルクのふた
  for (let x = 11; x <= 20; x++) for (let y = 1; y <= 3; y++) put(x, y, x === 11 || x === 20 ? C.corkSide : y === 1 ? C.corkLit : y === 3 ? C.corkDark : C.cork);
  // 草の芽（土の上）
  for (const [x, h] of [[9, 1], [10, 2], [21, 1], [22, 2], [15, 1]]) for (let i = 1; i <= h; i++) put(x, 25 - i, i === h ? C.sprout : C.grass);
  // ガラスの光（左上の弧と小さな点）
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const dx = x + 0.5 - gx, dy = y + 0.5 - gy, d = Math.hypot(dx, dy);
    if (d > 8.2 && d < 9.2 && dx < -2 && dy < -1) put(x, y, C.shine);
  }
  put(23, 12, C.rimLit);

  // 浮かぶ星（中心 16,17・半径 5.2）と星屑の輪
  const cx = 16, cy = 17, r = 5.2;
  const dust = (front) => {
    const D = rng(5), n = 28;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + D() * 0.2, tone = D();
      const x = Math.floor(cx + Math.cos(a) * 7.6), y = Math.floor(cy + Math.sin(a) * 2.2 + Math.cos(a) * 1.2);
      const onPlanet = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;
      if ((Math.sin(a) > 0) === front || !onPlanet) put(x, y, tone < 0.5 ? C.gold : C.goldPale);
    }
  };
  dust(false);
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
    if (d > r) continue;
    const nx = dx / r, ny = dy / r, l = -(nx * 0.65 + ny * 0.75);
    const land = Math.sin(x * 0.9) + Math.cos(y * 1.15) + Math.sin((x + y) * 0.55) > 0.55;
    let col;
    if (ny < -0.78) col = l > 0 ? C.ice : C.iceDark;
    else if (land) col = l > 0.15 ? C.landLit : l > -0.35 ? C.land : C.landDark;
    else col = l > 0.15 ? C.oceanLit : l > -0.35 ? C.ocean : C.oceanDark;
    if (d > r - 0.9 && l > 0.2) col = C.rimLight;
    if (d > r - 0.9 && l < -0.5) col = C.rimShade;
    put(x, y, col);
  }
  dust(true);
  // ガラスの中をただよう星屑
  for (const [x, y] of [[8, 13], [24, 20], [10, 22], [21, 10]]) put(x, y, C.goldPale);
  return px;
}

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** 1024×1024 の PNG（RGB・透明なし）のバイト */
export function makeIconPng() { return pngFromGrid(drawIcon(), SCALE); }

/** '#rrggbb' の表（正方形）を scale 倍した PNG（RGB・透明なし）のバイト（12/15 実績のバッジ tools/badges.mjs も使う） */
export function pngFromGrid(px, scale) {
  const SIZE = px.length * scale;
  const row = 1 + SIZE * 3, raw = Buffer.alloc(row * SIZE);
  for (let y = 0; y < SIZE; y++) {
    raw[y * row] = 0;
    for (let x = 0; x < SIZE; x++) {
      const h = px[Math.floor(y / scale)][Math.floor(x / scale)], o = y * row + 1 + x * 3;
      raw[o] = parseInt(h.slice(1, 3), 16); raw[o + 1] = parseInt(h.slice(3, 5), 16); raw[o + 2] = parseInt(h.slice(5, 7), 16);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0); ihdr.writeUInt32BE(SIZE, 4); ihdr[8] = 8; ihdr[9] = 2; // 8bit・RGB
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

export const ICON_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '../docs/kobo/icon.png');

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync(dirname(ICON_PATH), { recursive: true });
  const png = makeIconPng();
  writeFileSync(ICON_PATH, png);
  console.log(`docs/kobo/icon.png ${SIZE}×${SIZE} ${(png.length / 1024).toFixed(1)}KB`);
}
