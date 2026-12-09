// デバッグの窓（上の壁を5回さわると開く・assets/main.js の openDebug から、開いた時にはじめて読む）
// 遊ぶ人には見せない作り手用。数字を出してよいのはここだけ。文字は端末の文字（Stick のフォントは使わない）
// 重さ：画面のこま数・描いたこま数・1こまの JS の時間／裏の数値：しくみと惑星と命と文明／場面へジャンプ：src/debug/scenes.js
import { SCENES, prepare, advanceScene } from './scenes.js';
import { RULE_VERSION } from '../sim/params.js';
import { planetLook } from '../view/look.js';

const css = `
#dbg { position: fixed; left: 8px; right: 8px; top: calc(env(safe-area-inset-top) + 8px); max-height: 72vh; z-index: 8;
  display: flex; flex-direction: column; background: #04050be8; color: #dfe4ff; border: 1px solid #8fa2ff55;
  font: 12px/1.55 ui-monospace, Menlo, monospace; -webkit-user-select: text; user-select: text; }
#dbg[hidden] { display: none; }
#dbg .bar { display: flex; gap: 4px; padding: 6px; border-bottom: 1px solid #8fa2ff33; }
#dbg button { font: inherit; color: inherit; background: #1b1d3a; border: 1px solid #8fa2ff44; padding: 5px 9px; }
#dbg button.on { background: #3a3f7a; }
#dbg .bar .x { margin-left: auto; }
#dbg .body { overflow: auto; padding: 8px 10px 12px; white-space: pre-wrap; word-break: break-all; }
#dbg .scn { display: grid; gap: 4px; margin-top: 6px; }
#dbg .scn button { text-align: left; }
#dbg .note { color: #ffd28a; }
`;

const f = (n) => (typeof n !== 'number' ? String(n) : Number.isInteger(n) ? String(n) : Math.abs(n) >= 100 ? n.toFixed(0) : Math.abs(n) >= 1 ? n.toFixed(2) : n.toFixed(3));
const row = (o, keys) => keys.filter((k) => o[k] != null).map((k) => `${k} ${f(o[k])}`).join('・');

