// 12/15 Game Center の実績（App Store のアプリだけ・docs/kobo/gamecenter.json と同じ ID）
// 星の節目を見とどけたら取れる（数のノルマ・ぜんぶ集める形は入れない）。窓の景色・しくみの結果は変えない（読むだけ）
// 呼ぶのは window.APP_ACHIEVE がある時だけ（工房の Web では何も起きない）。取った物は hoshikuzu.ach（星のセーブ hoshikuzu.v1 とは別）
// 取りこぼし防止：開いた時と app-gamecenter（あとから Game Center にサインインした時）に、取ってある物を全部もう一度送る
export const ACH_KEY = 'hoshikuzu.ach';
export const ACH_IDS = [
  'hoshi_planet', 'hoshi_life', 'hoshi_land', 'hoshi_town', 'hoshi_photo', 'hoshi_contact', 'hoshi_rare',
  'hoshi_float', 'hoshi_sea', 'hoshi_nora', 'hoshi_avert', 'hoshi_reborn', 'hoshi_memory',
];
// できごと（history・milestones の type）→ 実績
const OF_EVENT = { planet: 'hoshi_planet', life: 'hoshi_life', revival: 'hoshi_life', civ: 'hoshi_town', contact: 'hoshi_contact', float: 'hoshi_float', nora: 'hoshi_nora', avert: 'hoshi_avert', reborn: 'hoshi_reborn' };
export function achOfEvent(ev) {
  if (!ev || !ev.type) return null;
  if (ev.type === 'land') return ev.tags?.kind ? null : 'hoshi_land'; // 命が海から陸へ（景色の変化 kind は ちがう）
  if (ev.type === 'rediscover') return ev.tags?.old != null ? 'hoshi_memory' : null; // 前の星の遺跡から
  return OF_EVENT[ev.type] || null;
}

export function makeAchieve(win, store) {
  let got = [];
  try { got = JSON.parse(store?.getItem(ACH_KEY) || '[]'); } catch { got = []; }
  if (!Array.isArray(got)) got = [];
  got = got.filter((id) => ACH_IDS.includes(id));
  const send = (id) => { try { if (typeof win?.APP_ACHIEVE === 'function') win.APP_ACHIEVE(id); } catch { /* アプリの外・できない */ } };
  const save = () => { try { store?.setItem(ACH_KEY, JSON.stringify(got)); } catch { /* 書けなくても遊びは止めない */ } };
  const api = {
    give(id) {
      if (!id || got.includes(id) || !ACH_IDS.includes(id)) return false;
      got.push(id); save(); send(id);
      return true;
    },
    events(list) { if (list) for (const ev of list) api.give(achOfEvent(ev)); },
    // 降り立って窓で見ている星（めったに出ない地形・海の底のコロニー）
    planet(p) { if (!p) return; if (p.rare) api.give('hoshi_rare'); if (p.under) api.give('hoshi_sea'); },
    resend() { for (const id of got) send(id); },
    get got() { return [...got]; },
  };
  try { win?.addEventListener?.('app-gamecenter', () => api.resend()); } catch { /* ない */ }
  api.resend();
  return api;
}
