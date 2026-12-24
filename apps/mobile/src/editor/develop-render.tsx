import React,{useEffect,useMemo,useState} from 'react';
import {FilterMode,ImageShader,MipmapMode,Shader,Skia,TileMode,type SkImage,type SkShader,processUniforms} from '@shopify/react-native-skia';
import type {Develop} from './develop';
import {detailTextures,developPostSource,developPostUniforms,developPreSource,developPreUniforms,estimateAirlight,hasPost,hasPre,postKey,preKey,type PostFeatures,type PreFeatures} from './develop-shader';
import {reportError} from '../lib/report-error';

type Runtime=NonNullable<ReturnType<typeof Skia.RuntimeEffect.Make>>;
export type DetailTextures={soft:SkImage;wide:SkImage;airlight:[number,number,number]};

const runtimes=new Map<string,Runtime|null>();
function runtime(key:string,source:()=>string){
 if(!runtimes.has(key))runtimes.set(key,Skia.RuntimeEffect.Make(source()));
 return runtimes.get(key)??undefined;
}
const preEffect=(features:PreFeatures)=>runtime('pre:'+preKey(features),()=>developPreSource(features));
const postEffect=(features:PostFeatures)=>runtime('post:'+postKey(features),()=>developPostSource(features));
function required(effect:Runtime|undefined){
 if(!effect)throw new Error('No se pudo iniciar el revelado de Lightroom.');
 return effect;
}

export function blurred(image:SkImage,maxEdge:number,sigma:number){
 const scale=Math.min(1,maxEdge/Math.max(image.width(),image.height()));
 const width=Math.max(1,Math.round(image.width()*scale)),height=Math.max(1,Math.round(image.height()*scale));
 const surface=Skia.Surface.MakeOffscreen(width,height)??Skia.Surface.Make(width,height);
 if(!surface)throw new Error('No se pudieron preparar las texturas de detalle.');
 const paint=Skia.Paint();
 const radius=sigma*Math.max(width,height);
 const filter=Skia.ImageFilter.MakeBlur(radius,radius,TileMode.Clamp,null);
 try{
  paint.setImageFilter(filter);
  // Mipmapped sampling keeps a large original from aliasing into the small blur.
  surface.getCanvas().drawImageRectOptions(image,Skia.XYWHRect(0,0,image.width(),image.height()),Skia.XYWHRect(0,0,width,height),FilterMode.Linear,MipmapMode.Linear,paint);
  surface.flush();
  const snapshot=surface.makeImageSnapshot();
  // Offscreen GPU images belong to this thread; canvases on the UI thread need a CPU copy.
  const copy=snapshot.makeNonTextureImage();
  snapshot.dispose();
  if(!copy)throw new Error('No se pudieron preparar las texturas de detalle.');
  return copy;
 }finally{filter.dispose();paint.dispose();surface.dispose();}
}

export function makeDetailTextures(image:SkImage):DetailTextures{
 const soft=blurred(image,detailTextures.soft.maxEdge,detailTextures.soft.sigma);
 try{
  const wide=blurred(soft,detailTextures.wide.maxEdge,detailTextures.wide.sigma);
  const pixels=wide.readPixels();
  return {soft,wide,airlight:pixels?estimateAirlight(pixels,pixels instanceof Float32Array?1:255):[.95,.95,.95]};
 }catch(error){
  soft.dispose();
  throw error;
 }
}

/** Below this rendered size the detail settings are invisible, so thumbnails skip building the blurs. */
const detailMinEdge=240;
type DetailEntry={kind:'loading';job:Promise<DetailTextures|undefined>}|{kind:'ready';textures:DetailTextures};
const entries=new Map<string,DetailEntry>();
function cachedTextures(uri:string){
 const entry=entries.get(uri);
 return entry?.kind==='ready'?entry.textures:undefined;
}

