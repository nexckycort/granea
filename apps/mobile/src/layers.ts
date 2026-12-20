export const effects = [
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
] as const;

export type EffectId = typeof effects[number]['id'];
export type EffectLayer = {id:string; type:EffectId; amount:number; intensity:number; enabled:boolean};
export const layerLimit = 24;

export function validateLayers(value:unknown):EffectLayer[] {
 if (!Array.isArray(value)) return [];
 const ids = new Set<string>();
 const layers:EffectLayer[] = [];
 for (const item of value.slice(0,layerLimit)) {
  if (!item || typeof item !== 'object') continue;
  const effect = effects.find(entry=>entry.id===item.type);
  if (!effect || typeof item.id!=='string'||!item.id||ids.has(item.id)) continue;
  const amount = typeof item.amount==='number'&&Number.isFinite(item.amount)
   ? Math.max(effect.min,Math.min(effect.max,item.amount)) : effect.initial;
  const intensity = typeof item.intensity==='number'&&Number.isFinite(item.intensity)
   ? Math.max(0,Math.min(100,item.intensity)) : 100;
  ids.add(item.id);
  layers.push({id:item.id,type:effect.id,amount,intensity,enabled:item.enabled!==false});
 }
 return layers;
}

export function layerUniforms(layers:readonly EffectLayer[],width:number,height:number) {
 const operations = Array<number>(layerLimit*4).fill(0);
 let count=0;
 for (const layer of layers) {
  if (!layer.enabled || layer.intensity===0 || count===layerLimit) continue;
  operations[count*4]=effects.findIndex(effect=>effect.id===layer.type)+1;
  operations[count*4+1]=layer.amount/100;
  operations[count*4+2]=layer.intensity/100;
  count++;
 }
 return {operations,count,layerSize:[width,height]};
}
