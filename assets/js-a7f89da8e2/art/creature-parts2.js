import{ROLE}from './palette.js';
import{put,line,ellipse,poly}from './creature-plans.js';
const{MAIN:M,LIGHT:LI,SHADOW:SH,ACCENT:AC,GLOW:GW,EYE}=ROLE;
const AD=11;
const BODY=[M,LI,SH];
const mainAt=(q)=>q.list.reduce((b,e)=>(e.s>b.s?e:b)).at;
export function plateX(ly,{g,a,k,q},{rowPts,SC}){
const n=q.list.reduce((m,e)=>m + e.n,0),at=mainAt(q),h=Math.max(1.5,(3 + q.s*4)*SC[k]);
const pts=rowPts(g,a,['tail','under','head'].includes(at)?'top':at,Math.min(5,2 + n));
const one=([x,y,ux,uy],hh,v,vein)=>{
const n=Math.hypot(ux*0.35,uy*0.35 -(a.side?0.65:0.3))||1,vx=(ux*0.35)/ n,vy=(uy*0.35 -(a.side?0.65:0.3))/ n,px=-vy,py=vx,w=1.5;
poly(ly.mid,[[x + px*w,y + py*w],[x + vx*hh*0.55 + px*w*1.35,y + vy*hh*0.55 + py*w*1.35],[x + vx*(hh + 0.5),y + vy*(hh + 0.5)],
[x + vx*hh*0.55 - px*w*1.35,y + vy*hh*0.55 - py*w*1.35],[x - px*w,y - py*w]],v);
line(ly.mid,x + vx,y + vy,x + vx*hh*0.6,y + vy*hh*0.6,vein);
};
pts.forEach((pt,i)=>{if(i%2)one(pt,h*0.7,AD,AC);});
pts.forEach((pt,i)=>{if(!(i%2))one(pt,h,AC,AD);});
}
export function lampX(ly,{g,a,p,k,q},{surf,SC,EYE_AT}){
for(const e of q.list){
if(e.at==='head'){
const len=(3 + e.s*4)*SC[k],[x0,y0]=surf(g,a.head[0],a.head[1],a.side?-70:-90),sw=p.sway||p.step||p.squash||0;
const mx=x0 +(a.side?1:0),my=y0 - len*0.7,tx=mx +(a.side?len*0.55:0)+ sw*0.5,ty=my + 1;
line(ly.near,x0,y0,mx,my,SH);line(ly.near,mx,my,tx,ty,SH);
for(const[dx,dy]of[[0,1],[1,1],[0,2],[1,2]])put(ly.front,tx + dx - 0.5,ty + dy,GW);
}else{
const[bx,by,brx,bry]=a.body,[fx,fy]=(a.side?EYE_AT.side:EYE_AT.front)[e.at]||[0,0];
const x0=bx + fx*brx,y0=by + fy*bry,r=(e.s>0.6?1.6:1.1)+(a.bug?0.6:0);
for(let y=Math.floor(y0 - r);y<=Math.ceil(y0 + r);y++)for(let x=Math.floor(x0 - r);x<=Math.ceil(x0 + r);x++)
if((x - x0)**2 +(y - y0)**2<=r*r&&BODY.includes(g[y]?.[x]))put(ly.front,x,y,GW);
}
}
}
export function headsX(ly,{a,q,plan},{NECKY}){
if(q.k<2||!NECKY.includes(plan)||!a.head)return;
const[hx,hy,hrx,hry]=a.head,[bx,by,brx,bry]=a.body;
let x2=hx - hrx - 1.5,y2=hy - hry - 1;
if(!a.side){x2=hx - hrx*2 - 1;y2=hy + 1;}
else if(y2 - hry<3){x2=hx - hrx*2 - 1.5;y2=hy;}
line(ly.far,a.side?bx + brx*0.5:bx - brx*0.4,by - bry + 1,x2,y2 + 1,SH,2);
ellipse(ly.far,x2,y2,Math.max(1.2,hrx*0.85),Math.max(1.2,hry*0.85),SH);
put(ly.far,x2 +(a.side?hrx*0.4:0),y2 - 0.5,EYE);
}
