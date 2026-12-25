import {drawSignature} from '../signature/draw';
import {SignedPreview} from '../signature/signature-ui';
import {gradingEdit} from '../layers/layer-grading';
import {checkExportSignal,type ExportSettings,exportTiles,photoExportPlan,readTile} from '../export/export-plan';
import {fileType,formatSize} from '../export/export-format';
import {gainMapEdit,sameShape} from '../export/gain-map-edit';
import {exportPixelLimit,extractGainMap,writeHdrJpeg,writeHeif} from '../export/photo-encoder';
import {preparePhotoStamp,PhotoStampRender} from '../stamp/photo-stamp-render';
import type {CubeLut} from '../presets/cube-lut';
import {filmTexture,filmUniforms} from '../film/film-texture';
import type {FilmId} from '../film/stocks';
import {lutUniforms,makeLutTexture} from './lut-texture';
import {createQueue} from '../lib/serial';
import {compositionUniforms} from '../composition/composition';
import {filmShare} from '../frames/film-geometry';
import {printTexture} from '../frames/print-texture';
import {layerPasses} from '../layers/layers';
import {developStages} from '../editor/develop-shader';
import {retouchPlan} from '../makeup/makeup-shader';
import {RetouchShader} from '../makeup/retouch-render';
import type {PhotoFace} from '../makeup/face';
import {DevelopPost,DevelopPre,useDetailTextures} from '../editor/develop-render';
import React, {useMemo} from 'react';
import {ActivityIndicator, AppState, Image, PixelRatio, View} from 'react-native';
import {BlendMode, Canvas, Fill, Group, Picture, Rect, Shader, ImageShader, Skia, FilterMode, MipmapMode, ImageFormat, ColorType, AlphaType, type SkImage, type SkShader} from '@shopify/react-native-skia';
import {File,Paths} from 'expo-file-system';
import {freshEdit,clamp,uid,type Edit,type Photo} from '../editor/model';
import {useImageResult} from '../lib/image-cache';
import {useTranslation} from '../i18n/language-provider';
import {Txt} from '../components/ui/ui';
import {C} from '../theme/theme';

import {maskKind} from '../masks/mask-shader';
import {loadMaskTexture,useMaskTexture} from '../masks/mask-texture';
import {uniforms} from './shader';
import {photoStages} from './compose';
import {compositionEffect,editEffect,layerEffect,lutEffect} from './effects';
import {createExportBuffer} from './export-buffer';
import {offscreen} from './offscreen';
import {useStagedPicture} from './staged-preview';
import {cleanupActive} from '../editor/cleanup';
import {exportHazeTexture,useHazeTexture} from './haze-texture';
import {reportError} from '../lib/report-error';
function TableShader({texture,uniforms:values,children}:{texture:SkImage|null;uniforms:ReturnType<typeof lutUniforms>;children:React.ReactNode}){
 if(!texture)return <>{children}</>;
 return <Shader source={lutEffect()} uniforms={values}>
  {children}
  <ImageShader image={texture} tx="clamp" ty="clamp" fit="fill" x={0} y={0} width={values.edge} height={values.edge**2} sampling={{filter:FilterMode.Linear,mipmap:MipmapMode.None}}/>
 </Shader>;
}
function LutShader({lut,strength,children}:{lut:CubeLut;strength:number;children:React.ReactNode}){
 const texture=useMemo(()=>makeLutTexture(lut),[lut]);
 return <TableShader texture={texture} uniforms={lutUniforms(lut,strength)}>{children}</TableShader>;
}
function FilmShader({film,push,strength,children}:{film:FilmId;push:number;strength:number;children:React.ReactNode}){
 const texture=useMemo(()=>filmTexture(film,push),[film,push]);
 return <TableShader texture={texture} uniforms={filmUniforms(strength)}>{children}</TableShader>;
}
/** Not a component, so a program that the driver rejects throws where the caller can leave the layers out. */
function pointShader({uniforms:values,print}:Extract<ReturnType<typeof layerPasses>[number],{kind:'point'}>,child:React.ReactNode){
 const texture=print&&printTexture(print);
 return <Shader source={layerEffect(values,!!texture)} uniforms={values}>
  {child}
  {texture?<ImageShader image={texture} tx="clamp" ty="clamp" fit="fill" x={0} y={0} width={texture.width()} height={texture.height()} sampling={{filter:FilterMode.Linear,mipmap:MipmapMode.None}}/>:null}
 </Shader>;
}
/**
 * `direct` gives the canvas its own Android surface, so edits reach the compositor without waiting for the
 * next app window frame. It suits one large live photo. Lists and fading views need the default texture.
 */
