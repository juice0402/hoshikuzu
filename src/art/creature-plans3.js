// 生き物の体型 その3（ルール版21・12/14 しょーくん「生命の多様性」の③）：進化でだけ出る7つ。見た目だけ（しくみの体は もとの体型のまま＝creature.js の FORM_BASE）
//   クラゲ jelly・カタツムリ snail・多足 myriapod（ヤスデ／ダンゴムシ）・ヒトデ starfish・タコ octopus・カメ turtle・ヤドカリ hermit
//   描き方の約束は creature-plans.js と同じ（枠の中・1つの島・接地する体型は足もとが GROUND・光は左上）。tests/v21.test.mjs
//   見た目の変わり方（ヒレ・脚・首・殻・角）は この絵でも見える（tests/v11-view）：d.fin・d.legLen・d.neck・d.shellS・d.horn を描く
import { clamp } from '../core/rng.js';
import { ROLE } from './palette.js';
import { SIZE, GROUND, put, line, ellipse, poly, headStack, fitHorn, rim, cx, spread, lw } from './creature-plans.js';

const M = ROLE.MAIN, A = ROLE.ACCENT, L = ROLE.LIGHT, S = ROLE.SHADOW;
const SHELL = 10, AD = 11; // creature.js の C_ROLE（殻・奥の差し色。palette は partsPalette が足す）
const R = Math.round;
const ph4 = (p) => (((p.ph || 0) % 4) + 4) % 4;
const rad = (deg) => (deg * Math.PI) / 180;

// うずまき（殻）：中心 (x, y) から外へ・turns まわり・r まで（光は左上なので 左上から まき始める）
function spiral(g, x, y, r, turns, v, dir = 1) {
  const n = Math.max(8, R(turns * 14));
  let px = x, py = y;
  for (let i = 1; i <= n; i++) {
    const t = i / n, a = rad(-150 + dir * t * turns * 360), rr = r * t;
    const nx = x + Math.cos(a) * rr, ny = y + Math.sin(a) * rr;
    line(g, px, py, nx, ny, v);
    px = nx; py = ny;
  }
}
// 殻の色ぬり：楕円を SHELL で・上と左のふちは明るく（光は左上）
function shellBody(g, x, y, rx, ry, keep = () => true, fill = SHELL, lit = L) {
  for (let py = Math.floor(y - ry); py <= Math.ceil(y + ry); py++) for (let px = Math.floor(x - rx); px <= Math.ceil(x + rx); px++) {
    const dx = (px - x) / Math.max(rx, 0.5), dy = (py - y) / Math.max(ry, 0.5);
    if (dx * dx + dy * dy > 1 || !keep(px, py)) continue;
    const up = ((px - x) / Math.max(rx, 0.5)) ** 2 + ((py - 1 - y) / Math.max(ry, 0.5)) ** 2 > 1, left = ((px - 1 - x) / Math.max(rx, 0.5)) ** 2 + ((py - y) / Math.max(ry, 0.5)) ** 2 > 1;
    put(g, px, py, up || left ? lit : fill);
  }
}

// 殻に かくれる こま（p.hide・窓の得意技「かくれる」）：体型が描く物は 殻だけ・ひらいた所から 目が のぞく
function hideShell(g, x, sr, fill, lit, grooves) {
  const y = GROUND - sr + 0.5;
  shellBody(g, x, y, sr, sr, (px, py) => py <= GROUND, fill, lit);
  grooves(x, y);
  return y;
}

