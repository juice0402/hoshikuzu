import{makeCulture,randomBuilding,drawBuilding,MATERIALS}from '../../art/building.js';
import{civLook,civAdd,C_ROLE}from '../../art/building-civ.js';
import{drawUnder,drawDeep,UNDER_KINDS,DEEP_KINDS,DEEP_WL}from '../../art/building-under.js';
import{B_ROLE}from '../../art/building-materials.js';
import{drawTent}from '../../art/tent.js';
import{makeRng,hashString}from '../../core/rng.js';
import{ROLE}from '../../art/palette.js';
import{K}from './terrain.js';
export const MOSS=31,MOSS_L=30,MOSS_D=29,BLOOM=28;
export const MOSS_ROLES=[MOSS,MOSS_L,MOSS_D,BLOOM];
export{DEEP_WL};
function underKind(look,r){
const w={shaft:1 +(look.fns.carry||look.fns.move?2:0),vents:1 +(look.fns.warmth||look.fns.cool||look.fns.smelt?2:0),skylight:0.6 +(look.fns.light||look.glass?2:0),hut:1,gate:0.4};
let x=r.next()*Object.values(w).reduce((a,b)=>a + b,0);
for(const k of UNDER_KINDS)if((x -=w[k])<=0)return k;
return 'hut';
}
function deepSpot(g,z0,frac,h){
for(const dz of[0,0.05,-0.05,0.1,-0.1,0.16,0.22]){
const z=Math.min(0.85,Math.max(0.3,z0 + dz)),y=h.rowOf(g,z),m=Math.max(8,Math.round(64*h.scaleAt(z)*1.3));
const sp=h.span(g,y,[K.WATER]);
if(!sp||sp[1]- sp[0]<m)continue;
const x=Math.round(sp[0]+ frac*(sp[1]- sp[0]- m)),below=Math.min(g.H - 1,y + Math.round(((63 - DEEP_WL)*m)/ 64));
if([0.2,0.5,0.8].every((f)=>g.mask[below*g.W + Math.round(x + m*f)]===K.WATER))return{x,y,z};
}
return null;
}
const TENT_TICKS=400;
const youngCiv=(c,tick)=>c.state==='alive'&&tick -(c.born??-1e9)<TENT_TICKS&&!(c.techLevel>0)&&!(c.techs||[]).length;
const seabed=(img)=>({...img,pixels:img.pixels.map((row,y)=>(y<DEEP_WL - 1?row.map(()=>0):row))});
const lookMemo=new Map();
const growStage=(c,tick)=>{const age=Math.max(0,tick -(c.born??tick));return age>9000?3:age>4500?2:age>1800?1:0;};
export function civLookOf(c,tick,gk=''){
const T=c.techs||[],k=`${c.state}|${T.length}|${T[0]?.id}|${T[T.length - 1]?.id}|${c.techLevel}|${c.material}|${c.energy}|${c.habitat}|${c.home}|${c.clim}|${c.dormant!=null}|${growStage(c,tick)}`;
const id=`${gk}:${c.id}`,m=lookMemo.get(id);
if(m&&m.k===k)return m.look;
const look=civLook(c,tick);
if(lookMemo.size>300)lookMemo.clear();
lookMemo.set(id,{k,look});
return look;
}
export function buildingSlots(g,model,v,h){
const civs=v.civs,looks=new Map(civs.map((c)=>[c.id,civLookOf(c,v.tick,g.key)]));
const sig=civs.map((c)=>`${c.id}${youngCiv(c,v.tick)?'y':''}${c.state}${c.buildings}${c.floatTech?'f':''}${c.material}${Math.round(c.ruin*5)}${c.habitat}${c.techLevel}${c.energy}${c.blend?'b':''}${looks.get(c.id).sig}`).join(',');
const old=(v.oldRuins||[]).filter((o)=>o.look).slice(-1)[0]||null;
return h.memo(`bd:${g.key}:${sig}:${old?`${old.cycle}.${old.look.id}`:''}`,()=>{
const out=[],memo=h.memo;
const alive=civs.filter((c)=>c.state==='alive').sort((a,b)=>b.buildings - a.buildings||(a.id<b.id?-1:1));
const pick=[...alive.slice(0,3),...civs.filter((c)=>c.state==='ruin').slice(-1)];
const off=g.water.length>40&&!pick.some((c)=>looks.get(c.id).deep)?alive.find((c)=>looks.get(c.id).deep):null;
if(off)pick.push(off);
for(const c of pick){
const material=MATERIALS.includes(c.material)?c.material:MATERIALS[0],look=looks.get(c.id);
const tech=Math.min(6,c.techLevel??0),habitat=c.habitat||undefined;
const cul=memo(`cul:${c.cultureSeed}:${material}:${c.floatTech}:${c.hands}:${habitat}:${tech}`,()=>makeCulture(c.cultureSeed,{material,floatTech:c.floatTech,hands:c.hands,habitat,tech}));
const mach=tech>=4&&material!=='machine'?memo(`cul:${c.cultureSeed}:machine:${c.floatTech}:${c.hands}:${habitat}:${tech}`,()=>makeCulture(c.cultureSeed,{material:'machine',hue:cul.hue,floatTech:c.floatTech,hands:c.hands,habitat,tech})):null;
const n=c===off?2:c.state==='ruin'?2:Math.min(5,1 + Math.floor(c.buildings / 2));
const h0=(hashString(String(c.id))%1000)/ 1000;
for(let i=0;i<n;i++){
const r=makeRng('land-town',model.fixed.terrainSeed,c.id,i),k=h0*7 + i;
const z=0.36 +((k*0.37 + r.next()*0.08)%0.36),y=h.rowOf(g,z),w=Math.round(64*h.scaleAt(z)*1.3);
const ruin=c.state==='ruin'?Math.min(1,0.5 + c.ruin*0.5):0,base={cid:c.id,i,energy:c.energy,ruin};
if(look.deep&&g.water.length>40){
const d=deepSpot(g,c===off?0.3 + 0.05*i:z,(k*0.618)%1,h);
if(d){
const kind=i===0?'spire':DEEP_KINDS[hashString(`${c.cultureSeed}:${i}`)%DEEP_KINDS.length],key=`dp:${c.cultureSeed}:${i}:${kind}:${look.sig}`;
out.push({...base,...d,key,bd:memo(key,()=>({d:{foundation:'underwater'},img:drawDeep(cul,look,kind,`w${i}`)})),float:false,deep:true,nomad:false});
continue;
}
}
if(c===off)continue;
if(model.under){
const sp0=h.span(g,y,[K.GROUND]);
if(!sp0||sp0[1]- sp0[0]<w)continue;
const x=Math.round(sp0[0]+((k*0.618 + r.next()*0.2)%1)*(sp0[1]- sp0[0]- w)),kind=i===0?'domes':DEEP_KINDS[hashString(`${c.cultureSeed}:${i}`)%DEEP_KINDS.length],key=`sea:${c.cultureSeed}:${i}:${kind}:${look.sig}`;
out.push({...base,x,y,z,key,bd:memo(key,()=>({d:{foundation:'ground'},img:seabed(drawDeep(cul,look,kind,`w${i}`))})),float:false,deep:false,nomad:false});
continue;
}
const sp=h.span(g,y,habitat==='water'?[K.GROUND,K.WATER]:[K.GROUND]);
if(!sp||sp[1]- sp[0]<w)continue;
const x=Math.round(sp[0]+((k*0.618 + r.next()*0.2)%1)*(sp[1]- sp[0]- w));
const other=c.blend&&i%2===1?memo(`cul:${c.blend}:${material}:${c.floatTech}:${c.hands}:${habitat}:${tech}`,()=>makeCulture(c.blend,{material,floatTech:c.floatTech,hands:c.hands,habitat,tech})):null;
const cu=other||(mach&&i%3===2?mach:cul);
let key,bd;
if(look.under){
const kind=i===0?'gate':underKind(look,makeRng('civ-under-pick',c.cultureSeed,i));
key=`ud:${cu.seed}:${i}:${kind}:${look.sig}`;
bd=memo(key,()=>({d:{foundation:'ground'},img:drawUnder(cu,look,kind,`w${i}`)}));
}else if(i===0&&!other&&!look.deep&&youngCiv(c,v.tick)){
key=`tent:${c.cultureSeed}`;
bd=memo(key,()=>({d:{foundation:'ground'},img:drawTent(cu,c.cultureSeed)}));
}else{
key=`bd:${other?c.blend:c.cultureSeed}:${i}:${cu.material}:${c.floatTech}:${habitat}:${tech}:${look.sig}`;
bd=memo(key,()=>{const d=randomBuilding(cu,`w${i}`);return{d,img:drawBuilding(d,cu,civAdd(look,`w${i}`))};});
}
out.push({...base,x,y,z,key,bd,float:bd.d.foundation==='floating',nomad:c.nomad&&c.state==='alive'&&!look.under,lo:sp[0],hi:sp[1]- w});
}
}
if(old&&!model.under)oldRuinSlots(g,model,old,h,out);
return out;
});
}
function oldRuinSlots(g,model,o,h,out){
const L=o.look,material=MATERIALS.includes(L.material)?L.material:MATERIALS[0],habitat=L.habitat==='burrow'||L.habitat==='water'?undefined:L.habitat||undefined;
const c={...L,id:`old${o.cycle}`,state:'ruin',habitat,home:null,born:-1e9,dormant:null},look=civLook(c,0),tech=Math.min(6,L.techLevel||0);
const cul=h.memo(`cul:${L.cultureSeed}:${material}:${!!L.floatTech}:${L.hands}:${habitat}:${tech}`,()=>makeCulture(L.cultureSeed,{material,floatTech:!!L.floatTech,hands:L.hands,habitat,tech}));
for(let i=0;i<2;i++){
const r=makeRng('land-old-ruin',model.fixed.terrainSeed,o.cycle,i),z0=0.5 + i*0.1 + r.next()*0.08;
let z=z0,y=0,w=0,sp=null;
for(const kinds of[[K.GROUND],[K.GROUND,K.WATER]]){
for(const dz of[0,-0.06,0.06,-0.12,0.12,-0.18]){
z=Math.min(0.78,Math.max(0.36,z0 + dz));y=h.rowOf(g,z);w=Math.round(64*h.scaleAt(z)*1.3);sp=h.span(g,y,kinds);
if(sp&&sp[1]- sp[0]>=w)break;
sp=null;
}
if(sp)break;
}
if(!sp)continue;
const x=Math.round(sp[0]+((0.15 + i*0.5 + r.next()*0.3)%1)*(sp[1]- sp[0]- w));
const key=`old:${o.cycle}:${cul.seed}:${i}:${look.sig}`;
const bd=h.memo(key,()=>{const d=randomBuilding(cul,`o${i}`);return{d:{...d,foundation:'ground'},img:sunken(drawBuilding(d,cul,civAdd(look,`o${i}`)))};});
out.push({cid:c.id,i,energy:L.energy,ruin:1,old:true,x,y,z,key,bd,float:false,deep:false,nomad:false});
}
}
export function sunken(img){
const P=img.pixels,n=P.length;
let t=n,b=-1;
for(let y=0;y<n;y++)if(P[y].some((v)=>v)){if(y<t)t=y;b=y;}
if(b<0)return img;
const k=n - 1 - b + Math.max(2,Math.round((b - t + 1)*0.42)),empty=()=>P[0].map(()=>0);
return{...img,pixels:[...Array.from({length:k},empty),...P.slice(0,n - k)]};
}
const CAMP=70,GAP=4;
export function nomadCamp(s,m,t){
const u=t / CAMP +(hashString(`camp:${s.cid}:${s.i}`)%1000)/ 1000,e=Math.floor(u);
if((u - e)*CAMP>CAMP - GAP)return{away:true,e};
const f=makeRng('town-camp',s.cid,s.i,e).next()*2 - 1;
return{away:false,e,x:Math.max(s.lo,Math.min(s.hi,Math.round(s.x + f*m*1.2)))};
}
export function overgrown(key,img,ruin,memo){
const step=Math.round(ruin*4);
return memo(`ov:${key}:${step}`,()=>{
const n=img.pixels.length,src=img.pixels,px=src.map((row)=>row.slice()),k=step / 4,sd=(hashString(String(key))%997)*0.731;
const hash=(x,y)=>{const h=Math.sin((x + sd)*12.9898 +(y - sd)*78.233)*43758.5;return h - Math.floor(h);};
const vn=(x,s,o)=>{const u=x / s,i=Math.floor(u),f=u - i,a=hash(i,o),c=hash(i + 1,o);return a +(c - a)*f*f*(3 - 2*f);};
const top=new Int16Array(n).fill(-1),bot=new Int16Array(n).fill(-1);
let t=n,b=-1,l=n,r=-1;
for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(src[y][x]){if(top[x]<0)top[x]=y;bot[x]=y;if(y<t)t=y;b=y;if(x<l)l=x;if(x>r)r=x;}
const palette=img.palette.slice();
palette[MOSS]=[74,112,62];palette[MOSS_L]=[118,156,80];palette[MOSS_D]=[44,72,46];palette[BLOOM]=[226,210,150];
if(b<0)return{pixels:px,palette};
const Hb=b - t + 1,ink=(x,y)=>x>=0&&y>=0&&x<n&&y<n&&!!px[y][x];
const ntop=Int16Array.from(top);
for(let x=l;x<=r;x++){
if(top[x]<0)continue;
const loss=Math.min(Math.floor((bot[x]- top[x]+ 1)*0.4),Math.floor(Math.max(0,vn(x,3,5)- 0.35)*Hb*(0.12 + 0.16*k)));
for(let y=top[x];y<top[x]+ loss;y++)px[y][x]=0;
ntop[x]=top[x]+ loss;
while(ntop[x]<=bot[x]&&!px[ntop[x]][x])ntop[x]++;
}
for(let y=t;y<=b;y++)for(let x=l;x<=r;x++)if(px[y][x]&&px[y][x]!==ROLE.OUTLINE&&((y>0&&!px[y - 1][x]&&src[y - 1][x])||(x>0&&!px[y][x - 1]&&src[y][x - 1])||(x<n - 1&&!px[y][x + 1]&&src[y][x + 1])))px[y][x]=ROLE.OUTLINE;
const gm=Array.from({length:n},()=>new Uint8Array(n));
let fl=n,fr=-1,bw=0;
for(let x=l;x<=r;x++){if(src[b][x])bw++;if(bot[x]>=b - 1){fl=Math.min(fl,x);fr=Math.max(fr,x);}}
const spill=bw>=(r - l + 1)*0.45?2 + Math.round(k*2):0,floating=bw<=3;
for(let x=Math.max(0,Math.min(l,fl - spill));x<=Math.min(n - 1,Math.max(r,fr + spill))&&!floating;x++){
const wall=top[x]>=0&&(bot[x]>=b - 1||!spill),colB=b,colH=wall?bot[x]- top[x]+ 1:0;
const d=x<fl?fl - x:x>fr?x - fr:0;
if(!wall&&(!spill||d>spill))continue;
const gh=wall?Math.round(colH*(0.2 + 0.2*k + 0.26*(vn(x,5,2)- 0.5)))+ 1:Math.max(0,Math.round((spill - d + 1)*(1.2 + 0.6*k)+(vn(x,3,4)- 0.5)*2));
let gt=-1;
for(let y=Math.max(0,colB + 1 - gh);y<=colB;y++)if(wall?!!px[y][x]||(y>=ntop[x]&&y<=bot[x]):!px[y][x]){gm[y][x]=1;if(gt<0)gt=y;}else if(!wall&&gt>=0)break;
const blade=gt>0&&(wall||gh>=2)&&hash(x,3)<0.5?1 + Math.floor(hash(x,4)*(2 + k*1.5)):0;
for(let y=Math.max(0,gt - blade);y<gt;y++)gm[y][x]=2;
}
const earth=(q)=>q===B_ROLE.EARTH||q===B_ROLE.EARTH_D;
let deck=-1,dw=0;
if(floating)for(let y=t + 1;y<=b;y++){
let e=0,w=0;
for(let x=l;x<=r;x++)if(src[y][x]){w++;if(earth(src[y][x]))e++;}
if(e>=w*0.6&&w>dw){deck=y;dw=w;}
}
if(deck>t){
const foot=deck - 1;
for(let x=l;x<=r;x++){
if(!earth(src[deck][x]))continue;
const wall=!!src[foot][x]&&top[x]>=0&&top[x]<=foot,colH=wall?foot - top[x]+ 1:0;
const gh=wall?Math.round(colH*(0.2 + 0.2*k + 0.26*(vn(x,5,2)- 0.5)))+ 1:Math.max(0,Math.round(1 + k +(vn(x,3,4)- 0.5)*2));
let gt=-1;
for(let y=Math.max(0,foot + 1 - gh);y<=foot;y++)if(wall?!!px[y][x]||(y>=ntop[x]&&y<=foot):!px[y][x]){gm[y][x]=1;if(gt<0)gt=y;}else if(!wall&&gt>=0)break;
const blade=gt>0&&hash(x,3)<0.5?1 + Math.floor(hash(x,4)*(1.5 + k)):0;
for(let y=Math.max(0,gt - blade);y<gt;y++)if(!px[y][x]||wall)gm[y][x]=2;
if(hash(x,12)<0.35 + 0.2*k)gm[deck][x]=1;
}
}
const peek=0.34 - 0.05*step;
for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
if(gm[y][x]!==1||!src[y][x]||!px[y][x]||(y>0&&gm[y - 1][x]!==1))continue;
const cy=Math.floor(y / 3),cx=Math.floor((x +(cy%2)*2)/ 4),lx=(x +(cy%2)*2)%4,ly=y%3;
if(hash(cx,cy + 40)<peek&&lx>=1&&ly<=1&&!(lx===3&&ly===hash(cx,cy + 41)*2>>0))gm[y][x]=0;
}
const bare=floating&&deck<=t,vp=(bare?0.16:0.07)+ 0.03*step;
for(let x=l;x<=r;x++){
if(top[x]<0||ntop[x]>bot[x])continue;
if(hash(x,7)<vp&&!(x>l&&hash(x - 1,7)<vp)){
const len=2 + step + Math.floor(hash(x,8)*4)+(bare?4:0);
for(let y=ntop[x];y<ntop[x]+ len&&y<=bot[x];y++)if(px[y][x]&&!gm[y][x])px[y][x]=(y - ntop[x])%3===2?MOSS_L:MOSS_D;
}
if(hash(x,9)<0.22 + 0.12*k){if(!gm[ntop[x]][x])gm[ntop[x]][x]=1;if(ntop[x]>0&&!px[ntop[x]- 1][x]&&hash(x,10)<0.6)gm[ntop[x]- 1][x]=2;}
}
const G=(x,y)=>x>=0&&y>=0&&x<n&&y<n&&gm[y][x]>0;
for(let y=0;y<n;y++)for(let x=0;x<n;x++){
if(!gm[y][x])continue;
const up=G(x,y - 1),f=hash(x,y);
let c;
if(gm[y][x]===2)c=up?MOSS:MOSS_L;
else if(!up)c=hash(x,11)<0.06 + 0.02*step?BLOOM:MOSS_L;
else if(!G(x + 1,y)||!G(x,y + 1)&&y<b)c=MOSS_D;
else if(!G(x - 1,y))c=f<0.6?MOSS_L:MOSS;
else if(hash(x>>1,y + 60)>0.84)c=MOSS_L;
else if(y>0&&px[y - 1][x]===MOSS_L&&gm[y - 1][x]===1&&G(x,y - 2))c=MOSS_D;
else c=f<0.1?MOSS_D:MOSS;
px[y][x]=c;
}
return{pixels:px,palette};
});
}
export function townFx(b,s,x,t,L,info){
const fx=s.fx,k=s.img.pixels.length / 64,pal=s.img.palette,fade=s.fade??1,seed=(s.i??0)*0.13;
if(fade<0.3)return;
const dot=(X,Y,c,a)=>{
X=Math.round(X);Y=Math.round(Y);
if(X<0||Y<0||X>=b.W||Y>=b.H||a<=0.02)return;
const o=(Y*b.W + X)*4;b.d[o]+=(c[0]- b.d[o])*a;b.d[o + 1]+=(c[1]- b.d[o + 1])*a;b.d[o + 2]+=(c[2]- b.d[o + 2])*a;
};
const sp=pal[C_ROLE.SPORE];
if(sp)fx.spores.slice(0,6).forEach(([px,py],j)=>{
for(let q=0;q<2;q++){
const ph=(t*0.08 + j*0.37 + q*0.5 + seed)%1,X=x + px*k + Math.sin(t*0.7 + j*2.1 + q*3)*2*k,Y=s.top + py*k - ph*18*k;
const a=Math.min(1,ph*5,(1 - ph)*2.5)*0.85*fade;
dot(X,Y,sp,a);
if(q===0&&j<3&&L.night>0.3&&info.lights.length<50)info.lights.push([Math.round(X),Math.round(Y),`${sp[0]},${sp[1]},${sp[2]}`,1.8,0.3*L.night*a]);
}
});
const dc=pal[C_ROLE.DEEP];
if(fx.glows&&dc)fx.glows.forEach(([px,py,rw],j)=>{
if(info.lights.length<50)info.lights.push([Math.round(x + px*k),Math.round(s.top + py*k),`${dc[0]},${dc[1]},${dc[2]}`,Math.max(2,rw*k*0.9),(0.12 + 0.26*L.night)*fade*(0.85 + 0.15*Math.sin(t*0.5 + j*1.7))]);
});
if(fx.bubbles.length){
const wl=s.top +(fx.wl??30)*k,col=pal[B_ROLE.FOAM];
fx.bubbles.slice(0,8).forEach(([px,py],j)=>{
const y0=s.top + py*k,ph=(t*0.2 + j*0.31 + seed)%1,Y=y0 +(wl - y0)*ph,X=x + px*k + Math.sin(t*2.3 + j)*0.8;
if(Y>wl + 1)dot(X,Y,col,0.6*fade*Math.min(1,ph*6));
else{dot(X - 1,wl,col,0.5*fade);dot(X + 1,wl,col,0.5*fade);}
});
}
}
