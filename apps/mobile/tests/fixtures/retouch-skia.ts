import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {mock} from 'bun:test';
import CanvasKitInit from 'canvaskit-wasm';
import type {SkImage,Skia as SkiaApi} from '@shopify/react-native-skia';

// Loads the real renderer with the web build of React Native Skia, so tests cover the same calls,
// shaders and masks that the app makes, without a device.
const require=createRequire(import.meta.url);
const CK=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});
const entry=path.dirname(require.resolve('@shopify/react-native-skia'));
const {JsiSkApi}=await import(path.join(entry,'skia/web/JsiSkia.js')) as {JsiSkApi:(kit:typeof CK)=>typeof SkiaApi};
const types=await import(path.join(entry,'skia/types/index.js')) as Record<string,unknown>;
export const Skia=JsiSkApi(CK);
await mock.module('@shopify/react-native-skia',()=>({...types,Skia}));

export const raster=await import('../../src/retouch/raster');
export const build=await import('../../src/retouch/build');

export function decode(bytes:Uint8Array):SkImage{
 const image=Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(bytes));
 if(!image)throw new Error('decode');
 return image;
}
export const asset=(name:string)=>decode(readFileSync(path.join(import.meta.dir,'../../assets',name)));
/** Image from a function of normalized coordinates, so the same scene exists at any size. */
export function paint(width:number,height:number,color:(u:number,v:number,x:number,y:number)=>number[]):SkImage{
 const data=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set([...color((x+.5)/width,(y+.5)/height,x,y),255],(y*width+x)*4);
 return Skia.Image.MakeImage({width,height,colorType:4,alphaType:1},Skia.Data.fromBytes(data),width*4)!;
}
export const pixels=(image:SkImage)=>image.readPixels(0,0,{width:image.width(),height:image.height(),colorType:4,alphaType:1}) as Uint8Array;
