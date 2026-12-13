// コロニーの窓から見た地上（04 の 7）。テラリアの「生成の順番」のように、決まった順に重ねる：
//   設計図（land/model.js：しくみの値 → バイオームと景色のパラメータ）
//   → 地形（land/terrain.js：山・丘・地面・水・岸。横に広く作ってとっておく）→ 光を当てた背景（3秒ごと）
//   → 毎こま：画面へ重ねる（遠い所と近い所がゆっくりずれる）→ 空の天体・雲・浮く島 → 水面・雲の影 → ゆれる草 → 植物・建物・生き物（奥から・奥ほど小さく）
//   → 雨・雪 → 地平のゆらぎ → ガラスの上（雨つぶ・霜）
// 光の層（なめらか）は drawWindowGlow（land/glow.js）。しくみの状態（view）は読むだけ
import { landModel } from './land/model.js';
import { mix } from './pixels.js';
import { dayPhase, sunAt, lightAt, drawSkyBodies, sunVisible, makeClouds, drawClouds } from './land/sky.js';
import { buildLand, buildLandSteps, lightLand, composeLand } from './land/terrain.js';
import { drawWater } from './land/water.js';
import { drawThings, warmThings, artGate, ART_WAIT, framedNow } from './land/things.js';
import { weatherAt, drawPrecip, drawHeat, drawGlass } from './land/weather.js';
import { drawBlades, drawCloudShadows } from './land/wind.js';
import { makeIslands, makeIslandsSteps, drawIslands, islandsNow } from './land/islands.js';
// 12/13 その2：いまの窓に出ている物の たての はんい（写す＝share.js の cropTop が切り方を決める。窓の px）
export const windowThings = () => [...islandsNow, ...framedNow()];
import { drawLandGlow } from './land/glow.js';
import { skyBodies } from './space.js';
import { seasonNow, seasonAtMs, seasonLand, seasonLandSteps, needSeasonLand, drawSeasonFx } from './land/season.js';
import { drawTouch, drawMarks, touchActive } from './land/touch.js';
import { drawTouchLand, landActive } from './land/touch-land.js';
import { orbitOf, marksOf, crisisOf, shatterOf, avertDebug } from './land/life.js';
import { crisisSeason, crisisWeather, crisisLight, drawCrisisSky, drawCrisisGlow, quakeOffset, shiftScene, drawCracks, avertGlow, shatterSmooth, shatterLight } from './land/crisis.js';
import { seaFloorSteps, seaLight, drawSeaFx, drawSeaGlow } from './land/sea.js';

// 横のゆとり・ずれの大きさ（手前）・ひと往復の秒。12/9 しょーくん「コロニーは地面に置いてあって、定点で見ている」→ ずれは 0（景色は動かない。雲・浮かぶ島・生き物だけが動く）
const M = 7, DRIFT = 0, DRIFT_SEC = 80;
let geo = null, lit = null, litKey = '', clouds = null, cloudKey = '', vm = null, islands = [];
const slotSeason = new Map();
let lastT = -1e9; // 前に窓を描いた時刻（しばらく描いていなかった時は、防いだ時の光などを出さない）
export const debugScene = { light: 0, season: 0, clouds: 0, geo: 0, chunk: {} }; // 確かめ用：重い作りなおしの回数・仕事の1かたまりの いちばん長い ms
let ph = '';

