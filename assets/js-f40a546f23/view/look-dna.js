const r2=(x)=>Math.round(x*100)/ 100;
export function lookDna(dna,genome,t){
const photo=genome?.photo??0,warn=(t?.toxin??0)*(0.35 + 0.65*(t?.colorful??0));
if(photo<0.35&&warn<0.35)return dna;
return{...dna,...(photo>=0.35?{leaf:r2(photo)}:{}),...(warn>=0.35?{warn:r2(warn)}:{})};
}
