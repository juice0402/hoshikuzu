export const ACH_KEY='hoshikuzu.ach';
export const ACH_IDS=[
'hoshi_planet','hoshi_life','hoshi_land','hoshi_town','hoshi_photo','hoshi_contact','hoshi_rare',
'hoshi_float','hoshi_sea','hoshi_nora','hoshi_avert','hoshi_reborn','hoshi_memory',
];
const OF_EVENT={planet:'hoshi_planet',life:'hoshi_life',revival:'hoshi_life',civ:'hoshi_town',contact:'hoshi_contact',float:'hoshi_float',nora:'hoshi_nora',avert:'hoshi_avert',reborn:'hoshi_reborn'};
export function achOfEvent(ev){
if(!ev||!ev.type)return null;
if(ev.type==='land')return ev.tags?.kind?null:'hoshi_land';
if(ev.type==='rediscover')return ev.tags?.old!=null?'hoshi_memory':null;
return OF_EVENT[ev.type]||null;
}
export function makeAchieve(win,store){
let got=[];
try{got=JSON.parse(store?.getItem(ACH_KEY)||'[]');}catch{got=[];}
if(!Array.isArray(got))got=[];
got=got.filter((id)=>ACH_IDS.includes(id));
const send=(id)=>{try{if(typeof win?.APP_ACHIEVE==='function')win.APP_ACHIEVE(id);}catch{}};
const save=()=>{try{store?.setItem(ACH_KEY,JSON.stringify(got));}catch{}};
const api={
give(id){
if(!id||got.includes(id)||!ACH_IDS.includes(id))return false;
got.push(id);save();send(id);
return true;
},
events(list){if(list)for(const ev of list)api.give(achOfEvent(ev));},
planet(p){if(!p)return;if(p.rare)api.give('hoshi_rare');if(p.under)api.give('hoshi_sea');},
resend(){for(const id of got)send(id);},
get got(){return[...got];},
};
try{win?.addEventListener?.('app-gamecenter',()=>api.resend());}catch{}
api.resend();
return api;
}
