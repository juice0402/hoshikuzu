// 12/15 しょーくん「AIアシスタントがいきなり喋り始めて、状況が把握できないかも。チュートリアル的に進めたら流れが良さそう」
// はじめて降りた時の案内（1回だけ・何番めまで言ったかは セーブの guide）。見た目と ことばだけ（しくみは読まない）
//   hello → window → dock（大気を指す）→ menu（大気を開いた）→ watch（どれか押した・押さずに1分でも）… ここまでは ほかの AI の話を待たせる（holding）
//   そのあと life（生き物が窓に来た）→ proj（その45秒あと・足もとの光を指す）
//   言い終わってから 0.7秒あけて次へ（さわって消しても すすむ）。ことばはフォントにある字だけ（assistant.js の fontOK・テスト）
import { GROUP_OF } from './buttons.js';

export const STEPS = ['hello', 'window', 'dock', 'menu', 'watch', 'life', 'proj'];
export const INTRO_END = STEPS.indexOf('life'); // ここまでは ほかの話を待たせる
export const GUIDE_DONE = STEPS.length;
export const SAY = {
  hello: { title: 'はじめまして', lines: ['わたしは この へやの アシスタント', 'ここで 星を いっしょに みまもろうね'] },
  window: { lines: ['まどの むこうが あなたの 星', 'うまれた ばかりで まだ 命は いないよ'] },
  windowLife: { lines: ['まどの むこうが あなたの 星', 'もう ちいさな 命が うまれているよ'] }, // 宇宙で長くいて 命が先に うまれていた時
  dock: { lines: ['下の ボタンで 星に はたらきかけられるよ', 'まずは 大気を おしてみて'] },
  menu: { lines: ['温める・冷やす・雨', 'どれか ひとつ えらんでみて'] },
  watch: { lines: ['うん！ 星が すこしずつ かわるよ', 'あとは のんびり みまもろう', 'なにか あったら しらせるね'] },
  watchLate: { lines: ['ボタンは いつでも おせるよ', 'あとは のんびり みまもろう', 'なにか あったら しらせるね'] },
  life: { lines: ['生き物を さわると', 'くわしく みられるよ'] },
  proj: { lines: ['あしもとの ひかりを さわると', 'これまでの あゆみが みられるよ'] },
};
export const GUIDE_GAP = 700, FIRST_WAIT = 900, PRESS_WAIT = 60e3, PROJ_AFTER = 45e3, PROJ_GLOW = 9000, AI_GAP = 8000;
export const talkMs = (lines) => Math.max(4500, 1800 + 120 * lines.join('').length);

// holo：makeHolo（talk・mode）・point(k|null)：下のボタンを指す・glowProj(on)：足もとの光を指す
export function makeGuide({ holo, point = () => {}, glowProj = () => {}, clock = () => performance.now() }, step = 0) {
  let readyAt = null, shownAt = -1e12, waitFrom = null, acted = false, lifeAt = null, projOff = 0;
  const key = () => STEPS[step];
  const talk = (k, now) => { const t = SAY[k]; holo.talk(t.title || '', t.lines, talkMs(t.lines)); shownAt = now; };
  return {
    get step() { return step; },
    get holding() { return step < INTRO_END; },
    reset(n = 0) { step = n; readyAt = null; waitFrom = null; acted = false; lifeAt = null; point(null); glowProj(false); },
    pressed(k) { if (GROUP_OF[k]) acted = true; },
    tapProj() { if (projOff) { projOff = 0; glowProj(false); } if (key() === 'proj') step++; },
    // inWindow：部屋から窓を見ている・ready：降り立つ演出や くもりが おわった・menuOpen：開いている親・cast：窓の生き物の数・lastTalk：AI が最後に話した時刻
    tick({ inWindow, ready, menuOpen = null, era = 'planet', cast = 0, lastTalk = -1e12 }) {
      const now = clock();
      if (projOff && now > projOff) { projOff = 0; glowProj(false); }
      if (step >= GUIDE_DONE) return;
      if (!inWindow || !ready) { readyAt = null; return; }
      if (readyAt == null) readyAt = now;
      if (holo.mode) shownAt = now; // 何か出ている間は「最後に見えた時刻」をのばす
      const idle = !holo.mode && now - shownAt > GUIDE_GAP;
      switch (key()) {
        case 'hello': if (now - readyAt > FIRST_WAIT && !holo.mode) { talk('hello', now); step++; } break;
        case 'window': if (idle) { talk(era === 'planet' ? 'window' : 'windowLife', now); step++; } break;
        case 'dock':
          if (acted) { step = STEPS.indexOf('watch'); break; }
          if (menuOpen === 'atmos') { step++; break; } // 自分で 先に開いた
          if (idle) { talk('dock', now); point('atmos'); waitFrom = now; step++; }
          break;
        case 'menu':
          if (waitFrom == null) waitFrom = now;
          if (acted || menuOpen === 'atmos') { point(null); if (!acted) { talk('menu', now); waitFrom = now; } step++; break; }
          if (now - waitFrom > PRESS_WAIT) { point(null); talk('watchLate', now); step = INTRO_END; }
          break;
        case 'watch':
          if (waitFrom == null) waitFrom = now;
          if (acted) { talk('watch', now); step++; } else if (now - waitFrom > PRESS_WAIT && !holo.busy) { talk('watchLate', now); step++; }
          break;
        case 'life':
          if (era !== 'planet' && cast > 0 && idle && now - lastTalk > AI_GAP) { talk('life', now); lifeAt = now; step++; }
          break;
        case 'proj':
          if (lifeAt == null) lifeAt = now;
          if (now - lifeAt > PROJ_AFTER && idle && now - lastTalk > AI_GAP) { talk('proj', now); glowProj(true); projOff = now + PROJ_GLOW; step++; }
          break;
      }
    },
  };
}