// 重い作りなおし（12/9 夜：スマホで1こまの山を出さない）：地形（景色の設計図が変わった時）・季節の地形の色・3秒ごとの光は、
// 1つずつ「仕事」にして 1こま BUDGET ms まで進める。地形は できあがるまで前の物を見せて、できたら入れかえる（色と光もつけてから）
const BUDGET = 1.5, ROWS = 12;
let job = null;
const cur = { L: null, v: null, k: '' };
function* lightRows(g, model, out) { for (let y = 0; y < g.H; y += ROWS) { lightLand(g, model, cur.L, out, y, y + ROWS); yield; } }
const floorSteps = (model, W, H) => (model.under ? seaFloorSteps(model, W, H) : buildLandSteps(model, W, H)); // 海の底のコロニーは海の底の地形（sea.js）
const runAll = (it) => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
function* geoJob(model, W, H, se, done) {
  ph = 'build'; const g = yield* floorSteps(model, W, H);
  ph = 'season'; if (needSeasonLand(g, se)) yield* seasonLandSteps(g, model, se);
  ph = 'light'; const l2 = new Uint8ClampedArray(g.W * g.H * 4);
  yield* lightRows(g, model, l2);
  ph = 'islands'; const isl = model.under ? [] : yield* makeIslandsSteps(model, g.W, g.HZ); yield;
  ph = 'warm'; warmThings(g, model, cur.v); yield; // 植物・町・跡の場所も前もって
  ph = 'swap';
  done(g, l2, isl);
}
function* litJob(g, model, se, done) {
  if (se && needSeasonLand(g, se)) yield* seasonLandSteps(g, model, se);
  yield* lightRows(g, model, lit);
  done();
}
export const debugJob = () => (job ? job.kind : '');
// はじめの地形づくり（開いた時・画面の大きさが変わった時）：ブラウザでは1こま BOOT_MS ずつ進めて、できるまで窓はうすく暗く（12/9 夜：はじめの1こまが 120〜400ms だった）。
//   node（テスト）では その場で作る
const BOOT_MS = 8, SYNC_FIRST = typeof document === 'undefined';
let boot = null;
export const windowBooting = () => !!boot || artGate.on;
// 12/10：留守のあと、窓のくもりが晴れる前に 地形の作りなおしまで終わっているか（main.js がくもりを晴らすのを待つ）
export const windowSettling = () => windowBooting() || (job && job.kind === 'geo');
function runJob(budget = BUDGET) {
  const t0 = performance.now();
  while (job && performance.now() - t0 < budget) {
    const a = performance.now(), p0 = ph, done = job.it.next().done, d = performance.now() - a;
    if (d > (debugScene.chunk[p0] || 0)) debugScene.chunk[p0] = Math.round(d * 10) / 10;
    if (done) job = null;
  }
}

