import{drawCreature,FRAMES,isGrounded,formOf}from '../../art/creature.js';
const LOOK={look:true};
import{frogOf,butterflyOf}from '../../art/creature-plans2.js';
import{ROLE}from '../../art/palette.js';
import{hashString}from '../../core/rng.js';
import{K}from './terrain.js';
import{lifeOf,nocturnal,movesDebug,onlyDebug}from './life.js';
import{poseImg,grassAt,dustAt,sparkleAt,holeAt,printsAt,wakeAt,ringAt,splashAt,bubblesAt,bowImg,squashImg}from './acts.js';
import{inkCols,kickAt,inkAt,glowAt,liftImg,bowBackImg,mouthImg,wagImg,rollImg,flipVImg,coilImg,tongueAt,bugAt,roarAt,puffAt,toolAt,moundAt,petalAt,splashRingAt,dripAt,movesOf,MOVE_SEC,MOVE_WALK}from './moves.js';
import{causeColor}from './touch.js';
import{drawCrossings}from './crossing.js';
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const FLAPPERS=['avian','bat','insect'],SIDE_BOW=['quad','theropod','hopper','digger','insect'];
const SIDE_FORMS=['snail','myriapod','turtle','hermit'];
const sideOf=(dna)=>{const f=formOf(dna);return f?SIDE_FORMS.includes(f):SIDE_BOW.includes(dna.bodyPlan);};
const MOLE_D=0.9,MOLE_H=2.6,MOLE_U=0.7;
const LEAD_SLEEP=0.07,LEAD_MIG=0.1,WAKE_Y=0.03;
export function winterPhase(life,se){
if(!se||!se.harsh||life.winter==='stay')return 'out';
const y=se.y;
if(se.harsh(y))return 'gone';
if(life.winter==='sleep')return se.harsh(y + LEAD_SLEEP)?'leaving':se.harsh(y - WAKE_Y)?'waking':'out';
return se.harsh(y + LEAD_MIG)?'leaving':'out';
}
export const kidScale=(k)=>0.6 + 0.4*cl(k??1);
const known=new Set(),arrivals=new Map(),drawn=new Map(),ghosts=new Map(),holes=new Map(),prints=[];
const GHOSTS=3;
export const ghostActive=(lid)=>ghosts.has(lid);
export const ghostOf=(lid)=>ghosts.get(lid)?.l||null;
export const debugLife={arrivals,ghosts,holes,prints};
function steer(w,tx,t){
if(Math.abs(tx - w.x)>3){const d=tx>w.x;if(d!==w.dir&&t -(w.turnT??-9)>0.8){w.dir=d;w.turnT=t;}}
w.next=Math.max(w.next??0,t + 3);
return Math.abs(tx - w.x)<=2;
}
function swimPhase(rnd,id,i,t,deep,leap){
const P=15 + rnd(id,`sw${i}`)*12,u=((t + rnd(id,`sp${i}`)*P)%P)/ P,JL=1.4 / P;
let d=0,jump=0,ring=null,splash=null;
if(deep&&u>=0.62&&u<0.86)d=u<0.67?(u - 0.62)/ 0.05:u>0.81?(0.86 - u)/ 0.05:1;
if(leap&&u>=0.3&&u<0.3 + JL)jump=Math.sin((Math.PI*(u - 0.3))/ JL);
for(const[e,sp]of[...(deep?[[0.645,0],[0.835,0]]:[]),...(leap?[[0.3,1],[0.3 + JL,1]]:[])]){
const a=(u - e)*P;
if(a>=0&&a<1.4){ring=a;if(sp&&a<0.7)splash=a;}
}
return{d,jump,ring,splash};
}
function riderTop(host,hostFlip,rider,riderFlip,ro,top,grow,mi,m2){
const H=inkCols(host),R=inkCols(rider);
if(R.b<0||H.b<0)return grow?top + Math.round(mi*0.38):top - Math.round(m2*0.55);
if(grow)return Math.max(top + Math.round(mi*0.38),top + H.t - R.t);
let back=null;
for(let c=R.l;c<=R.r;c++){
const sc=ro +(riderFlip?R.n - 1 - c:c),hc=hostFlip?H.n - 1 - sc:sc;
if(hc<0||hc>=H.n||H.top[hc]<0)continue;
if(back==null||H.top[hc]<back)back=H.top[hc];
}
return top +(back??H.t)- R.b;
}
const mounds=[];
const roars=[];
let quake0=0,quakeAt=-1e9,lastSpecial=-1e9;
const PERCH_KIND={perch:['bd','gi','st','tr','pl'],flower:['pl'],hang:['bd','gi','st','pl']};
const SHELTER_KIND=['bd','gi','st','tr','pl'];
const PERCH_Z=0.48;
const kindOf=(it)=>it.kind||(String(it.pid||'').startsWith('pl:')?'pl':'');
const colOf=(it,I,c)=>it.gx +(it.flip?I.n - 1 - c:c);
function spotFor(k,list,x,z,mi,mAt=null,free=null){
let best=null,bd=Infinity;
if(!mAt&&z<PERCH_Z)return null;
for(const it of list){
const kd=kindOf(it);
if(it.kind==='cr'||!PERCH_KIND[k].includes(kd)||(!mAt&&Math.abs((it.z??0)- z)>0.2))continue;
if((it.z??z)<PERCH_Z)continue;
const I=inkCols(it.img),ih=I.b - I.t + 1;
if(mAt)mi=mAt(it.z??z);
if(I.b<0||(k==='perch'&&ih<mi*(kd==='pl'?0.25:0.45))||(k==='flower'&&ih<3))continue;
let sx,sy,side=0;
if(k==='hang'){
if(ih<mi*0.6)continue;
const px=it.img.pixels,lim=I.t + Math.round(ih*0.6),ext=(y)=>{let a=-1,c=-1;for(let q=0;q<I.n;q++)if(px[y][q]){if(a<0)a=q;c=q;}return[a,c];};
let wy=-1,wl=0,wr=-1;
for(let y=I.t;y<=lim;y++){const[a,c]=ext(y);if(a>=0&&c - a>=wr - wl){wy=y;wl=a;wr=c;}}
if(wy<0||it.y -(it.top + wy)<mi*0.6)continue;
const below=Math.min(I.b,wy + Math.round(mi*0.7)),okR=[...Array(below - wy)].every((_,q)=>ext(wy + 1 + q)[1]<=wr),okL=[...Array(below - wy)].every((_,q)=>{const e=ext(wy + 1 + q)[0];return e<0||e>=wl;});
if(!okR&&!okL)continue;
const right=okR?!it.flip:it.flip;
sx=right?colOf(it,I,it.flip?wl:wr)+ 1:colOf(it,I,it.flip?wr:wl)- 1;sy=it.top + wy;side=right?1:-1;
}else{
const c=Math.round((I.l + I.r)/ 2);
if(I.top[c]<0)continue;
sx=colOf(it,I,c);sy=it.top + I.top[c];
}
if(free&&!free(sx - mi / 2,it.z??z,mi*1.2))continue;
const d=Math.abs(sx - x)+(kd==='pl'&&k==='perch'?40:0);
if(d<130&&d<bd){bd=d;best={pid:it.pid,x:sx,y:sy,y0:it.y,side,z:mAt?it.z:null};}
}
return best;
}
function shelterFor(list,x,z,m,lo,hi){
let best=null,bd=Infinity;
for(const it of list){
if(it.kind==='cr'||!SHELTER_KIND.includes(kindOf(it))||Math.abs((it.z??0)- z)>0.1)continue;
const I=inkCols(it.img);
if(I.b<0||I.b - I.t + 1<m*0.55)continue;
const L0=colOf(it,I,it.flip?I.r:I.l),R0=colOf(it,I,it.flip?I.l:I.r);
for(const tx of[L0 - Math.round(m*0.8),R0 - Math.round(m*0.2)]){if(tx<lo||tx>hi)continue;const d=Math.abs(tx - x);if(d<90&&d<bd){bd=d;best={x:tx,pid:it.pid};}}
}
return best;
}
const ease=(u)=>{const x=cl(u);return x*x*(3 - 2*x);};
function clearAround(walkers,self,x,z,r){
for(const[,o]of walkers){if(o===self||!o.last)continue;for(const it of o.last)if(Math.abs((it.z??0)- z)<0.12&&Math.abs(it.gx - x)<r)return false;}
return true;
}
export function drawCritters(b,list,g,cam,model,v,L,t,info,h,quiet){
const{walkers,walk,enter,edgeOf,walkSpan,runs,rowOf,scaleAt,memo,sized,reborn,rnd,lookDna}=h;
const se=info.season,soil=model.ground.soil,grassC=model.ground.grass;
const qk=info.quake||0;if(qk>0.25&&quake0<=0.25&&!quiet)quakeAt=t;quake0=qk;
const forced=movesDebug(),wx=info.wx||{},later=(info.after=[]);
let movers=0;for(const[,o]of walkers)if(o.act&&o.act.mv&&t<o.act.until&&Math.abs(o.t - t)<1)movers++;
const pidSet=new Set();for(const it of list)if(it.pid)pidSet.add(it.pid);
for(let k=mounds.length - 1;k>=0;k--){const mo=mounds[k],age=t - mo.t;if(age>24||age<0||quiet){mounds.splice(k,1);continue;}moundAt(b,cam.x(mo.gx,mo.z),mo.y,mo.w,Math.max(1,Math.round(mo.h*cl((24 - age)/ 6))),L,soil);}
const W=model.where||{id:'r1',kind:'land',band:'t'},COASTOF={p:'r4',t:'r5',e:'r6'},LANDOF={p:'r0',t:'r1',e:'r2'},seaNear=model.water.cover>0.2;
const locMemo=new Map(),local=(l)=>{let n=locMemo.get(l);if(n==null){n=local0(l);locMemo.set(l,n);}return n;};
const local0=(l)=>{
const P=l.pops,aq=l.traits.aquatic>0.55,all=Object.values(P).reduce((a,x)=>a + x,0);
let n=P[W.id]||0;
if(W.kind==='land'||W.kind==='rare')n +=(P[COASTOF[W.band]]||0)*0.6 +(W.kind==='rare'?(P[LANDOF[W.band]]||0)*0.4:0)+(seaNear&&aq?(P.r3||0)*0.6:0);
else if(W.kind==='coast')n +=(P[LANDOF[W.band]]||0)*0.6 +(P.r3||0)*(aq?0.7:0.05);
else n +=(P[COASTOF[W.band]]||0)*0.5 +(P.r7||0)*0.1;
return n + all*0.03;
};
const nNow=(l)=>{const herd=l.traits.meat<0.3&&(l.genome?.cooperation??0)>0.35;return Math.max(1,Math.min(herd?4:3,Math.round(Math.log10(local(l)+ 1))+(herd?1:0)));};
const lifeMemo=new Map(),lifeAt=(l)=>{let x=lifeMemo.get(l.id);if(!x){const life=lifeOf(l,nNow(l));x={life,wp:winterPhase(life,se)};lifeMemo.set(l.id,x);}return x;};
const riders=v.lineages.filter((l)=>l.host&&l.traits.size<0.45&&v.lineages.some((o)=>o.id===l.host&&o.traits.size>l.traits.size));
const hereAll=v.lineages.filter((l)=>local(l)>=1&&!riders.includes(l)).sort((a,c)=>local(c)- local(a)||(a.id<c.id?-1:1));
if(quiet){known.clear();arrivals.clear();ghosts.clear();drawn.clear();}
if(known.size>400){const ids=new Set(v.lineages.map((o)=>o.id));for(const id of known)if(!ids.has(id))known.delete(id);}
for(const l of hereAll)if(!known.has(l.id)){known.add(l.id);if(!quiet)arrivals.set(l.id,t);}
for(const[lid,t0]of arrivals)if(t - t0>60)arrivals.delete(lid);
const here=hereAll.filter((l)=>lifeAt(l).wp!=='gone');
const only=onlyDebug();
const picks=only.length?here.filter((l)=>only.includes(formOf(l.dna)||l.dna.bodyPlan)||only.includes(l.id)).slice(0,3):here.slice(0,2),hunter=only.length?null:here.find((l)=>l.traits.meat>0.55&&!picks.includes(l));
if(hunter)picks.push(hunter);
const rest=here.filter((l)=>!picks.includes(l));
if(rest.length&&!only.length)picks.push(rest[Math.floor(t / 40)%rest.length]);
const arr=only.length?null:here.find((l)=>arrivals.has(l.id)&&!picks.includes(l));
if(arr)picks.push(arr);
if(t%180<25&&!only.length){const rares=v.lineages.filter((l)=>!picks.includes(l)&&!riders.includes(l)&&l.pop>=1&&lifeAt(l).wp!=='gone').sort((a,c)=>a.pop - c.pop||(a.id<c.id?-1:1));if(rares.length)picks.push(rares[Math.floor(t / 180)%Math.min(3,rares.length)]);}
if(!quiet)for(const[lid,d]of drawn)if(ghosts.size<GHOSTS&&t - d.t<1.5&&!ghosts.has(lid)&&!v.lineages.some((o)=>o.id===lid))ghosts.set(lid,{l:d.l,t0:t});
for(const[lid,d]of drawn)if(t - d.t>3)drawn.delete(lid);
for(const[lid,gh]of ghosts)if(t - gh.t0>25)ghosts.delete(lid);
const todo=[...[...ghosts.values()].map((gh)=>({l:gh.l,ghost:gh})),...picks.map((l)=>({l}))];
const snowAt=(gx,y)=>!!(g.snowy&&g.snowy[y*g.W + Math.max(0,Math.min(g.W - 1,gx))]);
let nh=0;
for(const l of hereAll){
const{life,wp}=lifeAt(l);
if(life.winter!=='sleep'||(wp!=='gone'&&wp!=='waking'&&wp!=='leaving'))continue;
let ho=holes.get(l.id);
if(!ho&&wp==='gone'&&nh<4){
const j=hashString(`${l.id}:0`)%997,z=0.4 +((j*0.371)%1)*0.55,m0=Math.max(6,Math.round(32*scaleAt(z))),sp=walkSpan(g,rowOf(g,z),[K.GROUND,K.ICE],null,m0);
if(sp){ho={gx:Math.round(sp[0]+((j*0.618)%1)*Math.max(1,sp[1]- sp[0]- m0))+(m0>>1),z,m:m0,dug:t};holes.set(l.id,ho);}
}
if(ho)nh++;
if(ho&&(wp==='gone'||(wp==='waking'&&t -(ho.out??t)<2.5)||(wp==='leaving'&&t>ho.dug)))holeAt(b,cam.x(ho.gx,ho.z),rowOf(g,ho.z),ho.m,L);
}
for(const[lid,ho]of holes){const l=hereAll.find((o)=>o.id===lid);if(!l||lifeAt(l).wp==='out')holes.delete(lid);}
if(se&&se.snow>0.05)printsAt(b,prints,t,null,snowAt);
while(prints.length&&(prints.length>160||t - prints[0].t>14||prints[0].t>t))prints.shift();
let count=0;
const nests=h.traceSlots(g,model,v).filter((s)=>s.kind==='mound'||s.kind==='nest');
for(const{l,ghost}of todo){
const{life,wp}=ghost?{life:{winter:'stay',social:'solo',count:1},wp:'out'}:lifeAt(l);
const id=`${l.id}:0`,j=hashString(id)%997,prev=walkers.get(id),px=prev?prev.x:null;
if(!prev&&wp==='leaving'&&t - h.lastSeen<=5)continue;
const fly=l.traits.buoyancy>0.5||l.dna.bodyPlan==='floater'||(info.under&&l.traits.aquatic>0.45),swim=!fly&&l.traits.aquatic>0.55&&g.water.length>40;
const kinds=swim?[K.WATER]:[K.GROUND,K.ICE];
const paddle=swim||(fly&&info.under&&l.traits.aquatic>0.45&&l.traits.buoyancy<=0.5&&l.dna.bodyPlan!=='floater');
const deep=swim&&l.traits.aquatic>0.7,leap=swim&&l.traits.aquatic>0.65&&(l.traits.legs??0)<0.2;
const plan=l.dna.bodyPlan,bouncy=plan==='hopper'||plan==='fluff';
const planK=plan==='hopper'?(frogOf(l.dna)?1.3:1.15):1;
const flap=!paddle&&fly&&FLAPPERS.includes(plan),fishy=plan==='fish';
const motion=paddle?'swim':flap?'flap':null;
const myNests=fly||swim?[]:nests.filter((s)=>s.seed.startsWith(`${l.dna.seed}:`));
let z=prev&&prev.zk!=null?prev.zk:myNests.length?Math.min(1,myNests[j%myNests.length].z + 0.03):j%4===3?0.26 +((j*0.21)%0.2):0.58 +((j*0.371)%1)*0.42,sp=null,m=0;
for(const need of fly?[0]:[2.2,1.3]){
for(const dz of fly?[0]:[0,0.06,-0.06,0.12,-0.12,0.2,-0.2,0.3,-0.3]){
const z2=Math.min(1,Math.max(0.26,z + dz)),m2=Math.max(6,Math.round(32*scaleAt(z2)));
const s2=fly?[0,g.W - 1]:walkSpan(g,rowOf(g,z2),kinds,px,m2);
if(s2&&(fly||s2[1]- s2[0]>=m2*need)){z=z2;sp=s2;m=m2;break;}
}
if(sp)break;
}
if(!sp)continue;
const dtz=prev?Math.min(0.25,Math.max(0,t - prev.t)):0;
reborn(prev,t);
const lo0=sp[0],hi0=Math.max(lo0 + 1,sp[1]- m);
const nest=myNests.map((s)=>({x:s.x -(m>>1),z:s.z})).filter((s)=>Math.abs(s.z - z)<0.12&&s.x>=lo0 - 2&&s.x<=hi0 + 2).sort((a,c)=>Math.abs(a.z - z)- Math.abs(c.z - z))[0]||null;
const colony=life.social==='colony'&&nest&&!ghost;
let n=ghost?1:Math.max(1,Math.min(only.length?(only.includes('solo')?1:2):8,life.count));
let lo=lo0,hi=hi0;
if(colony){lo=Math.max(lo0,nest.x - m*3);hi=Math.min(hi0,nest.x + m*3);if(hi - lo<m){lo=lo0;hi=hi0;}}
let edge=edgeOf(g,sp,cam.M,Math.max(m,prev?.ms??0),n +(se&&se.kid!=null?2:0),fly);
if(colony||(wp==='leaving'&&life.winter==='sleep'))edge={...edge,l:false,r:false};
let speed=(3 +((j*7)%5)*1.4)*scaleAt(z);
if(!fly&&hi - lo<m*1.2)speed*=Math.max(0.25,(hi - lo)/(m*1.2));
if(se&&se.winter>0.05&&!fly&&!swim)speed*=1 - 0.35*cl(se.winter*2);
const sleepy=L.night>0.55&&!nocturnal(l)&&rnd(l.id,'sleepy')<0.85&&!ghost;
if(sleepy&&(fly||swim))speed*=0.4;
let chase=false;
if(prev&&prev.away==null&&!ghost&&wp==='out'){
let want=null,wd=0,ox=0,hunt=false;
const huntOn=(t + rnd(l.id,'hph')*40)%40<24&&!(plan==='bat'&&L.day>0.45);
for(const[,o]of walkers){
if(o===prev||o.lid===l.id||o.z==null||o.away!=null||o.rest||Math.abs(o.z - z)>0.15||Math.abs(o.t - t)>1)continue;
const dx=o.x - prev.x,dist=Math.abs(dx);
if(l.traits.meat>0.55&&o.meat<0.45&&dist<90&&!sleepy&&huntOn){want=dx>0;wd=dist;ox=o.x;hunt=true;speed*=1.7;break;}
if(o.meat>0.55&&l.traits.meat<0.45&&dist<45){want=dx<0;wd=dist;speed*=1.5;break;}
if((o.sz??0)>(l.traits.size??0.4)*1.8&&(o.sz??0)>0.5&&l.traits.meat<0.45&&dist<26&&o.lid!==l.host){want=dx<0;wd=dist;speed*=1.4;break;}
}
const wall=(want?(edge.r?Infinity:hi - prev.x):(edge.l?Infinity:prev.x - lo))<Math.max(m,12)||(hunt&&(want?ox>hi:ox<lo));
if(want!=null&&want!==prev.dir&&!wall&&wd>(hunt?Math.max(m,12):4)&&t -(prev.turnT??-9)>(hunt?2:0.8)){prev.dir=want;prev.turnT=t;}
for(const rr of roars)if(want==null&&t - rr.t<2.2&&rr.w!==prev&&Math.abs(rr.z - z)<0.15&&Math.abs(rr.x - prev.x)<rr.r&&l.traits.meat<0.7){want=prev.x>rr.x;wd=Math.abs(rr.x - prev.x);speed*=1.6;}
chase=want!=null;
if(chase&&!prev.chase&&want!==(l.traits.meat>0.55))prev.fleeAt=t;
prev.chase=chase;
}
let act=prev&&prev.act&&t<prev.act.until&&!chase&&!ghost&&wp==='out'?prev.act:null;
const frog=plan==='hopper'&&frogOf(l.dna),form=formOf(l.dna),cands=ghost?[]:movesOf(l.dna,l.traits,{fly,swim,frog,butterfly:plan==='insect'&&butterflyOf(l.dna),form});
const front0=prev?Math.round(prev.x +(prev.dir?m*0.9:m*0.1)):0;
const moleIdle=(tt)=>{const C=15,ph=(tt + rnd(id,'mo0')*C)%C;return ph<C - MOLE_D - MOLE_H - MOLE_U - 0.3;};
const free=(x2,z2,r)=>clearAround(walkers,prev,x2,z2,r),roomy=()=>!prev||clearAround(walkers,prev,prev.x,z,m*1.4);
const sx0=prev?cam.x(prev.x,z):0,inView=(r=0)=>!!prev&&sx0>=2 + r&&sx0 + m<=b.W - 2 - r;
const pad=Math.round(b.W*0.1),visW=Math.min(b.W,cam.x(hi + m,z))- Math.max(0,cam.x(lo,z));
const inner=(r=0)=>(visW<pad*2 + m + 4?inView(r):inView(Math.max(r,pad)));
const okMove=(k)=>(fly||k==='perch'||k==='flower'||k==='hang'||inner(k==='court'?m*1.3:k==='tag'?m:0))&&(k==='mound'?moleIdle(t)&&moleIdle(t + MOVE_SEC.mound)&&roomy():k==='perch'||k==='flower'||k==='hang'?!!spotFor(k,list,front0,z,m,fly?(zz)=>Math.max(6,Math.round(32*scaleAt(zz))):null,free):['roar','tool','coil','tongue','preen','wag','stretch','flick','hide','ink'].includes(k)?roomy():k==='court'||k==='tag'?n>=2:true);
const startMove=(k,extra={})=>{const dur=MOVE_SEC[k];prev.lastMv=k;if(cands.includes(k))prev.lastSp=k;prev.mvAt=prev.mvAt||{};prev.mvAt[k]=t;return{k,t0:t,until:t + dur,mv:cands.includes(k),...extra};};
const qNew=quakeAt>(prev?.qk??-1e9)&&t - quakeAt<2,qAgain=qk>0.25&&prev&&prev.qk!=null&&t - prev.qkT>6 + rnd(id,`qa${Math.floor(prev.qkT)}`)*3;
if(prev&&!ghost&&wp==='out'&&!swim&&!fly&&(qNew||qAgain||(qk>0.25&&prev.qk==null&&!quiet))){prev.qk=quakeAt;prev.qkT=t;const d0=rnd(id,`qd${Math.round(t*10)}`)*0.4;act={k:'startle',t0:t + d0,until:t + d0 + MOVE_SEC.startle,run:(()=>{const nr=prev.x + m / 2>(lo0 + hi0 + m)/ 2;return(nr?edge.r:edge.l)?nr:!nr;})()};}
if(prev&&!chase&&!ghost&&wp==='out'&&!fly&&!swim){
if(sleepy)act=act&&act.k==='rest'?act:{k:'rest',until:t + 1e9};
else if(act&&act.k==='rest')act=null;
if(act&&act.k==='shelter'&&(wx.rain??0)<0.2)act=null;
if(!act&&t>=(prev.actNext??0)){
prev.ak=(prev.ak||0)+ 1;
const r=rnd(id,`act${prev.ak}`),r2=rnd(id,`ad${prev.ak}`),rs=rnd(id,`as${prev.ak}`),row=rowOf(g,prev.zs??z),front=Math.round(prev.x +(prev.dir?m*0.9:m*0.1));
prev.actNext=t + 3 + r2*5;
const cell=(x,y)=>g.mask[Math.min(g.H - 1,Math.max(0,y))*g.W + Math.min(g.W - 1,Math.max(0,x))];
const water=[0,1,2,-1,3].some((dy)=>[0,2,4,-1].some((dx)=>cell(front +(prev.dir?dx:-dx),row + dy)===K.WATER));
const fi=row*g.W + Math.min(g.W - 1,Math.max(0,front)),grass=g.cls&&g.cls[fi]===4&&!snowAt(front,row);
const grazer=l.traits.meat<0.3&&(l.genome?.photo??0)<0.5;
const waterTx=()=>{if(water)return null;for(let d=2;d<80;d++)for(const sg of[1,-1]){const x2=Math.round(prev.x + m / 2 + sg*d);if([0,1,2].some((dy)=>cell(x2,row + dy)===K.WATER)){const tx=sg>0?x2 - Math.round(m*0.9):x2 - Math.round(m*0.1);return tx>=lo&&tx<=hi?tx:null;}}return null;};
const wtx=waterTx();
const hot=(wx.heat??0)>0.4||(se&&se.summer>0.55&&L.day>0.7&&(model.temp??15)>22),snowy=se&&se.snow>0.3&&snowAt(front,row),spring=se&&(se.spring>0.35||(se.kid!=null&&se.kid<0.35));
const skyEv=info.aurora>0.25||(wx.mutate??0)>0.3||(info.crisis?.kind==='asteroid'&&L.night>0.4)?0.8:L.night>0.6&&(info.moons||[]).length?0.2:0;
const pickSpecial=()=>{const cs=cands.filter((k)=>k!==prev.lastSp&&t -(prev.mvAt?.[k]??-1e9)>30&&okMove(k));return cs.length?cs[Math.floor(rs*7.3*cs.length)%cs.length]:null;};
const fks=forced.filter((k)=>(cands.includes(k)||!['perch','preen','coil','flick','tongue','hang','roll','roar','flower','mound','wag','stretch','tool','hide','ink','glow'].includes(k))&&okMove(k)&&(k!=='bathe'||water||wtx!=null)),fk=fks.find((k)=>k!==prev.lastMv)||fks[0];
if(fk){act=startMove(fk);prev.actNext=act.until + 0.5;}else if(forced.length)prev.actNext=t + 1;
else if((wx.rain??0)>0.3&&rs<0.8)act=startMove('shelter');
else if((water||wtx!=null)&&hot&&rs<0.7&&inner())act=startMove('bathe');
else if(water&&r<0.6)act={k:'drink',until:t + 2.5 + r2*2};
else if(grazer&&grass&&r<0.65)act={k:'eat',until:t + 3 + r2*3};
else if(nest&&l.traits.builder>0.45&&r<0.8)act={k:'build',until:t + 25,tx:nest.x,stay:7 + r2*5};
else if(n>=2&&r>0.8)act={k:'play',t0:t,until:t + 2.4};
else if(skyEv&&rs<skyEv*0.7&&inner())act=startMove('gaze');
else if(snowy&&rs<0.5)act=startMove('frolic');
else if(t - lastSpecial<4){}
else if(n>=2&&spring&&rs<0.16&&t -(prev.mvAt?.court??-1e9)>45&&okMove('court')){act=startMove('court');lastSpecial=t;}
else if(n>=2&&rs<0.1&&t -(prev.mvAt?.tag??-1e9)>30&&okMove('tag')){act=startMove('tag');lastSpecial=t;}
else if(cands.length&&movers<3&&rs<0.32){const k=pickSpecial();if(k){act=startMove(k);movers++;lastSpecial=t;}}
if(act&&act.k==='bathe'&&!water&&wtx!=null){act.tx=wtx;act.until=t + 25;}
if(act&&act.k==='shelter'){const sh=shelterFor(list,prev.x,z,m,lo,hi);act.tx=sh?sh.x:null;act.until=t + MOVE_SEC.shelter;}
if(act&&(act.k==='perch'||act.k==='hang'||act.k==='flower')){act.spot=spotFor(act.k,list,front,z,m,null,free);if(!act.spot)act=null;}
}
}
if(prev&&!chase&&!ghost&&wp==='out'&&fly&&!info.under&&!act&&t>=(prev.actNext??0)){
prev.ak=(prev.ak||0)+ 1;
const rs=rnd(id,`as${prev.ak}`),x0=prev.x + m / 2;
prev.actNext=t + 4 + rnd(id,`ad${prev.ak}`)*5;
const fk=forced.find((k)=>cands.includes(k)&&(k==='perch'||k==='hang'||k==='flower')),dayBat=plan==='bat'&&L.day>0.45;
const pf=cands.find((c)=>c==='perch'||c==='flower'),k=fk||(dayBat&&rs<0.85?'hang':pf&&movers<3&&rs<0.4&&t - lastSpecial>=4&&t -(prev.mvAt?.[pf]??-1e9)>25?pf:null);
const mAt=(zz)=>Math.max(6,Math.round(32*scaleAt(zz)));
const free=(x2,z2,r)=>clearAround(walkers,prev,x2,z2,r),spot=k&&cands.includes(k)?spotFor(k,list,x0,z,m,mAt,free)||(k==='hang'?spotFor('perch',list,x0,z,m,mAt,free):null):null;
if(spot){act=startMove(k,{spot});if(k==='hang'&&!fk)act.until=t +(dayBat?60 + rs*60:MOVE_SEC.hang);prev.actNext=act.until + 1;movers++;if(k!=='hang')lastSpecial=t;}
else if(cands.includes('glow')&&(forced.includes('glow')||(movers<3&&rs<0.35 + L.night*0.3&&t - lastSpecial>=4&&t -(prev.mvAt?.glow??-1e9)>30))){act=startMove('glow');prev.actNext=act.until + 1;movers++;lastSpecial=t;}
}
if(act&&act.spot&&!pidSet.has(act.spot.pid)&&act.until - t>1.6)act.until=t + 1.6;
if(act&&act.k==='hang'&&L.day<0.3&&act.until - t>1.6)act.until=t + 1.6;
if(prev){prev.act=act;prev.rest=act&&act.k==='rest';prev.sz=l.traits.size;}
let target=null,hold=false,migSide=null,hx=null;
if(act&&prev){
const age=t -(act.t0??t);
if(act.k==='build'){if(Math.abs(prev.x - act.tx)<=2){if(!act.at){act.at=t;act.until=t + act.stay;}hold=true;}else target=act.tx;}
else if(act.k==='shelter'){if(act.tx!=null&&Math.abs(prev.x - act.tx)>2)target=act.tx;else hold=true;}
else if(act.k==='bathe'&&act.tx!=null&&!act.at){if(Math.abs(prev.x - act.tx)>2)target=act.tx;else{act.at=act.t0=t;act.until=t + MOVE_SEC.bathe;hold=true;}}
else if(act.k==='startle'){if(age<0.9)hold=true;else{if(!act.ran){act.ran=true;if(prev.dir!==act.run){prev.dir=act.run;prev.turnT=t;}}speed*=2.8;}}
else if(act.k==='tag'){
speed*=2.4;
const sxx=cam.x(prev.x,z),wallV=prev.dir?sxx + m>=b.W - 3:sxx<=3;
if(act.d0==null){const fx1=prev.fx?.[1]??prev.x,away=fx1<=prev.x,room=(d2)=>(d2?b.W - sxx - m:sxx);act.d0=room(away)>=m*2?away:!away;act.g0=Math.max(0.95,Math.min(1.6,Math.abs(fx1 - prev.x)/ m));if(prev.dir!==act.d0){prev.dir=act.d0;prev.turnT=t;}}
if(!act.flip&&(age>MOVE_SEC.tag / 2||(wallV&&age>0.6))){act.flip=true;act.fT=age;prev.dir=!prev.dir;prev.turnT=t;}else if(act.flip&&wallV&&age>act.fT + 0.8)act.until=t;
}
else if(act.k==='roll')speed*=1.3;
else if(act.k==='frolic')speed*=1.15;
else if(act.k==='court'){
hold=true;
if(act.side==null){act.side=(prev.fx?.[1]??prev.x - m)>prev.x;if(prev.dir!==act.side){prev.dir=act.side;prev.turnT=t;}}
const sp=age>2.6&&age<3.0;if(sp!==!!act.spin){act.spin=sp;prev.dir=sp?!act.side:act.side;prev.turnT=t;}
}
else if(!MOVE_WALK.has(act.k))hold=true;
}
if(wp==='leaving'&&life.winter==='sleep'){
hold=false;target=hx=nest?nest.x:Math.round(lo0 +((j*0.618)%1)*(hi0 - lo0));
}
if((wp==='leaving'&&life.winter==='migrate')||ghost){
migSide=edge.l&&edge.r?(j%2?'r':'l'):edge.l?'l':edge.r?'r':null;
hold=false;speed*=1.25;
if(migSide)target=migSide==='l'?-1e6:1e6;
else if(prev&&prev.goAt==null)prev.goAt=t;
}
if(prev&&prev.dug!=null)hold=true;
if(target!=null&&prev)steer(prev,target,t);
const w=walk(id,j,lo,hi,hold?0:speed,t,swim?m*(fishy?0.5:0.38):0,edge);
const rows=()=>(fly?[]:runs(g,rowOf(g,z),kinds));
const ho=holes.get(l.id);
if(!prev&&wp==='waking'&&ho){w.x=Math.max(lo,Math.min(hi,ho.gx -(m>>1)));w.born=t;w.fx=[];ho.out=t;w.wake=t;}
const arrive=arrivals.get(l.id);
if(w.born==null){
if(t - h.lastSeen>5)w.born=t - 9;
else{
const side=enter(w,id,g,rows(),m*2,edge,lo,hi,t,fly);
w.born=side?t - 9:t;if(side)w.ent=t;
if(arrive!=null&&swim){w.sink=m*1.3;w.born=t;}
if(arrive!=null&&fly){w.drop=t;w.born=t;}
}
}
if(w.away!=null){if(t<w.away||wp!=='out'||ghost){w.zk=z;w.last=[];if(ghost)ghosts.delete(l.id);continue;}if(enter(w,id,g,rows(),m*2,edge,lo,hi,t,fly))w.ent=t;}
w.zk=z;w.zs=w.zs==null?z:w.zs +(z - w.zs)*Math.min(1,dtz*1.5);
const zd=fly?z:w.zs;
let fade=Math.min(1,(t - w.born)/ 1.2);
const goP=w.goAt!=null?cl((t - w.goAt)/ 6):0;
if(goP>=1){w.last=[];if(ghost)ghosts.delete(l.id);continue;}
if(w.goAt!=null&&wp==='out'&&!ghost)w.goAt=null;
fade=Math.min(fade,1 - goP);
w.f=fade;
w.z=zd;w.lid=l.id;w.meat=l.traits.meat;w.last=[];w.ms=0;w.fx=w.fx||[];w.fv=w.fv||[];w.fd=w.fd||[];w.lx=w.lx||[];w.dg=w.dg||[];w.cs=w.cs||[];
if(hx!=null&&Math.abs(w.x - hx)<=2&&w.dg[0]==null){w.dg[0]=t;w.dug=t;holes.set(l.id,{gx:Math.round(hx +(m>>1)),z:zd,m,dug:t + 2});}
const kids=!ghost&&se&&se.kid!=null&&wp==='out'&&!only.length?(life.social==='herd'||life.social==='colony'?2:1):0,ks=se?kidScale(se.kid):1;
const total=n + kids,line=(wp==='leaving'&&life.winter==='migrate')||ghost;
const playing=act&&act.k==='play'?t - act.t0:-1,hop=playing>=1.2&&playing<1.6;
if(!ghost&&fade>0.3)drawn.set(l.id,{l,t});
for(let i=0;i<Math.max(total,w.fv.length);i++){
const kid=i>=n&&i<total,kk=kid?ks:1;
const zt=fly?zd:Math.min(1,Math.max(0.26,zd +(i?((i%2?1:-1)*0.04*Math.ceil(i / 2)):0)+(life.social==='pair'&&i===1?0.05:0)));
const zt2=act&&(act.k==='court'||act.k==='tag')&&i===1&&!fly?zd:zt;
w.fz=w.fz||[];
const zi0=fly||!i?zt:(w.fz[i]=w.fz[i]==null||!prev?zt2:w.fz[i]+(zt2 - w.fz[i])*Math.min(1,dtz*1.5));
const pu=i===0&&act&&act.spot&&(act.k==='perch'||act.k==='flower'||act.k==='hang')&&wp==='out'&&!ghost?Math.min(ease((t - act.t0)/(act.T??1.6)),ease((act.until - t)/(act.T??1.6))):0;
const zi=fly?zi0 +(act&&act.spot&&act.spot.z!=null?(act.spot.z - zi0)*pu:0):Math.max(0.2,zi0 - goP*(swim?0.18:0.3)),sci=scaleAt(zi),mi=Math.max(4,Math.round(32*sci*kk*planK*(1 + 0.1*(l.dna.grow||0)))),ground=rowOf(g,zi);
const y0=fly?Math.round(g.HZ -(0.12 +(((j + i*37)*0.29)%0.4))*g.H*0.9*sci):ground;
let x=Math.round(w.x),dir=w.dir;
if(i){
let tx=w.x +(w.dir?-1:1)*i*mi*(line?0.7:0.85)/ kk;
if(life.social==='pair'&&i===1)tx=w.x +(w.dir?-1:1)*mi*0.45;
if(kid)tx=w.x +(w.dir?-1:1)*(Math.min(n,2)*0.85 +(i - n)*0.55)*Math.round(32*sci);
let st=null;
if(colony&&!kid){
const P=12 + rnd(id,`cy${i}`)*8,c=((t + rnd(id,`cp${i}`)*P)%P)/ P;
tx=nest.x + Math.sin(t*(0.12 + 0.04*i)+ i*2.1)*m*2.4;
if(c>0.78||(w.cs[i]==='in'&&c<0.14))tx=nest.x;
const near=Math.abs((w.fx[i]??tx)- nest.x)<3;
w.cs[i]=(c>0.9||c<0.14)&&near?'in':w.cs[i]==='in'&&c<0.14?'in':'out';
st=w.cs[i];
}
if(playing>=0&&playing<1.2&&i===1)tx=w.x +(w.dir?1:-1)*mi*0.3;
if(act&&act.k==='shelter'&&hold&&i<n)tx=w.x +(w.dir?-1:1)*i*mi*0.45;
if(act&&act.mv&&!MOVE_WALK.has(act.k)&&i<n)tx=w.x +(w.dir?-1:1)*i*mi*1.2;
if(act&&act.k==='court'&&i===1)tx=w.x +(act.side?1:-1)*mi*(t - act.t0>MOVE_SEC.court - 1.4?0.6:1.15);
if(act&&act.k==='tag'&&i===1){const half=act.fT??MOVE_SEC.tag / 2,a2=t - act.t0,g0=act.g0??1.5,gap=!act.flip?g0 -(g0 - 0.95)*cl(a2 / half):0.95 + 0.65*cl((a2 - half)/(MOVE_SEC.tag / 2));tx=w.x +(w.dir?-1:1)*(act.flip?-1:1)*mi*gap;}
if(act&&act.k==='frolic'&&i<n)tx=w.x +(w.dir?-1:1)*i*mi*1.25;
if(w.dg[0]!=null&&hx!=null)tx=hx;
const Lb=edge.l?edge.L:lo,Rb=edge.r?edge.R:hi,show=act&&act.mv&&!MOVE_WALK.has(act.k)&&i<n,c0=cam.x(0,zi);
const FL=show?Math.max(Lb,2 + pad - c0):Lb,FR=show?Math.min(Rb,b.W - 2 - pad - mi - c0):Rb;
if((tx<FL||tx>FR)&&!colony&&!(act&&(act.k==='court'||act.k==='tag'))&&!(playing>=0&&playing<1.2&&i===1)&&!(w.dg[0]!=null&&hx!=null)){
const off=tx - w.x,sp=Math.max(1,Math.abs(off)/ i),room=off<0?w.x - FL:FR - w.x,kb=Math.max(0,Math.floor(room / sp));
tx=w.x - Math.sign(off)*Math.max(1,i - kb)*sp;
}
tx=Math.max(Lb,Math.min(Rb,tx));
const fx=w.fx[i]??(w.wake===t?w.x:w.ent===t?w.x +(w.dir?-1:1)*i*mi*0.85:tx),step=speed*((playing>=0||(act&&(act.k==='tag'||act.k==='court')))&&i===1?3:2.2)*dtz*(st==='in'?0:1);
const nx=fx + Math.max(-step,Math.min(step,tx - fx));
w.fx[i]=nx;x=Math.round(nx);
if(act&&act.k==='court'&&i===1){const a3=t - act.t0;dir=(w.x>nx)!==(a3>3.5&&a3<3.9);}else if(act&&act.k==='tag'&&i===1&&(Math.abs(tx - nx)<=4||(tx>nx)===w.dir))dir=w.dir;else if(act&&act.mv&&!MOVE_WALK.has(act.k)&&i<n)dir=w.dir;else if(Math.abs(tx - nx)>4)dir=tx>nx;else if(w.fd[i]!=null)dir=colony?w.fd[i]:w.dir;
w.fd[i]=dir;
if(hx!=null&&w.dg[0]!=null&&Math.abs(nx - hx)<=2&&w.dg[i]==null)w.dg[i]=t;
}
const moving=Math.abs((w.lx[i]??x)-(i?w.fx[i]:w.x))>0.01;w.lx[i]=i?w.fx[i]:w.x;
if(!moving&&w.hm?.[i])(w.hst||=[])[i]=t;
const grounded=isGrounded(l.dna),still=!moving&&grounded&&!fly&&!swim;
let jy=0,fj=null;
w.hs=w.hs||[];w.hm=w.hm||[];
const P0=plan==='hopper'?0.85:0.6;
const cyc=(tt)=>Math.floor((tt - w.hs[i])/ P0),last=w.hst?.[i];
if(bouncy&&moving&&!w.hm[i]&&(w.hs[i]==null||last==null||cyc(t)!==cyc(last)||(t - w.hs[i])%P0>=0.5*P0))w.hs[i]=t;
w.hm[i]=moving;
const finishing=bouncy&&!moving&&w.hs[i]!=null&&last!=null&&cyc(t)===cyc(last)&&(t - w.hs[i])%P0<0.5*P0;
if(bouncy&&(moving||finishing)&&!fly&&!swim&&wp==='out'&&!ghost){
const P=P0,ph=((t - w.hs[i])/ P)%1,air=ph<0.5?Math.sin((ph / 0.5)*Math.PI):0;
jy=-Math.round(air*(mi / planK)*(plan==='hopper'?0.3:0.12));
fj=plan==='hopper'?(air>0?2:ph<0.62?3:ph<0.85?0:1):air>0.15?3:1;
}
const age=act?t -(act.t0??t):0,hopK=(k)=>-Math.max(1,Math.round(mi*k));
if(act&&wp==='out'&&!fly&&!swim){
if(act.k==='frolic'&&moving)jy=Math.min(jy,-Math.round(Math.abs(Math.sin(t*5.5 + i*1.3))*mi*0.1));
if(act.k==='startle'&&age>=0&&age<0.5)jy=Math.min(jy,-Math.round(Math.sin((age / 0.5)*Math.PI)*Math.max(4,mi*0.18)));
if(act.k==='court'&&i<=1&&age>0.3&&age<MOVE_SEC.court - 1.4){const q=(age + i*0.7)%1.4;if(q<0.45)jy=Math.min(jy,-Math.round(Math.sin((q / 0.45)*Math.PI)*Math.max(3,mi*0.16)));}
}
if(prev&&prev.fleeAt!=null&&t - prev.fleeAt<0.3&&!fly&&!swim)jy=Math.min(jy,hopK(0.08));
const bathing=act&&act.k==='bathe'&&(i===0||i%2)&&(!act.tx||act.at)&&age>=0&&wp==='out'&&!fly&&!swim;
if(bathing&&age>3.2&&age<4.4&&(age - 3.2)%0.6<0.4)jy=Math.min(jy,-Math.round(Math.sin((((age - 3.2)%0.6)/ 0.4)*Math.PI)*mi*0.12));
if(kid&&moving&&!fly&&!swim&&Math.abs((w.fx[i]??x)- w.x)>mi*2.2)jy=Math.min(jy,-Math.round(Math.abs(Math.sin(t*7 + i))*mi*0.08));
let mole=0;
if(plan==='digger'&&!fly&&!swim&&wp==='out'&&!ghost&&w.dg[i]==null){
const C=15,ph=(t + rnd(id,`mo${i}`)*C)%C,t0=C - MOLE_D - MOLE_H - MOLE_U,q=ph - t0;
if(q>0)mole=q<MOLE_D?q / MOLE_D:q<MOLE_D + MOLE_H?1:1 -(q - MOLE_D - MOLE_H)/ MOLE_U;
}
const f=fj??(still?0:Math.floor(t*(paddle?4:flap?6:5)+ j + i*2)%FRAMES);
const cell=g.mask[ground*g.W + Math.min(g.W - 1,Math.max(0,x +(mi>>1)))];
const inNest=colony&&w.cs[i]==='in';
const want=(fly||!i||cell===(swim?K.WATER:K.GROUND)||cell===K.ICE)&&count<10&&i<total&&!inNest?1:0;
const fv0=w.fv[i]??(prev?0:want),fv=(w.fv[i]=fv0 + Math.max(-dtz*2,Math.min(dtz*2,want - fv0)));
const digF=w.dg[i]!=null?1 -(t - w.dg[i])/ 2:1;
if(want&&digF>0)count++;
if(fv<=0.02||digF<=0)continue;
const key=`cr:${l.dna.seed}:${l.dna.ad||0}:${f}${paddle?'s':flap?'f':''}`,base=memo(key,()=>drawCreature(lookDna(l),f,motion,LOOK)),simg=sized(key,base,mi,[ROLE.EYE,ROLE.GLOW]);
let pose=null;
if(digF<1)pose='dig';
else if(act&&still)pose=act.k==='rest'?'rest':act.k==='drink'&&(i===0||kid)?'drink':act.k==='eat'&&l.traits.meat<0.3?'eat':act.k==='build'&&i===0&&act.at?'build':act.k==='mound'&&i===0?'build':act.k==='bathe'&&(i===0||i%2)?'drink':null;
let img=pose?poseImg(memo,key,simg,pose,t,i,sideOf(l.dna)):simg;
let perched=0,pinY=null;
if(!pose&&act&&digF>=1&&wp==='out'&&!ghost){
const ak=act.k,lead=i===0,side=sideOf(l.dna),k1=mi>=18?2:1,mk=(tag,fn)=>memo(`mv:${key}:${mi}:${tag}`,fn);
if(ak==='preen'&&lead&&still){if(Math.floor(t*2.5)%2)img=mk(`pb${side?1:0}`,()=>bowImg(simg,k1,side));}
else if(ak==='tool'&&lead){const ph=((age - 0.4)/ 1.2)%1;img=age<0.4?simg:age>4.0?(Math.floor(t*3)%2?mk(`pb${side?1:0}`,()=>bowImg(simg,k1,side)):simg):ph<0.55?mk('lift3',()=>liftImg(simg,3)):ph<0.75?mk(`pb2${side?1:0}`,()=>bowImg(simg,2,side)):simg;}
else if(ak==='coil'&&lead)img=mk('coil',()=>coilImg(simg));
else if(ak==='tongue'&&lead&&age>=1.5&&age<1.8)img=mk('gulp',()=>squashImg(simg,1));
else if((ak==='roll'||(ak==='frolic'&&plan==='fluff'))&&moving){const q=Math.floor(x / Math.max(2,mi*0.25))%4;img=mk(`roll${dir?q:(4 - q)%4}`,()=>rollImg(simg,dir?q:4 - q));}
else if(ak==='roar'&&lead&&age>0.3&&age<2.3)img=mk('roar',()=>mouthImg(liftImg(simg,2)));
else if(ak==='gaze'&&still&&age>rnd(id,`gz${i}`)*0.8)img=mk('lift3',()=>liftImg(simg,3));
else if(ak==='wag'&&still&&(lead||i%2)){const d=Math.floor(t*5 + i)%2?1:-1;img=mk(`wag${d}`,()=>wagImg(simg,d,k1));}
else if(ak==='stretch'&&lead&&still)img=age<1.2?mk('stf',()=>bowImg(simg,2,true)):mk('stb',()=>bowBackImg(simg,2));
else if(ak==='shelter'&&hold&&still)img=mk('hud',()=>squashImg(simg,1));
else if(ak==='hide'&&still&&(lead||i%2)&&age>0.25 + i*0.15&&age<MOVE_SEC.hide - 0.5){const hk=`${key}:hide`;img=sized(hk,memo(hk,()=>drawCreature(lookDna(l),0,'hide',LOOK)),mi,[ROLE.EYE,ROLE.GLOW]);}
else if(ak==='ink'&&lead&&still&&age<0.8)img=mk('hud',()=>squashImg(simg,1));
if(lead&&act.spot&&(ak==='perch'||ak==='flower'||ak==='hang')){
const sp2=act.spot,R=inkCols(simg),n2=R.n,fl=!dir,cc=fl?n2 - 1 -(R.l + R.r)/ 2:(R.l + R.r)/ 2;
const hangs=ak==='hang'&&sp2.side!==0,tx2=hangs?sp2.x -(sp2.side>0?(fl?n2 - 1 - R.r:R.l):(fl?n2 - 1 - R.l:R.r)):sp2.x - cc,ty2=hangs?sp2.y + 1 -(n2 - 1 - R.b):sp2.y - 1 - R.b;
if(act.T==null)act.T=Math.max(fly?2:1.4,Math.hypot(tx2 - x,ty2 -(y0 - mi + 1))/(fly?20:30));
perched=pu;
act.px=tx2;act.py=ty2;
if(perched>0.9){
const fk=ak==='flower'?Math.floor(t*1.2)%FRAMES:0,rk=`cr:${l.dna.seed}:${l.dna.ad||0}:${fk}${ak==='flower'&&flap?'f':''}`;
const rimg=flap||paddle?sized(rk,memo(rk,()=>drawCreature(lookDna(l),fk,ak==='flower'&&flap?motion:null,LOOK)),mi,[ROLE.EYE,ROLE.GLOW]):simg;
if(hangs)img=memo(`mv:${rk}:${mi}:hang`,()=>flipVImg(rimg));
else img=ak==='perch'&&Math.floor(t*1.6)%3===0?memo(`mv:${rk}:${mi}:pb${side?1:0}`,()=>bowImg(rimg,k1,side)):rimg;
}
if(perched>0.5)pinY=sp2.y0 + 0.05;
}
}
const sw=swim?swimPhase(rnd,id,i,t,deep,leap):null,swk=cl(1 - Math.abs(w.sink - m*(fishy?0.5:0.38))/(m*0.5))*(1 - goP);
if(sw){sw.d*=swk;sw.jump*=swk;}
const wob=swim?Math.sin(t*1.7 + j + i*1.3)*0.8:0;
const bob=fly?Math.round(Math.sin(t*1.3 + j + i)*3*sci):0,sink=Math.round(w.sink +(swim?goP*mi*0.6:0)+ wob +(sw?sw.d*mi*0.72 - sw.jump*mi*0.6:0));
const drop=w.drop!=null?Math.round(-(1 - cl((t - w.drop)/ 4))*g.H*0.22):0;
const lift=fly&&goP>0?Math.round(-goP*g.H*0.3):0,hp=hop&&i<=1?-Math.max(1,Math.round(2*sci)):0;
let top=y0 - mi + 1 + bob + sink + drop + lift + hp + jy + Math.round(mole*mi);
if(img.pad){top -=img.pad;if(!dir)x -=img.pad;}
if(perched>0){x=Math.round(x +(act.px - x)*perched);top=Math.round(top +(act.py - top)*perched);}
let wyB=Infinity;
w.bk=w.bk||[];{const goal=bathing?cl(age / 0.8)*cl((act.until - t)/ 0.8):0,b0=w.bk[i]??0;w.bk[i]=b0 + Math.max(-dtz*1.5,Math.min(dtz*1.5,goal - b0));}
w.bs=w.bs||[];if(w.bk[i]<=0.01)w.bs[i]=dir;
if(w.bk[i]>0.01){const k=w.bk[i];x +=(w.bs[i]?1:-1)*Math.round(mi*0.5*k);top +=Math.round(mi*0.3*k);wyB=ground - Math.round(mi*0.08);if(bathing&&age>1.5&&age<2.4)x +=Math.floor(t*10)%2?1:-1;}
if(!bathing&&(w.bk[i]??0)>0.01)(w.drip||=[])[i]=t;
if(act&&act.k==='startle'&&wp==='out'&&age>0.5&&age<0.9&&Math.floor(t*12)%2)x +=1;
const sx=cam.x(x,zi);
if(mole>0){holeAt(b,sx + mi / 2,ground,mi,L);if(mole<1)dustAt(b,sx + mi / 2,ground,t,L,soil);}
if(mole>=1)continue;
const it={wid:`${id}:${i}`,lid:l.id,y:pinY??ground,kind:'cr',img,gx:x,top,z:zi,flip:!dir,fly:fly||perched>0.05,swim,wy:swim?y0 - 1:wyB,wk:wyB<Infinity?0.8:undefined,fade:Math.min(fade,fv,digF),cut:mole>0?ground:Infinity};
if(mi>w.ms)w.ms=mi;
list.push(it);w.last.push(it);
if(sw&&fade>0.3){
const wc=model.water.col,mx=sx + mi / 2;
if(sw.d<0.3&&!sw.jump&&moving){const k=inkCols(img);if(k.b>=0)wakeAt(b,Math.round(dir?sx + k.l + 1:sx + k.n - 2 - k.l),Math.round(dir?sx + k.r:sx + k.n - 1 - k.r),y0,mi,dir?-1:1,t,L,wc);}
if(sw.ring!=null)ringAt(b,mx,y0,mi,sw.ring,L,wc);
if(sw.splash!=null)splashAt(b,mx,y0,mi,sw.splash,L,wc);
if(sw.d>0.6)bubblesAt(b,mx,top + mi*0.55,y0,t + i,L,wc,2);
}
if(paddle&&fly&&fade>0.3&&(t + j*0.37 + i)%5<1.6)bubblesAt(b,sx +(dir?mi*0.75:mi*0.25),top + mi*0.5,top - mi*0.6,t + i,L,model.water.col,3);
if(act&&fade>0.3&&wp==='out'&&!ghost&&digF>=1){
const ak=act.k,R=inkCols(img),n2=R.n,d=dir?1:-1,fc=dir?R.r:n2 - 1 - R.r;
const frontX=sx + fc + d,mouthY=top +(R.top[R.r]>=0?R.top[R.r]+ Math.max(1,Math.round(mi*0.06)):Math.round(R.t +(R.b - R.t)*0.3));
if(i===0&&ak==='tongue'){
const reach=Math.max(4,Math.round(mi*0.5)),bx=frontX + d*reach;
if(age<1.2){const by=mouthY +(age<0.9?Math.round(Math.sin(t*5))- 1:0);later.push(()=>bugAt(b,bx,by,t,L));}
else if(age<1.32){const len=Math.max(1,Math.round(reach*(age - 1.2)/ 0.12));later.push(()=>{tongueAt(b,frontX,mouthY,len,d,L);bugAt(b,bx,mouthY,t,L);});}
else if(age<1.5){const len=Math.max(1,Math.round(reach*(1.5 - age)/ 0.18));later.push(()=>{tongueAt(b,frontX,mouthY,len,d,L);bugAt(b,frontX + d*len,mouthY,t,L);});}
}
if(i===0&&(ak==='coil'||ak==='flick')&&(t*(ak==='coil'?0.9:1.4))%1<0.3)later.push(()=>tongueAt(b,frontX,mouthY,Math.max(3,Math.round(mi*0.16)),d,L,true));
if(i===0&&ak==='roar'&&age>0.5&&age<2.3){later.push(()=>roarAt(b,frontX + d,mouthY,d,age,mi,L));if(!act.pushed){act.pushed=true;roars.push({x:x,z:zi,t,r:mi*2.2,w});if(roars.length>6)roars.shift();}}
if(i===0&&ak==='tool')later.push(()=>toolAt(b,frontX,ground,d,age,mi,L,model.terrain?.stone||[128,128,136],soil,mouthY,top + R.t));
if(ak==='tag'&&i<=1&&moving){const kx=sx + Math.round(dir?mi*0.25:mi*0.75),kt=t + i*0.37;later.push(()=>kickAt(b,kx,ground,kt,L,soil,dir?-1:1,2));}
if(ak==='startle'&&((age>0.42&&age<0.75)||(age>0.9&&age<2.2))){const kx=Math.round(sx + mi / 2),back=age<0.9?0:dir?-1:1;later.push(()=>kickAt(b,kx,ground,t,L,soil,back,age<0.9?4:3));}
if(i===0&&ak==='mound'){
const mw=Math.max(3,Math.round(mi*0.3)),mh=Math.max(2,Math.round(mi*0.26)),mx=frontX + d*(mw + 1);
if(age>0.6&&age<3.2)dustAt(b,mx,ground,t,L,soil);
if(age>1&&age<2.6)moundAt(b,mx,ground,mw,Math.max(1,Math.round(mh*(age - 1)/ 1.6)),L,soil);
if(age>=2.6&&!act.made){act.made=true;mounds.push({gx:x +(mx - sx),z:zi,y:ground,w:mw,h:mh,t});if(mounds.length>12)mounds.shift();}
}
if(bathing&&wyB<Infinity){const wc2=[244,248,255],cx2=sx + Math.round(mi / 2);const wy2=wyB;later.push(()=>{if(age>1.5&&age<3.0)splashRingAt(b,cx2,wy2,(age - 1.5)/ 1.5,mi,L,wc2);if(age>3.2&&age<4.4)puffAt(b,cx2,wy2,((age - 3.2)%0.6)/ 0.6,mi*2.6,L,wc2,8);});}
if(ak==='frolic'&&moving&&se&&se.snow>0.05&&Math.floor(t*4 + i)%3===0)puffAt(b,sx + mi / 2,ground,(t*2 + i*0.4)%1,mi,L,[240,244,252],3);
if(ak==='ink'&&i===0&&age>0.6){const ix=sx + Math.round(dir?R.l - mi*0.05:n2 - 1 - R.l + mi*0.05),iy=top + Math.round((R.t + R.b)/ 2);later.push(()=>inkAt(b,ix,iy,age - 0.6,mi,L));}
if(ak==='glow'&&i<=1){const gc=img.palette?.[ROLE.GLOW]||[200,240,255],gx=sx + Math.round(mi / 2),gy=top + Math.round(R.t +(R.b - R.t)*0.3);later.push(()=>glowAt(b,gx,gy,age + i*0.7,mi,gc));}
if(ak==='court'&&i===0&&age>0.4)later.push(()=>petalAt(b,sx + mi / 2,top + R.t - 1,age,L,[255,196,214]));
}
if(w.drip?.[i]!=null&&t - w.drip[i]<1.6&&!bathing){const dx0=sx + Math.round(mi / 2),dy0=top + Math.round(mi*0.55),da=t - w.drip[i];later.push(()=>dripAt(b,dx0,dy0,ground,da,mi,L,model.water.col.map((c)=>c*0.3 + 255*0.7)));}
if(pose==='eat')grassAt(b,sx +(dir?mi*0.85:mi*0.15),ground,mi,t,L,grassC);
if(pose==='build'||pose==='dig')dustAt(b,sx + mi / 2,ground,t,L,soil);
if(arrive!=null&&i===0)sparkleAt(b,info,sx + mi / 2,top + mi*0.6,mi,t - arrive,causeColor(v,'speciation',l.id));
w.pts=w.pts||[];
if(moving&&!perched&&se&&se.snow>0.05&&!fly&&!swim&&snowAt(x +(mi>>1),ground)&&t -(w.pts[i]??-9)>0.45){w.pts[i]=t;prints.push({gx:x +(mi>>1)+(Math.floor(t*2.5)%2),sx:Math.round(sx + mi / 2)+(Math.floor(t*2.5)%2),y:ground,t});}
const rdNow=i===0&&!ghost&&!bouncy&&!(act&&['hang','roll','perch','flower','coil','frolic'].includes(act.k))?riders.find((o)=>o.host===l.id):null;
if(i===0){if(rdNow)w.rd=rdNow;const want2=rdNow?1:0,rv0=w.rv??(prev?0:want2);w.rv=rv0 + Math.max(-dtz*2,Math.min(dtz*2,want2 - rv0));}
const rd=i===0&&w.rv>0.02&&w.rd;
if(rd){
const grow=(rd.genome?.parasite??0)>=0.5,m2=Math.max(4,Math.round(mi*(grow?0.36:0.45))),rk=`cr:${rd.dna.seed}:${rd.dna.ad||0}:${(f + 1)%FRAMES}`,rimg=memo(rk,()=>drawCreature(lookDna(rd),(f + 1)%FRAMES,null,LOOK));
const off=grow?(dir?Math.round(mi*0.08):mi - m2 - Math.round(mi*0.08)):(mi - m2)>>1;
w.ro=w.ro==null||!prev?off:w.ro + Math.max(-mi*2*dtz,Math.min(mi*2*dtz,off - w.ro));
const rimgS=sized(rk,rimg,m2,[ROLE.EYE,ROLE.GLOW]),gx=x + Math.round(w.ro),gy=riderTop(img,!dir,rimgS,grow?dir:!dir,Math.round(w.ro),top,grow,mi,m2);
const ri={wid:`${id}:r`,lid:rd.id,y:ground + 0.1,kind:'cr',img:rimgS,gx,top:gy,z:zi,flip:grow?dir:!dir,fly:true,swim:false,wy:Infinity,fade:Math.min(fade,fv,w.rv,digF)};
list.push(ri);w.last.push(ri);
}
}
}
drawCrossings(list,g,cam,info,L,t,h,hereAll,lifeAt,quiet);
}
