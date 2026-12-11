// コロニーのAI（12/9 しょーくん「ホログラムは未来のアシスタントAIみたいなポジションがいい」・名前はまだ）
//   床の投影機の光の板（holo.js）で短く話す。やさしい・短い・しゃべりすぎない・数字なし
//   ・おかえり：しばらく留守にして開いた時（早回しが終わってから）。そのあいだのできごとを1〜3行
//   ・つながり：きっかけ（ev.cause＝押した操作）のあるできごとが起きた時に1行（1〜2分に1回まで・同じ話はくり返さない）
//   ・時代のかわり目：「命が うまれたよ」「町が できたよ」など
//   ・年表：投影機をタップすると、星の歩みを古い順に（小さな絵＋短い文・「むかし」「すこしまえ」「さいきん」）
//   ・星の危機（12/9 夜・ルール版9 の2回め）：予兆（種類ごと）・山場・防いだ・くだける前「ここを はなれるよ」・宇宙で「また 星を つくろう」
//     生まれかわった星に降りたら、前の星の子のもどり（wild・vault）・前の星の遺跡から よみがえった発明。危機の話は つながりの間かくとは別（同じ話は1回）
//   漢字はフォントにある物だけ（TALK_KANJI＝tools/font_subset.py の TALK・ほかは KANJI・SHARE・INFO）
import { eventIcon } from './ui.js';
import { causeOf, eraOf } from './land/life.js';
import { ACT_COL } from './land/touch.js';
import { INFO_KANJI } from './creature-info.js';

export const TALK_KANJI = '時季節新育繁探求子';
export const ACTN = { nurture: '育む', spread: '広げる', wisdom: '知恵', prosper: '繁栄', explore: '探求', warm: '温める', cool: '冷やす', rain: '雨', mutate: 'ゆらぎ' };
export const TALK_GAP = 90e3, SAME_GAP = 300e3, ERA_GAP = 20e3, ERA_SETTLE = 3000, TALK_MS = 7000, CHANGE_GAP = 150e3, CHANGE_KEEP = 90e3; // 見える変化の話は2分半に1回まで・言えなかった話は1分半まで待つ // つながりは90秒に1回まで・同じ話は5分あける・時代は3秒おちついてから