export const PhotoRender=React.memo(function PhotoRender({uri,placeholder,fallback,edit,face,width,height,sourceW,sourceH,signature,maskOverlay,direct=false,shrink=1}:{/** Scale the view is shown at, so staged effects render no more pixels than the screen shows. */shrink?:number;signature?:boolean;/** Mask whose area is tinted. Never part of an export. */maskOverlay?:string;direct?:boolean;uri:string;placeholder?:string;fallback?:string;edit:Edit;face?:PhotoFace|null;width:number;height:number;sourceW:number;sourceH:number}){
 const t=useTranslation();
 const primary=useImageResult(uri);
 const alternate=useImageResult(primary===null?fallback:undefined);
 const failedOver=primary===null&&fallback!==undefined;
 // The small thumbnail goes through the same edit, so colors and framing do not change when the preview arrives.
 const early=useImageResult(primary===undefined?placeholder:undefined)??undefined;
 const img=failedOver?alternate:primary===undefined?early:primary;
 const composition=edit.composition;
 const second=useImageResult(composition?.source.preview);
 const areas=useMaskTexture(edit.masks,sourceW,sourceH);
 const u=useMemo(()=>uniforms(edit,width,height,sourceW,sourceH,{areas:!!areas,overlay:maskOverlay}),[edit,width,height,sourceW,sourceH,areas,maskOverlay]);
 const fx=editEffect(u);
 const passes=useMemo(()=>layerPasses(edit.layers??[],width,height).map(pass=>pass.kind==='grading'
  ?{...pass,values:uniforms(gradingEdit(pass.layer),width,height,width,height)}:pass),[edit.layers,width,height]);
 const stages=useMemo(()=>developStages(edit.develop,!!composition),[edit.develop,composition]);
 const retouch=useMemo(()=>retouchPlan(edit,face,width,height,sourceW/sourceH),[edit,face,width,height,sourceW,sourceH]);
 const detail=useDetailTextures(failedOver?fallback:uri,img??null,stages.pre.detail&&!early,Math.max(width,height));
 const dehazed=!!edit.cleanup?.dehaze&&!composition;
 const haze=useHazeTexture((failedOver?fallback:primary===undefined?placeholder:uri)??uri,img,dehazed);
 const staged=useMemo(()=>{
  if(!img||(composition&&!second))return null;
  // Stages are images, so they are rendered at screen density rather than in layout units.
  const density=PixelRatio.get()*shrink;
  const input={image:img,second:second??undefined,haze,areas,edit,face,width:Math.max(1,Math.round(width*density)),height:Math.max(1,Math.round(height*density)),sourceW,sourceH,preview:{detail,maskOverlay}};
  // Cleanup exists only in the shared stages, not in the tree of shaders below.
  return cleanupActive(edit.cleanup)||photoStages(input).stages.length>1?input:null;
 },[img,composition,second,haze,areas,edit,face,width,height,sourceW,sourceH,detail,maskOverlay,shrink]);
 const picture=useStagedPicture(staged);
 if(img===null||(composition&&second===null))return <View style={{width,height,backgroundColor:C.surface,justifyContent:'center',overflow:'hidden'}}><Txt size={12} color={C.sand}>{t('No se pudo abrir la imagen.')}</Txt></View>;
 if(!img||(composition&&!second))return <View style={{width,height,backgroundColor:C.surface,justifyContent:'center',alignItems:'center'}}>{width>160&&<ActivityIndicator color={C.sand}/>}</View>;
 const share=filmShare(edit.layers);
 const finish=(photo:React.ReactNode)=>{
  const content=<>{photo}{edit.stamp&&<PhotoStampRender stamp={edit.stamp} width={width} height={height} share={share}/>}</>;
  return signature?<SignedPreview width={width} height={height} share={share}>{content}</SignedPreview>:<Canvas opaque={direct} style={{width,height}}>{direct&&<Fill color={C.surface}/>}{content}</Canvas>;
 };
 if(staged&&picture)return finish(<Group transform={[{scaleX:width/staged.width},{scaleY:height/staged.height}]}><Picture picture={picture}/></Group>);
 // Never nest what could not be staged: compiling it would freeze the app.
 if(!fx||staged)return <Image source={{uri}} style={{width,height}} resizeMode="contain"/>;
 const plain=<ImageShader image={img} fit="fill" tx="clamp" ty="clamp" x={0} y={0} width={width} height={height}/>;
 const first=retouch?<RetouchShader plan={retouch}>{plain}</RetouchShader>:plain;
 const source=composition&&second?<Shader source={compositionEffect()} uniforms={compositionUniforms(composition,width,height,sourceW/sourceH)}>{first}<ImageShader image={second} fit="fill" tx="clamp" ty="clamp" x={0} y={0} width={width} height={height}/></Shader>:first;
 const base=<DevelopPost develop={edit.develop} features={stages.post} width={width} height={height}>
  <Shader source={fx} uniforms={u}>
   <DevelopPre develop={edit.develop} features={stages.pre} textures={detail} scale={Math.max(width,height)/Math.max(sourceW,sourceH)} width={width} height={height}>{source}</DevelopPre>
   {areas&&maskKind(u)==='areas'?<ImageShader image={areas} tx="clamp" ty="clamp" fit="fill" x={0} y={0} width={areas.width()} height={areas.height()} sampling={{filter:FilterMode.Linear,mipmap:MipmapMode.None}}/>:null}
  </Shader>
 </DevelopPost>;
 let output=base;
 try{
  output=passes.reduce((child,pass)=>pass.kind==='lut'
   ? <LutShader lut={pass.lut} strength={pass.strength}>{child}</LutShader>
   : pass.kind==='film'
   ? <FilmShader film={pass.film} push={pass.push} strength={pass.strength}>{child}</FilmShader>
   : pass.kind==='point'
   ? pointShader(pass,child)
   : 'values' in pass
   ? <Shader source={editEffect(pass.values)??fx} uniforms={pass.values}>{child}</Shader>
   : child,base);
 }catch(error){
  // A layer shader that a graphics driver rejects must not take the whole library or editor down.
  reportError('render',error);
  console.warn('Granea: effect layers unavailable',error instanceof Error?error.message:error);
 }
 return finish(<Rect x={0} y={0} width={width} height={height}>{output}</Rect>);
});
/** Skia keeps the last decoded photo and up to 256 MB of finished textures until it is asked to purge them. */
const exportBuffer=createExportBuffer(()=>{
 // File and pixel buffers of finished exports live outside the Hermes heap, so it sees no reason to collect them.
 (globalThis as {gc?:()=>void}).gc?.();
 Skia.Surface.purgeCaches();
});
AppState.addEventListener('change',state=>{if(state!=='active')exportBuffer.drop();});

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
export const exportFile=(...args:Parameters<typeof encodeFile>)=>enqueue(()=>encodeFile(...args));
export const renderFile=async(...args:Parameters<typeof encodeFile>)=>(await exportFile(...args)).uri;

