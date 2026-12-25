import {addBelowFilm} from '../frames/film-geometry';
import type {Sample} from '../analysis/statistics';
import {clamp,line,type Edit} from '../editor/model';
import {validateGrading} from '../layers/layer-grading';
import {layerLimit,type EffectLayer} from '../layers/layers';

export type Base=[number,number,number];
export type Film={base:Base;dense:Base;contrast:number};
const indices=[0,1,2] as const;
const histogram=()=>indices.map(()=>new Uint32Array(256));
function percentile(bins:Uint32Array[],count:number,q:number):Base{
 const result:Base=[0,0,0];
 for(const c of indices){
  let left=Math.ceil(count*q);
  for(let value=0;value<256;value++){
   left-=bins[c][value];
   if(left<=0){result[c]=value;break;}
  }
 }
 return result;
}

export function scanFilm({pixels,width,height}:Sample):Film{
 const edge=histogram(),all=histogram();
 let borders=0,count=0;
 const margin=Math.max(1,Math.round(Math.min(width,height)*.09));
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4;
  if(pixels[i+3]<250)continue;
  for(const c of indices)all[c][pixels[i+c]]++;
  count++;
  if(Math.min(x,y,width-1-x,height-1-y)>=margin)continue;
  // Ignore the black holder and the bare backlight outside the film.
  if(Math.max(pixels[i],pixels[i+1],pixels[i+2])<40||Math.min(pixels[i],pixels[i+1],pixels[i+2])>244)continue;
  for(const c of indices)edge[c][pixels[i+c]]++;
  borders++;
 }
 const dense=percentile(all,count,.02);
 const base=borders?percentile(edge,borders,.93):percentile(all,count,.98);
 for(const c of indices){
  if(base[c]<32)base[c]=255;
  if(base[c]-dense[c]<32)dense[c]=0;
 }
 return {base,dense,contrast:0};
}

export function sampleBase({pixels,width,height}:Sample,u:number,v:number):Base|undefined{
 const x=clamp(Math.floor(u*width),0,width-1),y=clamp(Math.floor(v*height),0,height-1);
 const bins=histogram();
 let count=0;
 for(let j=Math.max(0,y-1);j<=Math.min(height-1,y+1);j++)for(let k=Math.max(0,x-1);k<=Math.min(width-1,x+1);k++){
  const i=(j*width+k)*4;
  if(pixels[i+3]<250)continue;
  for(const c of indices)bins[c][pixels[i+c]]++;
  count++;
 }
 const base=percentile(bins,count,.5);
 return Math.min(...base)>=32?base:undefined;
}

export function develop(edit:Edit,{base,dense,contrast}:Film,id:string):Edit|undefined{
 const layers=edit.layers??[];
 if(layers.length>=layerLimit)return undefined;
 const grading=validateGrading(undefined);
 const channels=['R','G','B'] as const;
 for(const c of indices){
  const range=base[c]-Math.min(base[c]-32,dense[c]);
  grading.curves[channels[c]]=line.map(x=>{
   const positive=(base[c]-255*x)/range;
   return clamp(.5+(positive-.5)*2**(contrast/100),0,1);
  });
 }
 const layer:EffectLayer={type:'layer-curves',id,enabled:true,amount:100,intensity:100,grading};
 return {...edit,layers:addBelowFilm(layers,layer)};
}
