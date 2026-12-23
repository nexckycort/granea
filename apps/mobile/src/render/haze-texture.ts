import {useEffect,useState} from 'react';
import {AlphaType,ColorType,Skia,type SkImage} from '@shopify/react-native-skia';
import {blurred} from '../editor/develop-render';
import {hazeMap,hazeMapEdge} from './haze-map';

export type HazeTexture={image:SkImage;airlight:number};

export function makeHazeTexture(photo:SkImage):HazeTexture{
 const small=blurred(photo,hazeMapEdge,.004);
 try{
  const pixels=small.readPixels();
  if(!pixels)throw new Error('No se pudo analizar la neblina de la foto.');
  const {bytes,width,height,airlight}=hazeMap(pixels,small.width(),small.height(),pixels instanceof Float32Array?1:255);
  const data=Skia.Data.fromBytes(bytes);
  try{
   const image=Skia.Image.MakeImage({width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Opaque},data,width*4);
   if(!image)throw new Error('No se pudo analizar la neblina de la foto.');
   return {image,airlight};
  }finally{data.dispose();}
 }finally{small.dispose();}
}

/** A map takes under 80 KB. Mounted canvases may still draw evicted ones, so garbage collection releases them. */
const limit=48;
const textures=new Map<string,HazeTexture>();
function remember(uri:string,texture:HazeTexture){
 textures.delete(uri);
 textures.set(uri,texture);
 if(textures.size>limit)for(const oldest of textures.keys()){textures.delete(oldest);break;}
 return texture;
}

/** Estimated once per photo. Moving the slider only changes a uniform. */
export function useHazeTexture(uri:string,image:SkImage|null|undefined,enabled:boolean){
 const [state,setState]=useState<{uri:string;texture:HazeTexture}>();
 const current=enabled?textures.get(uri)??(state?.uri===uri?state.texture:undefined):undefined;
 const missing=enabled&&!current;
 useEffect(()=>{
  if(!missing||!image)return undefined;
  const timer=setTimeout(()=>{
   try{setState({uri,texture:textures.get(uri)??remember(uri,makeHazeTexture(image))});}
   catch(error){
    // The preview goes on without the correction. An export builds its own map or fails.
    console.warn('Granea: haze estimate unavailable',error instanceof Error?error.message:error);
   }
  },0);
  return ()=>clearTimeout(timer);
 },[uri,image,missing]);
 return current;
}

/**
 * The export reads the map of the editor preview, so both agree and the original needs no extra full-size pass.
 * `decode` opens that preview, and `original` stands in when the file is gone.
 */
export async function exportHazeTexture(uri:string,decode:()=>Promise<SkImage>,original:SkImage){
 const cached=textures.get(uri);
 if(cached)return cached;
 const preview=await decode().catch(()=>undefined);
 return preview?remember(uri,makeHazeTexture(preview)):makeHazeTexture(original);
}
