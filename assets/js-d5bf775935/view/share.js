import{landModel}from './land/model.js';
import{BIOMES}from './land/biome.js';
import{RARE}from './look.js';
import{skyBodies}from './space.js';
import{drawCreature,isGrounded}from '../art/creature.js';
import{ROLE}from '../art/palette.js';
import{creatureInfo,LAST_INFO}from './creature-info.js';
import{lineageName}from '../sim/naming.js';
import{traits}from '../sim/genome.js';
import{lookDna}from './look-dna.js';
export const CARD_W=1080,CARD_H=1350;
const MATN={rock:'岩',ice:'氷',mystic:'ふしぎな石'};
const CIVN={stone:'石',shell:'殻',fungus:'菌',crystal:'結晶',machine:'機械'};
const HABN={water:'水べの',sky:'空の',burrow:'地下の',land:''};
const FONT='"Stick Hoshi", "Hiragino Sans", system-ui, sans-serif';
export function ageText(ticks){
const t=Math.max(0,ticks||0);
return t<1800?'生まれて まもない':t<21600?'生まれて しばらく':t<172800?'ながい 時を へた 星':'とても ふるい 星';
}
export const lifeText=(n)=>(n>=12?'にぎやかな 命の星':n>=5?'いろいろな 命の星':'すこしの 命の星');
export const moonText=(n)=>(n>=3?'たくさんの 月の星':'ふたつの 月の星');
export function whenText(t,born,now,prevCycle=false){
if(prevCycle)return 'まえの星';
if(t<born)return '生まれる前';
const age=(now - t)/ Math.max(1,now - born);
return age>0.6?'むかし':age>0.2?'すこしまえ':'さいきん';
}
export const SEASONN={none:'きせつのない星',polar:'しずまない たいようの星',orbit:'ながい ふゆの星',wetdry:'雨とかわきの星'};
export function shareFacts(v,seed){
const p=v.planet,out=[];
out.push(p.accent===p.choice?`${MATN[p.choice]}だけの星`:p.accent?`${MATN[p.choice]}と${MATN[p.accent]}の星`:`${MATN[p.choice]}の星`);
let model=null;
try{model=landModel(v,seed);}catch{model=null;}
if(model?.rare)out.push(RARE[model.rare]);
else if(model&&BIOMES[model.biome])out.push(BIOMES[model.biome].name);
const nm=skyBodies(`${seed}:${p.name}`,p.moons||[]).moons.length;
if((p.moons||[]).length&&nm>=2)out.push(moonText(nm));
else if(SEASONN[p.seasonKind])out.push(SEASONN[p.seasonKind]);
else if((p.tilt??0)>=45)out.push('かたむいた星');
else if((p.steam||0)>=0.1)out.push('雲の多い星');
if(model?.terrain.floatIslands&&model.rare!=='floatRocks')out.push('浮く島');
const alive=v.civs.filter((c)=>c.state==='alive');
if(alive.some((c)=>c.floatTech))out.push('空に浮く町');
else if(alive.length){const c=alive[alive.length - 1];out.push(c.means==='swarm'?'むれでくらす町':c.nomad?'さすらう町':c.blend?'まざりあった町':`${HABN[c.habitat]||''}${CIVN[c.material]||''}の町`);}
else if(v.civs.length)out.push('遺跡');
const cy=v.cycle||0,back=cy>0&&backLines(v)>0;
if(back)out.push('前の星から つづく命');
else if(v.lineages.length)out.push(lifeText(v.lineages.length));
else out.push(v.extinctCount?'命が消えた星':'命を待つ星');
if(cy>0){const bl=back?out.pop():null;return[out[0],REBORN(cy),...(bl?[bl]:[]),...out.slice(1)].slice(0,4);}
return out.slice(0,4);
}
export const REBORN=(c)=>(c>=3?'なんども うまれかわった星':c===2?'ふたたび うまれかわった星':'うまれかわった星');
export function backLines(v){
const L=v.lineages||[];
if(L.some((x)=>'back' in x))return L.filter((x)=>x.back!=null).length;
const H=v.history||[];let n=0;
for(let i=H.length - 1;i>=0&&H[i].type!=='reborn';i--)if(H[i].type==='return')n +=H[i].tags?.n||1;
return L.length?n:0;
}
const LINE={
float:[6,()=>'町が空に浮かんだ'],ruin:[5,()=>'町が遺跡になった'],revival:[5,()=>'ふたたび命が生まれた'],
civ:[4,(g)=>`${CIVN[g.material]||''}の町ができた`],life:[3,(g)=>(g.deep?'ふかい海のそこで、はじめての命が生まれた':'海に、はじめての命が生まれた')],
invent:[3.7,()=>'はじめてのはつめいが生まれた'],fuseTech:[4.4,()=>'ふたつの町のはつめいがまざった'],
uplift:[2.6,()=>'大地がもりあがり、山がそだった'],island:[3.4,()=>'海に、あたらしい島があらわれた'],rediscover:[4.1,()=>'遺跡から、むかしのはつめいがみつかった'],
fusion:[3.2,()=>'ふたつの命がまざって、あたらしい命が生まれた'],takeover:[3,()=>'ほかの命のからだを、のっとる命があらわれた'],
oxygen:[2,()=>'空に酸素が満ちてきた'],extinct:[1,()=>'多くの命が消えた'],
climate:[0,(g)=>(g.dir>0?'星があたたまった':'星がひえた')],
hunt:[2.2,()=>'ほかの命をかる命があらわれた'],mutual:[2,()=>'命どうしが、たすけあいはじめた'],parasite:[1.8,()=>'ほかの命にすみつく命があらわれた'],
mimic:[2.4,()=>'毒のある命ににた色の命があらわれた'],build:[1.6,()=>'命が、すみかをつくりはじめた'],radiation:[3.5,()=>'大きな絶滅のあと、いっきに命が広がった'],
contact:[4.5,()=>'ふたつの町がであった'],trade:[4.3,()=>'町どうしが、しなものをやりとりしはじめた'],migrate:[3.3,()=>'町が、すむところをうつした'],war:[4.2,()=>'町どうしがあらそった'],merge:[4.6,()=>'ふたつの町がまざりあった'],
impact:[2.5,(g)=>(g.natural?'星のかけらがぶつかり、ながいふゆがきた':'大きな星がぶつかり、月が生まれた')],comet:[1.5,()=>'彗星の水がふりそそいだ'],
avert:[4.6,()=>'あぶないときを、町の知恵でのりこえた'],collapse:[5.5,()=>'前の星がくだけた'],return:[5.2,()=>'前の星の命が、この星でまた生きはじめた'],
volcano:[1.5,(g)=>(g.natural?'大きな火山が火をふき、空がくもった':'火山が火をふいた')],tilt:[1.5,()=>'星がかたむいた'],
};
export function shareHistory(v){
const born=v.tick - v.planet.age,seen=new Set(),picked=[],H=v.history||[];
let rb=-1;for(let i=H.length - 1;i>=0;i--)if(H[i].type==='reborn'){rb=i;break;}
const prev=new Set(rb>0?H.slice(0,rb):[]);
for(const e of H){
if(!LINE[e.type]||seen.has(e.type))continue;
seen.add(e.type);
picked.push(e);
}
return picked.sort((a,b)=>LINE[b.type][0]- LINE[a.type][0]).slice(0,3).sort((a,b)=>a.t - b.t)
.map((e)=>({when:whenText(e.t,born,v.tick,prev.has(e)),text:LINE[e.type][1](e.tags||{})}));
}
export const HERO_LABEL='この星で いちばん 栄えた 子';
export const HERO_GONE='いまは もう いない';
export function shareHero(st,v){
const p=v?.planet;
if(!p)return null;
const born=v.tick - p.age,live=new Map((v.lineages||[]).map((l)=>[l.id,l]));
const built=new Set((st?.civs||v.civs||[]).filter((c)=>(c.born??born)>=born).map((c)=>c.lineageId));
const pick=(only)=>{
let best=null,bs=0,bl=-1;
for(const L of st?.lineages||v.lineages||[]){
if(L.why==='merged'||!L.genome?.dna||(only&&!only.has(L.id)))continue;
const now=live.get(L.id),from=Math.max(born,L.born??born);
const score=(L.born??born)<born?now?.pop||0:L.peak??now?.pop??0,life=(L.extinct??v.tick)- from;
if(score>bs||(score===bs&&best&&life>bl)){best=L;bs=score;bl=life;}
}
return best;
};
const best=(built.size&&pick(built))||pick(null);
if(!best)return null;
const l=live.get(best.id),t=l?.traits||traits(best.genome);
return{id:best.id,alive:!!l,name:l?.name||lineageName(best,p.rare),dna:lookDna(best.genome.dna,best.genome,t),line:l?heroLine(l,v):HERO_GONE};
}
const DULL=/^(寒い|暑い|浅い|深い)?(陸|海|水べ|海の底)にくらす$|草を食べる$|^草も肉も食べる$|好む$|^暑さにも寒さにも強い$|でくらす$/;
export function heroLine(l,v){
if((v.civs||[]).some((c)=>c.state==='alive'&&c.lineageId===l.id))return '町をつくってくらす';
const lines=creatureInfo(l,v).lines.map((s)=>s.replace(/​/g,'')).filter((s)=>s!==LAST_INFO&&!s.startsWith('ちかごろ'));
return lines.find((s)=>!DULL.test(s))||lines[0]||'';
}
export function heroSprite(dna){
const{pixels,palette}=drawCreature(dna,0,null,{look:true});
let x0=99,y0=99,x1=-1,y1=-1,ex=0,en=0;
pixels.forEach((row,y)=>row.forEach((r,x)=>{
if(!r)return;
x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
if(r===ROLE.EYE){ex +=x;en++;}
}));
if(x1<0)return null;
const left=en>0&&ex / en<(x0 + x1)/ 2 - 0.5;
return{pixels,palette,x0,y0,w:x1 - x0 + 1,h:y1 - y0 + 1,flip:left,ground:isGrounded(dna)};
}
function stepShape(g,x,y,w,h,n,st){
const c=n*st,pts=[[x + c,y],[x + w,y],[x + w,y + h - c]];
for(let i=1;i<=n;i++)pts.push([x + w - i*st,y + h - c +(i - 1)*st],[x + w - i*st,y + h - c + i*st]);
pts.push([x,y + h],[x,y + c]);
for(let i=1;i<=n;i++)pts.push([x + i*st,y + c -(i - 1)*st],[x + i*st,y + c - i*st]);
g.beginPath();pts.forEach(([a,b],i)=>(i?g.lineTo(a,b):g.moveTo(a,b)));g.closePath();
}
function heroPanel(g,hero,x,y,w,h,text){
g.save();
stepShape(g,x,y,w,h,3,6);
g.fillStyle='rgba(5,16,28,.78)';g.fill();
const hg=g.createLinearGradient(0,y + h,0,y);
hg.addColorStop(0,'rgba(80,215,255,.26)');hg.addColorStop(0.72,'rgba(80,215,255,.07)');hg.addColorStop(1,'rgba(80,215,255,.14)');
g.fillStyle=hg;g.fill();
g.clip();
g.fillStyle='rgba(170,245,255,.06)';
for(let yy=y + 2;yy<y + h;yy +=6)g.fillRect(x,yy,w,2);
const top=g.createLinearGradient(x,0,x + w,0);
top.addColorStop(0,'rgba(200,250,255,.95)');top.addColorStop(1,'rgba(160,242,255,.4)');
g.fillStyle=top;g.fillRect(x,y,w,3);
g.fillStyle='rgba(160,242,255,.5)';g.fillRect(x,y + h - 3,w,3);
g.restore();
const pad=16,box=h - pad*2,bx=x + pad + 6,by=y + pad;
const sg=g.createLinearGradient(bx,by,bx + box,by + box);
sg.addColorStop(0,'rgba(150,230,255,.16)');sg.addColorStop(1,'rgba(20,60,90,.12)');
g.fillStyle=sg;g.fillRect(bx,by,box,box);
g.fillStyle='rgba(160,242,255,.8)';
for(const[cx,cy,dx,dy]of[[bx,by,1,1],[bx + box,by,-1,1],[bx,by + box,1,-1],[bx + box,by + box,-1,-1]]){
g.fillRect(dx>0?cx:cx - 24,dy>0?cy:cy - 3,24,3);g.fillRect(dx>0?cx:cx - 3,dy>0?cy:cy - 24,3,24);
}
const sp=heroSprite(hero.dna);
if(sp){
const inner=box - 40,k=Math.max(3,Math.min(10,Math.floor(inner / Math.max(sp.w,sp.h))));
const cw=sp.w*k,ch=sp.h*k,cx=bx + Math.round((box - cw)/ 2),floor=by + box - 26;
const cy=sp.ground?floor - ch:by + Math.round((box - ch)/ 2)- k*2;
const mid=cx + Math.round(cw / 2),rw=Math.round(cw*0.5)+ k;
for(const[dy,f,col]of[[-1,0.7,'rgba(127,233,255,.18)'],[0,1,'rgba(127,233,255,.26)'],[1,0.7,'rgba(127,233,255,.18)']]){
const hw=Math.round((rw*f)/ k)*k;g.fillStyle=col;g.fillRect(mid - hw,floor + dy*k - Math.round(k / 2),hw*2,k);
}
const sw2=Math.round((cw*(sp.ground?0.42:0.3))/ k)*k,so=k + Math.round(k / 2);
g.fillStyle=sp.ground?'rgba(0,8,20,.5)':'rgba(0,8,20,.3)';
g.fillRect(mid - sw2 + so,floor - Math.round(k / 2),sw2*2,k);
g.fillRect(mid - Math.round(sw2*0.7 / k)*k + so,floor - Math.round(k / 2)- k,Math.round(sw2*0.7 / k)*k*2,k);
for(let yy=0;yy<sp.h;yy++)for(let xx=0;xx<sp.w;xx++){
const r=sp.pixels[sp.y0 + yy][sp.flip?sp.x0 + sp.w - 1 - xx:sp.x0 + xx],col=r&&sp.palette[r];
if(!col)continue;
g.fillStyle=`rgb(${col[0]},${col[1]},${col[2]})`;g.fillRect(cx + xx*k,cy + yy*k,k,k);
}
}
const tx=bx + box + 36,tw=x + w - 28 - tx;
text(HERO_LABEL,tx,y + Math.round(h*0.25),28,'rgba(127,233,255,.9)','left',tw);
g.save();g.shadowColor='rgba(90,225,255,.85)';g.shadowBlur=16;
text(hero.name,tx,y + Math.round(h*0.57),58,'#f2feff','left',tw);
g.restore();
if(hero.line)text(hero.line,tx,y + Math.round(h*0.83),30,hero.alive?'#bdf3ff':'#86a9bd','left',tw);
}
const W={hero:3,bd:2,gi:1.5,life:1,cr:0.5,is:0.5};
export function cropTop(H,h,things,bias,heroId=null){
const room=Math.floor(H - h);
if(room<=0)return 0;
const def=Math.round(room*bias),qs=[];
for(const q of things||[]){
const y0=Math.max(0,q.y0),y1=Math.min(H,q.y1);
if(y1>y0)qs.push([y0,y1,W[q.lid&&q.lid===heroId?'hero':q.lid?'life':q.kind]/(y1 - y0)]);
}
let best=def,bs=-Infinity;
for(let o=0;o<=def;o++){
let sc=-(def - o)*0.008;
for(const[y0,y1,w]of qs){const a=Math.max(y0,o),b=Math.min(y1,o + h);if(b>a)sc +=(b - a)*w;}
if(sc>bs + 1e-9){bs=sc;best=o;}
}
return best;
}
export function makeShareCard(src,rect,v,seed,st=null){
const c=Object.assign(document.createElement('canvas'),{width:CARD_W,height:CARD_H});
const g=c.getContext('2d');
const bg=g.createLinearGradient(0,0,0,CARD_H);
bg.addColorStop(0,'#0b0d1e');bg.addColorStop(1,'#171a3a');
g.fillStyle=bg;g.fillRect(0,0,CARD_W,CARD_H);
const hero=shareHero(st,v);
const R=hero?0.7:0.9,M=44,iw=CARD_W - M*2,ih=Math.round(iw*R);
const sw=rect.w,sh=Math.min(rect.h,Math.round(sw*R)),bias=hero?0.62:0.45,px=rect.px||1;
const sy=rect.y +(rect.things?Math.round(cropTop(rect.h / px,sh / px,rect.things,bias,hero?.id)*px):Math.round((rect.h - sh)*bias));
g.imageSmoothingEnabled=false;
g.drawImage(src,rect.x,sy,sw,sh,M,M,iw,ih);
g.strokeStyle='#2b2f5c';g.lineWidth=10;g.strokeRect(M - 5,M - 5,iw + 10,ih + 10);
const band=g.createLinearGradient(M,0,M + iw,0);
band.addColorStop(0,'rgba(255,190,110,0)');band.addColorStop(0.5,'rgba(255,200,130,.9)');band.addColorStop(1,'rgba(255,190,110,0)');
g.fillStyle=band;g.fillRect(M + iw*0.2,M - 18,iw*0.6,4);
const text=(s,x,y,size,color,align='left',max=0)=>{
g.font=`${size}px ${FONT}`;
while(max&&size>14&&g.measureText(s).width>max){size -=2;g.font=`${size}px ${FONT}`;}
g.fillStyle=color;g.textAlign=align;g.fillText(s,x,y);
};
if('letterSpacing' in g)g.letterSpacing='4px';
const HB=236;
if(hero)heroPanel(g,hero,M,M + ih + 26,iw,HB,text);
const p=v.planet,y0=hero?M + ih + 26 + HB + 72:M + ih + 92,Z=hero?[64,32,52,30,100,40,26]:[70,34,62,32,122,44,27];
const age=ageText(p.age);
g.font=`${Z[1]}px ${FONT}`;const aw=g.measureText(age).width;
text(p.name,M + 8,y0,Z[0],'#eef0ff','left',iw - aw - 40);
text(age,CARD_W - M - 8,y0,Z[1],'#c9cff8','right');
text(shareFacts(v,seed).join('・'),M + 8,y0 + Z[2],Z[3],'#a9b2f0','left',iw - 16);
shareHistory(v).forEach((h,i)=>{
const y=y0 + Z[4]+ i*Z[5];
text(h.when,M + 8,y,Z[6],'#7d84b8');
text(h.text,M + 190,y,Z[6],'#8f96cc','left',iw - 198);
});
if('letterSpacing' in g)g.letterSpacing='6px';
text('星屑から、宇宙へ。',CARD_W - M - 8,CARD_H - 34,28,'#f0c878','right');
return c;
}
