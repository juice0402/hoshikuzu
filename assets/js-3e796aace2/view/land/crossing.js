import{drawCreature,FRAMES}from '../../art/creature.js';
import{ROLE}from '../../art/palette.js';
import{hashString}from '../../core/rng.js';
import{K}from './terrain.js';
import{nocturnal}from './life.js';
const LOOK={look:true};
const FLAPPERS=['avian','bat','insect'];
export const CROSS={flock:{every:80,dur:16,off:0},herd:{every:110,dur:30,off:45}};
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const FORCE=typeof location!=='undefined'?new URLSearchParams(location.search).get('cross'):null;
export function crossPlan(kind,t,cands,force=FORCE){
const C=CROSS[kind],q=t + C.off,k=force===kind?Math.floor(t / C.dur):Math.floor(q / C.every),u=force===kind?(t%C.dur)/ C.dur:(q - k*C.every)/ C.dur;
if(u<0||u>=1||!cands.length)return null;
const h=hashString(`${kind}:${k}`);
if((h>>>5)%4===0&&force!==kind)return null;
return{l:cands[h%cands.length],u,k,dir:((h>>>3)&1)===0,n:(kind==='flock'?5:4)+(h%4),h};
}
const fly=(l)=>l.dna.bodyPlan==='floater'||(FLAPPERS.includes(l.dna.bodyPlan)&&l.traits.buoyancy>0.5);
const herdy=(l,life)=>!fly(l)&&l.traits.buoyancy<=0.5&&l.traits.aquatic<=0.55&&(life.social==='herd'||(l.traits.meat<0.3&&(l.genome?.cooperation??0)>0.35));
export function drawCrossings(list,g,cam,info,L,t,h,hereAll,lifeAt,quiet){
if(quiet||info.under||info.crisis||(info.wx?.rain??0)>0.5)return;
const{rowOf,scaleAt,memo,sized,lookDna,walkSpan,edgeOf}=h;
const out=(l)=>lifeAt(l).wp==='out';
const awake=(l)=>(nocturnal(l)?L.night>0.35:L.day>0.35);
const fk=crossPlan('flock',t,hereAll.filter((l)=>fly(l)&&out(l)&&awake(l)));
if(fk)flock(list,g,cam,t,fk,{rowOf,scaleAt,memo,sized,lookDna});
const hd=L.night<0.7?crossPlan('herd',t,hereAll.filter((l)=>out(l)&&herdy(l,lifeAt(l).life))):null;
if(hd)herd(list,g,cam,t,hd,{rowOf,scaleAt,memo,sized,lookDna,walkSpan,edgeOf});
}
function img(l,f,motion,mi,h){
const key=`cr:${l.dna.seed}:${l.dna.ad||0}:${f}${motion?'f':''}`;
return h.sized(key,h.memo(key,()=>drawCreature(h.lookDna(l),f,motion,LOOK)),mi,[ROLE.EYE,ROLE.GLOW]);
}
function flock(list,g,cam,t,p,h){
const z=0.38 +((p.h>>>7)%6)*0.02,sci=h.scaleAt(z),mi=Math.max(5,Math.round(32*sci*0.7)),row=h.rowOf(g,z);
const L=cam.M - mi*6,R=g.W - cam.M + mi*6,lead=Math.round(p.dir?L +(R - L)*p.u:R -(R - L)*p.u),sg=p.dir?1:-1;
const y0=Math.max(mi + 2,Math.round(g.HZ -(0.42 +((p.h>>>9)%5)*0.04)*g.H*0.9*sci));
for(let i=0;i<p.n;i++){
const rank=Math.ceil(i / 2),side=i%2?-1:1;
const gx=lead - sg*Math.round(rank*mi*0.95),dy=side*Math.round(rank*mi*0.38)+ Math.round(Math.sin(t*2.6 + i*1.7)*Math.max(1,mi*0.08));
const f=Math.floor(t*6 + i*2)%FRAMES;
list.push({wid:`fk:${p.l.id}:${p.k}:${i}`,lid:p.l.id,y:row,kind:'cr',img:img(p.l,f,FLAPPERS.includes(p.l.dna.bodyPlan)?'flap':null,mi,h),gx,top:y0 - mi + 1 + dy,z,flip:!p.dir,fly:true,swim:false,wy:Infinity,fade:cl(Math.min(p.u,1 - p.u)*14),pass:true});
}
}
function herd(list,g,cam,t,p,h){
const z=0.36 +((p.h>>>7)%4)*0.02,row=h.rowOf(g,z),sci=h.scaleAt(z),mi=Math.max(7,Math.round(32*sci));
const sp=h.walkSpan(g,row,[K.GROUND,K.ICE],null,mi);
if(!sp||sp[1]- sp[0]<(g.W - 2*cam.M)*0.45)return;
const edge=h.edgeOf(g,sp,cam.M,mi,p.n,false),back=mi*(1.15*(p.n - 1)+ 1.5);
const inL=edge.l?cam.M - mi*1.5:sp[0],inR=edge.r?g.W - cam.M + mi*0.5:sp[1]- mi,outL=edge.l?cam.M - back - mi:sp[0],outR=edge.r?g.W - cam.M + back:sp[1]- mi;
const a=p.dir?inL:inR,b=p.dir?outR:outL,sg=p.dir?1:-1,lead=a +(b - a)*p.u;
const shut=!edge.l||!edge.r?cl(Math.min(p.u,1 - p.u)*10):1;
for(let i=0;i<p.n;i++){
const kid=i===p.n - 1&&p.n>=5,m=kid?Math.max(5,Math.round(mi*0.72)):mi;
const gx=Math.round(lead - sg*i*mi*1.15 - sg*((hashString(`${p.l.id}:${p.k}:${i}`)%5)- 2));
if(gx<sp[0]-(edge.l?mi*8:0)||gx>sp[1]- m +(edge.r?mi*8:0))continue;
const inSpan=gx>=sp[0]&&gx<=sp[1]- m?1:edge.l&&gx<sp[0]?1:edge.r&&gx>sp[1]- m?1:0;
const f=Math.floor(t*5 + i*2)%FRAMES,hop=kid?-Math.round(Math.abs(Math.sin(t*6))*Math.max(1,m*0.06)):0;
list.push({wid:`hd:${p.l.id}:${p.k}:${i}`,lid:p.l.id,y:row,kind:'cr',img:img(p.l,f,null,m,h),gx,top:row - m + 1 + hop,z,flip:!p.dir,fly:false,swim:false,wy:Infinity,fade:Math.min(shut,inSpan),pass:true});
}
}
