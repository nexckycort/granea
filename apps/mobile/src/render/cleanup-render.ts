import {FilterMode,MipmapMode,Skia,TileMode,processUniforms,type SkShader} from '@shopify/react-native-skia';
import {runtimeCache} from './runtime-cache';
import type {Edit} from '../editor/model';
import {dehazeSource,denoiseMinEdge,denoiseSource,denoiseUniforms} from './cleanup-shader';
import type {HazeTexture} from './haze-texture';
import {spatialSamples} from './spatial-effects';
import type {Link} from './stage-plan';

const effects=runtimeCache();
const cleanupEffect=(source:string)=>effects.required(source,'No se pudo limpiar la foto.');

type Own=<T extends {dispose():void}>(resource:T)=>T;
type Step=Link&{apply(own:Own,child:SkShader):SkShader};
type Target={width:number;height:number;aspect:number;haze?:HazeTexture;preview:boolean};

/**
 * Noise goes first, because dehazing amplifies it. A composition has no haze map: the estimate belongs to one photo, and frames from two would not match.
 */
export function cleanupSteps({cleanup,composition}:Edit,{width,height,aspect,haze,preview}:Target):Step[]{
 if(!cleanup)return [];
 const steps:Step[]=[];
 const add=(samples:number,apply:Step['apply'])=>steps.push({samples,apply(own,child){
  try{return apply(own,child);}
  catch(error){
   if(!preview)throw error;
   return child;
  }
 }});
 if(cleanup.noise>0&&Math.max(width,height)>=denoiseMinEdge)add(spatialSamples('denoise'),(own,child)=>{
  const effect=cleanupEffect(denoiseSource);
  return own(effect.makeShaderWithChildren(processUniforms(effect,denoiseUniforms(cleanup.noise,width,height,aspect)),[child]));
 });
 if(cleanup.dehaze!==0&&!composition&&(haze||!preview))add(1,(own,child)=>{
  if(!haze)throw new Error('No se pudo analizar la neblina de la foto.');
  const effect=cleanupEffect(dehazeSource);
  const matrix=own(Skia.Matrix());
  matrix.scale(width/haze.image.width(),height/haze.image.height());
  const map=own(haze.image.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None,matrix));
  return own(effect.makeShaderWithChildren(processUniforms(effect,{amount:[cleanup.dehaze/100],airlight:[haze.airlight]}),[child,map]));
 });
 return steps;
}
