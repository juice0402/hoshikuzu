// 最初の5分（05 の Phase C）と観測の窓（Phase D の入口）
// 暗い宇宙 → 集める → 引力（自動で集まる）→ 材料をえらぶ → 生まれかけ（スパイス）→ 惑星の誕生 → 降りる → 窓から観測（温める・冷やす・雨）
// 説明の画面は出さない。数字も出さない（年数・星屑の数・かかる量）。ボタンは絵＋短いことば（src/view/ui.js）
// セーブのキーは hoshikuzu.v1（前の形 {dust, auto} から移しかえる）
import { makeRng } from './core/rng.js';
import { createUniverse, act, step, view, canAct, spiceOpen, beginCatchUp, advance, jobTicksLeft } from './sim/world.js';
import { usableUniverse } from './sim/save-check.js';
import { makeBuffer, clear, clearT } from './view/pixels.js';
import { makeSpace, drawSpaceScene, drawSpaceGlow, prepSpaceSteps, spaceReady } from './view/space.js';
import { drawWindow, drawWindowGlow, windowBooting, windowSettling, windowThings } from './view/scene.js';
import { roomLayout, dockPitch, ROOM, drawRoomBack, drawRoomFront, drawRoomGlow, drawRoomShade, potLeafBox, drawPotLeaves } from './view/room.js';
import { LAND, landFx, makeNoise, drawLandWindow, drawLeafSway } from './view/landing.js';
import { makeGuide, GUIDE_DONE } from './view/guide.js';
import { roomLight, tintRoom, drawRoomLamp, drawRoomDay } from './view/room-light.js';
import { makeDock, makeToast, eventIcon, gatherStepOf } from './view/ui.js';
import { drawIcon } from './view/icons.js';
import { makeShareCard } from './view/share.js';
import { pickCreature, focus, castNow, ghostOf, showcaseCreature } from './view/land/things.js';
import { creatureInfo } from './view/creature-info.js';
import { makeHolo } from './view/holo.js';
import { setLifeDebug, setContractDebug, eraOf, costsOf } from './view/land/life.js';
import { makeAssistant, snapOf, histMark, freshSince, windowLook, makeBag } from './view/assistant.js';
import { WAIT_SAY } from './view/talk-lines.js';
import { windowButtons, makeMenu, syncMode, GROUPS } from './view/buttons.js';
import { makeSound, safeStore } from './audio/sound.js';
import { makeAchieve } from './view/achieve.js';
import { makeVolume } from './view/volume.js';
import { COEF } from './sim/params.js';
import { isPublicPlace } from './core/where.js';

const SAVE_KEY = 'hoshikuzu.v1';
// 見た目の確かめ用：?time=0.3 で地上の時間帯を止める（0 日の出・0.33 昼・0.66 日の入り・0.83 夜）
const QS = new URLSearchParams(location.search);
let debugTime = QS.get('time') == null ? undefined : Number(QS.get('time'));
// 確かめ用：?season=0〜3（1年の 0 春のはじめ・0.25 夏至・0.5 秋のはじめ・0.75 冬至）か ?year=0〜1 で季節を止める・?tilt= ?ecc= ?peri= ?lat= で星と窓の季節の形を仮に・?life=sleep,herd などで窓の生き物のくらし
const qn = (k) => (QS.get(k) == null ? undefined : Number(QS.get(k)));
let debugSeason = qn('season'), debugYear = qn('year');
setLifeDebug(QS.get('life'), { tilt: QS.get('tilt'), ecc: QS.get('ecc'), peri: QS.get('peri'), lat: QS.get('lat') });
// ルール版9 の確かめ用：?era=planet|life|civ（時代）・?under=1|deep（海の底のコロニー）・?marks=nurture,spread（効き目のしるし）・?sky=1（空を開いておく）・?acts=1（まだしくみに無い操作のボタンも仮に）
setContractDebug({ era: QS.get('era'), under: QS.get('under'), marks: QS.get('marks'), acts: QS.get('acts'), crisis: QS.get('crisis'), stage: QS.get('stage'), cp: QS.get('cp'), avert: QS.get('avert'), moves: QS.get('moves'), only: QS.get('only') });
// デバッグ（上の壁を5回さわると開く・src/debug/panel.js）。scene：場面へジャンプした（セーブしない）・fps60：いつも60こま
const dbg = { scene: false, fps60: false, panel: null };
let shotMode = false; // 12/15 App Store のスクショの場面の中（下の shotFromHash）
const SHOT_FX = { calm: true }; // スクショの場面は晴れ（天気は時計で変わるので、撮るたびに同じ絵にする）
// ボタンを押した時刻（窓の外がすぐ反応する：雨・雪と霜・強い日ざし）。?wx=rain なども確かめ用
const pressed = {};
let wxWait = QS.get('wx'), winReady = false; // 12/12：?wx は窓ができてから押す（重い時に くもりの間に手ごたえが終わっていた）。できたら html の data-ready（tools/shot.mjs が待つ）
const cv = document.getElementById('sky'), ctx = cv.getContext('2d', { alpha: false }); // 画面ぜんぶをおおうので不透明（重ねる手間がへる）
const $ = (id) => document.getElementById(id);
// 12/12 音（src/audio/）：BGM は光の和音（ほぼ環境音）・効果音はコード。はじめてさわった時に鳴りはじめる・音量は上の壁の左（src/view/volume.js）
const sound = makeSound();
for (const evn of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(evn, () => sound.unlock(), { capture: true, passive: true });
makeVolume($('snd'), $('vol'), sound);
let wasForming = null, fogged = false; // 星ができあがった時・窓がくもった時の音

// ---- セーブ・ロード ----
// last ＝ しくみの時間がどこまで進んでいるか（見えている間だけ「いま」に合わせる。隠れている間に進めない）
// revealed ＝ もう部屋を見せたか（はじめて降りるまでは、窓の外いっぱいに寄って見せる）
let s, mode = 'space', last = Date.now(), revealed = false, job = null, guideStep = 0; // guideStep：はじめて降りた時の案内（guide.js）の何番めまで // job：留守のあいだを進めているとちゅう
function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { raw = null; }
  if (raw && raw.universe && raw.universe.schemaVersion === 1) {
    if (usableUniverse(raw.universe)) {
      s = raw.universe; mode = raw.mode || 'space'; last = Number.isFinite(raw.last) ? raw.last : Date.now();
      revealed = raw.revealed ?? Boolean(s.planet); // 前の版のセーブで惑星があれば、もう部屋を知っている
      guideStep = Number.isInteger(raw.guide) ? raw.guide : revealed ? GUIDE_DONE : 0; // 前の版で もう降りた人には 案内を出さない
      return;
    }
    // 12/14（Codex の報告 art-irai#843 の 2）：形のこわれたセーブは 別のキーにとっておいて、新しい宇宙から（起動のたびに止まらないように）
    try { localStorage.setItem(`${SAVE_KEY}.broken`, localStorage.getItem(SAVE_KEY)); } catch { /* とっておけなくても遊びは止めない */ }
  }
  s = createUniverse(`u${Date.now().toString(36)}`);
  if (raw && typeof raw.dust === 'number') { // 前の形からの移しかえ
    s.stardust = Math.floor(raw.dust); s.totalGathered = Math.floor(raw.dust); s.collectors = raw.auto > 0 ? 1 : 0;
    last = raw.last || Date.now();
  }
}
function persist() {
  if (dbg.scene) return; // デバッグで場面へジャンプした間は、もとのセーブを守る
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, universe: s, mode, last, revealed, guide: guideStep })); } catch { /* 容量がいっぱいでも遊びは止めない */ }
}
function save() { if (!document.hidden) last = Date.now() - jobTicksLeft(job) * 1000; persist(); }
load();

