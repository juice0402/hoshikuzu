import{GROUP_OF}from './buttons.js';
export const STEPS=['hello','window','dock','menu','watch','life','proj'];
export const INTRO_END=STEPS.indexOf('life');
export const GUIDE_DONE=STEPS.length;
export const SAY={
hello:{title:'はじめまして',lines:['わたしは この へやの アシスタント','ここで 星を いっしょに みまもろうね']},
window:{lines:['まどの むこうが あなたの 星','うまれた ばかりで まだ 命は いないよ']},
windowLife:{lines:['まどの むこうが あなたの 星','もう ちいさな 命が うまれているよ']},
dock:{lines:['下の ボタンで 星に はたらきかけられるよ','まずは 大気を おしてみて']},
menu:{lines:['温める・冷やす・雨','どれか ひとつ えらんでみて']},
watch:{lines:['うん！ 星が すこしずつ かわるよ','あとは のんびり みまもろう','なにか あったら しらせるね']},
watchLate:{lines:['ボタンは いつでも おせるよ','あとは のんびり みまもろう','なにか あったら しらせるね']},
life:{lines:['生き物を さわると','くわしく みられるよ']},
proj:{lines:['あしもとの ひかりを さわると','これまでの あゆみが みられるよ']},
};
export const GUIDE_GAP=700,FIRST_WAIT=900,PRESS_WAIT=60e3,PROJ_AFTER=45e3,PROJ_GLOW=9000,AI_GAP=8000;
export const talkMs=(lines)=>Math.max(4500,1800 + 120*lines.join('').length);
export function makeGuide({holo,point=()=>{},glowProj=()=>{},clock=()=>performance.now()},step=0){
let readyAt=null,shownAt=-1e12,waitFrom=null,acted=false,lifeAt=null,projOff=0;
const key=()=>STEPS[step];
const talk=(k,now)=>{const t=SAY[k];holo.talk(t.title||'',t.lines,talkMs(t.lines));shownAt=now;};
return{
get step(){return step;},
get holding(){return step<INTRO_END;},
reset(n=0){step=n;readyAt=null;waitFrom=null;acted=false;lifeAt=null;point(null);glowProj(false);},
pressed(k){if(GROUP_OF[k])acted=true;},
tapProj(){if(projOff){projOff=0;glowProj(false);}if(key()==='proj')step++;},
tick({inWindow,ready,menuOpen=null,era='planet',cast=0,lastTalk=-1e12}){
const now=clock();
if(projOff&&now>projOff){projOff=0;glowProj(false);}
if(step>=GUIDE_DONE)return;
if(!inWindow||!ready){readyAt=null;return;}
if(readyAt==null)readyAt=now;
if(holo.mode)shownAt=now;
const idle=!holo.mode&&now - shownAt>GUIDE_GAP;
switch(key()){
case 'hello':if(now - readyAt>FIRST_WAIT&&!holo.mode){talk('hello',now);step++;}break;
case 'window':if(idle){talk(era==='planet'?'window':'windowLife',now);step++;}break;
case 'dock':
if(acted){step=STEPS.indexOf('watch');break;}
if(menuOpen==='atmos'){step++;break;}
if(idle){talk('dock',now);point('atmos');waitFrom=now;step++;}
break;
case 'menu':
if(waitFrom==null)waitFrom=now;
if(acted||menuOpen==='atmos'){point(null);if(!acted){talk('menu',now);waitFrom=now;}step++;break;}
if(now - waitFrom>PRESS_WAIT){point(null);talk('watchLate',now);step=INTRO_END;}
break;
case 'watch':
if(waitFrom==null)waitFrom=now;
if(acted){talk('watch',now);step++;}else if(now - waitFrom>PRESS_WAIT&&!holo.busy){talk('watchLate',now);step++;}
break;
case 'life':
if(era!=='planet'&&cast>0&&idle&&now - lastTalk>AI_GAP){talk('life',now);lifeAt=now;step++;}
break;
case 'proj':
if(lifeAt==null)lifeAt=now;
if(now - lifeAt>PROJ_AFTER&&idle&&now - lastTalk>AI_GAP){talk('proj',now);glowProj(true);projOff=now + PROJ_GLOW;step++;}
break;
}
},
};
}