const newFile=(extension:string)=>new File(Paths.cache,'granea-'+uid()+extension);

/**
 * Renders an edit into a cache file. Sources are decoded per call unless a shared `images` cache is given,
 * which lets frame sequences decode each photo once. `hdr` tells whether the file kept the HDR of the photo.
 */
async function encodeFile(photo:Photo,edit:Edit,settings:ExportSettings,signal?:AbortSignal,maxEdge?:number,images?:DecodedImages){
 const {format}=settings,quality=clamp(settings.quality,1,100);
 const out=newFile(fileType(format).extension);
 if(format==='HEIF'){
  await render(photo,edit,settings,signal,maxEdge,images,{pixels:(rgba,width,height)=>writeHeif(out.uri,quality,rgba,width,height)});
  return {uri:out.uri,hdr:false};
 }
 const gainMap=settings.keepHdr&&format==='JPEG'&&!settings.signature?await renderGainMap(photo,edit,signal):undefined;
 try{
  const encode=(image:SkImage)=>{
   const bytes=image.encodeToBytes(format==='PNG'?ImageFormat.PNG:ImageFormat.JPEG,quality);
   if(!bytes?.length)throw new Error('No se pudo codificar la foto.');
   return bytes;
  };
  // Without a gain map the photo is written by the usual path, never as an HDR file.
  const encoded=await render(photo,edit,settings,signal,maxEdge,images,!gainMap?{image:encode}:{pixels:async(rgba,width,height)=>{
   if(await writeHdrJpeg(out.uri,quality,gainMap.uri,rgba,width,height))return null;
   const image=assemble(rgba,width,height);
   try{return encode(image);}finally{image.dispose();}
  }});
  if(encoded){out.create({overwrite:true});await out.write(encoded);}
  return {uri:out.uri,hdr:!encoded};
 }finally{if(gainMap?.exists)gainMap.delete();}
}

