import {FilterMode,MipmapMode,Skia,TileMode,processUniforms,type SkImage,type SkRuntimeEffect,type SkShader} from '@shopify/react-native-skia';
import {compositionUniforms} from '../composition/composition';
import {cropSize,type Edit} from '../editor/model';
import {developPostShader,developPreShader,type DetailTextures} from '../editor/develop-render';
import {developStages} from '../editor/develop-shader';
import {gradingEdit} from '../layers/layer-grading';
import {filmShare} from '../frames/film-geometry';
import {printTexture} from '../frames/print-texture';
import {layerPasses} from '../layers/layers';
import type {PhotoFace} from '../makeup/face';
import {retouchPlan} from '../makeup/makeup-shader';
import {retouchShader} from '../makeup/retouch-render';
import {cleanupSteps} from './cleanup-render';
import {filmTexture,filmUniforms} from '../film/film-texture';
import {halationShader} from '../film/glow-map';
import type {HazeTexture} from './haze-texture';
import {compositionEffect,editEffect,layerEffect,lutEffect,spatialEffect} from './effects';
import {maskKind} from '../masks/mask-shader';
import {lutUniforms,makeLutTexture} from './lut-texture';
import {needsNeighbors,uniforms} from './shader';
import {spatialSamples,spatialUniforms} from './spatial-effects';
import {planStages,sourceStageSize,type Link} from './stage-plan';

export type Own=<T extends {dispose():void}>(resource:T)=>T;
/** `build` receives the previous stage as an image, or undefined for the first stage. */
export type Stage={width:number;height:number;inputs:readonly unknown[];build(own:Own,input?:SkImage):SkShader};
export type PhotoInput={
 image:SkImage;second?:SkImage;haze?:HazeTexture;
 /** Areas of the local masks, see `mask-texture.ts`. */
 areas?:SkImage|null;
 edit:Edit;face?:PhotoFace|null;
 width:number;height:number;sourceW:number;sourceH:number;
 /** A preview leaves out what is not ready or what the device rejects; an export fails instead. */
 preview?:{detail?:DetailTextures;maskOverlay?:string};
};
/** `image` is what the stage reads. A step that samples more than once is the first of its stage, so `child` draws just that. */
type Step=Link&{apply(own:Own,child:SkShader,image:SkImage):SkShader};

const maxStagePixels=36_000_000;

const run=(own:Own,effect:SkRuntimeEffect,values:Parameters<typeof processUniforms>[1],children:SkShader[])=>
 own(effect.makeShaderWithChildren(processUniforms(effect,values),children));

/** `share` is the part of the output that shows the image, when film around it shrinks it further. */
function imageShader(own:Own,image:SkImage,width:number,height:number,share=1){
 const x=width/image.width(),y=height/image.height();
 const matrix=own(Skia.Matrix());
 matrix.scale(x,y);
 // Strong downscales, such as 1080 px exports or GIF frames from 48 MP photos, alias without mipmaps.
 const mipmap=Math.min(x,y)*share<.5?MipmapMode.Linear:MipmapMode.None;
 return own(image.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,mipmap,matrix));
}

function sourceSteps({image,second,haze,edit,face,sourceW,sourceH,preview}:PhotoInput,width:number,height:number){
 const {composition}=edit;
 // Eye sharpening and makeup go over the clean photo. A composition is cleaned as a whole, so both of its photos match.
 const cleanup=cleanupSteps(edit,{width,height,haze,preview:!!preview,aspect:composition?.kind==='half-frame'?1.5:sourceW/sourceH});
 const steps:Step[]=composition?[]:[...cleanup];
 const retouch=retouchPlan(edit,face,width,height,sourceW/sourceH);
 if(retouch)steps.push({samples:retouch.samples,apply(own,child){
  try{return retouchShader(retouch,child,own);}
  catch(error){
   if(!preview)throw error;
   return child;
  }
 }});
 if(composition&&second)steps.push({samples:4,apply:(own,child)=>
  run(own,compositionEffect(),compositionUniforms(composition,width,height,sourceW/sourceH),[child,imageShader(own,second,width,height)])});
 if(composition)steps.push(...cleanup);
 const {pre}=developStages(edit.develop,!!composition);
 const features={...pre,detail:pre.detail&&(!preview||!!preview.detail)};
 if(features.detail||features.sharpen||features.calibration)steps.push({samples:features.sharpen?5:1,apply:(own,child)=>
  developPreShader(edit.develop,features,image,child,width,height,own,Math.max(sourceW,sourceH),preview?.detail)});
 return steps;
}