// ---- コロニーの部屋の割りつけ（上の壁・窓・下の壁・つやのある床）と、動かない層 ----
// ドット絵の層は低い解像度で整数倍（にじませない）。光の層は半分の解像度でなめらか（room.js）
let dockRows = 6;
let L, pix, back, front, scene, glow, shade, shadeLo, fx, lamp, litFront, tintKey = null, glowKey = null;
let leafBox = null, leafBg = null, leafSpr = null, landNoise = null; // 12/15 降り立つ（landing.js）：鉢植えの葉を ゆらす下じきと葉の絵・窓の砂あらし
const canvasOf = (w, h) => { const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); const x = c.getContext('2d'); if (!x) throw new Error('canvas'); return { c, ctx: x, w, h }; };
// 12/15 codex-irai #4 の 4：同じ大きさの知らせでは 作りなおさない（1回 約10MB）・作れなかった時（端末の canvas のメモリがいっぱい）は 前の絵のまま続ける（次の知らせで またためす）
let sizeKey = '';
function resize() {
  const dpr = devicePixelRatio || 1, safe = getComputedStyle($('safe'));
  const sT = parseFloat(safe.paddingTop) || 0, sB = parseFloat(safe.paddingBottom) || 0, key = `${innerWidth}x${innerHeight}@${dpr}|${sT}|${sB}`;
  if (key === sizeKey) return;
  const keep = { L, pix, back, front, leafBox, leafBg, leafSpr, landNoise, lamp, litFront, scene, fx, glow, shade, shadeLo, w: cv.width, h: cv.height };
  try { build(dpr, sT, sB); sizeKey = key; } catch (err) {
    if (!keep.L) { // 12/15 codex-irai #6 の 3：はじめから作れない時は こまかさを下げて もう一度（2 → 1）。それでも だめなら ことばを出して止まる
      for (const d of [2, 1]) if (d < dpr) { try { build(d, sT, sB); sizeKey = key; return; } catch { /* 次へ */ } }
      document.body.insertAdjacentHTML('beforeend', '<p style="position:fixed;inset:40% 0 auto;margin:0;text-align:center;color:#eef0ff;font:16px/1.8 system-ui">がめんを つくれなかったよ<br>ほかの アプリを とじて もういちど ひらいてね</p>');
      throw err;
    }
    ({ L, pix, back, front, leafBox, leafBg, leafSpr, landNoise, lamp, litFront, scene, fx, glow, shade, shadeLo } = keep);
    cv.width = keep.w; cv.height = keep.h; tintKey = glowKey = null; sizeKey = '';
  }
}
function build(dpr, sT, sB) {
  L = roomLayout({ cssW: innerWidth, cssH: innerHeight, dpr, safeTop: sT, safeBottom: sB });
  cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  pix = canvasOf(L.W, L.H);
  back = makeBuffer(L.W, L.H); clear(back, ROOM.wall); drawRoomBack(back, L); back.ctx.putImageData(back.img, 0, 0);
  front = makeBuffer(L.W, L.H); clearT(front); drawRoomFront(front, L); front.ctx.putImageData(front.img, 0, 0);
  { // 12/15 降り立つ：葉のない部屋から 葉の四角を切りぬいた下じき・葉だけの絵・窓の大きさの砂あらし
    leafBox = potLeafBox(L);
    const nb = makeBuffer(L.W, L.H); clear(nb, ROOM.wall); drawRoomBack(nb, L, { noLeaves: true }); nb.ctx.putImageData(nb.img, 0, 0);
    leafBg = canvasOf(leafBox.w, leafBox.h); leafBg.ctx.drawImage(nb.c, leafBox.x0, leafBox.y0, leafBox.w, leafBox.h, 0, 0, leafBox.w, leafBox.h);
    leafSpr = makeBuffer(leafBox.w, leafBox.h); clearT(leafSpr); drawPotLeaves(leafSpr, leafBox.x - leafBox.x0, leafBox.y - leafBox.y0); leafSpr.ctx.putImageData(leafSpr.img, 0, 0);
    landNoise = makeNoise(canvasOf, L.win.w, L.win.h);
  }
  lamp = makeBuffer(L.W, L.H); clearT(lamp); drawRoomLamp(lamp, L); lamp.ctx.putImageData(lamp.img, 0, 0); // 屋内灯（外の明るさで重ねる強さを変える）
  litFront = canvasOf(L.W, L.H); tintKey = glowKey = null;
  scene = makeBuffer(L.win.w, L.win.h);
  fx = canvasOf(Math.ceil((L.win.w * L.scale) / 2), Math.ceil((L.win.h * L.scale) / 2)); // 窓の中のなめらかな光（半分の解像度）
  const gw = Math.ceil(cv.width / 2), gh = Math.ceil(cv.height / 2), k = L.scale / 2;
  glow = canvasOf(gw, gh); // 部屋のなめらかな光（屋内灯・外から入る光）は、明かりが変わった時に roomGlow で描く
  shade = canvasOf(gw, gh); shade.ctx.setTransform(k, 0, 0, k, L.ox / 2, L.oy / 2); drawRoomShade(shade.ctx, L);
  shadeLo = canvasOf(L.W, L.H); drawRoomShade(shadeLo.ctx, L); // 12/12 軽く：まわりの影は 低い解像度の絵に先にかける（全画面の drawImage を1つへらす）。なめらかな光（glow・fx）には同じ影を destination-out で先に
  // ボタン（1行の文字と光の線）と知らせの大きさ・場所。ドット絵の1ピクセルは画面の点の整数倍（にじまない）
  const st = document.documentElement.style, ui = L.ui;
  for (const [k2, val] of [['--ip', ui.ip], ['--px', ui.px], ['--rowh', ui.rowh], ['--gap', ui.gap], ['--dock-r', ui.dockR], ['--dock-b', ui.dockB], ['--holo-b', ui.holoB], ['--proj-b', ui.projB], ['--corner-t', ui.cornerT], ['--toast-t', ui.toastT]]) st.setProperty(k2, `${val}px`);
  st.setProperty('--win-t', `${(L.oy + L.win.y0 * L.scale) / dpr}px`); // 窓の上のはし（年表の板）
  st.setProperty('--win-b', `${(L.oy + (L.win.y0 + L.win.h) * L.scale) / dpr}px`); // 窓の下のはし（生き物のホログラムが少しかかる）
  const winB = (L.oy + (L.win.y0 + L.win.h + 3) * L.scale) / dpr; // 窓わくの下のはしまで
  const pitch = dockPitch({ space: innerHeight - winB - ui.dockB, rowh: ui.rowh, gap: ui.gap }); // 12/14：行の間＝押せる高さ（room.js）
  st.setProperty('--pitch', `${pitch}px`);
  dockRows = Math.max(3, Math.floor((innerHeight - winB - ui.dockB + pitch - ui.rowh) / pitch)); // 窓の下に入るボタンの行の数（12/10）
}
addEventListener('resize', resize); resize();

