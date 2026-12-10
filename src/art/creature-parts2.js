// 体の部位 その2（ルール版14・12/10 しょーくん「生き物をふやす」）：背中の板・光る器官・頭が2つ。creature.js の addParts から呼ぶ
//   (ly, c, h)：ly の near／far は体のうしろ（far は1段暗く）・mid は体のうしろで翼より前・front は体の前。c = { g, a, p, k, q, plan }
//   h は creature.js の道具（rowPts 表面の点・surf 表面・SC 縮める段・EYE_AT 体の場所・NECKY 首が描かれる体型）
import { ROLE } from './palette.js';
import { put, line, ellipse, poly } from './creature-plans.js';

const { MAIN: M, LIGHT: LI, SHADOW: SH, ACCENT: AC, GLOW: GW, EYE } = ROLE;
const AD = 11; // 奥の差し色（creature.js の C_ROLE.ACC_D）
const BODY = [M, LI, SH];
const mainAt = (q) => q.list.reduce((b, e) => (e.s > b.s ? e : b)).at;

// 背中の板（ステゴのよう）：at の場所（ふつうは背中）にそって 2+n 枚（5枚まで）・大小を交互に。差し色の板・まん中のすじは1段暗く
export function plateX(ly, { g, a, k, q }, { rowPts, SC }) {
  const n = q.list.reduce((m, e) => m + e.n, 0), at = mainAt(q), h = Math.max(1.5, (3 + q.s * 4) * SC[k]);
  const pts = rowPts(g, a, ['tail', 'under', 'head'].includes(at) ? 'top' : at, Math.min(5, 2 + n));
  const one = ([x, y, ux, uy], hh, v, vein) => { // 1枚：上へ立つ 五角の板（ステゴのよう・横向きは まっすぐ上・正面は外がわへ少し）
    const n = Math.hypot(ux * 0.35, uy * 0.35 - (a.side ? 0.65 : 0.3)) || 1, vx = (ux * 0.35) / n, vy = (uy * 0.35 - (a.side ? 0.65 : 0.3)) / n, px = -vy, py = vx, w = 1.5;
    poly(ly.mid, [[x + px * w, y + py * w], [x + vx * hh * 0.55 + px * w * 1.35, y + vy * hh * 0.55 + py * w * 1.35], [x + vx * (hh + 0.5), y + vy * (hh + 0.5)],
      [x + vx * hh * 0.55 - px * w * 1.35, y + vy * hh * 0.55 - py * w * 1.35], [x - px * w, y - py * w]], v);
    line(ly.mid, x + vx, y + vy, x + vx * hh * 0.6, y + vy * hh * 0.6, vein);
  };
  pts.forEach((pt, i) => { if (i % 2) one(pt, h * 0.7, AD, AC); }); // 小さい板は奥に1段暗く（となりの板と色で分かれる）
  pts.forEach((pt, i) => { if (!(i % 2)) one(pt, h, AC, AD); });
}

// 光る器官：頭なら ちょうちん（頭の上から前へ のびる くき・先に光る玉）。ほかの場所は 体の そこが光る（ホタルのよう）
//   光る色（GLOW）は夜も くらくならない（窓の things.js の GR_CR）
export function lampX(ly, { g, a, p, k, q }, { surf, SC, EYE_AT }) {
  for (const e of q.list) {
    if (e.at === 'head') {
      const len = (3 + e.s * 4) * SC[k], [x0, y0] = surf(g, a.head[0], a.head[1], a.side ? -70 : -90), sw = p.sway || p.step || p.squash || 0;
      const mx = x0 + (a.side ? 1 : 0), my = y0 - len * 0.7, tx = mx + (a.side ? len * 0.55 : 0) + sw * 0.5, ty = my + 1;
      line(ly.near, x0, y0, mx, my, SH); line(ly.near, mx, my, tx, ty, SH);
      for (const [dx, dy] of [[0, 1], [1, 1], [0, 2], [1, 2]]) put(ly.front, tx + dx - 0.5, ty + dy, GW);
    } else {
      const [bx, by, brx, bry] = a.body, [fx, fy] = (a.side ? EYE_AT.side : EYE_AT.front)[e.at] || [0, 0];
      const x0 = bx + fx * brx, y0 = by + fy * bry, r = (e.s > 0.6 ? 1.6 : 1.1) + (a.bug ? 0.6 : 0); // 虫は大きめ（ホタル）
      for (let y = Math.floor(y0 - r); y <= Math.ceil(y0 + r); y++) for (let x = Math.floor(x0 - r); x <= Math.ceil(x0 + r); x++)
        if ((x - x0) ** 2 + (y - y0) ** 2 <= r * r && BODY.includes(g[y]?.[x])) put(ly.front, x, y, GW);
    }
  }
}

// 頭が2つ（ヒドラ）：首（neck）が2つ以上で、首が描かれる体型だけ。2つめの頭は うしろに1段暗く・目つき
export function headsX(ly, { a, q, plan }, { NECKY }) {
  if (q.k < 2 || !NECKY.includes(plan) || !a.head) return;
  const [hx, hy, hrx, hry] = a.head, [bx, by, brx, bry] = a.body;
  let x2 = hx - hrx - 1.5, y2 = hy - hry - 1;
  if (!a.side) { x2 = hx - hrx * 2 - 1; y2 = hy + 1; }
  else if (y2 - hry < 3) { x2 = hx - hrx * 2 - 1.5; y2 = hy; }
  line(ly.far, a.side ? bx + brx * 0.5 : bx - brx * 0.4, by - bry + 1, x2, y2 + 1, SH, 2);
  ellipse(ly.far, x2, y2, Math.max(1.2, hrx * 0.85), Math.max(1.2, hry * 0.85), SH);
  put(ly.far, x2 + (a.side ? hrx * 0.4 : 0), y2 - 0.5, EYE);
}
