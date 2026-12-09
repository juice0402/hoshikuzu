// 最初の5分（05 の Phase C）と観測の窓（Phase D の入口）
// 暗い宇宙 → 集める → 引力（自動で集まる）→ 材料をえらぶ → 生まれかけ（スパイス）→ 惑星の誕生 → 降りる → 窓から観測（温める・冷やす・雨）
// 説明の画面は出さない。数字も出さない（年数・星屑の数・かかる量）。ボタンは絵＋短いことば（src/view/ui.js）
// セーブのキーは hoshikuzu.v1（前の形 {dust, auto} から移しかえる）
import { makeRng } from '../src/core/rng.js';
import { createUniverse, act, step, view, canAct, spiceOpen, beginCatchUp, advance, jobTicksLeft } from '../src/sim/world.js';
import { makeBuffer, clear, clearT } from '../src/view/pixels.js';
import { makeSpace, drawSpaceScene, drawSpaceGlow, prepSpaceSteps, spaceReady } from '../src/view/space.js';
import { drawWindow, drawWindowGlow, windowBooting } from '../src/view/scene.js';
import { roomLayout, ROOM, drawRoomBack, drawRoomFront, drawRoomGlow, drawRoomShade } from '../src/view/room.js';
import { roomLight, tintRoom, drawRoomLamp, drawRoomDay } from '../src/view/room-light.js';
import { makeDock, makeToast, eventIcon } from '../src/view/ui.js';
import { drawIcon } from '../src/view/icons.js';
import { makeShareCard } from '../src/view/share.js';
import { pickCreature, focus } from '../src/view/land/things.js';
import { creatureInfo } from '../src/view/creature-info.js';
import { makeHolo } from '../src/view/holo.js';
import { setLifeDebug, setContractDebug, eraOf, costsOf } from '../src/view/land/life.js';
import { makeAssistant, snapOf, histMark, freshSince } from '../src/view/assistant.js';
import { windowButtons, makeSky, syncMode } from '../src/view/buttons.js';

const SAVE_KEY = 'hoshikuzu.v1';
// 見た目の確かめ用：?time=0.3 で地上の時間帯を止める（0 日の出・0.33 昼・0.66 日の入り・0.83 夜）
const QS = new URLSearchParams(location.search);
let debugTime = QS.get('time') == null ? undefined : Number(QS.get('time'));
// 確かめ用：?season=0〜3（1年の 0 春のはじめ・0.25 夏至・0.5 秋のはじめ・0.75 冬至）か ?year=0〜1 で季節を止める・?tilt= ?ecc= ?peri= ?lat= で星と窓の季節の形を仮に・?life=sleep,herd などで窓の生き物のくらし
const qn = (k) => (QS.get(k) == null ? undefined : Number(QS.get(k)));
let debugSeason = qn('season'), debugYear = qn('year');
setLifeDebug(QS.get('life'), { tilt: QS.get('tilt'), ecc: QS.get('ecc'), peri: QS.get('peri'), lat: QS.get('lat') });
// ルール版9 の確かめ用：?era=planet|life|civ（時代）・?under=1|deep（海の底のコロニー）・?marks=nurture,spread（効き目のしるし）・?sky=1（空を開いておく）・?acts=1（まだしくみに無い操作のボタンも仮に）
setContractDebug({ era: QS.get('era'), under: QS.get('under'), marks: QS.get('marks'), acts: QS.get('acts'), crisis: QS.get('crisis'), stage: QS.get('stage'), cp: QS.get('cp'), avert: QS.get('avert') });
// デバッグ（上の壁を5回さわると開く・src/debug/panel.js）。scene：場面へジャンプした（セーブしない）・fps60：いつも60こま
const dbg = { scene: false, fps60: false, panel: null };
// ボタンを押した時刻（窓の外がすぐ反応する：雨・雪と霜・強い日ざし）。?wx=rain なども確かめ用
const pressed = {};
if (QS.get('wx')) pressed[QS.get('wx')] = Date.now() - 1500;
const cv = document.getElementById('sky'), ctx = cv.getContext('2d', { alpha: false }); // 画面ぜんぶをおおうので不透明（重ねる手間がへる）
const $ = (id) => document.getElementById(id);

// ---- セーブ・ロード ----
// last ＝ しくみの時間がどこまで進んでいるか（見えている間だけ「いま」に合わせる。隠れている間に進めない）
// revealed ＝ もう部屋を見せたか（はじめて降りるまでは、窓の外いっぱいに寄って見せる）
let s, mode = 'space', last = Date.now(), revealed = false, job = null; // job：留守のあいだを進めているとちゅう
function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { raw = null; }
  if (raw && raw.universe && raw.universe.schemaVersion === 1) {
    s = raw.universe; mode = raw.mode || 'space'; last = raw.last || Date.now();
    revealed = raw.revealed ?? Boolean(s.planet); // 前の版のセーブで惑星があれば、もう部屋を知っている
    return;
  }
  s = createUniverse(`u${Date.now().toString(36)}`);
  if (raw && typeof raw.dust === 'number') { // 前の形からの移しかえ
    s.stardust = Math.floor(raw.dust); s.totalGathered = Math.floor(raw.dust); s.collectors = raw.auto > 0 ? 1 : 0;
    last = raw.last || Date.now();
  }
}
function persist() {
  if (dbg.scene) return; // デバッグで場面へジャンプした間は、もとのセーブを守る
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, universe: s, mode, last, revealed })); } catch { /* 容量がいっぱいでも遊びは止めない */ }
}
function save() { if (!document.hidden) last = Date.now() - jobTicksLeft(job) * 1000; persist(); }
load();

