// 12/15 App Store のスクショの場面（【ios】ios-kobo PR #78 が自動で撮る）
// main.js が location.hash の #shot=<名前> を見て、navigator.webdriver が true の時だけ読む（人がさわるアプリと工房では動かない＝かくし機能にならない）
// デバッグの「場面へジャンプ」と同じ形（セーブしない・実績を取らない）。かくし実績の場面（空の町・海の底・危機・生まれ変わり・前の星の遺跡）は使わない
// 開いて6秒以内に見どころになるように、町は早く町ができる星（shot-town-37・3500 tick・ブラウザで約2.5秒）
import { SCENES, grow } from './scenes.js';

const byName = (n) => { const sc = SCENES.find((x) => x.name === n); if (!sc) throw new Error(`場面がない：${n}`); return sc; };
const TOWN = { name: 'スクショ：町', mode: 'window', seed: 'shot-town-37', opts: { gather: 300, form: 'rock', ticks: 3500 }, season: 1 };
// 季節は夏にきめる（季節は時計で回るので、きめないと 日の入りの時刻と空の色が 撮るたびに変わる）
export const SHOTS = {
  dust: { ...byName('宇宙のはじめ'), taps: 12, revealed: false }, // 星屑を集めているところ（はじめての人と同じ 窓いっぱいの宇宙・集めるを12回＝45回目の段まで）
  born: byName('生まれかけ（彗星→火山→衝突）'), // 生まれかけの星（材料とスパイス）
  life: { ...byName('緑の星・昼'), season: 1 }, // 命が育つ窓
  holo: { ...byName('緑の星・昼'), season: 1, holo: true }, // 窓の生き物のホログラム
  town: { ...TOWN, time: 0.68 }, // 町（夕方）
  photo: { ...TOWN, time: 0.45, card: true }, // 写すの記念写真と「送る」
};
export function shotScene(name) {
  const sc = Object.hasOwn(SHOTS, name) ? SHOTS[name] : null;
  return sc ? { s: grow(sc.seed, sc.opts), sc } : null;
}
