import{randomPlant,drawPlant}from '../../art/plant.js';
import{B_ROLE}from '../../art/building.js';
import{CIV_GLOW}from '../../art/building-civ.js';
import{buildingSlots,overgrown,townFx,nomadCamp,MOSS_ROLES,DEEP_WL}from './town.js';
import{ROLE}from '../../art/palette.js';
import{drawGiant,G_SIZE}from '../../art/giant.js';
import{drawTrace,drawStrata,T_SIZE,S_SIZE,S_ROLE}from '../../art/traces.js';
import{drawVehicle,V_W,V_H,V_WATER}from '../../art/vehicle.js';
import{makeRng,hashString}from '../../core/rng.js';
import{mix}from '../pixels.js';
import{lookDna as lookDnaOf}from '../look-dna.js';
import{K}from './terrain.js';
import{pickForms}from './biome.js';
import{drawCritters,ghostActive,ghostOf}from './critters.js';
export{ghostOf};
import{spriteSeasonKey,seasonSprite}from './season.js';
import{frameQuiet,civWatch,holdBuilding,drawScaffold}from './events.js';
import{lifeOf}from './life.js';
import{causeColor}from './touch.js';
import{markSlots,drawMark,MK_SIZE,thinned,thinOf,seaGlow}from './marks.js';
const CACHE_HALF=700;
let cache=new Map(),cacheOld=new Map();
export const ART_WAIT=Symbol('art-wait');
export const artGate={on:false,t0:0,ms:7,inside:false};
const gateCheck=()=>{if(artGate.on&&artGate.inside&&performance.now()- artGate.t0>artGate.ms)throw ART_WAIT;};
const memo=(k,f)=>{
let v=cache.get(k);
if(v!==undefined||cache.has(k))return v;
if(cacheOld.has(k))v=cacheOld.get(k);
else{gateCheck();v=f();}
if(cache.size>=CACHE_HALF){cacheOld=cache;cache=new Map();memoClears++;}
cache.set(k,v);
return v;
};
let memoClears=0;
export const debugMemo=()=>({size:cache.size + cacheOld.size,clears:memoClears});
export const ENERGY_COL={fire:[255,178,96],electric:[214,236,255],bio:[150,255,170],crystal:[210,170,255],geo:[255,110,80],sun:[255,240,150]};
export const scaleAt=(z)=>Math.max(0.14,Math.min(1,0.06 + 0.94*z));
function shrinkGrid(px,m,keep){
const n=px.length,f=n / m,out=Array.from({length:m},()=>new Array(m).fill(0));
for(let j=0;j<m;j++)for(let i=0;i<m;i++){
const x0=Math.floor(i*f),x1=Math.max(x0 + 1,Math.floor((i + 1)*f)),y0=Math.floor(j*f),y1=Math.max(y0 + 1,Math.floor((j + 1)*f));
const cnt=new Map();let tot=0,area=0;
for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){area++;const v=px[y][x];if(v){tot++;cnt.set(v,(cnt.get(v)||0)+ 1);}}
if(tot / area<0.38)continue;
let best=0,bc=-1;
for(const[v,c0]of cnt){const c=keep.includes(v)?c0*2.4:v===ROLE.OUTLINE?c0*0.7:c0;if(c>bc){bc=c;best=v;}}
out[j][i]=best;
}
return out;
}
function sized(key,img,m,keep){
const n=img.pixels.length;
if(m>=n)return img;
return memo(`sz:${key}:${m}`,()=>({pixels:shrinkGrid(img.pixels,m,keep),palette:img.palette}));
}
function runs(g,y,kinds){
return memo(`rn:${g.key}:${y}:${kinds}`,()=>{
const out=[];let a=-1;
for(let x=0;x<=g.W;x++){
const ok=x<g.W&&kinds.includes(g.mask[y*g.W + x]);
if(ok&&a<0)a=x;
if(!ok&&a>=0){out.push([a,x - 1]);a=-1;}
}
return out;
});
}
function span(g,y,kinds){
return memo(`sp:${g.key}:${y}:${kinds}`,()=>runs(g,y,kinds).reduce((b,r)=>(!b||r[1]- r[0]>=b[1]- b[0]?r:b),null));
}
export function walkSpan(g,y,kinds,x,m){
const best=span(g,y,kinds);
if(!best||x==null)return best;
const c=Math.max(0,Math.min(g.W - 1,x +(m>>1))),need=Math.min(m*2,best[1]- best[0]);
return runs(g,y,kinds).find((r)=>r[0]<=c&&c<=r[1]&&r[1]- r[0]>=need)||best;
}
const walkers=new Map();
export const debugWalkers=()=>walkers;
const rnd=(id,k)=>(hashString(`${id}:${k}`)%10007)/ 10007;
export function edgeOf(g,sp,M,m,n,open){
const back=m*(2 + 0.85*(n - 1));
return{l:open||sp[0]<=0,r:open||sp[1]>=g.W - 1,L:M - back,R:g.W - M + back - m};
}
function enter(w,id,g,rs,need,edge,lo,hi,t,open){
w.k=(w.k||0)+ 1;
const r=rnd(id,`in${w.k}`),a=rs[0],b=rs[rs.length - 1];
const okL=open||(a&&a[0]<=0&&a[1]- a[0]>=need),okR=open||(b&&b[1]>=g.W - 1&&b[1]- b[0]>=need);
const side=okL&&okR?(r<0.5?'l':'r'):okL?'l':okR?'r':null;
w.away=null;w.fx=[];w.next=t + 6 + rnd(id,`next${w.k}`)*14;
if(side==='l'){w.x=edge.L;w.dir=true;}else if(side==='r'){w.x=edge.R;w.dir=false;}
else{w.x=lo + r*(hi - lo);w.born=t;}
return side;
}
let lastSeen=-1e9,slotHold=null;
const seen=new Map();
const inkMemo=new WeakMap();
function inkBox(img,flip){
let k=inkMemo.get(img);
if(!k){
const px=img.pixels,n=px.length;
let t=n,b=-1,l=n,r=-1;
for(let y=0;y<n;y++){const row=px[y];for(let x=0;x<row.length;x++)if(row[x]){if(t===n)t=y;b=y;if(x<l)l=x;if(x>r)r=x;}}
k=b<0?{t:0,b:n - 1,l:0,r:n - 1}:{t,b,l,r};
inkMemo.set(img,k);
}
if(!flip)return k;
const n=img.pixels.length;
return{t:k.t,b:k.b,l:n - 1 - k.r,r:n - 1 - k.l};
}
const reborn=(o,t)=>{if(o&&t - o.t>0.3)o.born=t - 1.2*Math.max(0,Math.min(1,o.f??1)-(t - o.t));};
export const debugThings={onFrame:null};
export function walk(id,j,lo,hi,speed,t,sinkTo,edge=null){
let w=walkers.get(id);
if(!w){
const wspan=hi - lo,pos=(((j*0.618034)%1)*wspan*2 + t*speed)%(wspan*2),dir=pos<wspan;
const x0=lo +(dir?pos:wspan*2 - pos),mid=(lo + hi)/ 2;
w={x:mid +(x0 - mid)*0.6,dir,t,sink:sinkTo};
walkers.set(id,w);
}
const dt=Math.min(0.25,Math.max(0,t - w.t));w.t=t;
if(w.away!=null)return w;
const L=edge?.l?edge.L:lo,R=edge?.r?edge.R:hi;
if(speed>0&&(w.next==null||t>=w.next)){
w.k=(w.k||0)+ 1;
if(w.next!=null&&rnd(id,`turn${w.k}`)<0.35&&t -(w.turnT??-9)>3&&w.x>lo&&w.x<hi){w.dir=!w.dir;w.turnT=t;}
w.next=t + 6 + rnd(id,`next${w.k}`)*14;
}
if(w.x<L){w.dir=true;w.x=Math.min(L,w.x + speed*3*dt);}
else if(w.x>R){w.dir=false;w.x=Math.max(R,w.x - speed*3*dt);}
else{
w.x +=(w.dir?speed:-speed)*dt;
if(w.x>=R){w.x=R;if(edge?.r)w.away=t + 2 + rnd(id,`away${w.k}`)*8;else w.dir=false;}
else if(w.x<=L){w.x=L;if(edge?.l)w.away=t + 2 + rnd(id,`away${w.k}`)*8;else w.dir=true;}
}
const inside=w.x>=L&&w.x<=R;
w.sink +=((inside?sinkTo:0)- w.sink)*Math.min(1,dt*2);
return w;
}
export const rowOf=(g,z)=>Math.min(g.H - 1,g.HZ + 2 + Math.round(z*(g.H - g.HZ - 3)));
function floraSlots(g,model){
const ld=model.land,th=Math.round(thinOf(ld)*10);
return memo(`fl:${g.key}:${th}`,()=>{
const G=model.ground,r=makeRng('land-flora',model.fixed.floraSeed),out=[];
if(G.vegNear<0.03&&!G.crystals)return out;
const forms=model.under?['kelp','kelp','grass','kelp','glowbulb','kelp']:pickForms(model.biome,6,r);
if(model.rare==='mushroomValley'){forms[0]='mushroom';forms[3]='glowbulb';}
if(G.fungi)forms[2]='mushroom';
const species=forms.map((form,k)=>randomPlant(`${model.fixed.floraSeed}-${k}`,{...model.flora,form}));
const n=Math.round(G.vegNear*46)+ 3 + Math.round(G.crystals*5);
for(let tries=0;tries<n*6&&out.length<n;tries++){
const z=0.2 + 0.8*r.next()**0.55,y=rowOf(g,z),x=r.int(0,g.W - 4);
if(g.mask[y*g.W + x]!==K.GROUND)continue;
const k=Math.floor(((Math.sin(x*0.05 + z*3)+ 1)/ 2)*5.99);
if(th&&(species[k].form==='sapling'||species[k].form==='shrub')&&thinned(model.fixed.floraSeed,x,y,ld))continue;
out.push({x,y,z,dna:species[k]});
}
return out;
});
}
function traceSlots(g,model,v){
const sig=v.civs.filter((c)=>c.state==='alive'&&c.means==='swarm').map((c)=>c.id + c.techLevel).join(',')+ '|' + v.lineages.filter((l)=>l.traits.builder>0.45||lifeOf(l).social==='colony').map((l)=>`${l.id}${Math.round(Math.log10(l.pop + 1))}`).join(',')+ '|' +(v.fossils||[]).filter((f)=>v.tick - f.t<4000).map((f)=>f.id).join(',');
return memo(`ts:${g.key}:${sig}`,()=>{
const out=[];
const place=(kind,seed,dna,size,k,n,water,fid=null)=>{
const r=makeRng('land-trace',model.fixed.terrainSeed,seed);
for(let tries=0,got=0;tries<n*12&&got<n;tries++){
const z=0.28 + 0.55*r.next(),y=rowOf(g,z),x=r.int(4,g.W - 5);
if(g.mask[y*g.W + x]!==(water&&!model.under?K.WATER:K.GROUND))continue;
out.push({kind,seed:`${seed}:${got}`,dna,size,k,x,y,z,fid});got++;
}
};
for(const l of v.lineages){
if((l.traits.builder<=0.45&&lifeOf(l).social!=='colony')||l.pop<20)continue;
const kind=l.traits.aquatic>0.6?'reef':l.traits.buoyancy>0.5?'nest':'mound';
place(kind,l.dna.seed,l.dna,l.traits.size,kind==='nest'?0.7:1.1,1 + Math.min(3,Math.floor(Math.log10(l.pop))),kind==='reef');
}
for(const f of(v.fossils||[]).filter((f)=>v.tick - f.t<4000).slice(-3))place('bones',f.dna.seed,f.dna,f.size,0.5 + f.size*0.5,1,false,f.id);
for(const c of v.civs.filter((c)=>c.state==='alive'&&c.means==='swarm')){const l=v.lineages.find((x)=>x.id===c.lineageId);if(l)place('mound',`${c.cultureSeed}:hive`,l.dna,1,1.6,2 + Math.min(3,c.techLevel),false);}
return out;
});
}
function strataSlots(g,model,v){
const L=v.strata||[],k=model.where?.kind;
if(L.length<2||k==='sea'||k==='deep')return[];
const sig=L.map((l)=>`${l.plan}${l.n}${Math.round(l.hue / 30)}`).join(',');
return memo(`ss:${g.key}:${sig}`,()=>{
const r=makeRng('land-strata',model.fixed.terrainSeed);
for(let tries=0;tries<40;tries++){
const z=0.3 + 0.22*r.next(),y=rowOf(g,z),side=r.chance(0.5),x=side?r.int(10,Math.round(g.W*0.22)):r.int(Math.round(g.W*0.78),g.W - 11);
if(g.mask[y*g.W + x]===K.GROUND&&g.mask[y*g.W + x - 6]===K.GROUND&&g.mask[y*g.W + x + 6]===K.GROUND)return[{x,y,z,layers:L,seed:`${model.fixed.terrainSeed}:strata:${sig}`}];
}
return[];
});
}
const V_MAT={ice:'glass',stone:'stone',shell:'shell',fungus:'fungus',crystal:'crystal',wood:'wood',metal:'metal',bone:'bone',silk:'silk',glass:'glass',clay:'clay',coral:'coral'};
function vehiclesOf(civs){
const out=[];
for(const c of civs.filter((c)=>c.state==='alive').slice(-3)){
const ts=(c.techs||[]).filter((x)=>['move','carry','fly','dive'].includes(x.fn)).sort((a,b)=>b.lv - a.lv).slice(0,2);
for(const x of ts){
const kind=x.fn==='fly'?(x.lv>=4?'airship':'balloon'):x.fn==='dive'?'sub':c.habitat==='water'||x.en==='tide'?'boat':x.en==='bio'||['fungus','silk','bone'].includes(x.mat)?'crawler':'cart';
out.push({kind,mat:V_MAT[x.mat]||'wood',en:x.en,hue:hashString(c.cultureSeed)%360,seed:`${c.cultureSeed}:${x.sig}`});
if(out.length>=4)return out;
}
}
return out;
}
const squareV=(img)=>({pixels:[...Array.from({length:V_W - V_H},()=>new Array(V_W).fill(0)),...img.pixels],palette:img.palette});
const lookDna=(l)=>lookDnaOf(l.dna,l.genome,l.traits);
function giantSlots(g,model){
return memo(`gs:${g.key}`,()=>{
const kind=model.rare==='crystalForest'?'crystal':model.rare==='mushroomValley'&&model.ground.vegNear>0.02?'mushroom':null,out=[];
if(!kind)return out;
const r=makeRng('land-giant',model.fixed.terrainSeed),n=kind==='crystal'?7:4 + Math.round(Math.min(1,model.ground.vegNear*1.5)*5);
for(let tries=0;tries<n*10&&out.length<n;tries++){
const z=0.12 + 0.7*r.next()**0.8,y=rowOf(g,z),x=kind==='mushroom'?Math.round(g.W / 2 +(r.next()- 0.5)*g.W*0.62):r.int(0,g.W - 4),v=r.int(0,3);
if(g.mask[y*g.W + x]!==K.GROUND)continue;
out.push({x,y,z,v,kind});
}
return out;
});
}
const GR_WIN=[B_ROLE.WIN,ROLE.GLOW,...CIV_GLOW],GR_BD=[ROLE.GLOW,...CIV_GLOW],GR_CR=[ROLE.GLOW,ROLE.EYE],GR_NONE=[];
const RUIN_GLOW=[60,60,70],RUIN_C=[96,98,104];
function litPalette(pal,L,hz,glowRoles,ruin=0){
const k0=L.amb[0]+ L.key[0]*0.78,k1=L.amb[1]+ L.key[1]*0.78,k2=L.amb[2]+ L.key[2]*0.78,H=L.hazeC,rk=ruin*0.8;
return pal.map((c,role)=>{
if(!c)return c;
if(glowRoles.includes(role))return ruin?mix(c,RUIN_GLOW,0.7):c;
let o0=c[0]*k0,o1=c[1]*k1,o2=c[2]*k2;
if(ruin&&!MOSS_ROLES.includes(role)){const s=0.3 + 0.7*((o0*0.3 + o1*0.59 + o2*0.11)/ 98);o0=Math.round(o0 +(RUIN_C[0]*s - o0)*rk);o1=Math.round(o1 +(RUIN_C[1]*s - o1)*rk);o2=Math.round(o2 +(RUIN_C[2]*s - o2)*rk);}
return[Math.round(o0 +(H[0]- o0)*hz),Math.round(o1 +(H[1]- o1)*hz),Math.round(o2 +(H[2]- o2)*hz)];
});
}
let shMark=null,shGen=0;
function lastRow(px){for(let y=px.length - 1;y>=0;y--)if(px[y].some((v)=>v))return y;return px.length - 1;}
const opsMemo=new WeakMap();
function opsOf(img){
let q=opsMemo.get(img);
if(q)return q;
const px=img.pixels,n=px.length;
let k=0;
for(let y=0;y<n;y++){const row=px[y];for(let x=0;x<n;x++)if(row[x])k++;}
q={k,c:new Uint16Array(k),r:new Uint16Array(k),v:new Array(k),e:new Uint8Array(k)};
let j=0;
for(let y=0;y<n;y++){
const row=px[y];
for(let x=0;x<n;x++){
const v=row[x];
if(!v)continue;
q.c[j]=x;q.r[j]=y;q.v[j]=v;q.e[j]=(x - 1<0||!row[x - 1]?1:0)|(x + 1>=n||!row[x + 1]?2:0);j++;
}
}
opsMemo.set(img,q);
return q;
}
const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map((k)=>(k + 0.5)/ 16);
const hidden=(fade,X,Y)=>fade<1&&fade<=BAYER[((Y&3)<<2)|(X&3)];
function castShadow(b,vm,img,x,y,L,flip,flat,fade=1){
const n=img.pixels.length,bottom=img.bottom??(img.bottom=lastRow(img.pixels)),q=opsOf(img),qc=q.c,qr=q.r,W=b.W,H=b.H,d=b.d;
if(!shMark||shMark.length!==W*H)shMark=new Uint32Array(W*H);
shGen++;
const up=Math.min(1,L.key[1]*1.3),shx=-L.dir*(0.4 + 1.8*(1 - up))*up,shy=flat?0:0.18 + 0.2*up,base=y + bottom;
const dark=0.5 + 0.25*(1 - up)+ 0.2*L.night;
for(let j=0;j<q.k;j++){
const yy=qr[j],xx=flip?n - 1 - qc[j]:qc[j];
const h=bottom - yy,X=Math.round(x + xx + h*shx),Y=Math.round(base - h*shy);
if(X<0||Y<0||X>=W||Y>=H||hidden(fade,X,Y))continue;
const i=Y*W + X,m=vm[i];
if((m!==K.GROUND&&m!==K.ICE&&m!==K.WATER)||shMark[i]===shGen)continue;
shMark[i]=shGen;
const o=i*4;d[o]*=dark;d[o + 1]*=dark;d[o + 2]*=dark*1.05 + 0.02;
}
}
function blit(b,img,pal,x,y,flip,L,rim,waterY=Infinity,wcol=null,fade=1,wk=0.85,cutY=Infinity){
const n=img.pixels.length,d=b.d,W=b.W,H=b.H,side=L.dir>0.15?1:L.dir<-0.15?-1:0,rk=rim?(0.35 + L.twi*0.9)*Math.abs(L.dir):0;
const q=opsOf(img),qc=q.c,qr=q.r,qv=q.v,qe=q.e;
const eb=!(rk&&side)?0:flip?(side>0?1:2):side>0?2:1,r0=L.key[0]*90*rk,r1=L.key[1]*90*rk,r2=L.key[2]*90*rk;
for(let j=0;j<q.k;j++){
const Y=y + qr[j];
if(Y<0||Y>=H||Y>cutY)continue;
const c=pal[qv[j]];
if(!c)continue;
const X=x +(flip?n - 1 - qc[j]:qc[j]);
if(X<0||X>=W||hidden(fade,X,Y))continue;
let c0=c[0],c1=c[1],c2=c[2];
if(eb&&qe[j]&eb){c0=c0 + r0;c1=c1 + r1;c2=c2 + r2;}
if(Y>waterY){const k=Math.min(wk,0.45 +(Y - waterY)*0.08);c0=Math.round(c0 +(wcol[0]- c0)*k);c1=Math.round(c1 +(wcol[1]- c1)*k);c2=Math.round(c2 +(wcol[2]- c2)*k);}
const o=(Y*W + X)*4;d[o]=c0;d[o + 1]=c1;d[o + 2]=c2;
}
}
const hits=[],framed=[];
export function framedNow(){
return framed.map((s)=>{const k=inkBox(s.img,s.flip);return{y0:s.top + k.t,y1:s.top + k.b + 1,kind:s.kind,lid:s.lid||null};});
}
export function castNow(){const out=[];for(const h of hits)if(h.lid&&!out.includes(h.lid))out.push(h.lid);return out;}
export const focus={lid:null,wid:null};
export function pickCreature(x,y,ok=null){
let best=null,bd=Infinity;
for(const s of hits){
if(ok&&!ok(s.lid))continue;
const k=inkBox(s.img,s.flip),x0=s.sx + k.l,x1=s.sx + k.r + 1,y0=s.top + k.t,y1=s.top + k.b + 1;
const sz=Math.max(x1 - x0,y1 - y0),pad=Math.max(4,sz*0.35),cx=(x0 + x1)/ 2,cy=(y0 + y1)/ 2;
if(x<x0 - pad||x>x1 + pad||y<y0 - pad||y>y1 + pad)continue;
const dd=Math.hypot(x - cx,y - cy)/(sz + 8);
if(dd<bd){bd=dd;best=s;}
}
return best&&{lid:best.lid,wid:best.wid};
}
export function showcaseCreature(ok=null){
let best=null,bs=0;
for(const s of hits){
if(!s.lid||(ok&&!ok(s.lid)))continue;
const k=inkBox(s.img,s.flip),w=k.r - k.l + 1,h=k.b - k.t + 1,sz=w*h;
if(sz>bs){bs=sz;best={x:s.sx +(k.l + k.r + 1)/ 2,y:s.top +(k.t + k.b + 1)/ 2};}
}
return best;
}
function markFocus(b,t){
if(!focus.lid)return;
const s=hits.find((h)=>h.wid===focus.wid)||hits.find((h)=>h.lid===focus.lid);
if(!s)return;
focus.wid=s.wid;
if((t*2.2)%1>0.78)return;
const q=inkBox(s.img,s.flip),x0=s.sx + q.l - 2,y0=s.top + q.t - 2,x1=s.sx + q.r + 2,y1=s.top + q.b + 2,k=Math.max(2,Math.round(Math.max(x1 - x0,y1 - y0)/ 5));
const dot=(X,Y)=>{if(X<0||Y<0||X>=b.W||Y>=b.H)return;const o=(Y*b.W + X)*4;b.d[o]=150;b.d[o + 1]=244;b.d[o + 2]=255;};
for(let i=0;i<k;i++){dot(x0 + i,y0);dot(x0,y0 + i);dot(x1 - i,y0);dot(x1,y0 + i);dot(x0 + i,y1);dot(x0,y1 - i);dot(x1 - i,y1);dot(x1,y1 - i);}
}
export function warmThings(g,model,v){
floraSlots(g,model);giantSlots(g,model);
if(!v)return;
traceSlots(g,model,v);strataSlots(g,model,v);buildingSlots(g,model,v,{memo,span,rowOf,scaleAt});
}
export function drawThings(b,g,vm,cam,model,v,L,sun,t,info){
const list=[],haze=model.sky.haze,SE=info.season;
const hz=(z)=>Math.min(0.8,haze*(1 - z)**1.7*0.45*(0.55 + 0.45*L.day));
const quiet=frameQuiet(v,t - lastSeen>5,model.fixed.terrainSeed)||!!info.fast;
civWatch(v,t,quiet);
const skOf=new Map(),seasoned=(key,img,kind,form)=>{
const kf=kind +(form||'');let sk=skOf.get(kf);
if(sk==null){sk=spriteSeasonKey(SE,kind,form);skOf.set(kf,sk);}
if(!sk)return img;
if(!img.sv||img.sv.sk!==sk){gateCheck();img.sv={sk,out:seasonSprite(img,SE,kind,form)};}
return img.sv.out;
};
for(const p of floraSlots(g,model)){
const f=Math.floor(t*1.2 + p.x*0.1)%2,key=`pli:${p.dna.seed}:${f}`,img=memo(key,()=>drawPlant(p.dna,f));
const m=Math.max(4,Math.round(16*scaleAt(p.z)));
list.push({pid:`pl:${p.dna.seed}:${p.x}:${p.y}`,y:p.y,img:seasoned(key,sized(key,img,m,[ROLE.GLOW]),'pl',p.dna.form),gx:p.x -(m>>1),top:p.y - m + 1,z:p.z,glow:p.dna.glow});
}
if(model.land)for(const s of markSlots(g,model,model.land,{memo,rowOf,scaleAt})){
const key=`mkimg:${s.kind}:${s.seed}`,img=memo(key,()=>drawMark(s.kind,s.seed,s.colors));
const m=Math.max(6,Math.round(MK_SIZE*scaleAt(s.z)*s.k)),top=s.y - m + 1;
list.push({pid:`mk:${s.kind}:${s.seed}`,y:s.flat?s.y - Math.round(m*0.4):s.y,kind:'mk',flat:s.flat,img:s.flat?sized(key,img,m,[]):seasoned(key,sized(key,img,m,[]),'tr'),gx:s.x -(m>>1),top,z:s.z});
}
for(const s of giantSlots(g,model)){
const key=`gimg:${model.fixed.terrainSeed}:${s.kind}:${s.v}`,img=memo(key,()=>drawGiant(s.kind,`${model.fixed.terrainSeed}:${s.v}`,model.giant));
const m=Math.min(G_SIZE,Math.max(6,Math.round(G_SIZE*scaleAt(s.z)*(s.kind==='mushroom'?1.7:1.3))));
list.push({pid:`gi:${s.kind}:${s.v}:${s.x}:${s.y}`,y:s.y,kind:'gi',img:seasoned(key,sized(key,img,m,[ROLE.GLOW]),'gi'),gx:s.x -(m>>1),top:s.y - m + 1,z:s.z,glow:true});
}
const hold=info.fast&&slotHold&&slotHold.g===g&&t>=slotHold.t&&t - slotHold.t<0.25;
if(!hold)slotHold={g,t,bd:buildingSlots(g,model,v,{memo,span,rowOf,scaleAt}),tr:traceSlots(g,model,v),st:strataSlots(g,model,v)};
const slots=slotHold.bd,nOf=new Map();
info.oldRuin=slots.some((x)=>x.old);
for(const s of slots)nOf.set(s.cid,(nOf.get(s.cid)||0)+ 1);
for(const s of slots){
const sc=scaleAt(s.z),m=Math.max(8,Math.round(64*sc*1.3)),lift=s.float?Math.round((30 + Math.sin(t*0.7 + s.i)*2)*sc):0;
const base=s.ruin?overgrown(s.key,s.bd.img,s.ruin,memo):s.bd.img,key=s.ruin?`ov:${s.key}:${Math.round(s.ruin*4)}`:s.key;
const camp=s.nomad&&!s.float&&s.lo!=null?nomadCamp(s,m,t):null;
if(camp&&camp.away)continue;
const drift=s.nomad&&s.float?Math.round(Math.sin(t*0.05 + s.i*1.7)*18*sc):0;
const top=s.deep?s.y - Math.round((DEEP_WL*m)/ 64):s.y - m + 1 - lift;
const it={pid:camp?`bd:${s.cid}:${s.i}:c${camp.e}`:`bd:${s.cid}:${s.i}`,key,cid:s.cid,y:s.y,kind:'bd',img:sized(key,base,m,[B_ROLE.WIN,ROLE.GLOW,...CIV_GLOW]),gx:camp?camp.x:s.x + drift,top,z:s.z,ruin:s.ruin,lift,energy:s.energy,i:s.i,fx:s.ruin?null:s.bd.img.fx,swim:!!s.deep,wy:s.deep?s.y:Infinity,wk:s.deep?0.5:0.85};
holdBuilding(it,s.cid,s.i,nOf.get(s.cid),t,quiet,s.ruin);
if(!s.deep)it.img=seasoned(it.key,it.img,'bd');
list.push(it);
}
for(const s of slotHold.tr){
if(s.fid&&ghostActive(s.fid))continue;
const key=`trimg:${s.kind}:${s.seed}`,img=memo(key,()=>drawTrace(s.kind,s.seed,s.dna,s.size));
const m=Math.max(5,Math.round(T_SIZE*scaleAt(s.z)*s.k));
list.push({pid:`tr:${s.kind}:${s.seed}`,y:s.y,kind:'tr',img:s.kind==='reef'?sized(key,img,m,[ROLE.GLOW]):seasoned(key,sized(key,img,m,[ROLE.GLOW]),'tr'),gx:s.x -(m>>1),top:s.y - m + 1 +(s.kind==='reef'?Math.round(m*0.3):0),z:s.z,glow:s.kind==='reef',wy:s.kind==='reef'?s.y - Math.round(m*0.1):Infinity});
}
for(const s of slotHold.st){
const key=`stimg:${s.seed}`,img=memo(key,()=>drawStrata(s.seed,s.layers,{stone:model.terrain.stone,soil:model.ground.soil}));
const m=Math.max(10,Math.round(S_SIZE*scaleAt(s.z)*1.3));
list.push({pid:`st:${s.seed}`,y:s.y,kind:'tr',img:sized(key,img,m,[S_ROLE.FOSSIL]),gx:s.x -(m>>1),top:s.y - m + 1,z:s.z});
}
vehicles(list,g,v,t,cam.M);
drawCritters(b,list,g,cam,model,v,L,t,info,{walkers,walk,enter,edgeOf,walkSpan,runs,rowOf,scaleAt,memo,sized,reborn,rnd,lookDna,traceSlots,lastSeen},quiet);
const fresh=t - lastSeen>5;
for(const it of list)if(it.pid){
let p=seen.get(it.pid);
if(!p){p={born:fresh?t - 9:t,t};seen.set(it.pid,p);}
reborn(p,t);
p.t=t;p.item=it;it.fade=p.f=Math.min(1,(t - p.born)/ 1.2);
}
const fast=!!info.fast;
for(const[k,p]of seen){const gone=t - p.t;if(gone>0&&gone<1){if(!fast)list.push({...p.item,fade:Math.min(p.item.fade,1 - gone)});}else if(gone>=1)seen.delete(k);}
if(!fast)for(const w of walkers.values()){
const gone=t - w.t;
if(gone>0&&gone<1&&w.last)for(const it of w.last)list.push({...it,fade:Math.min(it.fade??1,1 - gone)});
}
lastSeen=t;
for(const[k,w]of walkers)if(Math.abs(t - w.t)>10)walkers.delete(k);
{let j=0;for(const it of list)if((it.fade??1)>=0.04)list[j++]=it;list.length=j;}
list.sort((a,c)=>a.y - c.y);
hits.length=0;framed.length=0;
const wcol=model.water.col.map((c,j)=>c*(L.amb[j]+ L.key[j]*0.6));
for(const s of list){
const glowRoles=s.kind==='bd'?(L.night + L.twi*0.5>0.35&&!s.ruin?GR_WIN:GR_BD):s.glow||s.kind==='cr'?GR_CR:GR_NONE;
const pal=litPalette(s.img.palette,L,hz(s.z),glowRoles,s.ruin),x=cam.x(s.gx,s.z);
if(s.kind==='bd'&&!s.ruin&&ENERGY_COL[s.energy]&&glowRoles.includes(B_ROLE.WIN))pal[B_ROLE.WIN]=ENERGY_COL[s.energy];
if(!s.fly&&!s.swim&&!s.flat)castShadow(b,vm,s.img,x,s.top +(s.lift||0),L,s.flip,!!s.lift,s.fade??1);
blit(b,s.img,pal,x,s.top,s.flip,L,!s.ruin,s.wy,wcol,s.fade??1,s.wk,s.cut??Infinity);
if(s.fx)townFx(b,s,x,t,L,info);
if(s.scaf!=null)drawScaffold(b,s,x,L);
if(s.kind==='bd'&&!s.ruin){
const k=inkBox(s.img,s.flip),kw=k.r - k.l + 1,kh=k.b - k.t + 1;
if(info.wantTowns)(info.towns||=[]).push({x:x + k.l,top:s.top + k.t,w:kw,h:kh,n:s.img.pixels.length,cid:s.cid});
const col=s.scaf!=null?causeColor(v,'tech',s.cid):s.key&&s.key.startsWith('tent:')?causeColor(v,'civ',s.cid):null;
if(col&&info.lights.length<76)info.lights.push([x + k.l +(kw>>1),s.top + k.t + Math.round(kh*0.25),`${col[0]},${col[1]},${col[2]}`,Math.max(4,s.img.pixels.length*0.35),0.45 + 0.15*Math.sin(t*3),1]);
}
s.sx=x;
if((s.kind==='bd'||s.kind==='cr'||s.kind==='gi')&&(s.fade??1)>0.5&&!s.pass)framed.push(s);
if(s.lid&&(s.fade??1)>0.5){
hits.push(s);
if(info.wantTowns&&(info.critters||=[]).length<4){const k=inkBox(s.img,s.flip);info.critters.push({x:x + k.l,top:s.top + k.t,w:k.r - k.l + 1});}
}
if(glowRoles.length&&info.lights.length<50)collectGlow(s,x,glowRoles,L,info);
}
if(model.land?.glowSea)seaGlow(b,vm,L,t,model.land.glowSea,model.water.glowCol||[150,255,220]);
if(info.after){for(const f of info.after)f();info.after=null;}
markFocus(b,t);
if(debugThings.onFrame)debugThings.onFrame(list,t);
}
function vehicles(list,g,v,t,M){
vehiclesOf(v.civs).forEach((q,i)=>{
const j=hashString(q.seed)%997,f=Math.floor(t*4 + j)%4,key=`vh:${q.seed}:${q.kind}:${f}`,img=memo(key,()=>squareV(drawVehicle(q.kind,q.seed,{material:q.mat,energy:q.en,hue:q.hue},f)));
const sky=q.kind==='balloon'||q.kind==='airship',wet=q.kind==='boat'||q.kind==='sub';
const id=`vh:${q.seed}`,prev=walkers.get(id);
let z=prev&&prev.zk!=null?prev.zk:sky?0.35 +((j*0.13)%0.3):0.45 +((j*0.37)%0.4),sp=null,m=0;
for(const dz of sky?[0]:[0,0.08,-0.08,0.16,-0.16,0.24]){
const z2=Math.min(1,Math.max(0.3,z + dz)),m2=Math.max(10,Math.round(V_W*scaleAt(z2)*1.4));
const s2=sky?[0,g.W - m2]:walkSpan(g,rowOf(g,z2),wet?[K.WATER]:[K.GROUND],null,m2);
if(s2&&s2[1]- s2[0]>=m2*2){z=z2;sp=s2;m=m2;break;}
}
if(!sp)return;
const dtz=prev?Math.min(0.25,Math.max(0,t - prev.t)):0;
reborn(prev,t);
const lo=sp[0],hi=Math.max(lo + 1,sp[1]- m),edge=edgeOf(g,sky?[0,g.W - 1]:sp,M,m,1,sky),rows=()=>(sky?[]:runs(g,rowOf(g,z),wet?[K.WATER]:[K.GROUND]));
const w=walk(id,j,lo,hi,(sky?4:7)*scaleAt(z),t,0,edge);
if(w.born==null)w.born=t - lastSeen>5?t - 9:enter(w,id,g,rows(),m*2,edge,lo,hi,t,sky)?t - 9:t;
if(w.away!=null){if(t<w.away){w.zk=z;w.last=[];return;}enter(w,id,g,rows(),m*2,edge,lo,hi,t,sky);}
w.zk=z;w.zs=w.zs==null?z:w.zs +(z - w.zs)*Math.min(1,dtz*1.5);
if(!sky)z=w.zs;
const ground=rowOf(g,z);
const y0=sky?Math.round(g.HZ -(0.25 +((j*0.29)%0.35))*g.H*0.5):ground,sink=wet?Math.round((m*(V_H - V_WATER[q.kind]))/ V_W):0;
const it={wid:id,y:ground - 0.2,kind:'cr',img:sized(key,img,m,[ROLE.GLOW]),gx:Math.round(w.x),top:y0 - m + 1 + sink,z,flip:!w.dir,fly:sky,swim:wet,wy:wet?y0 - 1:Infinity,fade:Math.min(1,(t - w.born)/ 1.2)};
w.f=it.fade;list.push(it);w.last=[it];
});
}
function collectGlow(s,x0,roles,L,info){
const px=s.img.pixels,n=px.length,pal=s.img.palette,step=Math.max(1,Math.round(n /(s.kind==='bd'?16:12)));
for(let y=0;y<n;y +=step)for(let x=0;x<n;x +=step){
const v=px[y][s.flip?n - 1 - x:x];
if(!roles.includes(v)||v===ROLE.EYE)continue;
const c=pal[v],a=(s.kind==='bd'?0.28*(L.night + L.twi*0.5):0.2 + 0.25*L.night)*(s.fade??1),r=Math.max(1.5,(s.kind==='bd'?4:3)*scaleAt(s.z));
if(info.lights.length<50)info.lights.push([x0 + x,s.top + y,`${c[0]},${c[1]},${c[2]}`,r,a]);
}
}