// ---- コロニーの部屋の割りつけ（上の壁・窓・下の壁・つやのある床）と、動かない層 ----
// ドット絵の層は低い解像度で整数倍（にじませない）。光の層は半分の解像度でなめらか（room.js）
let L, pix, back, front, scene, glow, shade, fx, lamp, litFront, tintKey = null, glowKey = null;
const canvasOf = (w, h) => { const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); return { c, ctx: c.getContext('2d'), w, h }; };
function resize() {
  const dpr = devicePixelRatio || 1, safe = getComputedStyle($('safe'));
  L = roomLayout({ cssW: innerWidth, cssH: innerHeight, dpr, safeTop: parseFloat(safe.paddingTop) || 0, safeBottom: parseFloat(safe.paddingBottom) || 0 });
  cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  pix = canvasOf(L.W, L.H);
  back = makeBuffer(L.W, L.H); clear(back, ROOM.wall); drawRoomBack(back, L); back.ctx.putImageData(back.img, 0, 0);
  front = makeBuffer(L.W, L.H); clearT(front); drawRoomFront(front, L); front.ctx.putImageData(front.img, 0, 0);
  lamp = makeBuffer(L.W, L.H); clearT(lamp); drawRoomLamp(lamp, L); lamp.ctx.putImageData(lamp.img, 0, 0); // 屋内灯（外の明るさで重ねる強さを変える）
  litFront = canvasOf(L.W, L.H); tintKey = glowKey = null;
  scene = makeBuffer(L.win.w, L.win.h);
  fx = canvasOf(Math.ceil((L.win.w * L.scale) / 2), Math.ceil((L.win.h * L.scale) / 2)); // 窓の中のなめらかな光（半分の解像度）
  const gw = Math.ceil(cv.width / 2), gh = Math.ceil(cv.height / 2), k = L.scale / 2;
  glow = canvasOf(gw, gh); // 部屋のなめらかな光（屋内灯・外から入る光）は、明かりが変わった時に roomGlow で描く
  shade = canvasOf(gw, gh); shade.ctx.setTransform(k, 0, 0, k, L.ox / 2, L.oy / 2); drawRoomShade(shade.ctx, L);
  // ボタン（1行の文字と光の線）と知らせの大きさ・場所。ドット絵の1ピクセルは画面の点の整数倍（にじまない）
  const st = document.documentElement.style, ui = L.ui;
  for (const [k2, val] of [['--ip', ui.ip], ['--px', ui.px], ['--rowh', ui.rowh], ['--gap', ui.gap], ['--dock-r', ui.dockR], ['--dock-b', ui.dockB], ['--corner-t', ui.cornerT], ['--toast-t', ui.toastT]]) st.setProperty(k2, `${val}px`);
  st.setProperty('--win-t', `${(L.oy + L.win.y0 * L.scale) / dpr}px`); // 窓の上のはし（年表の板）
  st.setProperty('--win-b', `${(L.oy + (L.win.y0 + L.win.h) * L.scale) / dpr}px`); // 窓の下のはし（生き物のホログラムが少しかかる）
}
addEventListener('resize', resize); resize();

