// 窓のボタンの出し方（12/10 しょーくん・ルール版12）：親の階層。下の壁には 親（大気・生命・文明）、押すと その中の3つ＋「もどる」
//   （前は 時代のボタン3つと「空」が同じ並びで、空も 環境を変えるボタンに見えた）
//   大気＝温める・冷やす・雨（どの時代でも）／生命＝育む・ゆらぎ・広げる（命がいる時・文明の時代も）／文明＝知恵・繁栄・探求（町がある時）
//   町の前でも、かしこい命がいれば 文明（知恵だけ・v.wise）。しくみに無い操作（costs に無い）は出さない・中が空の親は出さない
//   行は下からつむ（[key, 下からの行, たまり具合 0〜1]）。親は 大気・生命・文明 の順に下から（時代が進むと上にふえる）
//   開いている間は ほかの親はよけて、いちばん下が もどる・その上に中の3つ（多くて4行）
export const GROUPS = { atmos: ['warm', 'cool', 'rain'], life: ['nurture', 'mutate', 'spread'], civ: ['wisdom', 'prosper', 'explore'] };
export const GROUP_KEYS = Object.keys(GROUPS);
export const GROUP_OF = Object.fromEntries(Object.entries(GROUPS).flatMap(([g, ks]) => ks.map((k) => [k, g])));
// その時代に出す 中のボタン（has：しくみに ある操作か）
export function groupActs(v, g, era, has) {
  const alive = (v.lineages || []).length > 0;
  if (g === 'atmos') return GROUPS.atmos.filter(has);
  if (g === 'life') return era === 'planet' || !alive ? [] : GROUPS.life.filter(has);
  if (g === 'civ') return era === 'civ' ? GROUPS.civ.filter(has) : era === 'life' && v.wise ? ['wisdom'].filter(has) : [];
  return [];
}
// 開け閉め：親を押すと開く・同じ親か もどる で閉じる・さわらずに ms たつと閉じる（中のボタンを押すと、また ms のばす）
export function makeMenu(ms = 7000, open = null) {
  let on = open, at = open ? Infinity : -Infinity;
  return {
    toggle(g, now) { on = on === g ? null : g; at = now; },
    touch(now) { if (on) at = now; },
    openNow(now) { if (on && now - at > ms) on = null; return on; },
    set(g, now) { on = g; at = g ? now : -Infinity; },
  };
}
export function windowButtons(v, { era, costs = v.costs || {}, can, charge, open = null }) {
  const has = (k) => costs[k] != null, ok = (k) => (can(k) ? 1 : charge(k));
  const groups = GROUP_KEYS.filter((g) => groupActs(v, g, era, has).length);
  if (open && groups.includes(open)) {
    const out = [['close', 0, 1]];
    groupActs(v, open, era, has).forEach((k, i) => out.push([k, i + 1, ok(k)]));
    return out;
  }
  return groups.map((g, i) => [g, i, 1]);
}

// くだける星（ルール版9 の2回め）：景色が下へ流れきったら宇宙へ。星がなくなったら宇宙（開いた時・早回しのあとも同じ・セーブの mode もそろえる）
export const LIFT_AT = 0.9;
export const syncMode = (mode, v) => (mode === 'window' && (!v.planet || (v.planet.shatter && v.planet.shatter.progress >= LIFT_AT)) ? 'space' : mode);
