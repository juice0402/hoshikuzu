// 歴史のできごと（03 の 2 Event）：時刻・種類・対象・原因のタグ。細かい tick は残さず、主なものだけ
const KEEP = 150, KEEP_MAJOR = 80;

// ルール版9：あとから来る効き目。押した操作は「しるし」s.marks（act・tick・until・power）になり、しばらく効く。
//   そのあいだに起きた関係のあるできごとには cause（いちばん新しい、関係のある しるし）をつける＝決まった規則で、運ではない
//   12/9 ゲームのデバッグ：効き目の道がない組はつけない（枝分かれ←広げる・町←知恵・命のもどり←育む は、しくみの中でつながっていなかった）
export const CAUSE_OF = {
  speciation: ['mutate', 'nurture'], fusion: ['mutate', 'nurture'], takeover: ['mutate'], radiation: ['mutate', 'nurture'],
  land: ['nurture', 'spread'], rescue: ['nurture', 'spread'],
  civ: ['prosper', 'nurture'], tech: ['wisdom', 'explore'], invent: ['wisdom'], fuseTech: ['wisdom', 'explore'],
  rediscover: ['explore', 'wisdom'], contact: ['explore'], trade: ['explore'], migrate: ['explore', 'spread'], float: ['wisdom', 'prosper'],
  avert: ['wisdom', 'explore'], climate: ['warm', 'cool'], oxygen: ['nurture', 'rain'],
};
// 向きのあるできごと：あたたかくなった時は「温める」だけ・ひえた時は「冷やす」だけ（前は向きが逆のしるしもついた）
// ルール版18：景色の変化（tags.kind のある land＝町と命が変えた土地・すす・けむり）には しるしの cause をつけない（前は「育むの ききめで はたけ」になった）
const CAUSE_DIR = { climate: (g) => (g.dir > 0 ? ['warm'] : ['cool']), land: (g) => (g.kind ? [] : CAUSE_OF.land) };
// しるしの今の強さ（押した時の強さから、終わりへ向けてまっすぐ弱くなる）
export const markPower = (m, t) => (t < m.tick || t >= m.until ? 0 : (m.power * (m.until - t)) / Math.max(1, m.until - m.tick));
// 操作ごとの今の効き目（いくつ重なっても 1 まで：1−Π(1−強さ)）
export function markOf(s, act) {
  let q = 1;
  for (const m of s.marks || []) if (m.act === act) q *= 1 - Math.min(1, markPower(m, s.tick));
  return 1 - q;
}
function causeFor(s, type, tags = {}) {
  const acts = CAUSE_DIR[type] ? CAUSE_DIR[type](tags || {}) : CAUSE_OF[type];
  if (!acts || !s.marks?.length) return null;
  let best = null;
  for (const m of s.marks) if (acts.includes(m.act) && markPower(m, s.tick) > 0 && (!best || m.tick > best.tick)) best = m;
  return best ? { act: best.act, tick: best.tick } : null;
}

export function addEvent(s, type, target, tags = {}, major = false) {
  const ev = { t: s.tick, type, target, tags, major };
  const cause = causeFor(s, type, tags);
  if (cause) ev.cause = cause;
  s.events.push(ev);
  if (s.events.length > KEEP) s.events.splice(0, s.events.length - KEEP);
  if (major) {
    s.history.push(ev);
    if (s.history.length > KEEP_MAJOR) s.history.splice(1, s.history.length - KEEP_MAJOR); // いちばん最初（惑星の誕生）は残す
  }
  noteMilestone(s, ev);
  return ev;
}

