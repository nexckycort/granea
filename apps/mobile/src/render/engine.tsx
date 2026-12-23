import {drawSignature} from '../signature/draw';
import {SignedPreview} from '../signature/signature-ui';
import {gradingEdit} from '../layers/layer-grading';
import {checkExportSignal,type ExportSettings,copyTile,exportTiles,photoExportPlan,tileEdge} from '../export/export-plan';
import {preparePhotoStamp,PhotoStampRender} from '../stamp/photo-stamp-render';
import {lutShaderSource,type CubeLut} from '../presets/cube-lut';
import {lutUniforms,makeLutTexture} from './lut-texture';
import {createQueue} from '../lib/serial';
import {spatialShaderSource,spatialUniforms} from './spatial-effects';
import {compositionShaderSource,compositionUniforms} from '../composition/composition';
import {layerPasses,type layerUniforms} from '../layers/layers';
import {pointKinds,specializeLayerShader} from '../layers/layer-shader';
import {developStages} from '../editor/develop-shader';
import {retouchPlan} from '../makeup/makeup-shader';
import {RetouchShader,retouchShader} from '../makeup/retouch-render';
import type {PhotoFace} from '../makeup/face';
import {DevelopPost,DevelopPre,developPostShader,developPreShader,useDetailTextures} from '../editor/develop-render';
import React, {useMemo} from 'react';
import {Image, View, ActivityIndicator} from 'react-native';
import {Canvas, Fill, Rect, Shader, ImageShader, Skia, TileMode, FilterMode, MipmapMode, ImageFormat, ColorType, AlphaType, processUniforms, type SkCanvas, type SkImage, type SkSurface} from '@shopify/react-native-skia';
import {File,Paths} from 'expo-file-system';
import {freshEdit,clamp,uid,type Edit,type Photo} from '../editor/model';
import {useImageResult} from '../lib/image-cache';
import {useTranslation} from '../i18n/language-provider';
import {Txt} from '../components/ui/ui';
import {C} from '../theme/theme';

import {needsNeighbors,singleSampleSource,shaderSource,uniforms} from './shader';
let runtime:ReturnType<typeof Skia.RuntimeEffect.Make>|undefined;
let singleRuntime:typeof runtime;
function effect(values:ReturnType<typeof uniforms>){
 if(needsNeighbors(values))return runtime??=Skia.RuntimeEffect.Make(shaderSource);
 return singleRuntime??=Skia.RuntimeEffect.Make(singleSampleSource);
}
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
 if(!runtime)throw new Error('No se pudieron iniciar las capas de efectos.');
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
 if(!lutRuntime)throw new Error('No se pudo iniciar el shader de LUT 3D.');
 return lutRuntime;
}
function LutShader({lut,strength,children}:{lut:CubeLut;strength:number;children:React.ReactNode}){
 const texture=useMemo(()=>makeLutTexture(lut),[lut]);
 if(!texture)return <>{children}</>;
 return <Shader source={lutEffect()} uniforms={lutUniforms(lut,strength)}>
  {children}
  <ImageShader image={texture} tx="clamp" ty="clamp" fit="fill" x={0} y={0} width={lut.edge} height={lut.edge**2} sampling={{filter:FilterMode.Linear,mipmap:MipmapMode.None}}/>
 </Shader>;
}
/**
 * `direct` gives the canvas its own Android surface, so edits reach the compositor without waiting for the
 * next app window frame. It suits one large live photo. Lists and fading views need the default texture.
 */
