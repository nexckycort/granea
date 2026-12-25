import {AlphaType,BlendMode,ColorType,Skia,type ImageInfo,type SkCanvas,type SkRuntimeEffect,type SkShader} from '@shopify/react-native-skia';
import {findLight,lightGrid} from './find-light';

type Reader={readPixels(x:number,y:number,info:ImageInfo,destination:Uint8Array,rowBytes:number):Uint8Array|Float32Array|null};

/** Draws the small copy of a photo and finds its light. `turn` leads from the framed photo back to the pixels of \`photo\`. */
export function readLight(canvas:SkCanvas,effect:SkRuntimeEffect,photo:SkShader,width:number,height:number,turn:readonly number[],bytes:Uint8Array){
 'worklet';
 const shader=effect.makeShaderWithChildren([width,height,...turn],[photo]);
 const paint=Skia.Paint();
 try{
  paint.setShader(shader);
  paint.setBlendMode(BlendMode.Src);
  canvas.drawRect(Skia.XYWHRect(0,0,lightGrid,lightGrid),paint);
  // Skia fills the array it is given, which its types leave out. The web build used by the tests returns a new one.
  const pixels=(canvas as unknown as Reader).readPixels(0,0,{width:lightGrid,height:lightGrid,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul},bytes,lightGrid*4);
  return pixels?findLight(pixels,lightGrid):undefined;
 }finally{paint.dispose();shader.dispose();}
}
