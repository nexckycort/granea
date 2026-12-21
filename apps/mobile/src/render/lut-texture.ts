import {AlphaType,ColorType,Skia} from '@shopify/react-native-skia';
import type {CubeLut} from '../presets/cube-lut';

export function makeLutTexture(lut:CubeLut){
 const binary=atob(lut.data);
 const bytes=Uint8Array.from(binary,character=>character.charCodeAt(0));
 const data=Skia.Data.fromBytes(bytes);
 try{
  return Skia.Image.MakeImage({width:lut.edge,height:lut.edge**2,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Opaque},data,lut.edge*4);
 }finally{
  data.dispose();
 }
}

export function lutUniforms(lut:CubeLut,strength:number){
 return {edge:lut.edge,strength:strength/100,domainMin:lut.domainMin,domainMax:lut.domainMax};
}