export const PhotoRender=React.memo(function PhotoRender({uri,placeholder,fallback,edit,face,width,height,sourceW,sourceH,signature,direct=false}:{signature?:boolean;direct?:boolean;uri:string;placeholder?:string;fallback?:string;edit:Edit;face?:PhotoFace|null;width:number;height:number;sourceW:number;sourceH:number}){
 const t=useTranslation();
 const primary=useImageResult(uri);
 const alternate=useImageResult(primary===null?fallback:undefined);
 const failedOver=primary===null&&fallback!==undefined;
 // The small thumbnail goes through the same edit, so colors and framing do not change when the preview arrives.
 const early=useImageResult(primary===undefined?placeholder:undefined)??undefined;
 const img=failedOver?alternate:primary===undefined?early:primary;
 const composition=edit.composition;
 const second=useImageResult(composition?.source.preview);
 const u=useMemo(()=>uniforms(edit,width,height,sourceW,sourceH),[edit,width,height,sourceW,sourceH]);
 const fx=effect(u);
 const passes=useMemo(()=>layerPasses(edit.layers??[],width,height).map(pass=>pass.kind==='grading'
  ?{...pass,values:uniforms(gradingEdit(pass.layer),width,height,width,height)}:pass),[edit.layers,width,height]);
 const stages=useMemo(()=>developStages(edit.develop,!!composition),[edit.develop,composition]);
 const retouch=useMemo(()=>retouchPlan(edit,face,width,height,sourceW/sourceH),[edit,face,width,height,sourceW,sourceH]);
 const detail=useDetailTextures(failedOver?fallback:uri,img??null,stages.pre.detail&&!early,Math.max(width,height));
 if(img===null||(composition&&second===null))return <View style={{width,height,backgroundColor:C.surface,justifyContent:'center',overflow:'hidden'}}><Txt size={12} color={C.sand}>{t('No se pudo abrir la imagen.')}</Txt></View>;
 if(!img||(composition&&!second))return <View style={{width,height,backgroundColor:C.surface,justifyContent:'center',alignItems:'center'}}>{width>160&&<ActivityIndicator color={C.sand}/>}</View>;
 if(!fx)return <Image source={{uri}} style={{width,height}} resizeMode="contain"/>;
 const plain=<ImageShader image={img} fit="fill" tx="clamp" ty="clamp" x={0} y={0} width={width} height={height}/>;
 const first=retouch?<RetouchShader plan={retouch}>{plain}</RetouchShader>:plain;
 const source=composition&&second?<Shader source={compositionEffect()} uniforms={compositionUniforms(composition,width,height,sourceW/sourceH)}>{first}<ImageShader image={second} fit="fill" tx="clamp" ty="clamp" x={0} y={0} width={width} height={height}/></Shader>:first;
 const base=<DevelopPost develop={edit.develop} features={stages.post} width={width} height={height}>
  <Shader source={fx} uniforms={u}>
   <DevelopPre develop={edit.develop} features={stages.pre} textures={detail} scale={Math.max(width,height)/Math.max(sourceW,sourceH)} width={width} height={height}>{source}</DevelopPre>
  </Shader>
 </DevelopPost>;
 let output=base;
 try{
  output=passes.reduce((child,pass)=>pass.kind==='lut'
   ? <LutShader lut={pass.lut} strength={pass.strength}>{child}</LutShader>
   : pass.kind==='point'
   ? <Shader source={layerEffect(pass.uniforms)} uniforms={pass.uniforms}>{child}</Shader>
   : pass.kind==='grading'
   ? <Shader source={fx} uniforms={'values' in pass?pass.values:{}}>{child}</Shader>
   : <Shader source={spatialEffect()} uniforms={spatialUniforms(pass.layer,width,height)}>{child}</Shader>,base);
 }catch(error){
  // A layer shader that a graphics driver rejects must not take the whole library or editor down.
  console.warn('Granea: effect layers unavailable',error instanceof Error?error.message:error);
 }
 const content=<><Rect x={0} y={0} width={width} height={height}>{output}</Rect>{edit.stamp&&<PhotoStampRender stamp={edit.stamp} width={width} height={height}/>}</>;
 return signature?<SignedPreview width={width} height={height}>{content}</SignedPreview>:<Canvas opaque={direct} style={{width,height}}>{direct&&<Fill color={C.surface}/>}{content}</Canvas>;
});
/**
 * One GPU tile surface serves every export. A canvas from `getCanvas()` keeps its surface alive until
 * the JS garbage collector runs, so surfaces created per tile or per export were never released.
 */
let workspace:{surface:SkSurface;canvas:SkCanvas}|undefined;
function tileWorkspace(){
 if(workspace)return workspace;
 const surface=Skia.Surface.MakeOffscreen(tileEdge,tileEdge)??Skia.Surface.Make(tileEdge,tileEdge);
 if(!surface)throw new Error('Memoria insuficiente para un bloque de exportación. Usa una resolución menor.');
 workspace={surface,canvas:surface.getCanvas()};
 return workspace;
}