/** Moves the gain map of the photo through the same shader geometry as the photo itself. */
async function renderGainMap(photo:Photo,edit:Edit,signal?:AbortSignal){
 const moved=gainMapEdit(edit);
 if(!moved)return;
 const original=newFile('.png');
 try{
  if(!await extractGainMap(photo.uri,original.uri))return;
  const settings:ExportSettings={format:'PNG',size:'Original',quality:100,info:false,haptics:false};
  const encoded=await render({...photo,uri:original.uri,face:null},moved,settings,signal,undefined,undefined,{
   image:image=>image.encodeToBytes(ImageFormat.PNG,100),
   accepts:source=>sameShape(source,photo),
   // The map is small. Taking the shared buffer would throw away the one the photos of a batch reuse.
   buffer:size=>new Uint8Array(size),
  });
  if(!encoded?.length)return;
  const out=newFile('.png');
  out.create({overwrite:true});await out.write(encoded);return out;
 }catch(error){
  checkExportSignal(signal);
  reportError('gain-map',error);
  console.warn('Granea: gain map unavailable',error instanceof Error?error.message:error);
 }finally{if(original.exists)original.delete();}
}

/** The image belongs to the renderer and is valid only during the synchronous callback. */
export function withRenderedImage<T>(photo:Photo,maxEdge:number,consume:(image:SkImage)=>T,signal?:AbortSignal){
 return enqueue(()=>render(photo,photo.edit,{format:'PNG',size:'Original',quality:100,info:false,haptics:false},signal,maxEdge,undefined,{image:consume}));
}

/** `pixels` receives the shared export buffer, before the copy an image needs, and keeps it until it resolves. */
type Output<T>=({image:(image:SkImage)=>T}|{pixels:(rgba:Uint8Array,width:number,height:number)=>Promise<T>})&{
 accepts?:(source:{width:number;height:number})=>boolean;
 buffer?:(size:number)=>Uint8Array;
};

