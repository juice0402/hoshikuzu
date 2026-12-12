export const BIOMES={
barren:{name:'荒れ地',veg:0,light:0,sat:-10,dry:0.2,pebbles:1,forms:{grass:1}},
lava:{name:'溶岩の野',veg:0,light:-8,sat:-20,dry:1,ash:1,forms:{crystal:1}},
icefield:{name:'氷原',veg:0.15,light:6,sat:-8,dry:0,snow:1,forms:{crystal:2,grass:1}},
tundra:{name:'ツンドラ',veg:0.5,light:2,sat:-12,dry:0.1,snow:0.45,forms:{grass:3,shrub:1,crystal:0.5}},
taiga:{name:'寒い森',veg:0.9,light:-6,sat:-2,dry:0,hue:16,forms:{sapling:4,shrub:1.5,mushroom:1}},
plains:{name:'草原',veg:0.8,light:4,sat:4,dry:0.1,forms:{grass:5,shrub:1.5,sapling:0.6}},
forest:{name:'森',veg:1.15,light:-3,sat:6,dry:0,forms:{sapling:4,shrub:3,grass:2,mushroom:0.6}},
swamp:{name:'湿地',veg:1,light:-8,sat:-6,dry:0,hue:-12,puddles:1,forms:{kelp:3,mushroom:2,glowbulb:1.5,grass:1}},
savanna:{name:'サバンナ',veg:0.55,light:4,sat:-4,dry:0.55,hue:-30,forms:{grass:5,sapling:0.8,shrub:1}},
desert:{name:'砂漠',veg:0.12,light:8,sat:-6,dry:1,dunes:1,hue:-40,forms:{shrub:2,crystal:0.5}},
jungle:{name:'ジャングル',veg:1.35,light:-4,sat:12,dry:0,hue:8,forms:{sapling:4,shrub:4,kelp:1,glowbulb:1,grass:1}},
crystal:{name:'結晶の野',veg:0.9,light:2,sat:8,dry:0,crystals:1,forms:{crystal:3,glowbulb:3,mushroom:1.5,grass:1}},
};
export function pickBiome(t,hum,plant,hot,mystic){
if(hot>95)return 'lava';
if(plant<0.04)return t<-8?'icefield':'barren';
if(mystic&&plant>0.2&&t>-5&&t<45)return 'crystal';
if(t<-8)return 'icefield';
if(t<2)return 'tundra';
if(t<10)return hum>0.3?'taiga':'tundra';
if(t<26)return hum>0.72?'swamp':hum>0.45&&plant>0.4?'forest':'plains';
if(t<36)return hum>0.55&&plant>0.4?'jungle':hum>0.72?'swamp':'savanna';
return hum>0.6&&plant>0.45?'jungle':'desert';
}
export function pickForms(biome,n,r){
const f=BIOMES[biome].forms,keys=Object.keys(f),total=keys.reduce((a,k)=>a + f[k],0);
return Array.from({length:n},()=>{let x=r.next()*total;for(const k of keys){x -=f[k];if(x<=0)return k;}return keys[0];});
}
