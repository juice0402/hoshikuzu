// コロニーのAI（12/9 しょーくん「ホログラムは未来のアシスタントAIみたいなポジションがいい」・名前はまだ）
//   床の投影機の光の板（holo.js）で短く話す。やさしい・短い・しゃべりすぎない・数字なし
//   ・おかえり：しばらく留守にして開いた時（早回しが終わってから）。そのあいだのできごとを1〜3行
//   ・つながり：きっかけ（ev.cause＝押した操作）のあるできごとが起きた時に1行（1〜2分に1回まで・同じ話はくり返さない）
//   ・時代のかわり目：「命が うまれたよ」「町が できたよ」など
//   ・年表：投影機をタップすると、星の歩みを古い順に（小さな絵＋短い文・「むかし」「すこしまえ」「さいきん」）
//   漢字はフォントにある物だけ（TALK_KANJI＝tools/font_subset.py の TALK・ほかは KANJI・SHARE・INFO）
import { eventIcon } from './ui.js';
import { causeOf, eraOf } from './land/life.js';

export const TALK_KANJI = '時季節新育繁探求';
export const ACTN = { nurture: '育む', spread: '広げる', wisdom: '知恵', prosper: '繁栄', explore: '探求', warm: '温める', cool: '冷やす', rain: '雨', mutate: 'ゆらぎ' };
export const TALK_GAP = 90e3, SAME_GAP = 300e3, ERA_GAP = 20e3, TALK_MS = 7000; // つながりは90秒に1回まで・同じ話は5分あける

// 留守のまえとあとの様子（数だけ・数字は言わない）
export function snapOf(v) {
  return { tick: v.tick, lin: (v.lineages || []).length, civ: (v.civs || []).filter((c) => c.state === 'alive').length, ext: v.extinctCount || 0, tech: Math.max(0, ...(v.civs || []).map((c) => c.techLevel || 0)), hist: (v.history || []).length };
}
// おかえり（1〜3行）
export function welcomeLines(a, b, awayMs, yearMs = 20 * 60e3) {
  const out = [];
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
    case 'speciation': return `あの時の ${n}で、あたらしい 命が うまれたよ`;
    case 'life': case 'revival': return `あの時の ${n}で、命が うまれたよ`;
    case 'civ': return `あの時の ${n}で、町が できたよ`;
    case 'tech': return `あの時の ${n}で、町が あたらしい ものを 作ったよ`;
    case 'float': return `あの時の ${n}で、町が 空に うかんだよ`;
    case 'extinct': return `あの時の ${n}のあと、いなくなった 命が いるよ`;
    case 'climate': return `あの時の ${n}で、星の 気温が かわってきたよ`;
    case 'oxygen': return `あの時の ${n}で、空気に 酸素が ふえてきたよ`;
    default: return `あの時の ${n}が、いま きいてきたよ`;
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
  speciation: () => 'あたらしい 命が わかれた', extinct: () => 'いなくなった 命が いた', climate: (g) => (g.dir > 0 ? '星が あたたかく なった' : '星が ひえて いった'),
  civ: () => '町が できた', tech: () => '町が あたらしい ものを 作った', float: () => '町が 空に うかんだ', ruin: () => '町が 遺跡に なった',
  oxygen: () => '空気に 酸素が ふえた', comet: () => '彗星の 水が ふりそそいだ', impact: (g) => (g.natural ? '星の かけらが ぶつかった' : '大きな 星が ぶつかり 月が うまれた'),
  tilt: () => '星が かたむいた', volcano: () => '火山が 火を ふいた', war: () => '町と 町が あらそった', contact: () => '町と 町が であった', rebirth: () => '星が うまれかわった',
};
// 物語のように：はじめての○○（種類ごとの最初）と、さいきんのできごと。同じ種類は2回まで（あらそい・いなくなった命などがならばない）
const TLI = { war: 'impact', contact: 'house', speciation: 'sprout', rebirth: 'planet' };
export function timeline(v, max = 14) {
  const all = (v.history || []).filter((e) => TL[e.type]), now = v.tick ?? 0, t0 = all.length ? all[0].t : now, span = Math.max(1, now - t0);
  const firsts = new Set(), recent = new Set(all.slice(-5));
  all.forEach((e) => { if (![...firsts].some((f) => f.type === e.type)) firsts.add(e); });
  const cnt = {}, H = all.filter((e) => (firsts.has(e) || recent.has(e)) && (cnt[e.type] = (cnt[e.type] || 0) + 1) <= 2);
  const out = [];
  for (const e of H) {
    const text = TL[e.type](e.tags || {}), age = (now - e.t) / span, when = age > 0.6 ? 'むかし' : age > 0.2 ? 'すこしまえ' : 'さいきん';
    const last = out[out.length - 1];
    if (last && last.text === text) { last.when = when; continue; } // 同じできごとがつづく時は1行に
    if (e.type === 'civ' && !out.some((x) => x.type === 'civ')) out.push({ type: 'civ', icon: eventIcon(e) || 'house', text: 'はじめての 町が できた', when });
    else out.push({ type: e.type, icon: eventIcon(e) || TLI[e.type] || 'planet', text, when });
  }
  return out.length > max ? [out[0], ...out.slice(-(max - 1))] : out; // いちばん古い誕生と、近いできごと
}

// 話す役（main.js から毎こま tick）：holo は holo.js の makeHolo（talk・timeline・busy）
export function makeAssistant(holo, clock = () => performance.now()) {
  let era = null, seen = -1, lastTalk = -1e12, lastEra = -1e12;
  const said = new Map();
  const say = (title, lines, now) => { if (holo.busy) return false; holo.talk(title, lines, TALK_MS); lastTalk = now; return true; };
  return {
    tick(v, quiet = false) {
      const now = clock(), e = eraOf(v), H = v.history || [];
      if (seen < 0 || quiet) { seen = H.length; era = e; return; } // 開いた時・早回しの間は話さない（あとで おかえり）
      if (e !== era) { const line = eraLine(era, e); era = e; if (line && now - lastEra > ERA_GAP && say('', [line], now)) lastEra = now; }
      if (H.length > seen) {
        const fresh = H.slice(seen); seen = H.length;
        for (const ev of fresh.reverse()) { // 新しい物から1つだけ
          const line = connectLine(ev), key = `${causeOf(ev)?.act}:${ev.type}`;
          if (!line || now - lastTalk < TALK_GAP || now - (said.get(key) ?? -1e12) < SAME_GAP) continue;
          if (say('', [line], now)) said.set(key, now);
          break;
        }
      } else if (H.length < seen) seen = H.length;
    },
    welcome(a, b, awayMs) { const now = clock(); era = eraOf(b); seen = (b.history || []).length; holo.talk('おかえり', welcomeLines(a, b, awayMs), TALK_MS + 2000); lastTalk = now; },
    timeline(v) { holo.timeline(timeline(v)); },
    get lastTalk() { return lastTalk; },
  };
}
