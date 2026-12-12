export function hashString(s){
let h=2166136261>>>0;
const str=String(s),n=str.length;
for(let i=0;i<n;i++){
let c=str.charCodeAt(i);
if(c>=0xd800&&c<=0xdbff&&i + 1<n){const e=str.charCodeAt(i + 1);if(e>=0xdc00&&e<=0xdfff){c=(c - 0xd800)*0x400 +(e - 0xdc00)+ 0x10000;i++;}}
h^=c;
h=Math.imul(h,16777619)>>>0;
}
return h>>>0;
}
export function mulberry32(seed){
let a=seed>>>0;
return function next(){
a=(a + 0x6d2b79f5)>>>0;
let t=a;
t=Math.imul(t^(t>>>15),t|1);
t^=t + Math.imul(t^(t>>>7),t|61);
return((t^(t>>>14))>>>0)/ 4294967296;
};
}
export function hashMore(h,s){
const str=String(s),n=str.length;
for(let i=0;i<n;i++){
let c=str.charCodeAt(i);
if(c>=0xd800&&c<=0xdbff&&i + 1<n){const e=str.charCodeAt(i + 1);if(e>=0xdc00&&e<=0xdfff){c=(c - 0xd800)*0x400 +(e - 0xdc00)+ 0x10000;i++;}}
h^=c;
h=Math.imul(h,16777619)>>>0;
}
return h>>>0;
}
export function rngHead(...head){
const h0=hashString(`${head.join(':')}:`);
return(tail)=>rngOf(hashMore(h0,tail==null?'':tail));
}
export function makeRng(...keys){return new Rng(hashString(keys.join(':')));}
const rngOf=(seed)=>new Rng(seed);
class Rng{
constructor(seed){this.a=seed>>>0;}
next(){
this.a=(this.a + 0x6d2b79f5)>>>0;
let t=this.a;
t=Math.imul(t^(t>>>15),t|1);
t^=t + Math.imul(t^(t>>>7),t|61);
return((t^(t>>>14))>>>0)/ 4294967296;
}
int(lo,hi){return lo + Math.floor(this.next()*(hi - lo + 1));}
range(lo,hi){return lo + this.next()*(hi - lo);}
pick(arr){return arr[Math.floor(this.next()*arr.length)];}
chance(p){return this.next()<p;}
}
export const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
