import{clamp,makeRng,rngHead}from '../core/rng.js';
import{COEF,NEIGHBORS}from './params.js';
import{addEvent}from './events.js';
import{tryInvent,fuseTech,techEffects,techGuard,techLevelOf,hasFn}from './tech.js';
export const ENERGY=['fire','electric','bio','crystal','geo','sun'];
const DIRTY={fire:1.4,electric:1,bio:0.2,crystal:0.3,geo:0.5,sun:0.1};
const pickW=(r,w)=>{const ks=Object.keys(w).filter((k)=>w[k]>0);let x=r.next()*ks.reduce((a,k)=>a + w[k],0);for(const k of ks){x -=w[k];if(x<=0)return k;}return ks[0];};
const LIDS=new WeakMap();
function lineageIndex(list){
let e=LIDS.get(list);
if(!e||e.n>list.length){e={n:0,m:new Map()};LIDS.set(list,e);}
for(;e.n<list.length;e.n++){const l=list[e.n];if(!e.m.has(l.id))e.m.set(l.id,l);}
return e.m;
}
const homeOf=(L)=>{let a=null;for(const r in L.pops){if(a===null)a=r||'r1';else if((L.pops[r]||0)>(L.pops[a]||0))a=r;}return a??'r1';};
const TM=new WeakMap(),NONE=Object.freeze([]);
const sameList=(m,a)=>!!m&&m.a===a&&m.n===a.length&&m.last===a[a.length - 1];
function memoOf(c){let m=TM.get(c);if(!m)TM.set(c,(m={e:null,s:null}));return m;}
function effOf(c){const m=memoOf(c),a=c.techs||NONE;if(!sameList(m.e,a))m.e={a,n:a.length,last:a[a.length - 1],v:techEffects(c)};return m.e.v;}
function sumsOf(c){
const m=memoOf(c),a=c.techs;
if(!sameList(m.s,a)){let lv=0,dsum=0;for(const x of a){lv=Math.max(lv,x.lv);dsum=dsum +(DIRTY[x.en]??0.3);}m.s={a,n:a.length,last:a[a.length - 1],lv,dsum};}
return m.s;
}
export function updateCivs(s,d,ctx,k=1){
const p=s.planet,M=ctx.marks||{},wi=M.wisdom||0,pr=M.prosper||0,ex=M.explore||0;
const rest=new Set();for(const c of s.civs)if(c.state==='alive'||s.tick -(c.ended??-1e9)<COEF.civRest)rest.add(c.lineageId);
let live0=0;for(const c of s.civs)if(c.state==='alive')live0++;
let wise=0;const hold=s.wise?COEF.wiseHold:1;
for(const L of ctx.alive){
const t=ctx.traits.get(L.id),pop=Math.min(ctx.total.get(L.id),ctx.lo?.get(L.id)??Infinity);
const has=rest.has(L.id);
let sw;const swarm=()=>sw??(sw=L.genome.cooperation*(1 + COEF.herdCiv*(t.herd??0)*(1 + 0.5*(t.builder??0)))*clamp(Math.log10(pop + 1)/ 4,0,1));
if(!wise&&(t.sapience>=COEF.wiseSap*hold||swarm()>=COEF.civSwarm*COEF.wiseSwarm*hold))wise=1;
const ready=!has&&t.manipulation>=(t.sapience>=COEF.civSapience?0.25:0.12)&&(t.sapience>=COEF.civSapience||swarm()>=COEF.civSwarm)&&pop>=COEF.civPopulation*(1 - COEF.prosperSeed*pr);
if(ready)s.civProgress[L.id]=(s.civProgress[L.id]||0)+ k*(1 + pr);else delete s.civProgress[L.id];
if(s.civProgress[L.id]>=COEF.civTicks){
if(live0>=COEF.civFoundMax)s.civProgress[L.id]=COEF.civTicks;
else{delete s.civProgress[L.id];foundCiv(s,L,t,d);live0++;}
}
}
s.wise=wise;
let aliveN=0;for(const c of s.civs)if(c.state==='alive')aliveN++;
const LID=lineageIndex(s.lineages);
const RG=new Map();for(const x of p.regions)if(!RG.has(x.id))RG.set(x.id,x);
const stepRng=rngHead('civ-step',s.seed,s.tick);
for(const c of s.civs){
if(c.state==='ruin'){c.ruin=Math.round(clamp(c.ruin + 0.002*k,0,1)*1000)/ 1000;continue;}
const L=LID.get(c.lineageId);
const pop=L&&!L.extinct?ctx.total.get(L.id)||0:0,popHi=Math.max(pop,L&&!L.extinct?ctx.hi?.get(L.id)??0:0);
const eff=effOf(c),hs=eff.keep;
c.low=popHi<40*(1 - 0.4*Math.min(1,(hs)/ 4))?(c.low||0)+ k:0;
if(!L||L.extinct){
const heir=heirOf(s,c,ctx);
if(heir){const from=c.lineageId;c.lineageId=heir.L.id;c.low=0;c.dormant=null;addEvent(s,'inherit',c.id,{from,to:heir.L.id,kin:heir.kin,watch:shownTown(s,c)},false);continue;}
}
if(c.dormant!=null){
const allPop=L&&!L.extinct?Object.values(L.pops).reduce((a,x)=>a + x,0):0;
if(!L||L.extinct||allPop<3||s.tick - c.dormant>COEF.dormantMax||aliveN>COEF.civMax){aliveN--;freeTame(s,c);c.state='ruin';c.ended=s.tick;c.dormant=null;addEvent(s,'ruin',c.id,{lineage:c.lineageId,tech:c.techLevel,watch:shownTown(s,c)},true);continue;}
c.wake=popHi>=COEF.revivePop?(c.wake||0)+ k:0;
if(c.wake>=COEF.reviveHold){c.dormant=null;c.wake=0;c.low=0;addEvent(s,'revive',c.id,{watch:shownTown(s,c)},false);}
else{c.buildings=1;continue;}
}
if(c.low>=COEF.civFade||!L||L.extinct){
const fate=L&&!L.extinct?civFate(s,c,L,ctx,aliveN<COEF.civMax):null;
if(fate){c.low=0;continue;}
aliveN--;freeTame(s,c);c.state='ruin';c.ended=s.tick;
addEvent(s,'ruin',c.id,{lineage:c.lineageId,tech:c.techLevel,watch:shownTown(s,c)},true);
continue;
}
const g=L.genome,t=ctx.traits.get(L.id),top=homeOf(L),want=!c.home||top===c.home||(L.pops[top]||0)>(L.pops[c.home]||0)*COEF.civMoveGap?top:c.home;
if(want===c.home||!c.home)c.moveAt=null;else if(c.moveAt==null)c.moveAt=s.tick;
const home=c.home&&want!==c.home&&s.tick - c.moveAt<COEF.civMoveHold?c.home:want;
if(home!==c.home)c.moveAt=null;
if(c.home&&home!==c.home){
const far=(RG.get(home)?.band!==RG.get(c.home)?.band)||(RG.get(home)?.ocean!==RG.get(c.home)?.ocean);
if(far)c.knowledge*=0.9;
c.moves=(c.moves||0)+ 1;
freeTame(s,c);
addEvent(s,'migrate',c.id,{from:c.home,to:home},!s.history.some((e)=>e.type==='migrate'));
}
c.home=home;
const hg=RG.get(c.home);
if(hg){
const want=climOf(hg,ctx.wet?ctx.wet(hg):0.5,c.clim);
if(c.clim==null)c.clim=want;
else if(want!==c.clim){c.climAt=c.climAt??s.tick;if(s.tick - c.climAt>=COEF.climHold){const from=c.clim;c.clim=want;c.climAt=null;addEvent(s,'restyle',c.id,{from,to:want,watch:shownTown(s,c)},false);}}
else c.climAt=null;
}
if(!c.techs)c.techs=[];if(!c.energies)c.energies=[c.energy];
c.knowledge +=(pop / 1000)*(0.4 + g.brainPotential)*0.06*(1 + g.cooperation)*(c.means==='swarm'?1.3:1)*(1 + eff.knowledge)*(1 + COEF.wisdomKnow*wi)*k;
const r=stepRng(c.id),rate=0.012*(0.5 + g.brainPotential)*clamp(pop / 300,0.3,2)*(1 + eff.knowledge)*(1 + COEF.wisdomInvent*wi)*(1 + COEF.exploreInvent*ex);
const tries=k===1?(r.chance(rate)?1:0):Math.min(4,Math.floor(rate*k + r.next()));
const ctx2={pop,manip:t.manipulation,buoyant:t.buoyancy>0.4,water:c.habitat==='water'||t.aquatic>0.5,hunted:((ctx.hunted instanceof Map?ctx.hunted.get(L.id):ctx.hunted?.[L.id])||0)>1,want:ctx.want,wantW:ctx.wantW,explore:ex};
for(let i=0;i<tries;i++){
const x=tryInvent(s,c,L,ctx2);
if(!x)continue;
c.techs.push(x);
const best=Math.max(0,...s.civs.filter((o)=>o!==c).map((o)=>techLevelOf(o)),s.techMax||0);
addEvent(s,'invent',c.id,{fn:x.fn,mat:x.mat,en:x.en,lv:x.lv},!s.history.some((e)=>e.type==='invent')||(x.lv>best&&x.lv>=4));
s.techMax=Math.max(s.techMax||0,x.lv);
}
if(c.low>0&&c.techs.length&&r.chance(Math.min(1,0.03*k))){const lost=c.techs.splice(r.int(0,c.techs.length - 1),1)[0];(c.lost||(c.lost=[])).push(lost);}
if(c.techs.length>COEF.maxTechs)(c.lost||(c.lost=[])).push(...c.techs.splice(0,c.techs.length - COEF.maxTechs));
if(c.lost&&c.lost.length>COEF.maxTechs)c.lost.splice(0,c.lost.length - COEF.maxTechs);
const{lv,dsum}=sumsOf(c);
if(lv>c.techLevel){c.techLevel=lv;addEvent(s,'tech',c.id,{level:lv,energy:c.energy},false);}
c.techLevel=lv;
c.buildings=clamp(Math.floor(pop /(120*(1 - COEF.prosperBuild*pr))),1,16);
const fly=(d.gravity<0.8&&p.floatMineral>0.3&&(t.buoyancy>0.4||eff.fly||lv>=3))||(c.home==='r8'&&p.rare==='floatRocks'&&lv>=1)||(eff.fly&&p.floatMineral>0.15);
if(fly&&!c.floatTech)addEvent(s,'float',c.id,{},true);
c.floatTech=fly;
const dirty=c.techs.length?dsum / c.techs.length:DIRTY[c.energy]??1;
const emit=COEF.pollutionRate*Math.min(6,lv)*(pop / 1000)*dirty*k;
p.pollution +=emit;
if(eff.clean)p.pollution*=(1 - eff.clean)**k;
const sm=emit*dirty*(1 - Math.min(0.8,(eff.clean||0)*COEF.cleanSmoke));
if(sm>0)p.smoke=Math.round(((p.smoke||0)+ COEF.smokeUp*sm)*1e6)/ 1e6;
s.civBoost=s.civBoost||{};s.civBoost[L.id]=eff.births + COEF.prosperBirth*pr;
if(r.chance(Math.min(1,0.0015*k*(1 + eff.rediscover)*(1 + COEF.exploreRuin*ex)))){
const near=s.civs.filter((o)=>o.state==='ruin'&&(o.home===c.home||(NEIGHBORS[c.home]||[]).includes(o.home))&&[...(o.techs||[]),...(o.lost||[])].length);
if(near.length){
const o=r.pick(near),pool=[...(o.techs||[]),...(o.lost||[])].filter((x)=>!c.techs.some((y)=>y.sig===x.sig));
if(pool.length){const x=r.pick(pool);c.techs.push({...x,id:`${c.id}.${(c.nextTech=(c.nextTech||0)+ 1)}`,got:o.id,t:s.tick});addEvent(s,'rediscover',c.id,{from:o.id,fn:x.fn,lv:x.lv},!s.history.some((e)=>e.type==='rediscover'));}
}
}
if(s.oldRuins?.length&&r.chance(Math.min(1,0.0008*k*(1 + eff.rediscover)*(1 + COEF.exploreRuin*ex)))){
const o=r.pick(s.oldRuins),pool=(o.techs||[]).filter((x)=>!c.techs.some((y)=>y.sig===x.sig));
if(pool.length){
const x=r.pick(pool);
c.techs.push({...x,id:`${c.id}.${(c.nextTech=(c.nextTech||0)+ 1)}`,got:`old${o.cycle}`,t:s.tick});
c.knowledge +=(o.knowledge||0)*0.05;
addEvent(s,'rediscover',c.id,{old:o.cycle,fn:x.fn,lv:x.lv},!s.history.some((e)=>e.type==='rediscover'&&e.tags?.old===o.cycle));
}
}
const hr=RG.get(c.home);
if(hr)hr.scar=Math.round(clamp((hr.scar||0)+ 0.0002*k*Math.min(6,lv + 1)*Math.min(2,pop / 500),0,1)*1e5)/ 1e5;
const lr=landOf(c,L,RG);
if(lr){
const sz=0.5*Math.min(2,pop / 500)*k,up=(key,w)=>{if(w>0)lr[key]=Math.round(clamp((lr[key]||0)+ COEF.landUp*sz*w*(1 -(lr[key]||0)),0,1)*1e6)/ 1e6;};
up('field',hasFn(c,'grow')?1:hasFn(c,'food')?0.6:0);
up('pond',hasFn(c,'water')?0.7:0);
up('road',hasFn(c,'carry')||hasFn(c,'move')?0.6:0);
up('cut',lr.plantBiomass>0.05&&(c.material==='wood'||c.energy==='fire'||(c.energies||[]).includes('fire'))?0.8:0);
if(sm>0){
const so=(g,w)=>{if(g&&!g.ocean)g.soot=Math.round(clamp((g.soot||0)+ COEF.sootUp*sm*w*(1 -(g.soot||0)),0,1)*1e6)/ 1e6;};
so(lr,1);for(const id of NEIGHBORS[lr.id]||[])so(RG.get(id),0.5);
}
if(hasFn(c,'grow')||hasFn(c,'food'))tameOf(s,c,ctx,LID,lr.id);else if(c.tame)freeTame(s,c);
if(c.tame)(s.tameB||(s.tameB={}))[c.tame]=c.tameAt;
}
}
const alive=s.civs.filter((c)=>c.state==='alive'&&c.home);
s.civMet=s.civMet||{};
const tradeRng=rngHead('civ-trade',s.seed,s.tick),meetRng=rngHead('civ-meet',s.seed,s.tick);
const NBC=new Map(),nb=(id)=>{let v=NBC.get(id);if(!v)NBC.set(id,(v=id==='r8'?p.rareNb||[]:[...(NEIGHBORS[id]||[]),...(p.rareNb?.includes(id)?['r8']:[])]));return v;};
for(let i=0;i<alive.length;i++)for(let j=i + 1;j<alive.length;j++){
const a=alive[i],b=alive[j];
if(a.home!==b.home){
if(!nb(a.home).includes(b.home)||a.techLevel<1||b.techLevel<1)continue;
const La=LID.get(a.lineageId),Lb=LID.get(b.lineageId);
if(!La||!Lb||(La.genome.meat>0.5&&Lb.genome.meat>0.5))continue;
const key=`${a.id}-${b.id}:trade`;
if(!s.civMet[key]){s.civMet[key]=s.tick;addEvent(s,'trade',a.id,{other:b.id},!s.history.some((e)=>e.type==='trade'));}
const[hi,lo]=a.knowledge>=b.knowledge?[a,b]:[b,a];
lo.knowledge +=(hi.knowledge - lo.knowledge)*COEF.civTrade*k*(1 + COEF.exploreMeet*ex);
for(const[x,y]of[[a,b],[b,a]]){const m=x.imports||(x.imports=[]);if(y.material!==x.material&&!m.includes(y.material))m.push(y.material);}
const tr=tradeRng(key);
shareTech(tr,hi,lo,0.002*k*(1 + COEF.exploreMeet*ex));
if(tr.chance(Math.min(1,0.0005*k))){const f=fuseTech(s,hi,lo);if(f){hi.techs.push(f);addEvent(s,'fuseTech',hi.id,{fn:f.fn,lv:f.lv},!s.history.some((e)=>e.type==='fuseTech'));}}
continue;
}
const key=`${a.id}-${b.id}`,La=LID.get(a.lineageId),Lb=LID.get(b.lineageId);
if(!La||!Lb)continue;
const r=meetRng(key);
if(!s.civMet[key]){s.civMet[key]=s.tick;addEvent(s,'contact',a.id,{other:b.id},!s.history.some((e)=>e.type==='contact'));}
const[hi,lo]=a.knowledge>=b.knowledge?[a,b]:[b,a];
lo.knowledge +=(hi.knowledge - lo.knowledge)*COEF.civShare*k*(1 + COEF.exploreMeet*ex);
if(hi.energy!==lo.energy&&r.chance(Math.min(1,0.002*k))){lo.energy=hi.energy;addEvent(s,'adopt',lo.id,{energy:hi.energy,from:hi.id},false);}
for(const x of hi.energies||[])if(!(lo.energies||(lo.energies=[])).includes(x)&&r.chance(Math.min(1,0.002*k)))lo.energies.push(x);
shareTech(r,hi,lo,0.004*k*(1 + COEF.exploreMeet*ex));
const fierce=La.genome.meat>0.5&&Lb.genome.meat>0.5,tight=(RG.get(a.home)?.plantBiomass??1)<0.2;
if(fierce||(tight&&Math.max(La.genome.meat,Lb.genome.meat)>0.35)){
for(let w=0;w<2;w++){const L=w?Lb:La,c=w?b:a;L.pops[a.home]=Math.round((L.pops[a.home]||0)*(1 -(c===lo?0.006:0.003)*(1 - techGuard(c))*k)*1000)/ 1000;}
if(!s.civMet[`${key}:war`]){s.civMet[`${key}:war`]=s.tick;addEvent(s,'war',a.id,{other:b.id},true);}
}else if(La.genome.symbiosis>0.5&&Lb.genome.symbiosis>0.5&&!a.blend&&!b.blend){
a.blend=b.cultureSeed;b.blend=a.cultureSeed;
addEvent(s,'merge',a.id,{other:b.id},true);
for(const[x,y]of[[a,b],[b,a]]){const f=fuseTech(s,x,y);if(f){(x.techs||(x.techs=[])).push(f);addEvent(s,'fuseTech',x.id,{fn:f.fn,lv:f.lv},!s.history.some((e)=>e.type==='fuseTech'));}}
}
}
}
function shareTech(r,hi,lo,chance){
if(!hi.techs?.length||!r.chance(Math.min(1,chance)))return;
const x=r.pick(hi.techs);
if(!(lo.techs||(lo.techs=[])).some((t)=>t.sig===x.sig))lo.techs.push({...x,id:`${lo.id}.${(lo.nextTech=(lo.nextTech||0)+ 1)}`,got:hi.id});
}
export function compactRuins(s){
if(s.civMet&&s.tick%600===0){const ids=new Set(s.civs.map((c)=>c.id));for(const k of Object.keys(s.civMet)){const[a,b]=k.split(':')[0].split('-');if(!ids.has(a)||!ids.has(b))delete s.civMet[k];}}
for(const c of s.civs)if(c.state==='ruin'&&c.techs&&(c.techs.length +(c.lost?.length||0))>COEF.ruinTechs){const all=[...c.techs,...(c.lost||[])].sort((a,b)=>b.lv - a.lv);c.techs=all.slice(0,COEF.ruinTechs);c.lost=[];}
const ruins=s.civs.filter((c)=>c.state==='ruin');
if(ruins.length<=COEF.maxRuins)return;
const drop=new Set(ruins.slice(0,ruins.length - COEF.maxRuins).map((c)=>c.id));
for(const c of s.civs)if(drop.has(c.id)){s.legacy=(s.legacy||0)+ c.knowledge*0.2*(1 - c.ruin);s.knowTop=Math.max(s.knowTop||0,c.knowledge||0);}
s.civs=s.civs.filter((c)=>!drop.has(c.id));
}
function foundCiv(s,L,t,d){
const p=s.planet,n=s.nextCiv++,g=L.genome,r=makeRng('civ',s.seed,n);
const hands=(g.dna.armDev??0)>=0.25,plants=p.regions.reduce((a,x)=>a + x.plantBiomass,0)/ p.regions.length;
const has=(m)=>p.choice===m||p.accent===m;
const means=t.sapience<COEF.civSapience?'swarm':hands?'arms':(g.dna.tentacleDev??0)*0.8>=0.25?'tentacle':'symbiosis';
const home=homeOf(L),hk=p.regions.find((x)=>x.id===home)?.kind||'land',rare=home==='r8'?p.rare:null;
const material=pickW(r,{stone:1 +(has('rock')?1:0),shell:t.aquatic*2.5 +(hk==='coast'?0.6:0),fungus:g.symbiosis*2 + plants*1.2 +(means==='symbiosis'?1:0)+(rare==='mushroomValley'?4:0),crystal:p.floatMineral*3 +(has('mystic')?1:0)+(rare==='crystalForest'?4:0)});
let energy=pickW(r,{
fire:d.o2ratio>0.12?1 + plants:0.05,electric:(has('rock')?1:0.3)*t.manipulation,bio:g.symbiosis*1.5 + plants*0.5,
crystal:p.floatMineral*2.5 +(rare==='crystalForest'?3:0)+(rare==='glowLake'?1.5:0),geo:p.internalHeat*1.5 +(p.rugged||0)+(hk==='deep'?2:0),sun:d.light*0.6 + g.photo*1.5 +(rare==='glowLake'?1:0),
});
if(rare==='mushroomValley')energy=r.chance(0.6)?'bio':energy;
const top=s.civs.reduce((a,c)=>Math.max(a,c.knowledge||0),s.knowTop||0);
s.knowTop=top;
const legacy=Math.min(top,(s.legacy||0)*0.5 + s.civs.filter((c)=>c.state==='ruin').reduce((a,c)=>a + c.knowledge*0.2*(1 - c.ruin),0));
const c={
id:`C${n}`,lineageId:L.id,born:s.tick,ended:null,cultureSeed:`${s.seed}-C${n}`,
material,hands,means,energy,
habitat:hk==='sea'||hk==='deep'||(hk==='coast'&&t.aquatic>0.6&&(t.legs??0)<0.25)?'water':t.buoyancy>0.5||rare==='floatRocks'?'sky':(t.legs??1)<0.2&&t.aquatic<0.6?'burrow':t.aquatic>0.6&&(t.legs??0)<0.2?'water':'land',
nomad:t.mobility>0.7&&g.builder<0.35&&r.chance(0.6),
floatTech:false,knowledge:legacy,techLevel:0,buildings:1,state:'alive',ruin:0,home,techs:[],energies:[energy],
};
if(s.lore){c.lore=s.lore;c.knowledge +=COEF.loreKnow*s.lore;s.lore=0;}
s.civs.push(c);
addEvent(s,'civ',c.id,{lineage:L.id,material,means:c.means,energy,nomad:c.nomad},true);
}
export function climOf(g,wet,prev=null){
const T=g.temperature,gap=COEF.climGap;
if(T>COEF.climHot +(prev==='hot'?-gap:gap))return 'hot';
if(T<COEF.climCold +(prev==='cold'?gap:-gap))return 'cold';
if(wet>COEF.climWet +(prev==='wet'?-0.05:0.05))return 'wet';
if(!g.ocean&&wet<COEF.climDry +(prev==='dry'?0.05:-0.05))return 'dry';
return 'mild';
}
const COASTS=['r5','r4','r6'];
function landOf(c,L,RG){
const h=RG.get(c.home);
if(!h)return null;
if(!h.ocean)return h;
if(h.kind==='deep'||c.home==='r7')return null;
let best=null,bp=-1;
for(const id of COASTS){const g=RG.get(id),v=L?L.pops[id]||0:0;if(g&&v>bp){best=g;bp=v;}}
return best;
}
function tameOf(s,c,ctx,LID,at){
const T=c.tame&&LID.get(c.tame);
if(T&&!T.extinct&&c.tameAt===at&&(T.pops[at]||0)>=COEF.tamePop*0.5)return;
if(c.tame)freeTame(s,c);
let best=null,bp=0;
for(const o of ctx.alive){
if(o.id===c.lineageId||o.extinct)continue;
const t=ctx.traits.get(o.id),op=o.pops[at]||0,plan=o.genome.dna.bodyPlan;
if(!t||op<COEF.tamePop||t.meat>0.35||t.size<0.15||t.size>0.85||t.aquatic>0.6||plan==='plantoid'||plan==='crystal')continue;
if(op>bp||(op===bp&&best&&o.id<best.id)){best=o;bp=op;}
}
const prev=c.tame||null;c.tame=best?best.id:null;c.tameAt=best?at:null;
if(best&&best.id!==prev)addEvent(s,'tame',best.id,{civ:c.id,watch:shownTown(s,c)},!s.history.some((e)=>e.type==='tame'));
}
function freeTame(s,c){
if(!c.tame||!c.tameAt){c.tame=null;c.tameAt=null;return;}
(s.noraQ||(s.noraQ=[])).push({lid:c.tame,home:c.tameAt,civ:c.id});
c.tame=null;c.tameAt=null;
}
function civFate(s,c,L,ctx,room=true){
const p=s.planet,t=ctx.traits.get(L.id)||{},pops=L.pops;
let best=null;for(const r in pops)if(r!==c.home&&(pops[r]||0)>=COEF.civMovePop&&pops[r]>2*(pops[c.home]||0)&&(!best||pops[r]>pops[best]))best=r;
if(best){
const from=c.home,a=p.regions.find((x)=>x.id===from),b=p.regions.find((x)=>x.id===best);
if(a&&b&&(a.band!==b.band||a.ocean!==b.ocean))c.knowledge*=0.9;
freeTame(s,c);c.home=best;c.moves=(c.moves||0)+ 1;
addEvent(s,'migrate',c.id,{from,to:best,fate:'move',watch:shownTown(s,c)},!s.history.some((e)=>e.type==='migrate'));
return 'move';
}
const hg=p.regions.find((x)=>x.id===c.home),tc=L.genome.tempCenter??15,tw=L.genome.tempWidth??20;
if(hg&&!hg.ocean&&c.habitat!=='burrow'&&c.habitat!=='water'&&c.habitat!=='sky'&&Math.abs(hg.temperature - tc)>tw*0.45&&Math.max(t.legs||0,t.manipulation||0)>0.3){
const from=c.habitat||'land';c.habitat='burrow';
addEvent(s,'dig',c.id,{from,hot:hg.temperature>tc,watch:shownTown(s,c)},false);
return 'dig';
}
const all=Object.values(pops).reduce((a,x)=>a + x,0);
if(room&&all>=COEF.dormantPop){const w=shownTown(s,c);c.dormant=s.tick;c.wake=0;c.buildings=1;addEvent(s,'dormant',c.id,{watch:w},false);return 'dormant';}
return null;
}
function heirOf(s,c,ctx){
const gone=s.lineages.find((x)=>x.id===c.lineageId),kin=new Set([c.lineageId,gone?.parentId,gone?.mergedInto].filter(Boolean));
const busy=new Set(s.civs.filter((o)=>o!==c&&o.state==='alive').map((o)=>o.lineageId));
let best=null,bw=0,bf=1;
for(const L of ctx.alive){
if(L.extinct)continue;
const t=ctx.traits.get(L.id);if(!t)continue;
const here=L.pops[c.home]||0,family=L.id===gone?.mergedInto?4:kin.has(L.parentId)||kin.has(L.id)?2:1;
if(here<10||(family===1&&t.manipulation<0.12&&t.sapience<0.3))continue;
const w=here*family*(busy.has(L.id)?0.5:1);
if(w>bw){best=L;bw=w;bf=family;}
}
return best&&{L:best,kin:bf>1};
}
export function shownTown(s,c){
if(c.state==='ruin')return s.civs.filter((o)=>o.state==='ruin').at(-1)===c;
const alive=s.civs.filter((o)=>o.state==='alive').sort((a,b)=>(b.buildings||0)-(a.buildings||0)||(a.id<b.id?-1:1));
return alive.slice(0,3).includes(c);
}
