import{makeRng}from '../core/rng.js';
import{ROLE,hsl}from './palette.js';
import{makeGrid,put,ellipse,line,get}from './raster.js';
export const MK_SIZE=32;
const O=ROLE.OUTLINE,S=ROLE.SHADOW,M=ROLE.MAIN,L=ROLE.LIGHT,A=ROLE.ACCENT,G=ROLE.GLOW;
const SOIL=8,SOIL_D=9,LEAF=10;
const B=MK_SIZE - 1;
const inOval=(x,y,cx,cy,rx,ry)=>((x - cx)/ rx)**2 +((y - cy)/ ry)**2<=1;
function field(g,r,bloom){
const cx=16,rx=r.int(12,14),ry=r.int(4,5),cy=B - ry;
for(let y=cy - ry;y<=B;y++)for(let x=0;x<MK_SIZE;x++){
if(!inOval(x,y,cx,cy,rx + 0.3,ry + 0.3))continue;
const row=(y -(cy - ry))%2;
if(bloom)put(g,x,y,r.chance(0.18)?SOIL:M);
else put(g,x,y,row?SOIL:M);
}
for(let y=cy - ry;y<=B;y++)for(let x=0;x<MK_SIZE;x++){
const v=get(g,x,y);
if(!v)continue;
if(!get(g,x + 1,y)||!get(g,x,y + 1))put(g,x,y,v===SOIL?SOIL_D:S);
else if(v===M&&!bloom&&(x + y)%3===0)put(g,x,y,L);
}
if(!bloom)for(let x=cx - rx + 2;x<=cx + rx - 2;x +=2){
let y=cy - ry;while(y<=B&&get(g,x,y)!==M&&get(g,x,y)!==L)y++;
if(y<=B&&r.chance(0.6))put(g,x,y - 1,L);
}
if(bloom)for(let k=0;k<16;k++){const x=r.int(cx - rx + 1,cx + rx - 1),y=r.int(cy - ry + 1,B - 1);if(get(g,x,y)===M){put(g,x,y,A);if(r.chance(0.4))put(g,x,y - 1,A);}}
}
function pond(g,r){
const cx=16,rx=r.int(10,13),ry=r.int(3,4),cy=B - ry - 1;
ellipse(g,cx,cy,rx + 1,ry + 1,SOIL);
ellipse(g,cx,cy + 0.4,rx,ry,M);
for(let x=cx - rx;x<=cx + rx;x++){const y=Math.round(cy - ry*Math.sqrt(Math.max(0,1 -((x - cx)/ rx)**2)));if(get(g,x,y)===M)put(g,x,y,S);}
for(let k=r.int(2,3);k>0;k--){const y=cy + r.int(-1,1),x0=cx + r.int(-rx + 3,rx - 6);line(g,x0,y,x0 + r.int(2,4),y,L,1,M);}
for(let k=r.int(2,4);k>0;k--){const left=r.chance(0.5),x=left?cx - rx + r.int(0,2):cx + rx - r.int(0,2),y=cy + r.int(-1,0);put(g,x,y,A);put(g,x,y - 1,A);if(r.chance(0.5))put(g,x,y - 2,A);}
for(let y=0;y<=B;y++)for(let x=0;x<MK_SIZE;x++)if(get(g,x,y)===SOIL&&(!get(g,x + 1,y)||!get(g,x,y + 1)))put(g,x,y,SOIL_D);
}
function stones(g,r){
const y0=B - 5;
for(let x=0;x<MK_SIZE;x++)for(let y=y0;y<=B;y++)put(g,x,y,SOIL);
for(const row of[y0,y0 + 3])for(let x=r.int(0,2);x<MK_SIZE;){
const w=r.int(3,5);
for(let i=0;i<w&&x + i<MK_SIZE;i++){put(g,x + i,row,i===0?L:M);put(g,x + i,row + 1,i===w - 1?S:M);put(g,x + i,row + 2,S);}
x +=w + 1;
if(x<MK_SIZE&&r.chance(0.5))put(g,x - 1,row + 1,A);
}
}
function stump(g,r,sprout){
const cx=16,w=r.int(2,3),h=r.int(2,4),top=B - h;
for(let y=top;y<=B;y++)for(let x=cx - w;x<=cx + w;x++)put(g,x,y,x===cx - w?L:x===cx + w?S:M);
for(let x=cx - w;x<=cx + w;x++)put(g,x,top,A);
put(g,cx,top,L);
put(g,cx - w - 1,B,S);put(g,cx + w + 1,B,S);
if(sprout){put(g,cx + 1,top - 1,LEAF);put(g,cx + 1,top - 2,LEAF);put(g,cx,top - 3,LEAF);put(g,cx + 2,top - 3,LEAF);}
for(let y=0;y<=B;y++)for(let x=0;x<MK_SIZE;x++)if(!get(g,x,y)&&(get(g,x + 1,y)||get(g,x - 1,y)||get(g,x,y - 1))){if(get(g,x,y - 1)===S||get(g,x + 1,y)||get(g,x - 1,y))put(g,x,y,O);}
}
export function drawMark(kind,seed,colors){
const r=makeRng('mark',kind,seed),g=makeGrid(MK_SIZE);
if(kind==='field'||kind==='bloom')field(g,r,kind==='bloom');
else if(kind==='pond')pond(g,r);
else if(kind==='stones')stones(g,r);
else stump(g,r,kind==='sprout');
const dk=(c,k)=>c.map((v)=>Math.round(v*k)),lt=(c,k)=>c.map((v)=>Math.round(v +(255 - v)*k));
const pal=[];pal[ROLE.NONE]=null;pal[ROLE.EYE]=null;
const soil=colors.soil;pal[SOIL]=soil;pal[SOIL_D]=dk(soil,0.72);pal[O]=dk(soil,0.45);
if(kind==='field'){const c=colors.crop;pal[M]=c;pal[L]=lt(c,0.3);pal[S]=dk(c,0.7);pal[A]=c;pal[G]=null;}
else if(kind==='bloom'){const c=colors.grass;pal[M]=c;pal[L]=lt(c,0.25);pal[S]=dk(c,0.72);pal[A]=colors.flower;pal[G]=null;}
else if(kind==='pond'){const w=colors.water;pal[M]=w;pal[L]=lt(w,0.45);pal[S]=dk(w,0.7);pal[A]=colors.grass;pal[G]=null;}
else if(kind==='stones'){const s=colors.stone;pal[M]=s;pal[L]=lt(s,0.3);pal[S]=dk(s,0.66);pal[A]=colors.moss;pal[G]=null;}
else{const w=colors.wood;pal[M]=w;pal[L]=lt(w,0.25);pal[S]=dk(w,0.68);pal[A]=lt(w,0.45);pal[G]=null;pal[LEAF]=colors.grass;pal[O]=dk(w,0.4);}
return{pixels:g,palette:pal};
}
export const cropHue=(r)=>r.pick([96,84,48,132,36]);
export const cropColor=(h)=>hsl(h,52,50);
