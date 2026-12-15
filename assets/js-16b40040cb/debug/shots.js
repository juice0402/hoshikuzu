import{SCENES,grow}from './scenes.js';
const byName=(n)=>{const sc=SCENES.find((x)=>x.name===n);if(!sc)throw new Error(`場面がない：${n}`);return sc;};
const TOWN={name:'スクショ：町',mode:'window',seed:'shot-town-37',opts:{gather:300,form:'rock',ticks:3500},season:1};
export const SHOTS={
dust:{...byName('宇宙のはじめ'),taps:12,revealed:false},
born:byName('生まれかけ（彗星→火山→衝突）'),
life:{...byName('緑の星・昼'),season:1},
holo:{...byName('緑の星・昼'),season:1,holo:true},
town:{...TOWN,time:0.68},
photo:{...TOWN,time:0.45,card:true},
};
export function shotScene(name){
const sc=Object.hasOwn(SHOTS,name)?SHOTS[name]:null;
return sc?{s:grow(sc.seed,sc.opts),sc}:null;
}
