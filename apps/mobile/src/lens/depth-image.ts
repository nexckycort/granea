import {AlphaType,ColorType,Skia,type SkImage} from '@shopify/react-native-skia';
import type {DepthMap} from './depth';

/** The map as a picture for the shaders and as numbers for the focus. */
export type DepthTexture={image:SkImage;map:DepthMap;focus:number};

export function depthImage({width,height,data}:DepthMap){
 const bytes=new Uint8Array(data.length*4);
 for(let i=0,p=0;i<data.length;i++,p+=4){
  bytes[p]=bytes[p+1]=bytes[p+2]=data[i];
  bytes[p+3]=255;
 }
 const pixels=Skia.Data.fromBytes(bytes);
 try{
  const image=Skia.Image.MakeImage({width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Opaque},pixels,width*4);
  if(!image)throw new Error('No se pudo leer la profundidad de la foto.');
  return image;
 }finally{pixels.dispose();}
}

export const makeDepthTexture=(map:DepthMap,focus:number):DepthTexture=>({image:depthImage(map),map,focus});
