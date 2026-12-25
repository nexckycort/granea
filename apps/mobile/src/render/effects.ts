import {Skia} from '@shopify/react-native-skia';
import {compositionShaderSource} from '../composition/composition';
import {pointKinds,specializeLayerShader} from '../layers/layer-shader';
import type {layerUniforms} from '../layers/layers';
import {lutShaderSource} from '../presets/cube-lut';
import {editShaderSource,editVariant,type uniforms} from './shader';
import {spatialShaderSource,type SpatialId} from './spatial-effects';

type Runtime=NonNullable<ReturnType<typeof Skia.RuntimeEffect.Make>>;

const runtimes=new Map<string,Runtime|null>();
function optional(key:string,source:()=>string){
 let runtime=runtimes.get(key);
 if(runtime===undefined){
  runtime=Skia.RuntimeEffect.Make(source());
  runtimes.set(key,runtime);
 }
 return runtime;
}
function required(key:string,source:()=>string,error:string){
 const runtime=optional(key,source);
 if(!runtime)throw new Error(error);
 return runtime;
}

export function editEffect(values:ReturnType<typeof uniforms>){
 const variant=editVariant(values);
 return optional(`edit:${variant.neighbors?'neighbors':'single'}:${variant.masks}`,()=>editShaderSource(variant));
}
export const compositionEffect=()=>required('composition',()=>compositionShaderSource,'No se pudo iniciar la composición.');
export const spatialEffect=(type:SpatialId)=>required('spatial:'+type,()=>spatialShaderSource(type),'No se pudieron iniciar los efectos espaciales.');
export const lutEffect=()=>required('lut',()=>lutShaderSource,'No se pudo iniciar el shader de LUT 3D.');

const pointEffects=new Map<string,Runtime>();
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