// ---- クラゲ（正面・地面につかない）：かさ（上だけの半円・ふちは ぎざぎざの差し色）・下に ゆれる細い触手と ひらひらの口の腕 ----
//   ただようこま p.flap：かさが ちぢむ（細く高く）→ ひらく。泳ぐこまも同じ（クラゲは かさで泳ぐ）。陸の窓では 空を ふわふわ（浮く体）
function jelly({ g, dna, d, p }) {
  const k = p.swim != null ? p.swim || 0 : p.flap || 0, x = 16;
  const rx0 = Math.min(5 + dna.bodyW * 3.5, 9), ry0 = Math.min(3.5 + dna.bodyH * 2.5, 6.5), rx = rx0 - k * 0.8, ry = ry0 + k * 0.7;
  const { o, up } = fitHorn({ horn: d.horn, crest: d.crest }, rx, ry, 10);
  const cy0 = Math.max(11, up + 3), cy = cy0 + (p.swim != null ? 0 : p.bob || 0);
  let wg = null;
  if (d.wing) { // 翼（ふつうは ない）：かさの両わきに 差し色の まるい ひれ
    const wr = d.wing * 0.5, wo = Math.min(rx + d.wing * 0.6, 13.5) - wr, wh = Math.max(1.5, d.wing * 0.3) + (p.flap || 0) * 0.5;
    ellipse(g, x - wo, cy - R(ry * 0.4), wr, wh, A); ellipse(g, x + wo, cy - R(ry * 0.4), wr, wh, A);
    wg = ['side', x, cy - R(ry * 0.4), wo, wr, wh];
  }
  if (d.fin) for (const s of [-1, 1]) poly(g, [[x + s * (rx - 1), cy - R(ry * 0.5)], [x + s * (rx - 1), cy], [cx(x + s * (rx + d.fin)), cy - R(ry * 0.3) + k]], A); // ヒレ：かさの わきに
  headStack(g, x, cy, rx, ry, o); // かさ（角・とさかは上に）
  for (let py = cy + 1; py <= Math.ceil(cy + ry) + 1; py++) for (let px = Math.floor(x - rx) - 1; px <= Math.ceil(x + rx) + 1; px++) if (g[py]?.[px] === M) g[py][px] = 0; // 下半分を けす＝かさ
  for (let px = R(x - rx) + 1; px <= R(x + rx) - 1; px++) put(g, px, cy, (px - R(x - rx)) % 2 ? A : M); // かさの ふち（すじ）
  for (let px = R(x - rx) + 1; px <= R(x + rx) - 1; px += 2) put(g, px, cy + 1, A); // ぎざぎざ
  for (const [dx, dy] of [[-0.55, -0.55], [-0.35, -0.75], [-0.7, -0.3]]) put(g, x + dx * rx, cy + dy * ry, L); // かさの つや（左上）
  const room = SIZE - 4 - cy0; // かさの下に のびる長さ（下へゆれても枠の中）
  const tn = clamp(d.tentN ?? 4, 4, 6), tl = Math.min(room, 4 + (d.tent || 3) * 1.1), ph = ph4(p);
  for (const i of spread(tn)) { // 細い触手：先へ いくほど ゆれる
    const x0 = x + i * (rx - 1.5);
    let px = x0, py = cy + 1;
    for (let s = 1; s <= tl; s++) { const nx = x0 + i * s * 0.12 + Math.sin(s * 0.9 + ph * 1.57 + i * 2) * Math.min(1, s * 0.25); line(g, px, py, nx, cy + 1 + s, A); px = nx; py = cy + 1 + s; }
  }
  const ol = Math.min(room - 1, 3 + R(dna.bodyH * 2) + (d.arm ? 2 : 0)); // ひらひらの 口の腕（まん中に2本・明るい色）
  for (const s of [-1, 1]) for (let j = 0; j <= ol; j++) { const xx = x + s * 0.8 + Math.sin(j * 1.2 + ph * 1.57 + (s > 0 ? 1.5 : 0)) * 0.9; put(g, xx, cy + 1 + j, d.arm ? M : L); if (j % 2 && j < ol) put(g, xx + s, cy + 1 + j, d.arm ? M : L); }
  if (d.tail >= 2) line(g, x, cy + 1, x + 0.5 + (p.sway || 0), Math.min(cy + 1 + Math.min(room, d.tail * 1.5), SIZE - 3), M);
  const by = cy - ry * 0.4, e = [x, by, rx, ry * 0.65];
  const sprout = [rim(x, cy, rx, ry, -0.3, -115), rim(x, cy, rx, ry, 0.3, -65), rim(x, cy, rx, ry, 0, -90), rim(x, cy, rx, ry, -0.65, -145), rim(x, cy, rx, ry, 0.65, -35)];
  const an = { side: false, float: true, body: e, head: e, legs: 0, horns: o.horn ? 2 : 0, wing: wg, tail: null, form: 'jelly' };
  return { eye: [x, cy - R(ry * 0.35), 2.2], area: [x - rx, cy - ry, x + rx, cy], sprout, an };
}