// 新しいできごとの見分け（12/9 夕）：しくみの history は 80 件をこえると古い物から消えて、長さが変わらない（町のある星はいつも 80）。
//   長さではなく「最後に見たできごと」（時刻・種類・相手）を覚えて、そのあとの物を新しいとする（見つからない時は時刻で）
const sigOf = (e) => (e ? `${e.t}|${e.type}|${e.target}|${e.tags?.kind ?? ''}|${e.tags?.stage ?? ''}` : '');
export const histMark = (H) => ({ n: H.length, t: H.length ? H[H.length - 1].t ?? 0 : -Infinity, sig: sigOf(H[H.length - 1]) });
export function freshSince(H, m) {
  if (!m || !H.length) return [];
  if (H.length === m.n && sigOf(H[H.length - 1]) === m.sig) return []; // ふだん（何もない こま）はここで終わり
  for (let i = H.length - 1; i >= 0; i--) if (sigOf(H[i]) === m.sig) return H.slice(i + 1);
  return H.filter((e) => (e.t ?? 0) > m.t);
}
// 留守のまえとあとの様子（数だけ・数字は言わない）。mk＝その時の最後のできごと（防いだ・もどった は、そのあとの物を数える）
export function snapOf(v) {
  const H = v.history || [], n = (t) => H.reduce((a, e) => a + (e.type === t), 0);
  return { tick: v.tick, lin: (v.lineages || []).length, civ: (v.civs || []).filter((c) => c.state === 'alive').length, ext: v.extinctCount || 0, tech: Math.max(0, ...(v.civs || []).map((c) => c.techLevel || 0)), hist: H.length,
    cycle: v.cycle || 0, crisis: v.crisis?.kind || null, stage: v.crisis?.stage || null, avert: n('avert'), back: n('return'), mk: histMark(H) };
}
// おかえり（1〜3行）
export function welcomeLines(a, b, awayMs, yearMs = 20 * 60e3) {
  const out = [];
  if ((b.cycle || 0) > (a.cycle || 0)) { out.push(b.planet ? '星が くだけて、あたらしい 星に なったよ' : '星が くだけて、星屑に もどったよ'); if ((b.back || 0) > (a.back || 0)) out.push('前の星の 子も 生きのびてたよ'); return out.slice(0, 3); }
  if ((b.avert || 0) > (a.avert || 0)) out.push('あぶない ときを、町の 知恵で のりこえたよ');
  else if (b.crisis && b.stage === 'peak' && (a.stage !== 'peak' || a.crisis !== b.crisis)) { // 12/10：留守のあいだに山場になった
    if (a.crisis !== b.crisis && CRISIS_SAY[b.crisis]) out.push(CRISIS_SAY[b.crisis][0]);
    out.push('いよいよ せまってきたよ');
  }
  else if (b.crisis && !a.crisis && CRISIS_SAY[b.crisis]) out.push(CRISIS_SAY[b.crisis][0]);
  if (a.lin === 0 && b.lin > 0) out.push('はじめての 命が うまれたよ');
  else if (b.lin > a.lin) out.push('あたらしい 命が ふえたよ');
  if (a.civ === 0 && b.civ > 0) out.push('町が できたよ');
  else if (b.civ > a.civ) out.push('町が ふえたよ');
  else if (b.tech > a.tech) out.push('町が あたらしい ものを 作ったよ');
  if (b.ext > a.ext) out.push('いなくなった 命も いるよ');
  if (b.civ < a.civ) out.push('町が ひとつ しずかに なったよ');
  if (awayMs >= yearMs * 0.9) out.push('季節が ひとめぐり したよ');
  else if (awayMs >= yearMs * 0.3) out.push('季節が すこし うつったよ');
  if (!out.length) out.push('しずかな じかんだったよ');
  return out.slice(0, 3);
}
// つながり（きっかけのあるできごと → 1行）
export function connectLine(ev) {
  const c = causeOf(ev), n = c && ACTN[c.act];
  if (!n) return null;
  switch (ev.type) {
    // 12/10 しょーくん：効き目は1分くらいで出るので「あの時の」（ずっと前のよう）ではなく「〇〇の ききめが でてきて」（かぎかっこは なし）
    case 'speciation': return `${n}の ききめが でてきて、あたらしい 命が うまれたよ`;
    case 'life': case 'revival': return `${n}の ききめが でてきて、命が うまれたよ`;
    case 'civ': return `${n}の ききめが でてきて、町が できたよ`;
    case 'tech': return `${n}の ききめが でてきて、町が 新しい ものを 作ったよ`;
    case 'float': return `${n}の ききめが でてきて、町が 空に うかんだよ`;
    case 'extinct': return `${n}の あとで、いなくなった 命も いるよ`;
    case 'climate': return `${n}の ききめが でてきて、星の 気温が かわってきたよ`;
    case 'oxygen': return `${n}の ききめが でてきて、空気に 酸素が ふえてきたよ`;
    default: return `${n}の ききめが でてきたよ`;
  }
}
// 星の危機（予兆は種類ごと）・山場・防いだ・くだける・もどり・遺跡の発明
export const CRISIS_SAY = {
  sun: ['空の 色が おかしいね', 'たいようが まぶしすぎるよ'], asteroid: ['空に ちかづいてくる 星が あるよ'], core: ['星の なかの 力が よわってるみたい', 'オーロラが 消えたね'],
  hot: ['星が どんどん 暑く なってるね'], ice: ['星が どんどん 寒く なってるね'],
};
export function crisisLines(ev) {
  const g = ev.tags || {};
  switch (ev.type) {
    case 'crisis': return g.stage === 'peak' ? ['いよいよ せまってきたよ', '町の 知恵で ふせげるかも'] : CRISIS_SAY[g.kind] || null;
    case 'avert': return ['ふせげたよ', '空が はれてきたね'];
    case 'collapse': return ['ここを はなれるよ'];
    case 'return': return [g.how === 'vault' ? 'あずかってた 前の星の 子が かえったよ' : '前の星の 子が 生きのびてたよ'];
    case 'rediscover': return g.old != null ? ['前の星の 遺跡から むかしの 知恵が よみがえったよ'] : null;
    default: return null;
  }
}
export const DUST_SAY = ['また 星を つくろう'];
export const PLAN_TL = { serpent: 'ヘビのような 命が わかれた', avian: 'とりのような 命が わかれた', fish: 'さかなのような 命が わかれた', // ルール版13（年表）
  insect: 'むしのような 命が わかれた', theropod: 'きょうりゅうのような 命が わかれた', hopper: 'ぴょんと はねる 命が わかれた', digger: 'つちに もぐる 命が わかれた', bat: 'こうもりのような 命が わかれた', fluff: 'けだまのような 命が わかれた' }; // ルール版14
