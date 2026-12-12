import{makeRng}from '../core/rng.js';
import{hsl,mix}from './pixels.js';
export{MW,MH,RARE,lookMaps,rollRare}from '../sim/geo.js';
import{MW,MH,lookMaps,terraMaps,rollRare,latOf,colonySpot}from '../sim/geo.js';
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const wrapH=(h)=>((h%360)+ 360)%360;
const SCHEMES=[[180,32,200],[45,-40,20],[120,240,160],[150,210,-30],[-60,95,180],[205,150,100],[90,200,260]];
const SAT={rock:1,ice:0.72,mystic:1.3};
function makeColors(key,pv){
const r=makeRng('look-color',key),base=r.range(0,360)+(pv.hue||0),[ds,dr,da]=SCHEMES[r.int(0,SCHEMES.length - 1)];
const j=()=>r.range(-16,16);
const choice=SAT[pv.choice]?pv.choice:'rock',acc=SAT[pv.accent]?pv.accent:null;
const satK=acc?SAT[choice]*0.7 + SAT[acc]*0.3:SAT[choice];
const grass=wrapH(base),sea=wrapH(base + ds + j()),rockH=wrapH(base + dr + j()),air=wrapH(base + da + j()),glow=wrapH(base + r.range(140,220));
const rockS=r.range(10,26)*satK,rockL=r.range(34,48);
const pale=choice==='ice'?0.3:0;
const col=(h,s,l)=>mix(hsl(h,s,l),[214,222,236],pale);
return{
grass,sea,rockH,air,glow,satK,mystic:choice==='mystic'||acc==='mystic',
skyK:r.range(0.35,0.8),
soil:col(rockH,rockS + 8,rockL - 6),stone:col(rockH,rockS,rockL + 6),peak:col(rockH,rockS*0.5,72),sand:col(rockH + 25,34*satK,66),
glowCol:hsl(glow,88,64),capH:wrapH(glow + r.pick([-40,0,40,180])),
};
}
export function tintHue(c,hue,k){
const[r,g,b]=c.map((v)=>v / 255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx + mn)/ 2,d=mx - mn;
if(d<1e-4||k<=0)return c;
const s=d /(1 - Math.abs(2*l - 1));
let h=mx===r?((g - b)/ d)%6:mx===g?(b - r)/ d + 2:(r - g)/ d + 4;
h*=60;
const dh=((((hue - h)%360)+ 540)%360)- 180;
const o=hsl(h + dh*k,Math.min(100,s*100),l*100),lum=(q)=>0.3*q[0]+ 0.59*q[1]+ 0.11*q[2],f=Math.min(1.25,lum(c)/ Math.max(1,lum(o)));
return o.map((v)=>Math.min(255,Math.round(v*f)));
}
let lookKey='',lookMemo=null;
export function planetLook(pv,key){
const mk=`${key}|${pv.choice}|${pv.accent}|${(pv.spices||[]).join(',')}|${(pv.moons||[]).length}|${pv.hue||0}|${pv.terra?.v||0}|${pv.under?1:0}`;
if(mk===lookKey)return lookMemo;
const maps=terraMaps(key,pv.terra),rare=rollRare(key,pv);
lookMemo={key,mk,maps,colors:makeColors(key,pv),rare,spot:colonySpot({key,rare,terra:pv.terra,oceanFrac:pv.oceanFrac,under:pv.under}).i};
lookKey=mk;
return lookMemo;
}
export const rareShown=(look,pv)=>(pv.forming==null?look.rare:null);
export function regionsOf(pv){
const R={};
for(const g of pv.regions||[])R[g.id]=g;
const t=(id,d)=>R[id]?.temperature??pv.temperature + d,p=(id)=>R[id]?.plant??pv.plant??0;
return{tP:t('r0',-30),tT:t('r1',0),tE:t('r2',14),pP:p('r0'),pT:p('r1'),pE:p('r2')};
}
const band=(lat,e,t,p)=>(lat<0.45?e +(t - e)*(lat / 0.45):t +(p - t)*Math.min(1,(lat - 0.45)/ 0.45));
export function climateAt(look,pv,reg,i,above){
const M=look.maps,lat=latOf(Math.floor(i / MW)),near=above<0.12?(0.12 - above)/ 0.12:0;
const T=band(lat,reg.tE,reg.tT,reg.tP)+(M.temp[i]- 0.5)*10 - above*8;
const hum=cl(pv.humidity*0.85 +(M.hum[i]- 0.5)*0.55 + near*0.15);
const plant=cl(band(lat,reg.pE,reg.pT,reg.pP)*(0.55 + 0.9*hum));
return{lat,T,hum,plant,ero:M.ero[i],weird:M.weird[i]};
}
export const seaLevel=(look,pv)=>(pv.liquidCover<0.01?-1:look.maps.elevS[Math.min(MW*MH - 1,Math.floor(Math.min(0.97,pv.liquidCover)*MW*MH))]);
