import{step,view}from './world.js';
export function usableUniverse(u){
if(!u||typeof u!=='object'||u.schemaVersion!==1)return false;
if(typeof u.seed!=='string'||!Number.isFinite(u.tick)||!Number.isFinite(u.stardust))return false;
try{
const t=JSON.parse(JSON.stringify(u));
step(t,1);
view(t);
return Number.isFinite(t.tick)&&Number.isFinite(t.stardust);
}catch{
return false;
}
}