// ---- ボタン（原則3つまで・右からすっと入る）----
const parts = [];
const center = () => (sp ? sp.center : [L.win.w >> 1, Math.round(L.win.h * 0.52)]); // 窓の中の宇宙のまんなか（星屑・惑星）
function burst(n) {
  const r = makeRng('burst', s.totalGathered, n);
  for (let i = 0; i < n; i++) parts.push({ a: r.range(0, Math.PI * 2), d: r.range(50, 85), t: 0 });
}
// 12/15（Codex の助言 U2・art-irai#849・しょーくんがえらんだ）：はじめの星屑（星ができる前）は 1/4・2/4・3/4（60回なら15・30・45回）で
//   雲が1回ふくらみ・集めるの線が1段ずつ強く光り・音が1段ずつ高く（ことば・数字・ボタンは足さない。見た目と音だけ・しくみは同じ）
const GSTEP_SE = ['gstep1', 'gstep2', 'gstep3'], GSTEP_MS = 900;
let gStep = -1, gStepAt = -1e9, lastGatherAt = -1e9; // -1：まだ見ていない（読みなおした時は光らせずに段だけ合わせる）
function gatherStep() {
  lastGatherAt = performance.now();
  const k = gatherStepOf(s.planet, s.totalGathered + s.queue.filter((q) => q.type === 'gather').length, COEF.formAt); // 押した分は次の tick で数に入る
  if (gStep < 0 || k <= gStep) { gStep = k; dock.glint('gather', k, false); return; }
  gStep = k; gStepAt = performance.now();
  burst(6 + 6 * k); dock.glint('gather', k, true); sound.se(GSTEP_SE[k - 1]);
}
const gatherSwell = () => { const p = 1 - (performance.now() - gStepAt) / GSTEP_MS; return p > 0 && gStep > 0 ? p * p * (0.4 + 0.2 * gStep) : 0; };
// 材料は2つえらぶ（1つめが主・2つめをまぜる）。1つめを押すと、ボタンが入れかわって円盤がその色にそまる
let firstPick = s.firstPick || null;
const pick = (choice) => {
  if (!act(s, 'pick', choice)) return;
  if (!firstPick && !s.firstPick) { firstPick = choice; burst(10); } else { firstPick = null; formAt = performance.now(); } // s.firstPick：1つめを押してすぐ読みなおした時も、次は2つめ（12/9 夕）
  save();
};
// 12/14（Codex の助言 U1・art-irai#843）：親のボタンを はじめて押した時だけ、光が中のボタンへ枝分かれ（親ごとに1回・キー hoshikuzu.taught）
let taught = [], teach = null;
try { taught = JSON.parse(localStorage.getItem('hoshikuzu.taught') || '[]'); if (!Array.isArray(taught)) taught = []; } catch { taught = []; }
const openGroup = (g) => {
  menu.toggle(g, performance.now());
  if (!taught.includes(g) && menu.openNow(performance.now()) === g) teach = { g, from: dock.slotOf(g) };
};
const ACTIONS = {
  gather: { label: '集める', icon: 'gather', run: () => { act(s, 'gather'); burst(8); gatherStep(); } },
  // 引力：はじめの1回は「引力を生む」、そのあとは「引力を強める」（12/8 しょーくん：引き寄せるより分かりやすく）
  gravity: { label: '引力を生む', icon: 'collector', run: () => act(s, 'collector') },
  collector: { label: '引力を強める', icon: 'collector', run: () => act(s, 'collector') },
  down: { label: '降りる', icon: 'down', run: () => { const now = performance.now(); mode = 'window'; if (!revealed) { revealed = true; revealAt = now; landAt(now + REVEAL_MS * LAND.first, 0.8); } else { descendAt = now; landAt(now + DESCEND_MS * 0.9, true); } save(); } }, // 2回めからは部屋の演出なしで、景色が下から すっと上がってくる
  rock: { label: '岩', icon: 'rock', kind: 'gold', run: () => pick('rock') },
  ice: { label: '氷', icon: 'ice', kind: 'gold', run: () => pick('ice') },
  mystic: { label: 'ふしぎな石', icon: 'mystic', kind: 'gold', run: () => pick('mystic') },
  rock2: { label: '岩', icon: 'rock', kind: 'gold', run: () => pick('rock') },
  ice2: { label: '氷', icon: 'ice', kind: 'gold', run: () => pick('ice') },
  mystic2: { label: 'ふしぎな石', icon: 'mystic', kind: 'gold', run: () => pick('mystic') },
  // 12/10 しょーくん（ルール版12）：親の階層。下の壁に 大気・生命・文明、押すと中の3つ＋もどる（src/view/buttons.js）
  atmos: { label: '大気', icon: 'sky', run: () => openGroup('atmos') },
  life: { label: '生命', icon: 'life', run: () => openGroup('life') },
  civ: { label: '文明', icon: 'civ', run: () => openGroup('civ') },
  close: { label: 'もどる', icon: 'ret', run: () => menu.set(null, performance.now()) },
  // 中のボタン：押した時刻で窓の中にすぐ手ごたえ（land/touch.js）・押すと開いている時間をのばす
  warm: { label: '温める', icon: 'warm', run: () => press('warm') },
  cool: { label: '冷やす', icon: 'cool', run: () => press('cool') },
  rain: { label: '雨', icon: 'rain', run: () => press('rain') },
  nurture: { label: '育む', icon: 'nurture', run: () => press('nurture') },
  mutate: { label: 'ゆらぎ', icon: 'mutate', run: () => press('mutate') },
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
function press(k) { if (job || settleAt) return; menu.touch(performance.now()); if (act(s, k)) pressed[k] = Date.now(); } // くもっている間（留守のあいだを進めている）は押せない
const menu = makeMenu(7000, QS.get('menu') || (QS.get('sky') === '1' ? 'atmos' : null)); // 親は さわらずに7秒で閉じる（src/view/buttons.js）・?sky=1 は前の場面の名前（大気を開く）
// 12/15 しょーくん「連打してたら、良くわからないまま降り立っちゃう」：集めるを押してから DOWN_CALM の間は 降りるを受けつけない（指を止めてから押す）
const DOWN_CALM = 700;
const dock = makeDock($('dock'), ACTIONS, (k) => { if (k === 'down' && performance.now() - lastGatherAt < DOWN_CALM) return; ACTIONS[k].run(); sound.press(k); guide.pressed(k); });
addEventListener('resize', () => dock.fit());
drawIcon($('turn').querySelector('canvas'), 'turn'); // 横持ちのときの「縦にしてね」の絵
// いまの場面で出すボタン：[key, 下からの行, たまり具合 0〜1]。たまり具合は星屑÷かかる量（数字では見せない）
// 行は画面のいちばん下（床）から上へつむ（3つより多くてもよい）
function buttons(v) {
  const costs = costsOf(v), charge = (k) => Math.min(1, v.stardust / (k === 'collector' ? v.collectorCost : costs[k]));
  const want = [];
  if (v.planet?.shatter) want.push(['gather', 0, 1]); // 星がくだけている間は、集めるだけ（しくみも集めるだけ）
  else if (mode === 'window' && v.planet) {
    want.push(...windowButtons(v, { era: eraOf(v), costs, can: (k) => canAct(s, k), charge, open: menu.openNow(performance.now()) })); // 親の階層（src/view/buttons.js）
  } else if (v.planet && v.planet.forming != null) {
    // 生まれかけ：いちばん下に集める、その上に4つのスパイス（上限まで効いた物は出さない）
    want.push(['gather', 0, 1]);
    let i = 1; // 12/10：上限まで効いて消えた物のあとに すき間を作らない（下からつめる）
    for (const k of ['comet', 'impact', 'tilt', 'volcano']) if (spiceOpen(s, k)) want.push([k, i++, canAct(s, k) ? 1 : charge(k)]);
  } else if (!v.planet && v.canForm) {
    (firstPick || v.firstPick ? ['mystic2', 'ice2', 'rock2'] : ['mystic', 'ice', 'rock']).forEach((k, i) => want.push([k, i, 1])); // しくみの1つめ（読みなおした時・2つめを押してから星ができるまで）も見る
  } else {
    let i = 0;
    want.push(['gather', i++, 1]); // 12/15：集めるは 星ができる前と同じ いちばん下のまま（連打の指で 降りるを押さない）
    if (v.planet) want.push(['down', i++, 1]);
    // 引力は、はじめて手がとどいた時から出す（それまでは出さない）
    if (s.collectors > 0 || canAct(s, 'collector')) want.push([s.collectors ? 'collector' : 'gravity', i++, canAct(s, 'collector') ? 1 : charge('collector')]);
  }
  // 写す（シェア画像）：惑星があって、部屋が見えている間（上の壁の右）。留守のあいだを進めている間は出さない
  if (v.planet && v.planet.forming == null && !v.planet.shatter && cam.z === 1 && !job && !settleAt) want.push(['share', 0, 1]);
  dock.update(want);
  if (teach) {
    const slots = menu.openNow(performance.now()) === teach.g ? want.filter(([k]) => GROUPS[teach.g].includes(k)).map(([, sl]) => sl) : [];
    if (slots.length) { dock.branch(teach.from, slots); taught.push(teach.g); try { localStorage.setItem('hoshikuzu.taught', JSON.stringify(taught)); } catch { /* 光は次も出るだけ */ } }
    teach = null;
  }
}

// ---- 見る位置（カメラ）：はじめて降りるまでは窓の外いっぱいに寄る。はじめて降りたとき、すっと引いて部屋が現れる ----
// 「ずっと船の中から見ていた」と気づく演出（01 の最初の5分）。寄った大きさは整数倍にして、ドットをにじませない
const REVEAL_MS = 3400;
let revealAt = 0, descendAt = 0;
const DESCEND_MS = 1800; // 降りる時に景色が上がってくる長さ
// 12/15 降り立つ演出（landing.js）：landTd＝着地の時刻（はじめては すぐ・2回めからは 景色が上がりきる少し前）・landPre＝着地の前は窓を暗く
//   はじめての時は 窓に寄っている間は暗い窓だけ・部屋が見えてから（LAND.first）ざっ（12/15 しょーくん「砂嵐は画面全体じゃなくて、窓に」）
let landTd = 0, landPre = false, landSnd = false, landSway = 0, landUntil = 0;
function landAt(td, pre) { landTd = td; landPre = pre; landSnd = false; landSway = td; landUntil = Math.max(td + LAND.end, landSway + LAND.swayMs); }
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
{ const talk = holo.talk; holo.talk = (...a) => { sound.se('ai'); return talk(...a); }; } // AIが話す時に小さな鈴（できごとの音のすぐあとは はぶく）
let holoUntil = 0, holoLast = false;
// コロニーのAI（12/9 夜・src/view/assistant.js）：おかえり・つながり・時代のかわり目・年表（床の投影機 #proj をタップ）
const ai = makeAssistant(holo, undefined, { rand: Math.random, look: () => (lastInSpace ? null : windowLook(lastInfo, castNow())) }); // 12/10：言い方は毎回えらぶ・窓の様子（つぶやき・新しい体）
// 12/15 はじめて降りた時の案内（src/view/guide.js）：あいさつ → 窓 → 大気を指す → 押したら見まもろう（ここまで AI の ほかの話は待つ）→ 生き物・足もとの光
const guide = makeGuide({ holo, point: (k) => dock.point(k), glowProj: (on) => $('proj').classList.toggle('point', on) }, guideStep);
let welcomeFrom = null; // 留守の前の様子（窓のくもりが晴れたら おかえり）
// 12/10：留守の早回しはなし。留守のあいだを進める間は窓の絵を止めて、ガラスが くもる → 今の星になってから晴れる（結果は前と同じ＝進め方は advance のまま）
const JOB_MS = 30, JOB_FIRST = 120, FOG_IN = 0.45, FOG_OUT = 0.9, SETTLE_MAX = 4000;
let fog = 0, settleAt = 0, fastLeft = 0, lastInfo = null, lastInSpace = null;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const fogPat = new Map(); // くもりの網の目（4×4 の17段）
function fogPattern(ctx, lv) {
  if (!fogPat.has(lv)) { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = '#b4c0cc'; BAYER.forEach((b, i) => { if (b < lv) g.fillRect(i % 4, i >> 2, 1, 1); }); fogPat.set(lv, ctx.createPattern(c, 'repeat')); }
  return fogPat.get(lv);
}
// 12/10 しょーくん「最初バグったのかと思った」→ くもりの間も ガラスが動く：水のすじが ゆっくり流れる（つやの光と かげの2ドット・古い所ほど うすい）。
//   すじの数は 進み具合で ふえる（少しずつ晴れていく感じ）。うしろの絵はうつさない（開いてすぐは窓がまだ暗く、すじが ひびに見えた）
function drawRivulets(p, t, prog) {
  const { x0, y0, w, h } = L.win, R = makeRng('rivulet', w, h), N = 3 + Math.round(w / 26), on = 2 + Math.round(Math.min(1, prog) * (N - 2));
  for (let i = 0; i < N; i++) {
    const x = x0 + 2 + Math.floor(R.next() * (w - 5)), sp = 0.07 + R.next() * 0.09, off = R.next() * 3, len = h * (0.35 + R.next() * 0.4), seg = R.int(0, 1e6);
    if (i >= on) continue;
    const head = ((t * sp + off) % 1.6) * h; // 0〜1.6 の間で1回り（1をこえたら窓の下・すこし休む）
    const top = Math.max(0, head - len), bot = Math.min(h - 1, head);
    let xx = x;
    for (let y = Math.floor(top / 3) * 3; y <= bot; y += 3) { // 6ドットごとに少し横へ（まっすぐすぎない）
      const k = ((seg + Math.floor(y / 6) * 7919) >>> 0) % 7, dx = k === 0 ? -1 : k === 1 ? 1 : 0;
      xx = Math.max(x0 + 1, Math.min(x0 + w - 3, x + dx));
      const a = Math.max(top, y), b = Math.min(bot + 1, y + 3), f = 0.25 + 0.65 * ((a - top) / Math.max(1, bot - top)); // 先ほど こい
      if (b <= a) continue;
      p.globalAlpha = f; p.fillStyle = '#e8f0f8'; p.fillRect(xx, y0 + a, 1, b - a);
      p.globalAlpha = f * 0.7; p.fillStyle = '#7a8796'; p.fillRect(xx + 1, y0 + a, 1, b - a);
    }
    p.globalAlpha = 1;
    if (head < h - 2) { p.fillStyle = '#6f7c8c'; p.fillRect(xx, y0 + Math.floor(head), 2, 2); p.fillStyle = '#f4f8fc'; p.fillRect(xx, y0 + Math.floor(head), 1, 1); } // 先の しずく
  }
}
function drawFog(p, t = 0, prog = 1) { // 窓の上に くもり（低い解像度の画面に・ドットの網の目＋うすい色・下ほど こい・ガラスに水のつぶ）
  const { x0, y0, w, h } = L.win, lv = Math.round(fog * 10), band = Math.round(h * 0.45);
  p.globalAlpha = fog * 0.45; p.fillStyle = '#8e9aa8'; p.fillRect(x0, y0, w, h); p.globalAlpha = 1;
  if (lv > 0) { p.fillStyle = fogPattern(p, lv); p.fillRect(x0, y0, w, h - band); p.fillStyle = fogPattern(p, Math.min(14, lv + 2)); p.fillRect(x0, y0 + h - band, w, band); }
  if (fog > 0.3) { // 水のつぶ（場所は窓の大きさで決まる・こまごとに動かない）
    const rg = makeRng('fog', w, h), r = () => rg.next(), n = Math.round(w * h / 260); // 12/12：乱数の箱が class になったので next だけ取り出すと this がなくて落ちていた（くもりの水のつぶ）
    p.globalAlpha = Math.min(1, (fog - 0.3) * 1.6);
    for (let i = 0; i < n; i++) {
      const x = x0 + 1 + Math.floor(r() * (w - 3)), y = y0 + 1 + Math.floor(r() * (h - 3)), big = r() < 0.3;
      p.fillStyle = '#6f7c8c'; p.fillRect(x, y, big ? 2 : 1, big ? 2 : 1);
      p.fillStyle = '#eef3f8'; p.fillRect(x, y, 1, 1);
    }
    p.globalAlpha = 1;
  }
  if (fog > 0.6) drawRivulets(p, t, prog);
}
// 進み具合（数字は出さない・AIの光の板の線に）：まとめた歩は1歩の約3.4倍の重さ（12/10 はかった）
const jobWork = (j) => (j ? Math.max(0, j.coarse) * 3.4 + Math.max(0, j.exact) : 0);
let jobAt = 0, jobWork0 = 1;
const jobProg = () => (job ? Math.max(0, Math.min(1, 1 - jobWork(job) / jobWork0)) : 1);
const WAIT_TALK = 1200, waitPick = makeBag(Math.random); let waitSay = null; // くもってから少したっても進めている時だけ（短い留守では出さない）・12/10：ことばは1回の留守に1つ（WAIT_SAY から）
function catchUp(budget) { // 1こまの中で budget ms まで進める。終わったら くもりが晴れるのを待つ
  const t0 = performance.now();
  while (job && performance.now() - t0 < budget) if (advance(s, job, 6)) job = null;
  if (!job) { settleAt = performance.now(); fastLeft = 2; }
}
function settled(now) { // 窓が今の星になった（地形の作りなおしも）→ おかえり
  settleAt = 0;
  if (holo.waiting) holo.hide(); // 待っての板は、晴れたら おかえりに入れかわる
  if (fogged) { fogged = false; sound.cue('clear'); }
  if (!welcomeFrom) return;
  const w = welcomeFrom, vv = view(s); welcomeFrom = null;
  if (w.away >= 5 * 60e3 && ((mode === 'window' && s.planet) || (vv.cycle || 0) > (w.snap.cycle || 0))) ai.welcome(w.snap, vv, w.away);
}
$('proj').addEventListener('click', (e) => {
  // 12/15 codex-irai #6 の 2：せまい画面で 押せる所（44px）が いちばん下のボタンに重なる所は ボタンを押したことに
  const hit = [...document.querySelectorAll('#dock .pb.in')].find((b) => { const r = b.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
  if (hit) { hit.click(); return; }
  guide.tapProj(); if (holo.mode === 'log') { holo.hide(); sound.se('holo_off'); } else { focus.lid = focus.wid = null; ai.timeline(view(s)); sound.se('log'); } });
let winShift = [0, 0]; // 景色のずれ（地ゆれ・降りる途中・scene.js の info.shake と info.lift）
function tapWindow(bx, by) {
  const vv = view(s), ids = new Set(vv.lineages.map((o) => o.id)); // いない系統（早回しで消えかけ）は とばして、近くの いる子を。12/12：ほろびた種の最後の1体（ghostOf）は さわれる
  const hit = bx >= 0 && by >= 0 && bx < L.win.w && by < L.win.h && !windowBooting() && !job && !settleAt ? pickCreature(bx, by, (lid) => ids.has(lid) || !!ghostOf(lid)) : null; // 窓がうすく暗い間（絵づくり）は、前のこまの生き物を拾わない
  const v = hit && vv, l = v && (v.lineages.find((o) => o.id === hit.lid) || ghostOf(hit.lid));
  if (!l) { focus.lid = focus.wid = null; if (holo.mode === 'info') { holo.hide(); sound.se('holo_off'); } return; }
  focus.lid = hit.lid; focus.wid = hit.wid; holoUntil = performance.now() + 14000; holoLast = !ids.has(l.id);
  holo.show(creatureInfo(l, v, { last: holoLast }), l.id); sound.se('holo_on');
}
function holoTick(v, now) {
  if (!holo.key) return;
  if (mode !== 'window' || now > holoUntil || (!holoLast && !v.lineages.some((o) => o.id === holo.key))) { focus.lid = focus.wid = null; holo.hide(); } // 最後の1体は 窓から出ていっても 14秒まで
}
cv.addEventListener('pointerdown', (e) => {
  if (e.clientY < innerHeight * 0.1 && !isPublicPlace(location, window)) { // 工房とアプリでは開かない（src/core/where.js）
    wallTaps = wallTaps.filter((t) => e.timeStamp - t < 2500); wallTaps.push(e.timeStamp);
    if (wallTaps.length >= 5) { wallTaps = []; openDebug(); }
  }
  const dpr = L.dpr, [CX, CY] = center(); // 12/15 #6 の 3：こまかさを下げた時も ずれない
  const px = (e.clientX * dpr - cam.tx) / cam.z, py = (e.clientY * dpr - cam.ty) / cam.z; // カメラをもどして部屋の座標に
  const bx = (px - L.ox) / L.scale - L.win.x0, by = (py - L.oy) / L.scale - L.win.y0;
  if (holo.mode === 'log') { holo.hide(); sound.se('holo_off'); return; } // 年表は ほかをさわると閉じる
  if (mode === 'window' && s.planet) { tapWindow(bx - winShift[0], by - winShift[1]); return; } // ゆれ・降りる途中は、景色のずれをもどして
  act(s, 'gather'); sound.se('tap');
  const r = makeRng('tap', s.totalGathered, s.queue.length);
  const a = Math.atan2(by - CY, bx - CX), d = Math.hypot(bx - CX, by - CY);
  for (let i = 0; i < 5; i++) parts.push({ a: a + r.range(-0.25, 0.25), d: Math.max(20, d + r.range(-6, 6)), t: 0 });
  gatherStep();
});

// ---- 写す（シェア画像・src/view/share.js）：画像をすぐ大きく見せる（長押しで保存）。端末に共有があれば「送る」も出す ----
// 共有は「送る」を押したその場で呼ぶ（Safari は押した直後でないと共有を開けないため）
// 「送る」を出す順（【ios】12/8）：1 App Store のアプリの包み window.APP_SHARE_IMAGE(dataURL, text)
// → 2 Web の navigator.canShare({ files }) → 3 どちらもなければ出さない。アプリでは navigator.share は使わない
const SHARE_TEXT = '星屑テラリウム'; // ひとこと（お店のリンクはアプリが後ろに足す）
const appShare = () => typeof window.APP_SHARE_IMAGE === 'function';
let shareFile = null, shareURL = '';
// 12/15 codex-irai #4 の 6・#6 の 6：作っている間は もう1枚 作らない・開いた直後の 0.6秒と、写真の上を続けて押している間（前のタップから 0.3秒まで）は 閉じない（同じ所の連打で 閉じて また写していた）
// 12/15 codex-irai #4 の 2・#6 の 1：送るは 1回送ったら 1.5秒（返りが約束なら 終わるまで・長くても30秒）は受けない。写真を開きなおしても同じ（送ったその回の返りだけで もどす）
// 12/15 codex-irai #6 の 4：写真ごとに番号（shotNo）。閉じた写真や 前の写真の変換が あとから返っても 送る物にしない
let shotBusy = false, shotAt = -1e9, shotTapAt = -1e9, shotNo = 0, sendLock = 0, sendNo = 0;
function lockSend(p) {
  const t0 = performance.now(), n = ++sendNo, free = () => { if (n === sendNo) sendLock = t0 + 1500; };
  sendLock = t0 + 30000;
  if (p && typeof p.then === 'function') p.then(free, free); else free();
}
async function shareNow() {
  if (shotBusy || $('shot').classList.contains('on')) return;
  shotBusy = true;
  try { await makeShot(); } finally { shotBusy = false; }
}
async function makeShot() {
  const v = view(s);
  if (!v.planet) return;
  const fl = $('flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); // 写した手ごたえ（白い光）
  try { await document.fonts.load('40px "Stick Hoshi"', '星'); } catch { /* 文字はほかのフォントで */ }
  const rect = { x: L.ox + L.win.x0 * L.scale, y: L.oy + L.win.y0 * L.scale, w: L.win.w * L.scale, h: L.win.h * L.scale, px: L.scale, things: lastInSpace ? [] : windowThings() }; // things：窓の切り方（窓の px）
  // s：この星の主役をえらぶ（読むだけ）。#4 の 4：絵を作れない時（「data:,」も）は 開かずに窓へもどる
  let card, url;
  try { card = makeShareCard(cv, rect, v, s.seed, s); url = card.toDataURL('image/png'); } catch { return; }
  if (!url.startsWith('data:image/png')) return;
  const box = $('shot'), send = $('send'), no = ++shotNo;
  shareURL = url; shareFile = null; send.hidden = true;
  box.querySelector('img').src = url;
  box.classList.add('on'); shotAt = performance.now(); if (!dbg.scene) ach.give('hoshi_photo');
  if (appShare() || shotMode) { send.hidden = false; return; } // スクショの場面は「送る」を見せる（撮る所は共有できないことがある）
  card.toBlob((b) => {
    if (!b || no !== shotNo || !box.classList.contains('on')) return;
    shareFile = new File([b], 'hoshikuzu.png', { type: 'image/png' });
    try { send.hidden = !(navigator.canShare && navigator.canShare({ files: [shareFile] })); } catch { send.hidden = true; }
  }, 'image/png');
}
$('shot').addEventListener('click', () => {
  const now = performance.now(), gap = now - shotTapAt;
  shotTapAt = now;
  if (now - shotAt > 600 && gap > 300) { $('shot').classList.remove('on'); shotNo++; }
});
$('send').addEventListener('click', (e) => {
  e.stopPropagation();
  if (performance.now() < sendLock) return;
  if (appShare()) {
    if (!shareURL) return;
    try { lockSend(window.APP_SHARE_IMAGE(shareURL, SHARE_TEXT)); } catch { lockSend(); /* できない */ }
    return;
  }
  if (!shareFile) return;
  try { lockSend(navigator.share({ files: [shareFile] }).catch(() => { /* やめた・できない */ })); } catch { lockSend(); /* できない */ }
});
drawIcon($('send').querySelector('canvas'), 'send');

// ---- できごとの知らせ（歴史に残るものを、絵だけの札で）----
const toast = makeToast($('toast'));
// history は 80 件で長さが止まる（町のある星）ので、最後に見たできごとで新しい物を見分ける（assistant.js の histMark・freshSince）
let seenHistory = histMark(s.history);
// 12/15 Game Center の実績（src/view/achieve.js・アプリだけで送る）：開いた時に いまの歴史と節目から・そのあとは新しいできごとから（くもっている間も）
const ach = makeAchieve(window, safeStore());
ach.events(s.history); ach.events(s.milestones);
let achSeen = histMark(s.history);
function achTick(v) {
  if (dbg.scene) { achSeen = histMark(v.history || []); return; } // デバッグの場面へジャンプした間は取らない
  const f = freshSince(v.history || [], achSeen);
  if (f.length) { achSeen = histMark(v.history); ach.events(f); }
  if (mode === 'window' && revealed && v.planet) ach.planet(v.planet);
}
function news(v) {
  const fresh = freshSince(v.history, seenHistory);
  seenHistory = histMark(v.history);
  if (!shotMode) for (const ev of fresh.slice(-2)) { const icon = eventIcon(ev); if (icon) toast(icon); } // スクショの場面では知らせを出さない
  sound.events(fresh);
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
    sunK: v.planet ? 1 : 0.55 + 0.45 * Math.min(1, v.totalGathered / v.formAt),
    swell: v.planet ? 0 : gatherSwell(), // 12/15 U2：段が上がった時に 雲が1回ふくらむ（0〜1）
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
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; g.drawImage(shade.c, 0, 0); g.globalCompositeOperation = 'source-over'; // 影の分だけ光を弱く（前は 光のあとに影を重ねていた＝同じ色）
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
  const busy = dbg.fps60 || !!job || fog > 0 || windowBooting() || descendAt && now - descendAt < DESCEND_MS + 100 || (landTd && now < landUntil + 100) || parts.length || (revealAt && now - revealAt < REVEAL_MS + 200) || (formAt && now - formAt < 2700) || spiceBusy() || (tiltShown != null && s.planet && tiltShown !== s.planet.tilt);
  // 120Hz などの画面でも「動きのある時」は60まで（12/8 Android 120Hz で121こま描いていた）。
  // 次に描く時刻を lastDraw + gap で刻むので、90Hz の画面でも平均60になる
  const gap = hidden ? 500 : busy ? 1000 / 60 : 1000 / 30;
  const due = lastDraw + gap;
  if (now < due - 3) return;
  lastDraw = now - due < gap ? due : now;
  const w0 = performance.now(); seg.t = w0; seg.p = {};
  const dt = Math.min(0.25, (now - prev) / 1000); prev = now;
  if (!hidden) { ema += (dt - ema) * 0.08; slowFor = ema > 0.045 ? slowFor + dt : 0; if (slowFor > 3 && !shotMode) lite = true; } // スクショの場面は いつも きれいな絵（撮る所が遅くても軽い絵にしない）
  const young = s.planet && s.planet.cooled !== false && s.tick - s.planet.formedAt < 600; // 生まれたての星は5倍速（最初の5分で命まで）
  const forming = s.planet && s.planet.cooled === false; // 12/14 しょーくん「星ができるまで1分くらい」：生まれかけは2倍速（60 tick＝約30秒）。tick の数と中身は同じ＝星の作られ方は前と同じ
  acc += dt * (young ? 5 : forming ? 2 : 1);
  let n = 0;
  const frozen = !!lastInfo && (!!job || (!!settleAt && fog < 1)); // 留守のあいだを進めている こま（と、くもりきるまで）：窓の絵は止めたまま
  if (job) { catchUp(JOB_MS); acc = 0; } // 1こま 30ms まで（絵を描かないので、前の 8ms より ずっと早く終わる）
  const catching = frozen || fastLeft > 0; // 進めおわった直後の こまも 演出しない（ほろびた系統を「最後の1体」にしない・足場を出さない）
  if (!frozen && fastLeft > 0) fastLeft--;
  fog = job || settleAt ? Math.min(1, fog + dt / FOG_IN) : Math.max(0, fog - dt / FOG_OUT);
  if ((job || settleAt) && fog >= 1 && (holo.waiting || (job && now - jobAt > WAIT_TALK && !holo.busy))) holo.wait((holo.waiting && waitSay) || (waitSay = waitPick(WAIT_SAY)), jobProg()); // 12/10：長い留守は「まってね」と進み具合の光の線
  if (settleAt && !job && (performance.now() - settleAt > SETTLE_MAX || (!windowSettling() && fog >= 1 && fastLeft === 0))) settled(now);
  while (acc >= 1 && n < 50) { step(s); acc -= 1; n++; }
  for (const p of parts) p.t += dt * 1.8;
  while (parts.length && parts[0].t >= 1) parts.shift();
  const v = view(s), t = now / 1000;
  // くだける星：景色が下へ流れきったら宇宙へ。星がなくなったら宇宙（セーブの mode もそろえる・開いた時と早回しのあとも）
  if (syncMode(mode, v) !== mode) { mode = 'space'; descendAt = 0; landTd = 0; setTimeout(save, 60); if (!job && !settleAt) sound.cue('space'); } // セーブは重いこまと分ける
  { const fm = !!v.planet && v.planet.forming != null; if (wasForming && !fm && v.planet && !job && !settleAt) sound.cue('born'); wasForming = fm; } // 星ができあがった
  if (gStep > 0 && v.planet) { gStep = 0; dock.glint('gather', 0, false); } // 12/15 U2：星ができたら 集めるの線は ふつうに
  mark('sim');
  shownTilt(v, dt);
  prepSpace(v, t); // 傾きがそろってから（宇宙の絵の材料は傾きで変わる）
  if (v.planet) firstPick = null;
  const inSpace = frozen ? lastInSpace : !(mode === 'window' && v.planet), st = inSpace && !frozen ? spaceState(v) : null;
  const info = frozen ? lastInfo : inSpace ? drawSpace(v, t, st) : drawWindow(scene, v, t, s.seed, { phase: debugTime, season: debugSeason, year: debugYear, fx: shotMode ? SHOT_FX : pressed, lite, fast: catching, rush: fog > 0.5, descend: descendAt ? Math.min(1, (now - descendAt) / DESCEND_MS) : 1 });
  lastInfo = info; lastInSpace = inSpace;
  if (!winReady && (inSpace || !windowBooting()) && !job && !settleAt) { winReady = true; document.documentElement.dataset.ready = '1'; if (wxWait && !inSpace) pressed[wxWait] = Date.now() - 1500; }
  sound.mood(info, inSpace, fog); // 窓の景色で BGM の空気が なめらかに移る（中で 250ms ごと）
  mark('win');
  // 重ねる：部屋のうしろ（外の光の色）→ 窓の外 → 窓わく・つる（同じ色）→ 屋内灯（ドット絵は低い解像度で重ねてから整数倍）→ 光を足す → まわりを暗く
  scene.ctx.putImageData(scene.img, 0, 0);
  const RL = roomLight(info, inSpace); // 窓⇔宇宙が かわった時は、部屋の色は次のこま・光はその次のこま（重い物を1こまに重ねない）
  if (wasSpace !== null && inSpace !== wasSpace) roomStage = 2; wasSpace = inSpace;
  if (RL.tint !== tintKey && roomStage !== 2) { tintKey = RL.tint; const f = litFront.ctx; f.clearRect(0, 0, L.W, L.H); f.drawImage(front.c, 0, 0); f.globalCompositeOperation = 'source-atop'; tintRoom(f, L.W, L.H, RL); f.globalCompositeOperation = 'source-over'; }
  if (RL.key !== glowKey && roomStage === 0) { glowKey = RL.key; roomGlow(RL); }
  if (roomStage) roomStage--;
  const p = pix.ctx;
  const lfA = landTd && !inSpace && !job ? now - landTd : null, lfx = landFx(lfA, landPre); // 12/15 降り立つ
  if (landTd && now > landUntil) landTd = 0;
  if (lfA != null && lfA >= 0 && !landSnd) { landSnd = true; if (!settleAt) sound.cue('landing'); } // ざっ・ざざっ・フォーン
  p.drawImage(back.c, 0, 0); drawLeafSway(p, leafBox, leafBg, leafSpr, landTd && !inSpace && !job ? now - landSway : null); tintRoom(p, L.W, L.H, RL); p.drawImage(scene.c, L.win.x0, L.win.y0);
  drawLandWindow(p, L.win, lfx, landNoise, now);
  if (fog > 0.01) drawFog(p, t, job ? jobProg() : 1); // ガラスのくもり（窓わくの下）
  p.drawImage(litFront.c, 0, 0);
  if (RL.lamp > 0.01) { p.globalAlpha = RL.lamp; p.drawImage(lamp.c, 0, 0); p.globalAlpha = 1; }
  p.drawImage(shadeLo.c, 0, 0); // まわりの影（低い解像度・12/12）
  winShift = inSpace ? [0, 0] : [info.shake || 0, info.lift || 0];
  info.lamp = RL.lamp;
  mark('room');
  cam = camera(now);
  if (cam.z !== 1) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#04050b'; ctx.fillRect(0, 0, cv.width, cv.height); }
  if (lfx.jx || lfx.jy) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#04050b'; ctx.fillRect(0, 0, cv.width, cv.height); } // 降り立つ ゆれ：ずれた すきまを暗く
  ctx.setTransform(cam.z, 0, 0, cam.z, cam.tx, cam.ty);
  ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pix.c, L.ox + lfx.jx * L.scale, L.oy + lfx.jy * L.scale, L.W * L.scale, L.H * L.scale);
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glow.c, 0, 0, cv.width, cv.height);
  mark('cv');
  { // 窓の中のなめらかな光（宇宙：太陽のにじみ・光の筋・空気の輪／地上：もや・夕焼け・光の筋・霧・光る物）
    const k = L.scale / 2;
    if (!frozen) { // 止めている間は前の光をそのまま（くもりで うすく）
      fx.ctx.setTransform(1, 0, 0, 1, 0, 0); fx.ctx.clearRect(0, 0, fx.w, fx.h);
      fx.ctx.setTransform(k, 0, 0, k, 0, 0);
      info.lite = lite; if (st) st.lite = lite;
      if (inSpace) drawSpaceGlow(fx.ctx, sp, info, t, st); else drawWindowGlow(fx.ctx, info);
      fx.ctx.setTransform(1, 0, 0, 1, 0, 0); fx.ctx.globalCompositeOperation = 'destination-out'; fx.ctx.drawImage(shade.c, (L.ox + L.win.x0 * L.scale) / 2, (L.oy + L.win.y0 * L.scale) / 2, fx.w, fx.h, 0, 0, fx.w, fx.h); fx.ctx.globalCompositeOperation = 'source-over'; // 窓の光にも同じ影
    }
    if (fog < 0.99) { ctx.globalAlpha = 1 - fog; ctx.drawImage(fx.c, L.ox + L.win.x0 * L.scale, L.oy + L.win.y0 * L.scale, fx.w * 2, fx.h * 2); ctx.globalAlpha = 1; }
  }
  mark('glow');
  ctx.globalCompositeOperation = 'source-over'; // まわりの影は pix・glow・fx に先にかけてある（12/12）
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const veiled = !!job || !!settleAt; // くもっている間は 知らせ・AIの話を出さない（晴れたら おかえり）
  if (!veiled) buttons(v); if (veiled) seenHistory = histMark(v.history || []); else news(v); holoTick(v, now); achTick(v);
  guide.tick({ inWindow: mode === 'window' && !!v.planet && !veiled, ready: cam.z === 1 && !landTd && fog === 0, menuOpen: menu.openNow(now), era: eraOf(v), cast: lastInSpace ? 0 : castNow().length, lastTalk: ai.lastTalk }); if (guide.step !== guideStep) { guideStep = guide.step; persist(); } // 案内が すすんだら とっておく
  ai.tick(v, shotMode || veiled || guide.holding || (mode !== 'window' && !(v.cycle > 0 || v.planet?.shatter || v.wreck)), mode === 'window' && !!v.planet); // 宇宙では くだけた星と生まれかわりの話だけ
  $('proj').classList.toggle('on', mode === 'window' && !!v.planet && cam.z === 1);
  mark('ui');
  const w = performance.now() - w0; perf.drawn++; perf.work += w; if (w > perf.max) { perf.max = w; perf.slow = { ...seg.p }; }
}

// 起動：保存した景色を先に出し、留守のあいだの時間はそのあとで進める（上限あり・時計の逆行は無視）
requestAnimationFrame((now) => { prev = now; frame(now); setTimeout(resume, 50); });
setInterval(save, 15000); // 15秒ごと（12/9：セーブは 150〜300KB で、書くたびに小さな山。ほかのアプリへ行く時・閉じる時にも書く）
addEventListener('pagehide', save); // 12/14（Codex の報告 art-irai#843 の 1）：隠れていても保存する（隠れている間は save が last を動かさない）
// ほかのアプリへ行って戻ったときも、留守のあいだを進める（開きなおさなくても世界が変わっている）
// 長い留守はまとめて近似（src/sim/world.js の catchUpPlan・およそ1日まで）。進めるのは frame の中で少しずつ
function resume() {
  if (job) return;
  const away = Date.now() - last;
  if (away > 1500) {
    const snap = snapOf(view(s)); job = beginCatchUp(s, away, 1000); if (!jobTicksLeft(job)) job = null;
    jobAt = performance.now(); jobWork0 = Math.max(1, jobWork(job));
    if (job || away >= 5 * 60e3) welcomeFrom = { snap, away };
    if (job) catchUp(JOB_FIRST);
    if (job) { fogged = true; sound.se('fog'); }
    if (!job) { settleAt = 0; settled(performance.now()); } // 短い留守は その場で（くもらない）
  }
  last = Date.now() - jobTicksLeft(job) * 1000; persist(); prev = performance.now();
}
document.addEventListener('visibilitychange', () => { sound.hide(document.hidden); if (!document.hidden) resize(); /* 12/15 codex-irai #6 の 5：安全域だけ かわって resize が来ない時も（同じなら何もしない） */ if (document.hidden) { last = Date.now() - jobTicksLeft(job) * 1000; persist(); } else resume(); });
addEventListener('pageshow', (e) => { sound.hide(false); resize(); if (e.persisted) resume(); });
addEventListener('pagehide', () => sound.hide(true));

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
    s = next; mode = sc.mode; revealed = sc.revealed ?? true; guide.reset(guideStep = revealed ? GUIDE_DONE : 0); revealAt = 0; landTd = 0; job = null; settleAt = 0; fog = 0; fastLeft = 0; welcomeFrom = null; formAt = 0; sp = null; tiltShown = null;
    firstPick = s.firstPick || null; seenHistory = histMark(s.history); parts.length = 0; wasForming = null; fogged = false;
    debugTime = sc.time; debugSeason = sc.season; debugYear = sc.year; setLifeDebug(sc.life, sc); setContractDebug(sc); menu.set(sc.menu || (sc.sky ? 'atmos' : null), Infinity); // 場面の tilt・ecc・peri・lat（しくみの値がまだ無い所の確かめ用）
    for (const k of Object.keys(pressed)) delete pressed[k]; for (const k of Object.keys(hits)) hits[k] = []; // 前の場面の手ごたえを消す（12/9 夕：上の行のコメントの中に入っていて動いていなかった）
    if (sc.wx) pressed[sc.wx] = Date.now() - 1500;
    last = Date.now() - (sc.away || 0); prev = performance.now();
    if (sc.away) resume();
  },
};
// ---- App Store のスクショ（12/15【ios】ios-kobo #78 が自動で撮る・src/debug/shots.js）----
// navigator.webdriver が true の時だけ #shot=<名前>（はじめから・hashchange）の場面へ。人がさわるアプリと工房では動かない（かくし機能にならない）
// 場面へジャンプと同じ（セーブしない・実績を取らない）。AIの話・知らせ・案内・くもり・デバッグの表示は出さない
let shotTimers = [];
async function shotFromHash() {
  const m = /^#shot=([a-z]+)$/.exec(location.hash || '');
  if (!m) return;
  let r = null;
  try { r = (await import('./debug/shots.js')).shotScene(m[1]); } catch { r = null; }
  if (!r) return;
  for (const t of shotTimers) clearTimeout(t);
  shotTimers = [];
  shotMode = true; lite = false; holo.hide(); $('shot').classList.remove('on');
  debugApi.jumpTo(r.s, r.sc);
  const later = (ms, f) => shotTimers.push(setTimeout(f, ms));
  const ready = () => mode !== 'window' || (!windowSettling() && cam.z === 1 && !job && !settleAt); // 窓の絵ができてから
  let since = 0; // 窓の絵ができてからの時刻（できた直後の こまは まだ くもりが残る）
  const tryUntil = (f, tries = 30) => later(300, () => { const ok = ready(); since = ok ? since || performance.now() : 0; if (!(ok && f(performance.now() - since)) && tries > 0) tryUntil(f, tries - 1); });
  if (r.sc.taps) for (let i = 0; i < r.sc.taps; i++) later(250 + i * 200, () => cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: innerWidth * (0.38 + (i % 5) * 0.06), clientY: innerHeight * (0.3 + (i % 3) * 0.05), bubbles: true })));
  if (r.sc.holo) tryUntil(() => { const p = showcaseCreature(); if (p) tapWindow(p.x, p.y); return holo.mode === 'info'; });
  if (r.sc.card) tryUntil((held) => { if (held < 900) return false; shareNow(); return true; });
}
if (navigator.webdriver === true) { addEventListener('hashchange', shotFromHash); shotFromHash(); }

function openDebug() {
  if (dbg.panel) { dbg.panel.toggle(); return; }
  import('./debug/panel.js').then((m) => { dbg.panel = m.makePanel(debugApi); }).catch(() => { /* 読めない時は何もしない */ });
}
