import {encodeTone} from './membrane';

/** Three box blurs, close to a Gaussian and with a cost that does not grow with its size. */
function blur(values:Float32Array,cols:number,rows:number,sigma:number){
 const radius=Math.max(1,Math.round((Math.sqrt(4*sigma*sigma+1)-1)/2)),span=radius*2+1;
 let input=values;
 for(let pass=0;pass<6;pass++){
  const across=pass%2===0,length=across?cols:rows,lines=across?rows:cols,step=across?3:cols*3;
  const output=new Float32Array(values.length);
  for(let line=0;line<lines;line++)for(let c=0;c<3;c++){
   const start=line*(across?cols*3:3)+c,last=length-1;
   let sum=0;
   for(let k=-radius;k<=radius;k++)sum+=input[start+Math.max(0,Math.min(last,k))*step]!;
   for(let i=0;i<length;i++){
    output[start+i*step]=sum/span;
    sum+=input[start+Math.min(last,i+radius+1)*step]!-input[start+Math.max(0,i-radius)*step]!;
   }
  }
  input=output;
 }
 return input;
}
function planar(rgba:Uint8Array){
 const output=new Float32Array(rgba.length/4*3);
 for(let i=0;i<rgba.length/4;i++)for(let c=0;c<3;c++)output[i*3+c]=rgba[i*4+c]!;
 return output;
}

const lightness=(r:number,g:number,b:number)=>.2126*r+.7152*g+.0722*b;

/** Brings dark circles towards the skin around the brush mark, keeping lashes, lines and pores. */
export function underEyeTone(rgba:Uint8Array,mask:Uint8Array,cols:number,rows:number,radius:number){
 const low=blur(planar(rgba),cols,rows,Math.max(1,radius*.3));
 const inside:number[]=[],around:number[]=[];
 for(let i=0;i<mask.length;i++){
  if(mask[i]!>150)inside.push(i);
  else if(mask[i]!<8)around.push(i);
 }
 const lights=Float32Array.from(mask,(_,i)=>lightness(low[i*3]!,low[i*3+1]!,low[i*3+2]!));
 const light=(i:number)=>lights[i]!;
 const byLight=(cells:number[])=>cells.sort((a,b)=>light(a)-light(b));
 if(!inside.length)return;
 const typical=byLight(inside)[inside.length>>1]!;
 const hue=(i:number)=>{const sum=low[i*3]!+low[i*3+1]!+low[i*3+2]!+1;return [low[i*3]!/sum,low[i*3+2]!/sum] as const;};
 const [red,blue]=hue(typical);
 // Hair, eyes and background around the mark are not skin and must not set the target.
 const skin=byLight(around.filter(i=>{
  const [r,b]=hue(i);
  return Math.hypot(r-red,b-blue)<.075&&light(i)>light(typical)*.8&&light(i)<light(typical)*2;
 }));
 const part=skin.slice(Math.floor(skin.length*.45),Math.ceil(skin.length*.85));
 const target=[0,1,2].map(c=>{
  return part.length<8?low[typical*3+c]!*1.12:part.reduce((sum,i)=>sum+low[i*3+c]!,0)/part.length;
 });
 const goal=lightness(target[0]!,target[1]!,target[2]!),floor=light(typical)*.55;
 const output=new Float32Array(low.length);
 for(let i=0;i<mask.length;i++){
  const dark=goal-light(i);
  if(dark<=0)continue;
  // Fades in from zero so cells close to the target do not get an edge, and leaves lashes dark.
  const weight=Math.min(1,dark/12)*Math.max(0,Math.min(1,(light(i)-floor)/(floor*.4)));
  for(let c=0;c<3;c++)output[i*3+c]=Math.max(-12,Math.min(70,(target[c]!-low[i*3+c]!)*weight));
 }
 return encodeTone(blur(output,cols,rows,Math.max(.6,radius*.12)));
}