// ---- ボタン（原則3つまで・右からすっと入る）----
const parts = [];
const center = () => (sp ? sp.center : [L.win.w >> 1, Math.round(L.win.h * 0.52)]); // 窓の中の宇宙のまんなか（星屑・惑星）
function burst(n) {
  const r = makeRng('burst', s.totalGathered, n);
  for (let i = 0; i < n; i++) parts.push({ a: r.range(0, Math.PI * 2), d: r.range(50, 85), t: 0 });
}
// 材料は2つえらぶ（1つめが主・2つめをまぜる）。1つめを押すと、ボタンが入れかわって円盤がその色にそまる
let firstPick = s.firstPick || null;
const pick = (choice) => {
  if (!act(s, 'pick', choice)) return;
  if (!firstPick && !s.firstPick) { firstPick = choice; burst(10); } else { firstPick = null; formAt = performance.now(); } // s.firstPick：1つめを押してすぐ読みなおした時も、次は2つめ（12/9 夕）
  save();
};
const ACTIONS = {
  gather: { label: '集める', icon: 'gather', run: () => { act(s, 'gather'); burst(8); } },
  // 引力：はじめの1回は「引力を生む」、そのあとは「引力を強める」（12/8 しょーくん：引き寄せるより分かりやすく）
  gravity: { label: '引力を生む', icon: 'collector', run: () => act(s, 'collector') },
  collector: { label: '引力を強める', icon: 'collector', run: () => act(s, 'collector') },
  down: { label: '降りる', icon: 'down', run: () => { mode = 'window'; if (!revealed) { revealed = true; revealAt = performance.now(); } else descendAt = performance.now(); save(); } }, // 2回めからは部屋の演出なしで、景色が下から すっと上がってくる
  rock: { label: '岩', icon: 'rock', kind: 'gold', run: () => pick('rock') },
  ice: { label: '氷', icon: 'ice', kind: 'gold', run: () => pick('ice') },
  mystic: { label: 'ふしぎな石', icon: 'mystic', kind: 'gold', run: () => pick('mystic') },
  rock2: { label: '岩', icon: 'rock', kind: 'gold', run: () => pick('rock') },
  ice2: { label: '氷', icon: 'ice', kind: 'gold', run: () => pick('ice') },
  mystic2: { label: 'ふしぎな石', icon: 'mystic', kind: 'gold', run: () => pick('mystic') },
  mutate: { label: 'ゆらぎ', icon: 'mutate', run: () => press('mutate') },
  // 12/9 夜（ルール版9）：天気は「空」1つにまとめて、押すと 温める・冷やす・雨 がその上に開く（もう一度押すか、少したつと閉じる）
  sky: { label: '空', icon: 'sky', run: () => sky.toggle(performance.now()) },
  warm: { label: '温める', icon: 'warm', run: () => { press('warm'); sky.touch(performance.now()); } },
  cool: { label: '冷やす', icon: 'cool', run: () => { press('cool'); sky.touch(performance.now()); } },
  rain: { label: '雨', icon: 'rain', run: () => { press('rain'); sky.touch(performance.now()); } },
  // 時代ごとの操作（生命：育む・ゆらぎ・広げる／文明：知恵・繁栄・探求）。押した時刻で窓の中にすぐ手ごたえ（land/touch.js）
  nurture: { label: '育む', icon: 'nurture', run: () => press('nurture') },
  spread: { label: '広げる', icon: 'spread', run: () => press('spread') },
  wisdom: { label: '知恵', icon: 'wisdom', run: () => press('wisdom') },
  prosper: { label: '繁栄', icon: 'prosper', run: () => press('prosper') },
  explore: { label: '探求', icon: 'explore', run: () => press('explore') },
  // 生まれかけの星のスパイス（押した時刻で、窓の外に彗星・衝突・火山・かたむく動きを出す）
  comet: { label: '彗星', icon: 'comet', run: () => spiceRun('comet') },
  impact: { label: '衝突', icon: 'impact', run: () => spiceRun('impact') },
  tilt: { label: 'かたむける', icon: 'tilt', run: () => spiceRun('tilt') },
  volcano: { label: '火山', icon: 'volcano', run: () => spiceRun('volcano') },
  // 12/9 しょーくん：地上に降りたら宇宙へは戻らない（「宇宙へ」はなくした）。写すは上の壁の右（前の「宇宙へ」の場所）
  share: { label: '写す', icon: 'camera', kind: 'corner', run: () => shareNow() },
};
function press(k) { if (act(s, k)) pressed[k] = Date.now(); }
const sky = makeSky(7000, QS.get('sky') === '1'); // 空は さわらずに7秒で閉じる（src/view/buttons.js）
const dock = makeDock($('dock'), ACTIONS, (k) => ACTIONS[k].run());
addEventListener('resize', () => dock.fit());
drawIcon($('turn').querySelector('canvas'), 'turn'); // 横持ちのときの「縦にしてね」の絵
// いまの場面で出すボタン：[key, 下からの行, たまり具合 0〜1]。たまり具合は星屑÷かかる量（数字では見せない）
// 行は画面のいちばん下（床）から上へつむ（3つより多くてもよい）
function buttons(v) {
  const costs = costsOf(v), charge = (k) => Math.min(1, v.stardust / (k === 'collector' ? v.collectorCost : costs[k]));
  const want = [];
  if (v.planet?.shatter) want.push(['gather', 0, 1]); // 星がくだけている間は、集めるだけ（しくみも集めるだけ）
  else if (mode === 'window' && v.planet) {
    want.push(...windowButtons(v, { era: eraOf(v), costs, can: (k) => canAct(s, k), charge, sky: sky.isOpen(performance.now()) })); // 時代ごとのボタン＋空（src/view/buttons.js）
  } else if (v.planet && v.planet.forming != null) {
    // 生まれかけ：いちばん下に集める、その上に4つのスパイス（上限まで効いた物は出さない）
    want.push(['gather', 0, 1]);
    ['comet', 'impact', 'tilt', 'volcano'].forEach((k, i) => { if (spiceOpen(s, k)) want.push([k, i + 1, canAct(s, k) ? 1 : charge(k)]); });
  } else if (!v.planet && v.canForm) {
    (firstPick || v.firstPick ? ['mystic2', 'ice2', 'rock2'] : ['mystic', 'ice', 'rock']).forEach((k, i) => want.push([k, i, 1])); // しくみの1つめ（読みなおした時・2つめを押してから星ができるまで）も見る
  } else {
    let i = 0;
    if (v.planet) want.push(['down', i++, 1]);
    want.push(['gather', i++, 1]);
    // 引力は、はじめて手がとどいた時から出す（それまでは出さない）
    if (s.collectors > 0 || canAct(s, 'collector')) want.push([s.collectors ? 'collector' : 'gravity', i++, canAct(s, 'collector') ? 1 : charge('collector')]);
  }
  // 写す（シェア画像）：惑星があって、部屋が見えている間（上の壁の右）。留守のあいだを進めている間は出さない
  if (v.planet && v.planet.forming == null && !v.planet.shatter && cam.z === 1 && !job) want.push(['share', 0, 1]);
  dock.update(want);
}

