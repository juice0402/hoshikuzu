import{COEF,NEIGHBORS}from './params.js';
import{makeRng,clamp}from '../core/rng.js';
import{addEvent}from './events.js';
import{traits}from './genome.js';
const r3=(v)=>Math.round(v*1000)/ 1000,r6=(v)=>Math.round(v*1e6)/ 1e6;
const formed=(p)=>p.formStart==null||p.cooled;
export function starSwing(s,p,tick){
if(!formed(p))return 1;
if(p.lumPhase==null)p.lumPhase=r3(makeRng('star',s.seed).range(0,Math.PI*2));
return 1 + COEF.starSwing*Math.sin(((tick -(p.formedAt??0))*Math.PI*2)/ COEF.starCycle + p.lumPhase);
}
export function applyStar(s,p){
if(!formed(p))return;
if(p.lum0==null)p.lum0=p.luminosity;
p.luminosity=r6(p.lum0*starSwing(s,p,s.tick)*(1 +(p.sunBoost||0)));
}
export function nature(s,p,k,per){
if(!formed(p)||s.tick -(p.formedAt??0)<COEF.natStart)return null;
const R=makeRng('nature',s.seed,s.tick);
for(const[type,rate]of[['impact',COEF.natImpact],['volcano',COEF.natVolcano],['comet',COEF.natComet]]){
if(!R.chance(per(rate)))continue;
const sev=R.range(0.35,1),seen=p.natural||(p.natural={});
const first=!seen[type];
seen[type]=(seen[type]||0)+ 1;
if(type==='comet'){
p.water=r6(clamp(p.water + 0.04*sev,0,2));
p.nitrogen=r6(p.nitrogen + 0.015*sev);
}else if(type==='volcano'){
p.co2=r6(p.co2 + 0.07*sev);
p.heatBias=r3(clamp(p.heatBias - 4*sev,-COEF.heatBiasMax,COEF.heatBiasMax));
p.regions.forEach((g)=>{if(!g.ocean)g.nutrient=r6(clamp(g.nutrient + 0.06*sev,0,1));});
hit(s,p,(t,g)=>(g.ocean?0.05:0.25)*sev);
}else{
p.heatBias=r3(clamp(p.heatBias - 10*sev,-COEF.heatBiasMax,COEF.heatBiasMax));
p.rugged=r3(clamp((p.rugged||0)+ 0.03*sev,0,1));
p.regions.forEach((g)=>{if(!g.ocean){const lost=g.plantBiomass*0.5*sev;g.plantBiomass=r6(g.plantBiomass - lost);g.detritus=r6(clamp((g.detritus||0)+ lost*0.5,0,1));}});
hit(s,p,(t,g)=>sev*(g.kind==='deep'?0.05:g.ocean?0.15 + 0.25*t.size:0.3 + 0.55*t.size)*(1 - 0.35*(t.defense||0)));
}
addEvent(s,type,'p0',{natural:true,sev:r3(sev)},first||sev>0.9);
return type;
}
return null;
}
function hit(s,p,rateOf){
for(const L of s.lineages){
if(L.extinct)continue;
const t=traits(L.genome);
for(const g of p.regions){
const P=L.pops[g.id];
if(!P)continue;
const die=clamp(rateOf(t,g),0,0.95);
L.pops[g.id]=r3(P*(1 - die));
g.detritus=r6(clamp((g.detritus||0)+ P*die*COEF.corpse,0,1));
}
}
}
const kindOf=(g)=>g.kind||(g.ocean?'sea':'land');
const bandOf=(g)=>g.band||(g.id==='r0'?'p':g.id==='r2'?'e':'t');
const LAT0={p:0.8,t:0.47,e:0.15};
export const latOfBand=(g)=>LAT0[bandOf(g)]??0.47;
export function seasonCurve(o,g,y,lat=latOfBand(g)){
const tilt=clamp(o.tilt||0,0,90),e=clamp(o.ecc||0,0,0.6),k=COEF.seasonKind[kindOf(g)]??1,L=clamp(lat,0,1);
const s=Math.sin(2*Math.PI*y),dec=((tilt*Math.PI)/ 180)*s;
const c=-Math.tan((L*Math.PI)/ 2)*Math.tan(dec);
const day=c<=-1?1:c>=1?0:Math.acos(c)/ Math.PI;
const tiltT=clamp(tilt / COEF.seasonTilt,0,1.5)*(0.1 + 0.9*L**1.2)*s;
const u=y -(o.peri||0),th=2*Math.PI*u + 2*e*Math.sin(2*Math.PI*u);
const eccT=clamp(e / COEF.seasonEcc,0,1.5)*Math.cos(th);
const t=clamp((tiltT + eccT)*k,-1.5,1.5);
const low=Math.max(0,1 - L / 0.5),eq=clamp(1 - L / 0.15,0,1);
const tw=clamp(tilt / COEF.seasonTilt,0,1.2)*low*(eq*Math.cos(4*Math.PI*y)+(1 - eq)*s);
const wet=clamp(tw + 0.5*eccT*low,-1,1);
return{t,wet,day};
}
export function seasonStats(o,g,lat=latOfBand(g)){
const N=48;
let lo=Infinity,hi=-Infinity,wlo=Infinity,whi=-Infinity,cold=0,harsh=0,dry=0,polar=0;
for(let i=0;i<N;i++){
const c=seasonCurve(o,g,(i + 0.5)/ N,lat);
lo=Math.min(lo,c.t);hi=Math.max(hi,c.t);wlo=Math.min(wlo,c.wet);whi=Math.max(whi,c.wet);
if(c.t<-0.3)cold++;
harsh +=Math.max(0,-c.t);
if(c.wet<-0.3)dry++;
if(c.day>=1||c.day<=0)polar++;
}
return{amp:r3(clamp((hi - lo)/ 2,0,1)),winter:r3(cold / N),harsh:r3(harsh / N),wet:r3(clamp((whi - wlo)/ 2,0,1)),dry:r3(dry / N),polar:r3(polar / N)};
}
export function seasonAmp(p,g,lat){return seasonStats(p,g,lat).amp;}
const STATS=new Map();
function statsOf(p,g,lat){
const L=Math.round(clamp(lat,0,1)*1000)/ 1000,key=`${p.tilt||0}|${p.ecc||0}|${p.peri||0}|${kindOf(g)}|${L}`;
let st=STATS.get(key);
if(!st){if(STATS.size>4000)STATS.clear();st=seasonStats(p,g,L);STATS.set(key,st);}
return st;
}
export const regionLat=(g,geo)=>geo?.stat?.[g.id]?.lat??latOfBand(g);
export function orbitOf(key){
const r=makeRng('orbit',key);
const ecc=r.chance(COEF.eccRare)?r.range(0.12,COEF.eccMax):r.next()**4*0.05;
return{ecc:r3(ecc),peri:r3(r.next())};
}
export function tiltOf(key){
const r=makeRng('tilt0',key),u=r.next();
return r3(u<COEF.tiltFlat?r.range(0,1.5):u<1 - COEF.tiltBig?r.range(10,35):r.range(40,70));
}
export const coldOf=(g)=>clamp((COEF.winterWarm - g.temperature)/ COEF.winterSpan,0,1);
export const winterTemp=(g,amp)=>g.temperature - amp*COEF.winterDrop;
export function seasonMap(p,d=null){
const geo=d?d.geo:null,out={r:{},amp:{},S:{},wet:{}},warm=Math.max(0,p.heatBias||0)*COEF.winterKeep;
for(const g of p.regions){
const lat=regionLat(g,geo),st=statsOf(p,g,lat),k=kindOf(g);
const cold=clamp((COEF.winterWarm -(g.temperature - warm - st.harsh*COEF.winterDrop))/ COEF.winterSpan,0,1);
const W=r3(clamp(COEF.winterAmp*st.amp + COEF.winterLen*st.winter + COEF.winterHarsh*st.harsh,0,1)*cold);
const D=k==='sea'||k==='deep'?0:r3(clamp(st.dry*st.wet*COEF.dryK,0,1));
out.r[g.id]={amp:st.amp,W,D,S:r3(Math.min(1,W + D)),polar:st.polar,wet:st.wet,lat:r3(lat),shape:st};
out.amp[g.id]=st.amp;out.S[g.id]=out.r[g.id].S;out.wet[g.id]=st.wet;
}
return out;
}
export function planetSeason(p,area,sea=null){
let a=0,w=0;
for(const g of p.regions){const x=area?.[g.id]??0;a +=(sea?sea.r[g.id].amp:statsOf(p,g,latOfBand(g)).amp)*x;w +=x;}
return r3(w>0?a / w:0);
}
export function seasonKindOf(p,area,sea){
const sum=(land)=>{
const o={A:0,Wt:0,W:0,D:0,P:0,w:0};
for(const g of p.regions){
const k=kindOf(g),x=(land?k==='land'||k==='coast'||k==='rare':k==='sea')?area?.[g.id]??0:0,r=sea.r[g.id];
if(x<=0)continue;
o.A +=r.amp*x;o.Wt +=r.wet*x;o.W +=r.W*x;o.D +=r.D*x;o.P +=r.polar*x;o.w +=x;
}
for(const k of['A','Wt','W','D','P'])o[k]=o.w>0?o[k]/ o.w:0;
return o;
};
let o=sum(true);
if(o.w<0.02)o=sum(false);
const E=(p.ecc||0)/ COEF.seasonEcc,T=(p.tilt||0)/ COEF.seasonTilt;
if(o.A<0.06&&o.Wt<0.08)return 'none';
if(E>=T&&(E>=0.5||o.A>=0.15))return 'orbit';
if(o.P>=0.18)return 'polar';
if(o.D>1.5*o.W&&o.Wt>=0.15)return 'wetdry';
return o.A>=0.18?'four':'mild';
}
export function winterFx(g,t,reg,sea,refuge){
const fx={die:0,birth:1,out:0,to:null};
const way=t.winter,W=sea.W||0,D=sea.D||0,S=W + D,pol=sea.polar||0;
if(pol>0){fx.die=COEF.polarPhoto*pol*t.photo;fx.birth=1 + COEF.polarEye*pol*t.detect;}
if(way==='sleep')fx.birth*=1 - COEF.sleepBirth*(S + COEF.wayIdle)*(0.4 + 0.6*t.hibernate);
if(S<=0){if(way==='migrate')fx.die +=COEF.migrateCost*COEF.wayIdle;return fx;}
const weak=clamp((g.tempCenter - 0.5*g.tempWidth*(0.85 + 0.3*t.size)- winterTemp(reg,sea.amp||0))/ 20,0,1);
let die=(W>0?COEF.winterDeath*W*(0.35 + 0.65*weak)+ COEF.winterFood*W*(1 - t.meat)*(1 - 0.5*t.photo):0)+ COEF.dryFood*D*(1 - t.meat)*(1 - 0.5*t.photo);
if(way==='sleep')die*=1 - COEF.sleepSave*(0.4 + 0.6*t.hibernate);
else if(way==='migrate'){
const k=(0.4 + 0.6*t.roam)*t.move;
if(refuge&&refuge.S<S){const saved=((S - refuge.S)/ S)*k;die*=1 - COEF.migrateSave*saved;fx.out=COEF.migrateFlow*S*k;fx.to=refuge.id;}
die +=COEF.migrateCost*(S + COEF.wayIdle)*(1 - 0.4*t.move);
}
fx.die +=die;
return fx;
}
export const CRISIS={
sun:['cool','shelter','sense','water'],
asteroid:['sense','defend','fly','compute'],
core:['warmth','store','shelter','dive'],
hot:['cool','clean','water','grow'],
ice:['warmth','food','store','light'],
};
function crisisKind(p,r){
const up=Math.max(0,p.luminosity /(p.lum0||p.luminosity)- 1)/ COEF.starSwing;
const w={
sun:0.6 + 3*up,asteroid:1,core:0.4 +(3*Math.max(0,0.35 - p.internalHeat))/ 0.2 +(1 -(p.magnetic??0.5)),
hot:0.4 + 2*p.pollution + Math.max(0,p.temperature - 25)/ 15 + p.co2,ice:0.4 + Math.max(0,10 - p.temperature)/ 15 + Math.max(0,0.3 - p.co2)*3,
};
let x=r.next()*Object.values(w).reduce((a,b)=>a + b,0);
for(const[k,v]of Object.entries(w)){x -=v;if(x<=0)return k;}
return 'asteroid';
}
export const crisisProgress=(c,t)=>clamp(c.stage==='omen'?(t - c.start)/ Math.max(1,c.peakAt - c.start):(t - c.peakAt)/ Math.max(1,c.end - c.peakAt),0,1);
export function crisisStep(s,p,k,per,marks){
if(!formed(p)||p.shatter)return null;
let c=s.crisis;
if(!c){
if(p.crisisHeat)p.crisisHeat=Math.abs(p.crisisHeat)<0.05?0:r3(p.crisisHeat*(1 - per(0.002)));
if(p.sunBoost)p.sunBoost=p.sunBoost<0.001?0:r6(p.sunBoost*(1 - per(0.002)));
if(s.cycleCiv==null)return null;
if(!s.civs.some((o)=>o.state==='alive'))return null;
if(s.crisisCalm!=null){if(s.tick<s.crisisCalm)return null;delete s.crisisCalm;}
const since=s.tick - Math.max(s.cycleCiv,s.crisisLast??-Infinity),lum=Math.abs(p.luminosity /(p.lum0||p.luminosity)- 1 -(p.sunBoost||0))/ COEF.starSwing;
const h=COEF.crisisRate*clamp(since / COEF.crisisRamp,0.2,3)*(1 + 1.5*p.pollution)*(1 + 0.5*lum)*(1 + 2*Math.max(0,0.3 - p.internalHeat));
const r=makeRng('crisis',s.seed,s.cycle||0,s.tick);
if(!r.chance(per(h)))return null;
const kind=crisisKind(p,r),omen=Math.round(r.range(COEF.omenMin,COEF.omenMax)),peak=Math.round(r.range(COEF.peakMin,COEF.peakMax));
c=s.crisis={kind,stage:'omen',start:s.tick,peakAt:s.tick + omen,end:s.tick + omen + peak,defense:0};
addEvent(s,'crisis','p0',{kind,stage:'omen'},true);
}
const wait=!s.civs.some((o)=>o.state==='alive');
if(wait){c.start +=k;c.peakAt +=k;c.end +=k;}
if(c.stage==='omen'&&s.tick>=c.peakAt){c.stage='peak';addEvent(s,'crisis','p0',{kind:c.kind,stage:'peak'},true);}
const prog=crisisProgress(c,s.tick),sev=c.stage==='omen'?0.15*prog:0.15 + 0.85*prog;
p.sunBoost=c.kind==='sun'?r6(0.14*sev):p.sunBoost||0;
p.crisisHeat=c.kind==='hot'?r3(45*sev):c.kind==='ice'?r3(-45*sev):c.kind==='core'?r3(-12*sev):p.crisisHeat||0;
if(c.kind==='core'&&c.stage==='peak'&&!wait){const f=per(0.0008*sev);p.nitrogen=r6(p.nitrogen*(1 - f));p.water=r6(p.water*(1 - f));p.magnetic=r3(Math.max(0.02,(p.magnetic??0.5)*(1 - per(0.0003))));}
const fns=CRISIS[c.kind],mem=(s.memory||{})[c.kind]||{};
let score=0;
for(const civ of s.civs){
if(civ.state!=='alive')continue;
let v=0;
for(const x of civ.techs||[])if(fns.includes(x.fn))v +=Math.min(6,x.lv||1)/ 3 /(1 + COEF.crisisMemory*(mem[x.fn]||0));
score +=Math.min(4,v)*(0.6 + 0.4*clamp(Math.log10((civ.knowledge||0)+ 1)/ 3,0,1.5));
}
c.defense=r6(Math.min(1,c.defense + COEF.defendRate*score*k*(1 + COEF.wisdomDefend*(marks.wisdom||0)+ COEF.exploreDefend*(marks.explore||0))));
if(c.defense>=1){
const m=(s.memory||(s.memory={}))[c.kind]||(s.memory[c.kind]={});
for(const f of fns)if(s.civs.some((o)=>o.state==='alive'&&(o.techs||[]).some((x)=>x.fn===f)))m[f]=(m[f]||0)+ 1;
addEvent(s,'avert','p0',{kind:c.kind,stage:c.stage},true);
s.crisis=null;s.crisisLast=s.tick;s.averted=(s.averted||0)+ 1;
return null;
}
return s.tick>=c.end?'collapse':null;
}
export function crisisView(c,t){
if(!c)return null;
const prog=crisisProgress(c,t),v=c.stage==='omen'?0.15 + 0.45*prog:0.6 + 0.4*prog,pk=c.stage==='peak'?1:0;
const S={sun:{sun:v,heat:v*0.8,sky:v*0.6},asteroid:{rock:v,sky:v*0.3,quake:v*0.5*pk},core:{quake:v,air:v*0.8,sea:v*0.5},hot:{heat:v,sky:v*0.7,sea:v*0.6},ice:{cold:v,sky:v*0.5,sea:v*0.4}}[c.kind]||{};
const signs={sky:0,quake:0,sea:0,sun:0,air:0,cold:0,heat:0,rock:0};
for(const[k,x]of Object.entries(S))signs[k]=r3(x);
return{kind:c.kind,stage:c.stage,progress:r3(prog),signs,defense:r3(c.defense)};
}
export function arkOf(s,region){
const alive=s.lineages.filter((L)=>!L.extinct),r=makeRng('ark',s.seed,s.cycle||0),out=[];
const sc=alive.map((L)=>{
const t=traits(L.genome),tot=Object.values(L.pops).reduce((a,b)=>a + b,0),deep=(L.pops.r7||0)/ Math.max(1,tot),chemo=L.genome.respiration==='chemo';
const q=clamp(0.03 + 0.55*deep +(t.winter==='sleep'?0.25:0)+(t.size<0.35?0.2*(1 - t.size):0)+(t.photo>0.4&&t.size<0.4?0.15:0)+(chemo?0.15:0),0,0.9);
return{L,q,roll:r.next(),deep:deep>0.3||chemo};
});
for(const x of sc.filter((y)=>y.roll<y.q).sort((a,b)=>b.q - a.q||(a.L.id<b.L.id?-1:1)).slice(0,COEF.arkMax))out.push({id:x.L.id,how:x.deep?'deep':'hide'});
const near=NEIGHBORS[region]||[],w=(L)=>(L.pops[region]||0)+ 0.3*near.reduce((a,n)=>a +(L.pops[n]||0),0);
for(const L of alive.filter((L)=>!out.some((o)=>o.id===L.id)&&w(L)>1).sort((a,b)=>w(b)- w(a)||(a.id<b.id?-1:1)).slice(0,COEF.vaultMax))out.push({id:L.id,how:'vault'});
return out;
}