// ---- カタツムリ（横向き・頭は右）：ひくく長い あし（体）・背中に うずまきの殻（差し色）・頭に2本の目の つの ----
//   はうこま p.squash：のびる（-1）→ ちぢむ（1）。殻は 部位の殻（d.shellS）で大きく
function snail({ g, dna, d, p }) {
  const srH = Math.min(3.6 + dna.bodyH * 1.4 + (d.shellS || 0) * 2.4, 7.5);
  if (p.hide) { // からに かくれる
    const x = 14, y = hideShell(g, x, srH, A, L, (xx, yy) => spiral(g, xx + 0.3, yy + 0.3, srH - 0.8, 1.6, AD));
    const e = [x, y, srH, srH], an = { side: true, body: e, head: [x + srH * 0.5, y + srH * 0.4, 1.5, 1.5], legs: 99, horns: 0, hang: null, wing: null, tail: null, bug: 1, form: 'snail' };
    return { eye: [x + R(srH * 0.55), GROUND - 1, 1], area: [x - srH, y - srH, x + srH, GROUND], sprout: [rim(x, y, srH, srH, -0.3, -115), rim(x, y, srH, srH, 0.3, -65), rim(x, y, srH, srH, 0, -90), rim(x, y, srH, srH, -0.7, -145), rim(x, y, srH, srH, 0.7, -35)], an };
  }
  const sq = p.squash || 0, sw = p.swim || 0, bm = d.bm || 1, sr = srH, hr = 1.8 + dna.headSize * 1.1; // 殻は あしの うしろに のせ、頭は 殻の前へ（見た目の変わり方が 殻に かくれない）
  const fh = 2.2 + dna.bodyH * 1.2, fy = GROUND - R(fh * 0.5), x0 = 3 + R(sq * 0.5), scx = x0 + R(sr) + 1, scy = R(fy - 1 - sr * 0.85);
  const reach = Math.min((1.5 + dna.bodyW * 2.5) * bm, 4) - sq * 1.2, hx = Math.min(R(scx + sr + hr + reach), SIZE - 4 - R(hr)) + (p.step || 0), x1 = hx + 1; // あしの はし（うしろ・前）
  poly(g, [[x0, GROUND], [x0 + 2, fy - 1], [x1 - 1, fy - 1], [x1 + 1, GROUND]], M); // あし（うしろは細く）
  if (d.fin) for (let i = 0; i < 3; i++) { const fx = x0 + 3 + i * 4; poly(g, [[fx, fy - 1], [fx + 3, fy - 1], [fx + 1 - sw, fy - 2 - R(d.fin * 0.6)]], A); } // ヒレ（うみうしの ひらひら）
  if (d.tail) line(g, x0, GROUND, cx(x0 - R(d.tail * 0.5)), GROUND - 1, M);
  const po = d.po || 0, hy = R(fy - 1.5 - hr * 0.6 - Math.max(0, po * 0.5) - (d.neck ? Math.min(d.neck, 4) : 0));
  if (d.neck) line(g, hx - 1, fy - 1, hx - 1, hy, M, 2); // 首（ルール版13：のびると 頭が上へ）
  const { o } = fitHorn({ horn: d.horn, crest: d.crest, side: true }, hr, hr, hy - 3);
  headStack(g, hx, hy, hr, hr, o);
  const st = 3 + R(dna.headSize * 2), wob = sq; // 目の つの（2本・先が明るい）
  for (const [dx, v, t] of [[-0.5, S, AD], [0.8, M, A]]) { const bx = hx + dx, by = hy - R(hr) + 1, tx = bx + 1 + (dx > 0 ? 1 : 0) + wob * 0.5, ty = by - st; line(g, bx, by, tx, ty, v); put(g, tx, ty, t); }
  ellipse(g, scx, scy, sr, sr, A); // 殻
  spiral(g, scx + 0.3, scy + 0.3, sr - 0.8, 1.6, AD);
  for (const [dx, dy] of [[-0.55, -0.6], [-0.7, -0.35], [-0.3, -0.8]]) put(g, scx + dx * sr, scy + dy * sr, L); // 殻の つや
  const sprout = [rim(scx, scy, sr, sr, -0.3, -115), rim(scx, scy, sr, sr, 0.3, -65), rim(scx, scy, sr, sr, 0, -90), rim(scx, scy, sr, sr, -0.7, -145), [hx, hy - R(hr) + 1, -80]];
  const an = { side: true, body: [scx, scy, sr, sr], head: [hx, hy, hr, hr], legs: 99, horns: o.horn ? 1 : 0, hang: null, wing: null, tail: d.tail ? [x0, GROUND, cx(x0 - R(d.tail * 0.5)), GROUND - 1] : null, bug: 1, form: 'snail' };
  return { eye: [hx + 0.6, hy, 1.2], area: [x0, scy - sr, x1, GROUND], sprout, an };
}