// ---- 回ごとの節目（ルール版9）：major の80件とは別に s.milestones に残す（歴史から押し出されない）----
//   星の誕生・はじめての命・陸へ・はじめての町・危機のはじまり・防いだ・崩壊・生まれ変わり・命がもどった・前の星の遺跡から発明・時代のかわり目（大きい物）
//   同じ回でくり返す物（危機・防いだ・遺跡・時代）は5つまで、そのあとは最後の物の tags.more を数える。ぜんぶで MILE_MAX をこえたら、古い回から1つの「まとめ」にする
const MILE_MAX = 150, MILE_REPEAT = 5, REPEAT = ['crisis', 'avert', 'rediscover', 'era'];
function isMilestone(list, ev, cycle) {
  const g = ev.tags || {}, here = (f) => { for (let i = list.length - 1; i >= 0 && list[i].cycle === cycle; i--) if (f(list[i])) return true; return false; };
  switch (ev.type) {
    case 'planet': case 'reborn': case 'avert': case 'collapse': case 'return': return true;
    case 'seeds': return true; // ルール版18：保管庫の草の種をまいた
    case 'land': return !g.kind; // ルール版18：景色の変化（kind あり）は節目にしない（前は「命が陸へ」と年表に出た）
    case 'life': case 'revival': return !here((m) => ['life', 'revival', 'return'].includes(m.type));
    case 'civ': return !here((m) => m.type === 'civ');
    case 'crisis': return g.stage === 'omen';
    case 'rediscover': return g.old != null && !here((m) => m.type === 'rediscover' && m.tags.old === g.old);
    case 'era': return !!ev.major;
    default: return false;
  }
}
const mileOf = (ev, cycle) => ({ t: ev.t, type: ev.type, target: ev.target, cycle, tags: { ...(ev.tags || {}) }, ...(ev.cause ? { cause: ev.cause } : {}) });
function pushMilestone(list, ev, cycle) {
  if (!isMilestone(list, ev, cycle)) return;
  if (REPEAT.includes(ev.type)) {
    let n = 0, last = null;
    for (let i = list.length - 1; i >= 0 && list[i].cycle === cycle; i--) if (list[i].type === ev.type) { n++; last = last || list[i]; }
    if (n >= MILE_REPEAT) { last.tags.more = (last.tags.more || 0) + 1; return; }
  }
  list.push(mileOf(ev, cycle));
  while (list.length > MILE_MAX) { // 古い回を「まとめ」1つに（その回の名前・町・陸・防いだ数・崩壊）
    const c = list[0].cycle, part = list.filter((m) => m.cycle === c);
    if (part.length <= 1 || c === cycle) { list.splice(0, 1); continue; }
    const first = part[0], cnt = (t) => part.filter((m) => m.type === t).reduce((a, m) => a + 1 + (m.tags.more || 0), 0);
    const sum = { t: first.t, type: 'cycle', cycle: c, tags: { name: part.find((m) => m.type === 'planet' || m.type === 'reborn')?.tags.name || null, land: cnt('land') > 0, civ: cnt('civ') > 0, avert: cnt('avert'), crisis: cnt('crisis'), collapse: part.find((m) => m.type === 'collapse')?.tags.kind || null } };
    list.splice(0, part.length, sum);
  }
}
export function noteMilestone(s, ev) { pushMilestone(s.milestones || (s.milestones = []), ev, s.cycle || 0); }
// 節目の文（窓の年表にそのまま出る＝数字を入れない。数は tags に残る）
export function milestoneText(m) {
  const g = m.tags || {};
  let t;
  switch (m.type) {
    case 'cycle': t = `むかしの星${g.name ? ` ${g.name}` : ''}：${[g.land ? '命が陸へ' : '', g.civ ? '町ができた' : '', g.avert ? (g.avert > 1 ? '危機を なんども 防いだ' : '危機を 防いだ') : '', g.collapse ? `${CRISIS_N[g.collapse] || '星の危機'}でくだけた` : ''].filter(Boolean).join('・') || '命の星だった'}`; break;
    case 'civ': t = `${MAT[g.material] || ''}町ができはじめた`; break;
    case 'rediscover': t = '町が、地層の下の前の星の遺跡から、古い知恵を見つけた'; break;
    case 'reborn': t = `星屑から、もう一度星が生まれた${g.name ? `（${g.name}）` : ''}`; break;
    default: t = eventText(m);
  }
  return t.replace(/[0-9０-９]+/g, '') + (g.more ? '（このあとも なんども）' : '');
}
// 前のセーブ（milestones がない）：今の history から作れる物だけ（回は今の回とみなす）
export function milestonesFromHistory(s) {
  const list = [];
  for (const ev of s.history || []) pushMilestone(list, ev, s.cycle || 0);
  return list;
}

