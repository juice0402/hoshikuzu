// シェア画像（01 の 7・05 の Phase E）：窓の景色＋惑星名・経過時間・特徴・歴史の短文。思い出の1枚
// 画面には出さない惑星名と歴史の文は、ここでだけ使う。レア度・総数・コンプリート率・しくみの数値はのせない
// 文字は Stick（assets/fonts/stick-hoshi.woff2）。ここの文に漢字を足したら tools/font_subset.py でフォントを作りなおす
import { landModel } from './land/model.js';
import { BIOMES } from './land/biome.js';
import { RARE } from './look.js';
import { skyBodies } from './space.js';

export const CARD_W = 1080, CARD_H = 1350; // 4:5（SNS で切れにくい）
const MATN = { rock: '岩', ice: '氷', mystic: 'ふしぎな石' };
const CIVN = { stone: '石', shell: '殻', fungus: '菌', crystal: '結晶', machine: '機械' };
const HABN = { water: '水べの', sky: '空の', burrow: '地下の', land: '' };
const FONT = '"Stick Hoshi", "Hiragino Sans", system-ui, sans-serif';

// 星の年（12/9 夜：カードには数字を出さない＝ことばで。1 tick ＝ 画面の1万年・遊ぶ時間の約1秒）
export function ageText(ticks) {
  const t = Math.max(0, ticks || 0);
  return t < 1800 ? '生まれて まもない' : t < 21600 ? '生まれて しばらく' : t < 172800 ? 'ながい 時を へた 星' : 'とても ふるい 星';
}
// 命の多さ（数字なし）・月の多さ（数字なし）
export const lifeText = (n) => (n >= 12 ? 'にぎやかな 命の星' : n >= 5 ? 'いろいろな 命の星' : 'すこしの 命の星');
export const moonText = (n) => (n >= 3 ? 'たくさんの 月の星' : 'ふたつの 月の星');
// できごとが いつか（数字なし）：前の星・生まれる前（生まれかけのスパイス）・むかし・すこしまえ・さいきん（年表と同じ分け方）
export function whenText(t, born, now, prevCycle = false) {
  if (prevCycle) return 'まえの星';
  if (t < born) return '生まれる前';
  const age = (now - t) / Math.max(1, now - born);
  return age > 0.6 ? 'むかし' : age > 0.2 ? 'すこしまえ' : 'さいきん';
}

