import{makeEngine}from './engine.js';
import{makeBgm}from './bgm.js';
import{SE,PRESS_SE,eventSe}from './se.js';
export const SOUND_KEY='hoshikuzu.sound';
export const DEFAULT_VOL={music:0.6,se:0.7};
const c01=(x,d)=>(typeof x==='number'&&isFinite(x)?Math.max(0,Math.min(1,x)):d);
export function readVol(store){
let raw=null;
try{raw=JSON.parse(store?.getItem(SOUND_KEY)||'null');}catch{raw=null;}
return{music:c01(raw?.music,DEFAULT_VOL.music),se:c01(raw?.se,DEFAULT_VOL.se)};
}
export function moodOf(info,inSpace,fog=0){
if(inSpace||!info)return{space:1,fog};
const L=info.L||{},wx=info.wx||{},cr=info.crisis;
const sign=cr&&cr.signs?Math.max(0,...Object.values(cr.signs).map((x)=>+x||0)):0;
const crisis=Math.max(cr?Math.min(1,0.25 + 0.75*sign):0,info.shatter||0);
return{space:0,night:L.night||0,rain:wx.rain||0,snow:wx.snow||0,wind:Math.min(1,Math.abs(wx.wind||1)/ 1.6),sea:info.under?1:0,crisis,fog};
}
const GAP={tap:70};
export function safeStore(){try{return typeof localStorage!=='undefined'?localStorage:null;}catch{return null;}}
export function makeSound(store=safeStore()){
const vol=readVol(store);
let E=null,bgm=null,timer=0,mood={space:1},moodAt=0,lastEv=-1e9,hidden=false;
const last={};
const save=()=>{try{store?.setItem(SOUND_KEY,JSON.stringify(vol));}catch{}};
const ok=()=>E&&E.running()&&!hidden;
const quiet=()=>vol.music<=0&&vol.se<=0;
function boot(){
E=makeEngine(vol);
if(!E)return;
bgm=makeBgm(E);bgm.mood(mood);
let again=false;
E.ctx.addEventListener?.('statechange',()=>{
const st=E.ctx.state;
if(hidden||quiet()||again||st==='running'||st==='closed')return;
again=true;
E.ctx.resume().catch(()=>{}).finally(()=>{again=false;});
});
timer=setInterval(()=>{if(!ok()||vol.music<=0)return;if(!bgm.on){bgm.start();E.setMusic(vol.music,1.4);}bgm.tick();},250);
}
const api={
unlock(){if(!E)boot();if(E&&!hidden&&!quiet()&&!E.running())E.kick();},
mood(info,inSpace,fog){
const now=typeof performance!=='undefined'?performance.now():Date.now();
if(now - moodAt<250)return;
moodAt=now;
if(info&&info.boot&&!inSpace)return;
mood=moodOf(info,inSpace,fog);
if(bgm)bgm.mood(mood);
},
se(name,force){
if(!ok()||!SE[name]||vol.se<=0)return false;
const now=performance.now();
if(now -(last[name]||-1e9)<(GAP[name]??250))return false;
if(name==='ai'&&!force&&now - lastEv<1500)return false;
last[name]=now;
SE[name](E);
return true;
},
press(k){const n=PRESS_SE[k];return n?api.se(n):false;},
cue(name){if(api.se(name))lastEv=performance.now();},
events(fresh){const n=eventSe(fresh);if(n)api.cue(n);},
hide(h){hidden=h;if(!E)return;if(h||quiet())E.ctx.suspend().catch(()=>{});else E.ctx.resume().catch(()=>{});},
get vol(){return{...vol};},
setVol(k,v){
vol[k]=c01(v,vol[k]);save();
if(!E)return;
if(k==='music'){if(bgm.on)E.setMusic(vol.music);}else E.setSe(vol.se);
if(quiet())E.ctx.suspend().catch(()=>{});else if(!hidden&&!E.running())E.kick();
},
get state(){return E?E.ctx.state:'none';},
stop(){clearInterval(timer);},
};
return api;
}