// ---- 見る位置（カメラ）：はじめて降りるまでは窓の外いっぱいに寄る。はじめて降りたとき、すっと引いて部屋が現れる ----
// 「ずっと船の中から見ていた」と気づく演出（01 の最初の5分）。寄った大きさは整数倍にして、ドットをにじませない
const REVEAL_MS = 3400;
let revealAt = 0, descendAt = 0;
const DESCEND_MS = 1800; // 降りる時に景色が上がってくる長さ
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
function camera(now) {
  const p = revealed ? (revealAt ? Math.min(1, (now - revealAt) / REVEAL_MS) : 1) : 0;
  if (p >= 1) return { z: 1, tx: 0, ty: 0 };
  // 窓の高さが画面いっぱい（窓わくが見えない）になる、いちばん小さい整数倍
  const zin = Math.ceil((cv.height / L.win.h) * 1.04) / L.scale;
  const z = Math.max(1, zin + (1 - zin) * ease(p));
  const wx = L.ox + (L.win.x0 + L.win.w / 2) * L.scale, wy = L.oy + (L.win.y0 + L.win.h / 2) * L.scale;
  const k = ease(p); // 寄っている間は窓のまんなかを画面のまんなかに。引くにつれて、もとの場所へ
  const cx = cv.width / 2 + (wx - cv.width / 2) * k, cy = cv.height / 2 + (wy - cv.height / 2) * k;
  return { z, tx: Math.round(cx - wx * z), ty: Math.round(cy - wy * z) };
}
let cam = { z: 1, tx: 0, ty: 0 };

// 宇宙では、画面のどこをさわっても星屑を集められる（さわった所から光が窓の中へ集まる）
// デバッグ：画面のいちばん上（上の壁）を2秒半のうちに5回さわると開く
let wallTaps = [];
// 生き物のホログラム（12/9）：窓の生き物をタップ → 左下に名前と生態。ほかの所をタップ・14秒たつ・その系統がいなくなると消える
const holo = makeHolo($('holo'));
let holoUntil = 0;
// コロニーのAI（12/9 夜・src/view/assistant.js）：おかえり・つながり・時代のかわり目・年表（床の投影機 #proj をタップ）
const ai = makeAssistant(holo);
let welcomeFrom = null; // 留守の前の様子（早回しが終わったら おかえり）
$('proj').addEventListener('click', () => { if (holo.mode === 'log') holo.hide(); else { focus.lid = focus.wid = null; ai.timeline(view(s)); } });
let winShift = [0, 0]; // 景色のずれ（地ゆれ・降りる途中・scene.js の info.shake と info.lift）
function tapWindow(bx, by) {
  const vv = view(s), ids = new Set(vv.lineages.map((o) => o.id)); // いない系統（早回しで消えかけ・ほろびた最後の1体）は とばして、近くの いる子を
  const hit = bx >= 0 && by >= 0 && bx < L.win.w && by < L.win.h && !windowBooting() ? pickCreature(bx, by, (lid) => ids.has(lid)) : null; // 窓がうすく暗い間（絵づくり）は、前のこまの生き物を拾わない
  const v = hit && vv, l = v && v.lineages.find((o) => o.id === hit.lid);
  if (!l) { focus.lid = focus.wid = null; if (holo.mode === 'info') holo.hide(); return; }
  focus.lid = hit.lid; focus.wid = hit.wid; holoUntil = performance.now() + 14000;
  holo.show(creatureInfo(l, v), l.id);
}
function holoTick(v, now) {
  if (!holo.key) return;
  if (mode !== 'window' || now > holoUntil || !v.lineages.some((o) => o.id === holo.key)) { focus.lid = focus.wid = null; holo.hide(); }
}
cv.addEventListener('pointerdown', (e) => {
  if (e.clientY < innerHeight * 0.1) {
    wallTaps = wallTaps.filter((t) => e.timeStamp - t < 2500); wallTaps.push(e.timeStamp);
    if (wallTaps.length >= 5) { wallTaps = []; openDebug(); }
  }
  const dpr = devicePixelRatio || 1, [CX, CY] = center();
  const px = (e.clientX * dpr - cam.tx) / cam.z, py = (e.clientY * dpr - cam.ty) / cam.z; // カメラをもどして部屋の座標に
  const bx = (px - L.ox) / L.scale - L.win.x0, by = (py - L.oy) / L.scale - L.win.y0;
  if (holo.mode === 'log') { holo.hide(); return; } // 年表は ほかをさわると閉じる
  if (mode === 'window' && s.planet) { tapWindow(bx - winShift[0], by - winShift[1]); return; } // ゆれ・降りる途中は、景色のずれをもどして
  act(s, 'gather');
  const r = makeRng('tap', s.totalGathered, s.queue.length);
  const a = Math.atan2(by - CY, bx - CX), d = Math.hypot(bx - CX, by - CY);
  for (let i = 0; i < 5; i++) parts.push({ a: a + r.range(-0.25, 0.25), d: Math.max(20, d + r.range(-6, 6)), t: 0 });
});

