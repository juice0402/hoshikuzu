import{RARE}from '../sim/geo.js';
import{lifeOf}from './land/life.js';
import{lastSeason}from './land/season.js';
import{formOf}from '../art/creature.js';
import{lookFacts,shapeSay,partSay}from '../art/creature-look.js';
import{lifeBias}from '../sim/shape.js';
import{partsBias}from '../sim/body-parts.js';
import{formsBias}from '../sim/forms.js';
const HOME={r0:'寒い陸にくらす',r1:'陸にくらす',r2:'暑い陸にくらす',r3:'浅い海にくらす',r4:'寒い水べにくらす',r5:'水べにくらす',r6:'暑い水べにくらす',r7:'深い海の底にくらす'};
const hueGap=(a,b)=>{const d=Math.abs(((a??0)-(b??0))%360);return Math.min(d,360 - d);};
const mainRegion=(pops)=>Object.entries(pops||{}).sort((a,b)=>b[1]- a[1])[0]?.[0]||null;
export const ADAPT_INFO={big:'ちかごろ からだが 大きく なった',slim:'ちかごろ からだが ほっそり した',frill:'ちかごろ くびに えりが できた',pale:'ちかごろ 色が しろっぽく なった',bright:'ちかごろ 色が あざやかに なった',camo:'ちかごろ 色が まわりに まぎれてきた',shell:'ちかごろ 殻が できた',spikes:'ちかごろ とげが ふえた',horns:'ちかごろ 角が のびた',eyes:'ちかごろ 目が 大きく なった',fins:'ちかごろ ヒレが のびた',legs:'ちかごろ あしが ながく なった',neck:'ちかごろ くびが ながく なった',beak:'ちかごろ くちばしが できた',plates:'ちかごろ せなかに いたが ならんだ',lamp:'ちかごろ からだが ひかるように なった',soot:'ちかごろ 色が すすの 色に なった',fair:'ちかごろ 色が あかるく もどった'};
export const LAST_INFO='なかまの さいごの いっぴき';
export const FORM_INFO={
jelly:()=>'かさを ひらいて\u200bしょくしゅを ゆらす',
snail:()=>'うずまきの 殻に\u200bかくれる',
myriapod:(d)=>((d.bodyW??0.5)>=0.55?'おどろくと\u200bまるく なる':'たくさんの あしで\u200bちょこちょこ あるく'),
starfish:()=>'いつつの うでで\u200bゆっくり あるく',
octopus:()=>'やわらかい うでで\u200bなんでも つかむ',
turtle:()=>'こうらに あたまを\u200bひっこめる',
hermit:()=>'ひろった 殻を\u200bせおって くらす',
};
const FORM_NOUN={jelly:'クラゲ',snail:'カタツムリ',myriapod:'ムカデ',starfish:'ヒトデ',octopus:'タコ',turtle:'カメ',hermit:'ヤドカリ'};
const sameKind=(a,b)=>a.g===b.g&&a.f===b.f;
export function bodyLines(l,v,skip={}){
const d=l.dna||{},f=lookFacts(d),out=[];
const shown=f.shape.filter((x)=>!(skip.neck&&x.k==='neckK'&&x.up)).slice(0,2),sh=shown.map((x)=>shapeSay(x,f.plan));
if(sh.length)out.push(sh.length>1?`${sh[0][0]}、\u200b${sh[1][1]}`:sh[0][1]);
const pshown=f.parts.slice(0,2).filter((p)=>partSay(p)),ps=pshown.map(partSay);
if(ps.length)out.push(ps.length>1?`${ps[0]}と\u200b${ps[1]}`:`${ps[0]}を もつ`);
const key=v.planet?.key,all=(v.lineages||[]).filter((o)=>!o.extinct&&o.dna&&o.id!==l.id);
if(key){
const fm=formOf(d),fb=formsBias(key),pb=partsBias(key),lb=lifeBias(key);
const many=(has)=>all.some(has);
if(fm&&fb[fm]&&many((o)=>formOf(o.dna)===fm))out.push(`この ほしは\u200b${fm==='myriapod'&&(d.bodyW??0.5)>=0.55?'ダンゴムシ':FORM_NOUN[fm]}が おおい`);
else{
const sig=(p)=>{const b=pb[p.g];return b?.sig&&(p.g==='eye'?(b.k<0.5)===(p.f==='one'):p.g==='fur'||p.f===b.f);};
const sigS=(x)=>Math.abs((lb[x.k]??0.5)- 0.5)>=0.3&&(lb[x.k]>0.5)===x.up;
const p=f.parts.find((q)=>sig(q)&&many((o)=>lookFacts(o.dna).parts.some((x)=>sameKind(x,q))));
const s=!p&&f.shape.find((x)=>sigS(x)&&many((o)=>lookFacts(o.dna).shape.some((y)=>y.k===x.k&&y.up===x.up)));
if((p&&pshown.includes(p))||(s&&shown.includes(s)))out.push('この ほしの なかまに\u200bおおい すがた');
else if(p)out.push(`${partSay(p)}は\u200bこの ほしに おおい`);
else if(s)out.push(`${shapeSay(s,f.plan)[2]}は\u200bこの ほしに おおい`);
}
}
return out;
}
export function creatureInfo(l,v,opt={}){
const g=l.genome||{},t=l.traits||{},d=l.dna||{},others=(v.lineages||[]).filter((o)=>o.id!==l.id);
const nameOf=(id)=>others.find((o)=>o.id===id)?.name||null;
const lines=[];
const add=(s)=>{if(s&&!lines.includes(s))lines.push(s);};
if(opt.last)add(LAST_INFO);
if(l.nora)add('町に いた 子たちの\u200bすえ');
else if((v.civs||[]).some((c)=>c.state==='alive'&&c.tame===l.id))add('町の そばで\u200bそだてられている');
const home=mainRegion(l.pops);
if(t.buoyancy>=0.55&&d.bodyPlan!=='floater')add('空を飛んでくらす');
else if(d.bodyPlan==='floater')add(t.aquatic>=0.4||home==='r3'||home==='r7'?'海をふわふわとただよう':'空にうかんでただよう');
else if(home==='r8'&&v.planet?.rare)add(`${RARE[v.planet.rare]}にくらす`);
else add(HOME[home]);
if(l.adapt&&(v.tick??0)- l.adapt.t<7200&&ADAPT_INFO[l.adapt.kind])add(ADAPT_INFO[l.adapt.kind]);
const here=(o)=>Object.keys(o.pops||{}).some((r)=>(l.pops?.[r]||0)>0&&(o.pops[r]||0)>0);
if((g.photo??0)>=0.5)add('光から栄養を作る');
else if((g.decomp??0)>=0.5)add('枯れた物を食べ、\u200b土にかえす');
else if((g.meat??0)>=0.55){
const prey=others.filter((o)=>o.id!==l.host&&o.host!==l.id&&here(o)&&(o.genome?.meat??0)<0.45&&(o.traits?.size??0)<=(t.size??0)+ 0.1).sort((a,b)=>b.pop - a.pop)[0];
add(prey?`${prey.name}を\u200bかる`:'ほかの生き物を\u200bかる');
}else if((g.meat??0)>=0.3)add('草も肉も食べる');
else add(t.aquatic>=0.55?'海の草を食べる':'草を食べる');
const legsN=(d.parts||[]).filter((x)=>x.t==='leg'&&x.s>=0.15).reduce((a,x)=>a + x.n*(x.sym?2:1),0);
const fm=formOf(d);
if(fm)add(FORM_INFO[fm](d,t,home));
else if(d.bodyPlan==='serpent')add(t.buoyancy>=0.55?'りゅうのように 空を飛ぶ':legsN>=4?'たくさんの あしで\u200bはって すすむ':'からだを くねらせて すすむ');
else if(d.bodyPlan==='fish')add(legsN?'ヒレと あしで\u200b水べを あるく':'水の なかを すいすい およぐ');
else if(d.bodyPlan==='avian'&&t.buoyancy<0.55)add('とべないけれど\u200bはやく あるく');
else if(d.bodyPlan==='insect')add(t.buoyancy>=0.55?'はねで ひらひら とぶ':'ちいさな あしで\u200bちょこちょこ あるく');
else if(d.bodyPlan==='theropod')add((g.meat??0)>=0.5?'おおきな あごで\u200bえものを かむ':'ふたつの あしで\u200bどしどし あるく');
else if(d.bodyPlan==='hopper')add('ぴょんぴょん はねて\u200bすすむ');
else if(d.bodyPlan==='digger')add('つちに トンネルを\u200bほって くらす');
else if(d.bodyPlan==='bat')add(t.buoyancy>=0.55?'よるの 空を\u200bとびまわる':'まくの はねを\u200bたたんで くらす');
else if(d.bodyPlan==='fluff')add('ふわふわの けで\u200bさむさに つよい');
if((t.heads??1)>=2)add('あたまが ふたつ ある');
if((t.lamp??0)>=0.3)add((d.parts||[]).some((x)=>x.t==='lamp'&&x.at==='head'&&x.s>=0.3)?'あたまの ひかりで\u200bえものを さそう':'くらい ところで\u200bからだが ひかる');
if((t.plate??0)>=0.2)add('せなかの いたで\u200bあつさを にがす');
if((t.neck??0)>=0.3)add((g.meat??0)<0.5?'ながい くびで\u200bたかい きの はを 食べる':'ながい くびで\u200bとおくまで みわたす');
if((t.beak??0)>=0.3)add('くちばしで ついばむ');
for(const s of bodyLines(l,v,{neck:(t.neck??0)>=0.3}))add(s);
const life=lifeOf(l),se=lastSeason(),dry=se?.dryHarsh;
if(!se||se.harshYear){
if(life.winter==='sleep')add(dry?'かわく きせつは 土に\u200bもぐって ねむる':'ふゆは 土に\u200bもぐって ねむる');
else if(life.winter==='migrate')add(dry?'雨をおって\u200bとおくへ わたる':'寒くなると\u200bとおくへ わたる');
}
if(l.host&&nameOf(l.host))add((g.parasite??0)>=0.5?`${nameOf(l.host)}に\u200bすみつく`:`${nameOf(l.host)}と\u200bたすけあう`);
if((v.civs||[]).some((c)=>c.state==='alive'&&c.lineageId===l.id))add('町をつくってくらす');
else if((t.sapience??0)>=0.55)add('知恵がある');
const parts=d.parts||[],has=(k,s=0.3)=>parts.some((x)=>x.t===k&&x.s>=s);
const model=(g.toxin??0)<0.3&&(t.colorful??0)>=0.5&&others.find((o)=>(o.genome?.toxin??0)>=0.5&&(o.traits?.colorful??0)>=0.5&&o.dna?.pattern===d.pattern&&hueGap(o.dna?.hue,d.hue)<30);
if((g.toxin??0)>=0.5)add((t.colorful??0)>=0.6?'毒をもち、\u200b目立つ色で知らせる':'毒で身を守る');
else if(model)add(`毒のある\u200b${model.name}に\u200b似せて身を守る`);
else if(has('shell'))add('かたい殻で身を守る');
else if(has('spike'))add('トゲで身を守る');
else if(has('horn',0.4))add('角で身を守る');
else if((t.camo??0)>=0.75)add('まわりの色にまぎれる');
const tc=g.tempCenter??15;
add(tc<=3?'寒い所を好む':tc>=30?'暑い所を好む':(g.tempWidth??20)>=27?'暑さにも寒さにも強い':'おだやかな気温を好む');
const SOCIAL={solo:'ひとりでくらす',pair:'つがいでくらす',herd:'群れでくらす',colony:'すを つくって\u200b群れでくらす'};
add(life.given?SOCIAL[life.social]:(g.cooperation??0)>=0.5?'群れでくらす':(g.cooperation??0)<=0.15?'ひとりでくらす':'');
if((t.speed??0)>=0.75)add('とても速く動く');
return{name:l.name,lines:lines.filter(Boolean).slice(0,7)};
}
export const INFO_KANJI='寒陸暑浅海水深底空飛結晶森巨谷浮岩島光湖栄養作枯物食土生肉草町知恵毒目立色身守似殻角所好気温強群速動';
