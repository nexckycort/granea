import {Skia,type SkRuntimeEffect} from '@shopify/react-native-skia';

export function runtimeCache(){
 const effects=new Map<string,SkRuntimeEffect|null>();
 // Generated variants supply a short key so the source is built only on a cache miss.
 function optional(key:string,source?:()=>string){
  let effect=effects.get(key);
  if(effect===undefined){
   effect=Skia.RuntimeEffect.Make(source?source():key);
   effects.set(key,effect);
  }
  return effect;
 }
 function required(key:string,error:string,source?:()=>string){
  const effect=optional(key,source);
  if(!effect)throw new Error(error);
  return effect;
 }
 return {optional,required};
}
