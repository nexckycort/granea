import {AlphaType,ColorType,Skia} from '@shopify/react-native-skia';

type Size={width:number;height:number};
export const opaquePixels=(width:number,height:number)=>({width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Opaque});

/** These pixels hold numbers, which premultiplication would change. */
export function opaqueImage(bytes:Uint8Array,{width,height}:Size,error:string){
 const data=Skia.Data.fromBytes(bytes);
 try{
  const image=Skia.Image.MakeImage(opaquePixels(width,height),data,width*4);
  if(!image)throw new Error(error);
  return image;
 }finally{data.dispose();}
}

export function grayImage(values:Uint8Array,size:Size,error:string){
 const bytes=new Uint8Array(values.length*4);
 for(let i=0,p=0;i<values.length;i++,p+=4){
  bytes[p]=bytes[p+1]=bytes[p+2]=values[i];
  bytes[p+3]=255;
 }
 return opaqueImage(bytes,size,error);
}
