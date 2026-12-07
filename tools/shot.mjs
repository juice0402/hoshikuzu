// 見た目の確かめ：いくつかの場面のセーブを作って、スマホ縦の大きさで撮り、横に並べた1枚にする
// 使い方：node tools/shot.mjs [出す png] [はば] [高さ]（はば・高さは CSS px・dpr 2。既定 390×844）
// 要るもの：playwright（npx playwright でも可）。しくみ（src/sim）を進めてセーブを作るだけで、ゲームのコードは変えない
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { createUniverse, act, step, runFor } from '../src/sim/world.js';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

// playwright は、このフォルダか、全体（npm -g）に入っている物を使う
let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(join(execSync('npm root -g').toString().trim(), 'x'))('playwright')); }

const out = process.argv[2] || 'shot.png';
const vw = Number(process.argv[3] || 390), vh = Number(process.argv[4] || 844);
const root = resolve(new URL('..', import.meta.url).pathname);

// ---- 場面のセーブ ----
function grow(seed, { gather = 0, collectors = 0, form = null, pick = null, first = null, ticks = 0 }) {
  const s = createUniverse(seed);
  for (let i = 0; i < gather; i++) act(s, 'gather');
  step(s);
  for (let i = 0; i < collectors; i++) { s.stardust += 400; act(s, 'collector'); step(s); }
  if (form) { act(s, 'form', form); step(s); }
  if (pick) { act(s, 'pick', pick[0]); act(s, 'pick', pick[1]); step(s); } // 材料を2つ（主＋まぜる物）
  if (first) { act(s, 'pick', first); step(s); } // 1つめだけえらんだところ
  for (let left = ticks; left > 0;) left -= runFor(s, left);
  s.stardust = Math.max(s.stardust, 30);
  return s;
}
const ALL = [
  { name: '宇宙のはじめ', mode: 'space', s: grow('shot-a', { gather: 40 }) },
  { name: '惑星', mode: 'space', s: grow('shot-b', { gather: 200, collectors: 3, form: 'rock', ticks: 40 }) },
  { name: '地上（命）', mode: 'window', s: grow('shot-c', { gather: 400, collectors: 4, form: 'rock', ticks: 3000 }) },
  { name: '地上（町）', mode: 'window', s: grow('land-rock-1', { gather: 300, form: 'rock', ticks: 10000 }) },
  { name: '宇宙（育った星）', mode: 'space', s: grow('shot-c', { gather: 400, collectors: 4, form: 'rock', ticks: 3000 }) },
  { name: '宇宙（氷の星）', mode: 'space', s: grow('shot-e', { gather: 300, collectors: 5, form: 'ice', ticks: 2000 }) },
  { name: '宇宙（ふしぎな石）', mode: 'space', s: grow('shot-f', { gather: 250, collectors: 2, form: 'mystic', ticks: 1500 }) },
  // 地上（7〜）：time は時間帯（0 日の出・0.33 昼・0.66 日の入り・0.83 夜）
  { name: '若い星・朝', mode: 'window', time: 0.12, s: grow('land-rock-0', { gather: 300, form: 'rock', ticks: 30 }) },
  { name: '緑の星・昼', mode: 'window', time: 0.33, s: grow('land-rock-0', { gather: 300, form: 'rock', ticks: 2000 }) },
  { name: '町・夕方', mode: 'window', time: 0.635, s: grow('land-rock-1', { gather: 300, form: 'rock', ticks: 12000 }) },
  { name: '水べの町・夜', mode: 'window', time: 0.8, s: grow('land-rock-8', { gather: 300, form: 'rock', ticks: 20000 }) },
  { name: '海の星（氷）・朝', mode: 'window', time: 0.22, s: grow('land-ice-2', { gather: 300, form: 'ice', ticks: 16000 }) },
  { name: 'ふしぎな石・夜', mode: 'window', time: 0.78, s: grow('land-mystic-2', { gather: 300, form: 'mystic', ticks: 26000 }) },
  // 13〜：天気とボタンの手ごたえ（wx：rain 雨・cool 冷やす・warm 温める）
  { name: '雨をふらせた', mode: 'window', time: 0.3, wx: 'rain', s: grow('land-rock-0', { gather: 300, form: 'rock', ticks: 2000 }) },
  { name: '冷やした', mode: 'window', time: 0.2, wx: 'cool', s: grow('land-rock-2', { gather: 300, form: 'rock', ticks: 8000 }) },
  { name: '温めた', mode: 'window', time: 0.4, wx: 'warm', s: grow('land-mystic-1', { gather: 300, form: 'mystic', ticks: 8000 }) },
  { name: '遺跡と浮く島', mode: 'window', time: 0.45, s: grow('land-mystic-5', { gather: 300, form: 'mystic', ticks: 16000 }) },
  { name: '町（大きい）・朝', mode: 'window', time: 0.1, s: grow('land-ice-6', { gather: 300, form: 'ice', ticks: 28000 }) },
  // （ルール版2の seed で町ができる場面にした）
  // 18〜：はじめて降りるまでは窓の外いっぱいに寄る → 降りると、すっと引いて部屋が現れる（tap はおす文字・wait は撮るまでの時間）
  { name: '寄った宇宙', mode: 'space', revealed: false, s: grow('shot-a', { gather: 40 }) },
  { name: '寄った惑星', mode: 'space', revealed: false, s: grow('shot-b', { gather: 200, collectors: 3, form: 'rock', ticks: 600 }) },
  { name: '降りて引くとちゅう', mode: 'space', revealed: false, tap: '降りる', wait: 1500, s: grow('shot-b', { gather: 200, collectors: 3, form: 'rock', ticks: 600 }) },
  { name: '引きおわり', mode: 'space', revealed: false, tap: '降りる', wait: 3800, s: grow('shot-b', { gather: 200, collectors: 3, form: 'rock', ticks: 600 }) },
  // 22〜：材料を2つ・ゆらぎ
  { name: '1つめ（氷）をえらんだ', mode: 'space', s: grow('shot-a', { gather: 200, first: 'ice' }) },
  { name: '岩＋氷', mode: 'space', s: grow('mix-1', { gather: 300, pick: ['rock', 'ice'], ticks: 1500 }) },
  { name: '氷＋ふしぎな石', mode: 'space', s: grow('mix-2', { gather: 300, pick: ['ice', 'mystic'], ticks: 1500 }) },
  { name: 'ふしぎな石×2', mode: 'space', s: grow('mix-3', { gather: 300, pick: ['mystic', 'mystic'], ticks: 1500 }) },
  { name: '岩＋ふしぎな石・昼', mode: 'window', time: 0.3, s: grow('mix-4', { gather: 300, pick: ['rock', 'mystic'], ticks: 2500 }) },
  { name: 'ゆらぎ・夜', mode: 'window', time: 0.8, wx: 'mutate', s: grow('land-rock-0', { gather: 300, form: 'rock', ticks: 2000 }) },
  { name: '空にくらす町', mode: 'window', time: 0.4, s: grow('land-mystic-11', { gather: 300, form: 'mystic', ticks: 22000 }) },
  // 29〜：写す（シェア画像）。card はシェア画像そのものを 出す-card.png にも保存
  { name: '写す（町）', mode: 'window', time: 0.635, tap: '写す', wait: 4500, card: true, s: grow('land-rock-1', { gather: 300, form: 'rock', ticks: 12000 }) },
  { name: '8時間の留守（早回し）', mode: 'window', time: 0.3, away: 8 * 3600e3, wait0: 8000, s: grow('land-rock-0', { gather: 300, form: 'rock', ticks: 2000 }) },
  { name: '写す（宇宙から）', mode: 'space', tap: '写す', wait: 4500, card: true, s: grow('mix-2', { gather: 300, pick: ['ice', 'mystic'], ticks: 1500 }) },
];
// SHOT_SCENES=2,3 のように、撮る場面をしぼれる
const scenes = process.env.SHOT_SCENES ? process.env.SHOT_SCENES.split(',').map((i) => ALL[Number(i)]) : ALL;

