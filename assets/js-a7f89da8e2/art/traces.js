import{makeRng,clamp}from '../core/rng.js';
import{ROLE}from './palette.js';
import{makeGrid,put,ellipse,line,finish,get,hsl}from './raster.js';
export const T_SIZE=32;
const M=ROLE.MAIN,A=ROLE.ACCENT,S=ROLE.SHADOW,HOLE=8;
function mound(g,r){
const B=T_SIZE - 1,w=r.int(9,14),h=r.int(10,18),cx=16 + r.int(-2,2);
ellipse(g,cx,B,w,h,M,(x,y)=>y<=B);
for(let k=r.int(1,2);k>0;k--)ellipse(g,cx + r.int(-w + 4,w - 4),B - r.int(3,6),r.int(2,4),r.int(3,6),M,(x,y)=>y<=B);
for(let y=0;y<=B;y++)for(let x=0;x<T_SIZE;x++){
if(get(g,x,y)!==M)continue;
const k=((x - cx)/ w)*0.7 -((B - y)/ h - 0.45)*0.7,dith=(x + y)&1;
if(k>0.42||(k>0.3&&dith))put(g,x,y,S);
else if(k<-0.4||(k<-0.28&&dith))put(g,x,y,ROLE.LIGHT);
else if((B - y)%5===2&&r.next()<0.45)put(g,x,y,S);
}
for(let k=r.int(2,4);k>0;k--){const x=cx + r.int(-w + 4,w - 4);let y=B;while(y>0&&get(g,x,y - 1))y--;const yy=y + r.int(3,Math.max(3,h - 4));put(g,x,yy,HOLE);put(g,x + 1,yy,HOLE);put(g,x,yy + 1,HOLE);put(g,x + 1,yy + 1,HOLE);}
for(let k=0;k<14;k++){const x=r.int(cx - w,cx + w),y=r.int(B - h,B);if(get(g,x,y)===M)put(g,x,y,A);}
}
function nest(g,r){
const B=T_SIZE - 1,w=r.int(8,12),cx=16;
for(let k=0;k<26;k++){const a=r.range(0.15,Math.PI - 0.15),x0=cx + Math.cos(a)*w,y0=B - 2 - Math.sin(a)*5;line(g,Math.round(x0 - 3),Math.round(y0 + r.int(-1,1)),Math.round(x0 + 3),Math.round(y0 + r.int(-1,1)),k%3?M:S);}
ellipse(g,cx,B - 5,w - 2,3,M,(x,y)=>y>=B - 5);
for(let k=r.int(2,3),i=0;i<k;i++)ellipse(g,cx - 3 + i*3,B - 7,1.4,2,A);
}
function reef(g,r){
const B=T_SIZE - 1;
const grow=(x,y,len,ang,w,depth)=>{
const x2=x + Math.cos(ang)*len,y2=y - Math.sin(ang)*len;
line(g,Math.round(x),Math.round(y),Math.round(x2),Math.round(y2),depth>1?M:A,w);
if(depth>0)for(let k=r.int(1,2);k>=0;k--)grow(x2,y2,len*r.range(0.55,0.8),ang + r.range(-0.7,0.7),Math.max(1,w - 1),depth - 1);
};
for(let k=r.int(2,3);k>0;k--)grow(16 + r.int(-7,7),B,r.range(6,10),Math.PI / 2 + r.range(-0.5,0.5),2,3);
ellipse(g,16,B,11,2,M,(x,y)=>y<=B);
}
function bones(g,r,size){
const B=T_SIZE - 1,len=Math.round(8 + size*14),x0=16 -(len>>1);
line(g,x0,B - 2,x0 + len,B - 3,M,1);
for(let x=x0 + 3;x<x0 + len - 3;x +=2)line(g,x,B - 3,x + 1,B - 3 - r.int(3,5)- Math.round(size*3),M);
ellipse(g,x0 + len + 2,B - 4,2.5,2,M);put(g,x0 + len + 2,B - 4,S);
line(g,x0 - 2,B,x0,B - 2,M);
}
export function drawTrace(kind,seed,dna={},size=0.5){
const r=makeRng('trace',kind,seed),g=makeGrid(T_SIZE),h=dna.hue??30,ah=dna.accentHue??h + 150;
if(kind==='mound')mound(g,r);else if(kind==='nest')nest(g,r);else if(kind==='reef')reef(g,r);else bones(g,r,size);
const pixels=finish(g,2),pal=[];
pal[ROLE.NONE]=null;pal[ROLE.EYE]=[245,245,235];
if(kind==='bones'){pal[ROLE.OUTLINE]=[70,64,60];pal[S]=[150,140,126];pal[M]=[226,218,200];pal[ROLE.LIGHT]=[246,242,230];pal[A]=[200,190,170];}
else if(kind==='reef'){pal[ROLE.OUTLINE]=hsl(ah,50,16);pal[S]=hsl(ah + 10,55,36);pal[M]=hsl(ah,62,52);pal[ROLE.LIGHT]=hsl(ah - 8,60,68);pal[A]=hsl(h,70,66);pal[ROLE.GLOW]=hsl(h,90,76);}
else{const base=kind==='nest'?34:h;pal[ROLE.OUTLINE]=hsl(base,30,14);pal[S]=hsl(base,26,30);pal[M]=hsl(base,kind==='nest'?34:22,kind==='nest'?42:40);pal[ROLE.LIGHT]=hsl(base,24,54);pal[A]=kind==='nest'?hsl(ah,40,82):hsl(ah,30,56);}
pal[HOLE]=[24,18,22];
return{pixels,palette:pal};
}
export const S_SIZE=48;
export const S_ROLE={FOSSIL:8,FOSSIL_D:9,LAYER:10};
const F=S_ROLE.FOSSIL,FD=S_ROLE.FOSSIL_D;
const mixC=(a,b,t)=>a.map((v,j)=>Math.round(v +(b[j]- v)*t));
const lum=(c)=>((Math.max(...c)+ Math.min(...c))/ 2 / 255)*100;
function shell(size,mh){
const rd=Math.max(1,Math.min(Math.round(1.5 + size*3),Math.floor((mh - 1)/ 2))),cells=new Map();
for(let y=-rd;y<=rd;y++)for(let x=-rd;x<=rd;x++)if(x*x + y*y<=(rd + 0.4)**2)cells.set(`${x},${y}`,F);
if(rd<2)cells.set('0,0',FD);
else for(let t=0;t<=1;t +=0.01){const a=t*Math.PI*(rd>=3?4:1.75),q=1 + t*Math.max(0.4,rd - 1.6);cells.set(`${Math.round(Math.cos(a)*q)},${Math.round(Math.sin(a)*q)}`,FD);}
return[...cells].map(([k,v])=>[...k.split(',').map(Number),v]);
}
function skeleton(size,mh,mw,biped){
const y0=1,low=Math.max(2,mh - 1),len=Math.max(7,Math.min(Math.round(8 + size*11),mw - 3)),c=[];
const hip=Math.max(2,Math.round(len*(biped?0.25:0.22))),sh=len - 2;
for(let x=0;x<len;x++)if(x>=hip - 1||x%2===1)c.push([x,y0,F]);
const rl=Math.max(1,Math.min(low - y0 - 1,1 + Math.round(size*2)));
for(let x=hip + 2;x<=sh - 2;x +=2){for(let k=1;k<=rl;k++)c.push([x,y0 + k,F]);if(rl>=2)c.push([x - 1,y0 + rl,F]);}
for(const[lx,back]of biped?[[hip,1]]:[[hip,1],[sh - 1,0]])for(let k=1,x=lx;y0 + k<=low;k++){c.push([x,y0 + k,F]);if(k%2===back)x--;}
if(biped)for(let k=1;k<=Math.min(2,low - y0);k++)c.push([sh - k + 1,y0 + k,F]);
['##.','#d#','###'].forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch!=='.')c.push([len + i,y0 - 1 + j,ch==='d'?FD:F]);}));
return c;
}
function frond(size,mh,mw){
const len=Math.max(6,Math.min(Math.round(7 + size*9),mw - 2)),hh=Math.max(1,Math.min(3,Math.floor((mh - 1)/ 2))),c=[];
for(let x=0;x<len;x++){
const t=(x + 0.5)/ len,w=Math.round(hh*Math.sin(Math.PI*Math.pow(t,0.8)));
for(let y=-w;y<=w;y++)c.push([x + 2,hh + y,y===0||(Math.abs(y)===1&&w>=2&&x%3===1)?FD:F]);
}
c.push([0,hh,F],[1,hh,F]);
return c;
}
function shards(size,mh,r){
const n=2 + Math.round(size*2),c=[];
for(let k=0;k<n;k++){
const h=Math.max(2,mh - r.int(0,Math.min(2,mh - 2))),bx=k*2;
for(let y=1;y<h;y++){c.push([bx,mh - 1 - y + 1,F]);c.push([bx + 1,mh - 1 - y + 1,FD]);}
c.push([bx +(k%2),mh - h,F]);
}
return c;
}
export function drawStrata(seed,layers=[],colors={}){
const L=layers.slice(0,6);
while(L.length<2)L.unshift({plan:'blob',hue:30,size:0.3,n:0});
const n=L.length,r=makeRng('strata',seed,n),g=makeGrid(S_SIZE),B=S_SIZE - 1,CX=24;
const stone=colors.stone??[128,120,110],soil=colors.soil??[112,86,62];
const H=Math.round(26 +((n - 2)/ 4)*14),top=B - H + 1,Rc=r.int(6,9);
const wTop=r.int(30,35),wBot=r.int(41,45),p1=r.range(0,6),p2=r.range(0,6),pt=r.range(0,6);
const wt=L.map((_,i)=>r.range(0.8,1.2)*(i===n - 1?1.2:1)),sw=wt.reduce((a,b)=>a + b,0);
const th=wt.map((w)=>Math.max(4,Math.round((H*w)/ sw)));
th[n - 1]=Math.max(4,H - th.slice(0,-1).reduce((a,b)=>a + b,0));
const tilt=r.range(-0.035,0.035),waves=L.map(()=>[r.range(0,0.9),r.range(0.15,0.4),r.range(0,6)]);
const bnd=[B + 1];
for(let i=1;i<n;i++)bnd[i]=bnd[i - 1]- th[i - 1];
const bAt=(i,x)=>bnd[i]+ clamp(Math.round(waves[i][0]*Math.sin(x*waves[i][1]+ waves[i][2])+ tilt*(x - CX)),-1,1);
const lidAt=(x,y)=>{let k=0;for(let i=1;i<n;i++)if(y<bAt(i,x))k=i;return k;};
const jut=L.map(()=>r.int(-1,1));
const hw=(y)=>{const dy=y - top;let w=wBot / 2 -((wBot - wTop)/ 2)*(1 - dy / H)**2;if(dy<Rc)w -=Rc - Math.sqrt(Rc*Rc -(Rc - dy - 0.5)**2);return w;};
const xl=(y)=>Math.max(1,Math.round(CX - hw(y)+ Math.sin(y*0.9 + p1)*0.6)- jut[lidAt(CX,y)]);
const xr=(y)=>Math.min(S_SIZE - 2,Math.round(CX + hw(y)- 1 + Math.sin(y*0.8 + p2)*0.6)+ jut[lidAt(CX,y)]);
const bump=(x)=>(Math.sin(x*0.7 + pt)>0.75?1:0);
const rock=(x,y)=>y>=top + bump(x)&&y<=B&&x>=xl(y)&&x<=xr(y);
const lid=makeGrid(S_SIZE);
for(let y=top;y<=B;y++)for(let x=0;x<S_SIZE;x++)if(rock(x,y))lid[y][x]=lidAt(x,y)+ 1;
const layerOf=(x,y)=>(lid[y]?.[x]??0)- 1;
for(let y=top;y<=B;y++)for(let x=0;x<S_SIZE;x++){
const i=layerOf(x,y);
if(i<0)continue;
const base=S_ROLE.LAYER + 3*i;
let v=base;
if(layerOf(x,y - 1)<0||layerOf(x - 1,y)<0)v=base + 1;
else if(layerOf(x + 1,y)<0||layerOf(x + 2,y)<0||(layerOf(x + 4,y)<0&&(x + y)%2===0))v=base + 2;
else if(y<B&&layerOf(x,y + 1)!==i)v=base + 2;
g[y][x]=v;
}
L.forEach((_,i)=>{
const base=S_ROLE.LAYER + 3*i,y0=bnd[i + 1]??top;
for(let k=Math.round(th[i]*0.7);k>0;k--){
const y=r.int(y0 + 1,bnd[i]- 2),x0=r.int(4,S_SIZE - 9),len=r.int(2,5),v=k%3?base + 2:base + 1;
for(let x=x0;x<x0 + len;x++)if(g[y]?.[x]===base)g[y][x]=v;
}
});
for(let y=top;y<=B;y++)for(let x=0;x<S_SIZE;x++){const i=layerOf(x,y);if(i>=0&&g[y][x]===S_ROLE.LAYER + 3*i&&r.chance(0.035))g[y][x]+=r.chance(0.5)?1:2;}
for(let k=r.int(1,2);k>0;k--){
let x=r.int(xl(top + 3)+ 6,xr(top + 3)- 6);
for(let y=top + bump(x),end=y + r.int(4,10);y<end&&y<B;y++){const i=layerOf(x,y);if(i>=0)g[y][x]=S_ROLE.LAYER + 3*i + 2;if(r.chance(0.35))x +=r.chance(0.5)?1:-1;}
}
const fits=(cells,ox,oy,i)=>cells.every(([dx,dy])=>{
const x=ox + dx,y=oy + dy;
return layerOf(x,y)===i&&layerOf(x,y - 1)===i&&layerOf(x,y + 1)===i&&layerOf(x - 2,y)===i&&layerOf(x + 2,y)===i
&&layerOf(x,y - 3)>=0&&layerOf(x - 1,y - 2)>=0&&layerOf(x + 1,y - 2)>=0;
});
L.forEach((ly,i)=>{
const m=clamp(Math.round(ly.n??0),0,3);
if(!m)return;
const yTop=(bnd[i + 1]??top + 1)+ 1,yBot=bnd[i]- 2,mh=Math.max(2,yBot - yTop + 1);
const x0=xl(yBot)+ 2,slotW=Math.floor((xr(yBot)- 2 - x0)/ m),size=clamp(ly.size??0.5,0,1);
for(let s=0;s<m;s++){
for(let h=mh,done=false;h>=2&&!done;h--){
const cells=ly.plan==='blob'||ly.plan==='floater'?shell(size,h)
:ly.plan==='plantoid'?frond(size,h,slotW - 2)
:ly.plan==='crystal'?shards(size,h,r)
:skeleton(size,h,slotW,ly.plan==='biped');
const minX=Math.min(...cells.map((c)=>c[0])),minY=Math.min(...cells.map((c)=>c[1]));
const w=Math.max(...cells.map((c)=>c[0]))- minX + 1,hh=Math.max(...cells.map((c)=>c[1]))- minY + 1;
for(let t=0;t<10&&!done;t++){
const ox=x0 + s*slotW + r.int(0,Math.max(0,slotW - w))- minX,oy=yTop + r.int(0,Math.max(0,yBot - yTop + 1 - hh))- minY;
if(fits(cells,ox,oy,i)){for(const[dx,dy,v]of cells)g[oy + dy][ox + dx]=v;done=true;}
}
}
}
});
for(let x=0;x<S_SIZE;x++){
let y=0;
while(y<=B&&layerOf(x,y)<0)y++;
if(y>B||Math.sin(x*0.55 + pt*1.7)<-0.2)continue;
g[y][x]=ROLE.MAIN;
if(layerOf(x,y + 1)>=0)g[y + 1][x]=ROLE.MAIN;
if(r.chance(0.3))put(g,x,y - 1,ROLE.MAIN);
}
const pixels=finish(g,2),pal=[];
const moss=colors.moss??hsl(92,30,38),outline=mixC(stone,[12,10,14],0.78);
pal[ROLE.NONE]=null;pal[ROLE.OUTLINE]=outline;
pal[ROLE.SHADOW]=mixC(moss,[0,0,0],0.32);pal[ROLE.MAIN]=moss;pal[ROLE.LIGHT]=mixC(moss,[250,250,220],0.25);
pal[ROLE.ACCENT]=null;pal[ROLE.GLOW]=null;pal[ROLE.EYE]=[245,245,235];
const fossil=mixC(stone,[242,236,222],0.72);
pal[F]=fossil;pal[FD]=mixC(fossil,[40,34,30],0.42);
L.forEach((ly,i)=>{
const age=0.9 + 0.1*(i /(n - 1));
let c=mixC(stone,soil,i%2?0.68:0.18).map((v)=>clamp(Math.round(v*(i%2?0.93:1.07)*age),0,255));
c=mixC(c,hsl(ly.hue??30,45,lum(c)),0.16);
const b=S_ROLE.LAYER + 3*i;
pal[b]=c;pal[b + 1]=mixC(c,[255,250,236],0.24);pal[b + 2]=mixC(c,[16,12,18],0.3);
});
return{pixels,palette:pal};
}
