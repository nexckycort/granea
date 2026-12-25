import {BlendMode,Skia,createPicture,type SkImage,type SkPicture,type SkShader} from '@shopify/react-native-skia';
import {useEffect,useMemo,useState} from 'react';
import {offscreen} from './offscreen';
import {photoStages,type Own,type PhotoInput} from './compose';
import {reportError} from '../lib/report-error';

/** Draws a stage at once on the shared surface. The result does not belong to the GPU, so any thread can use it. */
export function rasterize(shader:SkShader,width:number,height:number){
 const target=offscreen(width,height);
 if(!target)throw new Error('Memoria insuficiente para la vista previa.');
 const paint=Skia.Paint();
 try{
  paint.setShader(shader);
  // The shared surface still holds older pixels, which a transparent photo must not blend with.
  paint.setBlendMode(BlendMode.Src);
  const bounds=Skia.XYWHRect(0,0,width,height);
  target.canvas.drawRect(bounds,paint);
  target.surface.flush();
  const snapshot=target.surface.makeImageSnapshot(bounds);
  // Offscreen GPU images belong to this thread; canvases on the UI thread need a CPU copy.
  const copy=snapshot.makeNonTextureImage();
  snapshot.dispose();
  if(!copy)throw new Error('Memoria insuficiente para la vista previa.');
  return copy;
 }finally{paint.dispose();}
}

function withResources<T>(task:(own:Own)=>T){
 const resources:{dispose():void}[]=[];
 try{return task(resource=>{resources.push(resource);return resource;});}
 finally{for(const resource of resources.reverse())resource.dispose();}
}

/** Finished stages of one view, so a slider only renders again from the stage it changes. */
class StageCache{
 private entries:{inputs:readonly unknown[];image:SkImage}[]=[];
 render(input:PhotoInput):SkPicture{
  const {stages}=photoStages(input);
  let fresh=true;
  for(const [index,stage] of stages.slice(0,-1).entries()){
   const cached=this.entries[index];
   fresh=fresh&&!!cached&&cached.inputs.length===stage.inputs.length&&cached.inputs.every((value,i)=>Object.is(value,stage.inputs[i]));
   if(!fresh||!cached){
    const image=withResources(own=>rasterize(stage.build(own,index=>this.entries[index]?.image),stage.width,stage.height));
    // Pictures keep their own reference to the pixels they draw.
    cached?.image.dispose();
    this.entries[index]={inputs:stage.inputs,image};
   }
  }
  for(const extra of this.entries.splice(stages.length-1))extra.image.dispose();
  const last=stages[stages.length-1];
  return withResources(own=>{
   const paint=own(Skia.Paint());
   paint.setShader(last.build(own,index=>this.entries[index]?.image));
   return createPicture(canvas=>canvas.drawRect(Skia.XYWHRect(0,0,input.width,input.height),paint),{width:input.width,height:input.height});
  });
 }
 clear(){for(const {image} of this.entries.splice(0))image.dispose();}
}

/** Renders an edit whose shaders cannot be nested. Null means a driver rejected one of them. */
export function useStagedPicture(input:PhotoInput|null){
 const [cache]=useState(()=>new StageCache());
 const picture=useMemo(()=>{
  if(!input)return null;
  try{return cache.render(input);}
  catch(error){
   // A shader that a graphics driver rejects must not take the whole library or editor down.
   reportError('render',error);
   console.warn('Granea: staged effects unavailable',error instanceof Error?error.message:error);
   return null;
  }
 },[cache,input]);
 useEffect(()=>()=>picture?.dispose(),[picture]);
 useEffect(()=>{if(!input)cache.clear();},[cache,input]);
 useEffect(()=>()=>cache.clear(),[cache]);
 return picture;
}