// ---- 写す（シェア画像・src/view/share.js）：画像をすぐ大きく見せる（長押しで保存）。端末に共有があれば「送る」も出す ----
// 共有は「送る」を押したその場で呼ぶ（Safari は押した直後でないと共有を開けないため）
// 「送る」を出す順（【ios】12/8）：1 App Store のアプリの包み window.APP_SHARE_IMAGE(dataURL, text)
// → 2 Web の navigator.canShare({ files }) → 3 どちらもなければ出さない。アプリでは navigator.share は使わない
const SHARE_TEXT = '星屑から、宇宙へ。'; // ひとこと（お店のリンクはアプリが後ろに足す）
const appShare = () => typeof window.APP_SHARE_IMAGE === 'function';
let shareFile = null, shareURL = '';
async function shareNow() {
  const v = view(s);
  if (!v.planet) return;
  const fl = $('flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); // 写した手ごたえ（白い光）
  try { await document.fonts.load('40px "Stick Hoshi"', '星'); } catch { /* 文字はほかのフォントで */ }
  const rect = { x: L.ox + L.win.x0 * L.scale, y: L.oy + L.win.y0 * L.scale, w: L.win.w * L.scale, h: L.win.h * L.scale };
  const card = makeShareCard(cv, rect, v, s.seed);
  const box = $('shot'), send = $('send');
  shareURL = card.toDataURL('image/png');
  box.querySelector('img').src = shareURL;
  box.classList.add('on');
  shareFile = null; send.hidden = true;
  if (appShare()) { send.hidden = false; return; }
  card.toBlob((b) => {
    if (!b) return;
    shareFile = new File([b], 'hoshikuzu.png', { type: 'image/png' });
    try { send.hidden = !(navigator.canShare && navigator.canShare({ files: [shareFile] })); } catch { send.hidden = true; }
  }, 'image/png');
}
$('shot').addEventListener('click', () => $('shot').classList.remove('on'));
$('send').addEventListener('click', (e) => {
  e.stopPropagation();
  if (appShare()) {
    try { if (shareURL) window.APP_SHARE_IMAGE(shareURL, SHARE_TEXT); } catch { /* できない */ }
    return;
  }
  try { if (shareFile) navigator.share({ files: [shareFile] }).catch(() => { /* やめた・できない */ }); } catch { /* できない */ }
});
drawIcon($('send').querySelector('canvas'), 'send');

// ---- できごとの知らせ（歴史に残るものを、絵だけの札で）----
const toast = makeToast($('toast'));
// history は 80 件で長さが止まる（町のある星）ので、最後に見たできごとで新しい物を見分ける（assistant.js の histMark・freshSince）
let seenHistory = histMark(s.history);
function news(v) {
  const fresh = freshSince(v.history, seenHistory);
  seenHistory = histMark(v.history);
  for (const ev of fresh.slice(-2)) { const icon = eventIcon(ev); if (icon) toast(icon); }
}

// ---- 窓の外の宇宙（src/view/space.js）----
let sp = null, formAt = 0;
// スパイスの動きの長さ（ms）。この間は60こまで描く
const SPICE_MS = { comet: 1800, impact: 3400, tilt: 2000, volcano: 3200 };
// 連打したら押した数だけ飛んでくる。ただし同じボタンは1秒に1回まで（画面がにぎやかになりすぎないように）
const SPICE_COOL = 1000, hits = { comet: [], impact: [], tilt: [], volcano: [] };
let hitNo = 0;
function spiceRun(k) {
  const last = hits[k][hits[k].length - 1];
  if (last && Date.now() - last.t < SPICE_COOL) return;
  const moon = s.planet ? (s.planet.moons || []).length : 0; // 衝突でできる月の番号
  if (!act(s, k)) return;
  hits[k].push({ t: Date.now(), n: hitNo++, moon });
  pressed[k] = Date.now();
}
const spiceAges = () => {
  const now = Date.now(), out = {};
  for (const k of Object.keys(hits)) {
    hits[k] = hits[k].filter((h) => now - h.t < SPICE_MS[k]);
    if (hits[k].length) out[k] = hits[k].map((h) => ({ age: now - h.t, n: h.n, moon: h.moon }));
  }
  return out;
};
const spiceBusy = () => Object.values(hits).some((a) => a.length);
// 衝突と火山のあとは、少しのあいだ割れ目が太く光る
const flare = () => Math.max(0, ...['impact', 'volcano'].map((k) => (pressed[k] ? 0.3 * (1 - (Date.now() - pressed[k] - 900) / 2200) * (Date.now() - pressed[k] > 900) : 0)));
// 軸の傾きは、押したら少しずつ回して見せる（度）
let tiltShown = null;
function shownTilt(v, dt) {
  const target = v.planet?.tilt;
  if (target == null) { tiltShown = null; return null; }
  if (tiltShown == null) tiltShown = target;
  tiltShown += (target - tiltShown) * Math.min(1, dt * 2.2);
  if (Math.abs(target - tiltShown) < 0.05) tiltShown = target;
  return tiltShown;
}
function spaceState(v) {
  const grow = v.planet ? (formAt ? Math.min(1, (performance.now() - formAt) / 2500) : 1) : 0;
  return {
    parts, grow, collectors: v.collectors, calm: !!job, /* 早回しの間は くだけた星の とび散りを出さない */ key: v.planet ? `${s.seed}:${v.planet.name}` : '',
    civLights: v.civs.filter((c) => c.state === 'alive').length,
    cityEnergy: (v.civs.filter((c) => c.state === 'alive').sort((a, b) => b.buildings - a.buildings)[0] || {}).energy || null, // 町あかりの色（いちばん大きな町のエネルギーの道）
    // 生まれたての熱：生まれかけは冷えるにつれて消える（ルール版3の星は、できあがった時にもう冷えている）
    heat: !v.planet ? 0 : v.planet.forming != null ? Math.min(1, Math.max(0, 1 - v.planet.forming * 1.1) + flare()) : v.planet.born3 ? 0 : Math.max(0, 1 - v.planet.age / 60),
    spice: spiceAges(), tilt: tiltShown, moons: v.planet ? v.planet.moons : [], rugged: v.planet ? v.planet.rugged : 0,
    sunK: v.planet ? 1 : 0.55 + 0.45 * Math.min(1, v.totalGathered / 150),
  };
}
// くだける星の間（窓）：宇宙の背景と いまの星の絵を1こま 2.5ms ずつ前もって作る（宇宙へ移るこまが 150ms になっていた・12/9 夜）
let prep = null, wasSpace = null, roomStage = 0;
let warmLeft = 0, warmBuf = null;
function prepSpace(v, t) {
  if (mode !== 'window' || !v.planet?.shatter) { prep = null; return; }
  const key = `${s.seed}:${v.planet.name}`;
  if (spaceReady(sp, L.win.w, L.win.h, s.seed, key)) {
    if (warmLeft > 0) { // できたあと2こま：見えない所で宇宙を1回ずつ描いて、はじめのこまを軽く（画面と同じ形の入れ物に・光は このあと消える層に）
      warmLeft--;
      if (!warmBuf || warmBuf.W !== L.win.w || warmBuf.H !== L.win.h) warmBuf = makeBuffer(L.win.w, L.win.h);
      const st = { ...spaceState(v), calm: true }, inf = drawSpaceScene(warmBuf, sp, v, t, st); st.lite = lite;
      if (!warmLeft) drawSpaceGlow(fx.ctx, sp, inf, t, st);
    }
    return;
  }
  if (!prep) prep = prepSpaceSteps(L.win.w, L.win.h, s.seed, key, v.planet, spaceState(v));
  const t0 = performance.now(); let r = null;
  while (performance.now() - t0 < 2.5) { r = prep.next(); if (r.done) { sp = r.value; prep = null; warmLeft = 2; break; } }
}
function drawSpace(v, t, st) {
  if (!v.planet && firstPick) v.firstPick = firstPick; // 円盤の色は押したすぐあとから
  if (!sp || sp.w !== L.win.w || sp.h !== L.win.h || sp.seed !== s.seed) sp = makeSpace(L.win.w, L.win.h, s.seed);
  return drawSpaceScene(scene, sp, v, t, st);
}

// 部屋のなめらかな光：屋内灯のにじみ（lamp の強さ）と、窓から入る外の光（窓のまわり・床の日だまりと月あかり）
function roomGlow(RL) {
  const g = glow.ctx, k = L.scale / 2;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, glow.w, glow.h);
  g.setTransform(k, 0, 0, k, L.ox / 2, L.oy / 2);
  if (RL.lamp > 0.01) { g.globalAlpha = RL.lamp; drawRoomGlow(g, L); g.globalAlpha = 1; }
  drawRoomDay(g, L, RL);
}

