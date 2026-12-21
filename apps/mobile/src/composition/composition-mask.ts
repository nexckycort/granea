import {finite} from '../lib/validate';
export const maxMaskSegments=48;
export type MaskSegment=[number,number,number,number];
export type CompositionMask={segments:MaskSegment[];radius:number;softness:number;invert:boolean};

export const blankCompositionMask:CompositionMask={segments:[],radius:.13,softness:.55,invert:false};

const clamp01=(value:number)=>Math.max(0,Math.min(1,value));

export function validateCompositionMask(value:unknown):CompositionMask|undefined{
 if(typeof value!=='object'||value===null)return;
 const item=value as Record<string,unknown>;
 if(!Array.isArray(item.segments))return;
 const segments:MaskSegment[]=[];
 for(const segment of item.segments.slice(0,maxMaskSegments) as unknown[]){
  if(!Array.isArray(segment)||segment.length!==4)continue;
  const [x1,y1,x2,y2]=segment as unknown[];
  if(finite(x1)&&finite(y1)&&finite(x2)&&finite(y2))segments.push([clamp01(x1),clamp01(y1),clamp01(x2),clamp01(y2)]);
 }
 return {
  segments,
  radius:typeof item.radius==='number'&&Number.isFinite(item.radius)?Math.max(.01,clamp01(item.radius)):.13,
  softness:typeof item.softness==='number'&&Number.isFinite(item.softness)?clamp01(item.softness):.55,
  invert:item.invert===true,
 };
}

export function maskUniforms(mask?:CompositionMask){
 const maskSegments=Array<number>(maxMaskSegments*4).fill(0);
 mask?.segments.forEach((segment,index)=>{if(index<maxMaskSegments)maskSegments.splice(index*4,4,...segment);});
 return {
  maskSegments,
  maskSettings:mask?[Math.min(maxMaskSegments,mask.segments.length),mask.radius,mask.softness,mask.invert?-1:1]:[0,0,0,0],
 };
}
