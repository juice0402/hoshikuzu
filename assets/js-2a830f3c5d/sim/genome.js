import{makeRng,clamp}from '../core/rng.js';
import{randomDNA,mutate as mutateDNA,drawCreature,plainDna}from '../art/creature.js';
import{partsFromDna,syncDevs,partTraits,mutateParts,mixParts,growPart,partSize,partsSig,dropIdle}from './body.js';
import{COEF}from './params.js';
const r2=(v)=>Math.round(v*100)/ 100;
const WAYS=['winter','roam','herd'];
export function withGenes(g0){
let g=g0;
if(g.meat==null)g={...g,meat:g.diet==='omni'?0.4:0.1,toxin:0,photo:0,parasite:0.2,builder:0};
if(g.decomp==null)g={...g,decomp:0};
if(g.dna&&!g.dna.parts)g={...g,dna:withParts(g.dna)};
if(g.winter==null){const r=makeRng('genome-genes8',g.dna?.seed??'');g={...g,winter:r2(r.range(0,0.25)),roam:r2(r.range(0,0.25)),herd:r2(r.range(0,0.3))};}
return g;
}
export const withParts=(d)=>(d.parts?d:syncDevs({...d,parts:partsFromDna(d)}));
export function withoutIdle(g){const P=dropIdle(g.dna?.parts,g.dna?.bodyPlan);return P===g.dna?.parts?g:{...g,dna:syncDevs({...g.dna,parts:P})};}
export function firstGenome(seed,env){
const r=makeRng('genome-first',seed);
let dna=randomDNA(`life-${seed}`);
for(let i=0;i<20&&!['blob','floater'].includes(dna.bodyPlan);i++)dna=randomDNA(`life-${seed}-${i}`);
dna={...dna,armDev:r2(dna.armDev*0.4),legDev:0,finDev:r2(0.4 + r.next()*0.4)};
dna=withParts(dna);
const meat=r2(r.range(0,0.4));
return{
dna,
tempCenter:Math.round(env.temperature + r.range(-6,6)),
tempWidth:Math.round(r.range(18,30)),
respiration:env.o2ratio>0.12?'oxygen':'chemo',
diet:meat>0.3?'omni':'plant',
birthRate:r2(r.range(0.08,0.16)),
brainPotential:r2(r.range(0,0.25)),
cooperation:r2(r.range(0,0.4)),
symbiosis:r2(r.range(0,0.4)),
mutationRate:r2(r.range(0.04,0.09)),
meat,toxin:r2(r.range(0,0.15)),photo:r2(r.range(0,0.35)),parasite:r2(r.range(0,0.6)),builder:r2(r.range(0,0.2)),
decomp:r2(makeRng('genome-first6',seed).range(0,0.3)),
...first8(seed),
};
}
function first8(seed){const r=makeRng('genome-first8',seed);return{winter:r2(r.range(0,0.2)),roam:r2(r.range(0,0.2)),herd:r2(r.range(0,0.25))};}
const GENES=['tempCenter','tempWidth','birthRate','brainPotential','cooperation','symbiosis','mutationRate','respiration','meat','finDev','toxin','photo','parasite','builder','decomp'];
const UNIT=['brainPotential','cooperation','symbiosis','meat','toxin','photo','parasite','builder','decomp'];
const PLAN_TO={blob:['quad','floater','plantoid','fish','serpent'],floater:['blob','biped','fish'],quad:['biped','blob','serpent','avian'],biped:['quad','floater','avian'],plantoid:['blob','crystal'],crystal:['plantoid','quad'],
serpent:['quad','blob','fish'],avian:['biped','quad'],fish:['blob','serpent','quad'],
insect:['blob','quad','biped'],theropod:['biped','quad','avian'],hopper:['quad','biped','fish'],digger:['quad','blob','serpent'],bat:['avian','quad','floater'],fluff:['floater','quad','blob']};
const PLAN_MORE={blob:['insect','digger','fluff'],floater:['bat','fluff'],quad:['insect','theropod','hopper','digger','bat','fluff'],biped:['theropod','hopper','insect'],
serpent:['digger'],avian:['bat','theropod'],fish:['hopper']};
function moreOk(plan,g){
const d=g.dna,sz=((d.bodyW??0.5)+(d.bodyH??0.5))/ 2,has=(t,v)=>partSize(d.parts||[],t)>=v;
switch(plan){
case 'insect':return sz<=0.4;
case 'theropod':return sz>=0.6;
case 'hopper':return has('leg',0.4);
case 'digger':return(g.builder??0)>=0.25;
case 'bat':return has('wing',0.3);
case 'fluff':return(g.tempCenter??15)<=0;
default:return false;
}
}
const WALKERS={quad:2,biped:1,avian:1,insect:3,theropod:1,hopper:2,digger:2,fluff:1};
export function feralGenome(g0){
const g=withGenes(g0),d=g.dna;
return{
...g,herd:r2(clamp((g.herd??0)+ 0.15,0,1)),cooperation:r2(clamp((g.cooperation??0)+ 0.05,0,1)),birthRate:Math.round((g.birthRate??0.1)*1.08*1e4)/ 1e4,meat:r2(clamp((g.meat??0)- 0.05,0,1)),
dna:{...d,bodyW:r2(clamp((d.bodyW??0.5)+ 0.05,0,1)),bodyH:r2(clamp((d.bodyH??0.5)+ 0.03,0,1))},
};
}
export function mutateGenome(g0,key,boost=1){
const g=withGenes(g0),r=makeRng('genome-mutate',g.dna.seed,key);
const c={...g,dna:{...mutateDNA(g.dna,key,boost),parts:mutateParts(g.dna.parts,`${g.dna.seed}.${key}`,boost)}};
const n=r.int(1,3);
for(let i=0;i<n;i++){
const k=r.pick(GENES);
if(k==='tempCenter')c.tempCenter=Math.round(c.tempCenter + r.range(-9,9)*boost);
else if(k==='tempWidth')c.tempWidth=Math.round(clamp(c.tempWidth + r.range(-4,4),8,60));
else if(k==='birthRate')c.birthRate=r2(clamp(c.birthRate + r.range(-0.03,0.03),0.02,0.3));
else if(k==='mutationRate')c.mutationRate=r2(clamp(c.mutationRate + r.range(-0.02,0.02),0.01,0.3));
else if(k==='respiration'){if(r.chance(0.35))c.respiration=c.respiration==='oxygen'?'chemo':'oxygen';}
else if(k==='finDev'){const f=c.dna.parts.find((x)=>x.t==='fin');if(f)f.s=r2(clamp(f.s + r.range(-0.25,0.25),0,1));else if(r.chance(0.3))c.dna.parts.push({t:'fin',n:1,s:0.25,at:'mid',sym:1});}
else if(['brainPotential','cooperation','symbiosis'].includes(k))c[k]=r2(clamp(c[k]+ r.range(-0.1,0.16),0,1));
else c[k]=r2(clamp(c[k]+ r.range(-0.2,0.2),0,1));
}
if(r.chance(0.05*boost)){const k=r.pick(UNIT);c[k]=r2(r.next());}
c.brainPotential=r2(clamp(c.brainPotential + r.range(-0.04,0.06),0,1));
c.cooperation=r2(clamp(c.cooperation + r.range(-0.04,0.05),0,1));
if(r.chance(0.06*boost)){
const plan=r.pick([...(PLAN_TO[c.dna.bodyPlan]||['quad','blob']),...(PLAN_MORE[c.dna.bodyPlan]||[]).filter((k)=>moreOk(k,c))]);
c.dna={...c.dna,bodyPlan:plan};
if(WALKERS[plan]&&!c.dna.parts.some((x)=>x.t==='leg'))c.dna.parts.push({t:'leg',n:WALKERS[plan],s:0.3,at:'under',sym:1});
}
c.dna=syncDevs({...c.dna,parts:dropIdle(c.dna.parts,c.dna.bodyPlan)});
c.diet=c.meat>0.3?'omni':'plant';
const r8=makeRng('genome-mutate8',g.dna.seed,key);
for(const k of WAYS)if(r8.chance(0.3))c[k]=r2(clamp((c[k]??0)+ r8.range(-0.16,0.16),0,1));
if(r8.chance(0.04*boost))c[r8.pick(WAYS)]=r2(r8.next());
return c;
}
function partBased(g,d){
const size=((d.bodyW??0.5)+(d.bodyH??0.5))/ 2,b=partTraits(d,size);
const mobility=clamp(Math.max(b.legs,b.buoyancy*0.8,b.fin*0.6),0,1);
const manipulation=clamp(Math.max(b.grip,g.symbiosis*0.6),0,1);
const sapience=clamp(g.brainPotential*0.5 + g.cooperation*0.25 + manipulation*0.25,0,1);
const defense=clamp(b.defense + size*0.25 +(d.bodyPlan==='crystal'?0.35:0)+ g.builder*0.2,0,1);
const speed=clamp(mobility*0.75 + b.tail*0.2 + b.buoyancy*0.15 - b.shell*0.25 + b.jump*0.15,0,1);
const colorful=clamp(((d.sat??50)- 30)/ 45*0.7 +(d.pattern&&d.pattern!=='none'?0.3:0)+ b.show - b.hide,0,1);
return{
aquatic:b.aquatic,buoyancy:b.buoyancy,legs:b.legs,mobility,manipulation,organCost:b.upkeep,size,sapience,parts:b.count,neck:b.neck,beak:b.beak,
detect:clamp(b.detect +(g.meat>0.5?b.lamp*0.2:0),0,1),defense,speed,colorful,camo:1 - colorful,meat:g.meat,toxin:g.toxin,photo:g.photo,builder:g.builder,decomp:g.decomp??0,
fur:b.fur,burrow:b.burrow,plate:b.plate,lamp:b.lamp,heads:b.heads,
...ways(g,speed,b.buoyancy,b.fin),
};
}
function ways(g,speed,buoyancy,fin){
const wv=g.winter??0,rv=g.roam??0,hv=g.herd??0,move=clamp(Math.max(speed,buoyancy*0.9,fin*0.8),0,1);
const winter=Math.max(wv,rv)<COEF.wayMin?'stay':rv>=wv&&move>=COEF.wayMove?'migrate':'sleep';
const social=hv<0.3?'solo':hv<0.5?'pair':hv>=0.6&&(g.builder??0)>=0.45?'colony':'herd';
const group=social==='solo'?1:social==='pair'?2:social==='colony'?clamp(Math.round(3 +(hv - 0.6)*7.5),3,6):clamp(Math.round(3 +(hv - 0.5)*10),3,8);
return{winter,social,group,hibernate:wv,roam:rv,herd:hv,move};
}
const ORG=['armDev','legDev','eyeDev','wingDev','tailDev','tentacleDev','finDev','hornDev'];
const LEGLESS=['blob','floater','plantoid','crystal','serpent','fish'];
const hueMix=(a,b,t)=>Math.round(((((a??0)+(((((b??0)-(a??0))%360)+ 540)%360 - 180)*t)%360)+ 360)%360);
const fixLegs=(d)=>{
if(d.parts){const P=dropIdle(d.parts,d.bodyPlan),parts=!LEGLESS.includes(d.bodyPlan)&&!P.some((x)=>x.t==='leg')?[...P,{t:'leg',n:d.bodyPlan==='quad'?2:1,s:0.3,at:'under',sym:1}]:P;return syncDevs({...d,parts});}
return LEGLESS.includes(d.bodyPlan)?{...d,legDev:0}:(d.legDev??0)<0.15?{...d,legDev:0.3}:d;
};
export function fuseGenome(g0,h0,key,boost=1){
const g=withGenes(g0),h=withGenes(h0),r=makeRng('genome-fuse',g.dna.seed,h.dna.seed,key);
const c=mutateGenome(g,key,boost),a=c.dna,b=h.dna;
let dna={...a};
for(const k of ORG)if(r.chance(0.5))dna[k]=b[k]??0;
for(const k of['bodyW','bodyH','headSize'])dna[k]=r2(((a[k]??0.5)+(b[k]??0.5))/ 2 + r.range(-0.08,0.08));
if(r.chance(0.35))dna.bodyPlan=b.bodyPlan;
if(r.chance(0.5))dna.headShape=b.headShape??dna.headShape;
if(r.chance(0.5))dna.pattern=b.pattern;
dna.eyeCount=r.chance(0.5)?b.eyeCount??dna.eyeCount:dna.eyeCount;
dna.hue=hueMix(a.hue,b.hue,r.range(0.3,0.7));dna.accentHue=b.hue??dna.accentHue;
dna.sat=Math.round(clamp(((a.sat??50)+(b.sat??50))/ 2 + r.range(0,8),20,85));
if(a.parts&&b.parts)dna.parts=mixParts(a.parts,b.parts,`${a.seed}|${b.seed}|${key}`);
dna=fixLegs(dna);
if(dna.parts)dna=syncDevs(dna);
const best=(k,f=0.85)=>r2(Math.max(c[k]??0,h[k]??0)*r.range(f,1));
const out={
...c,dna,photo:best('photo'),toxin:best('toxin',0.7),builder:best('builder',0.7),
tempCenter:Math.round((c.tempCenter + h.tempCenter)/ 2),tempWidth:Math.max(c.tempWidth,h.tempWidth),
meat:r2((c.meat + h.meat)/ 2),birthRate:r2((c.birthRate + h.birthRate)/ 2),cooperation:r2(Math.max(c.cooperation,h.cooperation)),
brainPotential:r2((c.brainPotential + h.brainPotential)/ 2 + r.range(0,0.1)),symbiosis:r2(c.symbiosis*0.55),
respiration:r.chance(0.5)?h.respiration:c.respiration,
};
const r8=makeRng('genome-fuse8',g.dna.seed,h.dna.seed,key);
out.winter=r8.chance(0.5)?h.winter:c.winter;out.roam=r8.chance(0.5)?h.roam:c.roam;out.herd=r2(Math.max(c.herd,h.herd)*r8.range(0.85,1));
out.diet=out.meat>0.3?'omni':'plant';
return out;
}
export function takeoverGenome(g0,h0,key,boost=1){
const g=withGenes(g0),h=withGenes(h0),r=makeRng('genome-takeover',g.dna.seed,h.dna.seed,key);
const c=mutateGenome(g,key,boost),a=c.dna,b=h.dna;
const dna=fixLegs({...b,seed:a.seed,parentIds:a.parentIds,hue:a.hue,accentHue:a.accentHue,sat:Math.min(90,(a.sat??50)+ 10),light:a.light??b.light,pattern:a.pattern==='none'?r.pick(['spots','stripe']):a.pattern,eyeCount:a.eyeCount??b.eyeCount});
return{...c,dna,tempCenter:h.tempCenter,tempWidth:Math.round((c.tempWidth + h.tempWidth)/ 2),parasite:r2(c.parasite*0.5),symbiosis:r2(c.symbiosis*0.6),birthRate:r2(Math.max(c.birthRate,h.birthRate*0.9)),roam:r2((c.roam + h.roam)/ 2)};
}
const TRAITS=new WeakMap();
export function traits(g0){
const c=TRAITS.get(g0);
if(c&&c.dna===g0.dna)return c.t;
const t=traitsOf(g0);
TRAITS.set(g0,{dna:g0.dna,t});
return t;
}
function traitsOf(g0){
const g=withGenes(g0),d=g.dna;
if(d.parts)return partBased(g,d);
const fin=d.finDev??0;
const aquatic=clamp(Math.max(fin,d.bodyPlan==='blob'?0.35:0,(d.tentacleDev??0)*0.3),0,1);
const buoyancy=clamp(d.bodyPlan==='floater'?0.85:(d.wingDev??0)*0.7,0,1);
const legs=LEGLESS.includes(d.bodyPlan)?0:d.legDev??0;
const mobility=clamp(Math.max(legs,buoyancy*0.8,fin*0.6),0,1);
const arms=(d.armDev??0)*clamp((d.armCount??2)/ 2,0.5,1.3);
const manipulation=clamp(Math.max(arms,(d.tentacleDev??0)*0.8,g.symbiosis*0.6),0,1);
const organs=['armDev','legDev','eyeDev','wingDev','tailDev','tentacleDev','finDev','hornDev'].reduce((s,k)=>s +(d[k]??0),0);
const size=((d.bodyW??0.5)+(d.bodyH??0.5))/ 2;
const sapience=clamp(g.brainPotential*0.5 + g.cooperation*0.25 + manipulation*0.25,0,1);
const eye=(d.eyeDev??0)>=0.15?d.eyeDev:0;
const detect=clamp(eye*(0.6 + 0.2*(d.eyeCount??1)),0,1);
const defense=clamp((d.hornDev??0)*0.55 + size*0.25 +(d.bodyPlan==='crystal'?0.35:0)+ g.builder*0.2,0,1);
const speed=clamp(mobility*0.75 +(d.tailDev??0)*0.2 +(d.wingDev??0)*0.15,0,1);
const colorful=clamp(((d.sat??50)- 30)/ 45*0.7 +(d.pattern&&d.pattern!=='none'?0.3:0),0,1);
return{
aquatic,buoyancy,legs,mobility,manipulation,organCost:organs,size,sapience,neck:0,beak:0,
detect,defense,speed,colorful,camo:1 - colorful,meat:g.meat,toxin:g.toxin,photo:g.photo,builder:g.builder,decomp:g.decomp??0,
...ways(g,speed,buoyancy,fin),
};
}
export const reachOf=(t)=>clamp(t.size*1.1 + t.buoyancy*0.9 +(t.legs>0.6?0.15:0)+(t.neck||0)*0.8,0,1);
export const thornOk=(t)=>clamp(t.defense*1.3 +(t.beak||0)*0.8,0,1);
export const ADAPT_KINDS=['big','frill','pale','slim','bright','shell','spikes','horns','camo','eyes','fins','legs','neck','beak','plates','lamp','soot','fair'];
const ADAPT_PART={frill:'frill',shell:'shell',spikes:'spike',horns:'horn',eyes:'eye',fins:'fin',legs:'leg',neck:'neck',beak:'beak',plates:'plate',lamp:'lamp'};
export const adaptRoom=(g,kind)=>{
const d=g.dna;
switch(kind){
case 'big':return(d.grow||0)<3;
case 'slim':return(d.grow||0)>-2&&(d.bodyW??0.5)>0.2;
case 'eyes':return(partSize(d.parts||[],'eye')<0.95||(d.parts||[]).filter((x)=>x.t==='eye'&&x.at==='head').reduce((a,x)=>a + x.n,0)<3)&&seen(g,kind);
case 'pale':return(d.light??50)<62||(d.sat??50)>25;
case 'bright':return(d.sat??50)<80;
case 'camo':return(d.sat??50)>25;
case 'soot':return(d.light??50)>42;
case 'fair':return(d.sootN||0)>0&&(d.light??50)<62;
case 'legs':return!LEGLESS.includes(d.bodyPlan)&&partSize(d.parts||[],'leg')<1&&seen(g,kind);
default:return partSize(d.parts||[],ADAPT_PART[kind])<0.95&&seen(g,kind);
}
};
export const ADAPT_SEEN=6;
const SEEN=new Map();
function seen(g,kind){
const key=`${g.dna.seed}|${g.dna.ad||0}|${kind}|${partsSig(g.dna.parts||[])}|${g.dna.bodyPlan}`;
if(SEEN.has(key))return SEEN.get(key);
const a=drawCreature(plainDna(g.dna),0).pixels,b=drawCreature(plainDna(adaptGenome(g,kind).dna),0).pixels;
let n=0;for(let y=0;y<a.length;y++)for(let x=0;x<a[y].length;x++)if(a[y][x]!==(b[y]?.[x]??0))n++;
if(SEEN.size>2000)SEEN.clear();
SEEN.set(key,n>=ADAPT_SEEN);
return n>=ADAPT_SEEN;
}
const addEye=(P0)=>{const P=P0.map((x)=>({...x})),e=P.find((x)=>x.t==='eye'&&x.at==='head');if(e)e.n +=1;else P.push({t:'eye',n:1,s:0.5,at:'head',sym:0});return P;};
export function adaptGenome(g0,kind,T=null){
const g=withGenes(g0),d={...g.dna,parts:(g.dna.parts||[]).map((x)=>({...x}))},c={...g,dna:d};
const toward=(by)=>{if(T!=null)c.tempCenter=Math.round(c.tempCenter + clamp(T - c.tempCenter,-by,by));};
switch(kind){
case 'big':d.bodyW=r2(clamp((d.bodyW??0.5)+ 0.25,0,1));d.bodyH=r2(clamp((d.bodyH??0.5)+ 0.2,0,1));d.grow=Math.min(3,(d.grow||0)+ 1);toward(COEF.adaptTemp);break;
case 'slim':d.bodyW=r2(clamp((d.bodyW??0.5)- 0.25,0.08,1));d.bodyH=r2(clamp((d.bodyH??0.5)- 0.08,0.1,1));d.grow=Math.max(-2,(d.grow||0)- 1);toward(COEF.adaptTemp);break;
case 'pale':d.light=Math.round(clamp((d.light??50)+ 14,20,84));d.sat=Math.round(clamp((d.sat??50)- 16,8,95));toward(COEF.adaptTemp*0.5);break;
case 'bright':d.sat=Math.round(clamp((d.sat??50)+ 20,8,95));d.light=Math.round(clamp((d.light??50)+ 4,20,84));break;
case 'camo':d.sat=Math.round(clamp((d.sat??50)- 20,8,95));d.light=Math.round(clamp((d.light??50)+(50 -(d.light??50))*0.5,20,84));break;
case 'soot':d.light=Math.round(clamp((d.light??50)- 12,20,84));d.sat=Math.round(clamp((d.sat??50)- 8,8,95));d.sootN=(d.sootN||0)+ 1;break;
case 'fair':d.light=Math.round(clamp((d.light??50)+ 12,20,84));d.sat=Math.round(clamp((d.sat??50)+ 8,8,95));d.sootN=(d.sootN||0)- 1;break;
case 'frill':d.parts=growPart(d.parts,'frill',0.4);toward(COEF.adaptTemp*0.5);break;
case 'eyes':{const e=(d.parts||[]).filter((x)=>x.t==='eye'&&x.at==='head').reduce((a,x)=>a + x.n,0);d.parts=partSize(d.parts,'eye')>=0.6&&e<3?addEye(d.parts):growPart(d.parts,'eye',0.4);break;}
case 'lamp':if(d.bodyPlan==='insect'&&!d.parts.some((x)=>x.t==='lamp'))d.parts.push({t:'lamp',n:1,s:0.5,at:'tail',sym:0});else d.parts=growPart(d.parts,'lamp',0.45);break;
default:d.parts=growPart(d.parts,ADAPT_PART[kind],kind==='spikes'?0.35:0.45);
}
c.dna={...syncDevs(d),ad:(g.dna.ad||0)+ 1};
return c;
}
