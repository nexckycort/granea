import {bands,clamp,freshEdit,line,type Channel,type ColorBand,type Edit} from '../editor/model';
import type {EffectLayer} from './layers';

export const gradingEffects=[
 {id:'layer-curves',name:'Curvas RGB y por canal',min:0,max:100,initial:100},
 {id:'luminance-curve',name:'Curva de luminancia',min:0,max:100,initial:100},
 {id:'layer-hsl',name:'HSL de ocho rangos',min:0,max:100,initial:100},
] as const;

const channels:Channel[]=['RGB','R','G','B'];
const asRecord=(value:unknown)=>value&&typeof value==='object'?value as Record<string,unknown>:{};

function number(value:unknown,min:number,max:number,fallback:number){
 return typeof value==='number'&&Number.isFinite(value)?clamp(value,min,max):fallback;
}

function curve(input:unknown){
 return line.map((neutral,index)=>number(Array.isArray(input)?input[index]:undefined,0,1,neutral));
}

export function validateGrading(value:unknown){
 const item=asRecord(value);
 const curves=asRecord(item.curves);
 const hsl=asRecord(item.hsl);
 return {
  curves:Object.fromEntries(channels.map(channel=>[channel,curve(curves[channel])])) as Edit['curves'],
  luminance:curve(item.luminance),
  hsl:Object.fromEntries(bands.map(band=>{
   const selected=hsl[band];
   const values=Array.isArray(selected)?selected:[];
   return [band,[0,1,2].map(index=>number(values[index],-100,100,0))];
  })) as Record<ColorBand,[number,number,number]>,
 };
}

export type LayerGrading=ReturnType<typeof validateGrading>;

export function gradingEdit(layer:EffectLayer){
 const grading=layer.grading??validateGrading(undefined);
 const scale=layer.amount*layer.intensity/10000;
 const edit=freshEdit();
 const interpolate=(points:number[])=>points.map((point,index)=>line[index]+(point-line[index])*scale);
 if(layer.type==='layer-curves'){
  for(const channel of channels)edit.curves[channel]=interpolate(grading.curves[channel]);
 }
 if(layer.type==='luminance-curve')edit.luminanceCurve=interpolate(grading.luminance);
 if(layer.type==='layer-hsl'){
  for(const band of bands){
   const [h,s,l]=grading.hsl[band];
   edit.hsl[band]=[h*scale,s*scale,l*scale];
  }
 }
 return edit;
}
