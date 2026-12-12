import{makeRng,clamp}from '../core/rng.js';
import{COEF}from './params.js';
export const PART_TYPES=['leg','arm','wing','fin','tentacle','eye','horn','tail','spike','shell','antenna','frill','neck','beak','plate','lamp'];
export const ANCHORS=['head','front','mid','back','top','under','tail'];
const OLD_TYPES=PART_TYPES.slice(0,14);
const DEV={leg:'legDev',arm:'armDev',wing:'wingDev',fin:'finDev',tentacle:'tentacleDev',eye:'eyeDev',horn:'hornDev',tail:'tailDev',neck:'neckDev'};
const HOME={leg:'under',arm:'front',wing:'back',fin:'mid',tentacle:'under',eye:'head',horn:'head',tail:'tail',spike:'top',shell:'top',antenna:'head',frill:'head',neck:'front',beak:'head',plate:'top',lamp:'head'};
const MAXN={leg:8,arm:6,wing:4,fin:6,tentacle:6,eye:8,horn:4,tail:3,spike:6,shell:1,antenna:2,frill:1,neck:2,beak:1,plate:4,lamp:2};
const UPKEEP={leg:0.6,arm:0.7,wing:1.2,fin:0.5,tentacle:0.6,eye:0.5,horn:0.5,tail:0.4,spike:0.3,shell:0.8,antenna:0.2,frill:0.3,neck:0.5,beak:0.15,plate:0.3,lamp:0.15};
export const LEGLESS=['blob','floater','plantoid','crystal','serpent','fish'];
export const NECKY=['quad','biped','avian','serpent','theropod'],BEAKLESS=['plantoid','crystal'];
export const idlePart=(t,plan)=>(t==='neck'&&!NECKY.includes(plan))||(t==='beak'&&BEAKLESS.includes(plan));
export const dropIdle=(parts,plan)=>(parts&&parts.some((x)=>idlePart(x.t,plan))?parts.filter((x)=>!idlePart(x.t,plan)):parts);
const r2=(v)=>Math.round(v*100)/ 100;
const LIGHT={avian:1.35,bat:1.4,insect:1.6},HIDE={serpent:0.2,digger:0.35},FUR={fluff:0.9,digger:0.45,bat:0.35,hopper:0.25};
export function partsFromDna(d){
const out=[],add=(t,n,s,at=HOME[t],sym=0)=>{if(s>=0.15)out.push({t,n,s:r2(s),at,sym});};
add('leg',LEGLESS.includes(d.bodyPlan)?0:d.bodyPlan==='quad'?2:1,d.legDev??0,'under',1);
add('arm',(d.armCount??2)>=4?2:1,d.armDev??0,'front',1);
add('wing',1,d.wingDev??0,'back',1);
add('fin',1,d.finDev??0,'mid',1);
add('tentacle',3,d.tentacleDev??0,'under',0);
add('eye',Math.max(1,d.eyeCount??1),d.eyeDev??0,'head',0);
add('horn',1,d.hornDev??0,'head',0);
add('tail',1,d.tailDev??0,'tail',0);
return out.filter((x)=>x.n>0);
}
const count=(parts,t,pred=()=>true)=>parts.filter((x)=>x.t===t&&pred(x)).reduce((a,x)=>a + x.n*(x.sym?2:1),0);
const amount=(parts,t)=>parts.filter((x)=>x.t===t).reduce((a,x)=>a + x.n*(x.sym?2:1)*x.s,0);
const biggest=(parts,t)=>parts.filter((x)=>x.t===t).reduce((a,x)=>Math.max(a,x.s),0);
export function syncDevs(d){
const P=d.parts;
if(!P)return d;
const o={...d};
for(const[t,k]of Object.entries(DEV))o[k]=r2(biggest(P,t));
if(LEGLESS.includes(o.bodyPlan))o.legDev=0;
o.armCount=count(P,'arm')>=4?4:2;
o.eyeCount=clamp(count(P,'eye',(x)=>x.at==='head')||1,1,3);
return o;
}
export function partTraits(d,size){
const P=d.parts,legless=LEGLESS.includes(d.bodyPlan),big=(t)=>biggest(P,t),cnt=(t)=>count(P,t);
const shell=clamp(amount(P,'shell'),0,1);
const legs=legless?0:clamp(big('leg')*(0.85 + 0.075*Math.min(6,cnt('leg'))),0,1);
const plan=d.bodyPlan,neck=NECKY.includes(plan)?big('neck'):0,beak=BEAKLESS.includes(plan)?0:big('beak');
const buoyancy=clamp(plan==='floater'?0.85*Math.min(1,1.05 /(0.55 + size + shell*0.8)):big('wing')*0.7*(1 + 0.075*Math.max(0,cnt('wing')- 2))*(1.05 /(0.55 + size + shell*0.8))*(LIGHT[plan]||1),0,1);
const aquatic=clamp(Math.max(big('fin')*(0.9 + 0.05*Math.min(4,cnt('fin'))),plan==='blob'?0.35:plan==='fish'?0.7:plan==='serpent'?0.4:plan==='hopper'?0.3:0,big('tentacle')*0.3),0,1);
const grip=Math.max(big('arm')*clamp(cnt('arm')/ 2,0.5,1.3),big('tentacle')*0.8*(0.8 + 0.07*Math.min(6,cnt('tentacle'))),beak*0.55);
const heads=neck>0&&cnt('neck')>=2?2:1,lamp=big('lamp'),plate=clamp(amount(P,'plate')*0.5,0,1);
const eyes=cnt('eye'),detect=clamp(big('eye')*(0.6 + 0.2*Math.min(3,eyes))+ Math.max(0,eyes - 3)*0.04 + amount(P,'antenna')*0.2 + neck*0.15 +(heads - 1)*0.12 +(plan==='bat'?0.2:0),0,1);
const defense=clamp(big('horn')*0.55*(1 + 0.1*Math.max(0,cnt('horn')- 1))+ amount(P,'spike')*0.15 + shell*0.55 + plate*0.25,0,1);
const show=clamp(amount(P,'frill')*0.4,0,0.4),tail=clamp(big('tail')*(1 + 0.1*Math.max(0,cnt('tail')- 1)),0,1);
const upkeep=0.85*P.reduce((a,x)=>a + x.n*(x.sym?2:1)*x.s*UPKEEP[x.t],0)*(plan==='insect'?0.75:1)+(plan==='floater'?COEF.floatUpkeep*(0.4 + size):0);
return{legs,buoyancy,aquatic,fin:big('fin'),grip:clamp(grip,0,1),detect,defense,show,tail,shell,upkeep,count:P.reduce((a,x)=>a + x.n*(x.sym?2:1),0),neck,beak,
hide:HIDE[plan]||0,jump:plan==='hopper'?1:0,fur:FUR[plan]||0,burrow:plan==='digger'?0.7:0,plate,lamp,heads};
}
export const partSize=(parts,t)=>biggest(parts,t);
export function growPart(parts0,t,by){
const P=parts0.map((x)=>({...x})),xs=P.filter((x)=>x.t===t);
if(xs.length){const x=xs.reduce((a,y)=>(y.s>a.s?y:a));x.s=r2(clamp(x.s + by,0.15,1));if(x.s>=1&&x.n<MAXN[t]&&t!=='shell'&&t!=='neck'){x.n++;x.s=0.85;}}
else if(by>0)P.push({t,n:1,s:r2(clamp(0.3 + by*0.5,0.15,1)),at:HOME[t],sym:['leg','arm','wing','fin'].includes(t)?1:0});
return P;
}
export function mutateParts(parts0,key,boost=1){
const r=makeRng('body-mutate',key),P=parts0.map((x)=>({...x}));
const ops=r.int(1,2);
for(let i=0;i<ops;i++){
const roll=r.next(),x=P.length?P[r.int(0,P.length - 1)]:null;
if(!x||roll<0.06*boost){
const t=r.pick(OLD_TYPES);
P.push({t,n:1,s:r2(r.range(0.15,0.35)),at:r.chance(0.7)?HOME[t]:r.pick(ANCHORS),sym:['leg','arm','wing','fin'].includes(t)?1:0});
}else if(roll<0.5)x.s=r2(clamp(x.s + r.range(-0.22,0.22)*boost,0,1));
else if(roll<0.62)x.n=Math.min(MAXN[x.t],x.n + 1);
else if(roll<0.7){if(x.n<MAXN[x.t]&&x.s>=0.4){x.n=Math.min(MAXN[x.t],x.n*2);x.s=r2(x.s*0.6);}}
else if(roll<0.78){if(x.n>=2){x.n=Math.ceil(x.n / 2);x.s=r2(Math.min(1,x.s*1.3));}}
else if(roll<0.86)x.at=r.pick(ANCHORS);
else if(roll<0.9)x.sym=x.sym?0:1;
else if(roll<0.95){const y={...x,at:r.pick(ANCHORS),s:r2(x.s*0.7)};P.push(y);}
else x.s=0;
}
return P.filter((x)=>x.s>=0.12&&x.n>0).slice(0,14);
}
export function mixParts(a,b,key){
const r=makeRng('body-mix',key),out=[];
for(const x of[...a,...b])if(r.chance(0.5)){const y=out.find((o)=>o.t===x.t&&o.at===x.at);if(y){if(x.s>y.s)Object.assign(y,x);}else out.push({...x});}
return out.length?out.slice(0,14):a.map((x)=>({...x}));
}
export const partsSig=(parts)=>parts.map((x)=>`${x.t[0]}${x.t[1]}${x.n}${Math.round(x.s*3)}${x.at[0]}${x.sym}`).sort().join('');
