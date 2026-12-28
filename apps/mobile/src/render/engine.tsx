import type {FrameResources} from './frame-resources';
import {drawSignature} from '../signature/draw';
import {SignedPreview} from '../signature/signature-ui';
import {gradingEdit} from '../layers/layer-grading';
import {checkExportSignal,photoExportPlan} from '../export/export-plan';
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
import {Canvas, Fill, Group, Picture, Rect, Shader, ImageShader, Skia, FilterMode, MipmapMode, ImageFormat, type SkImage} from '@shopify/react-native-skia';
import {File,Paths} from 'expo-file-system';
import {freshEdit,clamp,uid,type Edit,type Photo,type Settings} from '../editor/model';
import {useImageResult} from '../lib/image-cache';
import {useTranslation} from '../i18n/language-provider';
import {Txt} from '../components/ui/ui';
import {C} from '../theme/theme';

import {maskKind} from '../masks/mask-shader';
import {loadMaskTexture,useMaskTexture} from '../masks/mask-texture';
import {uniforms} from './shader';
import {photoStages} from './compose';
import {compositionEffect,editEffect,layerEffect,lutEffect} from './effects';
import {decodeFile} from './decode-file';
import {createExportBuffer} from './export-buffer';
import {createTextureLimit} from './texture-limit';
import {createRowEncoder} from './row-encoder';
import {assemble,renderTiles} from './tiles';
import {rasterize,useStagedPicture} from './staged-preview';
import {lensActive} from '../lens/lens';
import {depthOf,type PhotoDepth} from '../lens/depth';
import {makeDepthTexture} from '../lens/depth-image';
import {measureDepth} from '../lens/depth-scan';
import {loadDepthTexture,useDepthTexture} from '../lens/depth-texture';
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
export const PhotoRender=React.memo(function PhotoRender({uri,placeholder,fallback,edit,face,depth,width,height,sourceW,sourceH,signature,maskOverlay,direct=false,shrink=1}:{/** Scale the view is shown at, so staged effects render no more pixels than the screen shows. */shrink?:number;signature?:boolean;/** Mask whose area is tinted. Never part of an export. */maskOverlay?:string;direct?:boolean;uri:string;placeholder?:string;fallback?:string;edit:Edit;face?:PhotoFace|null;/** See `depthOf`. */depth?:PhotoDepth;width:number;height:number;sourceW:number;sourceH:number}){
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
 const distances=useDepthTexture(depth,lensActive(edit));
 const staged=useMemo(()=>{
  if(!img||(composition&&!second))return null;
  // Stages are images, so they are rendered at screen density rather than in layout units.
  const density=PixelRatio.get()*shrink;
  const input={image:img,second:second??undefined,haze,areas,depth:distances,edit,face,width:Math.max(1,Math.round(width*density)),height:Math.max(1,Math.round(height*density)),sourceW,sourceH,preview:{detail,maskOverlay}};
  // Cleanup exists only in the shared stages, not in the tree of shaders below.
  return cleanupActive(edit.cleanup)||photoStages(input).stages.length>1?input:null;
 },[img,composition,second,haze,areas,distances,edit,face,width,height,sourceW,sourceH,detail,maskOverlay,shrink]);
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
/** File and pixel buffers of finished exports live outside the Hermes heap, so it sees no reason to collect them. */
const collect=()=>(globalThis as {gc?:()=>void}).gc?.();
/** Skia keeps the last decoded photo and up to 256 MB of finished textures until it is asked to purge them. */
const exportBuffer=createExportBuffer(()=>{collect();Skia.Surface.purgeCaches();},collect);
AppState.addEventListener('change',state=>{if(state!=='active')exportBuffer.drop();});

const enqueue=createQueue();
/** Renders share the tile surface and the pixel buffer, so they run one at a time. */
export const exportFile=(...args:Parameters<typeof encodeFile>)=>enqueue(()=>encodeFile(...args));
export const renderFile=async(...args:Parameters<typeof encodeFile>)=>(await exportFile(...args)).uri;

const newFile=(extension:string)=>new File(Paths.cache,'granea-'+uid()+extension);

/**
 * Renders an edit into a cache file. Sources are decoded per call unless a shared frame cache is given,
 * which lets frame sequences decode each photo once. `hdr` tells whether the file kept the HDR of the photo.
 */
async function encodeFile(photo:Photo,edit:Edit,settings:Settings,signal?:AbortSignal,maxEdge?:number,frames?:FrameResources){
 const {format}=settings,quality=clamp(settings.quality,1,100);
 const out=newFile(fileType(format).extension);
 if(format==='HEIF'){
  await render(photo,edit,settings,signal,maxEdge,frames,{pixels:(rgba,width,height)=>writeHeif(out.uri,quality,rgba,width,height)});
  return {uri:out.uri,hdr:false};
 }
 const gainMap=settings.keepHdr&&format==='JPEG'&&!settings.signature?await renderGainMap(photo,edit,signal):undefined;
 try{
  const encoder=(width:number,height:number)=>createRowEncoder(width,height,format,quality);
  // Without a gain map the photo is written by the usual path, never as an HDR file.
  const encoded=await render(photo,edit,settings,signal,maxEdge,frames,!gainMap?{encoder}:{pixels:async(rgba,width,height)=>{
   if(await writeHdrJpeg(out.uri,quality,gainMap.uri,rgba,width,height))return null;
   const rows=encoder(width,height);
   try{rows.encodeRows(rgba,height);return rows.finish();}finally{rows.dispose();}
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
  const settings:Settings={format:'PNG',size:'Original',quality:100,info:false,haptics:false};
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

/** An export fails rather than leave the blur out. */
/** Measures the photo when the editor or the background scans have not done it yet, so no copy goes without its blur. */
async function exportDepth(photo:Photo,signal?:AbortSignal){
 const depth=depthOf(photo);
 if(depth)return loadDepthTexture(depth);
 const {map,focus}=await measureDepth(photo,signal);
 return makeDepthTexture(map,focus);
}

/** The image belongs to the renderer and is valid only during the synchronous callback. */
export function withRenderedImage<T>(photo:Photo,maxEdge:number,consume:(image:SkImage)=>T,signal?:AbortSignal){
 return enqueue(()=>render(photo,photo.edit,{format:'PNG',size:'Original',quality:100,info:false,haptics:false},signal,maxEdge,undefined,{image:consume}));
}

/** Takes the photo from top to bottom, and is disposed even when the export fails or is cancelled. */
type RowEncoder<T>={encodeRows(rgba:Uint8Array,count:number):void;finish():T;dispose():void};
/**
 * `encoder` needs the least memory, because the finished photo never exists as a whole. `pixels` receives the
 * shared export buffer, before the copy an image needs, and keeps it until it resolves.
 */
type Output<T>=({encoder:(width:number,height:number)=>RowEncoder<T>}|{image:(image:SkImage)=>T}|{pixels:(rgba:Uint8Array,width:number,height:number)=>Promise<T>})&{
 accepts?:(source:{width:number;height:number})=>boolean;
 buffer?:(size:number)=>Uint8Array;
};

async function render<T>(photo:Photo,edit:Edit,settings:Settings,signal:AbortSignal|undefined,maxEdge:number|undefined,frames:FrameResources|undefined,output:Output<T>){
 const resources:{dispose():void}[]=[];
 function own<T extends {dispose():void}>(resource:T):T{
  resources.push(resource);
  return resource;
 }
 function release(){for(const resource of resources.splice(0).reverse())resource.dispose();}
 const sources:SkImage[]=[];
 const finished=new Map<number,SkImage>();
 const textures=createTextureLimit(Skia.Surface);
 try{
  checkExportSignal(signal);
  const decode=async(uri:string,error:string)=>{
   const cached=frames?.images.get(uri);
   if(cached)return cached;
   const image=await decodeFile(new File(uri),error);
   if(frames)frames.images.set(uri,image);else sources.push(image);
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
  const depth=lensActive(edit)?await exportDepth(photo,signal):undefined;
  checkExportSignal(signal);
  const {stages,sourceStages}=photoStages({image,second,haze,areas,depth,edit,face:photo.face,width,height,sourceW:image.width(),sourceH:image.height()});
  for(const [index,stage] of stages.entries()){
   const last=index===stages.length-1;
   const originals=index<sourceStages?[image,second].filter(photo=>!!photo):[];
   textures.fit([...originals,...finished.values()],stage.width,stage.height,last?filmShare(edit.layers):1);
   const shader=stage.build(own,index=>finished.get(index));
   if(stage.small){
    await new Promise<void>(resolve=>setTimeout(resolve,0));
    checkExportSignal(signal);
    finished.set(index,rasterize(shader,stage.width,stage.height));
    release();
    continue;
   }
   let stamp;
   if(last&&edit.stamp){
    const share=filmShare(edit.layers);
    stamp=frames?await frames.prepareStamp(edit.stamp,width,height,share):await preparePhotoStamp(edit.stamp,width,height,share);
    if(stamp&&!frames)own(stamp);
   }
   const take=output.buffer??((size:number)=>exportBuffer.take(size));
   if(last&&'encoder' in output){
    const encoder=own(output.encoder(width,height));
    // The signature reads and covers pixels of several tiles, so it needs the whole photo.
    if(settings.signature){
     const rgba=await renderTiles(shader,width,height,take,signal,stamp);
     drawSignature(rgba,width,height,filmShare(edit.layers));
     encoder.encodeRows(rgba,height);
    }else await renderTiles(shader,width,height,take,signal,stamp,(rgba,count)=>encoder.encodeRows(rgba,count));
    return encoder.finish();
   }
   const rgba=await renderTiles(shader,stage.width,stage.height,take,signal,stamp);
   // Release the finished sources and shaders before the image is copied into native memory.
   release();
   for(const [done,image] of finished)if(!stages.slice(index+1).some(later=>later.needs.includes(done))){image.dispose();finished.delete(done);}
   if(index===sourceStages-1)for(const source of sources.splice(0))source.dispose();
   textures.restore();
   if(last&&settings.signature)drawSignature(rgba,width,height,filmShare(edit.layers));
   if(last&&'pixels' in output)return await output.pixels(rgba,width,height);
   const picture=assemble(rgba,stage.width,stage.height);
   finished.set(index,picture);
   if(last&&'image' in output)return output.image(picture);
  }
  throw new Error('No se pudo codificar la foto.');
 }finally{
  textures.restore();
  exportBuffer.release();
  release();
  for(const image of finished.values())image.dispose();
  for(const source of sources)source.dispose();
 }
}

export const original=freshEdit();