// 季節の形（しくみの planet.seasonKind・12/9）：ふつうの四季とおだやかな星は出さない。漢字はフォントにある物だけ
export const SEASONN = { none: 'きせつのない星', polar: 'しずまない たいようの星', orbit: 'ながい ふゆの星', wetdry: '雨とかわきの星' };
// 特徴（ことばだけ・4つまで）：材料・景色・浮く島・町・命の数
export function shareFacts(v, seed) {
  const p = v.planet, out = [];
  out.push(p.accent === p.choice ? `${MATN[p.choice]}だけの星` : p.accent ? `${MATN[p.choice]}と${MATN[p.accent]}の星` : `${MATN[p.choice]}の星`);
  let model = null;
  try { model = landModel(v, seed); } catch { model = null; }
  if (model?.rare) out.push(RARE[model.rare]); // めったに出ない地形があれば、景色よりそちら
  else if (model && BIOMES[model.biome]) out.push(BIOMES[model.biome].name);
  // 生まれかけのスパイスで目立つ所（ルール版3）：衝突でふえた月・大きな傾き・湯気の雲
  const nm = skyBodies(`${seed}:${p.name}`, p.moons || []).moons.length;
  if ((p.moons || []).length && nm >= 2) out.push(moonText(nm));
  else if (SEASONN[p.seasonKind]) out.push(SEASONN[p.seasonKind]); // 季節の形（白夜と極夜・長い冬・雨季と乾季・季節なし）
  else if ((p.tilt ?? 0) >= 45) out.push('かたむいた星');
  else if ((p.steam || 0) >= 0.1) out.push('雲の多い星');
  if (model?.terrain.floatIslands && model.rare !== 'floatRocks') out.push('浮く島');
  const alive = v.civs.filter((c) => c.state === 'alive');
  if (alive.some((c) => c.floatTech)) out.push('空に浮く町');
  else if (alive.length) { const c = alive[alive.length - 1]; out.push(c.means === 'swarm' ? 'むれでくらす町' : c.nomad ? 'さすらう町' : c.blend ? 'まざりあった町' : `${HABN[c.habitat] || ''}${CIVN[c.material] || ''}の町`); }
  else if (v.civs.length) out.push('遺跡');
  const cy = v.cycle || 0, back = cy > 0 && backLines(v) > 0;
  if (back) out.push('前の星から つづく命'); // 生まれかわった星に、前の星の命がもどってきた（ルール版9）
  else if (v.lineages.length) out.push(lifeText(v.lineages.length));
  else out.push(v.extinctCount ? '命が消えた星' : '命を待つ星');
  if (cy > 0) { const bl = back ? out.pop() : null; return [out[0], REBORN(cy), ...(bl ? [bl] : []), ...out.slice(1)].slice(0, 4); } // 生まれかわった回は数字なしで・前の星からの血すじは消さない
  return out.slice(0, 4);
}
// 生まれかわり（12/9 夜・ルール版9 の2回め）：回は数字で言わない・前の星からつづく血すじ（系統の back＝もどった回・なければ この回の return のできごと）
export const REBORN = (c) => (c >= 3 ? 'なんども うまれかわった星' : c === 2 ? 'ふたたび うまれかわった星' : 'うまれかわった星');
export function backLines(v) {
  const L = v.lineages || [];
  if (L.some((x) => 'back' in x)) return L.filter((x) => x.back != null).length;
  const H = v.history || []; let n = 0;
  for (let i = H.length - 1; i >= 0 && H[i].type !== 'reborn'; i--) if (H[i].type === 'return') n += H[i].tags?.n || 1;
  return L.length ? n : 0;
}

// 歴史：主なできごとから、大事な物を3つまで（同じ種類は最初の1回）。古い順。系統の番号などは出さない
const LINE = {
  float: [6, () => '町が空に浮かんだ'], ruin: [5, () => '町が遺跡になった'], revival: [5, () => 'ふたたび命が生まれた'],
  civ: [4, (g) => `${CIVN[g.material] || ''}の町ができた`], life: [3, (g) => (g.deep ? 'ふかい海のそこで、はじめての命が生まれた' : '海に、はじめての命が生まれた')],
  invent: [3.7, () => 'はじめてのはつめいが生まれた'], fuseTech: [4.4, () => 'ふたつの町のはつめいがまざった'],
  uplift: [2.6, () => '大地がもりあがり、山がそだった'], island: [3.4, () => '海に、あたらしい島があらわれた'], rediscover: [4.1, () => '遺跡から、むかしのはつめいがみつかった'],
  fusion: [3.2, () => 'ふたつの命がまざって、あたらしい命が生まれた'], takeover: [3, () => 'ほかの命のからだを、のっとる命があらわれた'],
  oxygen: [2, () => '空に酸素が満ちてきた'], extinct: [1, () => '多くの命が消えた'],
  climate: [0, (g) => (g.dir > 0 ? '星があたたまった' : '星がひえた')],
  hunt: [2.2, () => 'ほかの命をかる命があらわれた'], mutual: [2, () => '命どうしが、たすけあいはじめた'], parasite: [1.8, () => 'ほかの命にすみつく命があらわれた'],
  mimic: [2.4, () => '毒のある命ににた色の命があらわれた'], build: [1.6, () => '命が、すみかをつくりはじめた'], radiation: [3.5, () => '大きな絶滅のあと、いっきに命が広がった'],
  contact: [4.5, () => 'ふたつの町がであった'], trade: [4.3, () => '町どうしが、しなものをやりとりしはじめた'], migrate: [3.3, () => '町が、すむところをうつした'], war: [4.2, () => '町どうしがあらそった'], merge: [4.6, () => 'ふたつの町がまざりあった'],
  impact: [2.5, (g) => (g.natural ? '星のかけらがぶつかり、ながいふゆがきた' : '大きな星がぶつかり、月が生まれた')], comet: [1.5, () => '彗星の水がふりそそいだ'],
  avert: [4.6, () => 'あぶないときを、町の知恵でのりこえた'], collapse: [5.5, () => '前の星がくだけた'], return: [5.2, () => '前の星の命が、この星でまた生きはじめた'],
  volcano: [1.5, (g) => (g.natural ? '大きな火山が火をふき、空がくもった' : '火山が火をふいた')], tilt: [1.5, () => '星がかたむいた'],
};
export function shareHistory(v) {
  const born = v.tick - v.planet.age, seen = new Set(), picked = [], H = v.history || [];
  let rb = -1; for (let i = H.length - 1; i >= 0; i--) if (H[i].type === 'reborn') { rb = i; break; } // 生まれかわった星：それより前は前の星のできごと
  const prev = new Set(rb > 0 ? H.slice(0, rb) : []);
  for (const e of H) {
    if (!LINE[e.type] || seen.has(e.type)) continue;
    seen.add(e.type);
    picked.push(e);
  }
  return picked.sort((a, b) => LINE[b.type][0] - LINE[a.type][0]).slice(0, 3).sort((a, b) => a.t - b.t)
    .map((e) => ({ when: whenText(e.t, born, v.tick, prev.has(e)), text: LINE[e.type][1](e.tags || {}) }));
}

