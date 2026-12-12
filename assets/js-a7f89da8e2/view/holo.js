import{drawIcon}from './icons.js';
function fit(node,max,min){
let px=max;
node.style.fontSize=`${px}px`;
while(node.scrollWidth>node.clientWidth + 0.5&&px>min){px -=0.5;node.style.fontSize=`${px}px`;}
}
export function makeHolo(el){
const nameEl=el.querySelector('.hn'),list=el.querySelector('.hl');
let shown=null,mode=null,timer=0;
const open=(m)=>{mode=m;el.classList.toggle('talk',m==='talk');el.classList.toggle('log',m==='log');el.classList.remove('on');void el.offsetWidth;el.classList.add('on');};
const close=()=>{clearTimeout(timer);shown=null;mode=null;el.classList.remove('on');};
return{
show(info,key){
if(shown===key&&mode==='info'&&el.classList.contains('on'))return;
clearTimeout(timer);shown=key;
nameEl.textContent=info.name;
list.replaceChildren(...info.lines.map((s)=>{const li=document.createElement('li');li.textContent=s.replace(/​/g,'');return li;}));
open('info');
fit(nameEl,20,12);for(const li of list.children)fit(li,14,10.5);
},
talk(title,lines,ms=7000){
clearTimeout(timer);shown='talk';
nameEl.textContent=title||'';
list.replaceChildren(...lines.map((s)=>{const li=document.createElement('li');li.textContent=s;return li;}));
open('talk');
timer=setTimeout(()=>{if(mode==='talk')close();},ms);
},
wait(lines,p){
if(shown!=='wait'||!el.classList.contains('on')){
clearTimeout(timer);shown='wait';
nameEl.textContent='';
const bar=document.createElement('li');bar.className='bar';bar.append(document.createElement('i'));
list.replaceChildren(...lines.map((s)=>{const li=document.createElement('li');li.textContent=s;return li;}),bar);
open('talk');
}
el.style.setProperty('--p',Math.max(0,Math.min(1,p)).toFixed(3));
},
timeline(items){
clearTimeout(timer);shown='log';
nameEl.textContent='星の あゆみ';
list.replaceChildren(...items.map((it)=>{
const li=document.createElement('li'),cv=document.createElement('canvas'),w=document.createElement('i'),t=document.createElement('span');
cv.width=cv.height=16;drawIcon(cv,it.icon);
if(it.sep){li.className='sep';li.append(cv);return li;}
w.textContent=it.when;t.textContent=it.text;
li.append(cv,w,t);
if(it.act){
const c2=document.createElement('canvas');c2.width=c2.height=16;c2.className='cause';drawIcon(c2,it.act);
c2.style.setProperty('--cc',it.col);li.append(c2);
}
return li;
}));
open('log');
for(const sp of list.querySelectorAll('li > span'))fit(sp,14,10);
requestAnimationFrame(()=>{list.scrollTop=list.scrollHeight;});
},
hide:close,
get key(){return mode==='info'?shown:null;},
get mode(){return el.classList.contains('on')?mode:null;},
get waiting(){return shown==='wait'&&el.classList.contains('on');},
get busy(){return el.classList.contains('on')&&(mode==='info'||mode==='log');},
};
}