const CAUSE = { temp: '気温が合わない', air: '息が苦しい', habitat: '住む場所が合わない', food: '食べ物が足りない', grav: '重力が重い', tox: '汚れ', shock: '急な変化', compete: 'ほかの系統との競争' };
const CRISIS_N = { sun: '太陽がまぶしくなる危機', asteroid: '大きな小惑星', core: '星の芯が冷えて空気がにげる危機', hot: '星が暑くなりすぎる危機', ice: '星が凍りつく危機' };
const ENERGYN = { fire: '火', electric: '電気', bio: '命の力', crystal: '結晶の共鳴', geo: '地熱', sun: '光' };
const ADAPTN = { big: '大きな体', slim: 'ほっそりした体', frill: 'えりのある体', pale: '白っぽい色', bright: 'あざやかな色', camo: 'まわりにとけこむ色', shell: '殻のある体', spikes: 'とげのある体', horns: '角のある体', eyes: '大きな目', fins: 'ヒレの長い体', legs: '脚の長い体' , neck: 'ながい くび', beak: 'くちばし' };
const MAT = { stone: '石の', shell: '殻の', fungus: '菌の', crystal: '結晶の', machine: '機械の' };

// 短い文（シェアの「歴史の短文」と開発者の観測に使う）
// ルール版17・18：町と命が変えた景色（land の tags.kind）の年表の文（数字なし）
const SCAPE_TEXT = {
  field: '町のまわりに はたけができた', pond: '町が ためいけを作った', pondLife: '水べの命が いけを作った', road: '町から 石のみちが のびた',
  cut: '町が きを きりはじめた', meadow: '群れが 草を食べて、草原になった', regrow: '森が もどってきた',
  soot: '町のけむりで、まわりが すすで くろくなった', sootClear: 'すすが ながれて、けしきが あかるく もどった',
  smokeWarm: '町のけむりで、星が あたたまってきた', smokeCool: 'けむりが はれて、星が すずしく もどってきた',
};
export function eventText(ev) {
  const g = ev.tags || {};
  switch (ev.type) {
    case 'planet': return `${g.name}が生まれた`;
    case 'life': return g.deep ? '深い海の熱いわき水のそばで、はじめての命が生まれた' : '海に、はじめての命が生まれた';
    case 'revival': return g.ancient ? 'ふたたび、地層にねむる古い命ににた命が生まれた' : 'ふたたび、命が生まれた';
    case 'speciation': return `${g.parent}から、${g.plan ? `${g.plan}の` : ''}新しい系統 ${ev.target} が分かれた`;
    case 'extinct': return `系統 ${ev.target} がいなくなった（${CAUSE[g.cause] || '数がへった'}）`;
    case 'climate': return g.dir > 0 ? '星があたたかくなっていく' : '星がひえていく';
    case 'civ': return `系統 ${g.lineage} が${MAT[g.material] || ''}町をつくりはじめた（${g.means === 'swarm' ? '群れで考えて・' : g.means === 'symbiosis' ? '手のかわりに共生で・' : g.means === 'tentacle' ? '触手で・' : ''}${ENERGYN[g.energy] || ''}の道${g.nomad ? '・さすらう町' : ''}）`;
    case 'tech': return `町の技術が ${g.level} 段になった`;
    case 'float': return '町が空に浮かびはじめた';
    case 'ruin': return '町が遺跡になった';
    case 'oxygen': return '空気に酸素がふえてきた';
    case 'comet': return '彗星の水がふりそそいだ';
    case 'impact': return g.natural ? '星のかけらがぶつかり、ながいふゆがきた' : '大きな星がぶつかり、月が生まれた';
    case 'tilt': return '星がかたむいた';
    case 'volcano': return '火山が火をふいた';
    case 'contact': return `町 ${ev.target} と町 ${g.other} が出会った`;
    case 'adopt': return `町 ${ev.target} が、町 ${g.from} から${ENERGYN[g.energy] || ''}の技術を受けついだ`;
    case 'war': return `町 ${ev.target} と町 ${g.other} があらそった`;
    case 'merge': return `町 ${ev.target} と町 ${g.other} がまざりあった`;
    case 'hunt': return `系統 ${ev.target} が、ほかの命をかりはじめた`;
    case 'mutual': return `系統 ${ev.target} が、系統 ${g.host} とたすけあって生きはじめた`;
    case 'parasite': return `系統 ${ev.target} が、系統 ${g.host} にすみつきはじめた`;
    case 'mimic': return `系統 ${ev.target} が、毒のある命ににた色になった`;
    case 'build': return `系統 ${ev.target} が${g.water ? '海にサンゴのすみか' : 'すみか'}をつくりはじめた`;
    case 'radiation': return '大きな絶滅のあと、いっきに新しい命が広がった';
    case 'fusion': return `系統 ${g.parent} と系統 ${g.host} がまざった命 ${ev.target} が生まれた`;
    case 'takeover': return `系統 ${g.parent} が、系統 ${g.host} の体をのっとった`;
    case 'invent': return `町 ${ev.target} が発明した（${g.fn}・${g.mat}・${g.en}・${g.lv} 段）`;
    case 'fuseTech': return `町 ${ev.target} が、ふたつの技術をまぜて発明した（${g.fn}・${g.lv} 段）`;
    case 'uplift': return '大地がもりあがり、山がそだった';
    case 'island': return '浅い海に、サンゴの島があらわれた';
    case 'rediscover': return g.old != null ? `町 ${ev.target} が、地層の下の前の星の遺跡から、古い知恵を見つけた` : `町 ${ev.target} が、遺跡から古い技術を見つけた`;
    case 'migrate': return `町 ${ev.target} が、すむ場所をうつした`;
    case 'trade': return `町 ${ev.target} と町 ${g.other} が、品物をやりとりしはじめた`;
    case 'thorns': return 'とげのある草が広がった';
    case 'poisonPlant': return '毒のある草が広がった';
    case 'tallTrees': return '背の高い木がのびた';
    case 'era': return { planet: '命のない時代になった', life: g.from === 'civ' ? '町がなくなり、命の時代にもどった' : '命の時代がはじまった', civ: '文明の時代がはじまった' }[g.to] || '時代がかわった';
    case 'seeds': return 'まもっていた草のたねから、めがでた';
    case 'land': return g.kind ? SCAPE_TEXT[g.kind === 'pond' && g.by === 'life' ? 'pondLife' : g.kind] || '景色がかわった' : '命が海から陸へ上がった';
    case 'rescue': return `系統 ${ev.target} が、絶滅をまぬがれた`;
    case 'crisis': return g.stage === 'peak' ? `${CRISIS_N[g.kind] || '星の危機'}が、いよいよせまる` : `${CRISIS_N[g.kind] || '星の危機'}の予兆があらわれた`;
    case 'avert': return `町の知恵で、${CRISIS_N[g.kind] || '星の危機'}を食い止めた`;
    case 'collapse': return `${CRISIS_N[g.kind] || '星の危機'}で、星がくだけた。コロニーは宇宙へ`;
    case 'reborn': return `星屑から、もう一度星が生まれた（${g.cycle} 回目の星 ${g.name}）`;
    case 'return': return g.how === 'vault' ? 'コロニーの保管庫から、命がもどった' : '前の星を生きのびた命が、あらわれた';
    // ルール版11（12/10）：見た目が環境に合っていく・やってくる・くらし・草木・家の建てかえ・町の行く先
    case 'adapt': return `系統 ${ev.target} が、すむ所に合う${ADAPTN[g.kind] || '体'}になってきた`;
    case 'arrive': return `系統 ${ev.target} が、となりの地域から窓の地域へやってきた`;
    case 'behave': return `系統 ${ev.target} が、${{ sleep: '冬ごもりをする', migrate: '季節で渡る', herd: '群れでくらす', pair: 'つがいでくらす', colony: '巣でくらす' }[g.how] || 'くらし方を変える'}ようになった`;
    case 'plantGrow': return { thorn: 'とげのある草がふえてきた', toxin: '毒のある草がふえてきた', tall: '木が高くのびてきた' }[g.kind] || '草木が変わってきた';
    case 'restyle': return `町 ${ev.target} が、${{ hot: '暑さ', cold: '寒さ', wet: '雨', dry: 'かわき', mild: 'おだやかな気候' }[g.to] || '気候'}に合わせた家に建てかえた`;
    case 'dig': return `町 ${ev.target} が、地下にもぐった（${g.hot ? '暑さ' : '寒さ'}をさけて）`;
    case 'dormant': return `町 ${ev.target} が、小さなしずかな村になった`;
    case 'revive': return `町 ${ev.target} が、また にぎわってきた`;
    case 'inherit': return `町 ${ev.target} を、系統 ${g.to} がうけついだ`;
    case 'error': return `計算を正した（${g.what}）`;
    default: return ev.type;
  }
}