// ---- 多足（横向き・頭は右）：まるい節が ならんだ ひくい体（はばが広いと ダンゴムシ・細いと ヤスデ）・節ごとに 小さな脚・2本の触角 ----
//   歩くこま：脚が 波のように 交互に上がる
function myriapod({ g, dna, d, p }) {
  if (p.hide) { // まるくなる（ダンゴムシ）：節の すじが 外へ ならぶ たま
    const rb = Math.min(3.5 + dna.bodyW * 2 + dna.bodyH * 1.2, 7), x = 16, y = GROUND - rb + 0.5;
    ellipse(g, x, y, rb, rb, M);
    for (let k = 0; k < 5; k++) { const a = rad(-160 + k * 34); line(g, R(x + Math.cos(a) * rb * 0.25), R(y + Math.sin(a) * rb * 0.25), R(x + Math.cos(a) * (rb - 0.6)), R(y + Math.sin(a) * (rb - 0.6)), S); }
    const e = [x, y, rb, rb], an = { side: true, body: e, head: [x + rb * 0.6, y + rb * 0.3, 1.5, 1.5], legs: 99, horns: 0, hang: null, wing: null, tail: null, bug: 1, form: 'myriapod' };
    return { eye: [x + R(rb * 0.55), R(y + rb * 0.45), 1], area: [x - rb, y - rb, x + rb, GROUND], sprout: [rim(x, y, rb, rb, -0.3, -115), rim(x, y, rb, rb, 0.3, -65), rim(x, y, rb, rb, 0, -90), rim(x, y, rb, rb, -0.7, -145), rim(x, y, rb, rb, 0.7, -35)], an };
  }
  const wide = dna.bodyW >= 0.55, rs = Math.min(wide ? 2.6 + dna.bodyH * 1.4 : 1.8 + dna.bodyH * 1, wide ? 4 : 2.8), gap = rs * (wide ? 1.15 : 1.35), bm = d.bm || 1;
  const n = clamp(R(((wide ? 5 : 7) + dna.bodyW * 2) * bm), 4, 10), leg = clamp(d.legLen ? 1 + R(d.legLen * 0.45) : 2, 2, 5), cy0 = GROUND - leg - R(rs); // 脚の長さ（見た目の変わり方「あし」が見える）
  let len = gap * (n - 1); const room = SIZE - 7 - 2 * rs; const gp = len > room ? gap * room / len : gap; len = gp * (n - 1);
  const xs = 4 + rs, ph = ph4(p), segs = [];
  for (let i = 0; i < n; i++) segs.push([xs + i * gp, cy0 - (wide ? 0 : R(Math.sin(i * 0.9 + ph * 1.57) * 0.6)) + (p.bob || 0)]);
  const hn = d.neck ? Math.min(d.neck, 4) : 0, [hx, hy0] = segs[n - 1], hy = hy0 - hn; // 首：頭を もたげる
  for (let i = 0; i < n - 1; i++) { // 脚（節ごとに1本・奥に もう1本）
    const [sx, sy] = segs[i], upk = (i + ph) % 2 === 0 && (p.step || 0) !== 0, y0 = R(sy + rs * 0.5);
    line(g, sx + 1, y0, sx + 1.5, upk ? GROUND : GROUND - 1, S); // 奥の脚
    line(g, sx - 0.5, y0, sx - 1, upk ? GROUND - 1 : GROUND, M, d.lw > 0 ? 2 : 1); // 手前の脚
  }
  if (d.fin) for (let i = 1; i < n - 1; i += 2) { const [sx, sy] = segs[i]; poly(g, [[sx - 1, sy - rs + 1], [sx + 1, sy - rs + 1], [sx, sy - rs - R(d.fin * 0.6)]], A); }
  if (d.tail) line(g, xs - rs + 1, segs[0][1], cx(xs - rs - R(d.tail * 0.4)), segs[0][1] - 1, M);
  for (let i = 0; i < n - 1; i++) { const [sx, sy] = segs[i]; ellipse(g, sx, sy, rs, rs, M); }
  for (let i = 1; i < n - 1; i++) { const [sx, sy] = segs[i]; line(g, R(sx - gp * 0.5), R(sy - rs * 0.7), R(sx - gp * 0.5), R(sy + rs * 0.6), S); } // 節の さかいめ
  if (hn) line(g, hx - 0.5, hy0, hx - 0.5, hy, M, 2);
  const hr = Math.min(rs + 0.3 + dna.headSize * 0.6, 4.2);
  const { o } = fitHorn({ horn: d.horn, crest: d.horn ? Math.min(d.crest, 2) : d.crest, side: true }, hr, hr, hy - 3); // とさかは 角を かくさない高さ
  headStack(g, hx + 0.5, hy, hr, hr, o);
  const al = 3 + R(dna.headSize * 2); // 触角
  for (const [dx, v] of [[0, S], [1, AD]]) { const x0 = hx + 0.5 + hr * 0.55 + dx * 0.5, y0 = hy - R(hr * 0.55) + dx, tx = cx(x0 + 3 + (p.step || 0) * 0.5), ty = y0 - al + 1; line(g, x0, y0, tx, ty, v); } // 顔の前から（角と かさならない）
  const mid = segs[R((n - 1) / 2)], body = [mid[0], mid[1], len / 2 + rs, rs];
  const sprout = segs.slice(0, 5).map(([sx, sy], i) => [sx, sy - rs + 1, -90 - (i % 2 ? 25 : -25)]);
  const an = { side: true, body, head: [hx + 0.5, hy, hr, hr], legs: 99, horns: o.horn ? 1 : 0, hang: null, wing: null, tail: d.tail ? [xs - rs + 1, segs[0][1], cx(xs - rs - R(d.tail * 0.4)), segs[0][1] - 1] : null, bug: 1, form: 'myriapod' };
  return { eye: [hx + 1.2, hy - 0.3, 1.2], area: [xs - rs, cy0 - rs, hx + hr, GROUND], sprout, an };
}