export function makePanel(api) {
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  const el = document.createElement('div'); el.id = 'dbg';
  el.innerHTML = '<div class="bar"><button data-t="perf">重さ</button><button data-t="nums">裏の数値</button><button data-t="scn">場面</button><button class="x">閉じる</button></div><div class="body"></div>';
  document.body.append(el);
  const body = el.querySelector('.body');
  // 窓の上をさわっても、うしろのゲーム（星屑を集める）に届かないように
  for (const ev of ['pointerdown', 'click']) el.addEventListener(ev, (e) => e.stopPropagation());
  let tab = 'perf', timer = 0, busy = false;

  function perfText() {
    const p = api.perf();
    return [
      `画面 ${p.raf}/秒・描いた ${p.drawn}/秒`,
      `1こまの JS ${p.work.toFixed(1)}ms（いちばん重い ${p.max.toFixed(1)}ms）`,
      `重いこまの内訳 ${p.slow ? Object.entries(p.slow).map(([k, x]) => `${k} ${x}`).join('・') : '-'}`,
      `こま：${api.fps60 ? 'いつも60' : '自動（静かな時は30）'}`,
      `かるくするモード：${p.lite ? 'あり' : 'なし'}・留守の早回し：${p.job ? 'している' : 'なし'}`,
      `画面 ${p.cv[0]}×${p.cv[1]}（dpr ${p.dpr}）・ドット ${p.low[0]}×${p.low[1]}（${p.low[2]}倍）`,
      `${navigator.userAgent.replace(/^Mozilla\/5\.0 /, '')}`,
    ].join('\n');
  }
  function numsText() {
    const s = api.s, out = [];
    out.push(`しくみ：tick ${s.tick}（${f(s.tick)}万年）・phase ${s.phase}・星屑 ${f(s.stardust)}・引き寄せ ${s.collectors}・ルール版 ${RULE_VERSION}・seed ${s.seed}`);
    const p = s.planet;
    if (!p) return out.concat('惑星：まだ').join('\n');
    const v = api.view();
    const vp = v.planet;
    out.push(`\n惑星 ${vp.name}：材料 ${[].concat(vp.choice).join('+')}・年 ${vp.age}`);
    out.push(row(vp, ['temperature', 'gravity', 'light', 'pressure', 'o2ratio', 'co2', 'humidity', 'liquidCover', 'iceCover', 'plant', 'pollution', 'floatMineral', 'heatBias', 'mutagen', 'hue']));
    const lk = planetLook(vp, `${s.seed}:${vp.name}`), C = lk.colors, M = lk.maps, sp = lk.spot;
    out.push(`見た目：草 ${f(C.grass)}°・海 ${f(C.sea)}°・岩 ${f(C.rockH)}°・空 ${f(C.air)}°（${f(C.skyK)}）・光 ${f(C.glow)}°／めったに出ない地形 ${lk.rare || 'なし'}${vp.forming != null ? '（生まれかけの間は出さない）' : ''}`);
    out.push(`窓の場所：高さ ${f(M.elev[sp])}・陸か海か ${f(M.cont[sp])}・平らか山か ${f(M.ero[sp])}・ふしぎさ ${f(M.weird[sp])}・気温のゆらぎ ${f(M.temp[sp])}・湿り気のゆらぎ ${f(M.hum[sp])}`);
    out.push('地域：');
    for (const g of vp.regions) out.push(`  ${g.name}${g.ocean ? '（海）' : ''}：${row(g, ['temperature', 'plant', 'nutrient', 'area', 'thorn', 'toxin', 'tall'])}`);
    out.push(`\n命：生きている系統 ${v.lineages.length}・絶滅 ${v.extinctCount}`);
    for (const L of [...v.lineages].sort((a, b) => b.pop - a.pop).slice(0, 8)) out.push(`  ${L.id} 第${L.gen}代 数 ${L.pop}：${row(L.traits || {}, ['sapience', 'size', 'mobility', 'manipulation', 'aquatic', 'buoyancy', 'legs'])}`);
    out.push(`\n文明 ${v.civs.length}`);
    for (const c of v.civs) out.push(`  ${c.id}（${c.state}）：${row(c, ['techLevel', 'knowledge', 'buildings', 'habitat', 'means', 'material', 'floatTech', 'ruin', 'born'])}`);
    out.push(`\nできごと（最近）：`);
    for (const e of v.events.slice(-6)) out.push(`  ${e.t} ${e.text || e.type}`);
    return out.join('\n');
  }
  function scenesView() {
    body.textContent = '';
    const head = document.createElement('div');
    head.textContent = api.inScene ? '場面の中：セーブはしていない（もとのセーブは残っている）' : 'えらぶと、その場面へ。そのあとはセーブしない';
    head.className = 'note';
    body.append(head);
    const list = document.createElement('div'); list.className = 'scn';
    if (api.inScene) {
      const back = document.createElement('button'); back.textContent = '↩ もとのセーブにもどる'; back.onclick = () => location.reload();
      list.append(back);
    }
    SCENES.forEach((sc, i) => {
      if (sc.tap) return; // おす操作つきの場面（撮る用）は、ここでは出さない
      const b = document.createElement('button');
      b.textContent = `${String(i).padStart(2, '0')} ${sc.name}`;
      b.onclick = () => jump(sc, b);
      list.append(b);
    });
    body.append(list);
  }
  // 場面を作る（長い場面は少しずつ進めて、画面を止めない）
  function jump(sc, b) {
    if (busy) return;
    busy = true;
    const job = prepare(sc.seed, sc.opts), all = Math.max(1, job.left);
    const step = () => {
      const left = advanceScene(job, 600);
      if (left > 0) { b.textContent = `${sc.name}…作っています ${Math.round((1 - left / all) * 100)}%`; setTimeout(step, 0); return; }
      api.jumpTo(job.s, sc);
      busy = false;
      el.hidden = true; stop();
    };
    step();
  }

  function render() {
    for (const b of el.querySelectorAll('.bar button[data-t]')) b.classList.toggle('on', b.dataset.t === tab);
    if (tab === 'scn') return scenesView();
    if (tab === 'perf') {
      body.textContent = perfText();
      const t = document.createElement('button'); t.textContent = api.fps60 ? '自動にもどす' : 'いつも60こまにする（はかる用）';
      t.style.marginTop = '8px'; t.onclick = () => { api.fps60 = !api.fps60; render(); };
      body.append(document.createElement('br'), t);
      return;
    }
    body.textContent = numsText();
  }
  const start = () => { stop(); render(); if (tab !== 'scn') timer = setInterval(render, tab === 'perf' ? 500 : 1000); };
  function stop() { clearInterval(timer); timer = 0; }
  el.querySelector('.bar').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('x')) { el.hidden = true; stop(); return; }
    tab = b.dataset.t; start();
  });
  start();
  return { toggle() { el.hidden = !el.hidden; if (el.hidden) stop(); else start(); } };
}
