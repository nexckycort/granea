import {gradingEffects,validateGrading,type LayerGrading} from './layer-grading';
import {validateCube,type CubeLut} from '../presets/cube-lut';
import {spatialEffects,spatialSampleBudget,spatialSamples,type SpatialId} from '../render/spatial-effects';
import {bounded as boundedOr,isObject} from '../lib/validate';
import {labelLimit} from '../frames/edge-font';
import type {EdgePrint} from '../frames/edge-print';
import {addBelowFilm,filmKind} from '../frames/film-geometry';
import {filmPush,isFilmId,pushLimits,stockOf,type FilmId} from '../film/stocks';
import type {Lens} from '../lens/lens';
import {decodeLight,lightKind,lightUniform,type LightSettings} from './layer-lights';

export const pointEffects = [
 {id:'exposure', name:'Exposición', min:-100, max:100, initial:15},
 {id:'contrast', name:'Contraste', min:-100, max:100, initial:20},
 {id:'saturation', name:'Saturación', min:-100, max:100, initial:20},
 {id:'gamma', name:'Gamma', min:25, max:300, initial:120},
 {id:'invert', name:'Invertir', min:0, max:100, initial:100},
 {id:'threshold', name:'Umbral', min:0, max:100, initial:50},
 {id:'posterize', name:'Posterizar', min:2, max:32, initial:5},
 {id:'monochrome', name:'Monocromo', min:0, max:100, initial:100},
 {id:'fade', name:'Negros mate', min:0, max:100, initial:25},
 {id:'temperature', name:'Temperatura', min:-100, max:100, initial:20},
 {id:'grain', name:'Grano', min:0, max:100, initial:25},
 {id:'vignette', name:'Viñeta', min:0, max:100, initial:25},
 {id:'duotone', name:'Duotono', min:0, max:100, initial:65},
 {id:'highlights', name:'Altas luces', min:-100, max:100, initial:-20},
 {id:'shadows', name:'Sombras', min:-100, max:100, initial:20},
 {id:'vibrance', name:'Vibrancia', min:-100, max:100, initial:20},
 {id:'tint', name:'Matiz', min:-100, max:100, initial:15},
 {id:'whites', name:'Blancos', min:-100, max:100, initial:15},
 {id:'blacks', name:'Negros', min:-100, max:100, initial:-15},
 {id:'scanlines', name:'Líneas de barrido', min:0, max:100, initial:30},
 {id:'film-frame', name:'Marco de película', min:1, max:20, initial:5},
 {id:'instant-frame', name:'Marco instantáneo', min:1, max:20, initial:6},
 {id:'light-leak',name:'Fuga de luz',min:0,max:100,initial:35},
 {id:'dust',name:'Polvo',min:0,max:100,initial:25},
 {id:'scratches',name:'Rayas de película',min:0,max:100,initial:25},
 {id:'split-tone',name:'Virado dividido',min:0,max:100,initial:30},
 {id:'color-shift',name:'Desplazamiento de tono',min:-180,max:180,initial:25},
 {id:'color-balance',name:'Balance de color',min:-100,max:100,initial:25},
 {id:'channel-mixer',name:'Mezclador de canales',min:-100,max:100,initial:30},
 {id:'black-point',name:'Punto negro',min:0,max:50,initial:8},
 {id:'white-point',name:'Punto blanco',min:50,max:100,initial:93},
 {id:'rolloff',name:'Compresión de altas luces',min:0,max:100,initial:30},
 {id:'shadow-recovery',name:'Recuperación de sombras',min:0,max:100,initial:30},
 {id:'frame-35',name:'Marco de 35 mm',min:1,max:18,initial:8},
 {id:'frame-120',name:'Marco de película 120',min:1,max:18,initial:6},
 {id:'frame-slide',name:'Montura de diapositiva',min:1,max:18,initial:9},
 {id:'frame-ccd',name:'Marco de impresión CCD',min:1,max:18,initial:5},
 // Saved layers keep their name, but the shader numbers effects by position: add new ones at the end.
 {id:'organic-grain',name:'Grano orgánico',min:0,max:100,initial:25},
 {id:'light-warm-veil',name:'Velo cálido',min:0,max:100,initial:45},
 {id:'light-soft-burn',name:'Quemado suave',min:0,max:100,initial:45},
 {id:'light-orange-glow',name:'Resplandor naranja',min:0,max:100,initial:45},
 {id:'light-faceted-glass',name:'Cristal facetado',min:0,max:100,initial:45},
 {id:'light-prism',name:'Arcoíris de prisma',min:0,max:100,initial:45},
 {id:'light-edge-leak',name:'Fuga en el borde',min:0,max:100,initial:45},
 // The amount of a film is its frame number, and its intensity the brightness of the text on the edge.
 {id:'film-135',name:'Tira de 35 mm',min:0,max:99,initial:1},
 {id:'film-120',name:'Tira de 120',min:0,max:99,initial:1},
 {id:'film-4x5',name:'Placa 4×5',min:0,max:99,initial:1},
 {id:'camera-dust',name:'Polvo fino',min:0,max:100,initial:45},
 {id:'glints',name:'Destellos',min:0,max:100,initial:40},
 {id:'kira-cross',name:'Kira · Cruz',min:0,max:100,initial:40},
 {id:'kira-star',name:'Kira · Estrella',min:0,max:100,initial:40},
 {id:'kira-diamond',name:'Kira · Diamante',min:0,max:100,initial:40},
] as const;