// ---- 小さなサーバー ----
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  try {
    const p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(root)) throw 0;
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' });
    res.end(await readFile(p.endsWith('/') ? join(p, 'index.html') : p));
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const url = `http://127.0.0.1:${server.address().port}/index.html`;

const browser = await chromium.launch();
const shots = [];
for (const sc of scenes) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const save = JSON.stringify({ v: 1, universe: sc.s, mode: sc.mode, last: sc.away ? Date.now() - sc.away : Date.now() + 60_000, ...(sc.revealed != null ? { revealed: sc.revealed } : {}) });
  await ctx.addInitScript((v) => { localStorage.setItem('hoshikuzu.v1', v); }, save);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const qs = new URLSearchParams(); if (sc.time != null) qs.set('time', sc.time); if (sc.wx) qs.set('wx', sc.wx);
  await page.goto(qs.size ? `${url}?${qs}` : url);
  await page.waitForTimeout(sc.wait0 || 2600);
  if (sc.tap) { await page.getByText(sc.tap, { exact: true }).click(); await page.waitForTimeout(sc.wait || 1000); }
  if (errs.length) console.log(sc.name, 'あとのエラー:', errs.slice(0, 3).join(' | '));
  if (sc.card) {
    const b64 = await page.evaluate(async () => { const b = await (await fetch(document.querySelector('#shot img').src)).blob(); const a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s); });
    await writeFile(out.replace(/\.png$/, `-card-${scenes.indexOf(sc)}.png`), Buffer.from(b64, 'base64'));
  }
  if (errs.length) console.log(sc.name, 'エラー:', errs.slice(0, 3).join(' | '));
  shots.push({ name: sc.name, png: (await page.screenshot()).toString('base64') });
  await ctx.close();
}
// ---- 横に並べて1枚に ----
const page = await browser.newPage({ viewport: { width: scenes.length * (vw + 12) + 12, height: vh + 40 }, deviceScaleFactor: Number(process.env.SHOT_DPR || 1) });
await page.setContent(`<body style="margin:0;background:#222;display:flex;gap:12px;padding:6px 12px;font:14px sans-serif;color:#ddd">${shots
  .map((s) => `<div><div style="height:24px">${s.name}</div><img src="data:image/png;base64,${s.png}" style="width:${vw}px;height:${vh}px;display:block"></div>`)
  .join('')}</body>`);
await writeFile(out, await page.screenshot({ fullPage: true }));
await browser.close();
server.close();
console.log('撮った:', out);
