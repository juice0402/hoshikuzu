// 窓のボタンの出し方（12/9 夜・ルール版9）：時代ごとに3つまで＋「空」。空を開くと その上の行に 温める・冷やす・雨
//   惑星の時代：空だけ／生命：育む・ゆらぎ・広げる／文明：知恵・繁栄・探求。しくみに無い操作（costs に無い）は出さない
//   今のしくみの間（育む などが無い）は ゆらぎ＋空（＝前の4つ）。行は下からつむ（[key, 下からの行, たまり具合 0〜1]）
export const ERA_ACTS = { planet: [], life: ['nurture', 'mutate', 'spread'], civ: ['wisdom', 'prosper', 'explore'] };
export const SKY_ACTS = ['warm', 'cool', 'rain'];
// 空の開け閉め：押すと開く・もう一度押すと閉じる・さわらずに ms たつと閉じる（温める・冷やす・雨を押すと、また ms のばす）
export function makeSky(ms = 7000, open = false) {
  let on = open, at = open ? Infinity : -Infinity;
  return {
    toggle(now) { on = !on; at = now; },
    touch(now) { if (on) at = now; },
    isOpen(now) { if (on && now - at > ms) on = false; return on; },
    set(v, now) { on = v; at = v ? now : -Infinity; },
  };
}
// rows：窓の下に入る行の数（12/10：小さい画面で空を開くと 雨 が窓の枠にかかっていた → 入らない時は、空を開いている間だけ時代のボタンがよける）
export function windowButtons(v, { era, costs = v.costs || {}, can, charge, sky, rows = Infinity }) {
  const out = [], has = (k) => costs[k] != null, ok = (k) => (can(k) ? 1 : charge(k));
  const nSky = SKY_ACTS.filter(has).length;
  let row = 0;
  if (sky && nSky) {
    const nEra = (ERA_ACTS[era] || []).filter((k) => has(k) && (k !== 'mutate' || (v.lineages || []).length)).length || (era !== 'planet' && (v.lineages || []).length && has('mutate') ? 1 : 0);
    if (nEra + 1 + nSky > rows) { out.push(['skyBack', 0, 1]); SKY_ACTS.forEach((k) => { if (has(k)) out.push([k, ++row, ok(k)]); }); return out; }
  }
  for (const k of ERA_ACTS[era] || []) if (has(k) && (k !== 'mutate' || (v.lineages || []).length)) out.push([k, row++, ok(k)]);
  if (!row && era !== 'planet' && (v.lineages || []).length && has('mutate')) out.push(['mutate', row++, ok('mutate')]); // 今のしくみ：命が生まれたら「ゆらぎ」（ふしぎな光の雨）
  out.push([sky && nSky ? 'skyBack' : 'sky', row, 1]); // 12/10 しょーくん：空を開いている間は、空の場所が「もどる」（押すと閉じて 時代のボタンにもどる）
  if (sky) { let r = row; SKY_ACTS.forEach((k) => { if (has(k)) out.push([k, ++r, ok(k)]); }); } // しくみに無い物のあとも つめる
  return out;
}

// くだける星（ルール版9 の2回め）：景色が下へ流れきったら宇宙へ。星がなくなったら宇宙（開いた時・早回しのあとも同じ・セーブの mode もそろえる）
export const LIFT_AT = 0.9;
export const syncMode = (mode, v) => (mode === 'window' && (!v.planet || (v.planet.shatter && v.planet.shatter.progress >= LIFT_AT)) ? 'space' : mode);
