import{makeRng,clamp}from '../core/rng.js';
import{ROLE,makePalette,hsl as hsl0}from './palette.js';
import{SIZE,GROUND,VISIBLE,PLANS as PLANS1,grid,put,line,ellipse,poly,finish,spread,rim}from './creature-plans.js';
import{PLANS2,frogOf,butterflyOf}from './creature-plans2.js';
import{PLANS3}from './creature-plans3.js';
import{plateX,lampX,headsX}from './creature-parts2.js';
import{PART20_KEYS,look20Of,DRAW20,oneEye,pattern20,palette20,LOOK20}from './creature-parts3.js';
const PLANS={...PLANS1,...PLANS2,...PLANS3};
export{frogOf,butterflyOf};
export{SIZE,GROUND,VISIBLE};
export const LEAF_MIN=0.35,MEMBRANE_MIN=0.6,WARN_MIN=0.35;
export const C_ROLE={LEAF:8,LEAF_L:9,SHELL:10,ACC_D:11};
export const BODY_PLANS=['biped','quad','blob','floater','plantoid','crystal'];
export const NEW_PLANS=['serpent','avian','fish','insect','theropod','hopper','digger','bat','fluff'];
export const ALL_PLANS=[...BODY_PLANS,...NEW_PLANS];
export const FORM_BASE={jelly:['floater'],snail:['blob'],myriapod:['serpent','insect','quad'],starfish:['blob'],octopus:['blob'],turtle:['quad','fish'],hermit:['blob','insect']};
export const FORMS=Object.keys(FORM_BASE);
export const formOf=(dna)=>(dna&&FORM_BASE[dna.form21]?.includes(dna.bodyPlan)?dna.form21:null);
const OWN_SHELL=['snail','turtle','hermit','starfish'];
export const PATTERNS=['none','spots','stripe'];
export const HEAD_SHAPES=['round','long','flat','crest'];
const ORGANS=['armDev','legDev','eyeDev','wingDev','tailDev','tentacleDev','finDev','hornDev'];
const LEGLESS=['blob','floater','plantoid','crystal','serpent','fish'];
const NEW_KEYS={finDev:0,hornDev:0,headShape:'round',armCount:2};
export const FRAMES=4;
export const MOTIONS=['walk','crawl','float','sway','pulse','swim','slither','flap','hop','hide'];
const MOTION_OF={biped:'walk',quad:'walk',blob:'crawl',floater:'float',plantoid:'sway',crystal:'pulse',serpent:'slither',avian:'walk',fish:'swim',
insect:'walk',theropod:'walk',hopper:'hop',digger:'walk',bat:'walk',fluff:'crawl',
jelly:'float',snail:'crawl',myriapod:'walk',starfish:'crawl',octopus:'crawl',turtle:'walk',hermit:'walk'};
const baseOf=(dna)=>(PLANS[dna?.bodyPlan]&&!FORM_BASE[dna.bodyPlan]?dna.bodyPlan:'floater');
const planOf=(dna)=>formOf(dna)||baseOf(dna);
export function motionOf(dna){return MOTION_OF[planOf(dna)];}
export function isGrounded(dna){return baseOf(dna)!=='floater';}
function poseOf(motion,f){
const w=[0,1,0,-1][f];
if(motion==='swim')return{bob:0,step:w,squash:0,sway:w,flap:w,lean:0,glow:1,swim:w,ph:f};
if(motion==='slither')return{bob:0,step:0,squash:0,sway:w,flap:0,lean:0,glow:1,ph:f};
if(motion==='flap')return{bob:0,step:0,squash:0,sway:w,flap:w,lean:0,glow:1,air:1,ph:f};
if(motion==='hide')return{bob:0,step:0,squash:0,sway:0,flap:0,lean:0,glow:1,hide:1,ph:f};
if(motion==='hop')return{bob:0,step:0,squash:0,sway:0,flap:0,lean:0,glow:1,hop:f,ph:f};
return{
ph:f,
bob:motion==='walk'?-Math.abs(w):motion==='float'?-w:0,
step:motion==='walk'?w:0,
squash:motion==='crawl'?w:0,
sway:motion==='float'?w:0,flap:motion==='float'?w:0,
lean:motion==='sway'?w:0,
glow:motion==='pulse'?[1,2,1,0][f]:1,
};
}
export function randomDNA(seed){
const r=makeRng('creature-dna',seed);
const bodyPlan=r.pick(BODY_PLANS);
const dev=()=>Math.round(r.next()*100)/ 100;
const hue=r.int(0,359);
const dna={
v:1,
seed:String(seed),
parentIds:[],
bodyPlan,
bodyW:dev(),bodyH:dev(),headSize:dev(),
eyeCount:r.int(1,3),
armDev:dev(),legDev:LEGLESS.includes(bodyPlan)?0:Math.max(0.3,dev()),
eyeDev:Math.max(0.2,dev()),wingDev:r.chance(0.35)?dev():0,
tailDev:dev(),tentacleDev:r.chance(0.3)?dev():0,
pattern:r.pick(PATTERNS),
hue,sat:r.int(30,75),light:r.int(40,60),accentHue:(hue + r.int(90,210))%360,
finDev:r.chance(0.3)?dev():0,hornDev:r.chance(0.35)?dev():0,
headShape:r.pick(HEAD_SHAPES),
};
dna.armCount=dna.armDev>0.6&&r.chance(0.5)?4:2;
return dna;
}
export function mutate(parent,childKey,rate=1){
const r=makeRng('creature-mutate',parent.seed,childKey);
const c={...NEW_KEYS,...parent,seed:`${parent.seed}.${childKey}`,parentIds:[parent.seed]};
const n=r.int(1,2 + Math.round(rate));
for(let i=0;i<n;i++){
const k=r.pick([...ORGANS,'bodyW','bodyH','headSize','hue','eyeCount','pattern','bodyPlan','headShape','armCount']);
if(k==='hue')c.hue=(c.hue + r.int(-18,18)+ 360)%360;
else if(k==='eyeCount')c.eyeCount=clamp(c.eyeCount +(r.chance(0.5)?1:-1),1,3);
else if(k==='pattern'){if(r.chance(0.3))c.pattern=r.pick(PATTERNS);}
else if(k==='bodyPlan'){if(r.chance(0.05))c.bodyPlan=r.pick(BODY_PLANS);}
else if(k==='headShape'){if(r.chance(0.3))c.headShape=r.pick(HEAD_SHAPES);}
else if(k==='armCount')c.armCount=c.armCount===4?(r.chance(0.5)?2:4):c.armDev>0.5&&r.chance(0.5)?4:2;
else c[k]=Math.round(clamp(c[k]+ r.range(-0.25,0.25),0,1)*100)/ 100;
}
if(LEGLESS.includes(c.bodyPlan))c.legDev=0;
else if(c.bodyPlan!==parent.bodyPlan&&c.legDev<VISIBLE)c.legDev=0.3;
return c;
}
export const SHAPE_KEYS=['legK','neckK','bodyK','limbW','taper','poise'];
const LOOK_KEYS=[...SHAPE_KEYS,...PART20_KEYS,'form21'];
export const drawBits=(dna)=>({plan:planOf(dna),d:dims(dna),P:partsOf(dna)});
export const plainDna=(dna)=>{if(!dna||!LOOK_KEYS.some((k)=>k in dna))return dna;const o={...dna};for(const k of LOOK_KEYS)delete o[k];return o;};
function shapeOf(dna){
const k=(key)=>(typeof dna[key]==='number'?clamp(dna[key],0,1):0.5),lw=k('limbW'),t=k('taper')- 0.5;
const m=(key,lo,hi)=>(k(key)===0.5?1:lo + k(key)*(hi - lo));
return{
lm:m('legK',0.45,1.55),nm:m('neckK',0.4,1.6),bm:m('bodyK',0.75,1.25),
lw:lw<0.32?-1:lw>0.68?1:0,
hump:Math.abs(t)<0.12?0:Math.sign(t)*Math.max(1,Math.round(Math.abs(t)*8)),
po:Math.round((k('poise')- 0.5)*6),
};
}
function dims(dna){
const dev=(k,a,b)=>((dna[k]??0)>=VISIBLE?Math.round(a + dna[k]*b):0);
const shape=HEAD_SHAPES.includes(dna.headShape)?dna.headShape:'round';
const arm=dev('armDev',2,5),sh=shapeOf(dna);
const len=(v,m)=>(v>0?Math.max(1,Math.round(v*m)):0);
return{
bw:4 + dna.bodyW*4,bh:4 + dna.bodyH*4,hr:2 + dna.headSize*3,
legLen:len(dev('legDev',2,5),sh.lm),arm,arms4:arm>0&&dna.armCount===4,
tail:dev('tailDev',2,6),wing:dev('wingDev',3,6),tent:dev('tentacleDev',2,6),
fin:dev('finDev',2,4),horn:dev('hornDev',1,4),neck:dev('neckDev',2,7)?len(dev('neckDev',2,7),sh.nm):sh.nm>1.15?Math.round((sh.nm - 1)*5):0,
shape,crest:shape==='crest'?3 + Math.round(dna.headSize):0,
lw:sh.lw,hump:sh.hump,po:sh.po,bm:sh.bm,
};
}
function eyePts(cx,cy,r,dna){
if(dna.eyeDev<VISIBLE)return[];
const n=dna.eyeCount,gap=Math.max(2,Math.round(r*0.9)),out=[];
for(let i=0;i<n;i++){
const ex=Math.round(cx +(i -(n - 1)/ 2)*gap),ey=Math.round(cy -(n===3&&i===1?1:0));
out.push([ex,ey]);
if(dna.eyeDev>0.6)out.push([ex,ey + 1]);
}
return out;
}
function eyes(g,cx,cy,r,dna){for(const[x,y]of eyePts(cx,cy,r,dna))put(g,x,y,ROLE.EYE);}
function pattern(g,dna,r,area,AC=ROLE.ACCENT){
if(dna.pattern==='none')return;
const[x0,y0,x1,y1]=area;
if(dna.pattern==='stripe'){
for(let y=y0 + 1;y<=y1;y +=3)for(let x=x0;x<=x1;x++)if(g[y]?.[x]===ROLE.MAIN)g[y][x]=AC;
}else{
for(let i=0;i<5;i++){
const x=r.int(x0,x1),y=r.int(y0,y1);
if(g[y]?.[x]===ROLE.MAIN)g[y][x]=AC;
}
}
}
const sdiff=(a,b)=>((((a - b)%360)+ 540)%360)- 180;
const hsl=(h,s,l)=>hsl0(h,clamp(s,0,100),clamp(l,0,100));
function leafPts(ax,ay,deg,len){
const a=(deg*Math.PI)/ 180,tx=ax + Math.cos(a)*len,ty=ay + Math.sin(a)*len;
const w=len>=5?1.6:1.1,mx=(ax + tx)/ 2,my=(ay + ty)/ 2;
let px=-Math.sin(a)*w,py=Math.cos(a)*w;
if(px + py>0){px=-px;py=-py;}
return{base:[ax,ay],tip:[tx,ty],lit:[mx + px,my + py],dim:[mx - px,my - py]};
}
const leafFits=(l)=>[l.base,l.tip,l.lit,l.dim].every(([x,y])=>Math.floor(x)>=1&&Math.ceil(x)<=SIZE - 2&&Math.floor(y)>=1);
function leafPoly(t,l){poly(t,[l.base,l.dim,l.tip],C_ROLE.LEAF);poly(t,[l.base,l.lit,l.tip],C_ROLE.LEAF_L);}
function leafLens(dna,plan,d,leaf,lk=null){
const k=(leaf - LEAF_MIN)/(1 - LEAF_MIN),len0=Math.min(lk?.max??99,3 + Math.round(k*4)),shots=[];
for(let f=0;f<FRAMES;f++){const g=grid(plan==='floater'?SIZE - 1:GROUND),s=PLANS[plan]({g,dna,d,p:poseOf(MOTION_OF[plan],f)});shots.push({g,...s,sprout:lk?lk.sprout(s.an):s.sprout});}
const ok=(i,n)=>shots.every((s)=>leafFits(leafPts(...s.sprout[i],n)));
const seen=(i,n)=>Math.min(...shots.map(({g,sprout})=>{
const t=grid(g.floor);let c=0;
leafPoly(t,leafPts(...sprout[i],n));
for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)if(t[y][x]&&!g[y][x])c++;
return c;
}));
return Array.from({length:Math.min(2 + Math.round(k*3),lk?lk.n:5)},(_,i)=>{
let n=len0;
while(n>=2&&!ok(i,n))n--;
while(n>=2&&n<Math.min(lk?.max??99,len0 + 5)&&seen(i,n)<3&&ok(i,n + 1))n++;
return n;
});
}
const LEAF_LOOK={
avian:{n:4,max:5,sprout:({body:[x,y,rx,ry],head:[hx,hy,,hry]})=>[rim(x,y,rx,ry,-0.5,-162),rim(x,y,rx,ry,-0.15,-150),rim(x,y,rx,ry,-0.8,-174),[hx - 1,hy - hry + 1,-132]]},
};
function leaves(g,sprout,lens){
const t=grid(g.floor);
lens.forEach((n,i)=>{if(n>=2)leafPoly(t,leafPts(...sprout[i],n));});
for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)if(t[y][x]&&!g[y][x])g[y][x]=t[y][x];
}
function membrane(g,dna,area,f,leaf){
const r=makeRng('creature-leaf',dna.seed),n=3 + Math.round(((leaf - MEMBRANE_MIN)/(1 - MEMBRANE_MIN))*3);
const[x0,y0,x1,y1]=area;
for(let i=0;i<n;i++){
const x=Math.round(x0 + r.range(0.15,0.85)*(x1 - x0)),y=Math.round(y0 + r.range(0.1,0.6)*(y1 - y0));
if((i + f)%4===3)continue;
if(g[y]?.[x]===ROLE.MAIN&&[[1,0],[-1,0],[0,1],[0,-1]].every(([dx,dy])=>g[y + dy]?.[x + dx]))g[y][x]=ROLE.GLOW;
}
}
function leafPalette(pal,dna){
const lh=105 + clamp(sdiff(dna.hue,105)*0.3,-35,35),dk=Math.abs(sdiff(dna.hue,lh))<40?8:0;
pal[C_ROLE.LEAF]=hsl(lh,55,36 - dk);pal[C_ROLE.LEAF_L]=hsl(lh - 8,62,54 - dk);
}
const pullWarm=(h)=>{const t=Math.abs(sdiff(h,0))<Math.abs(sdiff(h,50))?0:50;return(h + sdiff(t,h)*0.6 + 360)%360;};
const luma=([r,g,b])=>0.299*r + 0.587*g + 0.114*b;
function warnPalette(pal,dna,k){
const h=dna.hue,warm=Math.abs(sdiff(h,35))<=45,s=Math.round(88 + k*12),ah=pullWarm((h + 180)%360);
let l=warm?Math.round(50 + k*5):Math.round(42 - k*8),al=warm?Math.round(17 - k*7):Math.round(55 + k*7);
const acc=()=>(warm?hsl(h + 180,30,al):hsl(ah,100,al));
for(let i=0;i<16&&Math.abs(luma(hsl(h,s,l))- luma(acc()))<55 + 25*k;i++){
if(warm){l=Math.min(66,l + 1);al=Math.max(5,al - 1);}else{l=Math.max(20,l - 2);al=Math.min(80,al + 2);}
}
pal[ROLE.SHADOW]=hsl(h + 8,s,Math.max(10,l - 15));pal[ROLE.MAIN]=hsl(h,s,l);pal[ROLE.LIGHT]=hsl(h - 8,s,Math.min(85,l + 15));
pal[ROLE.ACCENT]=acc();pal[ROLE.OUTLINE]=hsl(h,50,Math.min(9,Math.max(5,l - 14)));
}
function warnPattern(g,dna,area,k){
const r=makeRng('creature-warn',dna.seed),kind=dna.pattern==='none'?(r.chance(0.5)?'stripe':'spots'):dna.pattern;
const[x0,y0,x1,y1]=area,paint=(x,y)=>{if(g[y]?.[x]===ROLE.MAIN)g[y][x]=ROLE.ACCENT;};
if(kind==='stripe'){
const t=k>=0.5?2:1,side=planOf(dna)==='quad';
for(let a=(side?x0:y0)+ 1;a<=(side?x1:y1);a +=t + 2)
for(let b=a;b<a + t;b++)for(let c=side?y0:x0;c<=(side?y1:x1);c++)side?paint(b,c):paint(c,b);
}else{
for(let i=0,n=5 + Math.round(k*5);i<n;i++){
const x=r.int(x0,x1),y=r.int(y0,y1);
paint(x,y);
if(k>=0.5){paint(x + 1,y);paint(x,y + 1);paint(x + 1,y + 1);}
}
}
}
export const PART_TYPES=['leg','arm','wing','fin','tentacle','eye','horn','tail','spike','shell','antenna','frill','neck','beak','plate','lamp'];
export const PART_AT=['head','front','mid','back','top','under','tail'];
const{MAIN:M,LIGHT:LI,SHADOW:SH,ACCENT:AC,GLOW:GW}=ROLE;
const BODY_R=[M,LI,SH];
const SC=[1,0.8,0.65,0.5,0.35];
const FR=[[1,1],[1,0.6],[1,0.3],[0.65,0.3],[0.35,0.3]];
const rad=(deg)=>(deg*Math.PI)/ 180;
const inEll=([x,y,rx,ry],px,py,m=0.5)=>((px - x)/(rx + m))**2 +((py - y)/(ry + m))**2<=1;
const mainAt=(q)=>q.list.reduce((b,e)=>(e.s>b.s?e:b)).at;
function partsOf(dna){
if(!Array.isArray(dna.parts))return null;
const P={};
for(const q of dna.parts){
if(!q||!PART_TYPES.includes(q.t)||!(q.s>=VISIBLE))continue;
const n=clamp(Math.round(q.n)||1,1,8),sym=q.sym?1:0,s=Math.min(1,q.s),e=(P[q.t]??={k:0,s:0,list:[]});
e.k +=n*(1 + sym);e.s=Math.max(e.s,s);
e.list.push({n,s,at:PART_AT.includes(q.at)?q.at:'mid',sym});
}
return Object.keys(P).length?P:null;
}
function surf(g,x,y,deg){
const ux=Math.cos(rad(deg)),uy=Math.sin(rad(deg));
let sx=Math.round(x),sy=Math.round(y);
for(let t=0.5;t<SIZE;t +=0.5){
const px=Math.round(x + ux*t),py=Math.round(y + uy*t),v=g[py]?.[px];
if(!v)break;
if(BODY_R.includes(v)){sx=px;sy=py;}
}
return[sx,sy,ux,uy];
}
const ARC={
side:{head:[-150,-40],top:[-160,-40],back:[-170,-95],front:[-85,-25],mid:[-140,-60],tail:[-185,-140]},
front:{head:[-160,-20],top:[-170,-10],back:[-170,-10],front:[-150,-30],mid:[-190,10],tail:[-205,-150]},
};
function rowPts(g,a,at,cnt){
const v=a.side?ARC.side:ARC.front,[d0,d1]=at==='under'?(a.float?[25,155]:v.top):v[at];
const e=at==='head'?a.head:a.body,ex=at!=='head'&&a.head!==a.body?a.head:null,cand=[];
for(let deg=d0;deg<=d1;deg +=3){
const s=surf(g,e[0],e[1],deg);
if(!(ex&&inEll(ex,s[0],s[1]))&&!cand.some((c)=>c[0]===s[0]&&c[1]===s[1]))cand.push(s);
}
for(let n=Math.min(cnt,cand.length);n>0;n--){
const pts=Array.from({length:n},(_,i)=>cand[Math.round(((i + 0.5)/ n)*(cand.length - 1))]);
if(pts.every((p,i)=>!i||Math.hypot(p[0]- pts[i - 1][0],p[1]- pts[i - 1][1])>=2))return pts;
}
return[];
}
function legX(ly,{a,p,k,q,plan}){
const E=Math.min(plan==='serpent'?4:8,q.k)- a.legs,sc=SC[k],s=q.s,far=q.list.some((e)=>e.sym),st=p.step||p.squash;
const[bx,by,brx,bry]=a.body,rim=(deg)=>[bx + Math.cos(rad(deg))*Math.max(0,brx - 1),by + Math.sin(rad(deg))*Math.max(0,bry - 1)];
const quad=['f0','b0',...(brx*0.7>=5?['m']:[]),'f1','b1'];
for(let i=0;i<E;i++){
const sd=i%2?1:-1,r=i>>1,fy=st&&(r%2?st===-sd:st===sd)?GROUND - 1:GROUND,side=(d)=>(sd>0?d:180 - d);
const two=(t,x0,y0,kx,ky,fx,fy2,v=M)=>{line(t,x0,y0,kx,ky,v);line(t,kx,ky,fx,fy2,v);};
if(plan==='quad'){
if(i>=quad.length)break;
const slot=quad[i],off=(i%2?-1:1)*p.step,gy=off>0?GROUND - 1:GROUND,back=far&&i%2,t=back?ly.far:ly.near,v=back?SH:M;
if(slot==='m')line(t,bx,by + bry - 1,bx + off,gy,v);
else{
const d=slot[0]==='f'?1:-1,n=+slot[1];
two(t,bx + d*brx*(0.75 - 0.2*n),by + bry*(0.55 - 0.25*n),bx + d*(brx +(1 + 1.5*n)*sc),by + bry*(0.3 - 0.3*n)- n,bx + d*(brx +(2 + 2*n)*sc)+ off,gy,v);
}
}else if(plan==='biped'){
const[x0,y0]=rim(side(50 - 20*r)),ky=y0 - 1 - Math.round((1.5*r + s)*sc);
two(ly.near,x0,y0,bx + sd*(brx +(1 + 2.2*r)*sc),ky,bx + sd*(brx +(2.5 + 3*r)*sc),fy);
}else if(plan==='blob'){
const[x0,y0]=rim(side(18 + 16*r));
line(ly.near,x0,y0,x0 + sd*(1.5 + s*2.5)*sc,fy,M);
}else if(plan==='floater'){
const[x0,y0]=rim(90 - sd*(18 + 20*r)),len=(2 + s*4)*sc,kx=x0 + sd*(1 + 0.5*r)*sc,ky=y0 + len*0.5;
two(ly.near,x0,y0,kx,ky,kx + p.sway,ky + len*0.6);
}else if(plan==='plantoid'){
two(ly.near,16,GROUND - 2 - 2*r,16 + sd*(2 + a.root*0.3 + 2.5*r)*sc,GROUND - 4 - 2.5*r - Math.round(s*1.5),16 + sd*(a.root + 1 + 3*r)*sc,GROUND);
}else if(plan==='serpent'){
const P=a.pts||[],pt=P[Math.min(P.length - 1,Math.round(((i + 0.5)/ E)*(P.length - 1)))];
if(!pt)break;
const[x0,y0,r0]=pt,back=i%2,t=back?ly.far:ly.near;
line(t,x0 +(back?1:0),Math.round(y0 + r0 - 1),x0 +(back?1:0)+(st&&i%2===(st>0?0:1)?1:0),GROUND,back?SH:M);
}else if(plan==='avian'||plan==='fish'||plan==='theropod'){
if(a.air)break;
const xs=bx +(r%2?-1:1)*brx*(0.25 + 0.2*(r>>1))+(sd>0?0:-1),y0=by + bry - 1,back=sd<0,t=back?ly.far:ly.near;
line(t,xs,y0,xs +(st&&sd===st?1:0),GROUND,back?SH:M);
}else if(plan!=='crystal')break;
else{
const y0=GROUND - 3 - 2*r;
two(ly.near,bx + sd*(a.base - 1),y0,bx + sd*(brx +(1 + 1.5*r)*sc),y0 - 1 - r,bx + sd*(brx +(2 + 2*r)*sc),GROUND,sd<0?LI:SH);
}
}
}
function tailX(ly,{a,k,q,plan}){
const T=Math.min(5,q.k),sc=SC[k];
let t0=a.tail,j0=1;
if(!t0){
if(plan!=='blob')return;
const[bx,by,brx,bry]=a.body,x0=bx - Math.cos(rad(30))*(brx - 1),y0=by - Math.sin(rad(30))*(bry - 1),n=3 + q.s*4;
t0=[x0,y0,x0 - n*0.7,y0 - n*0.7];j0=0;
}
const[x0,y0,x1,y1]=t0,len=Math.hypot(x1 - x0,y1 - y0),a0=Math.atan2(y1 - y0,x1 - x0),up=Math.cos(a0)>0?-1:1;
for(let j=j0;j<T;j++){
const h=Math.ceil(j / 2),l=(j?len*(0.95 - 0.1*h):len)*sc,back=a.side&&j&&j%2===0;
let ang;
if(a.side)ang=a0 + rad(22*up*j);
else if(a.float)ang=a0 + rad(22*(j%2?1:-1)*h);
else{const b=a0 + rad(22*up*(j>>1));ang=j%2?Math.PI - b:b;}
line(back?ly.far:ly.near,x0,y0,x0 + Math.cos(ang)*l,y0 + Math.sin(ang)*l,back?SH:M);
}
}
function wingX(ly,{a,k,q,plan}){
const two=q.list.length>=2||q.list.some((e)=>e.n>=2),sc=SC[k],AD=C_ROLE.ACC_D,R=Math.round,w=a.wing;
if(!w){
if(plan!=='blob')return;
const[bx,by,brx,bry]=a.body,n=Math.max(2,R((3 + q.s*3)*sc)),y0=by - bry*0.7;
for(const sd of[-1,1]){
const x0=bx + sd*brx*0.5;
for(let i=0;i<n;i++)line(ly.near,x0,y0,x0 + sd*i,y0 - n + i,AC);
if(two)poly(ly.far,[[x0,y0],[x0 + sd*(n + 1),y0],[x0 + sd*R(n*0.6 + 1),y0 + R(n*0.6)]],AD);
}
return;
}
if(!two)return;
const[kind,x,y,W]=w;
if(kind==='fan'&&W>=2){
const reach=2 + R(W*0.85*sc),drop=Math.max(2,R(W*0.55*sc));
for(const sd of[-1,1])poly(ly.far,[[x + sd*2,y],[x + sd*reach,y + 1],[x + sd*(2 + R(reach*0.4)),y + drop]],AD);
}else if(kind==='back'&&W>=2)poly(ly.far,[[x - 2,y],[x - 3 - R(W*0.8*sc),y - 1],[x - 2 - R(W*0.35*sc),y - R(W*0.7*sc)]],AD);
else if(kind==='side')for(const sd of[-1,1])ellipse(ly.far,x + sd*(w[3]- w[4]*0.15),y + w[5]+ 1,w[4]*0.8*sc,Math.max(1.5,w[5]*0.8),AD);
else if(kind==='petal'){
const[,,,rx,ry,wg]=w,pr=(1 + wg*0.12)*0.85,o=pr*0.3 + 1.2*sc;
for(let i=0;i<6;i++){const t=rad(-60 + i*60);ellipse(ly.far,x + Math.cos(t)*(rx + o),y + Math.sin(t)*(ry + o),pr,pr,AD);}
}
}
const HORN_DEG={front:[-90,-30,-150,-55,-125,-10,-170],side:[-125,-150,-20,-105,-170,-60]};
function horn(t,x0,y0,x1,y1,h,v){
const mx=x0 +(x1 - x0)*0.55,my=y0 +(y1 - y0)*0.55;
line(t,x0,y0,mx,my,v,h>=3?2:1);line(t,mx,my,x1,y1,v);
}
function hornX(ly,{g,a,k,q}){
const h=(1 + q.s*3)*SC[k],degs=a.side?HORN_DEG.side:HORN_DEG.front,[x,y,rx,ry]=a.head;
const E=Math.min(7,q.list.reduce((n,e)=>n +(e.at==='head'?e.n*(1 + e.sym):0),0))- a.horns,o=!a.side&&E%2===0?1:0;
for(let i=0;i<E&&i + o<degs.length;i++){
const c=Math.cos(rad(degs[i + o])),s=Math.sin(rad(degs[i + o])),back=a.side&&i%2?1:0;
horn(back?ly.far:ly.near,x + c*rx*0.4 - back,y + s*ry*0.4,x + c*(rx + h)- back,y + s*(ry + h),h,back?SH:LI);
}
for(const e of q.list)if(e.at!=='head'){
for(const[px,py,ux,uy]of rowPts(g,a,e.at,a.side?e.n:e.n*(1 + e.sym)))horn(ly.near,px - ux,py - uy,px + ux*(h + 0.5),py + uy*(h + 0.5),h,LI);
}
}
function spike(t,x,y,ux,uy,h,v){poly(t,[[x + uy,y - ux],[x - uy,y + ux],[x + ux*(h + 0.5),y + uy*(h + 0.5)]],v);}
function spikeX(ly,{g,a,k,q}){
const n=q.list.reduce((m,e)=>m + e.n,0),at=mainAt(q),h=Math.max(1,(1 + q.s*3)*SC[k]);
let pts;
if(at==='tail'&&a.tail){
const[x0,y0,x1,y1]=a.tail,len=Math.hypot(x1 - x0,y1 - y0)||1,c=Math.min(2 + 3*n,Math.floor(len / 2));
const sg=(x1 - x0)>0?1:-1,nx=(sg*(y1 - y0))/ len,ny=(-sg*(x1 - x0))/ len;
pts=Array.from({length:c},(_,i)=>{const f=(i + 1)/(c + 1);return[x0 +(x1 - x0)*f,y0 +(y1 - y0)*f,nx,ny];});
}else pts=rowPts(g,a,at==='tail'?'back':at,2 + 3*n);
for(const[x,y,ux,uy]of pts)spike(ly.mid,x,y,ux,uy,h,LI);
if(a.side&&q.list.some((e)=>e.sym))for(let i=1;i<pts.length;i++){
const[x0,y0,u0,v0]=pts[i - 1],[x1,y1,u1,v1]=pts[i],un=Math.hypot(u0 + u1,v0 + v1)||1;
spike(ly.far,(x0 + x1)/ 2,(y0 + y1)/ 2,(u0 + u1)/ un,(v0 + v1)/ un,h*0.8,SH);
}
}
function antX(ly,{g,a,p,k,q}){
if(a.bug)return;
const c=Math.min(2,q.k),len=(3 + q.s*5)*SC[k],wob=p.sway||p.lean||p.step||p.squash||0,tip=q.s>=0.7?GW:AC;
const one=(t,deg,d1,d2,tv)=>{
const[x0,y0]=surf(g,a.head[0],a.head[1],deg),mx=x0 + Math.cos(rad(d1))*len*0.55,my=y0 + Math.sin(rad(d1))*len*0.55;
const tx=mx + Math.cos(rad(d2))*len*0.45 + wob,ty=my + Math.sin(rad(d2))*len*0.45;
line(t,x0,y0,mx,my,SH);line(t,mx,my,tx,ty,SH);put(t,tx,ty,tv);
};
if(a.side){one(ly.near,-60,-70,-35,tip);if(c>1)one(ly.far,-80,-88,-60,C_ROLE.ACC_D);}
else if(c===1)one(ly.near,-90,-90,-70,tip);
else{one(ly.near,-115,-105,-135,tip);one(ly.near,-65,-75,-45,tip);}
}
function frillX(ly,{a,k,q}){
const f=(1 + q.s*3)*(a.head===a.body&&!a.neck?0.65:1),fh=f*FR[k][0],fv=f*FR[k][1],neck=['head','front','top'].includes(mainAt(q));
const[x,y,rx,ry]=a.neck??(neck?a.head:a.body);
let e,keep,rib=null;
if(!a.side){e=[x,y,rx + fh,ry + fv];keep=(px,py)=>py<=y + ry*0.4;rib=[-162,-126,-90,-54,-18,162,18];}
else if(neck){e=[x - 1,y,rx + fh,ry + fv];keep=(px,py)=>px<=x - 1&&py<=y + ry*0.6;rib=[-170,-135,-100,165];}
else{e=[x - rx*0.15,y - ry + 1,rx*0.55,fv + 1.5];keep=(px,py)=>py<=y - ry + 1;}
const[ex,ey,erx,ery]=e,x0=Math.floor(ex - erx);
for(let py=Math.floor(ey - ery);py<=Math.ceil(ey + ery);py++)for(let px=x0;px<=Math.ceil(ex + erx);px++){
if(((px - ex)/ erx)**2 +((py - ey)/ ery)**2>1||!keep(px,py))continue;
const dx=px - ex,dy=py - ey;
const r=rib?rib.some((d)=>{const c=Math.cos(rad(d)),s=Math.sin(rad(d));return dx*c + dy*s>0&&Math.abs(dx*s - dy*c)<0.6;}):(px - x0)%2===1;
put(ly.near,px,py,r?C_ROLE.ACC_D:AC);
}
}
function tentX(ly,{a,p,k,q}){
if(!a.hang)return;
const N=Math.min(6,q.k),[hx,hy,hw0]=a.hang,hw=Math.max(hw0,(N - 1)*0.8),len=(2 + q.s*5)*SC[k],sw=p.step||p.sway||0;
for(const i of spread(N))line(ly.front,hx + i*hw,hy,hx + i*(hw + 1)+ sw,hy + len,AC);
}
function beakX(ly,{a,k,q,plan}){
if(plan==='plantoid'||plan==='crystal')return;
const[hx,hy,hrx,hry]=a.head,len=(1.5 + q.s*3.5)*SC[k];
if(a.side){const x0=Math.round(hx + hrx)- 1,y0=Math.round(hy);poly(ly.front,[[x0,y0 - 1],[x0,y0 + 1],[x0 + len,y0 +(q.s>0.6?1:0)]],AC);}
else{const y0=Math.round(hy + hry*0.35);poly(ly.front,[[hx - 1.5,y0],[hx + 1.5,y0],[hx,y0 + len]],AC);}
}
const H2={rowPts,surf,SC,EYE_AT:null,NECKY:['quad','biped','avian','serpent','theropod','turtle','myriapod']};
const PART_DRAW=[['tentacle',tentX],['antenna',antX],['horn',hornX],['spike',spikeX],['leg',legX],['tail',tailX],['wing',wingX],['frill',frillX],['beak',beakX],
['plate',(ly,c)=>plateX(ly,c,H2)],['neck',(ly,c)=>headsX(ly,c,H2)],['lamp',(ly,c)=>lampX(ly,c,H2)],
...DRAW20.map(([t,fn])=>[t,(ly,c)=>fn(ly,c,H2)])];
function addParts(g,P,shots,f,plan){
const LAYERS=['near','far','mid','front'],mk=()=>Object.assign(grid(g.floor),{box:true,miss:0});
const lay=()=>Object.fromEntries(LAYERS.map((w)=>[w,mk()])),T=lay(),out=[];
for(const[type,fn]of PART_DRAW){
const q=P[type];
if(!q)continue;
const run=(ly,s,k)=>fn(ly,{g:s.g,a:s.an,p:s.p,k,q,plan});
const fits=(k)=>shots.every((s)=>{LAYERS.forEach((w)=>{T[w].miss=0;});run(T,s,k);return LAYERS.every((w)=>!T[w].miss);});
let k=0;
while(k<SC.length - 1&&!fits(k))k++;
const ly=lay();
run(ly,shots[f],k);
out.push(ly);
}
const wingy=[0,AC,C_ROLE.ACC_D];
const merge=(t,can)=>{for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)if(t[y][x]&&(!can||can.includes(g[y][x])))g[y][x]=t[y][x];};
for(const w of['near','far'])for(const ly of out)merge(ly[w],[0]);
for(const ly of out)merge(ly.mid,wingy);
for(const ly of out)merge(ly.front,null);
}
function shellOn(g,q,a,eye,plan,dna){
const[bx,by,brx,bry]=a.body,crystal=plan==='crystal',own=a.head===a.body,top=Math.floor(by - bry)- 1;
const cut=Math.min(top + Math.round((2*bry + 2)*(0.3 + 0.45*q.s)),g.floor);
const can=crystal?BODY_R:[M],seg=brx>=6?4:3,cells=[],ep=own?eyePts(...eye,dna):[];
const win=(x,y)=>ep.some(([ex,ey])=>Math.abs(ex - x)<=1&&Math.abs(ey - y)<=1);
for(let y=Math.max(2,top);y<=cut;y++)for(let x=2;x<=SIZE - 3;x++){
if(((x - bx)/(brx + 1))**2 +((y - by)/(bry + 1))**2>1||(!own&&inEll(a.head,x,y))||win(x,y))continue;
if(g[y][x]?can.includes(g[y][x]):!crystal)cells.push([x,y]);
}
if(!cells.length)return;
const has=new Set(cells.map(([x,y])=>y*SIZE + x)),xl=Math.min(...cells.map((c)=>c[0]));
for(const[x,y]of cells){
const groove=(x - xl)%seg===seg - 1&&has.has(y*SIZE + x - 1)&&has.has(y*SIZE + x + 1);
g[y][x]=!has.has((y - 1)*SIZE + x)?LI:groove?SH:C_ROLE.SHELL;
}
}
const EYE_AT={
side:{front:[0.55,-0.15],mid:[0,0],back:[-0.5,-0.15],top:[0,-0.6],under:[0.1,0.55],tail:[-0.75,0.05]},
front:{front:[0,0.1],mid:[0.6,0],back:[0,-0.5],top:[0,-0.65],under:[0,0.55],tail:[-0.55,0.4]},
};
H2.EYE_AT=EYE_AT;
function moreEyes(g,q,a,eye,dna){
const taken=eyePts(...eye,dna),cand=[];
for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)cand.push([dx,dy,dx*dx + 2*dy*dy +(dy>0?0.5:0)+(dx>0?0.01:0)]);
cand.sort((u,v)=>u[2]- v[2]);
const ok=(x,y)=>{
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(!g[y + dy]?.[x + dx])return false;
return![ROLE.EYE,ROLE.GLOW].includes(g[y][x])&&!taken.some(([ex,ey])=>Math.abs(ex - x)<=1&&Math.abs(ey - y)<=1);
};
const place=(cx,cy,n,tall)=>{
for(const[dx,dy]of cand){
if(n<=0)break;
const x=Math.round(cx + dx),y=Math.round(cy + dy);
if(!ok(x,y))continue;
const two=tall&&ok(x,y + 1);
g[y][x]=ROLE.EYE;taken.push([x,y]);n--;
if(two){g[y + 1][x]=ROLE.EYE;taken.push([x,y + 1]);}
}
return n;
};
let left=8;
const onHead=q.list.reduce((n,e)=>n +(e.at==='head'?e.n*(1 + e.sym):0),0),[bx,by,brx,bry]=a.body;
if(onHead>3){
const n=Math.min(left,onHead - 3),[fx,fy]=(a.side?EYE_AT.side:EYE_AT.front).front,rest=place(eye[0],eye[1],n,dna.eyeDev>0.6);
if(rest)place(bx + fx*brx,by + fy*bry,rest,dna.eyeDev>0.6);
left -=n;
}
for(const e of q.list)if(e.at!=='head'&&left>0){
const[fx,fy]=(a.side?EYE_AT.side:EYE_AT.front)[e.at],n=Math.min(left,a.side?e.n:e.n*(1 + e.sym)),tall=e.s>0.6;
left -=n;
if(!a.side&&fx&&e.sym){place(bx - fx*brx,by + fy*bry,n>>1,tall);place(bx + fx*brx,by + fy*bry,n -(n>>1),tall);}
else place(bx + fx*brx,by + fy*bry,n,tall);
}
}
const mix=(u,v,t)=>u.map((c,i)=>Math.round(c +(v[i]- c)*t));
function partsPalette(pal){
pal[C_ROLE.SHELL]=mix(pal[ROLE.MAIN],pal[ROLE.SHADOW],0.5);
pal[C_ROLE.ACC_D]=mix(pal[ROLE.ACCENT],pal[ROLE.OUTLINE],0.35);
}
function drawPlan(dna,plan,d,f,motion=null){
const g=grid(plan==='floater'||plan==='jelly'?SIZE - 1:GROUND),p=poseOf(motion||MOTION_OF[plan],f);
return{g,p,...PLANS[plan]({g,dna,d,p})};
}
export function drawCreature(dna,frame=0,motion=null,opt=null){
const f=(((Math.trunc(frame)||0)%FRAMES)+ FRAMES)%FRAMES;
const plan=planOf(dna),d=dims(dna),leaf=dna.leaf??0,warn=dna.warn??0,P=partsOf(dna),lk=opt?.look?LEAF_LOOK[plan]:null;
if(opt?.look)d.look=true;
const soft=opt?.look&&plan==='avian';
if(P?.tentacle)d.tentN=Math.min(6,P.tentacle.k);
if(P?.leg)d.legN=Math.min(8,P.leg.k);
if(P?.shell&&OWN_SHELL.includes(plan))d.shellS=P.shell.s;
const L20=look20Of(dna,plan,P),PP=L20?.parts?{...(P||{}),...L20.parts}:P;
if(PP?.ant20?.replace)delete PP.antenna;
const shots=PP&&Array.from({length:FRAMES},(_,i)=>drawPlan(dna,plan,d,i,motion));
const{g,eye,area,sprout,an}=shots?shots[f]:drawPlan(dna,plan,d,f,motion);
const box=area.map((v)=>Math.round(v)),wk=(warn - WARN_MIN)/(1 - WARN_MIN);
if(PP)addParts(g,PP,shots,f,plan);
if(leaf>=LEAF_MIN)leaves(g,lk?lk.sprout(an):sprout,leafLens(dna,plan,d,leaf,lk));
if(P?.shell&&!OWN_SHELL.includes(plan))shellOn(g,P.shell,an,eye,plan,dna);
if(warn>=WARN_MIN)warnPattern(g,dna,box,wk);
else if(!(L20?.pat&&pattern20(g,L20.pat,an,dna)))pattern(g,dna,makeRng('creature-draw',dna.seed),box,soft?C_ROLE.ACC_D:ROLE.ACCENT);
if(leaf>=MEMBRANE_MIN)membrane(g,dna,box,f,leaf);
if(!(L20?.eye==='one'&&oneEye(g,eye,dna,an.side)))eyes(g,...eye,dna);
if(P?.eye)moreEyes(g,P.eye,an,eye,dna);
if(L20?.eye==='many'&&(dna.eyeDev??0)>=VISIBLE)moreEyes(g,{list:[{at:'head',n:3 +(LOOK20.bold?3:2),s:0.3,sym:0}]},an,eye,dna);
const palette=makePalette(dna);
if(warn>=WARN_MIN)warnPalette(palette,dna,wk);
if(leaf>=LEAF_MIN)leafPalette(palette,dna);
if(P||PLANS2[plan]||PLANS3[plan]||soft||L20)partsPalette(palette);
if(L20)palette20(palette);
return{pixels:finish(g),palette};
}
export function inspect(pixels){
const filled=[];
let clipped=false,feet=-1;
for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
const v=pixels[y][x];
if(!v)continue;
filled.push([x,y]);
if(v!==ROLE.OUTLINE){feet=Math.max(feet,y);if(x===0||y===0||x===SIZE - 1||y===SIZE - 1)clipped=true;}
}
if(!filled.length)return{ok:false,islands:0,filled:0,bottom:-1,feet:-1,clipped:false};
const seen=new Set(),key=(x,y)=>y*SIZE + x;
let islands=0;
for(const[sx,sy]of filled){
if(seen.has(key(sx,sy)))continue;
islands++;
const st=[[sx,sy]];seen.add(key(sx,sy));
while(st.length){
const[x,y]=st.pop();
for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){
const xx=x + dx,yy=y + dy;
if(xx>=0&&yy>=0&&xx<SIZE&&yy<SIZE&&pixels[yy][xx]&&!seen.has(key(xx,yy))){seen.add(key(xx,yy));st.push([xx,yy]);}
}
}
}
const bottom=Math.max(...filled.map(([,y])=>y));
return{ok:islands===1&&!clipped,islands,filled:filled.length,bottom,feet,clipped};
}