export const effects=[...pointEffects,...spatialEffects,...gradingEffects,{id:'cube-lut',name:'3D LUT',min:0,max:100,initial:100},
 // The amount is the push or pull in stops. The table of the film is never stored.
 {id:'film-stock',name:'Película simulada',...pushLimits,initial:0}] as const;

export type EffectId = typeof effects[number]['id'];
export type EffectLayer = {id:string; type:EffectId; amount:number; intensity:number; enabled:boolean; radius?:number; threshold?:number; angle?:number; lut?:CubeLut; film?:FilmId; grading?:LayerGrading; /** Text on the edge of a film. */ label?:string}&LightSettings;
export const layerLimit = 24;

/** Every spatial layer reads the finished image below it once per sample, so the per-pixel cost is a sum. */
export function spatialCost(layers:EffectLayer[]){
 return layers.reduce((cost,layer)=>{
  const effect=layer.enabled&&spatialEffects.find(item=>item.id===layer.type);
  return effect?cost+spatialSamples(effect.id):cost;
 },0);
}
/** Keeps preview and export within what low-end GPUs render without stalling. */
export const fitsSpatialBudget=(layers:EffectLayer[],eyeSharpness=0,noise=0,lens?:Lens)=>spatialCost(layers)
 +(eyeSharpness>0?spatialSamples('eye-sharpen'):0)+(noise>0?spatialSamples('denoise'):0)+(lens?spatialSamples('lens'):0)<=spatialSampleBudget;

export function validateLayers(value:unknown):EffectLayer[] {
 if (!Array.isArray(value)) return [];
 const ids = new Set<string>();
 const layers:EffectLayer[] = [];
 for (const item of value.slice(0,layerLimit)) {
  if (!isObject(item)) continue;
  const effect = effects.find(entry=>entry.id===item.type);
  if (!effect || typeof item.id!=='string'||!item.id||ids.has(item.id)) continue;
  const amount=boundedOr(item.amount,effect.min,effect.max,effect.initial);
  const intensity=boundedOr(item.intensity,0,100,100);
  const lut=effect.id==='cube-lut'?validateCube(item.lut):undefined;
  if(effect.id==='cube-lut'&&!lut)continue;
  // A film from a newer version is dropped, because no other film is a fair replacement.
  const film=effect.id==='film-stock'&&isFilmId(item.film)?item.film:undefined;
  if(effect.id==='film-stock'&&!film)continue;
  ids.add(item.id);
  const bounded=(value:unknown,min:number,max:number)=>typeof value==='number'&&Number.isFinite(value)
   ? Math.min(max,Math.max(min,value)):undefined;
  layers.push({id:item.id,type:effect.id,amount:film?filmPush(film,amount):amount,intensity,enabled:item.enabled!==false,
   ...('radius' in item?{radius:bounded(item.radius,1,100)}:{}),
   ...('threshold' in item?{threshold:bounded(item.threshold,0,100)}:{}),
   ...('angle' in item?{angle:bounded(item.angle,-180,180)}:{}),
   ...(lut?{lut}:{}),
   ...(film?{film}:{}),
   ...(lightKind(effect.id)?decodeLight(item):{}),
   ...(filmKind(effect.id)&&typeof item.label==='string'?{label:item.label.slice(0,labelLimit)}:{}),
   ...(gradingEffects.some(grading=>grading.id===effect.id)&&item.grading!==undefined?{grading:validateGrading(item.grading)}:{}),
  });
 }
 return layers;
}

