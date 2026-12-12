import{makeRng}from '../core/rng.js';
import{ROLE}from './palette.js';
import{makeGrid,put,ellipse,line,poly,finish,get,hsl}from './raster.js';
export const G_SIZE=48;
const STEM=8,STEM_D=9,GILL=10;
const M=ROLE.MAIN,A=ROLE.ACCENT,GL=ROLE.GLOW;
const mixC=(a,b,t)=>a.map((v,j)=>Math.round(v +(b[j]- v)*t));
function mushroom(g,r){
const B=G_SIZE - 1,cw=r.int(14,21),ch=r.int(8,12),stemH=r.int(18,27),sw=r.int(3,4),lean=r.int(-3,3),capY=B - stemH,cx=24 + lean;
for(let y=capY;y<=B;y++){
const t=(y - capY)/ stemH,x0=Math.round(24 + lean*(1 - t)),w=sw +(t>0.82?Math.round((t - 0.82)*14):0);
for(let x=x0 - w;x<=x0 + w;x++)put(g,x,y,x>x0 + w*0.3?STEM_D:STEM);
}
ellipse(g,cx,capY + 1,cw,ch,M,(x,y)=>y<=capY + 1);
ellipse(g,cx,capY + 1,cw - 1,2.6,GILL,(x,y)=>y>capY);
for(let k=r.int(5,8);k>0;k--){
const a=r.range(-0.85,0.85),rr=r.range(0.25,0.8),x=Math.round(cx + Math.sin(a)*cw*rr),y=Math.round(capY - Math.cos(a)*ch*rr*0.9),s=r.int(1,2);
for(let dy=-s;dy<=s;dy++)for(let dx=-s;dx<=s;dx++)if(Math.abs(dx)+ Math.abs(dy)<=s&&get(g,x + dx,y + dy)===M)put(g,x + dx,y + dy,A);
}
for(let x=cx - cw + 3;x<=cx + cw - 3;x +=r.int(3,5))if(get(g,x,capY + 2)===GILL)put(g,x,capY + 2,GL);
}
function crystalTree(g,r){
const B=G_SIZE - 1,n=r.int(3,5),prisms=[];
for(let k=0;k<n;k++){
const main=k===0,bx=24 +(main?r.int(-2,2):r.int(-11,11)),h=main?r.int(36,44):r.int(16,32),w=main?r.int(3,4):r.int(2,3),tilt=main?r.int(-3,3):Math.sign(bx - 24||1)*r.int(3,9);
prisms.push({bx,h,w,tilt,main});
}
prisms.sort((a,b)=>a.h - b.h);
const x0=Math.min(...prisms.map((p)=>p.bx - p.w)),x1=Math.max(...prisms.map((p)=>p.bx + p.w));
ellipse(g,(x0 + x1)/ 2,B,(x1 - x0)/ 2 + 2,3,M);
for(const p of prisms){
const tx=p.bx + p.tilt,ty=B - p.h,sh=Math.round(p.w*1.6);
poly(g,[[p.bx - p.w,B],[p.bx + p.w,B],[tx + p.w,ty + sh],[tx,ty],[tx - p.w,ty + sh]],M);
line(g,p.bx + 1,B,tx + 1,ty + sh,ROLE.SHADOW);
line(g,p.bx + 2,B,tx + 2,ty + sh,ROLE.SHADOW,1,M);
line(g,p.bx - p.w + 1,B - 1,tx - p.w + 1,ty + sh,ROLE.LIGHT,1,M);
if(p.main||r.chance(0.5))line(g,p.bx,B - 2,tx,ty + sh + 1,GL,1,M);
put(g,tx,ty + 1,GL);
}
for(let k=r.int(3,6);k>0;k--){const x=r.int(x0,x1);let y=B;while(y>0&&get(g,x,y))y--;if(y<B - 1&&y>B - 6){put(g,x,y,M);put(g,x,y - 1,GL);}}
}
export function drawGiant(kind,seed,cols){
const r=makeRng('giant',kind,seed),g=makeGrid(G_SIZE);
if(kind==='mushroom')mushroom(g,r);else crystalTree(g,r);
const pixels=finish(g,2),pal=[];
if(kind==='mushroom'){
const h=cols.cap + r.int(-20,20);
pal[ROLE.OUTLINE]=hsl(h,50,12);pal[ROLE.SHADOW]=hsl(h + 8,58,34);pal[M]=hsl(h,60,48);pal[ROLE.LIGHT]=hsl(h - 8,52,64);
pal[A]=mixC(cols.pale,[255,255,255],0.3);pal[GL]=cols.glow;pal[STEM]=cols.pale;pal[STEM_D]=mixC(cols.pale,[40,36,52],0.35);pal[GILL]=hsl(h,30,24);
}else{
const h=cols.glowH + r.int(-14,14);
pal[ROLE.OUTLINE]=hsl(h,50,14);pal[ROLE.SHADOW]=hsl(h + 12,55,36);pal[M]=hsl(h,60,54);pal[ROLE.LIGHT]=hsl(h - 6,70,76);
pal[A]=hsl(h,70,76);pal[GL]=mixC(cols.glow,[255,255,255],0.25);
}
pal[ROLE.NONE]=null;pal[ROLE.EYE]=[245,245,235];
return{pixels,palette:pal};
}
