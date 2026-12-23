import {AlphaType,ColorType,Skia} from '@shopify/react-native-skia';
import type {CubeLut} from '../presets/cube-lut';

// Evicted images may still be used by a mounted canvas. Leave their lifetime to Skia and GC.
const textures=new Map<string,NonNullable<ReturnType<typeof createTexture>>>();
/** Returns `null` when the table cannot become a texture, so one bad preset does not take down the screen. */
export function makeLutTexture(lut:CubeLut){
 const cached=textures.get(lut.data);
 if(cached)return cached;
 try{
  const image=createTexture(lut);
  if(image){
   if(textures.size>=4)for(const key of textures.keys()){textures.delete(key);break;}
   textures.set(lut.data,image);
  }
  return image;
 }catch{return null;}
}

function createTexture(lut:CubeLut){
 const data=Skia.Data.fromBase64(lut.data);
 try{
  return Skia.Image.MakeImage({width:lut.edge,height:lut.edge**2,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Opaque},data,lut.edge*4);
 }finally{
  data.dispose();
 }
}

export function lutUniforms(lut:CubeLut,strength:number){
 return {edge:lut.edge,strength:strength/100,domainMin:lut.domainMin,domainMax:lut.domainMax};
}
