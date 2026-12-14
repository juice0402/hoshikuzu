import{dither}from '../planet.js';
import{K}from './terrain.js';
let XT=null;
function xTables(W){
if(XT&&XT.W===W)return XT;
const f=(k,fn)=>Float64Array.from({length:W},(_,x)=>fn(x*k));
XT={W,s04:f(0.04,Math.sin),c04:f(0.04,Math.cos),s42:f(0.42,Math.sin),c42:f(0.42,Math.cos)};
return XT;
}
export function drawWater(b,g,cam,L,model,sun,t,info){
const W=b.W,GW=g.W,HZ=g.HZ,d=b.d,wc=model.water.col,glow=model.water.glow,gc=model.water.glowCol||[90,255,220];
const base=wc.map((c,j)=>c*(L.amb[j]+ L.key[j]*0.62));
const sx=sun.x==null||sun.elev<-0.05?null:sun.x*W,sun2=L.key[0]>0.08&&(info.sunVis??1)>0.05;
const sm=g.smask,T=xTables(W),s04=T.s04,c04=T.c04,s42=T.s42,c42=T.c42;
let ly=-1,lz=NaN,xo=0,amp=0,sA=0,cA=0,ry=0,fres=0,sR=0,cR=0,sw=0,s15=0;
for(let n=0;n<g.water.length;n++){
const gi=g.water[n];
if(sm&&sm[gi]===K.ICE)continue;
const y=(gi / GW)|0,z=g.z[gi];
if(y!==ly||z!==lz){
ly=y;lz=z;xo=-cam.M + cam.shift(0.35 + 0.65*z);
const A=y*0.9 + t*1.5,R=(y>>1)*2.3 + t*(1.2 + z)+ Math.sin(y*0.37)*3;
amp=0.5 + z*1.6;sA=Math.sin(A);cA=Math.cos(A);sR=Math.sin(R);cR=Math.cos(R);
ry=Math.max(0,Math.min(HZ - 1,Math.round(HZ -(y - HZ)*1.7)));fres=0.68 - z*0.38;
if(sx!=null&&sun2){sw=1 + z*6 +(1 - Math.min(1,sun.elev*2))*6;s15=Math.sin(y*0.6 + t)*1.5;}
}
const x=gi%GW + xo;
if(x<0||x>=W)continue;
const i=y*W + x;
const wob=Math.round((sA*c04[x]+ cA*s04[x])*amp);
const rx=Math.max(0,Math.min(W - 1,x + wob));
const so=(ry*W + rx)*4,o=i*4;
let r=base[0]+(d[so]- base[0])*fres,gg=base[1]+(d[so + 1]- base[1])*fres,bb=base[2]+(d[so + 2]- base[2])*fres;
const rip=sR*c42[x]+ cR*s42[x];
if(rip>0.9&&dither(x,y)>0){r +=26;gg +=30;bb +=34;}else if(rip<-0.93){r*=0.86;gg*=0.88;bb*=0.9;}
if(sx!=null&&sun2){
const w=sw,dx=Math.abs(x - sx + s15);
if(dx<w&&Math.sin(x*1.7 + y*2.9 + t*4)>0.72 -(1 - dx / w)*0.45){
const k=(0.55 + 0.45*L.twi)*(info.sunVis??1);r +=L.key[0]*110*k;gg +=L.key[1]*104*k;bb +=L.key[2]*90*k;
if(dx<w*0.4&&(x + y + Math.floor(t*3))%7===0&&info.lights.length<50)info.lights.push([x,y,'255,236,200',2,0.35*L.key[1]]);
}
}
if(glow){const k=glow*(0.25 + 0.75*L.night)*(0.7 + 0.3*Math.sin(t*0.8 + x*0.1 + y*0.2))*0.48;r +=gc[0]*k;gg +=gc[1]*k;bb +=gc[2]*k;}
d[o]=r;d[o + 1]=gg;d[o + 2]=bb;
}
if(glow&&L.night>0.3&&g.water.length)for(let k=0;k<10;k++){const i=g.water[(k*7919)%g.water.length];info.lights.push([i%GW - cam.M,(i / GW)|0,gc.join(','),9,0.12*glow*L.night]);}
}