export const WISE_SAY = 'かしこそうな 命が でてきたね'; // ルール版12：町の前の 文明（知恵）が出た時
// ルール版11（12/10）：窓で見える変化のことば（しくみの できごとの tags.watch＝窓に出ている系統・町・草木の物だけ）
//   ことばと窓の絵が合っているか：tests/v11-view.test.mjs（見た目の変わり方ごとに、絵のどこが変わったかを数えて確かめる）
export const ADAPT_SAY = {
  big: 'からだが 大きく なってきたね', slim: 'からだが ほっそり してきたね', frill: 'くびの まわりに えりが できてきたね',
  pale: '色が しろっぽく なってきたね', bright: '色が あざやかに なってきたね', camo: '色が まわりに まぎれてきたね',
  shell: 'せなかに 殻が できてきたね', spikes: 'とげが ふえてきたね', horns: '角が のびてきたね',
  eyes: '目が 大きく なってきたね', fins: 'ヒレが のびてきたね', legs: 'あしが ながく なってきたね',
  neck: 'くびが ながく なってきたね', beak: 'くちばしが できてきたね', // ルール版13
  plates: 'せなかに いたが ならんできたね', lamp: 'からだが ひかるように なってきたね', // ルール版14
};
export const BEHAVE_SAY = { sleep: 'が ふゆごもりを おぼえたみたい', migrate: 'が 季節で わたるように なったみたい', herd: 'が 群れで くらすように なったね', pair: 'が つがいで くらすように なったね', colony: 'が すを つくって くらしはじめたね', solo: 'が ひとりで くらすように なったね' };
export const PLANT_SAY = { thorn: '草に とげが ふえてきたね', toxin: '草の 色が かわってきたね。毒かも', tall: 'きが たかく のびてきたね' };
export const RESTYLE_SAY = { hot: '町が 暑さに あわせた いえに たてかえたよ', cold: '町が 寒さに あわせた いえに たてかえたよ', wet: '町が 雨に あわせた いえに たてかえたよ', dry: '町が かわきに あわせた いえに たてかえたよ', mild: '町の いえが おだやかな つくりに もどったよ' };
export const TOWN_SAY = { dig: '町が 地下に もぐったよ', dormant: '町が ちいさく なって、しずかに くらしてるよ', revive: '町が また にぎやかに なってきたよ', move: '町が となりへ うつったよ', ruin: '町が 遺跡に なったよ', invent: '町に あたらしい ものが できたよ' };
export function changeLine(ev, v) {
  const g = ev.tags || {}, nm = (v?.lineages || []).find((l) => l.id === (ev.type === 'inherit' ? g.to : ev.target))?.name;
  switch (ev.type) {
    case 'adapt': return ADAPT_SAY[g.kind] ? (nm ? `${nm}の ${ADAPT_SAY[g.kind]}` : `あの子たちの ${ADAPT_SAY[g.kind]}`) : null;
    case 'arrive': return nm ? `${nm}が となりから やってきたよ` : 'となりから あたらしい 子が やってきたよ';
    case 'behave': return BEHAVE_SAY[g.how] ? `${nm || 'あの子たち'}${BEHAVE_SAY[g.how]}` : null;
    case 'plantGrow': return PLANT_SAY[g.kind] || null;
    case 'restyle': return RESTYLE_SAY[g.to] || null;
    case 'inherit': return nm ? `${nm}が 町を うけついだよ` : '町を あたらしい 子たちが うけついだよ';
    case 'migrate': return g.fate === 'move' ? TOWN_SAY.move : null;
    case 'dig': case 'dormant': case 'revive': case 'ruin': case 'invent': return TOWN_SAY[ev.type];
    default: return null;
  }
}
// 時代のかわり目
export function eraLine(prev, next) {
  if (prev === next || !prev) return null;
  if (next === 'life') return prev === 'planet' ? '命が うまれたよ' : '町が しずかに なったよ';
  if (next === 'civ') return '町が できたよ';
  return '命が いなくなったよ';
}

