// コロニーの窓から見た地上（04 の 7）。テラリアの「生成の順番」のように、決まった順に重ねる：
//   設計図（land/model.js：しくみの値 → バイオームと景色のパラメータ）
//   → 地形（land/terrain.js：山・丘・地面・水・岸。横に広く作ってとっておく）→ 光を当てた背景（3秒ごと）
//   → 毎こま：画面へ重ねる（遠い所と近い所がゆっくりずれる）→ 空の天体・雲・浮く島 → 水面・雲の影 → ゆれる草 → 植物・建物・生き物（奥から・奥ほど小さく）
//   → 雨・雪 → 地平のゆらぎ → ガラスの上（雨つぶ・霜）
// 光の層（なめらか）は drawWindowGlow（land/glow.js）。しくみの状態（view）は読むだけ
import { landModel } from './land/model.js';
import { dayPhase, sunAt, lightAt, drawSkyBodies, sunVisible, makeClouds, drawClouds } from './land/sky.js';
import { buildLand, buildLandSteps, lightLand, composeLand } from './land/terrain.js';
import { drawWater } from './land/water.js';
import { drawThings, warmThings } from './land/things.js';
import { weatherAt, drawPrecip, drawHeat, drawGlass } from './land/weather.js';
import { drawBlades, drawCloudShadows } from './land/wind.js';
import { makeIslands, drawIslands } from './land/islands.js';
import { drawLandGlow } from './land/glow.js';
import { skyBodies } from './space.js';
import { seasonNow, seasonAtMs, seasonLand, seasonLandSteps, needSeasonLand, drawSeasonFx } from './land/season.js';
import { drawTouch, drawMarks, touchActive } from './land/touch.js';
import { orbitOf, marksOf } from './land/life.js';
import { seaFloorSteps, seaLight, drawSeaFx, drawSeaGlow } from './land/sea.js';