// ---- ヒトデ（正面・立っている）：5本の うで（下の2本で立つ）・まん中に顔・うでに つぶつぶ ----
//   はうこま：下の うでを交互に上げて ゆっくり歩く・上の うでが ゆれる
function starfish({ g, dna, d, p }) {
  const x = 16, la = Math.min(5.5 + dna.bodyW * 2.5 + (d.arm ? 1 : 0), 9.5), wa = 1.8 + dna.bodyH * 1.3, ph = ph4(p), sq = p.squash || p.swim || 0;
  const cy = GROUND - R(la * 0.81) - 0.5;
  const arms = [-90, -18, 54, 126, 198].map((deg, i) => deg + (i >= 2 && i <= 3 ? 0 : sq * 6 * (i === 0 ? 1 : i === 1 ? -1 : 1)));
  if (d.fin) for (let i = 0; i < 5; i++) { const a0 = rad(arms[i]), a1 = rad(arms[(i + 1) % 5]), am = (a0 + a1) / 2; if (i === 2) continue; poly(g, [[x + Math.cos(a0) * la * 0.45, cy + Math.sin(a0) * la * 0.45], [x + Math.cos(am) * (la * 0.35 + d.fin * 0.6), cy + Math.sin(am) * (la * 0.35 + d.fin * 0.6)], [x + Math.cos(a1) * la * 0.45, cy + Math.sin(a1) * la * 0.45]], A); } // ヒレ：うでの あいだの まく
  const tips = [];
  arms.forEach((deg, i) => {
    const a = rad(deg), lift = (i === 2 && (p.step || sq) > 0) || (i === 3 && (p.step || sq) < 0) ? 1 : 0; // 下の うで：交互に上げる
    let tx = x + Math.cos(a) * la, ty = cy + Math.sin(a) * la - lift;
    if (i === 2 || i === 3) ty = GROUND - lift;
    tx = cx(tx); ty = Math.max(2, ty);
    const px = -Math.sin(a) * wa, py = Math.cos(a) * wa;
    poly(g, [[x + px, cy + py], [x - px, cy - py], [tx, ty]], M);
    tips.push([tx, ty, a]);
  });
  const { o } = fitHorn({ horn: d.horn, crest: d.crest }, wa + 1.2, wa + 1.2, cy - la - 1);
  headStack(g, x, cy, wa + 1.4, wa + 1.2, o);
  const pl = d.shellS ? (d.shellS >= 0.6 ? [0.3, 0.5, 0.7, 0.85] : [0.35, 0.6, 0.8]) : [0.45, 0.7];
  tips.forEach(([tx, ty], i) => { for (const t of pl) { const bx = x + (tx - x) * t, by = cy + (ty - cy) * t; put(g, bx, by, d.shellS ? SHELL : i < 2 ? L : A); if (d.shellS) put(g, bx + 1, by, d.shellS >= 0.6 ? L : SHELL); } }); // つぶつぶ（殻があると かたい板）
  const e = [x, cy, la * 0.75, la * 0.75];
  const sprout = [[x, R(cy - la) + 1, -90], [tips[1][0] - 1, tips[1][1], -30], [tips[4][0] + 1, tips[4][1], -150], [x - 2, cy - 2, -115], [x + 2, cy - 2, -65]];
  const an = { side: false, body: e, head: [x, cy, wa + 1.4, wa + 1.2], legs: 99, horns: o.horn ? 2 : 0, hang: null, wing: null, tail: null, form: 'starfish' };
  return { eye: [x, cy - 0.5, 2], area: [x - la, cy - la, x + la, GROUND], sprout, an };
}

