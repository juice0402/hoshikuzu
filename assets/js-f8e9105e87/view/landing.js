import{makeRng}from '../core/rng.js';
export const LAND={zap1:0,zap2:300,zap3:460,on:560,onMs:750,swayMs:2600,end:2600,first:0.75};
const ramp=(x)=>Math.max(0,Math.min(1,x));
export function landFx(a,pre=true){
const pd=pre===true?0.55:Number(pre)||0,base=Math.max(0.6,pd);
const o={dim:0,noise:0,bloom:0,jx:0,jy:0,active:false};
if(a==null||a>LAND.end)return o;
o.active=true;
if(a<0){if(pd){o.dim=pd;o.noise=0.06;}return o;}
const{zap2,zap3,on,onMs}=LAND;
o.dim=a<on?base:base*(1 - ramp((a - on)/ onMs))**2;
o.noise=a<140?0.9 - a / 400:a<zap2?0.14:a<zap2 + 90?0.75:a<zap3?0.18:a<zap3 + 80?0.6:a<on + 120?0.12*(1 - ramp((a - on)/ 120)):0;
o.bloom=a>=on?0.22*Math.sin(Math.PI*ramp((a - on)/(onMs*0.7))):0;
if(a<70)o.jy=2;else if(a<140)o.jy=1;
else if(a>=zap2&&a<zap2 + 60){o.jy=1;o.jx=1;}else if(a>=zap3&&a<zap3 + 60){o.jx=-1;}
return o;
}
export function leafSway(a,j,h){
if(a==null||a<0||a>LAND.swayMs)return 0;
const up=1 - j / Math.max(1,h - 1);
return Math.round(3*up*Math.sin((2*Math.PI*a)/ 520)*Math.exp(-a / 800))||0;
}
export function makeNoise(mk,w,h){
return[0,1,2].map((n)=>{
const r=makeRng('land-noise',w,h,n),b=mk(w,h),img=b.ctx.createImageData(w,h),d=img.data;
for(let y=0;y<h;y++){
const line=r.next()<0.12?0.6:0;
for(let x=0;x<w;x++){
const o=(y*w + x)*4,v=r.next(),k=Math.min(1,v*v*1.3 + line*r.next());
d[o]=d[o + 1]=d[o + 2]=120 + 135*k;d[o + 3]=Math.round(255*Math.min(1,k*1.2));
}
}
b.ctx.putImageData(img,0,0);
return b;
});
}
export function drawLandWindow(p,win,fx,noise,now){
if(!fx.active)return;
const{x0,y0,w,h}=win;
if(fx.dim>0.01){p.globalAlpha=fx.dim;p.fillStyle='#05060d';p.fillRect(x0,y0,w,h);}
if(fx.noise>0.01&&noise){p.globalAlpha=fx.noise;p.drawImage(noise[Math.floor(now / 45)%noise.length].c,x0,y0);}
if(fx.bloom>0.01){p.globalAlpha=fx.bloom;p.fillStyle='#e8f0ff';p.fillRect(x0,y0,w,h);}
p.globalAlpha=1;
}
export function drawLeafSway(p,box,bg,spr,a){
if(a==null||a<0||a>LAND.swayMs)return;
p.drawImage(bg.c,box.x0,box.y0);
for(let j=0;j<box.h;j++)p.drawImage(spr.c,0,j,box.w,1,box.x0 + leafSway(a,j,box.h),box.y0 + j,box.w,1);
}