function outputSteps({edit,areas,preview,width,height,sourceW,sourceH}:PhotoInput){
 const values=uniforms(edit,width,height,sourceW,sourceH,{areas:!preview||!!areas,overlay:preview?.maskOverlay});
 const steps:Step[]=[{samples:needsNeighbors(values)?25:1,apply(own,child){
  const effect=editEffect(values);
  if(!effect)throw new Error('No se pudo iniciar el motor de edición.');
  if(maskKind(values)!=='areas')return run(own,effect,values,[child]);
  if(!areas)throw new Error('No se pudo preparar la máscara.');
  return run(own,effect,values,[child,own(areas.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None))]);
 }}];
 const {post}=developStages(edit.develop,!!edit.composition);
 steps.push({samples:1,apply:(own,child)=>developPostShader(edit.develop,post,child,width,height,own)});
 for(const pass of layerPasses(edit.layers??[],width,height))steps.push({
  samples:pass.kind==='spatial'?spatialSamples(pass.effect):1,
  apply(own,child,image){
   switch(pass.kind){
    case 'lut':{
     const texture=makeLutTexture(pass.lut);
     if(!texture){
      if(preview)return child;
      throw new Error('No se pudo crear la textura del LUT 3D.');
     }
     const sampler=own(texture.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None));
     return run(own,lutEffect(),lutUniforms(pass.lut,pass.strength),[child,sampler]);
    }
    case 'film':{
     const texture=filmTexture(pass.film,pass.push);
     if(!texture)throw new Error('No se pudo crear la textura del LUT 3D.');
     return run(own,lutEffect(),filmUniforms(pass.strength),[child,own(texture.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None))]);
    }
    case 'point':{
     const texture=pass.print&&printTexture(pass.print);
     if(texture===null&&!preview)throw new Error('No se pudo dibujar el texto de la película.');
     const text=texture?[own(texture.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None))]:[];
     return run(own,layerEffect(pass.uniforms,!!texture),pass.uniforms,[child,...text]);
    }
    case 'spatial':return pass.effect==='film-halation'?halationShader(own,image,pass.layer,pass.neutral):run(own,spatialEffect(pass.effect),spatialUniforms(pass.layer,width,height),[child]);
    case 'grading':{
     const graded=uniforms(gradingEdit(pass.layer),width,height,width,height);
     const effect=editEffect(graded);
     if(!effect)throw new Error('No se pudo iniciar el motor de edición.');
     return run(own,effect,graded,[child]);
    }
   }
  },
 });
 return steps;
}

/**
 * Splits a render into stages that each compile to a small program. Preview and export run the same stages.
 * `sourceStages` counts the leading stages that still read the original photo.
 */
export function photoStages(input:PhotoInput){
 const {image,edit,width,height}=input;
 const output=outputSteps(input);
 let size={width,height};
 let source=planStages(sourceSteps(input,width,height));
 const separate=source.length>1||(source.length===1&&output[0].samples>1);
 if(separate){
  // A crop enlarges part of the photo, so the intermediate image keeps the resolution that part needs.
  size=sourceStageSize(size,{width:image.width(),height:image.height()},cropSize(image.width(),image.height(),edit),maxStagePixels);
  source=planStages(sourceSteps(input,size.width,size.height));
 }
 const {layers,...settings}=edit;
 const groups=separate?[...source,...planStages(output)]:planStages([...source.flat(),...output]);
 const sourceStages=separate?source.length:1;
 // Only the last stage draws the film and reads every layer, so finished stages never depend on it.
 const share=filmShare(layers);
 const photo=[image,input.second,input.haze,input.face,input.preview?.detail,input.sourceW,input.sourceH];
 const {makeup,eyes,people,composition,develop,cleanup}=edit;
 const stages=groups.map((steps,index):Stage=>{
  const early=separate&&index<sourceStages;
  const dimensions=early?size:{width,height};
  return {...dimensions,
   inputs:[...photo,index,dimensions.width,dimensions.height,...(early?[makeup,eyes,people,composition,develop,cleanup]:[...Object.values(settings),input.areas,input.preview?.maskOverlay,...consumed(groups,index,layers)])],
   build:(own,previous)=>steps.reduce((child,step)=>step.apply(own,child,previous??image),imageShader(own,previous??image,dimensions.width,dimensions.height,index===groups.length-1?share:1)),
  };
 });
 return {stages,sourceStages};
}

/** Layers up to a stage. A later layer's slider then reuses every finished image before it. */
function consumed(groups:readonly (readonly Step[])[],index:number,layers:Edit['layers']){
 const later=groups.slice(index+1).filter(steps=>steps[0].samples>1).length;
 const active=(layers??[]).filter(layer=>layer.enabled&&layer.intensity!==0);
 return later?active.slice(0,stageEnd(active,later)):active;
}
function stageEnd(active:NonNullable<Edit['layers']>,later:number){
 let remaining=later;
 for(let i=active.length-1;i>=0;i--){
  if(layerPasses([active[i]],1,1).some(pass=>pass.kind==='spatial')&&--remaining===0)return i;
 }
 return 0;
}
