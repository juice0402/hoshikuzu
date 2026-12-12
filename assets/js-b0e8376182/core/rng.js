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
export function makeRng(...keys){
const next=mulberry32(hashString(keys.join(':')));
return{
next,
int:(lo,hi)=>lo + Math.floor(next()*(hi - lo + 1)),
range:(lo,hi)=>lo + next()*(hi - lo),
pick:(arr)=>arr[Math.floor(next()*arr.length)],
chance:(p)=>next()<p,
};
}
export const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