// opts：now（時計の ms）・phase（時間帯 0〜1 を決めて見たい時）・season（0〜3 → 1年の 0・0.25・0.5・0.75）・year（1年の中の位置 0〜1）・fx（ボタンを押した時刻 { rain, cool, warm }）・lite（重い端末）
// 季節（land/season.js）：星と窓の地域の季節の形（land/life.js の orbitOf → sim/nature.js の seasonCurve）で、草木の色・雪・岸の氷・花・落ち葉・天気の出やすさ・昼の長さ・生き物のくらし
export function drawWindow(b, v, t, seed, opts = {}) {
  const model = landModel(v, seed), now = opts.now ?? Date.now();
  const GW = b.W + 2 * M, gk = `${model.key}|${GW}x${b.H}`;
  const first = !geo || geo.W !== GW || geo.H !== b.H; // はじめて・画面の大きさが変わった時（ブラウザでは少しずつ・下の boot）
  if (first && SYNC_FIRST) { geo = model.under ? runAll(seaFloorSteps(model, GW, b.H)) : buildLand(model, GW, b.H); debugScene.geo++; lit = new Uint8ClampedArray(geo.W * b.H * 4); litKey = ''; islands = model.under ? [] : makeIslands(model, geo.W, geo.HZ); job = null; }
  if (!vm || vm.length !== b.W * b.H) vm = new Uint8Array(b.W * b.H);
  const orb = orbitOf(v, model.where), fix = { season: opts.season, year: opts.year }, SE0 = seasonNow(now, model, orb, fix);
  // 海の底：季節は弱め（雪も落ち葉もなし）・寒い冬は水面が氷でふさがる
  // 星の危機（ルール版9・land/crisis.js）とくだける途中
  const CR = crisisOf(v), SH = shatterOf(v), sp = shatterSmooth(SH ? SH.progress : null, t), quiet = t - lastT > 5 || !!opts.fast; lastT = t; // fast＝留守の早回しの こま（演出しない）
  const under = model.under, seaIce = under ? Math.max(Math.max(0, Math.min(1, (-SE0.t - 0.4) * 2)) * Math.max(0, Math.min(1, (20 - (model.tSnow ?? model.tT)) / 20)), CR ? CR.signs.cold : 0) : 0;
  const SE1 = under ? { ...SE0, snow: 0, ice: 0, falling: 0, flowers: 0, spring: SE0.spring * 0.4, summer: SE0.summer * 0.4, autumn: SE0.autumn * 0.4, winter: SE0.winter * 0.4, tone: '0,0,0,0,0', key: `sea|${Math.round(seaIce * 8)}` } : SE0;
  const SE = CR && !under ? crisisSeason(SE1, CR) : SE1;
  const seasonFx = (ms) => { if (ms === now) return SE; const k = `${model.key}|${orb.key}|${opts.season}|${opts.year}|${ms}`; if (!slotSeason.has(k)) { if (slotSeason.size > 8) slotSeason.clear(); slotSeason.set(k, seasonAtMs(ms, model, orb, fix)); } return slotSeason.get(k); }; // 天気の枠の季節（枠ごとにとっておく）
  if (first && !SYNC_FIRST) return bootWindow(b, v, t, model, GW, gk, SE, opts, now, seasonFx, CR, under, seaIce);
  boot = null;
  if (first && seasonLand(geo, model, SE)) debugScene.season++; // 季節の見た目が変わった時だけ、地形の色をぬりなおす（ふだんは下の仕事で少しずつ）
  const phase = opts.phase ?? dayPhase(now, model), sun = sunAt(phase, SE.day), wx0 = weatherAt(model, now, opts.fx, seasonFx), wx = CR ? crisisWeather(wx0, CR) : wx0;
  let L = under ? seaLight(lightAt(model, sun, wx), model, seaIce) : lightAt(model, sun, wx);
  if (CR && !under) L = crisisLight(L, CR);
  if (sp) L = shatterLight(L, sp); // くだける：空が赤く
  // 背景の光は、時間が 1/240 日（3秒）進むか、くもり具合が変わるたびにぬりなおす
  const k = `${gk}|${Math.floor(phase * 240)}|${Math.round(wx.over * 8)}|${Math.round(wx.heat * 4)}`;
  cur.L = L; cur.v = v; cur.k = k;
  if (first || litKey === '') { lightLand(geo, model, L, lit); litKey = k; debugScene.light++; }
  if (job && job.kind === 'geo' && job.key !== gk && gk === geo.key) job = null; // 作っている間に設計図が もとにもどった時だけ やめる（12/9：変わり続ける間〈早回し〉も、作りかけを仕上げてから次へ）
  if (!job && geo.key !== gk) {
    const key = gk;
    job = { kind: 'geo', key, it: geoJob(model, GW, b.H, SE, (g, l2, isl) => { if (g.W === GW && g.H === b.H) { geo = g; lit = l2; islands = isl; litKey = cur.k.startsWith(key) ? cur.k : ''; debugScene.geo++; } }) };
  } else if (!job && (needSeasonLand(geo, SE) || k !== litKey)) {
    const season = needSeasonLand(geo, SE);
    job = { kind: 'lit', it: litJob(geo, model, season ? SE : null, () => { litKey = k; debugScene.light++; if (season) debugScene.season++; }) };
  }
  runJob(opts.rush ? 10 : BUDGET); // rush＝窓がくもっている間（留守のあと）は大きく進める
  const drift = Math.sin((t / DRIFT_SEC) * Math.PI * 2), cam = { M, shift: (kk) => Math.round(DRIFT * kk * drift) };
  cam.x = (gx, z) => gx - M + cam.shift(0.35 + 0.65 * z);
  composeLand(geo, lit, b, vm, cam, L);
  const view = { W: b.W, H: b.H, HZ: geo.HZ, mask: vm }; // 空の天体・雲は画面の種類で「空の所」にだけ描く
  const info = { under, seaIce, W: b.W, H: b.H, HZ: geo.HZ, L, model, sun, phase, t, wx, lights: [], moons: [], mut: Math.max(wx.mutate, (v.planet.mutagen || 0) * 0.7), season: SE, lite: !!opts.lite, fast: !!opts.fast, aurora: SE.day < 0.06 ? 0.55 * (1 - SE.day / 0.06) : 0 }; // 極夜はオーロラ
  info.crisis = CR; info.shatter = sp || 0; info.descend = opts.descend ?? 1; info.avert = avertGlow(v, t, quiet, avertDebug());
  if (CR && CR.signs.air > 0.05) { info.aurora *= 1 - CR.signs.air; info.mut *= 1 - CR.signs.air; } // 星のなかが弱る：オーロラが消える
  info.quake = Math.max(CR ? CR.signs.quake : 0, sp ? 0.45 + sp * 0.55 : 0);
  if (under) return drawSeaRest(b, geo, vm, cam, model, v, L, sun, t, info, opts, now, SE);
  info.sunVis = sunVisible(view, model, sun);
  info.moons = drawSkyBodies(b, view, model, L, sun, skyBodies(`${seed}:${v.planet.name}`, v.planet.moons || []), t);
  const ck = `${model.key}|${b.W}|${Math.round(wx.over * 4)}`;
  if (cloudKey !== ck) { clouds = makeClouds(model, b.W, geo.HZ, wx.over); cloudKey = ck; debugScene.clouds++; }
  drawClouds(b, view, clouds, L, model, t);
  if (CR) drawCrisisSky(b, vm, info, CR, sun, model); // 大きく白い太陽・光る点と流れ星
  drawIslands(b, islands, cam, model, L, geo.HZ, t, info); // 浮く島（水にも映る）
  drawWater(b, geo, cam, L, model, sun, t, info);
  drawCloudShadows(b, geo, vm, clouds, L, model, t);
  // 溶岩のすじ（とても熱い星・溶岩の野）
  for (const [gx, y] of geo.emit) {
    const x = cam.x(gx, (y - geo.HZ) / (b.H - geo.HZ));
    if (x < 0 || x >= b.W) continue;
    const o = (y * b.W + x) * 4, f = 0.75 + 0.25 * Math.sin(t * 2 + gx * 0.3); b.d[o] = 255 * f; b.d[o + 1] = 110 * f; b.d[o + 2] = 40;
    if ((gx + y) % 5 === 0 && info.lights.length < 60) info.lights.push([x, y, '255,110,40', 3, 0.3]);
  }
  drawBlades(b, geo, vm, cam, wx, t, SE);
  landTouch(b, geo, vm, cam, info, opts.fx, v, now); // 雨・広げる・温めるの地面の手ごたえ（生き物と建物の下）
  info.wantTowns = touchActive(opts.fx, now) || marksOf(v).length > 0 || info.avert > 0; // 町の場所は、手ごたえとしるしがある時だけ集める（毎こま作らない）
  const wait = thingsGated(b, geo, vm, cam, model, v, L, sun, t, info);
  drawTouch(b, vm, info, opts.fx, v, now); drawMarks(b, vm, info, v); // 押した手ごたえ・あとから来る効き目のしるし（ルール版9）
  if (sp) drawCracks(b, vm, info, sp); // くだける：地面がわれて光る
  drawSeasonFx(b, SE, L, t, geo.HZ, model.fixed.wind, opts.lite); // 秋の落ち葉
  // 汚れ：茶色いもや（網の目）
  const smog = model.smog;
  if (smog > 0.15) for (let y = 0; y < b.H; y += 2) for (let x = (y >> 1) & 1; x < b.W; x += 2) { const o = (y * b.W + x) * 4, a = smog * 0.35; b.d[o] += (120 - b.d[o]) * a; b.d[o + 1] += (108 - b.d[o + 1]) * a; b.d[o + 2] += (88 - b.d[o + 2]) * a; }
  drawPrecip(b, vm, L, wx, t);
  drawHeat(b, geo.HZ, wx, t);
  sceneMove(b, info, t); // ゆれ・飛び立つ（ガラスの映りこみは動かさない）
  drawGlass(b, L, wx, t);
  if (wait) return dimWindow(b, info);
  return info;
}

