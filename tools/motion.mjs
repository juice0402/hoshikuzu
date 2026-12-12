// 動きの確かめ：窓の場面を開いて、時計を早送りしながら、描く物（src/view/land/things.js の debugThings）を1こまずつ見る
// さがす物：とび（1こまで3ピクセルより動く）・ぱっと出る／消える（網の目なしで）・べた塗りの絵（7割より多くが1色）・ぶるぶる（1秒に0.5回より多くふりむく）
// 使い方：node tools/motion.mjs [1場面の秒（既定25）] [場面の番号を , でつなぐ（既定は窓の場面ぜんぶ）]
// 要るもの：playwright（tools/shot.mjs と同じ）。12/8「ワープする」「真緑の浮遊物体」の直しのあとに作った
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const root = new URL('..', import.meta.url).pathname, secs = Number(process.argv[2] || 25), only = process.argv[3] ? process.argv[3].split(',').map(Number) : null;
const { SCENES, grow } = await import(join(root, 'src/debug/scenes.js'));
const { chromium } = createRequire(join(execSync('npm root -g').toString().trim(), 'x'))('playwright');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => { try { const p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); const body = await readFile(p); res.writeHead(200, { 'content-type': T[extname(p)] || 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404); res.end(); } }).listen(0);
// ふだんは元の src/index.html を撮る。SHOT_EXIT=1 で出口の index.html（node tools/build.mjs で作った物）
const url = `http://127.0.0.1:${server.address().port}/${process.env.SHOT_EXIT ? '' : 'src/'}index.html`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); // CHROME_PATH＝入っている Chrome を使う（playwright の Chrome を落とせない時）
// 窓の中（ドット）に少しでもかかる物だけ「ぱっと出る／消える」に数える（窓のはしの外での出入りは数えない・12/9 夜）
const { roomLayout } = await import(join(root, 'src/view/room.js')), WIN_W = roomLayout({ cssW: 390, cssH: 844, dpr: 1 }).win.w;
const hook = (WW) => import('/src/view/land/things.js').then((m) => { // 12/12：ページが src/index.html でも出口でも同じ所（/src/）
  const wOf = (it) => it.img?.pixels?.[0]?.length || 0, inWin = (it) => it.sx < WW && it.sx + (it.w ?? wOf(it)) > 0;
  const st = (window.__st = { frames: 0, jumps: {}, popIn: {}, popOut: {}, flat: {}, flips: {}, seenImg: new WeakSet(), prev: new Map() });
  m.debugThings.onFrame = (list) => {
    st.frames++;
    const cur = new Map();
    for (const it of list) {
      const id = it.pid || it.wid; if (!id) continue;
      if (!cur.has(id)) cur.set(id, it);
      const img = it.img;
      if (img && !st.seenImg.has(img)) {
        st.seenImg.add(img);
        const cnt = new Map(); let n = 0;
        for (const row of img.pixels) for (const v of row) if (v && img.palette[v]) { n++; const k = String(img.palette[v]); cnt.set(k, (cnt.get(k) || 0) + 1); }
        const top = Math.max(0, ...cnt.values());
        if (n >= 30 && top / n > 0.72) { const k = `${it.kind || 'pl'}:${id.split(':').slice(0, 2).join(':')}`; st.flat[k] = Math.max(st.flat[k] || 0, Math.round((top / n) * 100)); }
      }
    }
    if (st.frames > 3) {
      for (const [id, it] of cur) {
        const p = st.prev.get(id);
        if (!p) { if ((it.fade ?? 1) > 0.95 && inWin(it)) st.popIn[`${it.kind || 'pl'}:${id}`] = Math.round(it.sx); continue; } // 値は画面の x
        const d = Math.max(Math.abs(it.sx - p.sx), Math.abs(it.top - p.top));
        if (d > 3) { const k = `${it.kind || 'pl'}:${id}`; st.jumps[k] = Math.max(st.jumps[k] || 0, d); }
      }
      for (const [id, p] of st.prev) if (!cur.has(id) && (p.fade ?? 1) > 0.95 && inWin(p)) st.popOut[`${p.kind || 'pl'}:${id}`] = Math.round(p.sx);
    }
    for (const [id, it] of cur) { const p = st.prev.get(id); if (p && p.flip !== it.flip) { st.flips[id] = (st.flips[id] || 0) + 1; } }
    st.prev = new Map([...cur].map(([id, it]) => [id, { sx: it.sx, w: wOf(it), top: it.top, fade: it.fade, kind: it.kind, flip: it.flip }]));
  };
});
const out = [];
for (let i = 0; i < SCENES.length; i++) {
  const sc = SCENES[i];
  if (sc.mode !== 'window' || (only && !only.includes(i))) continue;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const save = JSON.stringify({ v: 1, universe: grow(sc.seed, sc.opts), mode: sc.mode, last: sc.away ? Date.now() - sc.away : Date.now() + 60_000 });
  await ctx.addInitScript((v) => { localStorage.setItem('hoshikuzu.v1', v); }, save);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.clock.install();
  const qs = new URLSearchParams(); for (const k of ['time', 'wx', 'season', 'year', 'life', 'tilt', 'ecc', 'peri', 'lat', 'era', 'under', 'marks', 'sky', 'menu', 'acts', 'crisis', 'stage', 'cp', 'avert', 'moves', 'only']) if (sc[k] != null) qs.set(k, sc[k]); // 季節・星の季節の形・くらし・ルール版9 の確かめ用も（12/9）
  await page.goto(qs.size ? `${url}?${qs}` : url);
  await page.clock.runFor(2500);
  await page.evaluate(hook, WIN_W);
  await page.clock.runFor(secs * 1000);
  const r = await page.evaluate(() => { const s = window.__st; const fl = Object.fromEntries(Object.entries(s.flips).filter(([, n]) => n > s.frames / 30 * 0.5)); return { frames: s.frames, flips: fl, jumps: s.jumps, popIn: Object.entries(s.popIn).map(([k, x]) => `${k}@${x}`), popOut: Object.entries(s.popOut).map(([k, x]) => `${k}@${x}`), flat: s.flat }; });
  out.push({ i, name: sc.name, errs: errs.slice(0, 2), ...r });
  const bad = Object.keys(r.flips).length + Object.keys(r.jumps).length + r.popIn.length + r.popOut.length + Object.keys(r.flat).length + errs.length;
  console.log(`${i} ${sc.name} こま${r.frames}${bad ? ' ← ' + JSON.stringify({ flips: r.flips, jumps: r.jumps, popIn: r.popIn.slice(0, 4), popOut: r.popOut.slice(0, 4), flat: r.flat, errs }) : ' ok'}`);
  await ctx.close();
}
await browser.close(); server.close();
