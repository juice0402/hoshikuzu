import{makeRng,clamp}from '../core/rng.js';
import{SHAPE_KEYS}from '../art/creature.js';
import{COEF}from './params.js';
const r2=(v)=>Math.round(v*100)/ 100;
const num=(v)=>(typeof v==='number'?clamp(v,0,1):0.5);
const BIAS=new Map();
export function lifeBias(key,S=COEF.shape){
const ck=`${key}|${S.strong}|${S.soft}`;
if(BIAS.has(ck))return BIAS.get(ck);
const r=makeRng('life-bias19',key??'');
const order=SHAPE_KEYS.map((k)=>[k,r.next()]).sort((a,b)=>a[1]- b[1]).map((x)=>x[0]);
const strong=r.chance(0.5)?2:3,t={};
order.forEach((k,i)=>{
const dir=r.chance(0.5)?1:-1,amt=i<strong?r.range(S.strong[0],S.strong[1]):r.range(0,S.soft);
t[k]=r2(clamp(0.5 + dir*amt,0.02,0.98));
});
if(BIAS.size>200)BIAS.clear();
BIAS.set(ck,t);
return t;
}
export function shapeChild(dna,{root=false,mate=null,bias,r,boost=1,S=COEF.shape}){
const o={...dna};
for(const k of SHAPE_KEYS){
const b=bias?bias[k]:0.5;
let v;
if(root)v=b + r.range(-S.start,S.start);
else{
v=mate?(num(dna[k])+ num(mate[k]))/ 2:num(dna[k]);
v +=(b - v)*S.pull + r.range(-S.noise,S.noise)*boost;
if(r.chance(S.jump*boost))v=r.next();
}
o[k]=r2(clamp(v,0,1));
}
return o;
}