async function render<T>(photo:Photo,edit:Edit,settings:ExportSettings,signal:AbortSignal|undefined,maxEdge:number|undefined,images:DecodedImages|undefined,output:Output<T>){
 const resources:{dispose():void}[]=[];
 function own<T extends {dispose():void}>(resource:T):T{
  resources.push(resource);
  return resource;
 }
 function release(){for(const resource of resources.splice(0).reverse())resource.dispose();}
 const sources:SkImage[]=[];
 let previous:SkImage|undefined;
 try{
  checkExportSignal(signal);
  const decode=async(uri:string,error:string)=>{
   const cached=images?.get(uri);
   if(cached)return cached;
   const image=await decodeFile(uri,error);
   if(images)images.set(uri,image);else sources.push(image);
   return image;
  };
  const image=await decode(photo.uri,'Formato de imagen no compatible. Importa un JPEG o PNG.');
  checkExportSignal(signal);
  if(output.accepts?.({width:image.width(),height:image.height()})===false)throw new Error('No se pudo codificar la foto.');
  const {width,height}=formatSize(settings.format,photoExportPlan(image.width(),image.height(),edit,settings.size,maxEdge,exportPixelLimit()));
  const second=edit.composition?await decode(edit.composition.source.uri,'No se pudo leer la segunda foto.'):undefined;
  const haze=edit.cleanup?.dehaze&&!edit.composition
   ?await exportHazeTexture(photo.preview,()=>decode(photo.preview,'No se pudo analizar la neblina de la foto.'),image):undefined;
  const areas=await loadMaskTexture(edit.masks,image.width(),image.height());
  checkExportSignal(signal);
  const {stages,sourceStages}=photoStages({image,second,haze,areas,edit,face:photo.face,width,height,sourceW:image.width(),sourceH:image.height()});
  let rgba:Uint8Array|undefined;
  for(const [index,stage] of stages.entries()){
   const last=index===stages.length-1;
   const shader=stage.build(own,previous);
   const stamp=last&&edit.stamp?await preparePhotoStamp(edit.stamp,width,height,filmShare(edit.layers)):undefined;
   if(stamp)own(stamp);
   rgba=await renderTiles(shader,stage.width,stage.height,output.buffer??(size=>exportBuffer.take(size)),signal,stamp);
   // Release the finished sources and shaders before the image is copied into native memory.
   release();
   previous?.dispose();
   previous=undefined;
   if(index===sourceStages-1)for(const source of sources.splice(0))source.dispose();
   if(last&&settings.signature)drawSignature(rgba,width,height,filmShare(edit.layers));
   if(last&&'pixels' in output)return await output.pixels(rgba,width,height);
   previous=assemble(rgba,stage.width,stage.height);
  }
  if(!previous||!('image' in output))throw new Error('No se pudo codificar la foto.');
  return output.image(previous);
 }finally{
  exportBuffer.release();
  release();
  previous?.dispose();
  for(const source of sources)source.dispose();
 }
}

const imageInfo=(width:number,height:number)=>({width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Premul});

function assemble(rgba:Uint8Array,width:number,height:number){
 const data=Skia.Data.fromBytes(rgba);
 try{
  const image=Skia.Image.MakeImage(imageInfo(width,height),data,width*4);
  if(!image)throw new Error('Memoria insuficiente. Usa una resolución menor.');
  return image;
 }finally{data.dispose();}
}

/** Fills the shared export buffer with the shader, one GPU tile at a time. */
async function renderTiles(shader:SkShader,width:number,height:number,take:(size:number)=>Uint8Array,signal?:AbortSignal,stamp?:Awaited<ReturnType<typeof preparePhotoStamp>>){
 const paint=Skia.Paint();
 try{
  paint.setShader(shader);
  // The shared surface still holds older pixels, which a transparent photo must not blend with.
  paint.setBlendMode(BlendMode.Src);
  // Tiles cover every pixel, so a reused buffer needs no clearing.
  const rgba=take(width*height*4);
  const info=imageInfo(width,height);
  // Shaders sample in full-image coordinates, so neighborhoods work across tile edges.
  for(const tile of exportTiles(width,height)){
   await new Promise<void>(resolve=>setTimeout(resolve,0));
   checkExportSignal(signal);
   // A preview may have replaced the shared surface since the last tile.
   const target=offscreen(tile.width,tile.height);
   if(!target)throw new Error('Memoria insuficiente para un bloque de exportación. Usa una resolución menor.');
   const {surface,canvas}=target;
   canvas.save();
   try{
    canvas.translate(-tile.x,-tile.y);
    canvas.drawRect(Skia.XYWHRect(tile.x,tile.y,tile.width,tile.height),paint);
    stamp?.draw(canvas);
   }finally{canvas.restore();}
   surface.flush();
   if(!readTile(canvas,rgba,info,tile))throw new Error('Memoria insuficiente para un bloque de exportación. Usa una resolución menor.');
  }
  checkExportSignal(signal);
  return rgba;
 }finally{paint.dispose();}
}
export const original=freshEdit();
