import {gradingEdit} from './layerGrading';
import {checkExportSignal,exportTiles,photoExportPlan} from './exportPlan';
import {drawPhotoStamp,PhotoStampRender} from './photoStampRender';
import {lutShaderSource,type CubeLut} from './cubeLut';
import {lutUniforms,makeLutTexture} from './lutTexture';
import {spatialShaderSource,spatialUniforms} from './spatialEffects';
import {compositionShaderSource,compositionUniforms} from './composition';
import {layerPasses,type layerUniforms} from './layers';
import {pointKinds,specializeLayerShader} from './layerShader';
import React, {useEffect,useMemo} from 'react';
import {Image, View, ActivityIndicator} from 'react-native';
import {Canvas, Rect, Shader, ImageShader, Skia, useImage, TileMode, FilterMode, MipmapMode, ImageFormat, processUniforms} from '@shopify/react-native-skia';
import {File,Paths} from 'expo-file-system';
import {Edit, effective, cropSize, freshEdit, bands, Photo, Settings, clamp, uid} from './model';
import {C} from './theme';

import {shaderSource,uniforms} from './shader';
let runtime:ReturnType<typeof Skia.RuntimeEffect.Make>|undefined;
function effect(){if(runtime===undefined)runtime=Skia.RuntimeEffect.Make(shaderSource);return runtime;}
const pointEffects=new Map<string,NonNullable<ReturnType<typeof Skia.RuntimeEffect.Make>>>();
function layerEffect(values:ReturnType<typeof layerUniforms>){
 const kinds=pointKinds(values);
 const key=kinds.join(',');
 const cached=pointEffects.get(key);
 if(cached){
  pointEffects.delete(key);
  pointEffects.set(key,cached);
  return cached;
 }
 const runtime=Skia.RuntimeEffect.Make(specializeLayerShader(kinds));
 if(!runtime)throw new Error('Could not initialize the effect layers.');
 // Shader objects in mounted canvases can outlive cache entries.
 if(pointEffects.size>=24){
  const oldest=pointEffects.keys().next().value;
  if(oldest!==undefined)pointEffects.delete(oldest);
 }
 pointEffects.set(key,runtime);
 return runtime;
}
let compositionRuntime:ReturnType<typeof Skia.RuntimeEffect.Make>|undefined;
function compositionEffect(){
 if(compositionRuntime===undefined)compositionRuntime=Skia.RuntimeEffect.Make(compositionShaderSource);
 if(!compositionRuntime)throw new Error("No se pudo iniciar la composición.");
 return compositionRuntime;
}
let spatialRuntime:ReturnType<typeof Skia.RuntimeEffect.Make>|undefined;
function spatialEffect(){
 if(spatialRuntime===undefined)spatialRuntime=Skia.RuntimeEffect.Make(spatialShaderSource);
 if(!spatialRuntime)throw new Error("No se pudieron iniciar los efectos espaciales.");
 return spatialRuntime;
}
let lutRuntime:ReturnType<typeof Skia.RuntimeEffect.Make>|undefined;
function lutEffect(){
 if(lutRuntime===undefined)lutRuntime=Skia.RuntimeEffect.Make(lutShaderSource);
 if(!lutRuntime)throw new Error('Could not initialize the 3D LUT shader.');
 return lutRuntime;
}
function LutShader({lut,strength,children}:{lut:CubeLut;strength:number;children:React.ReactNode}){
 const texture=useMemo(()=>makeLutTexture(lut),[lut]);
 useEffect(()=>()=>texture?.dispose(),[texture]);
 if(!texture)return <>{children}</>;
 return <Shader source={lutEffect()} uniforms={lutUniforms(lut,strength)}>
  {children}
  <ImageShader image={texture} tx="clamp" ty="clamp" fit="fill" x={0} y={0} width={lut.edge} height={lut.edge**2} sampling={{filter:FilterMode.Linear,mipmap:MipmapMode.None}}/>
 </Shader>;
}
export function PhotoRender({uri,edit,width,height,sourceW,sourceH}:{uri:string;edit:Edit;width:number;height:number;sourceW:number;sourceH:number}){
 const img=useImage(uri);
 const composition=edit.composition;
 const second=useImage(composition?.source.preview??null);
 const fx=effect();
 const u=useMemo(()=>uniforms(edit,width,height,sourceW,sourceH),[edit,width,height,sourceW,sourceH]);
 if(!img||(composition&&!second))return <View style={{width,height,backgroundColor:C.surface,justifyContent:'center',alignItems:'center'}}><ActivityIndicator color={C.sand}/></View>;
 if(!fx)return <Image source={{uri}} style={{width,height}} resizeMode="contain"/>;
 const first=<ImageShader image={img} fit="fill" tx="clamp" ty="clamp" x={0} y={0} width={width} height={height}/>;
 const source=composition&&second?<Shader source={compositionEffect()} uniforms={compositionUniforms(composition,width,height,sourceW/sourceH)}>{first}<ImageShader image={second} fit="fill" tx="clamp" ty="clamp" x={0} y={0} width={width} height={height}/></Shader>:first;
 const base=<Shader source={fx} uniforms={u}>{source}</Shader>;
 const output=layerPasses(edit.layers??[],width,height).reduce((child,pass)=>pass.kind==='lut'
  ? <LutShader lut={pass.lut} strength={pass.strength}>{child}</LutShader>
  : pass.kind==='point'
  ? <Shader source={layerEffect(pass.uniforms)} uniforms={pass.uniforms}>{child}</Shader>
  : pass.kind==='grading'
  ? <Shader source={fx} uniforms={uniforms(gradingEdit(pass.layer),width,height,width,height)}>{child}</Shader>
  : <Shader source={spatialEffect()} uniforms={spatialUniforms(pass.layer,width,height)}>{child}</Shader>,base);
 return <Canvas style={{width,height}}><Rect x={0} y={0} width={width} height={height}>{output}</Rect>{edit.stamp&&<PhotoStampRender stamp={edit.stamp} width={width} height={height}/>}</Canvas>;
}
export async function renderFile(photo:Photo,edit:Edit,settings:Settings,signal?:AbortSignal,maxEdge?:number){
 const fx=effect(); if(!fx)throw new Error('No se pudo iniciar el motor de edición.');
 const resources:{dispose():void}[]=[];
 function own<T extends {dispose():void}>(resource:T):T{
  resources.push(resource);
  return resource;
 }
 try{
  checkExportSignal(signal);
  const bytes=await new File(photo.uri).bytes();
  const data=own(Skia.Data.fromBytes(bytes));
  const decoded=Skia.Image.MakeImageFromEncoded(data);
  if(!decoded)throw new Error('Formato de imagen no compatible. Importa un JPEG o PNG.');
  const img=own(decoded);
  checkExportSignal(signal);
  const {width:w,height:h,tiled}=photoExportPlan(img.width(),img.height(),edit,settings.size,maxEdge);
  const target=tiled?Skia.Surface.Make(w,h):Skia.Surface.MakeOffscreen(w,h)??Skia.Surface.Make(w,h);
  if(!target)throw new Error('Memoria insuficiente. Usa una resolución menor.');
  const surface=own(target);
  const matrix=own(Skia.Matrix());matrix.scale(w/img.width(),h/img.height());
  const child=own(img.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None,matrix));
  let source=child;
  if(edit.composition){
   const secondData=own(Skia.Data.fromBytes(await new File(edit.composition.source.uri).bytes()));
   const secondImage=Skia.Image.MakeImageFromEncoded(secondData);
   if(!secondImage)throw new Error('No se pudo leer la segunda foto.');
   const second=own(secondImage);
   const secondMatrix=own(Skia.Matrix());
   secondMatrix.scale(w/second.width(),h/second.height());
   const secondShader=own(second.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None,secondMatrix));
   const compositor=compositionEffect();
   const values=compositionUniforms(edit.composition,w,h,photo.width/photo.height);
   source=own(compositor.makeShaderWithChildren(processUniforms(compositor,values),[child,secondShader]));
  }
  const shader=own(fx.makeShaderWithChildren(processUniforms(fx,uniforms(edit,w,h,img.width(),img.height())),[source]));
  const composed=layerPasses(edit.layers??[],w,h).reduce((child,pass)=>{
   if(pass.kind==='lut'){
    const texture=makeLutTexture(pass.lut);
    if(!texture)throw new Error('Could not create the 3D LUT texture.');
    own(texture);
    const sampler=own(texture.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None));
    const effect=lutEffect();
    return own(effect.makeShaderWithChildren(processUniforms(effect,lutUniforms(pass.lut,pass.strength)),[child,sampler]));
   }
   const effect=pass.kind==='point'?layerEffect(pass.uniforms):pass.kind==='grading'?fx:spatialEffect();
   const values=pass.kind==='point'?pass.uniforms:pass.kind==='grading'?uniforms(gradingEdit(pass.layer),w,h,w,h):spatialUniforms(pass.layer,w,h);
   return own(effect.makeShaderWithChildren(processUniforms(effect,values),[child]));
  },shader);
  const paint=own(Skia.Paint());paint.setShader(composed);
  const canvas=surface.getCanvas();
  if(tiled){
   // Shaders sample in full-image coordinates, so neighborhoods work across tile edges.
   for(const tile of exportTiles(w,h)){
    await new Promise<void>(resolve=>setTimeout(resolve,0));
    checkExportSignal(signal);
    const patch=Skia.Surface.MakeOffscreen(tile.width,tile.height)??Skia.Surface.Make(tile.width,tile.height);
    if(!patch)throw new Error('Could not allocate an export tile.');
    try{
     const region=patch.getCanvas();
     region.translate(-tile.x,-tile.y);
     region.drawRect(Skia.XYWHRect(tile.x,tile.y,tile.width,tile.height),paint);
     patch.flush();
     const pixels=patch.makeImageSnapshot();
     try{canvas.drawImage(pixels,tile.x,tile.y);}finally{pixels.dispose();}
    }finally{patch.dispose();}
   }
  }else canvas.drawRect(Skia.XYWHRect(0,0,w,h),paint);
  checkExportSignal(signal);
  if(edit.stamp)await drawPhotoStamp(surface.getCanvas(),edit.stamp,w,h);
  surface.flush();
  const snapshot=own(surface.makeImageSnapshot());
  checkExportSignal(signal);
  const encoded=snapshot.encodeToBytes(settings.format==='PNG'?ImageFormat.PNG:ImageFormat.JPEG,clamp(settings.quality,1,100));
  if(!encoded?.length)throw new Error('No se pudo codificar la foto.');
  const out=new File(Paths.cache,'granea-'+uid()+(settings.format==='PNG'?'.png':'.jpg'));
  out.create({overwrite:true});out.write(encoded);return out.uri;
 }finally{
  for(const resource of resources.reverse())resource.dispose();
 }
}
export const original=freshEdit();
