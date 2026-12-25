import {Skia,processUniforms,type SkRuntimeEffect} from '@shopify/react-native-skia';

type LiveEffects={key:string;programs:readonly string[];effects:(SkRuntimeEffect|null|undefined)[]};
type EffectRuntime=typeof globalThis&{graneaLiveEffects?:LiveEffects};

const layouts=new Map<string,{effect:SkRuntimeEffect;slots:Record<string,number>}>();

/**
 * Compiling an effect only to read its uniform layout is expensive, and camera sliders rebuild the
 * renderer on every change. Layouts are compiled once per shader source and reused.
 */
function layout(source:string){
 const cached=layouts.get(source);
 if(cached)return cached;
 const effect=Skia.RuntimeEffect.Make(source);
 if(!effect)throw new Error('No se pudieron preparar los filtros de cámara.');
 const slots:Record<string,number>={};
 // Packed SkSL uniforms use slot offsets, including array elements.
 for(let i=0;i<effect.getUniformCount();i++)slots[effect.getUniformName(i)]=effect.getUniform(i).slot;
 if(layouts.size>=16){
  const oldest=layouts.keys().next().value;
  if(oldest!==undefined)layouts.delete(oldest);
 }
 const entry={effect,slots};
 layouts.set(source,entry);
 return entry;
}

export function pack(source:string,values:Parameters<typeof processUniforms>[1]){
 const {effect,slots}=layout(source);
 return {values:processUniforms(effect,values),slots};
}

/** The shaders of a look. Steps name them by position, so frames never handle their source. */
export function programList(){
 const programs:string[]=[];
 return {programs,add(source:string){
  const known=programs.indexOf(source);
  return known<0?programs.push(source)-1:known;
 }};
}

/** Keeps the compiled effects of the last look on the camera thread, reuses the ones that the new look shares, and frees the rest. */
export function liveEffects(programs:readonly string[],key:string){
 'worklet';
 const runtime=globalThis as EffectRuntime;
 const previous=runtime.graneaLiveEffects;
 if(previous?.key===key)return previous;
 const effects=programs.map(source=>{
  const index=previous?previous.programs.indexOf(source):-1;
  return index<0?undefined:previous!.effects[index];
 });
 previous?.effects.forEach(effect=>{if(effect&&!effects.includes(effect))effect.dispose();});
 return runtime.graneaLiveEffects={key,programs,effects};
}

/** Compiles on first use, so a look pays only for the steps it draws. Null means the driver rejected it. */
export function liveEffect(list:LiveEffects,index:number){
 'worklet';
 let effect=list.effects[index];
 if(effect===undefined){
  effect=Skia.RuntimeEffect.Make(list.programs[index]!);
  list.effects[index]=effect;
 }
 return effect;
}