/**
 * Hermes frees large typed arrays only on its next collection, so a fresh buffer per export piles up
 * 144 MB per 36 MP photo during batches. Back-to-back exports reuse one buffer, released when idle.
 */
type BufferState={kind:'empty'}|{kind:'active';pixels:Uint8Array}|{kind:'cached';pixels:Uint8Array;timer:ReturnType<typeof setTimeout>};
let buffer:BufferState={kind:'empty'};
function exportBuffer(size:number){
 if(buffer.kind==='cached')clearTimeout(buffer.timer);
 const pixels=buffer.kind!=='empty'&&buffer.pixels.length===size?buffer.pixels:new Uint8Array(size);
 buffer={kind:'active',pixels};
 return pixels;
}
function releaseExportBuffer(){
 if(buffer.kind!=='active')return;
 const timer=setTimeout(()=>{if(buffer.kind==='cached'&&buffer.timer===timer)buffer={kind:'empty'};},5000);
 buffer={kind:'cached',pixels:buffer.pixels,timer};
}

/** Decoded sources shared by several renders of one photo. The owner disposes them with disposeImages. */
export type DecodedImages=Map<string,SkImage>;
export function disposeImages(images:DecodedImages){for(const image of images.values())image.dispose();images.clear();}

async function decodeFile(uri:string,error:string){
 const data=Skia.Data.fromBytes(await new File(uri).bytes());
 try{
  const image=Skia.Image.MakeImageFromEncoded(data);
  if(!image)throw new Error(error);
  return image;
 }finally{data.dispose();}
}

const enqueue=createQueue();
/** Renders share the tile surface and the pixel buffer, so they run one at a time. */
export function renderFile(...args:Parameters<typeof encodeFile>){
 return enqueue(()=>encodeFile(...args));
}

/**
 * Renders an edit into a cache file. Sources are decoded per call unless a shared `images` cache is given,
 * which lets frame sequences decode each photo once.
 */
async function encodeFile(photo:Photo,edit:Edit,settings:ExportSettings,signal?:AbortSignal,maxEdge?:number,images?:DecodedImages){
 const encoded=await render(photo,edit,settings,signal,maxEdge,images,image=>{
  const bytes=image.encodeToBytes(settings.format==='PNG'?ImageFormat.PNG:ImageFormat.JPEG,clamp(settings.quality,1,100));
  if(!bytes?.length)throw new Error('No se pudo codificar la foto.');
  return bytes;
 });
 const out=new File(Paths.cache,'granea-'+uid()+(settings.format==='PNG'?'.png':'.jpg'));
 out.create({overwrite:true});await out.write(encoded);return out.uri;
}

/** The image belongs to the renderer and is valid only during the synchronous callback. */
export function withRenderedImage<T>(photo:Photo,maxEdge:number,consume:(image:SkImage)=>T,signal?:AbortSignal){
 return enqueue(()=>render(photo,photo.edit,{format:'PNG',size:'Original',quality:100,info:false,haptics:false},signal,maxEdge,undefined,consume));
}

