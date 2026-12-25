import {AlphaType,ColorType,Skia} from '@shopify/react-native-skia';
import {filmLayout} from './film-geometry';
import {printPixels,type EdgePrint} from './edge-print';

type Texture=NonNullable<ReturnType<typeof create>>;
// Evicted images may still be used by a mounted canvas. Leave their lifetime to Skia and GC.
const textures=new Map<string,Texture>();
const limit=24;

/** Text of the film edge for the frame shader. Returns null when it cannot become a texture. */
export function printTexture(print:EdgePrint){
 const {length,turned}=filmLayout(print.film,print.width,print.height);
 // Whole pixels change the length a little between sizes, which must not draw the text again.
 const key=[print.film,length.toFixed(1),turned,print.number,print.label].join();
 const cached=textures.get(key);
 if(cached){
  textures.delete(key);
  textures.set(key,cached);
  return cached;
 }
 try{
  const texture=create(print);
  if(!texture)return null;
  if(textures.size>=limit)for(const oldest of textures.keys()){textures.delete(oldest);break;}
  textures.set(key,texture);
  return texture;
 }catch{return null;}
}

function create(print:EdgePrint){
 const {pixels,width,height}=printPixels(print);
 const data=Skia.Data.fromBytes(pixels);
 try{return Skia.Image.MakeImage({width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Opaque},data,width*4);}
 finally{data.dispose();}
}