function loadDetailTextures(uri:string,image:SkImage){
 const existing=entries.get(uri);
 if(existing)return existing.kind==='loading'?existing.job:Promise.resolve(existing.textures);
 const job=new Promise<DetailTextures|undefined>(resolve=>setTimeout(()=>{
  try{
   const textures=makeDetailTextures(image);
   // Mounted canvases may still draw evicted textures, so they are released by garbage collection.
   const ready=[...entries].filter(([,entry])=>entry.kind==='ready');
   if(ready.length>=4)entries.delete(ready[0][0]);
   entries.set(uri,{kind:'ready',textures});
   resolve(textures);
  }catch(error){
   reportError('render-detail',error);
   // Without the blurred copies the preview skips the detail settings; export builds its own.
   resolve(undefined);
   entries.delete(uri);
  }
 },0));
 entries.set(uri,{kind:'loading',job});
 return job;
}

/** The editor preview and other renders of one photo share its detail textures. */
export function useDetailTextures(uri:string,image:SkImage|null,enabled:boolean,longEdge:number){
 const wanted=enabled&&!!image&&longEdge>=detailMinEdge;
 const [state,setState]=useState<{uri:string;textures:DetailTextures}>();
 useEffect(()=>{
  if(!wanted||!image)return undefined;
  let active=true;
  void loadDetailTextures(uri,image).then(textures=>{if(active&&textures)setState({uri,textures});});
  return ()=>{active=false;};
 },[uri,image,wanted]);
 if(!wanted)return undefined;
 return state?.uri===uri?state.textures:cachedTextures(uri);
}

const linear={filter:FilterMode.Linear,mipmap:MipmapMode.None};

export function DevelopPre({develop,features,textures,scale,width,height,children}:{develop:Develop|undefined;features:PreFeatures;textures?:DetailTextures;scale:number;width:number;height:number;children:React.ReactElement}){
 const ready=useMemo(()=>({...features,detail:features.detail&&!!textures}),[features,textures]);
 const values=useMemo(()=>develop&&developPreUniforms(develop,ready,scale,textures?.airlight),[develop,ready,scale,textures]);
 const effect=develop&&hasPre(ready)?preEffect(ready):undefined;
 if(!effect||!values)return children;
 return <Shader source={effect} uniforms={values}>
  {children}
  {ready.detail&&textures&&<ImageShader image={textures.soft} fit="fill" tx="clamp" ty="clamp" x={0} y={0} width={width} height={height} sampling={linear}/>}
  {ready.detail&&textures&&<ImageShader image={textures.wide} fit="fill" tx="clamp" ty="clamp" x={0} y={0} width={width} height={height} sampling={linear}/>}
 </Shader>;
}

export function DevelopPost({develop,features,width,height,children}:{develop:Develop|undefined;features:PostFeatures;width:number;height:number;children:React.ReactElement}){
 const values=useMemo(()=>develop&&developPostUniforms(develop,features,width,height),[develop,features,width,height]);
 const effect=develop&&hasPost(features)?postEffect(features):undefined;
 if(!effect||!values)return children;
 return <Shader source={effect} uniforms={values}>{children}</Shader>;
}

type Own=<T extends {dispose():void}>(resource:T)=>T;

export function developPreShader(develop:Develop|undefined,features:PreFeatures,image:SkImage,source:SkShader,width:number,height:number,own:Own,sourceEdge:number,ready?:DetailTextures){
 const scale=Math.max(width,height)/sourceEdge;
 if(!develop||!hasPre(features))return source;
 const children=[source];
 let airlight:[number,number,number]|undefined;
 if(features.detail){
  const textures=ready??makeDetailTextures(image);
  if(!ready){own(textures.soft);own(textures.wide);}
  for(const texture of [textures.soft,textures.wide]){
   const matrix=own(Skia.Matrix());
   matrix.scale(width/texture.width(),height/texture.height());
   children.push(own(texture.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None,matrix)));
  }
  airlight=textures.airlight;
 }
 const effect=required(preEffect(features));
 return own(effect.makeShaderWithChildren(processUniforms(effect,developPreUniforms(develop,features,scale,airlight)),children));
}

export function developPostShader(develop:Develop|undefined,features:PostFeatures,source:SkShader,width:number,height:number,own:Own){
 if(!develop||!hasPost(features))return source;
 const effect=required(postEffect(features));
 return own(effect.makeShaderWithChildren(processUniforms(effect,developPostUniforms(develop,features,width,height)),[source]));
}
