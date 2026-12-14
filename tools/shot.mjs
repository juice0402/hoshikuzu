// 見た目の確かめ：いくつかの場面のセーブを作って、スマホ縦の大きさで撮り、横に並べた1枚にする
// 使い方：node tools/shot.mjs [出す png] [はば] [高さ]（はば・高さは CSS px・dpr 2。既定 390×844）
// 要るもの：playwright（npx playwright でも可）。しくみ（src/sim）を進めてセーブを作るだけで、ゲームのコードは変えない
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { SCENES, grow } from '../src/debug/scenes.js';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

// playwright は、このフォルダか、全体（npm -g）に入っている物を使う
let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(join(execSync('npm root -g').toString().trim(), 'x'))('playwright')); }

const out = process.argv[2] || 'shot.png';
const vw = Number(process.argv[3] || 390), vh = Number(process.argv[4] || 844);
const root = resolve(new URL('..', import.meta.url).pathname);

// ---- 場面のセーブ（src/debug/scenes.js・デバッグの「場面へジャンプ」と同じ）----
const ALL = SCENES;
// SHOT_SCENES=2,3 のように、撮る場面をしぼれる・SHOT_CROSS=flock か herd で 横切る群れ（12/14・crossing.js）
const scenes = process.env.SHOT_SCENES ? process.env.SHOT_SCENES.split(',').map((i) => ALL[Number(i)]) : ALL;

// ---- 小さなサーバー ----
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  try {
    const p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(root)) throw 0;
    const body = await readFile(p.endsWith('/') ? join(p, 'index.html') : p); // 先に読む（ない物＝favicon など で、200 を書いたあとに 404 を書いて落ちていた）
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
// ふだんは元の src/index.html を撮る。SHOT_EXIT=1 で出口の index.html（node tools/build.mjs で作った物）
const url = `http://127.0.0.1:${server.address().port}/${process.env.SHOT_EXIT ? '' : 'src/'}index.html`;

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); // CHROME_PATH＝入っている Chrome を使う（playwright の Chrome を落とせない時）
const shots = [];
for (const sc of scenes) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const save = JSON.stringify({ v: 1, universe: grow(sc.seed, sc.opts), mode: sc.mode, last: sc.away ? Date.now() - sc.away : Date.now() + 60_000, ...(sc.revealed != null ? { revealed: sc.revealed } : {}) });
  await ctx.addInitScript((v) => { localStorage.setItem('hoshikuzu.v1', v); }, save);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(process.env.SHOT_STACK ? e.stack : e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const qs = new URLSearchParams(); for (const k of ['time', 'wx', 'season', 'year', 'life', 'tilt', 'ecc', 'peri', 'lat', 'era', 'under', 'marks', 'sky', 'menu', 'acts', 'crisis', 'stage', 'cp', 'avert', 'moves', 'only', 'cross']) if (sc[k] != null) qs.set(k, sc[k]); if (process.env.SHOT_CROSS) qs.set('cross', process.env.SHOT_CROSS); // 季節・星の季節の形・くらし・ルール版9 の確かめ用も（12/9）
  await page.goto(qs.size ? `${url}?${qs}` : url);
  await page.waitForFunction(() => document.documentElement.dataset.ready, null, { timeout: 40000 }).catch(() => console.log(sc.name, '窓ができるのを待ちきれなかった')); // 12/12：窓ができてから（?wx もそこで押す）
  await page.waitForTimeout(Number(process.env.SHOT_WAIT) || sc.wait0 || 2600); // SHOT_WAIT＝待つ ms（重い時に長く）
  if (sc.tap) { await page.getByText(sc.tap, { exact: true }).click(); await page.waitForTimeout(sc.wait || 1000); }
  if (sc.tapSel) { await page.click(sc.tapSel); await page.waitForTimeout(sc.wait || 1000); } // 字のない所（床の投影機など）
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