// ---- くり返し：シミュレーションは固定の tick、描画は毎こま ----
let acc = 0, prev = performance.now();
// 重い端末では自動で1段かるく（光の筋・光の粒・光る物のにじみをへらす）。描いたこまの間の平均が 45ms をこえて3秒つづいたら
let ema = 0.033, lite = false, slowFor = 0;
// 電池と熱：静かな時は1秒に30こま、動きのある時（さわった光・引いて部屋が現れる・惑星が生まれる）だけ60こま。
// シェア画像を見ている間と横持ちの間は、うしろの窓を1秒に2こまだけ（時間は進める）
const turnMq = matchMedia('(orientation: landscape) and (max-height: 520px)');
let lastDraw = -1e9;
const perf = { t0: 0, raf: 0, drawn: 0, work: 0, max: 0, slow: null, out: { raf: 0, drawn: 0, work: 0, max: 0, slow: null } };
const seg = { t: 0, p: {} }; // いちばん重いこまの内訳（デバッグの重さ）：sim しくみ・win 窓の絵・room 部屋・cv 画面へ重ねる・glow 光・ui ボタン
const mark = (k) => { const n = performance.now(); seg.p[k] = Math.round((n - seg.t) * 10) / 10; seg.t = n; };
function frame(now) {
  requestAnimationFrame(frame);
  perf.raf++;
  if (now - perf.t0 >= 1000) { perf.out = { raf: perf.raf, drawn: perf.drawn, work: perf.drawn ? perf.work / perf.drawn : 0, max: perf.max, slow: perf.slow }; perf.slow = null; Object.assign(perf, { t0: now, raf: 0, drawn: 0, work: 0, max: 0 }); }
  const hidden = $('shot').classList.contains('on') || turnMq.matches;
  const busy = dbg.fps60 || !!job || windowBooting() || descendAt && now - descendAt < DESCEND_MS + 100 || parts.length || (revealAt && now - revealAt < REVEAL_MS + 200) || (formAt && now - formAt < 2700) || spiceBusy() || (tiltShown != null && s.planet && tiltShown !== s.planet.tilt);
  // 120Hz などの画面でも「動きのある時」は60まで（12/8 Android 120Hz で121こま描いていた）。
  // 次に描く時刻を lastDraw + gap で刻むので、90Hz の画面でも平均60になる
  const gap = hidden ? 500 : busy ? 1000 / 60 : 1000 / 30;
  const due = lastDraw + gap;
  if (now < due - 3) return;
  lastDraw = now - due < gap ? due : now;
  const w0 = performance.now(); seg.t = w0; seg.p = {};
  const dt = Math.min(0.25, (now - prev) / 1000); prev = now;
  if (!hidden) { ema += (dt - ema) * 0.08; slowFor = ema > 0.045 ? slowFor + dt : 0; if (slowFor > 3) lite = true; }
  const young = s.planet && s.planet.cooled !== false && s.tick - s.planet.formedAt < 600; // 生まれたての星は5倍速（最初の5分で命まで）。生まれかけ（約2分）はふつうの速さ
  acc += dt * (young ? 5 : 1);
  let n = 0;
  const catching = !!job; // このこまは早回し（終わったこまも＝最後のひと進みで ほろびた系統を「最後の1体」にしない）
  if (job) { // 留守のあいだを、1こま 8ms まで少しずつ（窓の外が早回しで変わっていく）
    const t0 = performance.now();
    while (job && performance.now() - t0 < 8) if (advance(s, job, 6)) job = null;
    acc = 0;
    if (!job && welcomeFrom) { const w = welcomeFrom; welcomeFrom = null; const vv = view(s); if (w.away >= 5 * 60e3 && ((mode === 'window' && s.planet) || (vv.cycle || 0) > (w.snap.cycle || 0))) ai.welcome(w.snap, vv, w.away); }
  }
  while (acc >= 1 && n < 50) { step(s); acc -= 1; n++; }
  for (const p of parts) p.t += dt * 1.8;
  while (parts.length && parts[0].t >= 1) parts.shift();
  const v = view(s), t = now / 1000;
  // くだける星：景色が下へ流れきったら宇宙へ。星がなくなったら宇宙（セーブの mode もそろえる・開いた時と早回しのあとも）
  if (syncMode(mode, v) !== mode) { mode = 'space'; descendAt = 0; setTimeout(save, 60); } // セーブは重いこまと分ける
  mark('sim');
  shownTilt(v, dt);
  prepSpace(v, t); // 傾きがそろってから（宇宙の絵の材料は傾きで変わる）
  if (v.planet) firstPick = null;
  const inSpace = !(mode === 'window' && v.planet), st = inSpace ? spaceState(v) : null;
  const info = inSpace ? drawSpace(v, t, st) : drawWindow(scene, v, t, s.seed, { phase: debugTime, season: debugSeason, year: debugYear, fx: pressed, lite, fast: catching, descend: descendAt ? Math.min(1, (now - descendAt) / DESCEND_MS) : 1 });
  mark('win');
  // 重ねる：部屋のうしろ（外の光の色）→ 窓の外 → 窓わく・つる（同じ色）→ 屋内灯（ドット絵は低い解像度で重ねてから整数倍）→ 光を足す → まわりを暗く
  scene.ctx.putImageData(scene.img, 0, 0);
  const RL = roomLight(info, inSpace); // 窓⇔宇宙が かわった時は、部屋の色は次のこま・光はその次のこま（重い物を1こまに重ねない）
  if (wasSpace !== null && inSpace !== wasSpace) roomStage = 2; wasSpace = inSpace;
  if (RL.tint !== tintKey && roomStage !== 2) { tintKey = RL.tint; const f = litFront.ctx; f.clearRect(0, 0, L.W, L.H); f.drawImage(front.c, 0, 0); f.globalCompositeOperation = 'source-atop'; tintRoom(f, L.W, L.H, RL); f.globalCompositeOperation = 'source-over'; }
  if (RL.key !== glowKey && roomStage === 0) { glowKey = RL.key; roomGlow(RL); }
  if (roomStage) roomStage--;
  const p = pix.ctx;
  p.drawImage(back.c, 0, 0); tintRoom(p, L.W, L.H, RL); p.drawImage(scene.c, L.win.x0, L.win.y0); p.drawImage(litFront.c, 0, 0);
  if (RL.lamp > 0.01) { p.globalAlpha = RL.lamp; p.drawImage(lamp.c, 0, 0); p.globalAlpha = 1; }
  winShift = inSpace ? [0, 0] : [info.shake || 0, info.lift || 0];
  info.lamp = RL.lamp;
  mark('room');
  cam = camera(now);
  if (cam.z !== 1) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#04050b'; ctx.fillRect(0, 0, cv.width, cv.height); }
  ctx.setTransform(cam.z, 0, 0, cam.z, cam.tx, cam.ty);
  ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pix.c, L.ox, L.oy, L.W * L.scale, L.H * L.scale);
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glow.c, 0, 0, cv.width, cv.height);
  mark('cv');
  { // 窓の中のなめらかな光（宇宙：太陽のにじみ・光の筋・空気の輪／地上：もや・夕焼け・光の筋・霧・光る物）
    const k = L.scale / 2;
    fx.ctx.setTransform(1, 0, 0, 1, 0, 0); fx.ctx.clearRect(0, 0, fx.w, fx.h);
    fx.ctx.setTransform(k, 0, 0, k, 0, 0);
    info.lite = lite; if (st) st.lite = lite;
    if (inSpace) drawSpaceGlow(fx.ctx, sp, info, t, st); else drawWindowGlow(fx.ctx, info);
    ctx.drawImage(fx.c, L.ox + L.win.x0 * L.scale, L.oy + L.win.y0 * L.scale, fx.w * 2, fx.h * 2);
  }
  mark('glow');
  ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(shade.c, 0, 0, cv.width, cv.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  buttons(v); news(v); holoTick(v, now); ai.tick(v, !!job || (mode !== 'window' && !(v.cycle > 0 || v.planet?.shatter || v.wreck)), mode === 'window' && !!v.planet); // 宇宙では くだけた星と生まれかわりの話だけ
  $('proj').classList.toggle('on', mode === 'window' && !!v.planet && cam.z === 1);
  mark('ui');
  const w = performance.now() - w0; perf.drawn++; perf.work += w; if (w > perf.max) { perf.max = w; perf.slow = { ...seg.p }; }
}

