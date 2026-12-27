import {Skia,type SkRuntimeEffect} from '@shopify/react-native-skia';
import {compositionShaderSource} from '../composition/composition';
import {pointKinds,specializeLayerShader} from '../layers/layer-shader';
import type {layerUniforms} from '../layers/layers';
import {lutShaderSource} from '../presets/cube-lut';
import {editShaderSource,editVariant,type uniforms} from './shader';
import {spatialShaderSource,type SpatialId} from './spatial-effects';
import {runtimeCache} from './runtime-cache';

const {optional,required}=runtimeCache();

export function editEffect(values:ReturnType<typeof uniforms>){
 const variant=editVariant(values);
 return optional(`edit:${variant.neighbors?'neighbors':'single'}:${variant.masks}`,()=>editShaderSource(variant));
}
export const compositionEffect=()=>required('composition','No se pudo iniciar la composición.',()=>compositionShaderSource);
export const spatialEffect=(type:SpatialId)=>required('spatial:'+type,'No se pudieron iniciar los efectos espaciales.',()=>spatialShaderSource(type));
export const lutEffect=()=>required('lut','No se pudo iniciar el shader de LUT 3D.',()=>lutShaderSource);

const pointEffects=new Map<string,SkRuntimeEffect>();
/** `printed` programs take the text of the film edge as a second child. */
export function layerEffect(values:ReturnType<typeof layerUniforms>,printed=false){
 const kinds=pointKinds(values);
 const key=kinds.join(',')+(printed?':printed':'');
 const cached=pointEffects.get(key);
 if(cached){
  pointEffects.delete(key);
  pointEffects.set(key,cached);
  return cached;
 }
 const runtime=Skia.RuntimeEffect.Make(specializeLayerShader(kinds,false,printed));
 if(!runtime)throw new Error('No se pudieron iniciar las capas de efectos.');
 // Shader objects in mounted canvases can outlive cache entries.
 if(pointEffects.size>=24){
  const oldest=pointEffects.keys().next().value;
  if(oldest!==undefined)pointEffects.delete(oldest);
 }
 pointEffects.set(key,runtime);
 return runtime;
}