export function layerUniforms(layers:readonly EffectLayer[],width:number,height:number) {
 const operations = Array<number>(layerLimit*4).fill(0);
 const lights = Array<number>(layerLimit*4).fill(0);
 let count=0;
 for (const layer of layers) {
  if (!layer.enabled || layer.intensity===0 || count===layerLimit) continue;
  operations[count*4]=pointEffects.findIndex(effect=>effect.id===layer.type)+1;
  operations[count*4+1]=layer.amount/100;
  operations[count*4+2]=layer.intensity/100;
  operations[count*4+3]=(layer.radius??30)/100;
  const kind=lightKind(layer.type);
  if(kind)for(const [index,value] of lightUniform(kind,layer).entries())lights[count*4+index]=value;
  count++;
 }
 return {operations,lights,count,layerSize:[width,height]};
}

export const defaultLabel='Granea';
function edgePrint({type,amount,label=defaultLabel}:EffectLayer,width:number,height:number):EdgePrint|undefined{
 const film=filmKind(type);
 return film&&{film,number:Math.round(amount),label,width,height};
}

export function layerPasses(layers:readonly EffectLayer[],width:number,height:number){
 const passes:({kind:'point';layers:readonly EffectLayer[];uniforms:ReturnType<typeof layerUniforms>;/** Text of the film that ends the pass. */print?:EdgePrint}|{kind:'spatial';layer:EffectLayer;effect:SpatialId;/** The photo below has no color left. */neutral:boolean}|{kind:'grading';layer:EffectLayer}|{kind:'lut';lut:CubeLut;strength:number}|{kind:'film';film:FilmId;push:number;strength:number})[]=[];
 let neutral=false;
 let pending:EffectLayer[]=[];
 function flush(){
  if(!pending.length)return;
  const print=edgePrint(pending[pending.length-1]!,width,height);
  passes.push({kind:'point',layers:pending,uniforms:layerUniforms(pending,width,height),...(print?{print}:{})});
  pending=[];
 }
 for(const layer of layers){
  if(!layer.enabled||layer.intensity===0)continue;
  if(layer.type==='cube-lut'){
   if(!layer.lut||layer.amount===0)continue;
   flush();
   passes.push({kind:'lut',lut:layer.lut,strength:layer.intensity*layer.amount/100});
  }else if(layer.type==='film-stock'){
   if(!layer.film)continue;
   flush();
   neutral=layer.intensity===100&&stockOf(layer.film).kind==='mono';
   passes.push({kind:'film',film:layer.film,push:layer.amount,strength:layer.intensity});
  }else if(gradingEffects.some(effect=>effect.id===layer.type)){
   flush();
   passes.push({kind:'grading',layer});
  }else{
   const spatial=spatialEffects.find(effect=>effect.id===layer.type);
   if(spatial){
    flush();
    passes.push({kind:'spatial',layer,effect:spatial.id,neutral});
   }else{
    if(layer.type==='monochrome'&&layer.amount===100&&layer.intensity===100)neutral=true;
    pending.push(layer);
    if(filmKind(layer.type))flush();
   }
  }
 }
 flush();
 return passes;
}

/** Keep the destination border. For older stacks with several borders, paste only the outermost one. */
export function pasteLayers(layers:EffectLayer[],clipboard:readonly EffectLayer[]){
 const border=layers.some(layer=>filmKind(layer.type))?undefined:clipboard.findLast(layer=>filmKind(layer.type));
 const added=clipboard.filter(layer=>!filmKind(layer.type));
 if(border)added.push(border);
 if(!added.length||layers.length+added.length>layerLimit)return undefined;
 return (newId:()=>string)=>added.reduce((stack,layer)=>addBelowFilm(stack,{...layer,id:newId()}),layers);
}