// 起動：保存した景色を先に出し、留守のあいだの時間はそのあとで進める（上限あり・時計の逆行は無視）
requestAnimationFrame((now) => { prev = now; frame(now); setTimeout(resume, 50); });
setInterval(save, 15000); // 15秒ごと（12/9：セーブは 150〜300KB で、書くたびに小さな山。ほかのアプリへ行く時・閉じる時にも書く）
addEventListener('pagehide', () => { if (!document.hidden) save(); });
// ほかのアプリへ行って戻ったときも、留守のあいだを進める（開きなおさなくても世界が変わっている）
// 長い留守はまとめて近似（src/sim/world.js の catchUpPlan・およそ1日まで）。進めるのは frame の中で少しずつ
function resume() {
  if (job) return;
  const away = Date.now() - last;
  if (away > 1500) { const snap = snapOf(view(s)); job = beginCatchUp(s, away, 1000); if (!jobTicksLeft(job)) job = null; if (job || away >= 5 * 60e3) welcomeFrom = { snap, away }; }
  last = Date.now() - jobTicksLeft(job) * 1000; persist(); prev = performance.now();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { last = Date.now() - jobTicksLeft(job) * 1000; persist(); } else resume(); });
addEventListener('pageshow', (e) => { if (e.persisted) resume(); });

