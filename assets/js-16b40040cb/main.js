import{makeRng}from './core/rng.js';
import{createUniverse,act,step,view,canAct,spiceOpen,beginCatchUp,advance,jobTicksLeft}from './sim/world.js';
import{usableUniverse}from './sim/save-check.js';
import{makeBuffer,clear,clearT}from './view/pixels.js';
import{makeSpace,drawSpaceScene,drawSpaceGlow,prepSpaceSteps,spaceReady}from './view/space.js';
import{drawWindow,drawWindowGlow,windowBooting,windowSettling,windowThings}from './view/scene.js';
import{roomLayout,dockPitch,ROOM,drawRoomBack,drawRoomFront,drawRoomGlow,drawRoomShade,potLeafBox,drawPotLeaves}from './view/room.js';
import{LAND,landFx,makeNoise,drawLandWindow,drawLeafSway}from './view/landing.js';
import{makeGuide,GUIDE_DONE}from './view/guide.js';
import{roomLight,tintRoom,drawRoomLamp,drawRoomDay}from './view/room-light.js';
import{makeDock,makeToast,eventIcon,gatherStepOf}from './view/ui.js';
import{drawIcon}from './view/icons.js';
import{makeShareCard}from './view/share.js';
import{pickCreature,focus,castNow,ghostOf,showcaseCreature}from './view/land/things.js';
import{creatureInfo}from './view/creature-info.js';
import{makeHolo}from './view/holo.js';
import{setLifeDebug,setContractDebug,eraOf,costsOf}from './view/land/life.js';
import{makeAssistant,snapOf,histMark,freshSince,windowLook,makeBag}from './view/assistant.js';
import{WAIT_SAY}from './view/talk-lines.js';
import{windowButtons,makeMenu,syncMode,GROUPS}from './view/buttons.js';
import{makeSound,safeStore}from './audio/sound.js';
import{makeAchieve}from './view/achieve.js';
import{makeVolume}from './view/volume.js';
import{COEF}from './sim/params.js';
import{isPublicPlace}from './core/where.js';
const SAVE_KEY='hoshikuzu.v1';
const QS=new URLSearchParams(location.search);
let debugTime=QS.get('time')==null?undefined:Number(QS.get('time'));
const qn=(k)=>(QS.get(k)==null?undefined:Number(QS.get(k)));
let debugSeason=qn('season'),debugYear=qn('year');
setLifeDebug(QS.get('life'),{tilt:QS.get('tilt'),ecc:QS.get('ecc'),peri:QS.get('peri'),lat:QS.get('lat')});
setContractDebug({era:QS.get('era'),under:QS.get('under'),marks:QS.get('marks'),acts:QS.get('acts'),crisis:QS.get('crisis'),stage:QS.get('stage'),cp:QS.get('cp'),avert:QS.get('avert'),moves:QS.get('moves'),only:QS.get('only')});
const dbg={scene:false,fps60:false,panel:null};
let shotMode=false;
const SHOT_FX={calm:true};
const pressed={};
let wxWait=QS.get('wx'),winReady=false;
const cv=document.getElementById('sky'),ctx=cv.getContext('2d',{alpha:false});
const $=(id)=>document.getElementById(id);
const sound=makeSound();
for(const evn of['pointerdown','pointerup','touchend','keydown'])addEventListener(evn,()=>sound.unlock(),{capture:true,passive:true});
makeVolume($('snd'),$('vol'),sound);
let wasForming=null,fogged=false;
let s,mode='space',last=Date.now(),revealed=false,job=null,guideStep=0;
function load(){
let raw=null;
try{raw=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');}catch{raw=null;}
if(raw&&raw.universe&&raw.universe.schemaVersion===1){
if(usableUniverse(raw.universe)){
s=raw.universe;mode=raw.mode||'space';last=Number.isFinite(raw.last)?raw.last:Date.now();
revealed=raw.revealed??Boolean(s.planet);
guideStep=Number.isInteger(raw.guide)?raw.guide:revealed?GUIDE_DONE:0;
return;
}
try{localStorage.setItem(`${SAVE_KEY}.broken`,localStorage.getItem(SAVE_KEY));}catch{}
}
s=createUniverse(`u${Date.now().toString(36)}`);
if(raw&&typeof raw.dust==='number'){
s.stardust=Math.floor(raw.dust);s.totalGathered=Math.floor(raw.dust);s.collectors=raw.auto>0?1:0;
last=raw.last||Date.now();
}
}
function persist(){
if(dbg.scene)return;
try{localStorage.setItem(SAVE_KEY,JSON.stringify({v:1,universe:s,mode,last,revealed,guide:guideStep}));}catch{}
}
function save(){if(!document.hidden)last=Date.now()- jobTicksLeft(job)*1000;persist();}
load();
let dockRows=6;
let L,pix,back,front,scene,glow,shade,shadeLo,fx,lamp,litFront,tintKey=null,glowKey=null;
let leafBox=null,leafBg=null,leafSpr=null,landNoise=null;
const canvasOf=(w,h)=>{const c=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(w,h):Object.assign(document.createElement('canvas'),{width:w,height:h});const x=c.getContext('2d');if(!x)throw new Error('canvas');return{c,ctx:x,w,h};};
let sizeKey='';
function resize(){
const dpr=devicePixelRatio||1,safe=getComputedStyle($('safe'));
const sT=parseFloat(safe.paddingTop)||0,sB=parseFloat(safe.paddingBottom)||0,key=`${innerWidth}x${innerHeight}@${dpr}|${sT}|${sB}`;
if(key===sizeKey)return;
const keep={L,pix,back,front,leafBox,leafBg,leafSpr,landNoise,lamp,litFront,scene,fx,glow,shade,shadeLo,w:cv.width,h:cv.height};
try{build(dpr,sT,sB);sizeKey=key;}catch(err){
if(!keep.L){
for(const d of[2,1])if(d<dpr){try{build(d,sT,sB);sizeKey=key;return;}catch{}}
document.body.insertAdjacentHTML('beforeend','<p style="position:fixed;inset:40% 0 auto;margin:0;text-align:center;color:#eef0ff;font:16px/1.8 system-ui">がめんを つくれなかったよ<br>ほかの アプリを とじて もういちど ひらいてね</p>');
throw err;
}
({L,pix,back,front,leafBox,leafBg,leafSpr,landNoise,lamp,litFront,scene,fx,glow,shade,shadeLo}=keep);
cv.width=keep.w;cv.height=keep.h;tintKey=glowKey=null;sizeKey='';
}
}
function build(dpr,sT,sB){
L=roomLayout({cssW:innerWidth,cssH:innerHeight,dpr,safeTop:sT,safeBottom:sB});
cv.width=Math.round(innerWidth*dpr);cv.height=Math.round(innerHeight*dpr);
pix=canvasOf(L.W,L.H);
back=makeBuffer(L.W,L.H);clear(back,ROOM.wall);drawRoomBack(back,L);back.ctx.putImageData(back.img,0,0);
front=makeBuffer(L.W,L.H);clearT(front);drawRoomFront(front,L);front.ctx.putImageData(front.img,0,0);
{
leafBox=potLeafBox(L);
const nb=makeBuffer(L.W,L.H);clear(nb,ROOM.wall);drawRoomBack(nb,L,{noLeaves:true});nb.ctx.putImageData(nb.img,0,0);
leafBg=canvasOf(leafBox.w,leafBox.h);leafBg.ctx.drawImage(nb.c,leafBox.x0,leafBox.y0,leafBox.w,leafBox.h,0,0,leafBox.w,leafBox.h);
leafSpr=makeBuffer(leafBox.w,leafBox.h);clearT(leafSpr);drawPotLeaves(leafSpr,leafBox.x - leafBox.x0,leafBox.y - leafBox.y0);leafSpr.ctx.putImageData(leafSpr.img,0,0);
landNoise=makeNoise(canvasOf,L.win.w,L.win.h);
}
lamp=makeBuffer(L.W,L.H);clearT(lamp);drawRoomLamp(lamp,L);lamp.ctx.putImageData(lamp.img,0,0);
litFront=canvasOf(L.W,L.H);tintKey=glowKey=null;
scene=makeBuffer(L.win.w,L.win.h);
fx=canvasOf(Math.ceil((L.win.w*L.scale)/ 2),Math.ceil((L.win.h*L.scale)/ 2));
const gw=Math.ceil(cv.width / 2),gh=Math.ceil(cv.height / 2),k=L.scale / 2;
glow=canvasOf(gw,gh);
shade=canvasOf(gw,gh);shade.ctx.setTransform(k,0,0,k,L.ox / 2,L.oy / 2);drawRoomShade(shade.ctx,L);
shadeLo=canvasOf(L.W,L.H);drawRoomShade(shadeLo.ctx,L);
const st=document.documentElement.style,ui=L.ui;
for(const[k2,val]of[['--ip',ui.ip],['--px',ui.px],['--rowh',ui.rowh],['--gap',ui.gap],['--dock-r',ui.dockR],['--dock-b',ui.dockB],['--holo-b',ui.holoB],['--proj-b',ui.projB],['--corner-t',ui.cornerT],['--toast-t',ui.toastT]])st.setProperty(k2,`${val}px`);
st.setProperty('--win-t',`${(L.oy + L.win.y0*L.scale)/ dpr}px`);
st.setProperty('--win-b',`${(L.oy +(L.win.y0 + L.win.h)*L.scale)/ dpr}px`);
const winB=(L.oy +(L.win.y0 + L.win.h + 3)*L.scale)/ dpr;
const pitch=dockPitch({space:innerHeight - winB - ui.dockB,rowh:ui.rowh,gap:ui.gap});
st.setProperty('--pitch',`${pitch}px`);
dockRows=Math.max(3,Math.floor((innerHeight - winB - ui.dockB + pitch - ui.rowh)/ pitch));
}
addEventListener('resize',resize);resize();
const parts=[];
const center=()=>(sp?sp.center:[L.win.w>>1,Math.round(L.win.h*0.52)]);
function burst(n){
const r=makeRng('burst',s.totalGathered,n);
for(let i=0;i<n;i++)parts.push({a:r.range(0,Math.PI*2),d:r.range(50,85),t:0});
}
const GSTEP_SE=['gstep1','gstep2','gstep3'],GSTEP_MS=900;
let gStep=-1,gStepAt=-1e9,lastGatherAt=-1e9;
function gatherStep(){
lastGatherAt=performance.now();
const k=gatherStepOf(s.planet,s.totalGathered + s.queue.filter((q)=>q.type==='gather').length,COEF.formAt);
if(gStep<0||k<=gStep){gStep=k;dock.glint('gather',k,false);return;}
gStep=k;gStepAt=performance.now();
burst(6 + 6*k);dock.glint('gather',k,true);sound.se(GSTEP_SE[k - 1]);
}
const gatherSwell=()=>{const p=1 -(performance.now()- gStepAt)/ GSTEP_MS;return p>0&&gStep>0?p*p*(0.4 + 0.2*gStep):0;};
let firstPick=s.firstPick||null;
const pick=(choice)=>{
if(!act(s,'pick',choice))return;
if(!firstPick&&!s.firstPick){firstPick=choice;burst(10);}else{firstPick=null;formAt=performance.now();}
save();
};
let taught=[],teach=null;
try{taught=JSON.parse(localStorage.getItem('hoshikuzu.taught')||'[]');if(!Array.isArray(taught))taught=[];}catch{taught=[];}
const openGroup=(g)=>{
menu.toggle(g,performance.now());
if(!taught.includes(g)&&menu.openNow(performance.now())===g)teach={g,from:dock.slotOf(g)};
};
const ACTIONS={
gather:{label:'集める',icon:'gather',run:()=>{act(s,'gather');burst(8);gatherStep();}},
gravity:{label:'引力を生む',icon:'collector',run:()=>act(s,'collector')},
collector:{label:'引力を強める',icon:'collector',run:()=>act(s,'collector')},
down:{label:'降りる',icon:'down',run:()=>{const now=performance.now();mode='window';if(!revealed){revealed=true;revealAt=now;landAt(now + REVEAL_MS*LAND.first,0.8);}else{descendAt=now;landAt(now + DESCEND_MS*0.9,true);}save();}},
rock:{label:'岩',icon:'rock',kind:'gold',run:()=>pick('rock')},
ice:{label:'氷',icon:'ice',kind:'gold',run:()=>pick('ice')},
mystic:{label:'ふしぎな石',icon:'mystic',kind:'gold',run:()=>pick('mystic')},
rock2:{label:'岩',icon:'rock',kind:'gold',run:()=>pick('rock')},
ice2:{label:'氷',icon:'ice',kind:'gold',run:()=>pick('ice')},
mystic2:{label:'ふしぎな石',icon:'mystic',kind:'gold',run:()=>pick('mystic')},
atmos:{label:'大気',icon:'sky',run:()=>openGroup('atmos')},
life:{label:'生命',icon:'life',run:()=>openGroup('life')},
civ:{label:'文明',icon:'civ',run:()=>openGroup('civ')},
close:{label:'もどる',icon:'ret',run:()=>menu.set(null,performance.now())},
warm:{label:'温める',icon:'warm',run:()=>press('warm')},
cool:{label:'冷やす',icon:'cool',run:()=>press('cool')},
rain:{label:'雨',icon:'rain',run:()=>press('rain')},
nurture:{label:'育む',icon:'nurture',run:()=>press('nurture')},
mutate:{label:'ゆらぎ',icon:'mutate',run:()=>press('mutate')},
spread:{label:'広げる',icon:'spread',run:()=>press('spread')},
wisdom:{label:'知恵',icon:'wisdom',run:()=>press('wisdom')},
prosper:{label:'繁栄',icon:'prosper',run:()=>press('prosper')},
explore:{label:'探求',icon:'explore',run:()=>press('explore')},
comet:{label:'彗星',icon:'comet',run:()=>spiceRun('comet')},
impact:{label:'衝突',icon:'impact',run:()=>spiceRun('impact')},
tilt:{label:'かたむける',icon:'tilt',run:()=>spiceRun('tilt')},
volcano:{label:'火山',icon:'volcano',run:()=>spiceRun('volcano')},
share:{label:'写す',icon:'camera',kind:'corner',run:()=>shareNow()},
};
function press(k){if(job||settleAt)return;menu.touch(performance.now());if(act(s,k))pressed[k]=Date.now();}
const menu=makeMenu(7000,QS.get('menu')||(QS.get('sky')==='1'?'atmos':null));
const DOWN_CALM=700;
const dock=makeDock($('dock'),ACTIONS,(k)=>{if(k==='down'&&performance.now()- lastGatherAt<DOWN_CALM)return;ACTIONS[k].run();sound.press(k);guide.pressed(k);});
addEventListener('resize',()=>dock.fit());
drawIcon($('turn').querySelector('canvas'),'turn');
function buttons(v){
const costs=costsOf(v),charge=(k)=>Math.min(1,v.stardust /(k==='collector'?v.collectorCost:costs[k]));
const want=[];
if(v.planet?.shatter)want.push(['gather',0,1]);
else if(mode==='window'&&v.planet){
want.push(...windowButtons(v,{era:eraOf(v),costs,can:(k)=>canAct(s,k),charge,open:menu.openNow(performance.now())}));
}else if(v.planet&&v.planet.forming!=null){
want.push(['gather',0,1]);
let i=1;
for(const k of['comet','impact','tilt','volcano'])if(spiceOpen(s,k))want.push([k,i++,canAct(s,k)?1:charge(k)]);
}else if(!v.planet&&v.canForm){
(firstPick||v.firstPick?['mystic2','ice2','rock2']:['mystic','ice','rock']).forEach((k,i)=>want.push([k,i,1]));
}else{
let i=0;
want.push(['gather',i++,1]);
if(v.planet)want.push(['down',i++,1]);
if(s.collectors>0||canAct(s,'collector'))want.push([s.collectors?'collector':'gravity',i++,canAct(s,'collector')?1:charge('collector')]);
}
if(v.planet&&v.planet.forming==null&&!v.planet.shatter&&cam.z===1&&!job&&!settleAt)want.push(['share',0,1]);
dock.update(want);
if(teach){
const slots=menu.openNow(performance.now())===teach.g?want.filter(([k])=>GROUPS[teach.g].includes(k)).map(([,sl])=>sl):[];
if(slots.length){dock.branch(teach.from,slots);taught.push(teach.g);try{localStorage.setItem('hoshikuzu.taught',JSON.stringify(taught));}catch{}}
teach=null;
}
}
const REVEAL_MS=3400;
let revealAt=0,descendAt=0;
const DESCEND_MS=1800;
let landTd=0,landPre=false,landSnd=false,landSway=0,landUntil=0;
function landAt(td,pre){landTd=td;landPre=pre;landSnd=false;landSway=td;landUntil=Math.max(td + LAND.end,landSway + LAND.swayMs);}
const ease=(x)=>(x<0.5?4*x*x*x:1 -(-2*x + 2)**3 / 2);
function camera(now){
const p=revealed?(revealAt?Math.min(1,(now - revealAt)/ REVEAL_MS):1):0;
if(p>=1)return{z:1,tx:0,ty:0};
const zin=Math.ceil((cv.height / L.win.h)*1.04)/ L.scale;
const z=Math.max(1,zin +(1 - zin)*ease(p));
const wx=L.ox +(L.win.x0 + L.win.w / 2)*L.scale,wy=L.oy +(L.win.y0 + L.win.h / 2)*L.scale;
const k=ease(p);
const cx=cv.width / 2 +(wx - cv.width / 2)*k,cy=cv.height / 2 +(wy - cv.height / 2)*k;
return{z,tx:Math.round(cx - wx*z),ty:Math.round(cy - wy*z)};
}
let cam={z:1,tx:0,ty:0};
let wallTaps=[];
const holo=makeHolo($('holo'));
{const talk=holo.talk;holo.talk=(...a)=>{sound.se('ai');return talk(...a);};}
let holoUntil=0,holoLast=false;
const ai=makeAssistant(holo,undefined,{rand:Math.random,look:()=>(lastInSpace?null:windowLook(lastInfo,castNow()))});
const guide=makeGuide({holo,point:(k)=>dock.point(k),glowProj:(on)=>$('proj').classList.toggle('point',on)},guideStep);
let welcomeFrom=null;
const JOB_MS=30,JOB_FIRST=120,FOG_IN=0.45,FOG_OUT=0.9,SETTLE_MAX=4000;
let fog=0,settleAt=0,fastLeft=0,lastInfo=null,lastInSpace=null;
const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const fogPat=new Map();
function fogPattern(ctx,lv){
if(!fogPat.has(lv)){const c=document.createElement('canvas');c.width=c.height=4;const g=c.getContext('2d');g.fillStyle='#b4c0cc';BAYER.forEach((b,i)=>{if(b<lv)g.fillRect(i%4,i>>2,1,1);});fogPat.set(lv,ctx.createPattern(c,'repeat'));}
return fogPat.get(lv);
}
function drawRivulets(p,t,prog){
const{x0,y0,w,h}=L.win,R=makeRng('rivulet',w,h),N=3 + Math.round(w / 26),on=2 + Math.round(Math.min(1,prog)*(N - 2));
for(let i=0;i<N;i++){
const x=x0 + 2 + Math.floor(R.next()*(w - 5)),sp=0.07 + R.next()*0.09,off=R.next()*3,len=h*(0.35 + R.next()*0.4),seg=R.int(0,1e6);
if(i>=on)continue;
const head=((t*sp + off)%1.6)*h;
const top=Math.max(0,head - len),bot=Math.min(h - 1,head);
let xx=x;
for(let y=Math.floor(top / 3)*3;y<=bot;y +=3){
const k=((seg + Math.floor(y / 6)*7919)>>>0)%7,dx=k===0?-1:k===1?1:0;
xx=Math.max(x0 + 1,Math.min(x0 + w - 3,x + dx));
const a=Math.max(top,y),b=Math.min(bot + 1,y + 3),f=0.25 + 0.65*((a - top)/ Math.max(1,bot - top));
if(b<=a)continue;
p.globalAlpha=f;p.fillStyle='#e8f0f8';p.fillRect(xx,y0 + a,1,b - a);
p.globalAlpha=f*0.7;p.fillStyle='#7a8796';p.fillRect(xx + 1,y0 + a,1,b - a);
}
p.globalAlpha=1;
if(head<h - 2){p.fillStyle='#6f7c8c';p.fillRect(xx,y0 + Math.floor(head),2,2);p.fillStyle='#f4f8fc';p.fillRect(xx,y0 + Math.floor(head),1,1);}
}
}
function drawFog(p,t=0,prog=1){
const{x0,y0,w,h}=L.win,lv=Math.round(fog*10),band=Math.round(h*0.45);
p.globalAlpha=fog*0.45;p.fillStyle='#8e9aa8';p.fillRect(x0,y0,w,h);p.globalAlpha=1;
if(lv>0){p.fillStyle=fogPattern(p,lv);p.fillRect(x0,y0,w,h - band);p.fillStyle=fogPattern(p,Math.min(14,lv + 2));p.fillRect(x0,y0 + h - band,w,band);}
if(fog>0.3){
const rg=makeRng('fog',w,h),r=()=>rg.next(),n=Math.round(w*h / 260);
p.globalAlpha=Math.min(1,(fog - 0.3)*1.6);
for(let i=0;i<n;i++){
const x=x0 + 1 + Math.floor(r()*(w - 3)),y=y0 + 1 + Math.floor(r()*(h - 3)),big=r()<0.3;
p.fillStyle='#6f7c8c';p.fillRect(x,y,big?2:1,big?2:1);
p.fillStyle='#eef3f8';p.fillRect(x,y,1,1);
}
p.globalAlpha=1;
}
if(fog>0.6)drawRivulets(p,t,prog);
}
const jobWork=(j)=>(j?Math.max(0,j.coarse)*3.4 + Math.max(0,j.exact):0);
let jobAt=0,jobWork0=1;
const jobProg=()=>(job?Math.max(0,Math.min(1,1 - jobWork(job)/ jobWork0)):1);
const WAIT_TALK=1200,waitPick=makeBag(Math.random);let waitSay=null;
function catchUp(budget){
const t0=performance.now();
while(job&&performance.now()- t0<budget)if(advance(s,job,6))job=null;
if(!job){settleAt=performance.now();fastLeft=2;}
}
function settled(now){
settleAt=0;
if(holo.waiting)holo.hide();
if(fogged){fogged=false;sound.cue('clear');}
if(!welcomeFrom)return;
const w=welcomeFrom,vv=view(s);welcomeFrom=null;
if(w.away>=5*60e3&&((mode==='window'&&s.planet)||(vv.cycle||0)>(w.snap.cycle||0)))ai.welcome(w.snap,vv,w.away);
}
$('proj').addEventListener('click',(e)=>{
const hit=[...document.querySelectorAll('#dock .pb.in')].find((b)=>{const r=b.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;});
if(hit){hit.click();return;}
guide.tapProj();if(holo.mode==='log'){holo.hide();sound.se('holo_off');}else{focus.lid=focus.wid=null;ai.timeline(view(s));sound.se('log');}});
let winShift=[0,0];
function tapWindow(bx,by){
const vv=view(s),ids=new Set(vv.lineages.map((o)=>o.id));
const hit=bx>=0&&by>=0&&bx<L.win.w&&by<L.win.h&&!windowBooting()&&!job&&!settleAt?pickCreature(bx,by,(lid)=>ids.has(lid)||!!ghostOf(lid)):null;
const v=hit&&vv,l=v&&(v.lineages.find((o)=>o.id===hit.lid)||ghostOf(hit.lid));
if(!l){focus.lid=focus.wid=null;if(holo.mode==='info'){holo.hide();sound.se('holo_off');}return;}
focus.lid=hit.lid;focus.wid=hit.wid;holoUntil=performance.now()+ 14000;holoLast=!ids.has(l.id);
holo.show(creatureInfo(l,v,{last:holoLast}),l.id);sound.se('holo_on');
}
function holoTick(v,now){
if(!holo.key)return;
if(mode!=='window'||now>holoUntil||(!holoLast&&!v.lineages.some((o)=>o.id===holo.key))){focus.lid=focus.wid=null;holo.hide();}
}
cv.addEventListener('pointerdown',(e)=>{
if(e.clientY<innerHeight*0.1&&!isPublicPlace(location,window)){
wallTaps=wallTaps.filter((t)=>e.timeStamp - t<2500);wallTaps.push(e.timeStamp);
if(wallTaps.length>=5){wallTaps=[];openDebug();}
}
const dpr=L.dpr,[CX,CY]=center();
const px=(e.clientX*dpr - cam.tx)/ cam.z,py=(e.clientY*dpr - cam.ty)/ cam.z;
const bx=(px - L.ox)/ L.scale - L.win.x0,by=(py - L.oy)/ L.scale - L.win.y0;
if(holo.mode==='log'){holo.hide();sound.se('holo_off');return;}
if(mode==='window'&&s.planet){tapWindow(bx - winShift[0],by - winShift[1]);return;}
act(s,'gather');sound.se('tap');
const r=makeRng('tap',s.totalGathered,s.queue.length);
const a=Math.atan2(by - CY,bx - CX),d=Math.hypot(bx - CX,by - CY);
for(let i=0;i<5;i++)parts.push({a:a + r.range(-0.25,0.25),d:Math.max(20,d + r.range(-6,6)),t:0});
gatherStep();
});
const SHARE_TEXT='星屑テラリウム';
const appShare=()=>typeof window.APP_SHARE_IMAGE==='function';
let shareFile=null,shareURL='';
let shotBusy=false,shotAt=-1e9,shotTapAt=-1e9,shotNo=0,sendLock=0,sendNo=0;
function lockSend(p){
const t0=performance.now(),n=++sendNo,free=()=>{if(n===sendNo)sendLock=t0 + 1500;};
sendLock=t0 + 30000;
if(p&&typeof p.then==='function')p.then(free,free);else free();
}
async function shareNow(){
if(shotBusy||$('shot').classList.contains('on'))return;
shotBusy=true;
try{await makeShot();}finally{shotBusy=false;}
}
async function makeShot(){
const v=view(s);
if(!v.planet)return;
const fl=$('flash');fl.classList.remove('go');void fl.offsetWidth;fl.classList.add('go');
try{await document.fonts.load('40px "Stick Hoshi"','星');}catch{}
const rect={x:L.ox + L.win.x0*L.scale,y:L.oy + L.win.y0*L.scale,w:L.win.w*L.scale,h:L.win.h*L.scale,px:L.scale,things:lastInSpace?[]:windowThings()};
let card,url;
try{card=makeShareCard(cv,rect,v,s.seed,s);url=card.toDataURL('image/png');}catch{return;}
if(!url.startsWith('data:image/png'))return;
const box=$('shot'),send=$('send'),no=++shotNo;
shareURL=url;shareFile=null;send.hidden=true;
box.querySelector('img').src=url;
box.classList.add('on');shotAt=performance.now();if(!dbg.scene)ach.give('hoshi_photo');
if(appShare()||shotMode){send.hidden=false;return;}
card.toBlob((b)=>{
if(!b||no!==shotNo||!box.classList.contains('on'))return;
shareFile=new File([b],'hoshikuzu.png',{type:'image/png'});
try{send.hidden=!(navigator.canShare&&navigator.canShare({files:[shareFile]}));}catch{send.hidden=true;}
},'image/png');
}
$('shot').addEventListener('click',()=>{
const now=performance.now(),gap=now - shotTapAt;
shotTapAt=now;
if(now - shotAt>600&&gap>300){$('shot').classList.remove('on');shotNo++;}
});
$('send').addEventListener('click',(e)=>{
e.stopPropagation();
if(performance.now()<sendLock)return;
if(appShare()){
if(!shareURL)return;
try{lockSend(window.APP_SHARE_IMAGE(shareURL,SHARE_TEXT));}catch{lockSend();}
return;
}
if(!shareFile)return;
try{lockSend(navigator.share({files:[shareFile]}).catch(()=>{}));}catch{lockSend();}
});
drawIcon($('send').querySelector('canvas'),'send');
const toast=makeToast($('toast'));
let seenHistory=histMark(s.history);
const ach=makeAchieve(window,safeStore());
ach.events(s.history);ach.events(s.milestones);
let achSeen=histMark(s.history);
function achTick(v){
if(dbg.scene){achSeen=histMark(v.history||[]);return;}
const f=freshSince(v.history||[],achSeen);
if(f.length){achSeen=histMark(v.history);ach.events(f);}
if(mode==='window'&&revealed&&v.planet)ach.planet(v.planet);
}
function news(v){
const fresh=freshSince(v.history,seenHistory);
seenHistory=histMark(v.history);
if(!shotMode)for(const ev of fresh.slice(-2)){const icon=eventIcon(ev);if(icon)toast(icon);}
sound.events(fresh);
}
let sp=null,formAt=0;
const SPICE_MS={comet:1800,impact:3400,tilt:2000,volcano:3200};
const SPICE_COOL=1000,hits={comet:[],impact:[],tilt:[],volcano:[]};
let hitNo=0;
function spiceRun(k){
const last=hits[k][hits[k].length - 1];
if(last&&Date.now()- last.t<SPICE_COOL)return;
const moon=s.planet?(s.planet.moons||[]).length:0;
if(!act(s,k))return;
hits[k].push({t:Date.now(),n:hitNo++,moon});
pressed[k]=Date.now();
}
const spiceAges=()=>{
const now=Date.now(),out={};
for(const k of Object.keys(hits)){
hits[k]=hits[k].filter((h)=>now - h.t<SPICE_MS[k]);
if(hits[k].length)out[k]=hits[k].map((h)=>({age:now - h.t,n:h.n,moon:h.moon}));
}
return out;
};
const spiceBusy=()=>Object.values(hits).some((a)=>a.length);
const flare=()=>Math.max(0,...['impact','volcano'].map((k)=>(pressed[k]?0.3*(1 -(Date.now()- pressed[k]- 900)/ 2200)*(Date.now()- pressed[k]>900):0)));
let tiltShown=null;
function shownTilt(v,dt){
const target=v.planet?.tilt;
if(target==null){tiltShown=null;return null;}
if(tiltShown==null)tiltShown=target;
tiltShown +=(target - tiltShown)*Math.min(1,dt*2.2);
if(Math.abs(target - tiltShown)<0.05)tiltShown=target;
return tiltShown;
}
function spaceState(v){
const grow=v.planet?(formAt?Math.min(1,(performance.now()- formAt)/ 2500):1):0;
return{
parts,grow,collectors:v.collectors,calm:!!job,key:v.planet?`${s.seed}:${v.planet.name}`:'',
civLights:v.civs.filter((c)=>c.state==='alive').length,
cityEnergy:(v.civs.filter((c)=>c.state==='alive').sort((a,b)=>b.buildings - a.buildings)[0]||{}).energy||null,
heat:!v.planet?0:v.planet.forming!=null?Math.min(1,Math.max(0,1 - v.planet.forming*1.1)+ flare()):v.planet.born3?0:Math.max(0,1 - v.planet.age / 60),
spice:spiceAges(),tilt:tiltShown,moons:v.planet?v.planet.moons:[],rugged:v.planet?v.planet.rugged:0,
sunK:v.planet?1:0.55 + 0.45*Math.min(1,v.totalGathered / v.formAt),
swell:v.planet?0:gatherSwell(),
};
}
let prep=null,wasSpace=null,roomStage=0;
let warmLeft=0,warmBuf=null;
function prepSpace(v,t){
if(mode!=='window'||!v.planet?.shatter){prep=null;return;}
const key=`${s.seed}:${v.planet.name}`;
if(spaceReady(sp,L.win.w,L.win.h,s.seed,key)){
if(warmLeft>0){
warmLeft--;
if(!warmBuf||warmBuf.W!==L.win.w||warmBuf.H!==L.win.h)warmBuf=makeBuffer(L.win.w,L.win.h);
const st={...spaceState(v),calm:true},inf=drawSpaceScene(warmBuf,sp,v,t,st);st.lite=lite;
if(!warmLeft)drawSpaceGlow(fx.ctx,sp,inf,t,st);
}
return;
}
if(!prep)prep=prepSpaceSteps(L.win.w,L.win.h,s.seed,key,v.planet,spaceState(v));
const t0=performance.now();let r=null;
while(performance.now()- t0<2.5){r=prep.next();if(r.done){sp=r.value;prep=null;warmLeft=2;break;}}
}
function drawSpace(v,t,st){
if(!v.planet&&firstPick)v.firstPick=firstPick;
if(!sp||sp.w!==L.win.w||sp.h!==L.win.h||sp.seed!==s.seed)sp=makeSpace(L.win.w,L.win.h,s.seed);
return drawSpaceScene(scene,sp,v,t,st);
}
function roomGlow(RL){
const g=glow.ctx,k=L.scale / 2;
g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,glow.w,glow.h);
g.setTransform(k,0,0,k,L.ox / 2,L.oy / 2);
if(RL.lamp>0.01){g.globalAlpha=RL.lamp;drawRoomGlow(g,L);g.globalAlpha=1;}
drawRoomDay(g,L,RL);
g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='destination-out';g.drawImage(shade.c,0,0);g.globalCompositeOperation='source-over';
}
let acc=0,prev=performance.now();
let ema=0.033,lite=false,slowFor=0;
const turnMq=matchMedia('(orientation: landscape) and (max-height: 520px)');
let lastDraw=-1e9;
const perf={t0:0,raf:0,drawn:0,work:0,max:0,slow:null,out:{raf:0,drawn:0,work:0,max:0,slow:null}};
const seg={t:0,p:{}};
const mark=(k)=>{const n=performance.now();seg.p[k]=Math.round((n - seg.t)*10)/ 10;seg.t=n;};
function frame(now){
requestAnimationFrame(frame);
perf.raf++;
if(now - perf.t0>=1000){perf.out={raf:perf.raf,drawn:perf.drawn,work:perf.drawn?perf.work / perf.drawn:0,max:perf.max,slow:perf.slow};perf.slow=null;Object.assign(perf,{t0:now,raf:0,drawn:0,work:0,max:0});}
const hidden=$('shot').classList.contains('on')||turnMq.matches;
const busy=dbg.fps60||!!job||fog>0||windowBooting()||descendAt&&now - descendAt<DESCEND_MS + 100||(landTd&&now<landUntil + 100)||parts.length||(revealAt&&now - revealAt<REVEAL_MS + 200)||(formAt&&now - formAt<2700)||spiceBusy()||(tiltShown!=null&&s.planet&&tiltShown!==s.planet.tilt);
const gap=hidden?500:busy?1000 / 60:1000 / 30;
const due=lastDraw + gap;
if(now<due - 3)return;
lastDraw=now - due<gap?due:now;
const w0=performance.now();seg.t=w0;seg.p={};
const dt=Math.min(0.25,(now - prev)/ 1000);prev=now;
if(!hidden){ema +=(dt - ema)*0.08;slowFor=ema>0.045?slowFor + dt:0;if(slowFor>3&&!shotMode)lite=true;}
const young=s.planet&&s.planet.cooled!==false&&s.tick - s.planet.formedAt<600;
const forming=s.planet&&s.planet.cooled===false;
acc +=dt*(young?5:forming?2:1);
let n=0;
const frozen=!!lastInfo&&(!!job||(!!settleAt&&fog<1));
if(job){catchUp(JOB_MS);acc=0;}
const catching=frozen||fastLeft>0;
if(!frozen&&fastLeft>0)fastLeft--;
fog=job||settleAt?Math.min(1,fog + dt / FOG_IN):Math.max(0,fog - dt / FOG_OUT);
if((job||settleAt)&&fog>=1&&(holo.waiting||(job&&now - jobAt>WAIT_TALK&&!holo.busy)))holo.wait((holo.waiting&&waitSay)||(waitSay=waitPick(WAIT_SAY)),jobProg());
if(settleAt&&!job&&(performance.now()- settleAt>SETTLE_MAX||(!windowSettling()&&fog>=1&&fastLeft===0)))settled(now);
while(acc>=1&&n<50){step(s);acc -=1;n++;}
for(const p of parts)p.t +=dt*1.8;
while(parts.length&&parts[0].t>=1)parts.shift();
const v=view(s),t=now / 1000;
if(syncMode(mode,v)!==mode){mode='space';descendAt=0;landTd=0;setTimeout(save,60);if(!job&&!settleAt)sound.cue('space');}
{const fm=!!v.planet&&v.planet.forming!=null;if(wasForming&&!fm&&v.planet&&!job&&!settleAt)sound.cue('born');wasForming=fm;}
if(gStep>0&&v.planet){gStep=0;dock.glint('gather',0,false);}
mark('sim');
shownTilt(v,dt);
prepSpace(v,t);
if(v.planet)firstPick=null;
const inSpace=frozen?lastInSpace:!(mode==='window'&&v.planet),st=inSpace&&!frozen?spaceState(v):null;
const info=frozen?lastInfo:inSpace?drawSpace(v,t,st):drawWindow(scene,v,t,s.seed,{phase:debugTime,season:debugSeason,year:debugYear,fx:shotMode?SHOT_FX:pressed,lite,fast:catching,rush:fog>0.5,descend:descendAt?Math.min(1,(now - descendAt)/ DESCEND_MS):1});
lastInfo=info;lastInSpace=inSpace;
if(!winReady&&(inSpace||!windowBooting())&&!job&&!settleAt){winReady=true;document.documentElement.dataset.ready='1';if(wxWait&&!inSpace)pressed[wxWait]=Date.now()- 1500;}
sound.mood(info,inSpace,fog);
mark('win');
scene.ctx.putImageData(scene.img,0,0);
const RL=roomLight(info,inSpace);
if(wasSpace!==null&&inSpace!==wasSpace)roomStage=2;wasSpace=inSpace;
if(RL.tint!==tintKey&&roomStage!==2){tintKey=RL.tint;const f=litFront.ctx;f.clearRect(0,0,L.W,L.H);f.drawImage(front.c,0,0);f.globalCompositeOperation='source-atop';tintRoom(f,L.W,L.H,RL);f.globalCompositeOperation='source-over';}
if(RL.key!==glowKey&&roomStage===0){glowKey=RL.key;roomGlow(RL);}
if(roomStage)roomStage--;
const p=pix.ctx;
const lfA=landTd&&!inSpace&&!job?now - landTd:null,lfx=landFx(lfA,landPre);
if(landTd&&now>landUntil)landTd=0;
if(lfA!=null&&lfA>=0&&!landSnd){landSnd=true;if(!settleAt)sound.cue('landing');}
p.drawImage(back.c,0,0);drawLeafSway(p,leafBox,leafBg,leafSpr,landTd&&!inSpace&&!job?now - landSway:null);tintRoom(p,L.W,L.H,RL);p.drawImage(scene.c,L.win.x0,L.win.y0);
drawLandWindow(p,L.win,lfx,landNoise,now);
if(fog>0.01)drawFog(p,t,job?jobProg():1);
p.drawImage(litFront.c,0,0);
if(RL.lamp>0.01){p.globalAlpha=RL.lamp;p.drawImage(lamp.c,0,0);p.globalAlpha=1;}
p.drawImage(shadeLo.c,0,0);
winShift=inSpace?[0,0]:[info.shake||0,info.lift||0];
info.lamp=RL.lamp;
mark('room');
cam=camera(now);
if(cam.z!==1){ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#04050b';ctx.fillRect(0,0,cv.width,cv.height);}
if(lfx.jx||lfx.jy){ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#04050b';ctx.fillRect(0,0,cv.width,cv.height);}
ctx.setTransform(cam.z,0,0,cam.z,cam.tx,cam.ty);
ctx.globalCompositeOperation='source-over';ctx.imageSmoothingEnabled=false;
ctx.drawImage(pix.c,L.ox + lfx.jx*L.scale,L.oy + lfx.jy*L.scale,L.W*L.scale,L.H*L.scale);
ctx.imageSmoothingEnabled=true;
ctx.globalCompositeOperation='lighter';ctx.drawImage(glow.c,0,0,cv.width,cv.height);
mark('cv');
{
const k=L.scale / 2;
if(!frozen){
fx.ctx.setTransform(1,0,0,1,0,0);fx.ctx.clearRect(0,0,fx.w,fx.h);
fx.ctx.setTransform(k,0,0,k,0,0);
info.lite=lite;if(st)st.lite=lite;
if(inSpace)drawSpaceGlow(fx.ctx,sp,info,t,st);else drawWindowGlow(fx.ctx,info);
fx.ctx.setTransform(1,0,0,1,0,0);fx.ctx.globalCompositeOperation='destination-out';fx.ctx.drawImage(shade.c,(L.ox + L.win.x0*L.scale)/ 2,(L.oy + L.win.y0*L.scale)/ 2,fx.w,fx.h,0,0,fx.w,fx.h);fx.ctx.globalCompositeOperation='source-over';
}
if(fog<0.99){ctx.globalAlpha=1 - fog;ctx.drawImage(fx.c,L.ox + L.win.x0*L.scale,L.oy + L.win.y0*L.scale,fx.w*2,fx.h*2);ctx.globalAlpha=1;}
}
mark('glow');
ctx.globalCompositeOperation='source-over';
ctx.setTransform(1,0,0,1,0,0);
const veiled=!!job||!!settleAt;
if(!veiled)buttons(v);if(veiled)seenHistory=histMark(v.history||[]);else news(v);holoTick(v,now);achTick(v);
guide.tick({inWindow:mode==='window'&&!!v.planet&&!veiled,ready:cam.z===1&&!landTd&&fog===0,menuOpen:menu.openNow(now),era:eraOf(v),cast:lastInSpace?0:castNow().length,lastTalk:ai.lastTalk});if(guide.step!==guideStep){guideStep=guide.step;persist();}
ai.tick(v,shotMode||veiled||guide.holding||(mode!=='window'&&!(v.cycle>0||v.planet?.shatter||v.wreck)),mode==='window'&&!!v.planet);
$('proj').classList.toggle('on',mode==='window'&&!!v.planet&&cam.z===1);
mark('ui');
const w=performance.now()- w0;perf.drawn++;perf.work +=w;if(w>perf.max){perf.max=w;perf.slow={...seg.p};}
}
requestAnimationFrame((now)=>{prev=now;frame(now);setTimeout(resume,50);});
setInterval(save,15000);
addEventListener('pagehide',save);
function resume(){
if(job)return;
const away=Date.now()- last;
if(away>1500){
const snap=snapOf(view(s));job=beginCatchUp(s,away,1000);if(!jobTicksLeft(job))job=null;
jobAt=performance.now();jobWork0=Math.max(1,jobWork(job));
if(job||away>=5*60e3)welcomeFrom={snap,away};
if(job)catchUp(JOB_FIRST);
if(job){fogged=true;sound.se('fog');}
if(!job){settleAt=0;settled(performance.now());}
}
last=Date.now()- jobTicksLeft(job)*1000;persist();prev=performance.now();
}
document.addEventListener('visibilitychange',()=>{sound.hide(document.hidden);if(!document.hidden)resize();if(document.hidden){last=Date.now()- jobTicksLeft(job)*1000;persist();}else resume();});
addEventListener('pageshow',(e)=>{sound.hide(false);resize();if(e.persisted)resume();});
addEventListener('pagehide',()=>sound.hide(true));
const debugApi={
get s(){return s;},
get mode(){return mode;},
view:()=>view(s),
get inScene(){return dbg.scene;},
get fps60(){return dbg.fps60;},
set fps60(on){dbg.fps60=on;},
perf:()=>({...perf.out,lite,dpr:devicePixelRatio||1,cv:[cv.width,cv.height],low:[L.W,L.H,L.scale],job:Boolean(job)}),
jumpTo(next,sc){
dbg.scene=true;
s=next;mode=sc.mode;revealed=sc.revealed??true;guide.reset(guideStep=revealed?GUIDE_DONE:0);revealAt=0;landTd=0;job=null;settleAt=0;fog=0;fastLeft=0;welcomeFrom=null;formAt=0;sp=null;tiltShown=null;
firstPick=s.firstPick||null;seenHistory=histMark(s.history);parts.length=0;wasForming=null;fogged=false;
debugTime=sc.time;debugSeason=sc.season;debugYear=sc.year;setLifeDebug(sc.life,sc);setContractDebug(sc);menu.set(sc.menu||(sc.sky?'atmos':null),Infinity);
for(const k of Object.keys(pressed))delete pressed[k];for(const k of Object.keys(hits))hits[k]=[];
if(sc.wx)pressed[sc.wx]=Date.now()- 1500;
last=Date.now()-(sc.away||0);prev=performance.now();
if(sc.away)resume();
},
};
let shotTimers=[];
async function shotFromHash(){
const m=/^#shot=([a-z]+)$/.exec(location.hash||'');
if(!m)return;
let r=null;
try{r=(await import('./debug/shots.js')).shotScene(m[1]);}catch{r=null;}
if(!r)return;
for(const t of shotTimers)clearTimeout(t);
shotTimers=[];
shotMode=true;lite=false;holo.hide();$('shot').classList.remove('on');
debugApi.jumpTo(r.s,r.sc);
const later=(ms,f)=>shotTimers.push(setTimeout(f,ms));
const ready=()=>mode!=='window'||(!windowSettling()&&cam.z===1&&!job&&!settleAt);
let since=0;
const tryUntil=(f,tries=30)=>later(300,()=>{const ok=ready();since=ok?since||performance.now():0;if(!(ok&&f(performance.now()- since))&&tries>0)tryUntil(f,tries - 1);});
if(r.sc.taps)for(let i=0;i<r.sc.taps;i++)later(250 + i*200,()=>cv.dispatchEvent(new PointerEvent('pointerdown',{clientX:innerWidth*(0.38 +(i%5)*0.06),clientY:innerHeight*(0.3 +(i%3)*0.05),bubbles:true})));
if(r.sc.holo)tryUntil(()=>{const p=showcaseCreature();if(p)tapWindow(p.x,p.y);return holo.mode==='info';});
if(r.sc.card)tryUntil((held)=>{if(held<900)return false;shareNow();return true;});
}
if(navigator.webdriver===true){addEventListener('hashchange',shotFromHash);shotFromHash();}
function openDebug(){
if(dbg.panel){dbg.panel.toggle();return;}
import('./debug/panel.js').then((m)=>{dbg.panel=m.makePanel(debugApi);}).catch(()=>{});
}
