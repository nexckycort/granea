import {AlphaType,ColorType,Skia,type SkImage} from '@shopify/react-native-skia';
import {filmTable,filmTableEdge} from './film-table';
import type {lutUniforms} from '../render/lut-texture';
import type {FilmId} from './stocks';

/** Room for every film side by side in the darkroom, at about 60 KB each. */
const limit=16;
// Evicted images may still be used by a mounted canvas. Leave their lifetime to Skia and GC.
const textures=new Map<string,SkImage>();

/** The table of a film as an image. It is built once per film and development, never per frame or per photo. */
export function filmTexture(id:FilmId,push:number){
 const key=id+push,cached=textures.get(key);
 if(cached){
  textures.delete(key);
  textures.set(key,cached);
  return cached;
 }
 const data=Skia.Data.fromBytes(filmTable(id,push));
 try{
  const image=Skia.Image.MakeImage({width:filmTableEdge,height:filmTableEdge**2,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Opaque},data,filmTableEdge*4);
  if(!image)return null;
  if(textures.size>=limit)for(const oldest of textures.keys()){textures.delete(oldest);break;}
  textures.set(key,image);
  return image;
 }finally{data.dispose();}
}

export const filmUniforms=(strength:number):ReturnType<typeof lutUniforms>=>({edge:filmTableEdge,strength:strength/100,domainMin:[0,0,0],domainMax:[1,1,1]});
