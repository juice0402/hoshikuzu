import{makeRng,clamp}from '../core/rng.js';
import{COEF,REGIONS,NEIGHBORS,RULE_VERSION,SCHEMA_VERSION}from './params.js';
import{relationsIx}from './ecology.js';
import{firstGenome,mutateGenome,fuseGenome,takeoverGenome,traits,withGenes,withoutIdle,reachOf,thornOk,feralGenome}from './genome.js';
import{regionGeo,rollRare,lookMaps,rareBandOf,LAND,COAST,TW,TH,lowElev,colonySpot}from './geo.js';
import{updateCivs,compactRuins}from './civ.js';
import{addEvent,eventText,markOf,markPower,milestonesFromHistory,milestoneText}from './events.js';
import{nature,applyStar,seasonMap,planetSeason,seasonKindOf,winterFx,orbitOf,tiltOf,crisisStep,crisisView,arkOf,CRISIS as CRISIS_FNS}from './nature.js';
import{rootName,childName,lineageName,uniqueNames}from './naming.js';
import{adaptAll,pulseStep}from './pulse.js';
import{lifeBias,shapeChild}from './shape.js';
import{partsBias,partsChild}from './body-parts.js';
import{formsBias,formChild}from './forms.js';
export{eventText};
const r3=(v)=>Math.round(v*1000)/ 1000;
const r6=(v)=>Math.round(v*1e6)/ 1e6;
const r5=(v)=>Math.round(v*1e5)/ 1e5;
export function createUniverse(seed){
return{
schemaVersion:SCHEMA_VERSION,ruleVersion:RULE_VERSION,seed:String(seed),tick:0,
stardust:0,totalGathered:0,collectors:0,phase:'dust',
planet:null,lineages:[],civs:[],events:[],history:[],log:[],queue:[],
nextLineage:1,nextCiv:1,civProgress:{},tempMark:null,firstPick:null,
cycle:0,marks:[],fatigue:{},crisis:null,era:'planet',
};
}
export function collectorCost(s){return Math.round(COEF.costs.collector*1.45**s.collectors);}
export const SPICES=['comet','impact','tilt','volcano'];
export const isForming=(s)=>!!(s.planet&&s.planet.formStart!=null&&!s.planet.cooled);
export function spiceOpen(s,type){
const p=s.planet;
if(!p||!isForming(s))return false;
if(type==='comet')return p.water<1.85;
if(type==='impact')return(p.moons||[]).length<3;
if(type==='tilt')return(p.tilt||0)<78;
if(type==='volcano')return p.co2<3;
return false;
}
export function eraOf(s){
const p=s.planet;
if(!p||p.shatter||isForming(s))return 'planet';
return s.civs.some((c)=>c.state==='alive')?'civ':s.lineages.some((L)=>!L.extinct)?'life':'planet';
}
export const ERA_ACTS={nurture:'life',spread:'life',wisdom:'civ',prosper:'civ',explore:'civ'};
export const NEW_ACTS=Object.keys(ERA_ACTS);
export function eraOk(s,type){
const e=eraOf(s);
if(type==='nurture'||type==='spread')return e==='life'||e==='civ';
if(type==='wisdom')return e==='civ'||(e==='life'&&!!s.wise);
return e===ERA_ACTS[type];
}
function owed(s){let a=0;for(const q of s.queue||[])if(q.type!=='gather'&&q.type!=='collector')a +=COEF.costs[q.type]||0;return a;}
export function canAct(s,type){
if(type==='gather')return true;
if(s.planet?.shatter&&type!=='collector')return false;
const dust=s.stardust - owed(s);
if(ERA_ACTS[type])return!!s.planet&&eraOk(s,type)&&dust>=COEF.costs[type];
if(type==='collector')return dust>=collectorCost(s);
if(type==='form'||type==='pick')return!s.planet&&s.totalGathered>=COEF.formAt;
if(SPICES.includes(type))return spiceOpen(s,type)&&dust>=COEF.costs[type];
if(isForming(s))return false;
if(type==='mutate')return!!s.planet&&s.lineages.some((L)=>!L.extinct)&&dust>=COEF.costs.mutate;
if(['warm','cool','rain','enrich'].includes(type))return!!s.planet&&dust>=COEF.costs[type];
return false;
}
export function act(s,type,arg=null){
if(!canAct(s,type))return false;
s.queue.push({type,arg});
s.log.push({t:s.tick,type,arg});
return true;
}
function apply(s,a){
const p=s.planet;
if(a.type==='gather'){s.stardust +=1;s.totalGathered +=1;}
else if(a.type==='collector'&&s.stardust>=collectorCost(s)){s.stardust -=collectorCost(s);s.collectors++;}
else if(a.type==='form'&&!p)formPlanet(s,a.arg);
else if(a.type==='pick'&&!p){
if(!s.firstPick)s.firstPick=CHOICES.includes(a.arg)?a.arg:'rock';
else{formPlanet(s,s.firstPick,a.arg,true);s.firstPick=null;}
}
else if(SPICES.includes(a.type)){
if(spiceOpen(s,a.type)&&s.stardust>=COEF.costs[a.type]){s.stardust -=COEF.costs[a.type];spice(s,p,a.type);}
}
else if(p&&ERA_ACTS[a.type]&&eraOk(s,a.type)&&s.stardust>=COEF.costs[a.type]){
s.stardust -=COEF.costs[a.type];
const fat=s.fatigue||(s.fatigue={}),f=fat[a.type]||0,pw=r3((1 - f)**COEF.fatigueCurve);
fat[a.type]=r3(Math.min(1,f + COEF.fatigueAdd));
addMark(s,a.type,pw);
if(a.type==='nurture')p.regions.forEach((g)=>{g.nutrient=r6(clamp(g.nutrient + COEF.nurtureSoil*pw,0,1));g.plantBiomass=r6(clamp(g.plantBiomass + COEF.nurturePlant*pw*(1 - g.plantBiomass),0,1));});
if(a.type==='spread')spreadNow(s,p,COEF.spreadMove*pw);
if(a.type==='prosper')p.pollution=r6(p.pollution + COEF.prosperDirt*pw);
if(a.type==='wisdom'&&eraOf(s)==='life'){s.lore=r6(Math.min(1,(s.lore||0)+ COEF.loreAdd*pw));wiseUp(s,pw);}
}
else if(p&&!isForming(s)&&!ERA_ACTS[a.type]&&s.stardust>=(COEF.costs[a.type]??Infinity)){
s.stardust -=COEF.costs[a.type];
if(a.type==='warm')p.heatBias=clamp(p.heatBias + COEF.actionHeat,-COEF.heatBiasMax,COEF.heatBiasMax);
if(a.type==='cool')p.heatBias=clamp(p.heatBias - COEF.actionHeat,-COEF.heatBiasMax,COEF.heatBiasMax);
if(a.type==='rain'){p.water=clamp(p.water + COEF.actionRain,0,2);p.regions.forEach((g)=>{if(!g.ocean)g.plantBiomass=r6(clamp(g.plantBiomass + COEF.rainPlant*(1 - g.plantBiomass),0,1));});}
if(a.type==='enrich')p.regions.forEach((r)=>{r.nutrient=clamp(r.nutrient + COEF.actionEnrich,0,1);});
if(a.type==='mutate')p.mutagen=clamp((p.mutagen||0)+ COEF.mutagenAdd,0,1);
if(COEF.markTicks[a.type])addMark(s,a.type,1);
}
}
function wiseUp(s,pw){
const A=s.lineages.filter((L)=>!L.extinct),T=A.map((L)=>traits(L.genome).sapience);
let ids=A.filter((L,i)=>T[i]>=COEF.wiseSap*COEF.wiseHold);
if(!ids.length&&A.length)ids=[A[T.indexOf(Math.max(...T))]];
for(const L of ids){const g=L.genome;L.genome={...g,brainPotential:r3(clamp(g.brainPotential + COEF.wisdomBrain*pw,0,1)),cooperation:r3(clamp(g.cooperation + COEF.wisdomCoop*pw,0,1))};}
}
function addMark(s,act,power){
const m=s.marks||(s.marks=[]);
m.push({act,tick:s.tick,until:s.tick + COEF.markTicks[act],power});
if(m.length>16)m.splice(0,m.length - 16);
}
function spreadNow(s,p,frac){
const d=derive(p),RG=Object.fromEntries(p.regions.map((g)=>[g.id,g]));
for(const L of s.lineages){
if(L.extinct)continue;
const t=traits(L.genome),add={};
for(const[id,P]of Object.entries(L.pops)){
if(!(P>2)||!RG[id])continue;
const to=nbrs(p,id).filter((nb)=>RG[nb]&&d.area[nb]>0.002&&habitatFit(t,RG[nb],L.genome,p)>=0.45);
if(!to.length)continue;
const move=P*frac;
L.pops[id]=r3(P - move);
for(const nb of to)add[nb]=(add[nb]||0)+ move / to.length;
}
for(const[nb,v]of Object.entries(add))L.pops[nb]=r3((L.pops[nb]||0)+ v);
}
}
const KANA=['ア','ル','ミ','ナ','セ','オ','リ','ト','ヴ','エ','ソ','ラ','ノ','キ','ユ','カ','シ','メ'];
export const CHOICES=['rock','ice','mystic'];
const PURE={rock:{mass:0.2,heat:0.15,co2:0.2},ice:{water:0.35,co2:-0.15,heat:-0.05},mystic:{fm:0.25,mag:-0.1}};
export function formPlanet(s,choice,accent=null,forming=false){
if(!CHOICES.includes(choice))choice='rock';
if(s.lore)s.lore=0;
const A=CHOICES.includes(accent)?accent:null;
const cy=s.cycle||0,r=cy?makeRng('planet',s.seed,`c${cy}`,choice,A||''):A?makeRng('planet',s.seed,choice,A):makeRng('planet',s.seed,choice);
const bonus=clamp(Math.max(s.totalGathered,COEF.formMassAt)/ 800,0,0.6);
const BASE={
rock:{mass:1.05 + bonus,rad:1.0,heat:0.75,water:0.38,co2:0.95,n2:0.55,fm:0.05,mag:0.7},
ice:{mass:0.85 + bonus,rad:1.08,heat:0.4,water:0.95,co2:0.55,n2:0.6,fm:0.08,mag:0.5},
mystic:{mass:0.5 + bonus*0.5,rad:0.95,heat:0.55,water:0.62,co2:0.7,n2:0.4,fm:0.65,mag:0.3},
};
const base={...BASE[choice]};
if(A===choice)for(const[k2,v2]of Object.entries(PURE[choice]))base[k2]=Math.max(0.02,base[k2]+ v2);
else if(A)for(const k2 of Object.keys(base))base[k2]=base[k2]*0.7 + BASE[A][k2]*0.3;
const name=Array.from({length:r.int(2,3)},()=>r.pick(KANA)).join('')+(r.chance(0.3)?'ン':'');
const mass=r3(base.mass + r.range(0,0.2)),radius=r3(base.rad + r.range(-0.05,0.08)),luminosity=r3(r.range(0.9,1.1));
const v=(lo,hi)=>r.range(lo,hi);
const p={
name,choice,accent:A,formedAt:s.tick,
mass,radius,luminosity,distance:r3(v(0.95,1.07)),internalHeat:r3(clamp(base.heat + v(-0.08,0.08),0.2,1)),magnetic:r3(clamp(base.mag + v(-0.15,0.15),0.05,1)),
oxygen:0,co2:r3(base.co2*v(0.85,1.18)),nitrogen:r3(base.n2*v(0.8,1.2)),water:r3(clamp(base.water*v(0.85,1.2),0.05,2)),floatMineral:r3(clamp(base.fm + v(0,0.06),0,1)),
hue:r.int(-12,12),mutagen:0,
pollution:0,heatBias:0,temperature:0,prevTemp:0,
regions:REGIONS.filter((g)=>g.kind!=='rare').map(newRegion),
key:`${s.seed}:${name}${cy?`#${cy}`:''}`,
cycle:cy,
};
if(forming){
Object.assign(p,{formStart:s.tick,formedAt:s.tick + COEF.formTicks,cooled:false,rugged:0,steam:0,moons:[],spices:[]});
}else setRare(p);
p.tilt=tiltOf(p.key);
Object.assign(p,orbitOf(p.key));
s.planet=p;
s.phase=forming?'forming':'planet';
const d=derive(p);
p.temperature=p.prevTemp=r3(targetTemp(p,d,s.tick));
p.regions.forEach((g)=>{g.temperature=regionTemp(p,g,s.tick);g.plantCenter=g.temperature;});
s.tempMark=p.temperature;
if(cy)addEvent(s,'reborn','p0',{name,choice,cycle:cy},true);else addEvent(s,'planet','p0',{name,choice},true);
s.wreck=null;
if(!forming)decideUnder(s,p);
}
function spice(s,p,type){
const done=p.spices||(p.spices=[]);
const had=(k)=>done.includes(k);
const r=makeRng('spice',s.seed,s.tick,type,done.length);
if(type==='comet'){
p.water=r3(clamp(p.water + COEF.spiceWater*r.range(0.85,1.15),0,2));
p.nitrogen=r3(p.nitrogen + 0.04);
if(had('volcano')){const sea=p.regions.find((g)=>g.ocean);sea.nutrient=r3(clamp(sea.nutrient + 0.12,0,1));}
p.ecc=r3(clamp((p.ecc||0)+ r.range(0.005,0.02),0,COEF.eccMax));
}else if(type==='impact'){
const icy=had('comet')&&p.water>0.5;
if(had('comet'))p.water=r3(p.water*0.8);
p.moons=[...(p.moons||[]),icy?'ice':'rock'];
p.mass=r3(Math.min(3,p.mass + 0.04));
p.rugged=r3(clamp((p.rugged||0)+ 0.25,0,1));
p.internalHeat=r3(clamp(p.internalHeat + 0.1,0,1));
p.tilt=r3(clamp((p.tilt||0)+ r.range(-8,14),0,80));
p.ecc=r3(clamp((p.ecc||0)+ r.range(0.04,0.12),0,COEF.eccMax));
}else if(type==='tilt'){
p.tilt=r3(clamp((p.tilt||0)+(had('impact')?18:12),0,80));
}else if(type==='volcano'){
p.co2=r3(p.co2 + 0.18);
p.internalHeat=r3(clamp(p.internalHeat + 0.04,0,1));
p.rugged=r3(clamp((p.rugged||0)+ 0.12,0,1));
p.regions.forEach((g)=>{if(!g.ocean)g.nutrient=r3(clamp(g.nutrient + 0.08,0,1));});
if(had('comet'))p.steam=r3(clamp((p.steam||0)+ 0.12,0,0.5));
}
addEvent(s,type,'p0',{},!had(type));
done.push(type);
}
export function derive(p){
const gravity=p.mass /(p.radius*p.radius);
const light=p.luminosity /(p.distance*p.distance);
const atmos=p.oxygen + p.co2 + p.nitrogen;
const pressure=atmos*gravity;
const T=p.temperature;
const retention=clamp(0.55 + 0.4*gravity + 0.1*p.magnetic - 0.15*Math.max(0,T - 60)/ 60,0,0.998);
const greenhouse=clamp(p.co2*0.9 + pressure*0.08,0,3);
const lf=clamp((T + 12)/ 14,0,1)*clamp((115 - T)/ 25,0,1);
const liquidCover=clamp(p.water*lf,0,0.95);
const iceCover=clamp(p.water*(1 - clamp((T + 12)/ 14,0,1)),0,0.95);
const steam=(p.steam||0)*0.5 +(p.formStart!=null&&T>100?clamp(p.water*0.35,0,0.5):0);
const humidity=clamp(liquidCover*clamp((T + 10)/ 40,0,1)+ 0.05 + steam,0,1);
const o2ratio=atmos>0?p.oxygen / atmos:0;
const oceanFrac=clamp(liquidCover + iceCover,0,0.95);
let area,geo=null;
if(p.key){geo=regionGeo(p.key,oceanFrac,p.rare||null,p.terra||null);area=geo.area;}
else{area={r3:Math.max(liquidCover,0.001)};['r0','r1','r2'].forEach((id)=>{area[id]=(1 - area.r3)/ 3;});}
return{gravity,light,atmos,pressure,retention,greenhouse,liquidCover,iceCover,humidity,o2ratio,area,oceanFrac,geo};
}
const KIND=Object.fromEntries(REGIONS.map((g)=>[g.id,g]));
function newRegion(g){
const k=g.kind;
return{id:g.id,name:g.name,band:g.band,kind:k,offset:g.offset,ocean:g.ocean,temperature:0,nutrient:k==='deep'?0.4:g.ocean?0.35:k==='coast'?0.26:0.2,plantBiomass:0,plantCenter:20,thorn:0,toxin:0,tall:0};
}
function setRare(p){
if(!p.key||p.rare!==undefined)return;
p.rare=rollRare(p.key,p);
if(!p.rare||p.regions.some((g)=>g.id==='r8'))return;
const band=rareBandOf(lookMaps(p.key)),land=p.regions.find((g)=>g.id===LAND[band]);
p.rareNb=[LAND[band],COAST[band]];
p.regions.push({...newRegion(KIND.r8),band,temperature:land?.temperature??p.temperature,plantCenter:land?.plantCenter??p.temperature,nutrient:p.rare==='mushroomValley'?0.45:0.3});
}
const nbrs=(p,id)=>(id==='r8'?p.rareNb||[]:p.rareNb&&p.rareNb.includes(id)?[...NEIGHBORS[id],'r8']:NEIGHBORS[id]||[]);
export const regionKind=(g)=>g.kind||(g.ocean?'sea':'land');
function migrate5(s,p){
if(!p.key)p.key=`${s.seed}:${p.name}`;
for(const g of p.regions){const k=KIND[g.id];Object.assign(g,{band:k.band,kind:k.kind,name:k.name,thorn:g.thorn??0,toxin:g.toxin??0,tall:g.tall??0});}
for(const id of['r4','r5','r6','r7']){
if(p.regions.some((g)=>g.id===id))continue;
const from=p.regions.find((g)=>g.id===(id==='r7'?'r3':`r${Number(id[1])- 4}`)),g=newRegion(KIND[id]);
g.temperature=from.temperature;g.plantCenter=from.plantCenter;g.plantBiomass=r3(from.plantBiomass*(id==='r7'?0.3:0.8));
p.regions.push(g);
}
if(p.formStart==null||p.cooled)setRare(p);
}
const latOff=(lat)=>(lat<0.45?16*(1 - lat / 0.45):-34*Math.min(1,(lat - 0.45)/ 0.4));
const RARE_T={mushroomValley:3,crystalForest:-2,glowLake:1,floatRocks:-3};
export function formProgress(p,tick){return p&&p.formStart!=null&&!p.cooled?clamp((tick - p.formStart)/ Math.max(1,p.formedAt - p.formStart),0,1):null;}
export const smokeHeat=(p)=>Math.min(COEF.smokeMax,COEF.smokeHeat*(p.smoke||0));
function targetTemp(p,d,tick){
const fp=formProgress(p,tick),molten=fp==null?0:COEF.formHeat*(1 - fp)**1.6;
return COEF.tempBase + COEF.tempLight*d.light + COEF.tempGreenhouse*d.greenhouse + COEF.tempInternal*p.internalHeat + p.heatBias +(p.crisisHeat||0)+ smokeHeat(p)+ molten;
}
function seasonSwing(p,g,tick){
if(!p.tilt||!p.cooled)return 0;
const k=regionKind(g),polar=g.band?g.band==='p':g.id==='r0';
return p.tilt*COEF.tiltSwing*Math.sin(((tick - p.formedAt)*Math.PI*2)/ COEF.tiltCycle +(polar?1.2:0))*(k==='deep'?0.1:g.ocean?0.3:k==='coast'?0.7:1);
}
function regionTemp(p,g,tick=0,geo=null){
const tl=p.tilt||0;
if(!g.kind||!p.key){
const off=g.offset +(g.id==='r0'?tl*0.22:g.id==='r2'?-tl*0.06:0);
return r3((g.ocean?p.temperature*0.85 + off:p.temperature + off)+ seasonSwing(p,g,tick));
}
const st=(geo||derive(p).geo).stat[g.id]||{lat:0.45,tN:0,hN:0,above:0.2};
const tilt=g.band==='p'?tl*0.22:g.band==='e'?-tl*0.06:0,sw=seasonSwing(p,g,tick);
let T;
if(g.kind==='deep')T=p.temperature*0.6 - 2 + p.internalHeat*5;
else if(g.kind==='sea')T=p.temperature*0.85 - 3 + latOff(st.lat)*0.25 + tilt*0.3;
else if(g.kind==='coast')T=p.temperature*0.92 + latOff(st.lat)*0.8 + st.tN*8 + tilt*0.8;
else T=p.temperature + latOff(st.lat)+ st.tN*10 - st.above*8 + tilt +(g.kind==='rare'?RARE_T[p.rare]||0:0);
return r3(T + sw);
}
function regionWet(p,g,d,life=true,raw=false){
const k=regionKind(g);
if(k==='deep')return d.oceanFrac>0.02?1:0;
if(k==='sea')return d.liquidCover>0.02?clamp((d.liquidCover / Math.max(0.02,d.oceanFrac))*1.3,0,1):0;
const st=d.geo?.stat[g.id];
if(!st)return clamp(d.humidity*(raw?1:1.6),0,1);
const wet=d.humidity + st.hN*0.4 - st.above*0.1 +(k==='coast'?0.12:0)+(k==='rare'?{mushroomValley:0.25,glowLake:0.2,crystalForest:-0.1}[p.rare]||0:0)
+(life?COEF.forestWet*(g.plantBiomass||0)+ COEF.pondWet*(g.pond||0)- COEF.cutDry*(g.cut||0):0);
return clamp(clamp(wet,0,1)*(raw?1:1.6),0,1);
}
export const townWet=(p,g,d)=>{const k=regionKind(g);return k==='sea'||k==='deep'?clamp(d.humidity??0.5,0,1):regionWet(p,g,d,true,true);};
function landFitOf(t){
const herb=clamp((0.4 - t.meat)/ 0.4,0,1);
return{xf:herb*clamp(1.2 - t.size,0,1),xp:clamp(t.aquatic*2,0,1),xr:clamp(1 - t.size*1.6,0,1),xm:herb*(t.herd??0),pb:t.builder*clamp(1 - Math.abs(t.aquatic - 0.5)*3,0,1)};
}
export const LAND_KEYS=['field','pond','road','cut','meadow'];
const LAND_SHOW=0.2;
function landBack(s,g,per,watch=true){
if(g.ocean)return;
const rate={field:COEF.landBack,pond:COEF.landBack*0.5,road:COEF.roadBack,cut:COEF.landBack,meadow:0};
const seen=(s.eco.land=s.eco.land||{});
for(const k of LAND_KEYS){
let v=g[k]||0;
if(!v)continue;
if(rate[k])v=r6(v*(1 - per(rate[k])));
if(v<1e-5){delete g[k];v=0;}else g[k]=v;
const key=`${g.id}:${k}`;
if(v>=LAND_SHOW&&!seen[key]){
seen[key]=s.tick;
const by=k==='pond'&&!s.civs.some((c)=>c.state==='alive'&&c.home===g.id&&(c.techs||[]).some((x)=>x.fn==='water'))?'life':k==='meadow'?'life':'town';
addEvent(s,'land','p0',{kind:k,by,region:g.id,watch},!s.eco.seen[`land_${k}`]);
s.eco.seen[`land_${k}`]=s.eco.seen[`land_${k}`]||s.tick;
}else if(v<0.1&&seen[key]){
if(k==='cut')addEvent(s,'land','p0',{kind:'regrow',region:g.id,watch},false);
delete seen[key];
}
}
}
const SOOT_SHOW=0.3;
function sootWatch(s,g,watch){
if(g.ocean)return;
const seen=(s.eco.land=s.eco.land||{}),key=`${g.id}:soot`,v=g.soot||0;
if(v>=SOOT_SHOW&&!seen[key]){
seen[key]=s.tick;
addEvent(s,'land','p0',{kind:'soot',region:g.id,watch},!s.eco.seen.land_soot);
s.eco.seen.land_soot=s.eco.seen.land_soot||s.tick;
}else if(v<0.08&&seen[key]){delete seen[key];addEvent(s,'land','p0',{kind:'sootClear',region:g.id,watch},false);}
}
function smokeWatch(s,p,watch){
const h=smokeHeat(p),e=s.eco;
if(h>=COEF.smokeShow&&!e.smokeW){e.smokeW=s.tick;addEvent(s,'land','p0',{kind:'smokeWarm',watch},!e.seen.land_smokeWarm);e.seen.land_smokeWarm=e.seen.land_smokeWarm||s.tick;}
else if(h<1&&e.smokeW){delete e.smokeW;addEvent(s,'land','p0',{kind:'smokeCool',watch},false);}
}
const regionLight=(p,g)=>(g.kind==='deep'?0.12:g.kind==='rare'?{mushroomValley:0.45,crystalForest:1.15,glowLake:1.1}[p.rare]||1:1);
function habitatFit(t,reg,g,p){
const k=regionKind(reg),walk=Math.max(t.legs,t.buoyancy);
if(reg.ocean)return clamp(0.25 + 0.75*t.aquatic,0,1);
const land=clamp(1 - 0.75*t.aquatic*(1 - walk),0,1),shore=clamp(0.45 + 0.35*t.aquatic + 0.35*walk,0,1);
if(k==='coast')return shore;
if(k!=='rare')return land;
if(p.rare==='floatRocks')return clamp(land*(0.45 + 0.7*t.buoyancy),0,1);
if(p.rare==='crystalForest')return clamp(land*0.85 +(g.dna.bodyPlan==='crystal'?0.35:0),0,1);
if(p.rare==='glowLake')return shore;
return land;
}
function plantReach(t,reg){
return(1 -(reg.thorn||0)*0.6*(1 - thornOk(t)))*(1 -(reg.tall||0)*0.7*(1 - reachOf(t)));
}
const PLANT_EVO=['thorn','toxin','tall'],PLANT_EV={thorn:'thorns',toxin:'poisonPlant',tall:'tallTrees'};
function plantEvolve(s,g,press,d,gens){
const r=makeRng('plant-evo',s.seed,s.tick,g.id),wet=regionWet(s.planet,g,d,false)/ 1.6;
const open=clamp((g.meadow||0)+(g.cut||0),0,1);
const w={thorn:0.3 +(1 - wet)+(g.thorn||0)*2,toxin:0.3 + wet +(g.toxin||0)*2,tall:(0.2 + g.plantBiomass*1.2 +(g.tall||0)*2)*(1 - 0.8*open)};
let x=r.next()*(w.thorn + w.toxin + w.tall),pick='tall';
for(const k of PLANT_EVO){x -=w[k];if(x<=0){pick=k;break;}}
const up=(COEF.plantEvo*press*1.5 +(pick==='tall'?0.004*g.plantBiomass:0))*r.range(0.3,1.7)*gens;
for(const k of PLANT_EVO)g[k]=r3(clamp((g[k]||0)*(1 - COEF.plantEvoCost*(1 - press*0.7)*gens)+(k===pick?up*(1 -(g[k]||0)*0.7):0),0,1));
if(r.chance(Math.min(1,0.0015*gens)))g[r.pick(PLANT_EVO)]=r3(r.next()*0.7);
if(open>0&&g.tall)g.tall=r3(g.tall*(1 - 0.15*open)**gens);
const seen=(s.eco=s.eco||{host:{},seen:{}}).seen;
for(const k of PLANT_EVO)if(g[k]>0.6&&!seen[PLANT_EV[k]]){seen[PLANT_EV[k]]=s.tick;addEvent(s,PLANT_EV[k],'p0',{region:g.id},false);}
}
function fitPre(g,t,d,p,regs,F){
for(let ri=0;ri<regs.length;ri++){
const reg=regs[ri];
const ins=reg.temperature<g.tempCenter?1 + 0.5*(t.fur||0)+ 0.2*(t.burrow||0):1 + 0.35*(t.plate||0)+ 0.2*(t.burrow||0);
F.temp[ri]=clamp(1 - Math.abs(reg.temperature - g.tempCenter)/(g.tempWidth*(1 + 0.6*g.brainPotential*(0.5 + g.cooperation))*(0.85 + 0.3*t.size)*ins),0,1);
F.hab[ri]=habitatFit(t,reg,g,p);
F.reach[ri]=plantReach(t,reg);
F.sun[ri]=t.photo*clamp(d.light*1.2*regionLight(p,reg),0,1);
}
F.airO=g.respiration==='oxygen'?clamp(d.o2ratio / 0.16,0,1)*clamp(d.pressure / 0.25,0,1):0;
F.brain=clamp(0.8 + 0.4*g.brainPotential,0,1);
F.grav=t.buoyancy>0.5?clamp(1.5 - 0.6*d.gravity,0,1):clamp(1.3 - 0.25*d.gravity*(0.5 + t.size),0,1);
F.tox=1 - clamp(p.pollution*0.3,0,0.9);
}
function fitness(g,t,reg,prey,F,ri){
const temp=F.temp[ri];
const air=g.respiration==='oxygen'?F.airO:clamp(0.45 + reg.nutrient*2,0,1)*0.85;
const habitat=F.hab[ri];
const food=Math.max(g.respiration==='chemo'?clamp(0.35 + reg.nutrient*2.5,0,1):(1 - t.meat)*clamp(reg.plantBiomass*1.6,0,1)*F.reach[ri]+ t.meat*(0.15 + 0.85*prey),F.sun[ri],t.decomp*clamp((reg.detritus||0)*4,0,1))*F.brain;
const grav=F.grav;
const tox=F.tox;
const v=Math.sqrt(temp*air*habitat*(0.35 + 0.65*food)*grav*tox);
let why='temp',m=temp;
if(air<m){why='air';m=air;}if(habitat<m){why='habitat';m=habitat;}if(food<m){why='food';m=food;}if(grav<m){why='grav';m=grav;}if(tox<m){why='tox';m=tox;}
F.fv[ri]=v;F.fw[ri]=why;
}
const zeros=(n)=>{const a=[];for(let i=0;i<n;i++)a.push(0);return a;};
const RPOS=Object.fromEntries(REGIONS.map((g,i)=>[g.id,i])),TV=new Array(REGIONS.length).fill(undefined);
export function total(L){
const P=L.pops,n=TV.length;
for(const k in P){const i=RPOS[k];if(typeof i==='number')TV[i]=P[k];}
let a=0;
for(let i=0;i<n;i++){a +=TV[i]||0;TV[i]=undefined;}
return a;
}
const living=(s)=>s.lineages.filter((L)=>!L.extinct);
function mergeSimilar(s,list){
const T=list.map((L)=>traits(L.genome));
const dist=(i,j,bd)=>{
const a=T[i],b=T[j],A=list[i].genome,B=list[j].genome;
if(a.winter!==b.winter||a.social!==b.social)return Infinity;
let x=Math.abs(a.meat - b.meat)*2 + Math.abs(a.size - b.size)+ Math.abs(a.aquatic - b.aquatic)+ Math.abs(a.buoyancy - b.buoyancy)+ Math.abs(a.photo - b.photo)*2 + Math.abs((a.decomp??0)-(b.decomp??0));
if(x>=bd)return x;
x=x + Math.abs(A.tempCenter - B.tempCenter)/ 15 +(A.dna.bodyPlan!==B.dna.bodyPlan?0.5:0)+ Math.abs(A.parasite - B.parasite);
if(x>=bd)return x;
return x + Math.abs(A.brainPotential - B.brainPotential)*3 + Math.abs(A.cooperation - B.cooperation)*2 + Math.abs(A.symbiosis - B.symbiosis);
};
let best=null,bd=COEF.mergeDist;
for(let i=0;i<list.length;i++)for(let j=i + 1;j<list.length;j++){const x=dist(i,j,bd);if(x<bd){bd=x;best=[list[i],list[j]];}}
if(!best)return false;
const[big,small]=total(best[0])>=total(best[1])?best:[best[1],best[0]];
for(const[r,v]of Object.entries(small.pops))big.pops[r]=r3((big.pops[r]||0)+ v);
small.extinct=s.tick;small.why='merged';small.mergedInto=big.id;
if(!s.civs.some((c)=>c.state==='alive'&&c.lineageId===big.id))for(const c of s.civs)if(c.state==='alive'&&c.lineageId===small.id){c.lineageId=big.id;break;}
if(s.eco?.host)for(const[k,v]of Object.entries(s.eco.host))if(v===small.id)s.eco.host[k]=big.id;
return true;
}
function newLineage(s,genome,parent,pops,mate=null,how='',boost=1){
const id=`L${s.nextLineage++}`;
const dna0=shapeChild(genome.dna,{root:!parent,mate:how==='fusion'&&mate?mate.genome.dna:null,bias:s.planet?.key?lifeBias(s.planet.key):null,r:makeRng('shape19',s.seed,id),boost});
const dna1=partsChild(dna0,{root:!parent,mate:how==='fusion'&&mate?mate.genome.dna:null,bias:s.planet?.key?partsBias(s.planet.key):null,r:makeRng('parts20',s.seed,id),boost,genome,t:traits(genome)});
const dna=formChild(dna1,{root:!parent,bias:s.planet?.key?formsBias(s.planet.key):null,r:makeRng('form21',s.seed,id),boost,genome,t:traits(genome)});
genome={...genome,dna:{...dna,seed:`${s.seed}-${id}`,parentIds:parent?[parent.genome.dna.seed,...(mate?[mate.genome.dna.seed]:[])]:[]}};
const L={id,parentId:parent?parent.id:null,gen:parent?parent.gen + 1:0,born:s.tick,extinct:null,genome,pops,low:0,peak:0,why:null};
L.name=parent?childName(parent,genome,pops,mate,s.planet?.rare,how):rootName(genome,pops,s.planet?.rare);
s.lineages.push(L);
return L;
}
function freeNora(s,W){
const q=s.noraQ;s.noraQ=[];
for(const x of q){
const L=s.lineages.find((o)=>o.id===x.lid&&!o.extinct),here=L?L.pops[x.home]||0:0;
if(!L||here<COEF.noraPop)continue;
const now=living(s);
if(now.length>=COEF.maxLineages + Math.round((s.planet.mutagen||0)*COEF.mutagenRoom)&&!mergeSimilar(s,now.filter((o)=>o!==L)))continue;
const share=r3(here*COEF.noraShare);
L.pops[x.home]=r3(here - share);
const child=newLineage(s,feralGenome(L.genome),L,{[x.home]:share},null,'nora');
child.nora=x.civ;
addEvent(s,'nora',child.id,{parent:L.id,civ:x.civ,region:x.home,watch:!!W&&W.id===x.home},!s.history.some((e)=>e.type==='nora'));
}
}
export function step(s,k=1){
s.tick +=k;
const per=(rate)=>(k===1?rate:1 -(1 - Math.min(1,rate))**k);
const q=s.queue;s.queue=[];
q.forEach((a)=>apply(s,a));
if(s.fatigue)for(const a of Object.keys(s.fatigue)){const f=s.fatigue[a]*(1 - per(COEF.fatigueRecover));if(f<0.001)delete s.fatigue[a];else s.fatigue[a]=r6(f);}
if(s.marks?.length)s.marks=s.marks.filter((m)=>m.until>s.tick);
if(s.shards>0){const x=Math.min(s.shards,COEF.shardRate*k);s.shards=r3(s.shards - x);s.stardust=r3(s.stardust + x);s.totalGathered=r3(s.totalGathered + x);}
const landed=s.planet&&(s.planet.formStart==null||s.planet.cooled);
s.stardust=r3(s.stardust +(landed?Math.max(s.collectors,1):s.collectors)*0.4*k);
const p=s.planet;
if(!p)return s;
if(p.ecc==null)Object.assign(p,orbitOf(p.key||`${s.seed}:${p.name}`));
if(p.tilt==null)p.tilt=tiltOf(p.key||`${s.seed}:${p.name}`);
if(p.shatter){if(s.tick>=p.shatter.until)finishCollapse(s,p);return s;}
if((s.ruleVersion||0)<RULE_VERSION){
s.lineages.forEach((L)=>{L.genome=withGenes(L.genome);});
if((s.ruleVersion||0)<16)s.lineages.forEach((L)=>{L.genome=withoutIdle(L.genome);});
if((s.ruleVersion||0)<5)migrate5(s,p);
if((s.ruleVersion||0)<9){
s.cycle=s.cycle||0;s.marks=s.marks||[];s.fatigue=s.fatigue||{};
if(s.cycleCiv==null&&s.civs.length)s.cycleCiv=s.tick;
s.crisisCalm=s.tick + COEF.crisisGrace;
if(!s.milestones)s.milestones=milestonesFromHistory(s);
if(s.lineages.some((L)=>!L.extinct&&LANDISH.some((r)=>(L.pops[r]||0)>5)))s.landAt=s.tick;
s.era=eraOf(s);
}
if((s.ruleVersion||0)<18&&s.milestones)s.milestones=s.milestones.filter((m)=>!(m.type==='land'&&m.tags?.kind));
s.ruleVersion=RULE_VERSION;
}
if(p.formStart!=null&&!p.cooled){
if(s.tick<p.formedAt){coolDown(s,p,k);return s;}
p.cooled=true;
setRare(p);
p.regions.forEach((g)=>{g.temperature=regionTemp(p,g,s.tick);g.plantCenter=g.temperature;});
s.tempMark=p.temperature;s.phase='planet';
decideUnder(s,p);
}
if(p.under==null)decideUnder(s,p);
s.eco=s.eco||{host:{},seen:{}};
const R=makeRng('sim',s.seed,s.tick);
let d=derive(p);
const alive=living(s);
const tr=new Map(),tot=new Map();
for(const L of alive){tr.set(L.id,traits(L.genome));tot.set(L.id,total(L));}
const breathers=alive.reduce((a,L)=>a +(L.genome.respiration==='oxygen'?tot.get(L.id):0),0);
applyStar(s,p);
nature(s,p,k,per);
const MK=Object.fromEntries(NEW_ACTS.map((a)=>[a,markOf(s,a)]));
if(crisisStep(s,p,k,per,MK)==='collapse'){collapse(s,p);return s;}
if(p.mutagen)p.mutagen=p.mutagen<0.01?0:Math.round(p.mutagen*(1 - per(COEF.mutagenDecay))*1e5)/ 1e5;
const lp=alive.reduce((a,L)=>a + tot.get(L.id)*tr.get(L.id).photo,0);
s.eco.photo=r3((s.eco.photo||0)+(lp -(s.eco.photo||0))*per(0.01));
const lifePhoto=s.eco.photo*COEF.photoLife;
const photo=Math.min(p.co2,(p.regions.reduce((a,g)=>a + g.plantBiomass*d.area[g.id],0)*COEF.photosynthesis + lifePhoto)*d.light*(p.co2 /(p.co2 + 0.05))*k);
const resp=Math.min(p.oxygen,breathers*COEF.respiration*k);
const loss=per((1 - d.retention)*COEF.atmosLoss);
const hadO2=d.o2ratio;
const weather=Math.min(p.co2,COEF.weathering*p.co2*clamp((p.temperature + 10)/ 50,0,2)*(1 - d.liquidCover)*clamp(d.humidity*1.5,0.1,1)*k);
p.co2=r6(Math.max(0,p.co2 + p.internalHeat*COEF.volcanism*k + resp + p.pollution*0.0004*k - photo - weather)*(1 - loss));
p.oxygen=r6(Math.max(0,p.oxygen + photo - resp - p.oxygen*per(0.0015))*(1 - loss));
p.nitrogen=r6(p.nitrogen*(1 - per((1 - d.retention)*COEF.atmosLoss*0.5))+ p.internalHeat*COEF.outgasN2*k);
p.internalHeat=r6(Math.max(0.15,p.internalHeat*(k===1?0.99997:0.99997**k)));
p.pollution=r6(Math.max(0,p.pollution*(k===1?0.999:0.999**k)));
if(p.smoke){const pl=p.regions.reduce((a,g)=>a + g.plantBiomass*d.area[g.id],0);p.smoke=p.smoke<1e-4?0:r6(p.smoke*(1 - per(COEF.smokeBack + COEF.smokeSink*pl)));}
p.water=r6(Math.min(2,Math.max(0,p.water -(k===1?p.water*(1 - d.retention)*0.0008*(p.temperature>70?3:1):p.water*per((1 - d.retention)*0.0008*(p.temperature>70?3:1))))+ p.internalHeat*COEF.outgasWater*k));
d=derive(p);
p.prevTemp=p.temperature;
p.temperature=r3(p.temperature +(targetTemp(p,d,s.tick)- p.temperature)*per(COEF.tempFollow));
p.heatBias=r3(p.heatBias*(1 - per(COEF.heatBiasDecay)));
const prevRegT=p.regions.map((g)=>g.temperature);
p.regions.forEach((g)=>{g.temperature=regionTemp(p,g,s.tick);});
d=derive(p);
const SEA=seasonMap(p,d);
if(Math.abs(p.temperature - s.tempMark)>=12){addEvent(s,'climate','p0',{dir:Math.sign(p.temperature - s.tempMark),temp:Math.round(p.temperature)},true);s.tempMark=p.temperature;}
if(d.o2ratio<COEF.o2Rearm)p.o2Low=true;
if(hadO2<0.12&&d.o2ratio>=0.12&&p.o2Low!==false){addEvent(s,'oxygen','p0',{},true);p.o2Low=false;}
const regs=p.regions,RN=regs.length,regIds=regs.map((g)=>g.id),nA=alive.length;
const IX=new Map(regIds.map((id,ri)=>[id,ri])),KEY=regIds.slice();
const PK=alive.map((L)=>Object.keys(L.pops));
for(const ks of PK)for(const id of ks)if(!IX.has(id)){IX.set(id,KEY.length);KEY.push(id);}
const U=KEY.length,cur0=[],ord=[],HAS=[];
for(let i=0;i<nA;i++){
const pops=alive[i].pops,a=zeros(U),o=[],h=new Uint8Array(U);
for(const id of PK[i]){const x=IX.get(id);a[x]=pops[id];o.push(x);h[x]=1;}
cur0.push(a);ord.push(o);HAS.push(h);
}
const ids=alive.map((L)=>L.id),GA=alive.map((L)=>L.genome),TA=ids.map((id)=>tr.get(id));
const SEA_A=regIds.map((r)=>Math.max(SEA?.amp?.[r]||0,SEA?.wet?.[r]||0)),SEA_W=regIds.map((r)=>SEA?.S?.[r]||0);
const eco=relationsIx(ids,GA,TA,cur0,RN,s.eco.host,null,SEA_A,SEA_W,0);
let ec=eco;
s.eco.host=eco.host;
const gens0=Math.floor(s.tick / COEF.generation)- Math.floor((s.tick - k)/ COEF.generation);
const sub=k===1?1:Math.min(k,COEF.subSteps),dt=k / sub;
const capOf=(g)=>Math.max(1,(COEF.capBase + COEF.capPlants*g.plantBiomass)*d.area[g.id]*4);
const NB=regIds.map((id)=>nbrs(p,id).map((nb)=>IX.get(nb)).filter((x)=>x!==undefined&&x<RN));
const NBM=NB.map((l)=>l.filter((x)=>d.area[regIds[x]]>0.002));
const civL=new Set(s.civs.filter((c)=>c.state==='alive').map((c)=>c.lineageId));
const TAME={};for(const id in s.tameB||{}){const x=IX.get(s.tameB[id]);if(x!==undefined&&x<RN)TAME[id]=x;}
const FX=alive.map((L,i)=>{
const g=L.genome,t=tr.get(L.id),fv=zeros(RN),fw=new Array(RN);
const F={fv,fw,temp:zeros(RN),hab:zeros(RN),reach:zeros(RN),sun:zeros(RN),airO:0,brain:0,grav:0,tox:0};
fitPre(g,t,d,p,regs,F);
for(let ri=0;ri<RN;ri++)fitness(g,t,regs[ri],eco.prey[i*RN + ri]||0,F,ri);
const cost=(1 - t.organCost*COEF.organCost)*(1 - 0.1*g.brainPotential)*(1 - 0.25*t.toxin)*(1 - 0.2*t.photo*t.mobility);
const moveK=1 + COEF.spreadRate*MK.spread +(civL.has(L.id)?COEF.exploreMeet*0.5*MK.explore:0);
return{L,g,t,F,fv,fw,cost,P0:cur0[i],moveK,c09:0.9 + 0.2*g.cooperation,civB:1 +(s.civBoost?.[L.id]||0),scK:g.cooperation*0.5 + t.builder*0.5 - 0.25,...landFitOf(t),tameR:TAME[L.id]??-1,lt:clamp(((g.dna.light??50)- 38)/ 24,0,1),
om:1 - t.meat,ot:1 - t.toxin,mig:t.winter==='migrate',WF:t.winter==='migrate'?null:new Array(RN)};
});
const sumOf=(P)=>{const o=zeros(RN);for(let ri=0;ri<RN;ri++){let a=0;for(let i=0;i<nA;i++)a=a +(P[i][ri]||0);o[ri]=a;}return o;};
let tot0=sumOf(cur0);
let cur=cur0,died=zeros(RN);
const press=zeros(RN);
const huntOf=(P)=>{const o=zeros(RN);for(let ri=0;ri<RN;ri++){let a=0;for(let i=0;i<nA;i++){const x=FX[i];a=a +(x.t.meat>=0.3?(P[i][ri]||0)*x.t.meat:0);}o[ri]=a;}return o;};
let hunt0=huntOf(cur0);
const lo=FX.map(()=>Infinity),hi=FX.map(()=>-Infinity),lastT=zeros(nA);
const REGI=REGIONS.map((g)=>IX.get(g.id)).filter((x)=>x!==undefined);
const SHOCK=regs.map((reg,ri)=>clamp((Math.abs(reg.temperature - prevRegT[ri])/ k)*COEF.shockDeath,0,0.5));
const landV=(key)=>regs.map((reg)=>(reg.ocean?0:reg[key]||0)),FLD=landV('field'),PND=landV('pond'),RD=landV('road'),MDW=landV('meadow'),SOOT=landV('soot');
const LANDF=regs.map((reg)=>(reg.ocean?1:1 + COEF.nurtureLand*MK.nurture)),SR=regIds.map((id)=>SEA.S[id]),SEAR=regIds.map((id)=>SEA.r[id]);
const thr=0.06*(1 - 0.6*MK.spread),nurtB=1 + COEF.nurtureBirth*MK.nurture,nurtG=1 + COEF.nurtureGrow*MK.nurture,rainG=1 + COEF.rainGrow*markOf(s,'rain');
const ROOM=zeros(RN),SC=zeros(RN),WFm=new Array(RN);
for(let j=0;j<sub;j++){
if(j>0&&COEF.relRefresh){
ec=relationsIx(ids,GA,TA,cur,RN,ec.host,ec.pairs,SEA_A,SEA_W,1);
for(let i=0;i<nA;i++){const x=FX[i],pr=ec.prey;for(let ri=0;ri<RN;ri++)fitness(x.g,x.t,regs[ri],pr[i*RN + ri]||0,x.F,ri);x.P0=cur[i];}
tot0=sumOf(cur);
hunt0=huntOf(cur);
}
const bioPrev=regs.map((g)=>g.plantBiomass);
for(let ri=0;ri<RN;ri++){
const g=regs[ri];
if(!nA&&!bioPrev[ri]&&!g.detritus)continue;
let eat=0,build=0,dec=0,dig=0,herdG=0;
for(let i=0;i<nA;i++){const P=cur[i][ri]||0;if(P){const x=FX[i];const e=P*(1 - x.t.meat)*x.F.reach[ri];eat +=e;herdG +=e*(x.t.herd??0);build +=P*x.t.builder;dec +=P*x.t.decomp;dig +=P*x.pb;}}
let near=0;for(const n of NB[ri])near=Math.max(near,bioPrev[n]||0);
const b=Math.max(g.plantBiomass,near*0.02);
const tf=clamp(1 - Math.abs(g.temperature - g.plantCenter)/ COEF.plantWidth,0,1);
const wf=regionWet(p,g,d),kind=regionKind(g),cap=capOf(g);
const def=1 - 0.12*(g.thorn||0)- 0.12*(g.toxin||0)+ 0.06*(g.tall||0);
const grow=COEF.plantGrowth*clamp(d.light*1.2*regionLight(p,g),0,1)*wf*clamp(g.nutrient*2,0,1)*tf*b*(1 - b)*def*dt*nurtG*(g.ocean?1:rainG)*(1 - COEF.cutGrow*(g.cut||0));
press[ri]=clamp(eat / cap,0,1);
if(!g.ocean){
const mt=clamp((herdG / cap - COEF.meadowHerd)/ COEF.meadowSpan,0,1),m0=g.meadow||0;
if(mt>0||m0)g.meadow=r6(m0 +(mt - m0)*Math.min(1,COEF.meadowRate*dt));
if(dig>0)g.pond=r6(clamp((g.pond||0)+ COEF.pondLife*dt*clamp(dig / cap / COEF.pondDig,0,1)*(1 -(g.pond||0)),0,1));
}
const graze=press[ri]*0.02*g.plantBiomass*dt;
const die=COEF.plantDeath*g.plantBiomass*(tf<0.2?3:1)*dt;
g.plantBiomass=r6(clamp(g.plantBiomass + grow - die - graze,0,1));
const det0=g.detritus||0,rot=det0*COEF.rot*dt,eaten=Math.min(det0,det0*clamp(dec / cap,0,1)*COEF.decompRate*dt);
g.detritus=r6(clamp(det0 + die*0.5 +(died[ri]||0)*COEF.corpse - rot - eaten,0,1));
const inflow=kind==='deep'?0.0008 + p.internalHeat*0.0025:g.ocean?0.0015 + 0.0004*(p.moons?.length||0):kind==='coast'?0.001:kind==='rare'&&p.rare==='mushroomValley'?0.0016:0.0006;
g.nutrient=r6(clamp(g.nutrient - grow*0.5 + die*0.1 + rot + eaten*0.8 +(p.internalHeat*0.0012 + inflow + build*COEF.builderNutrient +(g.scar||0)*0.0004)*dt,0,1));
}
const regTot=zeros(RN),hunt=zeros(RN),CAP=zeros(RN),SCL=zeros(RN),ROOM2=zeros(RN),HR=zeros(RN),TOXP=zeros(RN),PLB=zeros(RN);
for(let ri=0;ri<RN;ri++){
const g=regs[ri];
let a=0,h=0;for(let i=0;i<nA;i++){const v=cur[i][ri]||0;a +=v;h +=FX[i].t.meat>=0.3?v*FX[i].t.meat:0;}
regTot[ri]=a;hunt[ri]=h;const c=(CAP[ri]=capOf(g));
SCL[ri]=tot0[ri]>0?regTot[ri]/ tot0[ri]:1;ROOM2[ri]=Math.max(0,1 - regTot[ri]/(c*COEF.nicheRoom));
HR[ri]=hunt0[ri]>0?hunt[ri]/ hunt0[ri]:1;
TOXP[ri]=(g.toxin||0)*COEF.plantToxin;PLB[ri]=clamp(g.plantBiomass*3,0,1);
}
const next=cur.map((P)=>P.slice());
died=zeros(RN);
const crowd=ec.crowd,symB=ec.symB,symD=ec.symD,kill=ec.kill,hurt=ec.hurt;
for(let i=0;i<nA;i++){
const x=FX[i],{g,t,fv,cost,P0,moveK,c09,civB,scK,om,ot}=x,Pn=cur[i],nx=next[i],hs=HAS[i],od=ord[i],o=i*RN;
ROOM.fill(NaN);SC.fill(NaN);
const roomOf=(ri)=>{let v=ROOM[ri];if(v===v)return v;v=Math.max(0,1 -((crowd[o + ri]||0)*SCL[ri])/ CAP[ri])*ROOM2[ri];ROOM[ri]=v;return v;};
const refugeOf=(ri)=>{let b=null;for(const nb of NBM[ri])if(fv[nb]>0.3&&(!b||SR[nb]<b.S))b={id:regIds[nb],S:SR[nb]};return b;};
const WF=x.mig?WFm.fill(undefined):x.WF;
const wfOf=(ri)=>WF[ri]||(WF[ri]=winterFx(g,t,regs[ri],SEAR[ri],x.mig?refugeOf(ri):null));
const score=(ri)=>{let v=SC[ri];if(v===v)return v;v=fv[ri]*(0.35 + 0.65*roomOf(ri))*(1 - clamp(wfOf(ri).die*COEF.winterAvoid,0,0.9))*LANDF[ri];SC[ri]=v;return v;};
for(let ri=0;ri<RN;ri++){
const P=Pn[ri]||0;
if(P<=0)continue;
const reg=regs[ri],wf=wfOf(ri);
const f=fv[ri],rel=P0[ri]>0?P / P0[ri]:0,hr=HR[ri];
const scar=(reg.scar||0)*scK;
const births=P*g.birthRate*f*roomOf(ri)*cost*c09*symB[o + ri]*civB*(1 + scar*0.6)*(wf.birth + nurtB - 1)*(1 + COEF.landFit*(FLD[ri]*x.xf + PND[ri]*x.xp + RD[ri]*x.xr + MDW[ri]*x.xm))*(ri===x.tameR?1 + COEF.tameBirth:1);
const shock=SHOCK[ri];
const poison=TOXP[ri]*om*ot*PLB[ri];
const deaths=P*(COEF.baseDeath + COEF.misfitDeath*(1 - f)**2 + shock + poison + wf.die)+(kill[o + ri]*hr*(SOOT[ri]?1 + COEF.sootSeen*SOOT[ri]*(2*x.lt - 1):1)+ hurt[o + ri]+ symD[o + ri])*rel;
nx[ri]=(nx[ri]||0)+(births - deaths)*dt;
died[ri]=(died[ri]||0)+ deaths*dt;
if(wf.to){const out=P*wf.out*dt,ti=IX.get(wf.to);nx[ri]-=out;if(!hs[ti]){hs[ti]=1;od.push(ti);}nx[ti]=(nx[ti]||0)+ out;}
if(t.mobility>0.2){
const here=score(ri);
for(const nb of NBM[ri]){
if(fv[nb]>0.3&&score(nb)>here + thr){const out=P*COEF.migrate*t.mobility*dt*moveK;nx[ri]-=out;if(!hs[nb]){hs[nb]=1;od.push(nb);}nx[nb]=(nx[nb]||0)+ out;}
}
}
}
}
for(let i=0;i<nA;i++){const n=next[i];for(const q of ord[i])n[q]=r3(Math.max(0,n[q]));}
cur=next;
cur.forEach((P,i)=>{let T=0;for(const q of REGI)T +=P[q]||0;lo[i]=Math.min(lo[i],T);hi[i]=Math.max(hi[i],T);lastT[i]=T;});
}
s.eco.host=ec.host;
const landSeen=!colonyOf(p,d)?.under;
for(let ri=0;ri<RN;ri++){
const g=regs[ri];
if(g.scar)g.scar=g.scar<0.001?0:Math.round(g.scar*(1 - per(0.00005))*1e5)/ 1e5;
landBack(s,g,per,landSeen);
if(g.soot)g.soot=g.soot<1e-4?0:r6(g.soot*(1 - per(COEF.sootBack*(0.5 + clamp(regionWet(p,g,d)/ 1.6,0,1)))));
if(g.soot||s.eco.land?.[`${g.id}:soot`])sootWatch(s,g,landSeen);
g.plantCenter=r3(g.plantCenter +(g.temperature - g.plantCenter)*per(COEF.plantAdapt));
if(gens0>0&&g.plantBiomass>0.02)plantEvolve(s,g,press[ri]||0,d,gens0);
}
if(p.smoke||s.eco.smokeW)smokeWatch(s,p,landSeen);
const totLo=new Map(),totHi=new Map();
FX.forEach((x,i)=>{
const L=x.L;
let best=-1;
for(let ri=0;ri<RN;ri++)if(best<0||(x.P0[ri]||0)>(x.P0[best]||0))best=ri;
L.why=Math.abs(p.temperature - p.prevTemp)/ k>1.5?'shock':x.fw[best];
const o={},a=cur[i];for(const q of ord[i])o[KEY[q]]=a[q];
L.pops=o;
const T=lastT[i];
tot.set(L.id,T);totLo.set(L.id,lo[i]);totHi.set(L.id,hi[i]);
L.peak=Math.max(L.peak,Math.round(T));
});
const seen=s.eco.seen,mark=(key,type,target,tags={})=>{if(!seen[key]){seen[key]=s.tick;addEvent(s,type,target,tags,true);}};
const hunter=alive.filter((L)=>tr.get(L.id).meat>0.55&&tot.get(L.id)>30).sort((a,b)=>tot.get(b.id)- tot.get(a.id))[0];
if(hunter&&alive.reduce((a,L,i)=>a + eco.hunted[i],0)>2)mark('hunt','hunt',hunter.id);
for(let i=0;i<nA;i++){
const L=alive[i],h=eco.host[L.id];
if(h&&tot.get(L.id)>20)mark(L.genome.parasite<0.5?'mutual':'parasite',L.genome.parasite<0.5?'mutual':'parasite',L.id,{host:h});
if(eco.mimic[i]>0.3&&tr.get(L.id).toxin<0.2&&tot.get(L.id)>30)mark('mimic','mimic',L.id);
if(tr.get(L.id).builder>0.5&&tot.get(L.id)>100)mark('build','build',L.id,{water:tr.get(L.id).aquatic>0.6});
}
const bigLoss=s.events.some((e)=>e.type==='extinct'&&e.major&&s.tick - e.t<400),burst=s.events.filter((e)=>e.type==='speciation'&&s.tick - e.t<80).length;
if(bigLoss&&burst>=5&&s.tick -(seen.radiation||-1e9)>2000){seen.radiation=s.tick;addEvent(s,'radiation','p0',{},true);}
for(const L of alive){
if(totHi.get(L.id)<1){
L.low +=k;
if(L.low>=COEF.extinctGrace){
L.extinct=s.tick;
const others=alive.some((o)=>o!==L&&!o.extinct);
addEvent(s,'extinct',L.id,{cause:L.why||'compete',peak:L.peak},L.peak>=150||!others);
}
}else L.low=0;
}
const gens=Math.floor(s.tick / COEF.generation)- Math.floor((s.tick - k)/ COEF.generation);
if(gens>0){
const capAll=p.regions.reduce((a,g)=>a +(COEF.capBase + COEF.capPlants*g.plantBiomass)*d.area[g.id]*4,0);
const open=clamp(1 - alive.reduce((a,L)=>a + tot.get(L.id),0)/ Math.max(1,capAll),0,1);
for(const L of alive){
if(L.extinct||tot.get(L.id)<15)continue;
const lake=p.rare==='glowLake'?(L.pops.r8||0)/ Math.max(1,tot.get(L.id)):0;
const boost=(1 + p.pollution*0.5)*(1 +(p.mutagen||0)*COEF.mutagenBoost)*(1 + lake*0.8);
const c1=COEF.speciationChance*(L.genome.mutationRate / 0.06)*boost*(1 + COEF.radiation*open);
if(!R.chance(gens===1?c1:1 -(1 - Math.min(1,c1))**gens))continue;
const now=living(s);
if(now.length>=COEF.maxLineages + Math.round((p.mutagen||0)*COEF.mutagenRoom)){
let weak=null,wt=0;
for(const o of now){if(o===L)continue;const ot=total(o);if(!weak||ot<wt||(ot===wt&&o.id<weak.id)){weak=o;wt=ot;}}
if(!weak||total(weak)>=tot.get(L.id)*0.5)continue;
if(!mergeSimilar(s,now.filter((o)=>o!==L))){
weak.extinct=s.tick;weak.why='compete';
addEvent(s,'extinct',weak.id,{cause:'compete',peak:weak.peak},weak.peak>=150);
}
}
const where=p.regions.map((g)=>g.id).sort((a,b)=>(L.pops[b]||0)-(L.pops[a]||0))[R.int(0,1)];
const share=(L.pops[where]||0)*0.15;
if(share<2)continue;
L.pops[where]=r3(L.pops[where]- share);
const key=`L${s.nextLineage}`,H=s.eco.host[L.id]&&s.lineages.find((o)=>o.id===s.eco.host[L.id]&&!o.extinct);
let genome=null,kind='';
if(H&&(H.pops[where]||0)>5){
const fr=makeRng('fuse',s.seed,s.tick,L.id),sym=L.genome.symbiosis;
if(L.genome.parasite<0.5&&fr.chance(COEF.fuseChance*sym)){genome=fuseGenome(L.genome,H.genome,key,boost);kind='fusion';}
else if(L.genome.parasite>=0.5&&fr.chance(COEF.takeoverChance*sym*L.genome.parasite)){genome=takeoverGenome(L.genome,H.genome,key,boost);kind='takeover';}
}
const child=newLineage(s,genome||mutateGenome(L.genome,key,boost),L,{[where]:r3(share)},kind?H:null,kind,boost);
if(kind){child.mix={kind,with:H.id};addEvent(s,kind,child.id,{parent:L.id,host:H.id},!s.eco.seen[kind]);s.eco.seen[kind]=s.eco.seen[kind]||s.tick;}
else addEvent(s,'speciation',child.id,{parent:L.id,plan:child.genome.dna.bodyPlan!==L.genome.dna.bodyPlan?child.genome.dna.bodyPlan:'',...(child.genome.dna.form21&&child.genome.dna.form21!==L.genome.dna.form21?{form:child.genome.dna.form21}:{})},false);
}
}
const col11=colonyOf(p,d),g11=col11&&p.regions.find((x)=>x.id===col11.region),W11=g11?{id:g11.id,kind:regionKind(g11),band:g11.band||null}:null;
const ctx11={season:SEA,wet:(g)=>regionWet(p,g,d)/ 1.6,light:(g)=>regionLight(p,g)*(1 - 0.5*(SEA.r[g.id]?.polar||0)),hunted:new Map(ids.map((id,i)=>[id,eco.hunted[i]]))};
if(gens>0)adaptAll(s,p,living(s),gens,ctx11,W11);
if(s.ark?.length)releaseArk(s,p,d);
if(s.seeds&&(s.seeds.open||!s.ark?.length)&&p.cooled)plantSeeds(s,p,d);
if(!living(s).length&&!s.ark?.length){
const deepStart=p.key&&makeRng('origin',s.seed,s.tick).chance(p.internalHeat*0.4);
const sea=p.regions.find((g)=>g.id===(deepStart?'r7':'r3'))||p.regions.find((g)=>g.ocean);
if(d.liquidCover>0.05&&sea.temperature>-5&&sea.temperature<75&&sea.nutrient>0.08&&R.chance(per(COEF.lifeChance))){
const first=!s.lineages.length;
let g0=firstGenome(`${s.seed}-${s.tick}`,{temperature:sea.temperature,o2ratio:deepStart?0:d.o2ratio}),ancient=false;
const rec=[...(s.strata||[]),...(s.eras||[])];
if(!first&&rec.length&&makeRng('ancient',s.seed,s.tick).chance(0.5)){
const a=rec[makeRng('ancient-pick',s.seed,s.tick).int(0,rec.length - 1)];
g0={...g0,dna:{...g0.dna,bodyPlan:['blob','floater'].includes(a.plan)?a.plan:g0.dna.bodyPlan,hue:a.hue??g0.dna.hue}};
ancient=true;
}
newLineage(s,g0,null,{[sea.id]:20});
for(const g of p.regions)if(g===sea||g.id==='r3')g.plantBiomass=Math.max(g.plantBiomass,0.05);
addEvent(s,first?'life':'revival','p0',{deep:!!deepStart,ancient},true);
s.phase=s.civs.some((c)=>c.state==='alive')?'civ':'life';
}
}
const tUp=Math.floor(s.tick / COEF.terraEvery)- Math.floor((s.tick - k)/ COEF.terraEvery);
if(tUp>0&&p.key&&(p.formStart==null||p.cooled))terraform(s,p,d,tUp,alive);
const alive2=living(s);
s.civBoost={};s.tameB={};
const tr2=new Map(),tot2=new Map(),hunted=new Map();
for(const L of alive2){tr2.set(L.id,tr.get(L.id)||traits(L.genome));tot2.set(L.id,total(L));}
for(let i=0;i<nA;i++)hunted.set(ids[i],eco.hunted[i]);
updateCivs(s,d,{alive:alive2,traits:tr2,total:tot2,lo:totLo,hi:totHi,hunted,marks:MK,want:s.crisis?CRISIS_FNS[s.crisis.kind]:null,wantW:1 + 4*MK.wisdom,wet:(g)=>townWet(p,g,d)},k);
if(s.noraQ?.length)freeNora(s,W11);
pulseStep(s,p,k,ctx11,W11);
s.phase=s.civs.some((c)=>c.state==='alive')?'civ':alive2.length?'life':'planet';
milestones(s,totLo);
const bad=checkInvariants(s);
if(bad.length){sanitize(s);addEvent(s,'error','p0',{what:bad[0]},false);}
compactRuins(s);
const dead=s.lineages.filter((L)=>L.extinct);
if(dead.length>80){const old=dead.slice(0,dead.length - 80),drop=new Set(old.map((L)=>L.id));bury(s,old);s.lineages=s.lineages.filter((L)=>!drop.has(L.id));}
return s;
}
function terraform(s,p,d,n,alive){
const T=p.terra||(p.terra={v:0,d:new Array(TW*TH).fill(0),hot:null});
const r=makeRng('terra',s.seed,s.tick),low=lowElev(p.key),D=T.d;
if(!T.hot){const hr=makeRng('terra-hot',p.key);T.hot=Array.from({length:hr.int(2,4)},()=>[hr.int(0,TW - 1),hr.int(1,TH - 2)]);}
const heat=p.internalHeat,idx=(u,v)=>((v + TH)%TH)*TW +((u + TW)%TW),add=(u,v,x)=>{if(v>=0&&v<TH)D[idx(u,v)]+=x;};
for(const h of T.hot){
const up=COEF.terraVolcano*heat*n*(1 +(p.spices||[]).filter((x)=>x==='volcano').length*0.3);
add(h[0],h[1],up);for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]])add(h[0]+ a,h[1]+ b,up*0.4);
if(r.chance(Math.min(1,0.04*n))){h[0]=(h[0]+ r.int(-1,1)+ TW)%TW;h[1]=Math.max(1,Math.min(TH - 2,h[1]+ r.int(-1,1)));}
}
const ph=s.tick / COEF.terraCycle;
for(let v=0;v<TH;v++)for(let u=0;u<TW;u++)if(Math.sin(((u / TW)*2 + v / TH*0.6 + ph)*Math.PI*2)>0.92)D[idx(u,v)]+=COEF.terraUplift*heat*n;
const wet=clamp(d.humidity*1.5,0.1,1),H=D.map((x,i)=>x + low[i]),out=D.slice();
for(let v=0;v<TH;v++)for(let u=0;u<TW;u++){
const i=idx(u,v),nb=[idx(u + 1,v),idx(u - 1,v),...(v>0?[idx(u,v - 1)]:[]),...(v<TH - 1?[idx(u,v + 1)]:[])];
const avg=nb.reduce((a,j)=>a + H[j],0)/ nb.length;
out[i]+=(avg - H[i])*COEF.terraErode*wet*Math.min(4,n);
}
const reef=alive.reduce((a,L)=>a +(L.pops.r3||0)*traits(L.genome).builder*(traits(L.genome).aquatic>0.6?1:0),0);
let newLand=false;
if(reef>150){
const sea=[...low].map((x,i)=>x + out[i]).sort((a,b)=>a - b)[Math.floor(clamp(d.oceanFrac,0,0.95)*(TW*TH - 1))];
for(let i=0;i<TW*TH;i++){const h=low[i]+ out[i];if(h<sea&&h>sea - 0.05&&r.chance(0.3)){out[i]+=COEF.terraReef*Math.min(1,reef / 1000)*n;if(low[i]+ out[i]>=sea)newLand=true;}}
}
for(let i=0;i<D.length;i++)D[i]=Math.round(clamp(out[i],-0.3,0.3)*1e4)/ 1e4;
T.v++;
const seen=s.eco.seen,top=Math.max(...D);
if(top>0.12&&!seen.uplift){seen.uplift=s.tick;addEvent(s,'uplift','p0',{},true);}
if(newLand&&!seen.island){seen.island=s.tick;addEvent(s,'island','p0',{},true);}
}
function bury(s,list){
const st=s.strata||(s.strata=[]),eras=s.eras||(s.eras=[]);
for(const L of list){
if(L.peak<10||L.why==='merged'){s.buriedSmall=(s.buriedSmall||0)+ 1;continue;}
const d=L.genome.dna;
st.push({id:L.id,parentId:L.parentId,born:L.born,t:L.extinct,peak:L.peak,gen:L.gen,plan:d.bodyPlan,hue:d.hue??0,size:r3(traits(L.genome).size),mix:L.mix?.kind||''});
}
while(st.length>COEF.strataMax){
const chunk=st.splice(0,20),top=chunk.reduce((a,b)=>(b.peak>a.peak?b:a));
eras.push({from:chunk[0].born,to:chunk[chunk.length - 1].t,n:chunk.length,peak:chunk.reduce((a,b)=>a + b.peak,0),plan:top.plan,hue:top.hue,size:top.size});
}
while(eras.length>COEF.eraMax){
const[a,b]=eras.splice(0,2),top=a.peak>=b.peak?a:b;
eras.unshift({from:a.from,to:b.to,n:a.n + b.n,peak:a.peak + b.peak,plan:top.plan,hue:top.hue,size:top.size});
}
}
export function strataLayers(s){
const rec=[...(s.strata||[]),...s.lineages.filter((L)=>L.extinct&&L.peak>=10&&s.tick - L.extinct>1500).map((L)=>({t:L.extinct,born:L.born,peak:L.peak,plan:L.genome.dna.bodyPlan,hue:L.genome.dna.hue??0,size:traits(L.genome).size}))].sort((a,b)=>a.t - b.t);
const layers=(s.eras||[]).map((e)=>({collapse:e.collapse||0,plan:e.plan,hue:e.hue,size:e.size,n:Math.min(3,1 + Math.floor(Math.log10(e.peak + 1)/ 1.5)),t:e.to}));
const per=Math.max(3,Math.ceil(rec.length / Math.max(1,6 - layers.length)));
for(let i=0;i + 3<=rec.length;i +=per){
const chunk=rec.slice(i,i + per),top=chunk.reduce((a,b)=>(b.peak>a.peak?b:a));
layers.push({plan:top.plan,hue:top.hue,size:r3(top.size),n:Math.min(3,chunk.filter((x)=>x.peak>=40).length||1),t:chunk[chunk.length - 1].t});
}
while(layers.length>6){const[a,b]=layers.splice(0,2);layers.unshift({...(a.n>=b.n?a:b),t:b.t,n:Math.min(3,a.n + b.n)});}
return layers.length>=2?layers:[];
}
const LANDISH=['r0','r1','r2','r4','r5','r6','r8'];
export const colonyOf=(p,d=derive(p))=>colonySpot({key:p.key,rare:p.rare||null,terra:p.terra||null,oceanFrac:d.oceanFrac,under:p.under});
function decideUnder(s,p){
if(!p.key){p.under=false;return;}
p.under=1 - derive(p).oceanFrac<COEF.underLand||((s.cycle||0)>0&&makeRng('sea-landing',p.key).chance(COEF.seaLanding));
}
function collapse(s,p){
const kind=s.crisis?.kind||'asteroid',col=colonyOf(p),ark=arkOf(s,col?.region||'r1');
const LIVE=new Map(s.lineages.filter((L)=>!L.extinct).map((L)=>[L.id,L])),tot=(L)=>Object.values(L.pops).reduce((a,b)=>a + b,0);
const stock=[...new Set([...s.civs.filter((c)=>c.state==='alive'&&c.tame).map((c)=>c.tame),...[...LIVE.values()].filter((L)=>L.nora).map((L)=>L.id)])]
.filter((id)=>LIVE.has(id)&&!ark.some((a)=>a.id===id)).sort((x,y)=>tot(LIVE.get(y))- tot(LIVE.get(x))||(x<y?-1:1)).slice(0,COEF.stockMax);
for(const id of stock)ark.push({id,how:'stock'});
const landG=p.regions.filter((g)=>!g.ocean),landPlant=landG.reduce((a,g)=>a + g.plantBiomass,0)/ Math.max(1,landG.length);
s.seeds=landPlant>0.02?{amt:r3(clamp(0.4 + landPlant,0.4,1)),from:s.cycle||0}:null;
const keep=new Set(ark.map((a)=>a.id));
s.ark=ark.map((a)=>{const L=s.lineages.find((x)=>x.id===a.id);return{how:a.how,L:{...L,pops:{}}};});
s.lineages=s.lineages.filter((L)=>!keep.has(L.id));
let top=null;
for(const L of s.lineages){if(!L.extinct){L.extinct=s.tick;L.why='collapse';}if(!top||L.peak>top.peak)top=L;}
if(s.civs.length){
const techs=[];
for(const c of s.civs)for(const x of[...(c.techs||[]),...(c.lost||[])])if(!techs.some((y)=>y.sig===x.sig))techs.push(x);
techs.sort((a,b)=>b.lv - a.lv);
const old=s.oldRuins||(s.oldRuins=[]);
const big=[...s.civs].sort((x,y)=>(y.buildings||0)-(x.buildings||0)||(x.id<y.id?-1:1))[0];
const look=big?{id:big.id,cultureSeed:big.cultureSeed,material:big.material,energy:big.energy,habitat:big.habitat||null,hands:big.hands,floatTech:!!big.floatTech,techLevel:Math.min(6,big.techLevel||0),clim:big.clim||null,techs:(big.techs||[]).slice(-6).map((x)=>({...x}))}:null;
old.push({cycle:s.cycle||0,name:p.name,n:s.civs.length,knowledge:r3(s.civs.reduce((a,c)=>a +(c.knowledge||0),0)*0.3),techs:techs.slice(0,12).map((x)=>({...x})),...(look?{look}:{})});
if(old.length>COEF.oldRuinsMax)old.splice(0,old.length - COEF.oldRuinsMax);
}
bury(s,s.lineages.filter((L)=>L.extinct));
(s.eras||(s.eras=[])).push({from:p.formedAt??0,to:s.tick,n:s.lineages.length,peak:s.lineages.reduce((a,L)=>a +(L.peak||0),0),plan:top?.genome.dna.bodyPlan||'blob',hue:top?.genome.dna.hue??0,size:top?r3(traits(top.genome).size):0.3,collapse:(s.cycle||0)+ 1});
s.lineages=[];
addEvent(s,'collapse','p0',{kind,cycle:s.cycle||0,name:p.name,saved:ark.length},true);
s.crisis=null;s.crisisLast=null;s.cycleCiv=null;
s.marks=[];
for(const c of s.civs)s.knowTop=Math.max(s.knowTop||0,c.knowledge||0);
s.civs=[];s.civProgress={};s.civMet={};s.civBoost={};
p.shatter={start:s.tick,until:s.tick + COEF.shatterTicks,kind};
s.phase='shatter';
}
function finishCollapse(s,p){
s.wreck={name:p.name,key:p.key,choice:p.choice,accent:p.accent||null,hue:p.hue||0,cycle:s.cycle||0,kind:p.shatter.kind};
s.planet=null;s.cycle=(s.cycle||0)+ 1;s.phase='dust';s.era='planet';
s.totalGathered=0;s.firstPick=null;s.shards=COEF.shardDust;s.landAt=null;
s.eco={host:{},seen:s.eco?.seen||{}};
}
function releaseArk(s,p,d){
const sea=p.regions.find((g)=>g.id==='r3')||p.regions.find((g)=>g.ocean);
if(!(sea&&d.liquidCover>0.05&&sea.temperature>-5&&sea.temperature<75&&sea.nutrient>0.08))return;
const wild=s.ark.filter((a)=>a.how!=='vault'&&a.how!=='stock');
const list=wild.length?wild:s.arkAt==null||s.tick - s.arkAt>=COEF.vaultDelay?s.ark:[];
if(!list.length)return;
const col=colonyOf(p,d),RG=Object.fromEntries(p.regions.map((g)=>[g.id,g]));
for(const a of list){
const t=traits(a.L.genome);
let rid=a.how==='deep'&&RG.r7&&d.area.r7>0.002?'r7':null;
if(!rid&&(a.how==='vault'||a.how==='stock')&&RG[col?.region]&&habitatFit(t,RG[col.region],a.L.genome,p)>=0.4)rid=col.region;
if(!rid)rid=['r3','r5','r1'].filter((id)=>RG[id]).sort((x,y)=>habitatFit(t,RG[y],a.L.genome,p)- habitatFit(t,RG[x],a.L.genome,p))[0]||'r3';
s.lineages.push({...a.L,pops:{[rid]:20},extinct:null,low:0,why:null,back:s.cycle||0});
}
s.ark=s.ark.filter((a)=>!list.includes(a));
if(s.arkAt==null)s.arkAt=s.tick;
if(!s.ark.length)s.arkAt=null;
for(const g of p.regions)if(g.id==='r3'||g.id==='r7')g.plantBiomass=Math.max(g.plantBiomass,0.05);
const nStock=list.filter((a)=>a.how==='stock').length,vault=list.some((a)=>a.how==='vault'||a.how==='stock');
addEvent(s,'return','p0',{how:vault?'vault':'wild',n:list.length,...(nStock?{stock:nStock}:{})},true);
if(vault&&s.seeds)s.seeds.open=true;
s.phase='life';
}
function plantSeeds(s,p,d){
const col=colonyOf(p,d),near=new Set([col?.region,...(NEIGHBORS[col?.region]||[])]);
let at=p.regions.filter((g)=>!g.ocean&&(near.has(g.id)||col?.under)&&g.temperature>-8&&g.temperature<48&&d.liquidCover>0.05);
if(!at.length)at=p.regions.filter((g)=>!g.ocean&&g.temperature>-8&&g.temperature<48&&d.liquidCover>0.05);
if(!at.length)return;
const amt=s.seeds.amt;
for(const g of at){g.plantBiomass=Math.max(g.plantBiomass,r6(COEF.seedPlant*amt));g.nutrient=Math.max(g.nutrient,0.2);}
addEvent(s,'seeds','p0',{n:at.length,from:s.seeds.from,watch:!col?.under},true);
s.seeds=null;
}
function milestones(s,totLo){
const era=eraOf(s);
if(era!==s.era){
const seen=s.eraSeen||(s.eraSeen={}),key=`${s.cycle||0}:${era}`,long=s.tick -(s.eraAt??-1e9)>=1800;
const major=!seen[key]||(long&&(era==='life'||era==='planet')&&s.era===(era==='life'?'civ':'life'));
addEvent(s,'era','p0',{from:s.era||'planet',to:era},major);
seen[key]=s.tick;s.era=era;s.eraAt=s.tick;
for(const k of Object.keys(seen))if(Number(k.split(':')[0])<(s.cycle||0))delete seen[k];
}
const alive=living(s);
if(s.landAt==null){const L=alive.find((x)=>LANDISH.some((r)=>(x.pops[r]||0)>5));if(L){s.landAt=s.tick;addEvent(s,'land',L.id,{},true);}}
const help=markOf(s,'nurture')+ markOf(s,'spread')>0;
for(const L of alive){
const lo=totLo.get(L.id);
if(lo!=null&&lo<5&&L.dip==null&&!L.rescued)L.dip=s.tick;
if(L.dip==null)continue;
if(s.tick - L.dip>1200){delete L.dip;continue;}
if(total(L)>30){delete L.dip;if(help){L.rescued=true;addEvent(s,'rescue',L.id,{},true);}}
}
if(s.cycleCiv==null&&s.civs.some((c)=>c.state==='alive'))s.cycleCiv=s.tick;
}
function coolDown(s,p,k){
const d=derive(p),f=1 -(1 - COEF.tempFollow*3)**k;
p.prevTemp=p.temperature;
p.temperature=r3(p.temperature +(targetTemp(p,d,s.tick)- p.temperature)*f);
p.regions.forEach((g)=>{g.temperature=regionTemp(p,g,s.tick);});
s.phase='forming';
}
export function runFor(s,n){const m=Math.min(Math.max(0,Math.floor(n)),COEF.maxCatchUp);for(let i=0;i<m;i++)step(s);return m;}
export function catchUpPlan(ticks){
const n=Math.min(Math.max(0,Math.floor(ticks||0)),COEF.maxAway);
const coarse=Math.floor((n - Math.min(n,COEF.exactCatchUp))/ COEF.coarse);
const exact=n - coarse*COEF.coarse;
return{coarse,exact,ticks:n};
}
export function beginCatchUp(s,elapsedMs,tickMs){
const plan=elapsedMs>0?catchUpPlan(elapsedMs / tickMs):catchUpPlan(0);
if(plan.coarse)s.log.push({t:s.tick,type:'idle',arg:plan.coarse});
return plan;
}
export function advance(s,job,maxSteps=Infinity){
for(let n=0;n<maxSteps&&(job.coarse>0||job.exact>0);n++){
if(job.coarse>0){step(s,COEF.coarse);job.coarse--;}else{step(s);job.exact--;}
}
return job.coarse<=0&&job.exact<=0;
}
export const jobTicksLeft=(job)=>(job?Math.max(0,job.coarse)*COEF.coarse + Math.max(0,job.exact):0);
export function catchUp(s,elapsedMs,tickMs){const job=beginCatchUp(s,elapsedMs,tickMs);advance(s,job);return job.ticks;}
export function replay(seed,log,ticks){
const s=createUniverse(seed);
let i=0;
const during=()=>{while(i<log.length&&log[i].t<=s.tick&&log[i].type!=='idle'){const e=log[i++];act(s,e.type,e.arg);}};
while(s.tick<ticks){
while(i<log.length&&log[i].t<=s.tick){
const e=log[i++];
if(e.type==='idle'){for(let j=0;j<e.arg;j++){during();step(s,COEF.coarse);}}else act(s,e.type,e.arg);
}
if(s.tick<ticks)step(s);
}
return s;
}
const NONNEG=['oxygen','co2','nitrogen','water','floatMineral','pollution','internalHeat'];
export function checkInvariants(s){
const bad=[];
if(!Number.isFinite(s.stardust)||s.stardust<0)bad.push('stardust');
const p=s.planet;
if(!p)return bad;
for(const k of NONNEG)if(!Number.isFinite(p[k])||p[k]<0)bad.push(k);
if(!Number.isFinite(p.temperature))bad.push('temperature');
for(const g of p.regions)for(const k of['nutrient','plantBiomass'])if(!Number.isFinite(g[k])||g[k]<0||g[k]>1)bad.push(`${g.id}.${k}`);
for(const L of s.lineages)for(const v of Object.values(L.pops))if(!Number.isFinite(v)||v<0){bad.push(`${L.id}.pops`);break;}
return bad;
}
function sanitize(s){
const p=s.planet;
const fix=(v,lo=0,hi=1e9)=>(Number.isFinite(v)?clamp(v,lo,hi):lo);
s.stardust=fix(s.stardust);
for(const k of NONNEG)p[k]=fix(p[k]);
p.temperature=fix(p.temperature,-150,250);
p.regions.forEach((g)=>{g.nutrient=fix(g.nutrient,0,1);g.plantBiomass=fix(g.plantBiomass,0,1);});
s.lineages.forEach((L)=>{for(const k of Object.keys(L.pops))L.pops[k]=fix(L.pops[k]);});
}
export function view(s){
const p=s.planet;
const d=p?derive(p):null;
const pk=p&&(p.key||`${s.seed}:${p.name}`);
const po=p&&(p.ecc!=null&&p.tilt!=null?p:{...p,...(p.ecc!=null?{}:orbitOf(pk)),tilt:p.tilt??tiltOf(pk)});
const SEA=p?seasonMap(po,d):null;
const host=s.eco?.host||{};
const alive=living(s).map((L)=>({id:L.id,parentId:L.parentId,gen:L.gen,name:lineageName(L,p?.rare),dna:L.genome.dna,genome:L.genome,pop:Math.round(total(L)),pops:L.pops,why:L.why,nora:L.nora||null,traits:{...traits(L.genome)},host:host[L.id]||null,mix:L.mix||null,adapt:L.adapt?.length?{...L.adapt[L.adapt.length - 1]}:null})).sort((a,b)=>b.pop - a.pop);
uniqueNames(alive);
const fossils=s.lineages.filter((L)=>L.extinct&&L.peak>=60&&L.why!=='merged').slice(-8).map((L)=>({id:L.id,dna:L.genome.dna,size:traits(L.genome).size,t:L.extinct}));
return{
tick:s.tick,phase:s.phase,stardust:Math.floor(s.stardust),collectors:s.collectors,collectorCost:collectorCost(s),
era:eraOf(s),cycle:s.cycle||0,wise:!!s.wise,
fatigue:Object.fromEntries(NEW_ACTS.map((a)=>[a,r3(s.fatigue?.[a]||0)])),
marks:(s.marks||[]).filter((m)=>m.until>s.tick).map((m)=>({act:m.act,tick:m.tick,until:m.until,power:m.power,now:r3(markPower(m,s.tick))})),
crisis:crisisView(s.crisis,s.tick),wreck:!p&&s.wreck?{...s.wreck}:null,shards:r3(s.shards||0),
canForm:canAct(s,'form'),formAt:COEF.formAt,totalGathered:s.totalGathered,costs:COEF.costs,firstPick:s.firstPick||null,
planet:p&&{
key:p.key,
name:p.name,choice:p.choice,age:s.tick - p.formedAt,temperature:p.temperature,gravity:d.gravity,light:d.light,
o2ratio:d.o2ratio,pressure:d.pressure,co2:p.co2,liquidCover:d.liquidCover,iceCover:d.iceCover,humidity:d.humidity,
pollution:p.pollution,smoke:p.smoke||0,smokeHeat:r3(smokeHeat(p)),floatMineral:p.floatMineral,heatBias:p.heatBias,accent:p.accent||null,hue:p.hue||0,mutagen:p.mutagen||0,
forming:formProgress(p,s.tick),born3:p.formStart!=null,tilt:po.tilt??null,rugged:p.rugged||0,steam:p.steam||0,moons:p.moons||[],spices:p.spices||[],
plant:p.regions.reduce((a,g)=>a + g.plantBiomass*d.area[g.id],0),
regions:p.regions.map((g)=>({id:g.id,name:g.name,ocean:g.ocean,kind:regionKind(g),band:g.band||null,temperature:g.temperature,plant:g.plantBiomass,nutrient:g.nutrient,area:d.area[g.id]??0,thorn:g.thorn||0,toxin:g.toxin||0,tall:g.tall||0,detritus:g.detritus||0,scar:g.scar||0,field:g.field||0,pond:g.pond||0,road:g.road||0,cut:g.cut||0,meadow:g.meadow||0,soot:g.soot||0,wet:r3(regionWet(p,g,d)/ 1.6),season:SEA.r[g.id].amp,lat:SEA.r[g.id].lat,seasonShape:{...SEA.r[g.id].shape}})),
oceanFrac:d.oceanFrac,rare:p.rare??null,
seasonAmp:planetSeason(po,d.area,SEA),
ecc:po.ecc,peri:po.peri,seasonKind:seasonKindOf(po,d.area,SEA),
cycle:p.cycle||0,under:!!po.under,colony:colonyOf(po,d),
shatter:p.shatter?{kind:p.shatter.kind,progress:r3(clamp((s.tick - p.shatter.start)/ Math.max(1,p.shatter.until - p.shatter.start),0,1))}:null,
terra:p.terra?{v:p.terra.v,d:p.terra.d}:null,
},
lineages:alive,fossils,strata:strataLayers(s),
oldRuins:(s.oldRuins||[]).filter((o)=>o.look).map((o)=>({cycle:o.cycle,name:o.name,look:{...o.look}})),
extinctCount:s.lineages.filter((L)=>L.extinct).length,
civs:s.civs.map((c)=>({...c})),
events:s.events.slice(-20).map((e)=>({...e,text:eventText(e)})),
history:s.history.map((e)=>({...e,text:eventText(e)})),
milestones:(s.milestones||milestonesFromHistory(s)).map((m)=>({type:m.type,tick:m.t,cycle:m.cycle,target:m.target??'p0',tags:{...m.tags},...(m.cause?{cause:m.cause}:{}),text:milestoneText(m)})),
};
}
