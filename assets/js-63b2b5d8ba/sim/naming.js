import{hashString}from '../core/rng.js';
import{traits}from './genome.js';
import{frogOf,butterflyOf,formOf}from '../art/creature.js';
import{lookFacts,lookNames,lookJump}from '../art/creature-look.js';
const NECKY=['quad','biped','avian','serpent','theropod'];
const syncDevsLite=(d)=>({wing:(d.wingDev??0)>=0.15?Math.round(3 + d.wingDev*6):0});
const ORDER=['kind','size','doku','where','color','mark','look','feat','stem','suf'];
const TRIM=['mark','where','doku','color','look','kind','size','feat'];
const MAX=11;
const WHERE={r0:'ユキ',r1:'ノ',r2:'ミナミ',r3:'ウミ',r4:'イソ',r5:'イソ',r6:'イソ',r7:'シンカイ'};
const RARE_W={crystalForest:'ヒカリ',mushroomValley:'タニ',floatRocks:'ソラ',glowLake:'ミズウミ'};
const FEAT={horn:'ツノ',wing:'ハネ',tentacle:'ヒモ',spike:'トゲ',shell:'ヨロイ',frill:'エリ',tail:'オナガ',antenna:'ヒゲ',fin:'ヒレ',arm:'テナガ',neck:'クビナガ',beak:'ハシ',plate:'ケン',lamp:'ホタル'};
const FEAT_W={horn:1.4,wing:1.3,frill:1.3,tentacle:1.2,spike:1.2,shell:1.2,tail:1,antenna:1,fin:0.9,arm:0.8,neck:1.6,beak:1.1,plate:1.3,lamp:1.5};
const FEATS=new Set([...Object.values(FEAT),'ミツメ','ヨツメ','タアシ','チョウチン','フタクビ']);
const TAIL_TIP=new Set(['フサオ','コンボウ','マキオ','ヒレオ','フタマタ']);
export const JUMP=1.5;
const frac=(seed,k)=>(hashString(`${seed}:name:${k}`)%1000)/ 1000;
function colorOf(d,g){
if((g.photo??0)>=0.5)return 'ミドリ';
if((d.light??50)<=42&&(d.sat??50)<42)return 'クロ';
if((d.light??50)>=58&&(d.sat??50)<38)return 'シロ';
const h=((d.hue??0)%360 + 360)%360;
return h<22||h>=340?'アカ':h<48?'アカ':h<72?'キ':h<160?'ミドリ':h<255?'アオ':h<300?'ムラサキ':'モモ';
}
const markOf=(d)=>(d.pattern==='spots'?'マダラ':d.pattern==='stripe'?'シマ':'');
const sizeOf=(t)=>(t.size>=0.72?'オオ':t.size<=0.3?'ヒメ':'');
function whereOf(pops,rare){
let best=null,v=-1;
for(const[r,n]of Object.entries(pops||{}))if(n>v){v=n;best=r;}
return best==='r8'?RARE_W[rare]||'':WHERE[best]||'';
}
const FORM_STEM={jelly:'クラゲ',snail:'マイマイ',myriapod:'ヤスデ',starfish:'ヒトデ',octopus:'ダコ',turtle:'ガメ',hermit:'ヤドカリ'};
function stemOf(d,t){
const fm=formOf(d);
if(fm)return fm==='myriapod'&&(d.bodyW??0.5)>=0.55?'ダンゴ':FORM_STEM[fm];
const shell=(d.parts||[]).filter((x)=>x.t==='shell').reduce((a,x)=>a + x.s*x.n,0);
if(d.bodyPlan==='plantoid')return 'グサ';
if(d.bodyPlan==='crystal')return 'イシ';
if(d.bodyPlan==='floater')return 'クラゲ';
if(d.bodyPlan==='serpent')return t.buoyancy>=0.55?'リュウ':'ヘビ';
if(d.bodyPlan==='fish')return 'ウオ';
const lampTail=(d.parts||[]).some((x)=>x.t==='lamp'&&x.at!=='head'&&x.s>=0.3);
if(d.bodyPlan==='insect')return lampTail?'ホタル':butterflyOf(syncDevsLite(d))?'チョウ':'コガネ';
if(d.bodyPlan==='theropod')return 'キョウリュウ';
if(d.bodyPlan==='hopper')return frogOf(d)?'ガエル':'ウサギ';
if(d.bodyPlan==='digger')return 'モグラ';
if(d.bodyPlan==='bat')return 'コウモリ';
if(d.bodyPlan==='fluff')return 'ケダマ';
if(d.bodyPlan==='quad'&&(t.plate??0)>=0.35)return 'ケンリュウ';
if(d.bodyPlan==='quad'&&(d.hornDev??0)>=0.5&&(d.parts||[]).some((x)=>x.t==='frill'&&x.s>=0.5))return 'ツノリュウ';
if(t.buoyancy>=0.55||d.bodyPlan==='avian')return 'ドリ';
if(t.aquatic>=0.6)return shell>=0.5?'ガイ':'ウオ';
if(d.bodyPlan==='blob')return 'ムシ';
return d.bodyPlan==='biped'?'アルキ':'ケモノ';
}
function featOf(d,stem){
const P=d.parts||[],sc={};
for(const x of P)sc[x.t]=(sc[x.t]||0)+ x.s*x.n*(x.sym?2:1);
const all=(k)=>P.filter((x)=>x.t===k).reduce((a,x)=>a + x.n*(x.sym?2:1),0);
let best='',v=0.25;
for(const[k,w]of Object.entries(FEAT_W)){
if((k==='fin'&&stem==='ウオ')||(k==='wing'&&(stem==='ドリ'||stem==='チョウ'||stem==='コウモリ'))||(k==='shell'&&stem==='ガイ')||(k==='plate'&&stem==='ケンリュウ')||(k==='lamp'&&stem==='ホタル')||(k==='shell'&&['マイマイ','ガメ','ヤドカリ'].includes(stem))||(k==='tentacle'&&['クラゲ','ダコ'].includes(stem)))continue;
if((sc[k]||0)*w>v){v=(sc[k]||0)*w;best=FEAT[k];}
}
const eyes=all('eye');
if(eyes>=3&&v<0.9)best=eyes>=4?'ヨツメ':'ミツメ';
if(all('leg')>=6&&v<0.6&&stem!=='コガネ'&&stem!=='ホタル'&&stem!=='ヤスデ'&&stem!=='ダンゴ')best='タアシ';
if(best==='ホタル'&&P.some((x)=>x.t==='lamp'&&x.at==='head'&&x.s>=sc.lamp / 2))best='チョウチン';
if(P.filter((x)=>x.t==='neck').reduce((a,x)=>a + x.n,0)>=2&&NECKY.includes(d.bodyPlan))best='フタクビ';
return best;
}
function partsOf(g,pops,rare){
const d=g.dna,t=traits(g),stem=stemOf(d,t),ln=lookNames(lookFacts(d));
let feat=featOf(d,stem);
const look=[...ln.looks,ln.eye].find((w)=>w&&!(feat&&(w.includes(feat)||feat.includes(w))&&!(feat==='ヒゲ'&&w.endsWith('ヒゲ'))))||'';
if(feat==='ヒゲ'&&look.endsWith('ヒゲ'))feat='';
if(feat==='オナガ'&&TAIL_TIP.has(look))feat='';
return{kind:'',size:sizeOf(t),doku:(g.toxin??0)>=0.5?'ドク':'',where:whereOf(pops,rare),color:colorOf(d,g),mark:ln.mark||markOf(d),look,feat,stem,suf:''};
}
export const nameText=(n)=>ORDER.map((k)=>n[k]||'').join('');
function fit(n,keep=''){
const out={...n};
if(out.look&&out.feat&&(out.look.includes(out.feat)||out.feat.includes(out.look)||(out.feat==='オナガ'&&TAIL_TIP.has(out.look)))){
if(out.feat==='オナガ'||out.feat==='ヒゲ'||keep==='look')out.feat='';else out.look='';
}
for(const k of TRIM){
if(nameText(out).length<=MAX)break;
if(k!==keep&&out[k]&&!(k==='color'&&!out.where&&!out.mark&&!out.look&&!out.feat))out[k]='';
}
return out;
}
export function rootName(g,pops,rare=null){
const a=partsOf(g,pops,rare),seed=g.dna.seed||'';
const n={...a};
if(frac(seed,'where')<0.5)n.where='';
if(n.mark&&frac(seed,'mark')<0.5)n.mark='';else if(n.mark&&frac(seed,'col')<0.5)n.color='';
if(!n.feat&&!n.look&&!n.where&&!n.mark&&!n.color)n.color=a.color;
return fit(n);
}
function habitOf(G,g,tp,tc){
if((g.meat??0)>=0.55&&(G.meat??0)<0.55)return 'カリ';
if((g.cooperation??0)>=0.5&&(G.cooperation??0)<0.5)return 'ムレ';
if(tc.speed - tp.speed>=0.12)return 'ハヤ';
if(tc.sapience - tp.sapience>=0.1)return 'カシコ';
if((g.decomp??0)>=0.5&&(G.decomp??0)<0.5)return 'ツチ';
if((g.tempCenter??0)-(G.tempCenter??0)<=-5)return 'サムガリ';
if((g.tempCenter??0)-(G.tempCenter??0)>=5)return 'アツガリ';
if(tc.winter!==tp.winter&&tc.winter!=='stay')return tc.winter==='migrate'?'ワタリ':'ネムリ';
if((tc.social==='herd'||tc.social==='colony')&&tp.social!==tc.social)return 'ムレ';
return '';
}
export function childName(parent,g,pops,mate=null,rare=null,how=''){
const P=parent.name||rootName(parent.genome,parent.pops,rare),c=partsOf(g,pops,rare);
if(how==='nora')return fit({...P,kind:'ノラ',suf:''},'kind');
if(mate){
const M=mate.name||rootName(mate.genome,mate.pops,rare);
if(how==='takeover')return fit({...M,kind:'ヤドリ'},'kind');
return fit({kind:P.kind,size:P.size,doku:P.doku,where:P.where,color:P.color,mark:M.mark,look:M.look||c.look,feat:M.feat||c.feat,stem:M.stem,suf:''});
}
if(lookJump(parent.genome.dna,g.dna)>=JUMP){const R=rootName(g,pops,rare);return nameText(R)===nameText(P)?fit({...R,suf:'モドキ'},'suf'):R;}
const tp=traits(parent.genome),tc=traits(g),n={...P},pp=partsOf(parent.genome,parent.pops,rare);
let keep='';
if(c.stem!==P.stem&&c.stem!==stemOf(parent.genome.dna,tp)){n.stem=c.stem;keep='stem';if(FEATS.has(n.feat)&&n.feat===c.feat)n.feat='';}
else if(c.feat&&c.feat!==P.feat&&c.feat!==featOf(parent.genome.dna,P.stem)){n.feat=c.feat;keep='feat';}
else if(c.look&&c.look!==P.look&&c.look!==pp.look){n.look=c.look;keep='look';}
else if(c.mark&&c.mark!==P.mark&&c.mark!==pp.mark){n.mark=c.mark;keep='mark';}
else if(tc.size - tp.size>=0.12){if(n.size==='ヒメ')n.size='';else{n.size='オオ';keep='size';}}
else if(tp.size - tc.size>=0.12){if(n.size==='オオ')n.size='';else{n.size='ヒメ';keep='size';}}
else if((g.toxin??0)>=0.5&&(parent.genome.toxin??0)<0.5){n.doku='ドク';keep='doku';}
else if(c.color!==colorOf(parent.genome.dna,parent.genome)&&c.color!==P.color){n.color=c.color;keep='color';}
else if(c.where&&c.where!==P.where&&frac(g.dna.seed||'','w2')<0.6){n.where=c.where;keep='where';}
else if((n.kind=habitOf(parent.genome,g,tp,tc)))keep='kind';
else if((keep=['look','where','mark','color','feat'].find((k)=>c[k]&&!P[k])||''))n[keep]=c[keep];
else if(!P.suf)n.suf='モドキ';
else n.suf=P.suf==='モドキ'?'ダマシ':'モドキ';
if(n.suf&&keep&&nameText(n).length>MAX)n.suf='';
return fit(n,keep||'suf');
}
export const lineageName=(L,rare=null)=>nameText(L.name||rootName(L.genome,L.pops,rare));
const LONG=16;
const habitWords=(t)=>[t?.winter==='migrate'?'ワタリ':t?.winter==='sleep'?'ネムリ':'',t?.social==='herd'||t?.social==='colony'?'ムレ':''].filter(Boolean);
export function uniqueNames(list){
const used=new Set();
for(const l of list){
let n=l.name;
if(used.has(n)){
const alt=n.endsWith('モドキ')?`${n.slice(0,-3)}ダマシ`:`${n}モドキ`,chain=[alt];
for(const p of['ニセ','コ','ヒメ'])chain.push(`${p}${chain[chain.length - 1]}`);
const more=[...habitWords(l.traits).filter((h)=>!n.startsWith(h)).flatMap((h)=>[`${h}${n}`,`${h}${alt}`]),...['コ','ヒメ','オオ','ニセ','マメ'].flatMap((p)=>[`${p}${n}`,`${p}${alt}`])];
n=chain.find((x)=>x.length<=LONG&&!used.has(x))??more.find((x)=>x.length<=LONG&&!used.has(x))??chain.find((x)=>!used.has(x))??chain[chain.length - 1];
}
used.add(n);l.name=n;
}
return list;
}
