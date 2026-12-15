import{drawIcon}from './icons.js';
export const gatherStepOf=(planet,got,at)=>(planet?0:Math.max(0,Math.min(3,Math.floor((4*got)/ Math.max(1,at)))));
export function makeDock(root,defs,onPress){
const els={};
for(const[k,d]of Object.entries(defs)){
const b=document.createElement('button');
b.className=`pb ${d.kind||''}`;
b.innerHTML='<span class="txt"><canvas width="16" height="16"></canvas><b></b></span><i class="rule"><i class="spark"></i></i><i class="charge"></i>';
b.querySelector('b').textContent=d.label;
b.setAttribute('aria-label',d.label);
b.tabIndex=-1;
b.addEventListener('click',()=>{
if(!b.classList.contains('in')||!b.classList.contains('ready'))return;
const now=performance.now();
if(now<els[k].readyAt||now - els[k].moved<500)return;
b.classList.remove('pop','step','point');void b.offsetWidth;b.classList.add('pop');
onPress(k);
});
root.appendChild(b);
els[k]={b,icon:d.icon,dim:null,ready:null,shown:false,slot:-1,charge:-1,readyAt:0,moved:-1e9,delay:60,outT:0,corner:d.kind==='corner'};
}
const EXIT_MS=200;
const OUT_MS=800;
const sweep=(b,d)=>{b.style.setProperty('--d',`${d}ms`);b.classList.remove('sweep');void b.offsetWidth;b.classList.add('sweep');};
function update(want){
const now=performance.now(),on=new Map(want.map(([k,slot,c])=>[k,[slot,c]]));
let leaving=0;
const gone=Object.keys(els).filter((k)=>els[k].shown&&!on.has(k)).sort((a,b)=>els[a].slot - els[b].slot);
for(const k of gone){
const e=els[k];
e.shown=false;e.b.style.setProperty('--d','0ms');e.b.classList.remove('in','sweep');
if(!e.corner){
e.b.style.setProperty('--od',`${leaving*40}ms`);e.b.classList.add('out');leaving++;
clearTimeout(e.outT);
e.outT=setTimeout(()=>{e.b.classList.add('snap');e.b.classList.remove('out');void e.b.offsetWidth;e.b.classList.remove('snap');},OUT_MS);
}
}
const entering=Object.keys(els).filter((k)=>on.has(k)&&!els[k].shown).sort((a,b)=>on.get(a)[0]- on.get(b)[0]);
const wait=leaving?EXIT_MS:0,end=now + wait + 60 + Math.max(0,entering.length - 1)*110 + 820;
entering.forEach((k,i)=>{els[k].delay=wait + 60 + i*110;els[k].readyAt=end;});
for(const[k,e]of Object.entries(els)){
const w=on.get(k);
if(!w)continue;
const[slot,c]=w,ready=c>=1;
if(slot!==e.slot){if(e.shown)e.moved=now;e.slot=slot;e.b.style.setProperty('--slot',slot);}
const q=Math.round(Math.min(1,c)*20)/ 20;
if(q!==e.charge){e.charge=q;e.b.style.setProperty('--c',q);}
if(ready!==e.ready){
if(ready&&e.shown&&e.ready===false)sweep(e.b,0);
e.ready=ready;e.b.classList.toggle('ready',ready);
drawIcon(e.b.querySelector('canvas'),e.icon,!ready);
}
if(!e.shown){
e.shown=true;
if(e.b.classList.contains('out')){clearTimeout(e.outT);e.b.classList.add('snap');e.b.classList.remove('out');void e.b.offsetWidth;e.b.classList.remove('snap');}
const d=e.delay;
requestAnimationFrame(()=>{e.b.classList.add('in');sweep(e.b,d);});
}
}
}
function fit(){
let w=0;
for(const e of Object.values(els)){
const tw=e.b.querySelector('.txt').offsetWidth;
if(e.corner){if(tw)e.b.style.width=`calc(var(--dock-r) + ${Math.ceil(tw + 12)}px)`;}
else w=Math.max(w,tw);
}
if(w)root.style.setProperty('--colw',`${Math.ceil(w + 12)}px`);
}
document.fonts?.load('17px "Stick Hoshi"','集める').then(fit,fit);
function branch(from,slots){
if(!slots.length||from==null||from<0)return;
const top=Math.max(...slots),base=Math.min(from,...slots),w=document.createElement('div');
w.className='branch';
const trunk=document.createElement('i');
trunk.className='trunk';
trunk.style.cssText=`--s:${base};--n:${top - base}`;
w.appendChild(trunk);
[...slots].sort((a,b)=>a - b).forEach((sl,i)=>{
const t=document.createElement('i');
t.className='twig';
t.style.cssText=`--s:${sl};--d:${EXIT_MS + 380 + i*110}ms`;
w.appendChild(t);
});
root.appendChild(w);
setTimeout(()=>w.remove(),EXIT_MS + 380 + slots.length*110 + 1600);
}
const slotOf=(k)=>(els[k]&&els[k].shown?els[k].slot:-1);
function glint(k,st,go){
const e=els[k];
if(!e)return;
e.b.style.setProperty('--st',st);
if(!go||!e.shown)return;
sweep(e.b,0);e.b.classList.remove('step');void e.b.offsetWidth;e.b.classList.add('step');
}
function point(k){for(const[key,e]of Object.entries(els))e.b.classList.toggle('point',key===k);}
return{update,fit,branch,slotOf,glint,point};
}
export function makeToast(el,ms=3400){
const cv=el.querySelector('canvas'),queue=[];
let busy=false;
function next(){
if(!queue.length){busy=false;return;}
busy=true;
drawIcon(cv,queue.shift());
el.classList.remove('go');void el.offsetWidth;el.classList.add('go');
setTimeout(next,ms);
}
return(icon)=>{
queue.push(icon);
while(queue.length>2)queue.shift();
if(!busy)next();
};
}
export function eventIcon(ev){
switch(ev.type){
case 'planet':return 'planet';
case 'life':case 'revival':return 'sprout';
case 'extinct':return 'gone';
case 'climate':return ev.tags?.dir>0?'warm':'cool';
case 'civ':return 'house';
case 'tech':return 'spark';
case 'float':return 'float';
case 'ruin':return 'ruin';
case 'oxygen':return 'bubble';
case 'comet':case 'impact':case 'tilt':case 'volcano':return ev.type;
default:return null;
}
}
