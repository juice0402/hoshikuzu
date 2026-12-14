import{eventIcon}from './ui.js';
import{causeOf,eraOf,nocturnal}from './land/life.js';
import{ACT_COL}from './land/touch.js';
import{INFO_KANJI}from './creature-info.js';
import{formOf}from '../art/creature.js';
import{WELCOME,CONNECT,ERA,LAND_SAY,TAME_SAY,NORA_SAY,CRISIS_SAY,CRISIS_PEAK,CRISIS_AVERT,CRISIS_LEAVE,RETURN_VAULT,RETURN_WILD,RETURN_STOCK,SEEDS_SAY,REDISCOVER,DUST_SAY,WISE_SAY,
ADAPT_SAY,BEHAVE_SAY,PLANT_SAY,RESTYLE_SAY,TOWN_SAY,ARRIVE_SAY,INHERIT_SAY,PLAN_LIKE,NEWBODY_SAY,MURMUR}from './talk-lines.js';
export{CRISIS_SAY,DUST_SAY,WISE_SAY,ADAPT_SAY,BEHAVE_SAY,PLANT_SAY,RESTYLE_SAY,TOWN_SAY,MURMUR};
export const TALK_KANJI='時季節新育繁探求子';
export const ACTN={nurture:'育む',spread:'広げる',wisdom:'知恵',prosper:'繁栄',explore:'探求',warm:'温める',cool:'冷やす',rain:'雨',mutate:'ゆらぎ'};
export const TALK_GAP=90e3,SAME_GAP=300e3,ERA_GAP=20e3,ERA_SETTLE=3000,TALK_MS=7000,CHANGE_GAP=150e3,CHANGE_KEEP=90e3;
export const MURMUR_QUIET=180e3,MURMUR_JITTER=120e3,MURMUR_RECENT=600e3;
export const first=(list)=>list[0];
export function makeBag(rand){
if(!rand)return first;
const bags=new Map(),last=new Map();
return(list)=>{
if(!Array.isArray(list)||list.length<2)return Array.isArray(list)?list[0]:list;
let bag=bags.get(list);
if(!bag||!bag.length){
bag=list.map((_,i)=>i);
for(let i=bag.length - 1;i>0;i--){const j=Math.floor(rand()*(i + 1));[bag[i],bag[j]]=[bag[j],bag[i]];}
if(bag[bag.length - 1]===last.get(list))[bag[0],bag[bag.length - 1]]=[bag[bag.length - 1],bag[0]];
bags.set(list,bag);
}
const i=bag.pop();last.set(list,i);return list[i];
};
}
export const fill=(s,o={})=>s.replace(/\{(n|nm|like)\}/g,(_,k)=>o[k]??'');
const sigOf=(e)=>(e?`${e.t}|${e.type}|${e.target}|${e.tags?.kind??''}|${e.tags?.stage??''}`:'');
export const histMark=(H)=>({n:H.length,t:H.length?H[H.length - 1].t??0:-Infinity,sig:sigOf(H[H.length - 1])});
export function freshSince(H,m){
if(!m||!H.length)return[];
if(H.length===m.n&&sigOf(H[H.length - 1])===m.sig)return[];
for(let i=H.length - 1;i>=0;i--)if(sigOf(H[i])===m.sig)return H.slice(i + 1);
return H.filter((e)=>(e.t??0)>m.t);
}
export function snapOf(v){
const H=v.history||[],n=(t)=>H.reduce((a,e)=>a +(e.type===t),0);
return{tick:v.tick,lin:(v.lineages||[]).length,civ:(v.civs||[]).filter((c)=>c.state==='alive').length,ext:v.extinctCount||0,tech:Math.max(0,...(v.civs||[]).map((c)=>c.techLevel||0)),hist:H.length,
cycle:v.cycle||0,crisis:v.crisis?.kind||null,stage:v.crisis?.stage||null,avert:n('avert'),back:n('return'),mk:histMark(H)};
}
export function welcomeLines(a,b,awayMs,yearMs=20*60e3,pick=first){
const out=[],W=WELCOME;
if((b.cycle||0)>(a.cycle||0)){out.push(pick(b.planet?W.rebornPlanet:W.rebornDust));if((b.back||0)>(a.back||0))out.push(pick(W.back));return out.slice(0,3);}
if((b.avert||0)>(a.avert||0))out.push(pick(W.avert));
else if(b.crisis&&b.stage==='peak'&&(a.stage!=='peak'||a.crisis!==b.crisis)){
if(a.crisis!==b.crisis&&CRISIS_SAY[b.crisis])out.push(pick(CRISIS_SAY[b.crisis])[0]);
out.push(pick(W.peak));
}
else if(b.crisis&&!a.crisis&&CRISIS_SAY[b.crisis])out.push(pick(CRISIS_SAY[b.crisis])[0]);
if(a.lin===0&&b.lin>0)out.push(pick(W.firstLife));
else if(b.lin>a.lin)out.push(pick(W.moreLife));
if(a.civ===0&&b.civ>0)out.push(pick(W.firstTown));
else if(b.civ>a.civ)out.push(pick(W.moreTown));
else if(b.tech>a.tech)out.push(pick(W.tech));
if(b.ext>a.ext)out.push(pick(W.ext));
if(b.civ<a.civ)out.push(pick(W.townQuiet));
if(awayMs>=yearMs*0.9)out.push(pick(W.yearRound));
else if(awayMs>=yearMs*0.3)out.push(pick(W.seasonShift));
if(!out.length)out.push(pick(W.quiet));
return out.slice(0,3);
}
const CONNECT_OF={speciation:'speciation',life:'life',revival:'life',civ:'civ',tech:'tech',float:'float',extinct:'extinct',climate:'climate',oxygen:'oxygen'};
export function connectLine(ev,pick=first){
const c=causeOf(ev),n=c&&ACTN[c.act];
if(!n)return null;
return fill(pick(CONNECT[CONNECT_OF[ev.type]||'other']),{n});
}
export function crisisLines(ev,pick=first){
const g=ev.tags||{},one=(L)=>[...pick(L)];
switch(ev.type){
case 'crisis':return g.stage==='peak'?one(CRISIS_PEAK):CRISIS_SAY[g.kind]?one(CRISIS_SAY[g.kind]):null;
case 'avert':return one(CRISIS_AVERT);
case 'collapse':return one(CRISIS_LEAVE);
case 'return':return one(g.stock?RETURN_STOCK:g.how==='vault'?RETURN_VAULT:RETURN_WILD);
case 'seeds':return g.watch===false?null:one(SEEDS_SAY);
case 'rediscover':return g.old!=null?one(REDISCOVER):null;
default:return null;
}
}
export const PLAN_TL={serpent:'ヘビのような 命が わかれた',avian:'とりのような 命が わかれた',fish:'さかなのような 命が わかれた',
insect:'むしのような 命が わかれた',theropod:'きょうりゅうのような 命が わかれた',hopper:'ぴょんと はねる 命が わかれた',digger:'つちに もぐる 命が わかれた',bat:'こうもりのような 命が わかれた',fluff:'けだまのような 命が わかれた',
jelly:'クラゲのような 命が わかれた',snail:'カタツムリのような 命が わかれた',myriapod:'あしの たくさんある 命が わかれた',starfish:'ヒトデのような 命が わかれた',octopus:'タコのような 命が わかれた',turtle:'カメのような 命が わかれた',hermit:'ヤドカリのような 命が わかれた'};
const planKey=(dna)=>formOf(dna)||dna?.bodyPlan;
export const NEW_PLANS=new Set(Object.keys(PLAN_TL));
export function changeLine(ev,v,pick=first){
const g=ev.tags||{},nm=(v?.lineages||[]).find((l)=>l.id===(ev.type==='inherit'?g.to:ev.target))?.name;
switch(ev.type){
case 'adapt':return ADAPT_SAY[g.kind]?`${nm||'あの子たち'}の ${pick(ADAPT_SAY[g.kind])}`:null;
case 'arrive':return nm?fill(pick(ARRIVE_SAY.named),{nm}):pick(ARRIVE_SAY.none);
case 'behave':return BEHAVE_SAY[g.how]?`${nm||'あの子たち'}${pick(BEHAVE_SAY[g.how])}`:null;
case 'plantGrow':return PLANT_SAY[g.kind]?pick(PLANT_SAY[g.kind]):null;
case 'restyle':return RESTYLE_SAY[g.to]?pick(RESTYLE_SAY[g.to]):null;
case 'inherit':if(g.kin)return null;
return nm?fill(pick(INHERIT_SAY.named),{nm}):pick(INHERIT_SAY.none);
case 'migrate':return g.fate==='move'?pick(TOWN_SAY.move):null;
case 'dig':case 'dormant':case 'revive':case 'ruin':case 'invent':return pick(TOWN_SAY[ev.type]);
case 'land':{const k=g.kind==='pond'&&g.by==='life'?'pondLife':g.kind;return LAND_SAY[k]?pick(LAND_SAY[k]):null;}
case 'tame':return nm?fill(pick(TAME_SAY),{nm}):null;
case 'nora':return nm?fill(pick(NORA_SAY),{nm}):null;
default:return null;
}
}
export function newBodyLine(l,pick=first){
const plan=planKey(l?.dna),nm=l?.name;
if(!nm||!NEW_PLANS.has(plan))return null;
if(NEWBODY_SAY[plan])return fill(pick(NEWBODY_SAY[plan]),{nm});
return fill(pick(NEWBODY_SAY.like),{nm,like:PLAN_LIKE[plan]});
}
export function eraLine(prev,next,pick=first){
if(prev===next||!prev)return null;
if(next==='life')return pick(prev==='planet'?ERA.life:ERA.quietTown);
if(next==='civ')return pick(ERA.civ);
return pick(ERA.noLife);
}
export function windowLook(info,cast=[]){
if(!info||info.boot)return null;
const se=info.season||{},wx=info.wx||{},L=info.L||{};
return{
night:L.night??0,under:!!info.under,day:se.day??0.5,aurora:info.aurora||0,moon:(info.moons||[]).length>0,
rain:wx.rain||0,snow:wx.snow||0,fog:wx.fog||0,heat:wx.heat||0,
spring:se.spring||0,summer:se.summer||0,autumn:se.autumn||0,winter:se.winter||0,a:se.a||0,harshYear:!!se.harshYear,
snowLand:se.snow||0,ice:se.ice||0,wet:se.wet||0,flowers:se.flowers||0,falling:se.falling||0,kid:se.kid??null,cast:[...cast],oldRuin:!!info.oldRuin,
};
}
export function murmurTopics(lk,v){
const out=[],add=(topic,w=1,l=null)=>out.push({key:l?`${topic}:${l.id}`:topic,list:MURMUR[topic],nm:l?.name||null,w});
const P=v?.planet;
if(!lk||!P||P.forming!=null||P.shatter||v.crisis||v.wreck)return out;
const night=lk.night>0.6,lin=v.lineages||[],alive=(v.civs||[]).filter((c)=>c.state==='alive');
if(!lin.length)add('empty');
if(lk.under)add('sea',1.2);
else{
if(night){if(lk.aurora>0.2)add('aurora',2);else if(lk.moon)add('moon');add('night',0.8);}
if(lk.day<0.06&&night)add('polarNight',1.5);else if(lk.day>0.94)add('whiteNight',1.5);
if(lk.rain>0.4)add('rain',2);else if(lk.snow>0.4)add('snowing',2);else if(lk.fog>0.5)add('fog',1.5);else if(lk.heat>0.5&&!night)add('heat');
const S=[['spring',lk.spring],['summer',lk.summer],['autumn',lk.autumn],['winter',lk.winter]].sort((x,y)=>y[1]- x[1])[0];
if(lk.a>0.25&&S[1]>0.2){
if(S[0]==='spring'&&lk.flowers>0.3)add('spring',1.5);
else if(S[0]==='summer'&&!night)add('summer');
else if(S[0]==='autumn'&&lk.falling>0.25)add('autumn',1.5);
else if(S[0]==='winter'&&lk.snowLand>0.3)add('winterSnow',1.5);
}
if(lk.ice>0.3)add('ice');
if(lk.wet>0.5)add('wetSeason');else if(lk.wet<-0.5)add('drySeason');
if(lk.a<0.08&&!lk.harshYear&&Math.abs(lk.wet)<0.1&&lin.length)add('calm',0.5);
}
if(lk.kid!=null&&lk.kid<0.6&&lk.cast.length)add('kids');
if(alive.some((c)=>c.dormant==null))add(night?'townNight':'town',1.2);else if(alive.length)add('village');
if((v.civs||[]).some((c)=>c.state==='ruin'))add('ruin',0.5);
if(lk.oldRuin)add('oldRuin',1.2);
for(const id of lk.cast.slice(0,3)){
const l=lin.find((x)=>x.id===id);if(!l?.name)continue;
const plan=l.dna?.bodyPlan,t=l.traits||{};
if(night&&(t.lamp??0)>=0.3)add('glow',1.5,l);
else if(night&&nocturnal(l))add('nightOwl',1.2,l);
if(plan==='avian'||plan==='insect'||(plan==='bat'&&night))add('flyer',1.2,l);
else if(plan==='fish'||(t.aquatic??0)>0.55)add('swimmer',1.2,l);
else if(plan==='hopper'||plan==='fluff')add(plan,1.2,l);
if(t.social==='herd'||t.social==='colony')add('herd',0.8,l);
add('critter',1,l);
}
return out;
}
const TL={
planet:()=>'星が うまれた',life:(g)=>(g.deep?'深い海の そこで はじめての 命':'海で はじめての 命'),revival:()=>'ふたたび 命が うまれた',
speciation:(g)=>PLAN_TL[g?.form]||PLAN_TL[g?.plan]||'あたらしい 命が わかれた',
extinct:()=>'いなくなった 命が いた',climate:(g)=>(g.dir>0?'星が あたたかく なった':'星が ひえて いった'),
civ:()=>'町が できた',tech:()=>'町が あたらしい ものを 作った',float:()=>'町が 空に うかんだ',ruin:()=>'町が 遺跡に なった',
oxygen:()=>'空気に 酸素が ふえた',comet:()=>'彗星の 水が ふりそそいだ',impact:(g)=>(g.natural?'星の かけらが ぶつかった':'大きな 星が ぶつかり 月が うまれた'),
tilt:()=>'星が かたむいた',volcano:()=>'火山が 火を ふいた',war:()=>'町と 町が あらそった',contact:()=>'町と 町が であった',rebirth:()=>'星が うまれかわった',
land:(g)=>(g?.kind?null:'命が 陸に あがった'),
seeds:()=>'前の星の 草の たねを まいた',
crisis:(g)=>(g.stage==='peak'?null:{sun:'たいようが あれはじめた',asteroid:'空に 星が ちかづいてきた',core:'星の なかの 力が よわった',hot:'星が 暑く なりはじめた',ice:'星が 寒く なりはじめた'}[g.kind]||'あぶない ときが きた'),
avert:()=>'町の 知恵で ふせいだ',collapse:()=>'星が くだけた',reborn:()=>'あたらしい 星が うまれた',
return:()=>'前の星の 子が かえってきた',rediscover:(g)=>(g.old!=null?'前の星の 知恵が よみがえった':null),
era:()=>null,
cycle:(g)=>`むかしの星 ${[g.land?'命が 陸へ':'',g.civ?'町が できた':'',g.avert?'あぶない ときを のりこえた':'',g.collapse?'くだけた':''].filter(Boolean).join('・')||'命の 星だった'}`,
};
const TLI={war:'impact',contact:'house',speciation:'sprout',rebirth:'planet',reborn:'planet',land:'sprout',avert:'wisdom',collapse:'crack',return:'sprout',rediscover:'ruin'};
const CRI={sun:'warm',hot:'warm',ice:'cool',asteroid:'impact',core:'volcano'};
const KEY=new Set(['crisis','avert','collapse','reborn','return']);
export function timeline(v,max=16){
const ms=Array.isArray(v.milestones)&&v.milestones.length?v.milestones:null,cur=v.cycle||0;
let src;
if(ms)src=ms.map((m)=>({type:m.type,t:m.tick??m.t??0,cycle:m.cycle??0,tags:m.tags||{},text:m.text,cause:m.cause}));
else{
const H=v.history||[],nR=H.filter((e)=>e.type==='reborn').length;let cy=cur - nR;
src=H.map((e)=>{if(e.type==='reborn')cy++;return{type:e.type,t:e.t,cycle:cy,tags:e.tags||{},cause:e.cause};});
}
const lineOf=(e)=>{const f=TL[e.type],s=f?f(e.tags):e.text&&fontOK(e.text)?e.text:null;return s?(e.tags.more?'なんども ':'')+ s:null;};
const all=src.filter((e)=>lineOf(e)),now=v.tick??0,here=all.filter((e)=>e.cycle===cur),t0=here.length?here[0].t:now,span=Math.max(1,now - t0);
let H=all;
if(!ms){
const firsts=new Set(),seen=new Set(),recent=new Set(all.slice(-5)),cnt={};
for(const e of all){const k=`${e.cycle}:${e.type}`;if(!seen.has(k)){seen.add(k);firsts.add(e);}}
H=all.filter((e)=>KEY.has(e.type)||((firsts.has(e)||recent.has(e))&&(cnt[`${e.cycle}:${e.type}`]=(cnt[`${e.cycle}:${e.type}`]||0)+ 1)<=2));
}
let out=[],civ=new Set();
for(const e of H){
const text=lineOf(e),age=(now - e.t)/ span,when=e.cycle<cur?'まえの星':age>0.6?'むかし':age>0.2?'すこしまえ':'さいきん';
const last=out[out.length - 1];
if(last&&last.cycle!==e.cycle)out.push({sep:true,icon:'star',text:'',when:''});
else if(last&&!last.sep&&last.text===text){last.when=when;continue;}
const firstCiv=e.type==='civ'&&!civ.has(e.cycle);if(firstCiv)civ.add(e.cycle);
const act=causeOf(e)?.act,col=act&&ACTN[act]&&ACT_COL[act];
out.push({type:e.type,cycle:e.cycle,icon:e.type==='crisis'?CRI[e.tags.kind]||'impact':eventIcon(e)||TLI[e.type]||'planet',text:firstCiv?'はじめての 町が できた':text,when,...(col?{act,col:col.join(',')}:{})});
}
while(out.length>max){
let c=0;const by=new Map();
out.forEach((x,i)=>{if(x.sep)c++;else if(i>0&&!KEY.has(x.type))(by.get(c)||by.set(c,[]).get(c)).push(i);});
let best=null;for(const l of by.values())if(!best||l.length>best.length)best=l;
if(!best)break;out.splice(best[0],1);
}
out=out.filter((x,i)=>!(x.sep&&(i===0||out[i - 1]?.sep||i===out.length - 1)));
return out.map(({cycle,...x})=>x);
}
export const FONT_BASE='集引寄降岩氷石温冷雨宇宙星屑写送彗衝突火山力生強育繁探求大気命文明' + '万下億冷原命地多寄寒島年待族晶械森機殻水海消湿満溶漠生町砂種空素結草荒菌跡遺酸野浮月雲前大巨谷光湖毒色絶滅広';
const FONT=new Set(FONT_BASE + INFO_KANJI + TALK_KANJI);
const KANA_OK=/[\u3041-\u3096\u30A1-\u30FAー、。・「」！？ ]/;
export const fontOK=(s)=>{for(const ch of s)if(!KANA_OK.test(ch)&&!FONT.has(ch))return false;return true;};
const HELLO_WAIT=60e3,BODY_CHECK=1000;
export function makeAssistant(holo,clock=()=>performance.now(),opts={}){
const rand=opts.rand||null,look=opts.look||null,pick=makeBag(rand);
let seenEv=null;
let era=null,seen=null,lastTalk=-1e12,lastEra=-1e12,cycle=null,wreck=null,later=[],hello=null;
let toldEra=null,eraAt=-1e12,lastChange=-1e12,pendingChange=null;
let calmFrom=-1e12,murmurWait=MURMUR_QUIET,lastBody=-1e12;
const said=new Map(),plans=new Set(),mumbled=new Map();
const say=(title,lines,now)=>{if(holo.busy)return false;holo.talk(title,lines,TALK_MS);lastTalk=now;return true;};
const knowPlans=(v,cy)=>{for(const l of v.lineages||[])if(NEW_PLANS.has(planKey(l.dna)))plans.add(`${cy}:${planKey(l.dna)}`);};
return{
tick(v,quiet=false,inWindow=true){
const now=clock(),e=eraOf(v),H=v.history||[],cy=v.cycle||0,wr=!!v.wreck;
const E=v.events||[];
if(!seen||quiet){if(v.wise)said.set(`wise:${cy}`,now);seen=histMark(H);seenEv=histMark(E);era=toldEra=e;cycle=cy;wreck=wr;later=[];calmFrom=now;knowPlans(v,cy);return;}
if(cy!==cycle||v.planet?.shatter||wr||!inWindow)era=toldEra=e;
if(wr&&!wreck&&say('',pick(DUST_SAY),now))lastTalk=now;
cycle=cy;wreck=wr;
if(hello&&now - hello.at>HELLO_WAIT)hello=null;
if(hello&&inWindow&&!holo.busy){holo.talk('おかえり',hello.lines,TALK_MS + 2000);hello=null;lastTalk=now;return;}
if(inWindow&&later.length&&!holo.busy&&now - lastTalk>TALK_MS + 800){say('',later.shift(),now);return;}
if(e!==era){era=e;eraAt=now;}
if(toldEra!==era&&now - lastEra>ERA_GAP&&now - eraAt>ERA_SETTLE){
const line=eraLine(toldEra,era,pick);
if(!line)toldEra=era;else if(now - lastTalk>2500&&say('',[line],now)){lastEra=now;toldEra=era;}
}
if(v.wise&&e==='life'&&inWindow&&!said.has(`wise:${cy}`)&&now - lastEra>ERA_GAP&&now - lastTalk>2500&&say('',[pick(WISE_SAY)],now)){said.set(`wise:${cy}`,now);lastEra=now;}
const fresh=freshSince(H,seen);seen=histMark(H);
const freshE=freshSince(E,seenEv);seenEv=histMark(E);
const small=freshE.filter((ev)=>!ev.major&&ev.cause);
for(const ev of[...freshE].reverse()){if(!ev.tags?.watch||!inWindow)continue;const line=changeLine(ev,v,pick);if(line){pendingChange={line,at:now,cause:!!ev.cause,type:ev.type};break;}}
if(look&&inWindow&&now - lastBody>BODY_CHECK){
lastBody=now;const lk=look();
for(const id of lk?.cast||[]){
const l=(v.lineages||[]).find((x)=>x.id===id),k=`${cy}:${planKey(l?.dna)}`;
if(!l||!NEW_PLANS.has(planKey(l.dna))||plans.has(k))continue;
plans.add(k);const line=newBodyLine(l,pick);if(line)pendingChange={line,at:now,cause:false,type:'body'};
break;
}
}
if(fresh.length||small.length){
let spoke=false;
for(const ev of fresh){
if(!crisisLines(ev))continue;
const key=`c:${ev.type}:${ev.tags?.kind}:${ev.tags?.stage}:${ev.t}`;if(said.has(key))continue;said.set(key,now);
const cl=crisisLines(ev,pick);
if((ev.type==='return'||ev.type==='rediscover')&&!inWindow){if(later.length<3)later.push(cl);continue;}
if(!spoke&&now - lastTalk>2500&&say('',cl,now))spoke=true;else if(later.length<3)later.push(cl);
}
if(fresh.some((ev)=>crisisLines(ev)))return;
for(const ev of[...small,...fresh].sort((x,y)=>(y.t??0)-(x.t??0))){
const key=`${causeOf(ev)?.act}:${ev.type}`;
if(!connectLine(ev)||now - lastTalk<TALK_GAP||now -(said.get(key)??-1e12)<SAME_GAP)continue;
if(say('',[connectLine(ev,pick)],now)){said.set(key,now);if(pendingChange?.cause)pendingChange=null;}
break;
}
}
if(pendingChange&&(now - pendingChange.at>CHANGE_KEEP||(pendingChange.type==='ruin'&&now - lastEra<30e3)))pendingChange=null;
if(pendingChange&&inWindow&&now - lastChange>CHANGE_GAP&&now - lastTalk>TALK_MS + 1500&&say('',[pendingChange.line],now)){lastChange=now;pendingChange=null;}
if(look&&inWindow&&!holo.busy&&!pendingChange&&!later.length&&now - Math.max(lastTalk,calmFrom)>murmurWait){
const tops=murmurTopics(look(),v).filter((x)=>x.list&&now -(mumbled.get(x.key)??-1e12)>MURMUR_RECENT);
calmFrom=now;murmurWait=MURMUR_QUIET +(rand?rand()*MURMUR_JITTER:0);
if(tops.length){
let r=rand?rand()*tops.reduce((a,x)=>a + x.w,0):0,top=tops[0];
for(const x of tops){r -=x.w;if(r<0){top=x;break;}}
if(say('',[fill(pick(top.list),{nm:top.nm})],now))mumbled.set(top.key,now);
}
}
},
welcome(a,b,awayMs){
const now=clock(),H=b.history||[],sb={...snapOf(b),planet:b.planet??null};
if(a.mk){const fr=freshSince(H,a.mk);sb.avert=(a.avert||0)+ fr.filter((ev)=>ev.type==='avert').length;sb.back=(a.back||0)+ fr.filter((ev)=>ev.type==='return').length;}
const lines=welcomeLines(a,sb,awayMs,undefined,pick);era=eraOf(b);seen=histMark(H);seenEv=histMark(b.events||[]);
if(holo.busy){hello={lines,at:now};return;}
holo.talk('おかえり',lines,TALK_MS + 2000);lastTalk=now;
},
timeline(v){holo.timeline(timeline(v));},
get lastTalk(){return lastTalk;},
};
}