// 年表：星の歩みを古い順に（同じ種類がつづく時は1行に・数字なし）
const TL = {
  planet: () => '星が うまれた', life: (g) => (g.deep ? '深い海の そこで はじめての 命' : '海で はじめての 命'), revival: () => 'ふたたび 命が うまれた',
  speciation: (g) => PLAN_TL[g?.plan] || 'あたらしい 命が わかれた', // ルール版13：新しい体型が分かれた時は その形で extinct: () => 'いなくなった 命が いた', climate: (g) => (g.dir > 0 ? '星が あたたかく なった' : '星が ひえて いった'),
  civ: () => '町が できた', tech: () => '町が あたらしい ものを 作った', float: () => '町が 空に うかんだ', ruin: () => '町が 遺跡に なった',
  oxygen: () => '空気に 酸素が ふえた', comet: () => '彗星の 水が ふりそそいだ', impact: (g) => (g.natural ? '星の かけらが ぶつかった' : '大きな 星が ぶつかり 月が うまれた'),
  tilt: () => '星が かたむいた', volcano: () => '火山が 火を ふいた', war: () => '町と 町が あらそった', contact: () => '町と 町が であった', rebirth: () => '星が うまれかわった',
  land: () => '命が 陸に あがった',
  crisis: (g) => (g.stage === 'peak' ? null : { sun: 'たいようが あれはじめた', asteroid: '空に 星が ちかづいてきた', core: '星の なかの 力が よわった', hot: '星が 暑く なりはじめた', ice: '星が 寒く なりはじめた' }[g.kind] || 'あぶない ときが きた'),
  avert: () => '町の 知恵で ふせいだ', collapse: () => '星が くだけた', reborn: () => 'あたらしい 星が うまれた',
  return: () => '前の星の 子が かえってきた', rediscover: (g) => (g.old != null ? '前の星の 知恵が よみがえった' : null),
  era: () => null, // 時代のかわり目は、はじめての命・町の行と同じなので出さない
  cycle: (g) => `むかしの星 ${[g.land ? '命が 陸へ' : '', g.civ ? '町が できた' : '', g.avert ? 'あぶない ときを のりこえた' : '', g.collapse ? 'くだけた' : ''].filter(Boolean).join('・') || '命の 星だった'}`, // 古い回のまとめ（しくみの milestones）
};
// 物語のように：はじめての○○（種類ごとの最初）と、さいきんのできごと。同じ種類は2回まで（あらそい・いなくなった命などがならばない）
const TLI = { war: 'impact', contact: 'house', speciation: 'sprout', rebirth: 'planet', reborn: 'planet', land: 'sprout', avert: 'wisdom', collapse: 'crack', return: 'sprout', rediscover: 'ruin' };
const CRI = { sun: 'warm', hot: 'warm', ice: 'cool', asteroid: 'impact', core: 'volcano' };
const KEY = new Set(['crisis', 'avert', 'collapse', 'reborn', 'return']); // 星の回の区切りになる大事なできごと（いつも入れる）
//   星の回（生まれかわり）の間に区切り（{ sep: true }＝線と小さな星の絵・数字なし）。しくみの milestones があればそれを、なければ history を使う
export function timeline(v, max = 16) {
  const ms = Array.isArray(v.milestones) && v.milestones.length ? v.milestones : null, cur = v.cycle || 0;
  let src;
  if (ms) src = ms.map((m) => ({ type: m.type, t: m.tick ?? m.t ?? 0, cycle: m.cycle ?? 0, tags: m.tags || {}, text: m.text, cause: m.cause }));
  else { // 前の版：history から（回は「生まれかわった」のできごとで数える）
    const H = v.history || [], nR = H.filter((e) => e.type === 'reborn').length; let cy = cur - nR;
    src = H.map((e) => { if (e.type === 'reborn') cy++; return { type: e.type, t: e.t, cycle: cy, tags: e.tags || {}, cause: e.cause }; });
  }
  const lineOf = (e) => { const f = TL[e.type], s = f ? f(e.tags) : e.text && fontOK(e.text) ? e.text : null; return s ? (e.tags.more ? 'なんども ' : '') + s : null; }; // くり返しは「なんども」を前に（全角のかっこはフォントにない）
  const all = src.filter((e) => lineOf(e)), now = v.tick ?? 0, here = all.filter((e) => e.cycle === cur), t0 = here.length ? here[0].t : now, span = Math.max(1, now - t0);
  let H = all;
  if (!ms) { // history はできごとが多いので、回ごとの種類の最初・さいきん・大事な物だけ
    const firsts = new Set(), seen = new Set(), recent = new Set(all.slice(-5)), cnt = {};
    for (const e of all) { const k = `${e.cycle}:${e.type}`; if (!seen.has(k)) { seen.add(k); firsts.add(e); } }
    H = all.filter((e) => KEY.has(e.type) || ((firsts.has(e) || recent.has(e)) && (cnt[`${e.cycle}:${e.type}`] = (cnt[`${e.cycle}:${e.type}`] || 0) + 1) <= 2));
  }
  let out = [], civ = new Set();
  for (const e of H) {
    const text = lineOf(e), age = (now - e.t) / span, when = e.cycle < cur ? 'まえの星' : age > 0.6 ? 'むかし' : age > 0.2 ? 'すこしまえ' : 'さいきん';
    const last = out[out.length - 1];
    if (last && last.cycle !== e.cycle) out.push({ sep: true, icon: 'star', text: '', when: '' }); // 星の回の区切り（線と小さな星）
    else if (last && !last.sep && last.text === text) { last.when = when; continue; } // 同じできごとがつづく時は1行に
    const firstCiv = e.type === 'civ' && !civ.has(e.cycle); if (firstCiv) civ.add(e.cycle);
    const act = causeOf(e)?.act, col = act && ACTN[act] && ACT_COL[act]; // きっかけ（押した操作）があれば、その操作の絵と色の光を行のおわりに（12/9 夕・窓の光・AIのことばと同じ色）
    out.push({ type: e.type, cycle: e.cycle, icon: e.type === 'crisis' ? CRI[e.tags.kind] || 'impact' : eventIcon(e) || TLI[e.type] || 'planet', text: firstCiv ? 'はじめての 町が できた' : text, when, ...(col ? { act, col: col.join(',') } : {}) });
  }
  while (out.length > max) { // 多い時は、いちばん行の多い星の回の、古い ふつうの できごとから はぶく（区切り・大事なできごと・いちばん最初は残す）
    let c = 0; const by = new Map();
    out.forEach((x, i) => { if (x.sep) c++; else if (i > 0 && !KEY.has(x.type)) (by.get(c) || by.set(c, []).get(c)).push(i); });
    let best = null; for (const l of by.values()) if (!best || l.length > best.length) best = l;
    if (!best) break; out.splice(best[0], 1);
  }
  out = out.filter((x, i) => !(x.sep && (i === 0 || out[i - 1]?.sep || i === out.length - 1)));
  return out.map(({ cycle, ...x }) => x);
}
// 窓の字：フォントにある漢字だけの文か（tools/font_subset.py の KANJI・SHARE ＋ INFO・TALK。テストで同じか確かめる）
export const FONT_BASE = '集引寄降岩氷石温冷雨宇宙星屑写送彗衝突火山力生強育繁探求大気命文明' + '万下億冷原命地多寄寒島年待族晶械森機殻水海消湿満溶漠生町砂種空素結草荒菌跡遺酸野浮月雲前大巨谷光湖毒色絶滅広';
const FONT = new Set(FONT_BASE + INFO_KANJI + TALK_KANJI);
const KANA_OK = /[\u3041-\u3096\u30A1-\u30FAー、。・「」！？ ]/; // tools/font_subset.py の KANA と半角の空白
export const fontOK = (s) => { for (const ch of s) if (!KANA_OK.test(ch) && !FONT.has(ch)) return false; return true; }; // フォントにある字だけ（数字・全角のかっこ・：も だめ）

