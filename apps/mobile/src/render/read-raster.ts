import {AlphaType,ColorType,FilterMode,MipmapMode,Skia,type SkImage} from '@shopify/react-native-skia';

/** The pixels of a copy of the image at the given size. */
export function readRaster(image:SkImage,size:{width:number;height:number},error:string){
 const surface=Skia.Surface.Make(size.width,size.height);
 if(!surface)throw new Error(error);
 try{
  const canvas=surface.getCanvas();
  canvas.drawImageRectOptions(image,Skia.XYWHRect(0,0,image.width(),image.height()),Skia.XYWHRect(0,0,size.width,size.height),FilterMode.Linear,MipmapMode.Linear);
  surface.flush();
  const pixels=canvas.readPixels(0,0,{...size,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Premul});
  if(!(pixels instanceof Uint8Array))throw new Error(error);
  return {...size,pixels};
 }finally{surface.dispose();}
}