// ---- タコ（正面）：大きな まるい頭・下に 6〜8本の うで（地面を はい、先は くるん）・うでの すいばん ----
//   はうこま：うでが 広がる・ちぢむ。泳ぐこま：うでを そろえて ふる
function octopus({ g, dna, d, p }) {
  const x = 16, sq = p.squash || 0, sw = p.swim || 0, ph = ph4(p);
  const rx = Math.min(4.2 + dna.bodyW * 2.6, 7), ry = Math.min(4.5 + dna.bodyH * 2.5, 7.2), al = 3 + (d.arm ? 1 : 0) + R((d.tent || 0) * 0.3);
  const cy = GROUND - al - R(ry * 0.6) + (sq > 0 ? 1 : 0);
  const { o } = fitHorn({ horn: d.horn, crest: d.crest }, rx, ry, cy - 2);
  if (d.fin) for (const s of [-1, 1]) ellipse(g, x + s * (rx - 0.5), cy - R(ry * 0.6), Math.max(1.5, d.fin * 0.5), Math.max(1.2, d.fin * 0.35) + (p.flap || sw) * 0.3, A); // ヒレ（耳のような）
  const n = clamp(d.tentN ? d.tentN + 2 : 6, 6, 8), spreadK = 1 - sq * 0.25;
  spread(n).forEach((i, j) => { // うで：頭の下から外へ・地面にそって先は くるん
    const bx = x + i * rx * 0.55, by = cy + R(ry * 0.55), out = i * (rx * 0.6 + al * 1.3) * spreadK, ex = cx(x + out), ey = GROUND;
    const wv = sw ? (j % 2 ? sw : -sw) : 0, back = j % 2 === 1 && Math.abs(i) < 0.9;
    line(g, bx, by, bx + (ex - bx) * 0.5 + wv, (by + ey) / 2, back ? S : M, 2);
    line(g, bx + (ex - bx) * 0.5 + wv, (by + ey) / 2, ex, ey, back ? S : M);
    const curl = i < 0 ? -1 : 1, up = (j + ph) % 3 === 0 ? 2 : 1;
    if (Math.abs(i) > 0.2) { put(g, cx(ex + curl), ey - 1, back ? S : M); if (up > 1) put(g, cx(ex + curl), ey - 2, back ? S : M); }
    if (!back && Math.abs(i) > 0.4) put(g, bx + (ex - bx) * 0.7, (by + ey) / 2 + 2, L); // すいばん
  });
  headStack(g, x, cy, rx, ry, o);
  for (const [dx, dy] of [[-0.55, -0.55], [-0.35, -0.72]]) put(g, x + dx * rx, cy + dy * ry, L); // 頭の つや
  const sprout = [rim(x, cy, rx, ry, -0.3, -115), rim(x, cy, rx, ry, 0.3, -65), rim(x, cy, rx, ry, 0, -90), rim(x, cy, rx, ry, -0.65, -145), rim(x, cy, rx, ry, 0.65, -35)];
  const e = [x, cy, rx, ry], an = { side: false, body: e, head: e, legs: 99, horns: o.horn ? 2 : 0, hang: null, wing: null, tail: null, form: 'octopus' };
  return { eye: [x, cy + R(ry * 0.15), 2.4], area: [x - rx, cy - ry, x + rx, cy + ry], sprout, an };
}

