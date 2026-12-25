// The React Native Skia API on top of CanvasKit, so tests can run the modules that draw photos.
import {createRequire} from 'node:module';
import path from 'node:path';
import CanvasKitInit from 'canvaskit-wasm';

const require=createRequire(import.meta.url);
const CK=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});
globalThis.CanvasKit=CK;
const source='../../node_modules/@shopify/react-native-skia/src/skia/';
const {JsiSkApi}=await import(source+'web/JsiSkia.ts');
const types=await import(source+'types/index.ts');
export const Skia=JsiSkApi(CK);
// There is no GPU here, and the app falls back to a raster surface.
Skia.Surface.MakeOffscreen=()=>null;
Skia.Surface.purgeCaches=()=>{};
/** Native Skia encodes the rows as they arrive. CanvasKit has no such encoder, so this collects them. */
Skia.Image.MakeRowEncoder=(width,height,format,quality)=>{
 const pixels=new Uint8Array(width*height*4);
 let next=0;
 return {
  encodeRows(rows,count){
   if(next+count>height||rows.length<count*width*4)throw new Error('rows');
   pixels.set(rows.subarray(0,count*width*4),next*width*4);next+=count;
  },
  finish(){
   if(next!==height)throw new Error('missing rows');
   const data=Skia.Data.fromBytes(pixels),image=Skia.Image.MakeImage({width,height,colorType:4,alphaType:2},data,width*4);
   try{return image.encodeToBytes(format,quality);}finally{image.dispose();data.dispose();}
  },
  dispose(){},
 };
};
export const skiaModule={...types,Skia,Canvas:'Canvas',Fill:'Fill',Group:'Group',Picture:'Picture',Rect:'Rect',Shader:'Shader',ImageShader:'ImageShader'};