// 横のゆとり・ずれの大きさ（手前）・ひと往復の秒。12/9 しょーくん「コロニーは地面に置いてあって、定点で見ている」→ ずれは 0（景色は動かない。雲・浮かぶ島・生き物だけが動く）
const M = 7, DRIFT = 0, DRIFT_SEC = 80;
let geo = null, lit = null, litKey = '', clouds = null, cloudKey = '', vm = null, islands = [];
const slotSeason = new Map();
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
  ph = 'islands'; const isl = model.under ? [] : makeIslands(model, g.W, g.HZ); yield;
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
function runJob() {
  const t0 = performance.now();
  while (job && performance.now() - t0 < BUDGET) {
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
  const first = !geo || geo.W !== GW || geo.H !== b.H; // はじめて・画面の大きさが変わった時だけ、その場で作る
  if (first) { geo = model.under ? runAll(seaFloorSteps(model, GW, b.H)) : buildLand(model, GW, b.H); debugScene.geo++; lit = new Uint8ClampedArray(geo.W * b.H * 4); litKey = ''; islands = model.under ? [] : makeIslands(model, geo.W, geo.HZ); job = null; }
  if (!vm || vm.length !== b.W * b.H) vm = new Uint8Array(b.W * b.H);
  const orb = orbitOf(v, model.where), fix = { season: opts.season, year: opts.year }, SE0 = seasonNow(now, model, orb, fix);
  // 海の底：季節は弱め（雪も落ち葉もなし）・寒い冬は水面が氷でふさがる
  const under = model.under, seaIce = under ? Math.max(0, Math.min(1, (-SE0.t - 0.4) * 2)) * Math.max(0, Math.min(1, (20 - model.tT) / 20)) : 0;
  const SE = under ? { ...SE0, snow: 0, ice: 0, falling: 0, flowers: 0, spring: SE0.spring * 0.4, summer: SE0.summer * 0.4, autumn: SE0.autumn * 0.4, winter: SE0.winter * 0.4, tone: '0,0,0,0,0', key: `sea|${Math.round(seaIce * 8)}` } : SE0;
  const seasonFx = (ms) => { if (ms === now) return SE; const k = `${model.key}|${orb.key}|${opts.season}|${opts.year}|${ms}`; if (!slotSeason.has(k)) { if (slotSeason.size > 8) slotSeason.clear(); slotSeason.set(k, seasonAtMs(ms, model, orb, fix)); } return slotSeason.get(k); }; // 天気の枠の季節（枠ごとにとっておく）
  if (first && seasonLand(geo, model, SE)) debugScene.season++; // 季節の見た目が変わった時だけ、地形の色をぬりなおす（ふだんは下の仕事で少しずつ）
  const phase = opts.phase ?? dayPhase(now, model), sun = sunAt(phase, SE.day), wx = weatherAt(model, now, opts.fx, seasonFx);
  const L = under ? seaLight(lightAt(model, sun, wx), model, seaIce) : lightAt(model, sun, wx);
  // 背景の光は、時間が 1/240 日（3秒）進むか、くもり具合が変わるたびにぬりなおす
  const k = `${gk}|${Math.floor(phase * 240)}|${Math.round(wx.over * 8)}|${Math.round(wx.heat * 4)}`;
  cur.L = L; cur.v = v; cur.k = k;
  if (first || litKey === '') { lightLand(geo, model, L, lit); litKey = k; debugScene.light++; }
  if (job && job.kind === 'geo' && job.key !== gk) job = null; // 作っている間に設計図がまた変わった（もどった）
  if (!job && geo.key !== gk) {
    const key = gk;
    job = { kind: 'geo', key, it: geoJob(model, GW, b.H, SE, (g, l2, isl) => { if (g.W === GW && g.H === b.H) { geo = g; lit = l2; islands = isl; litKey = cur.k.startsWith(key) ? cur.k : ''; debugScene.geo++; } }) };
  } else if (!job && (needSeasonLand(geo, SE) || k !== litKey)) {
    const season = needSeasonLand(geo, SE);
    job = { kind: 'lit', it: litJob(geo, model, season ? SE : null, () => { litKey = k; debugScene.light++; if (season) debugScene.season++; }) };
  }
  runJob();
  const drift = Math.sin((t / DRIFT_SEC) * Math.PI * 2), cam = { M, shift: (kk) => Math.round(DRIFT * kk * drift) };
  cam.x = (gx, z) => gx - M + cam.shift(0.35 + 0.65 * z);
  composeLand(geo, lit, b, vm, cam, L);
  const view = { W: b.W, H: b.H, HZ: geo.HZ, mask: vm }; // 空の天体・雲は画面の種類で「空の所」にだけ描く
  const info = { under, seaIce, W: b.W, H: b.H, HZ: geo.HZ, L, model, sun, phase, t, wx, lights: [], moons: [], mut: Math.max(wx.mutate, (v.planet.mutagen || 0) * 0.7), season: SE, lite: !!opts.lite, aurora: SE.day < 0.06 ? 0.55 * (1 - SE.day / 0.06) : 0 }; // 極夜はオーロラ
  if (under) return drawSeaRest(b, geo, vm, cam, model, v, L, sun, t, info, opts, now, SE);
  info.sunVis = sunVisible(view, model, sun);
  info.moons = drawSkyBodies(b, view, model, L, sun, skyBodies(`${seed}:${v.planet.name}`, v.planet.moons || []), t);
  const ck = `${model.key}|${b.W}|${Math.round(wx.over * 4)}`;
  if (cloudKey !== ck) { clouds = makeClouds(model, b.W, geo.HZ, wx.over); cloudKey = ck; debugScene.clouds++; }
  drawClouds(b, view, clouds, L, model, t);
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
  info.wantTowns = touchActive(opts.fx, now) || marksOf(v).length > 0; // 町の場所は、手ごたえとしるしがある時だけ集める（毎こま作らない）
  drawThings(b, geo, vm, cam, model, v, L, sun, t, info);
  drawTouch(b, vm, info, opts.fx, v, now); drawMarks(b, vm, info, v); // 押した手ごたえ・あとから来る効き目のしるし（ルール版9）
  drawSeasonFx(b, SE, L, t, geo.HZ, model.fixed.wind, opts.lite); // 秋の落ち葉
  // 汚れ：茶色いもや（網の目）
  const smog = model.smog;
  if (smog > 0.15) for (let y = 0; y < b.H; y += 2) for (let x = (y >> 1) & 1; x < b.W; x += 2) { const o = (y * b.W + x) * 4, a = smog * 0.35; b.d[o] += (120 - b.d[o]) * a; b.d[o + 1] += (108 - b.d[o + 1]) * a; b.d[o + 2] += (88 - b.d[o + 2]) * a; }
  drawPrecip(b, vm, L, wx, t);
  drawHeat(b, geo.HZ, wx, t);
  drawGlass(b, L, wx, t);
  return info;
}

// 海の底の窓のつづき（空の天体・雲・浮く島・水面・雨と雪・ガラスの雨つぶはなし）
function drawSeaRest(b, geo, vm, cam, model, v, L, sun, t, info, opts, now, SE) {
  info.sunVis = 0; info.sea = true;
  drawBlades(b, geo, vm, cam, info.wx, t, SE); // ゆれる海草
  info.wantTowns = touchActive(opts.fx, now) || marksOf(v).length > 0; // 町の場所は、手ごたえとしるしがある時だけ集める（毎こま作らない）
  drawThings(b, geo, vm, cam, model, v, L, sun, t, info);
  drawTouch(b, vm, info, opts.fx, v, now); drawMarks(b, vm, info, v);
  drawSeaFx(b, vm, info, model, info.wx, SE);
  return info;
}
export function drawWindowGlow(ctx, info) { if (info.sea) drawSeaGlow(ctx, info); else drawLandGlow(ctx, info); }