// 1枚にする。src は画面の canvas、rect は窓の中の場所（canvas の px）
export function makeShareCard(src, rect, v, seed) {
  const c = Object.assign(document.createElement('canvas'), { width: CARD_W, height: CARD_H }); // toDataURL ですぐ見せるため、ふつうの canvas
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, CARD_H);
  bg.addColorStop(0, '#0b0d1e'); bg.addColorStop(1, '#171a3a');
  g.fillStyle = bg; g.fillRect(0, 0, CARD_W, CARD_H);
  // 窓の景色：横いっぱい、高さは 10:9 に切る（空と地平と手前の野が入るように、少し上寄り）
  const M = 44, iw = CARD_W - M * 2, ih = Math.round(iw * 0.9);
  const sw = rect.w, sh = Math.min(rect.h, Math.round(sw * 0.9)), sy = rect.y + Math.round((rect.h - sh) * 0.45);
  g.imageSmoothingEnabled = false;
  g.drawImage(src, rect.x, sy, sw, sh, M, M, iw, ih);
  // 窓わく：細い線と、上の光の帯（部屋から見ている感じ）
  g.strokeStyle = '#2b2f5c'; g.lineWidth = 10; g.strokeRect(M - 5, M - 5, iw + 10, ih + 10);
  const band = g.createLinearGradient(M, 0, M + iw, 0);
  band.addColorStop(0, 'rgba(255,190,110,0)'); band.addColorStop(0.5, 'rgba(255,200,130,.9)'); band.addColorStop(1, 'rgba(255,190,110,0)');
  g.fillStyle = band; g.fillRect(M + iw * 0.2, M - 18, iw * 0.6, 4);
  // 文字
  const p = v.planet, y0 = M + ih + 92;
  const text = (s, x, y, size, color, align = 'left') => { g.font = `${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); };
  if ('letterSpacing' in g) g.letterSpacing = '4px';
  text(p.name, M + 8, y0, 70, '#eef0ff');
  text(ageText(p.age), CARD_W - M - 8, y0, 34, '#c9cff8', 'right'); // 数字なし（12/9 夜）
  text(shareFacts(v, seed).join('・'), M + 8, y0 + 62, 32, '#a9b2f0');
  shareHistory(v).forEach((h, i) => {
    const y = y0 + 122 + i * 44;
    text(h.when, M + 8, y, 27, '#7d84b8');
    text(h.text, M + 190, y, 27, '#8f96cc');
  });
  if ('letterSpacing' in g) g.letterSpacing = '6px';
  text('星屑から、宇宙へ。', CARD_W - M - 8, CARD_H - 34, 28, '#f0c878', 'right');
  return c;
}
