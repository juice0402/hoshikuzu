// 歴史のできごと（03 の 2 Event）：時刻・種類・対象・原因のタグ。細かい tick は残さず、主なものだけ
const KEEP = 150, KEEP_MAJOR = 80;

export function addEvent(s, type, target, tags = {}, major = false) {
  const ev = { t: s.tick, type, target, tags, major };
  s.events.push(ev);
  if (s.events.length > KEEP) s.events.splice(0, s.events.length - KEEP);
  if (major) {
    s.history.push(ev);
    if (s.history.length > KEEP_MAJOR) s.history.splice(1, s.history.length - KEEP_MAJOR); // いちばん最初（惑星の誕生）は残す
  }
  return ev;
}

const CAUSE = { temp: '気温が合わない', air: '息が苦しい', habitat: '住む場所が合わない', food: '食べ物が足りない', grav: '重力が重い', tox: '汚れ', shock: '急な変化', compete: 'ほかの系統との競争' };
const ENERGYN = { fire: '火', electric: '電気', bio: '命の力', crystal: '結晶の共鳴', geo: '地熱', sun: '光' };
const MAT = { stone: '石の', shell: '殻の', fungus: '菌の', crystal: '結晶の', machine: '機械の' };

// 短い文（シェアの「歴史の短文」と開発者の観測に使う）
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
    case 'rediscover': return `町 ${ev.target} が、遺跡から古い技術を見つけた`;
    case 'migrate': return `町 ${ev.target} が、すむ場所をうつした`;
    case 'trade': return `町 ${ev.target} と町 ${g.other} が、品物をやりとりしはじめた`;
    case 'thorns': return 'とげのある草が広がった';
    case 'poisonPlant': return '毒のある草が広がった';
    case 'tallTrees': return '背の高い木がのびた';
    case 'error': return `計算を正した（${g.what}）`;
    default: return ev.type;
  }
}