async function render<T>(photo:Photo,edit:Edit,settings:ExportSettings,signal:AbortSignal|undefined,maxEdge:number|undefined,images:DecodedImages|undefined,consume:(image:SkImage)=>T){
 const resources:{dispose():void}[]=[];
 function own<T extends {dispose():void}>(resource:T):T{
  resources.push(resource);
  return resource;
 }
 try{
  checkExportSignal(signal);
  const decode=async(uri:string,error:string)=>{
   const cached=images?.get(uri);
   if(cached)return cached;
   const image=await decodeFile(uri,error);
   if(images)images.set(uri,image);else own(image);
   return image;
  };
  const img=await decode(photo.uri,'Formato de imagen no compatible. Importa un JPEG o PNG.');
  checkExportSignal(signal);
  const {width:w,height:h}=photoExportPlan(img.width(),img.height(),edit,settings.size,maxEdge);
  const matrix=own(Skia.Matrix());matrix.scale(w/img.width(),h/img.height());
  // Strong downscales, such as 1080 px exports or GIF frames from 48 MP photos, alias without mipmaps.
  const mipmap=(scale:number)=>scale<.5?MipmapMode.Linear:MipmapMode.None;
  const child=own(img.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,mipmap(Math.min(w/img.width(),h/img.height())),matrix));
  const retouch=retouchPlan(edit,photo.face,w,h,img.width()/img.height());
  let source=retouch?retouchShader(retouch,child,own):child;
  const first=source;
  if(edit.composition){
   const second=await decode(edit.composition.source.uri,'No se pudo leer la segunda foto.');
   const secondMatrix=own(Skia.Matrix());
   secondMatrix.scale(w/second.width(),h/second.height());
   const secondShader=own(second.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,mipmap(Math.min(w/second.width(),h/second.height())),secondMatrix));
   const compositor=compositionEffect();
   const values=compositionUniforms(edit.composition,w,h,photo.width/photo.height);
   source=own(compositor.makeShaderWithChildren(processUniforms(compositor,values),[first,secondShader]));
  }
  const stages=developStages(edit.develop,!!edit.composition);
  const developed=developPreShader(edit.develop,stages.pre,img,source,w,h,own);
  const values=uniforms(edit,w,h,img.width(),img.height());
  const fx=effect(values);
  if(!fx)throw new Error('No se pudo iniciar el motor de edición.');
  const base=own(fx.makeShaderWithChildren(processUniforms(fx,values),[developed]));
  const shader=developPostShader(edit.develop,stages.post,base,w,h,own);
  const composed=layerPasses(edit.layers??[],w,h).reduce((child,pass)=>{
   if(pass.kind==='lut'){
    const texture=makeLutTexture(pass.lut);
    if(!texture)throw new Error('No se pudo crear la textura del LUT 3D.');
    const sampler=own(texture.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None));
    const effect=lutEffect();
    return own(effect.makeShaderWithChildren(processUniforms(effect,lutUniforms(pass.lut,pass.strength)),[child,sampler]));
   }
   const effect=pass.kind==='point'?layerEffect(pass.uniforms):pass.kind==='grading'?fx:spatialEffect();
   const values=pass.kind==='point'?pass.uniforms:pass.kind==='grading'?uniforms(gradingEdit(pass.layer),w,h,w,h):spatialUniforms(pass.layer,w,h);
   return own(effect.makeShaderWithChildren(processUniforms(effect,values),[child]));
  },shader);
  const paint=own(Skia.Paint());paint.setShader(composed);
  const stamp=edit.stamp?await preparePhotoStamp(edit.stamp,w,h):undefined;
  if(stamp)own(stamp);
  const workspace=tileWorkspace();
  const info={width:w,height:h,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Premul};
  // Tiles cover every pixel, so a reused buffer needs no clearing.
  const rgba=exportBuffer(w*h*4);
  // Shaders sample in full-image coordinates, so neighborhoods work across tile edges.
  for(const tile of exportTiles(w,h)){
   await new Promise<void>(resolve=>setTimeout(resolve,0));
   checkExportSignal(signal);
   const canvas=workspace.canvas;
   canvas.save();
   try{
    canvas.translate(-tile.x,-tile.y);
    canvas.drawRect(Skia.XYWHRect(tile.x,tile.y,tile.width,tile.height),paint);
    stamp?.draw(canvas);
   }finally{canvas.restore();}
   workspace.surface.flush();
   const snapshot=workspace.surface.makeImageSnapshot();
   try{
    const pixels=snapshot.readPixels(0,0,{...info,width:tile.width,height:tile.height});
    if(!(pixels instanceof Uint8Array))throw new Error('Memoria insuficiente para un bloque de exportación. Usa una resolución menor.');
    copyTile(rgba,w,tile,pixels);
   }finally{snapshot.dispose();}
  }
  checkExportSignal(signal);
  // Release the decoded sources and shaders before the full image is copied into native memory.
  for(const resource of resources.splice(0).reverse())resource.dispose();
  if(settings.signature)drawSignature(rgba,w,h);
  const data=own(Skia.Data.fromBytes(rgba));
  const assembled=Skia.Image.MakeImage(info,data,w*4);
  if(!assembled)throw new Error('Memoria insuficiente. Usa una resolución menor.');
  return consume(own(assembled));
 }finally{
  releaseExportBuffer();
  for(const resource of resources.reverse())resource.dispose();
 }
}
export const original=freshEdit();