// ---- カメ（横向き・頭は右）：こんもりした こうら（もようは六角のすじ・ふちは明るい帯）・みじかい太い脚・首と頭・小さな しっぽ ----
//   歩くこま：前と うしろの脚を交互に。ヒレ（d.fin）があると 前脚は ウミガメの大きな ヒレ
function turtle({ g, dna, d, p }) {
  const bm = d.bm || 1, sw = p.swim || 0, leg = clamp(R((d.legLen || 2) * 0.5) + 1, 2, 4);
  const rx = Math.min((6 + dna.bodyW * 3) * bm, 10), ry = Math.min(4.5 + dna.bodyH * 2.5 + (d.shellS || 0) * 1.8, 9), bx = 14, base = p.hide ? GROUND - 1 : GROUND - leg, by = base + (p.hide ? 0 : p.bob || 0);
  if (p.hide) { // こうらに 首と あしを ひっこめる
    shellBody(g, bx, by, rx, ry, (px, py) => py <= by);
    for (let px = R(bx - rx) + 1; px <= R(bx + rx) - 1; px++) { put(g, px, by, A); put(g, px, GROUND, SHELL); }
    const e = [bx, by - ry * 0.45, rx, ry * 0.6], an = { side: true, body: e, head: [R(bx + rx) - 1, by - 1, 1.5, 1.5], legs: 99, horns: 0, hang: null, wing: null, tail: null, form: 'turtle' };
    return { eye: [R(bx + rx) - 2, by - 1, 1], area: [bx - rx, by - ry, bx + rx, GROUND], sprout: [rim(bx, by, rx, ry, -0.4, -120), rim(bx, by, rx, ry, 0.1, -95), rim(bx, by, rx, ry, -0.75, -150), rim(bx, by, rx, ry, 0.5, -75), rim(bx, by, rx, ry, 0.8, -50)], an };
  }
  const lx = [bx - rx * 0.6, bx + rx * 0.5], W = lw(d, 2);
  for (const [i, x0] of lx.entries()) { // 奥の脚（1段暗く）
    const off = (i ? 1 : -1) * (p.step || 0);
    line(g, x0 + 1.5, by, x0 + 1.5 - off * 0.5, off < 0 ? GROUND - 1 : GROUND, S, W);
  }
  if (d.tail) line(g, R(bx - rx) + 1, by - 1, cx(R(bx - rx) - 1 - R(d.tail * 0.35)), by + 0 + sw, M); else poly(g, [[R(bx - rx) + 1, by - 2], [R(bx - rx) + 1, by], [R(bx - rx) - 1, by]], M); // しっぽ
  const hr = 1.8 + dna.headSize * 1.2, nk = d.neck ? Math.min(d.neck, 6) : 0, po = d.po || 0;
  const hx = Math.min(R(bx + rx + hr * 0.8 + nk * 0.4), Math.floor(29.5 - hr)), hy = Math.max(R(by - ry * 0.45 - nk * 0.8 - po), 3 + R(hr));
  line(g, R(bx + rx) - 2, by - 1, hx - 1, hy + 1, M, d.lw > 0 ? 3 : 2); // 首
  const { o } = fitHorn({ horn: d.horn, crest: d.crest, side: true }, hr * 1.1, hr, hy - 3);
  headStack(g, hx, hy, hr * 1.15, hr, o);
  for (const [i, x0] of lx.entries()) { // 手前の脚・前は ヒレにも
    const off = (i ? -1 : 1) * (p.step || 0);
    if (i && d.fin) { poly(g, [[x0 - 1, by - 1], [x0 + 2, by - 1], [x0 + 2 + R(d.fin * 0.7) + sw, Math.min(GROUND, by + 1 + R(d.fin * 0.5))]], M); continue; }
    line(g, x0, by - 1, x0 + off * 0.5, off > 0 ? GROUND - 1 : GROUND, M, W + 1);
  }
  shellBody(g, bx, by, rx, ry, (px, py) => py <= by); // こうら（上の半分）
  const cells = rx >= 8 ? 3 : 2; // 六角の すじ
  for (let c = 0; c < cells; c++) { const cx0 = bx - rx * 0.55 + (c + 0.5) * (rx * 1.1 / cells); line(g, R(cx0 - 1), R(by - ry * 0.55), R(cx0 + 1), R(by - ry * 0.55), S); line(g, R(cx0 - 1), R(by - ry * 0.55), R(cx0 - 2), by - 1, S); }
  for (let px = R(bx - rx) + 1; px <= R(bx + rx) - 1; px++) put(g, px, by, A); // ふちの帯
  for (let px = R(bx - rx * 0.75); px <= R(bx + rx * 0.7); px++) if (!g[by + 1]?.[px] || g[by + 1][px] === S) put(g, px, by + 1, SHELL); // おなかの こうら
  const sprout = [rim(bx, by, rx, ry, -0.4, -120), rim(bx, by, rx, ry, 0.1, -95), rim(bx, by, rx, ry, -0.75, -150), rim(bx, by, rx, ry, 0.5, -75), [hx, hy - R(hr) + 1, -95]];
  const an = { side: true, body: [bx, by - ry * 0.45, rx, ry * 0.6], head: [hx, hy, hr * 1.15, hr], legs: 99, horns: o.horn ? 1 : 0, hang: [hx, hy + R(hr) - 1, hr * 0.5], wing: null,
    tail: d.tail ? [R(bx - rx) + 1, by - 1, cx(R(bx - rx) - 1 - R(d.tail * 0.35)), by + sw] : null, form: 'turtle' };
  return { eye: [hx + R(hr * 0.3), hy - R(hr * 0.25), 1.3], area: [bx - rx, by - ry, bx + rx, by], sprout, an };
}

