import {FilterMode,MipmapMode,Skia,TileMode,processUniforms,type SkImage,type SkRuntimeEffect,type SkShader} from '@shopify/react-native-skia';
import type {Own,Stage} from '../render/compose';
import type {DepthTexture} from './depth-image';
import {nearnessAt} from './depth';
import type {Lens} from './lens';
import {apertureSamples,fillSpread,focusUniform,reaches,workSize} from './lens-math';
import {edgeSource,fillSource,gatherSource,joinSamples,joinSource,lightScale,lightsSource,range,spillSource,veilSource} from './lens-shader';

const effects=new Map<string,SkRuntimeEffect|null>();
function effectFor(source:string){
 let effect=effects.get(source);
 if(effect===undefined){
  effect=Skia.RuntimeEffect.Make(source);
  effects.set(source,effect);
 }
 if(!effect)throw new Error('No se pudo aplicar el desenfoque de lente.');
 return effect;
}
const run=(own:Own,source:string,values:Parameters<typeof processUniforms>[1],children:SkShader[])=>{
 const effect=effectFor(source);
 return own(effect.makeShaderWithChildren(processUniforms(effect,values),children));
};

/** An image as a shader that covers `width` by `height`. */
function cover(own:Own,image:SkImage,width:number,height:number){
 const matrix=own(Skia.Matrix()),x=width/image.width(),y=height/image.height();
 matrix.scale(x,y);
 return own(image.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,Math.min(x,y)<.5?MipmapMode.Linear:MipmapMode.None,matrix));
}

export const focusOf=(lens:Lens,depth:DepthTexture)=>lens.focus?nearnessAt(depth.map,lens.focus.x,lens.focus.y):depth.focus;

type Frame={sourceW:number;sourceH:number;/** Size the whole photo has in the output. */width:number;height:number};
/**
 * The passes between the finished photo, which is stage `sharp`, and the look. `join` lays their result over the photo
 * and belongs to whichever stage draws the photo next.
 */
export function lensStages(lens:Lens,depth:DepthTexture,{sourceW,sourceH,...output}:Frame,sharp:number,first:number,photo:SkImage,inputs:readonly unknown[]){
 const work=workSize(sourceW,sourceH,output.width,output.height),edge=Math.min(work.width,work.height);
 const focus=focusOf(lens,depth),size=[work.width,work.height],blur=focusUniform(lens.aperture,focus,edge),{near}=reaches(lens.aperture,focus,edge);
 const samples=apertureSamples(lens),fill=apertureSamples(lens,2);
 const cell=Math.max(4,near/5);
 const [edges,spill,filled,gathered,lights,veil]=[first,first+1,first+2,first+3,first+4,first+5];
 const map=(own:Own,image:(index:number)=>SkImage|undefined)=>cover(own,image(edges)!,work.width,work.height);
 const focused=[...inputs,depth.image,blur[0],blur[1]];
 const passes:Omit<Stage,'small'>[]=[
  {...work,needs:[],inputs:['edges',...inputs,depth.image],
   build:own=>run(own,edgeSource,{reach:[Math.max(1,1.6*work.width/depth.map.width)]},[cover(own,depth.image,work.width,work.height)])},
  {width:Math.max(1,Math.ceil(work.width/cell)),height:Math.max(1,Math.ceil(work.height/cell)),needs:[edges],inputs:['spill',...focused],
   build:(own,image)=>run(own,spillSource,{size,focus:blur,reach:[near,cell]},[map(own,image)])},
  {...work,needs:[sharp,edges],inputs:['fill',...focused,lens.blades,lens.roundness],
   build:(own,image)=>run(own,fillSource,{size,focus:blur,offsets:fill,fill:[fillSpread,range-1,edge*.05]},[map(own,image),cover(own,image(sharp)??photo,work.width,work.height)])},
  {...work,needs:[edges,spill,filled],inputs:['gather',...focused,lens.blades,lens.roundness,lens.catEye,lens.swirl,lens.rim],
   build(own,image){
    const reach=image(spill)!,matrix=own(Skia.Matrix());
    matrix.scale(cell,cell);
    return run(own,gatherSource,{size,focus:blur,offsets:samples,reach:[near],shape:[lens.catEye/100*.75,lens.swirl/100*.75,lens.rim/100*.9]},[
     map(own,image),cover(own,image(filled)!,work.width,work.height),
     own(reach.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None,matrix))]);
   }},
 ];
 if(lens.glow>0){
  // Wide and soft, so a tiny picture holds all of it and few samples cover its spread.
  const haze={width:Math.max(1,Math.ceil(work.width/lightScale)),height:Math.max(1,Math.ceil(work.height/lightScale))};
  passes.push({...haze,needs:[filled],inputs:['lights'],build:(own,image)=>run(own,lightsSource,{size:[haze.width,haze.height],focus:blur},[cover(own,image(filled)!,work.width,work.height)])},
   {width:haze.width*2,height:haze.height*2,needs:[lights],inputs:['veil'],
    build:(own,image)=>run(own,veilSource,{size:[haze.width*2,haze.height*2],focus:blur,spread:[edge/lightScale*.22]},[cover(own,image(lights)!,haze.width*2,haze.height*2)])});
 }
 return {stages:passes.map((pass):Stage=>({...pass,small:true})),join:{samples:joinSamples,needs:[sharp,edges,gathered,...(lens.glow>0?[veil]:[])],inputs:['join',lens.glow,depth.image,blur[0],blur[1]],
  /** `width` and `height` are the space the photo is drawn in, which may have another shape. */
  apply(own:Own,child:SkShader,image:(index:number)=>SkImage|undefined,width:number,height:number){
   const x=width/sourceW,y=height/sourceH,density=Math.max(x,y),short=Math.min(sourceW,sourceH)*density;
   const layer=image(gathered)!;
   return run(own,joinSource,{size:[width,height],focus:focusUniform(lens.aperture,focus,short),stretch:[x/density,y/density],
    glow:[lens.glow/100*.8],limit:[2.5*short/edge]},[cover(own,image(edges)!,width,height),child,cover(own,layer,width,height),
    cover(own,lens.glow>0?image(veil)!:layer,width,height)]);
  }}};
}
