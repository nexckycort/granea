import {clamp,type Edit} from '../editor/model';

const channels=['R','G','B'] as const;
export type Sample={width:number;height:number;pixels:Uint8Array};
export function measure({pixels,width,height}:Sample){
 const bins={R:new Uint32Array(256),G:new Uint32Array(256),B:new Uint32Array(256),lum:new Uint32Array(256)};
 const palette=Array.from({length:3},()=>({R:0,G:0,B:0,count:0}));
 let shadows=0,lights=0,count=0,saturation=0,warmth=0;
 for(let i=0;i<width*height*4;i+=4){
  if(!pixels[i+3])continue;
  const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
  bins.R[r]++;bins.G[g]++;bins.B[b]++;
  const y=Math.round(.2126*r+.7152*g+.0722*b);
  bins.lum[y]++;
  const zone=palette[Math.floor(y/86)];
  zone.count++;
  zone.R+=r-y;zone.G+=g-y;zone.B+=b-y;
  warmth+=r-b;
  saturation+=(Math.max(r,g,b)-Math.min(r,g,b))/Math.max(24,r,g,b);
  if(Math.min(r,g,b)===0)shadows++;
  if(Math.max(r,g,b)===255)lights++;
  count++;
 }
 const divisor=Math.max(1,count);
 return {bins,count,shadows,lights,palette,saturation:saturation/divisor,warmth:warmth/divisor};
}
export type Stats=ReturnType<typeof measure>;

function percentile(bins:Uint32Array,count:number,fraction:number){
 let sum=0;
 for(let i=0;i<256;i++){
  sum+=bins[i];
  if(sum>=count*fraction)return i;
 }
 return 255;
}

export function automatic(edit:Edit,{bins,count}:Stats):Edit{
 if(!count)return edit;
 const low=percentile(bins.lum,count,.03);
 const high=percentile(bins.lum,count,.97);
 const mid=percentile(bins.lum,count,.5);
 if(high-low<4)return edit;
 // The renderer applies 2^(exposure / 50) to encoded RGB. Protect bright detail.
 const gain=clamp(Math.min(118/Math.max(mid,1),248/high),.72,1.6);
 const adjust=(value:number,delta:number)=>clamp(Math.round(value+delta),-100,100);
 return {...edit,exposure:adjust(edit.exposure,50*Math.log2(gain)),
  shadows:adjust(edit.shadows,clamp((26-low*gain)*.6,0,16)),
  highlights:adjust(edit.highlights,clamp((232-high)*.7,-16,0))};
}

// Keep endpoints fixed to avoid tinting neutral blacks and whites.
function bend(edit:Edit,delta:(channel:typeof channels[number],v:number)=>number):Edit{
 const curves={...edit.curves};
 for(const key of channels){
  curves[key]=edit.curves[key].map(v=>clamp(v+delta(key,v)*4*v*(1-v),0,1));
 }
 return {...edit,curves};
}

export function neutralize(edit:Edit,{pixels,width,height}:Sample,x:number,y:number):Edit|null{
 const rgb={R:0,G:0,B:0};
 let n=0;
 const cx=clamp(Math.floor(x*width),0,width-1),cy=clamp(Math.floor(y*height),0,height-1);
 for(let j=Math.max(0,cy-2);j<=Math.min(height-1,cy+2);j++){
  for(let i=Math.max(0,cx-2);i<=Math.min(width-1,cx+2);i++){
   const offset=(j*width+i)*4;
   if(!pixels[offset+3])continue;
   rgb.R+=pixels[offset];rgb.G+=pixels[offset+1];rgb.B+=pixels[offset+2];n++;
  }
 }
 const neutral=(rgb.R+rgb.G+rgb.B)/(3*n);
 if(!n||neutral<12||neutral>243)return null;
 return bend(edit,key=>clamp((neutral-rgb[key]/n)/255,-.18,.18));
}

export function matchColor(edit:Edit,source:Stats,target:Stats,strength:number):Edit{
 if(!source.count||!target.count||strength<=0)return edit;
 const amount=clamp(strength,0,100)/100;
 const adjust=(base:number,delta:number,limit:number)=>
  clamp(base+Math.round(clamp(delta,-limit,limit)*amount),-100,100);
 const levels=(stats:Stats)=>[.12,.5,.88].map(p=>percentile(stats.bins.lum,stats.count,p));
 const from=levels(source),to=levels(target);
 const difference=to.map((value,i)=>value-from[i]);
 const warmth=target.warmth-source.warmth;
 const saturation=target.saturation-source.saturation;
 const curves={...edit.curves};
 // Split brightness between broad tonal controls and the master curve. RGB
 // curves carry the remaining channel cast separately for each tonal zone.
 curves.RGB=edit.curves.RGB.map((v,i)=>i===0||i===4?v:
  clamp(v+clamp(difference[i-1]/510,-.11,.11)*amount,0,1));
 for(const key of channels){
  const offsets=from.map((_,i)=>{
   const a=source.palette[i],b=target.palette[i];
   if(a.count>=source.count*.03&&b.count>=target.count*.03)return b[key]/b.count-a[key]/a.count;
   // Sparse zones fall back to a color percentile minus the common light shift.
   const p=[.12,.5,.88][i];
   return percentile(target.bins[key],target.count,p)-percentile(source.bins[key],source.count,p)-difference[i];
  });
  curves[key]=edit.curves[key].map((v,i)=>i===0||i===4?v:
   clamp(v+clamp(offsets[i-1]/340,-.15,.15)*amount,0,1));
 }
 return {...edit,curves,
  temperature:adjust(edit.temperature,warmth*.36,30),
  saturation:adjust(edit.saturation,saturation*58,36),
  contrast:adjust(edit.contrast,(difference[2]-difference[0])*.16,18),
  shadows:adjust(edit.shadows,difference[0]*.36,22),
  highlights:adjust(edit.highlights,difference[2]*.36,22),
 };
}