// ---- デバッグ（src/debug/panel.js は開いた時にはじめて読む＝ふだんの起動は重くならない）----
// 場面へジャンプしたあとは、セーブしない（もとのセーブにもどるときは読みなおす）
const debugApi = {
  get s() { return s; },
  get mode() { return mode; },
  view: () => view(s),
  get inScene() { return dbg.scene; },
  get fps60() { return dbg.fps60; },
  set fps60(on) { dbg.fps60 = on; },
  perf: () => ({ ...perf.out, lite, dpr: devicePixelRatio || 1, cv: [cv.width, cv.height], low: [L.W, L.H, L.scale], job: Boolean(job) }),
  jumpTo(next, sc) {
    dbg.scene = true;
    s = next; mode = sc.mode; revealed = sc.revealed ?? true; revealAt = 0; job = null; formAt = 0; sp = null; tiltShown = null;
    firstPick = s.firstPick || null; seenHistory = histMark(s.history); parts.length = 0;
    debugTime = sc.time; debugSeason = sc.season; debugYear = sc.year; setLifeDebug(sc.life, sc); setContractDebug(sc); sky.set(!!sc.sky, sc.sky ? Infinity : 0); // 場面の tilt・ecc・peri・lat（しくみの値がまだ無い所の確かめ用）
    for (const k of Object.keys(pressed)) delete pressed[k]; for (const k of Object.keys(hits)) hits[k] = []; // 前の場面の手ごたえを消す（12/9 夕：上の行のコメントの中に入っていて動いていなかった）
    if (sc.wx) pressed[sc.wx] = Date.now() - 1500;
    last = Date.now() - (sc.away || 0); prev = performance.now();
    if (sc.away) resume();
  },
};
function openDebug() {
  if (dbg.panel) { dbg.panel.toggle(); return; }
  import('../src/debug/panel.js').then((m) => { dbg.panel = m.makePanel(debugApi); }).catch(() => { /* 読めない時は何もしない */ });
}