// 雨・広げる・温めるの地面の手ごたえ（land/touch-land.js）：雪の所は地形の snowy（地面の行は奥行きの分だけずれる＝composeLand と同じ）
function landTouch(b, geo, vm, cam, info, fx, v, now) {
  if (!landActive(fx, now)) return;
  const sn = geo.snowy, cls = geo.cls, GW = geo.W, H = b.H, HZ = geo.HZ; // 雪＝季節の雪（snowy）と ずっと消えない雪（cls 8）
  info.snowAt = (x, y) => { if (y <= HZ + 1) return false; const i = y * GW + M - cam.shift(0.35 + 0.65 * (y - HZ) / (H - HZ)) + x; return (!!sn && sn[i] === 1) || (!!cls && cls[i] === 8); };
  drawTouchLand(b, vm, info, fx, v, now);
}
// はじめの地形を作っている間：窓はうすく暗い空の色（光と季節は いつもと同じ計算）
function bootWindow(b, v, t, model, GW, gk, SE, opts, now, seasonFx, CR, under, seaIce) {
  const phase = opts.phase ?? dayPhase(now, model), sun = sunAt(phase, SE.day), wx0 = weatherAt(model, now, opts.fx, seasonFx), wx = CR ? crisisWeather(wx0, CR) : wx0;
  let L = under ? seaLight(lightAt(model, sun, wx), model, seaIce) : lightAt(model, sun, wx);
  if (CR && !under) L = crisisLight(L, CR);
  cur.L = L; cur.v = v; cur.k = `${gk}|${Math.floor(phase * 240)}|${Math.round(wx.over * 8)}|${Math.round(wx.heat * 4)}`;
  // 作りはじめたら、設計図が変わっても やりなおさない（12/9：留守の早回しの間は毎こま変わり、窓がずっと暗いままだった）。できたあとは下の仕事で今の形へ
  if (!boot || boot.H !== b.H || boot.GW !== GW) {
    const key = gk, H = b.H;
    boot = { gk, H, GW, it: geoJob(model, GW, H, SE, (g, l2, isl) => { if (g.W === GW && g.H === H) { geo = g; lit = l2; islands = isl; litKey = cur.k.startsWith(key) ? cur.k : ''; debugScene.geo++; } }) };
    job = null;
  }
  const t0 = performance.now();
  while (boot && performance.now() - t0 < BOOT_MS) { const a = performance.now(), p0 = `boot-${ph}`, done = boot.it.next().done, d = performance.now() - a; if (d > (debugScene.chunk[p0] || 0)) debugScene.chunk[p0] = Math.round(d * 10) / 10; if (done) { boot = null; artGate.on = true; } }
  b.d.fill(255);
  return dimWindow(b, { under, W: b.W, H: b.H, HZ: Math.round(b.H * 0.45), L, model, sun, phase, t, wx, lights: [], moons: [], season: SE, lite: !!opts.lite, aurora: 0, mut: 0 });
}
// 海の底の窓のつづき（空の天体・雲・浮く島・水面・雨と雪・ガラスの雨つぶはなし）
function drawSeaRest(b, geo, vm, cam, model, v, L, sun, t, info, opts, now, SE) {
  info.sunVis = 0; info.sea = true;
  drawBlades(b, geo, vm, cam, info.wx, t, SE); // ゆれる海草
  landTouch(b, geo, vm, cam, info, opts.fx, v, now);
  info.wantTowns = touchActive(opts.fx, now) || marksOf(v).length > 0 || info.avert > 0; // 町の場所は、手ごたえとしるしがある時だけ集める（毎こま作らない）
  const wait = thingsGated(b, geo, vm, cam, model, v, L, sun, t, info);
  drawTouch(b, vm, info, opts.fx, v, now); drawMarks(b, vm, info, v);
  drawSeaFx(b, vm, info, model, info.wx, SE);
  if (info.crisis) { const s = info.crisis.signs, murk = Math.max(s.sea, s.heat * 0.5, s.air * 0.4, s.rock * 0.3); if (murk > 0.05) for (let y = 0; y < b.H; y += 2) for (let x = (y >> 1) & 1; x < b.W; x += 2) { const o = (y * b.W + x) * 4, a = murk * 0.3; b.d[o] += (70 - b.d[o]) * a; b.d[o + 1] += (78 - b.d[o + 1]) * a; b.d[o + 2] += (60 - b.d[o + 2]) * a; } } // 水がにごる
  sceneMove(b, info, t);
  if (wait) return dimWindow(b, info);
  return info;
}
// 開いたあとの絵づくり（things.js の artGate）：1こま ms をこえたら そのこまは あきらめて、窓はうすく暗いまま（次のこまで続きから・とっておいた絵は使いまわす）
function thingsGated(b, geo, vm, cam, model, v, L, sun, t, info) {
  if (!artGate.on) { drawThings(b, geo, vm, cam, model, v, L, sun, t, info); return false; }
  artGate.t0 = performance.now();
  artGate.inside = true;
  try { drawThings(b, geo, vm, cam, model, v, L, sun, t, info); artGate.on = false; return false; } catch (e) { if (e !== ART_WAIT) { artGate.on = false; throw e; } return true; } finally { artGate.inside = false; }
}
function dimWindow(b, info) {
  const d = b.d, L = info.L, H = b.H, W = b.W;
  for (let y = 0; y < H; y++) { const c = mix(L.zen, L.hor, Math.min(1, y / (H * 0.6))); for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; d[o] = c[0] * 0.32; d[o + 1] = c[1] * 0.32; d[o + 2] = c[2] * 0.32; } }
  info.boot = true; info.lights = [];
  return info;
}
// 景色のゆれ（1〜2ドット・窓わくと部屋はゆらさない）と、くだける終わりに景色が下へ流れる（コロニーが飛び立つ）
function sceneMove(b, info, t) {
  const dx = quakeOffset(info.quake, t), up = info.shatter > 0.6 ? Math.round(Math.min(1, (info.shatter - 0.6) / 0.28) ** 2 * b.H) : 0;
  const ds = info.descend ?? 1, dy = Math.max(up, ds < 1 ? Math.round((1 - ds) ** 3 * b.H) : 0); // 飛び立つ（下へ流れる）・降りる（下から上がってくる）
  info.shake = dx; info.lift = dy;
  if (info.under && dx && info.quake > 0.2) for (let i = 0; i < 10; i++) { const x = (i * 37 + Math.floor(t * 7)) % b.W, y = b.H - 2 - ((t * 8 + i * 3) % 12); const o = ((y | 0) * b.W + x) * 4; b.d[o] += (190 - b.d[o]) * 0.5; b.d[o + 1] += (180 - b.d[o + 1]) * 0.5; b.d[o + 2] += (150 - b.d[o + 2]) * 0.5; } // 揺れで砂が舞う
  shiftScene(b, dx, dy);
}
export function drawWindowGlow(ctx, info) {
  if (info.boot) return;
  if (info.sea) drawSeaGlow(ctx, info); else drawLandGlow(ctx, info);
  if (info.crisis || info.avert > 0 || info.shatter > 0) drawCrisisGlow(ctx, info);
}
