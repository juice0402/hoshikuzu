import{latOfBand,crisisView}from '../../sim/nature.js';
const WINTER=['stay','sleep','migrate'],SOCIAL=['solo','pair','herd','colony'];
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const num=(x)=>(x==null||x===''||!Number.isFinite(Number(x))?null:Number(x));
const dbg={life:[],orbit:{}};
export function setLifeDebug(life,orbit={}){
dbg.life=String(life||'').split(',').filter(Boolean);
dbg.orbit={tilt:num(orbit.tilt),ecc:num(orbit.ecc),peri:num(orbit.peri),lat:num(orbit.lat)};
}
export function lifeOf(L,nNow=1){
const t=L.traits||{},g=L.genome||{};
let winter=WINTER.includes(t.winter)?t.winter:'stay';
let given=SOCIAL.includes(t.social);
let social=given?t.social:(t.meat??0)<0.3&&(g.cooperation??0)>0.35?'herd':'solo';
let group=Number.isFinite(t.group)?cl(Math.round(t.group),1,8):Math.max(1,nNow);
for(const k of dbg.life){
if(WINTER.includes(k))winter=k;
if(SOCIAL.includes(k)){social=k;given=true;if(!Number.isFinite(t.group))group=Math.max(group,k==='herd'||k==='colony'?4:1);}
}
const count=!given?group:social==='solo'?1:social==='pair'?2:group;
return{winter,social,group,count,given};
}
export function orbitOf(v,where){
const p=(v&&v.planet)||{},id=typeof where==='string'?where:where?.id;
const r=(p.regions||[]).find((x)=>x.id===id)||(typeof where==='object'&&where?where:{id});
const o=dbg.orbit;
const planet={tilt:o.tilt??(Number.isFinite(p.tilt)?p.tilt:0),ecc:o.ecc??(Number.isFinite(p.ecc)?p.ecc:0),peri:o.peri??(Number.isFinite(p.peri)?p.peri:0)};
const region={id:r.id,kind:r.kind,band:r.band,ocean:r.ocean};
const lat=cl(o.lat??(Number.isFinite(r.lat)?r.lat:latOfBand(region)));
return{planet,region,lat,key:`${planet.tilt}|${planet.ecc}|${planet.peri}|${region.id}|${region.kind}|${lat}`};
}
const cdbg={era:null,under:null,marks:[],acts:false,crisis:null,avert:false,moves:[],only:[]};
export function setContractDebug(o={}){
cdbg.era=['planet','life','civ'].includes(o.era)?o.era:null;
cdbg.under=o.under==null||o.under===''||o.under==='0'?null:o.under==='deep'?'deep':'shallow';
cdbg.marks=String(o.marks||'').split(',').filter(Boolean);
cdbg.acts=o.acts===true||o.acts==='1'||o.acts===1;
const k=['sun','asteroid','core','hot','ice'].includes(o.crisis)?o.crisis:null,st=o.stage==='peak'?'peak':'omen',cp=Math.max(0,Math.min(1,Number(o.cp??0.6)||0));
cdbg.crisis=k?crisisView({kind:k,stage:st,start:0,peakAt:100,end:200,defense:0},st==='omen'?cp*100:100 + cp*100):null;
cdbg.avert=o.avert===true||o.avert==='1'||o.avert===1;
cdbg.only=String(o.only||'').split(',').filter(Boolean);
cdbg.moves=String(o.moves||'').split(',').filter(Boolean);
}
export const movesDebug=()=>cdbg.moves;
export const onlyDebug=()=>cdbg.only;
export const NEW_ACTS={nurture:30,spread:30,wisdom:40,prosper:40,explore:45};
export const costsOf=(v)=>(cdbg.acts?{...NEW_ACTS,...(v?.costs||{})}:v?.costs||{});
export function eraOf(v){
if(cdbg.era)return cdbg.era;
if(['planet','life','civ'].includes(v?.era))return v.era;
return(v?.civs||[]).some((c)=>c.state==='alive')?'civ':(v?.lineages||[]).length?'life':'planet';
}
export function marksOf(v){
const m=Array.isArray(v?.marks)?v.marks.filter((x)=>x&&x.act&&(x.until??Infinity)>(v.tick??0)):[];
return cdbg.marks.length?[...m,...cdbg.marks.map((act)=>({act,tick:(v?.tick??0)- 5,until:(v?.tick??0)+ 60,power:0.8}))]:m;
}
export const fatigueOf=(v,act)=>cl(Number(v?.fatigue?.[act])||0);
export const causeOf=(ev)=>(ev&&ev.cause&&ev.cause.act?ev.cause:null);
const ON_LAND=Object.freeze({under:false});
export function colonyOf(v){
if(cdbg.under)return{under:cdbg.under};
const p=v?.planet;
if(p?.under){const r=p.colony?.region;return{under:r==='r7'?'deep':'shallow',region:r||'r3'};}
return ON_LAND;
}
export const crisisOf=(v)=>(cdbg.crisis?cdbg.crisis:v?.crisis&&v.planet&&!v.planet.shatter?v.crisis:null);
export const avertDebug=()=>cdbg.avert;
export const wreckOf=(v)=>v?.wreck||null;
export const cycleOf=(v)=>Math.max(0,Number(v?.cycle??v?.planet?.cycle)||0);
export const shatterOf=(v)=>v?.planet?.shatter||null;
export const debugContract=cdbg;
export function nocturnal(L){
const d=L.dna||{},t=L.traits||{};
return(t.detect??0)>=0.78||(d.eyeDev??0)>=0.85||d.bodyPlan==='crystal'||d.bodyPlan==='bat'||(t.lamp??0)>=0.3;
}