// 話す役（main.js から毎こま tick）：holo は holo.js の makeHolo（talk・timeline・busy）
//   inWindow：部屋から窓を見ているか（宇宙では「ここを はなれるよ」「また 星を つくろう」だけ・もどりの話は降りてから）
const HELLO_WAIT = 60e3;
export function makeAssistant(holo, clock = () => performance.now()) {
  let seenEv = null; // 歴史に残らない 小さなできごと（枝分かれなど・v.events）の最後に見た物（12/9 夜：ゆらぎ の つながりが言えなかった）
  let era = null, seen = null, lastTalk = -1e12, lastEra = -1e12, cycle = null, wreck = null, later = [], hello = null; // seen：最後に見たできごと（histMark）・hello：生き物を見ている間に待たせた おかえり
  let toldEra = null, eraAt = -1e12, lastChange = -1e12, pendingChange = null; // 見える変化の話（12/10） // 12/10：最後に話した時代（20秒以内の2回めは すてずに待って、そのとき まだ変わっていたら言う）
  const said = new Map();
  const say = (title, lines, now) => { if (holo.busy) return false; holo.talk(title, lines, TALK_MS); lastTalk = now; return true; };
  return {
    tick(v, quiet = false, inWindow = true) {
      const now = clock(), e = eraOf(v), H = v.history || [], cy = v.cycle || 0, wr = !!v.wreck;
      const E = v.events || [];
      if (!seen || quiet) { if (v.wise) said.set(`wise:${cy}`, now); seen = histMark(H); seenEv = histMark(E); era = toldEra = e; cycle = cy; wreck = wr; later = []; return; } // 開いた時・早回しの間は話さない（あとで おかえり）
      if (cy !== cycle || v.planet?.shatter || wr || !inWindow) era = toldEra = e; // くだける・生まれかわり・宇宙にいる間は、時代のかわり目は言わない（12/10：宇宙で「命が うまれたよ」と言っていた）
      if (wr && !wreck && say('', DUST_SAY, now)) lastTalk = now; // 星屑にもどった
      cycle = cy; wreck = wr;
      if (hello && now - hello.at > HELLO_WAIT) hello = null; // 長く待ったら言わない
      if (hello && inWindow && !holo.busy) { holo.talk('おかえり', hello.lines, TALK_MS + 2000); hello = null; lastTalk = now; return; }
      if (inWindow && later.length && !holo.busy && now - lastTalk > TALK_MS + 800) { say('', later.shift(), now); return; } // 待っていた話（前の話が消えてから）
      if (e !== era) { era = e; eraAt = now; }
      if (toldEra !== era && now - lastEra > ERA_GAP && now - eraAt > ERA_SETTLE) { // 変わったまま少し落ちついたら言う・前の話から20秒あける（行ってもどった時は言わない）
        const line = eraLine(toldEra, era);
        if (!line) toldEra = era; else if (now - lastTalk > 2500 && say('', [line], now)) { lastEra = now; toldEra = era; }
      }
      // ルール版12：町の前に かしこい命が出た（下の壁に 文明＝知恵 が出る時）。1つの星の回に1回・時代のことばと20秒あける
      if (v.wise && e === 'life' && inWindow && !said.has(`wise:${cy}`) && now - lastEra > ERA_GAP && now - lastTalk > 2500 && say('', [WISE_SAY], now)) { said.set(`wise:${cy}`, now); lastEra = now; }
      const fresh = freshSince(H, seen); seen = histMark(H);
      const freshE = freshSince(E, seenEv); seenEv = histMark(E);
      const small = freshE.filter((ev) => !ev.major && ev.cause); // 押した操作がきっかけの 小さなできごと（つながりの話だけに使う）
      for (const ev of [...freshE].reverse()) { if (!ev.tags?.watch || !inWindow) continue; const line = changeLine(ev, v); if (line) { pendingChange = { line, at: now, cause: !!ev.cause, type: ev.type }; break; } } // 窓で見える変化（新しい物を1つ）
      if (fresh.length || small.length) {
        let spoke = false;
        for (const ev of fresh) { // 危機の話は かならず（同じ話は1回・もどりと遺跡は窓で見ている時に）
          const cl = crisisLines(ev); if (!cl) continue;
          const key = `c:${ev.type}:${ev.tags?.kind}:${ev.tags?.stage}:${ev.t}`; if (said.has(key)) continue; said.set(key, now);
          if ((ev.type === 'return' || ev.type === 'rediscover') && !inWindow) { if (later.length < 3) later.push(cl); continue; }
          if (!spoke && now - lastTalk > 2500 && say('', cl, now)) spoke = true; else if (later.length < 3) later.push(cl);
        }
        if (fresh.some((ev) => crisisLines(ev))) return;
        for (const ev of [...small, ...fresh].sort((x, y) => (y.t ?? 0) - (x.t ?? 0))) { // 新しい物から1つだけ（大きなできごとと小さなできごとをまぜて）
          const line = connectLine(ev), key = `${causeOf(ev)?.act}:${ev.type}`;
          if (!line || now - lastTalk < TALK_GAP || now - (said.get(key) ?? -1e12) < SAME_GAP) continue;
          if (say('', [line], now)) { said.set(key, now); if (pendingChange?.cause) pendingChange = null; }
          break;
        }
      }
      if (pendingChange && (now - pendingChange.at > CHANGE_KEEP || (pendingChange.type === 'ruin' && now - lastEra < 30e3))) pendingChange = null; // 遺跡は 時代のことば（町が しずかに なったよ）と重ねない
      if (pendingChange && inWindow && now - lastChange > CHANGE_GAP && now - lastTalk > TALK_MS + 1500 && say('', [pendingChange.line], now)) { lastChange = now; pendingChange = null; }
    },
    welcome(a, b, awayMs) { // 生き物や年表を見ている時は、閉じてから（12/9 早回しの間にさわった生き物が おかえりで消えていた）
      // b は窓の view（main.js）→ 留守のまえと同じ形（snapOf）にしてくらべる（12/9 夕：view のままだと 命・町の数が読めず、危機の最中は止まっていた）
      const now = clock(), H = b.history || [], sb = { ...snapOf(b), planet: b.planet ?? null };
      if (a.mk) { const fr = freshSince(H, a.mk); sb.avert = (a.avert || 0) + fr.filter((ev) => ev.type === 'avert').length; sb.back = (a.back || 0) + fr.filter((ev) => ev.type === 'return').length; } // 80件で古い物が消えても数えられるように
      const lines = welcomeLines(a, sb, awayMs); era = eraOf(b); seen = histMark(H); seenEv = histMark(b.events || []);
      if (holo.busy) { hello = { lines, at: now }; return; }
      holo.talk('おかえり', lines, TALK_MS + 2000); lastTalk = now;
    },
    timeline(v) { holo.timeline(timeline(v)); },
    get lastTalk() { return lastTalk; },
  };
}