// ---- ヤドカリ（横向き・頭は右）：かりた うずまき貝（殻の色・とがった先は 左上）・前に大きな はさみ・目の つの・細い脚 ----
//   歩くこま：脚を交互に・はさみが ひらく・とじる
function hermit({ g, dna, d, p }) {
  const ph = ph4(p), sw = p.swim || 0, leg = clamp(d.legLen ? 2 + R(d.legLen * 0.4) : 2, 2, 4);
  const sr = Math.min(4.2 + dna.bodyW * 1.8 + (d.shellS || 0) * 2, 8);
  if (p.hide) { // 貝に もぐる：はさみの先と 目だけ
    const x = 15, y = GROUND - sr + 0.5;
    poly(g, [[x - sr * 0.4, y - sr * 0.75], [x - sr * 0.95, y - sr * 0.95 - 1.5], [x - sr * 0.85, y - sr * 0.3]], L);
    shellBody(g, x, y, sr, sr, (px, py) => py <= GROUND, L, L);
    spiral(g, x + 0.5, y + 0.3, sr - 0.8, 1.4, S, -1);
    put(g, R(x + sr) - 1, GROUND - 1, M); put(g, R(x + sr), GROUND - 1, M); // はさみの先
    const e = [x, y, sr, sr], an = { side: true, body: e, head: [x + sr * 0.6, y + sr * 0.4, 1.5, 1.5], legs: 99, horns: 0, hang: null, wing: null, tail: null, bug: 1, form: 'hermit' };
    return { eye: [R(x + sr * 0.6), GROUND - 2, 1], area: [x - sr, y - sr, x + sr, GROUND], sprout: [rim(x, y, sr, sr, -0.3, -115), rim(x, y, sr, sr, 0.3, -65), rim(x, y, sr, sr, 0, -90), rim(x, y, sr, sr, -0.7, -145), rim(x, y, sr, sr, 0.7, -35)], an };
  }
  const scx = R(Math.max(sr + 2.5, 11 - sr * 0.3)), scy = GROUND - R(sr) - leg + 2 + (p.bob || 0);
  poly(g, [[scx - sr * 0.4, scy - sr * 0.75], [scx - sr * 0.95, scy - sr * 0.95 - 1.5], [scx - sr * 0.85, scy - sr * 0.3]], L); // とがった先（左上）
  shellBody(g, scx, scy, sr, sr, () => true, L, L); // かりた 貝（明るい色）・体は 貝の口から 前へ出る（先に描く）
  spiral(g, scx + 0.5, scy + 0.3, sr - 0.8, 1.4, S, -1);
  for (let i = 0; i < 3; i++) put(g, scx - sr * 0.2 + i, scy + sr - 1.2 - i * 0.4, SHELL); // 貝の かげ（右下）
  const bx = R(scx + sr * 0.8), by = R(scy + sr * 0.35), hr = 1.6 + dna.headSize * 0.9; // 体の出る所（貝の口）
  for (let i = 0; i < 3; i++) { // 脚（細い・ひざで まがる）
    const x0 = bx + 1 + i * 2, up = (p.step || 0) !== 0 && (i + ph) % 2 === 0, kx = x0 + 2, ky = by + 1;
    line(g, x0, by, kx, ky - 1, i === 1 ? S : M); line(g, kx, ky - 1, kx + 1, up ? GROUND - 1 : GROUND, i === 1 ? S : M);
  }
  ellipse(g, bx + 1.5, by - 0.5, 3, 2.2, M); // 体
  if (d.fin) poly(g, [[bx, by - 1], [bx + 3, by - 1], [bx - 1 - sw, by - 2 - R(d.fin * 0.8)]], A); // ヒレ（体の上に うしろへ）
  const hx = Math.min(bx + 3 + R(hr) + (d.neck ? Math.min(d.neck, 3) : 0), SIZE - 4 - R(hr)), hy = by - 2 - (d.po > 0 ? 1 : 0);
  const { o } = fitHorn({ horn: d.horn, crest: d.horn ? Math.min(d.crest, 2) : d.crest, side: true }, hr, hr, hy - 4);
  headStack(g, hx, hy, hr, hr, o);
  for (const [dx, v] of [[-1, S], [0, M]]) { const tx = hx + dx - 1, ty = hy - R(hr) - 2 - R(dna.headSize); line(g, hx + dx, hy - R(hr) + 1, tx, ty, v); } // 目の つの（少し うしろへ・角と かさならない）
  const al = 4 + R(dna.headSize * 2); line(g, hx + 1, hy, cx(hx + 1 + al), hy - 2 - (p.step || 0), S); // 長い触角
  const cs = 2 + (d.arm ? d.arm * 0.35 : 0.4), ccx = Math.min(hx + 1 + R(cs * 0.5), SIZE - 4 - R(cs)), ccy = by + 1, open = ph === 1 || ph === 3 ? 1 : 0; // 大きな はさみ
  line(g, bx + 2, by + 1, ccx - 1, ccy, M, 2);
  ellipse(g, ccx, ccy, cs, Math.max(1.2, cs * 0.8), M);
  poly(g, [[ccx + cs - 0.5, ccy - 1], [cx(ccx + cs + 2), ccy - 1 - open], [ccx + cs, ccy]], M); put(g, cx(ccx + cs + 1), ccy + open, A);
  const sprout = [rim(scx, scy, sr, sr, -0.3, -115), rim(scx, scy, sr, sr, 0.3, -65), rim(scx, scy, sr, sr, 0, -90), rim(scx, scy, sr, sr, -0.7, -145), [hx, hy - R(hr) + 1, -80]];
  const an = { side: true, body: [scx, scy, sr, sr], head: [hx, hy, hr, hr], neck: [scx, scy, sr, sr], legs: 99, horns: o.horn ? 1 : 0, hang: null, wing: null, tail: null, bug: 1, form: 'hermit' }; // えりは 貝の ふちに（頭のまわりは 体と貝で うまる）
  return { eye: [hx + 0.6, hy - 0.2, 1.2], area: [scx - sr, scy - sr, hx + hr, GROUND], sprout, an };
}

export const PLANS3 = { jelly, snail, myriapod, starfish, octopus, turtle, hermit };
