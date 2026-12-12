export const GROUPS={atmos:['warm','cool','rain'],life:['nurture','mutate','spread'],civ:['wisdom','prosper','explore']};
export const GROUP_KEYS=Object.keys(GROUPS);
export const GROUP_OF=Object.fromEntries(Object.entries(GROUPS).flatMap(([g,ks])=>ks.map((k)=>[k,g])));
export function groupActs(v,g,era,has){
const alive=(v.lineages||[]).length>0;
if(g==='atmos')return GROUPS.atmos.filter(has);
if(g==='life')return era==='planet'||!alive?[]:GROUPS.life.filter(has);
if(g==='civ')return era==='civ'?GROUPS.civ.filter(has):era==='life'&&v.wise?['wisdom'].filter(has):[];
return[];
}
export function makeMenu(ms=7000,open=null){
let on=open,at=open?Infinity:-Infinity;
return{
toggle(g,now){on=on===g?null:g;at=now;},
touch(now){if(on)at=now;},
openNow(now){if(on&&now - at>ms)on=null;return on;},
set(g,now){on=g;at=g?now:-Infinity;},
};
}
export function windowButtons(v,{era,costs=v.costs||{},can,charge,open=null}){
const has=(k)=>costs[k]!=null,ok=(k)=>(can(k)?1:charge(k));
const groups=GROUP_KEYS.filter((g)=>groupActs(v,g,era,has).length);
if(open&&groups.includes(open)){
const out=[['close',0,1]];
groupActs(v,open,era,has).forEach((k,i)=>out.push([k,i + 1,ok(k)]));
return out;
}
return groups.map((g,i)=>[g,i,1]);
}
export const LIFT_AT=0.9;
export const syncMode=(mode,v)=>(mode==='window'&&(!v.planet||(v.planet.shatter&&v.planet.shatter.progress>=LIFT_AT))?'space':mode);
