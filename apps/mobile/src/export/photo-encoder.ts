import {requireOptionalNativeModule} from 'expo';
import type {Settings} from '../editor/model';
import {availableFormat} from './export-format';
import {pixelLimit} from './export-plan';

type PhotoEncoder={
 supportsHeif():boolean;
 supportsGainMap():boolean;
 /** Bytes of memory in the phone. Missing in older builds. */
 totalMemory?():number;
 /** The pixels are used in place, so they must not change until `unload`. */
 load(pixels:Uint8Array,width:number,height:number):void;
 unload():void;
 writeHeif(outputUri:string,quality:number):Promise<void>;
 /** Android 14 or later. Resolves to false when the photo has no gain map. */
 extractGainMap?(photoUri:string,outputUri:string):Promise<boolean>;
 /** Android 14 or later. Resolves to false, without a file, when the result would not be HDR. */
 writeHdrJpeg?(outputUri:string,quality:number,gainMapUri:string):Promise<boolean>;
};

/** Missing in builds made before the module existed. */
const native=()=>requireOptionalNativeModule<PhotoEncoder>('GraneaPhotoEncoder');

let heif:boolean|undefined;
export function heifSupported(){
 try{return heif??=native()?.supportsHeif()??false;}
 catch{return heif=false;}
}
export function hdrSupported(){
 try{return native()?.supportsGainMap()??false;}
 catch{return false;}
}

let pixels:number|undefined;
/** Pixels of the largest export this phone can hold in memory. */
export function exportPixelLimit(){
 try{return pixels??=pixelLimit(native()?.totalMemory?.());}
 catch{return pixels=pixelLimit();}
}

/** Whether an export with these settings tries to keep the HDR of a photo. */
export const keepsHdr=(settings:Settings)=>settings.keepHdr===true&&availableFormat(settings.format,heifSupported())==='JPEG'&&hdrSupported();

async function withPixels<T>(pixels:Uint8Array,width:number,height:number,encode:(encoder:PhotoEncoder)=>Promise<T>){
 const encoder=native();
 if(!encoder)throw new Error('No se pudo crear el archivo HEIF. Elige JPEG e inténtalo de nuevo.');
 try{
  encoder.load(pixels,width,height);
  return await encode(encoder);
 }finally{encoder.unload();}
}

export async function writeHeif(outputUri:string,quality:number,pixels:Uint8Array,width:number,height:number){
 try{await withPixels(pixels,width,height,encoder=>encoder.writeHeif(outputUri,quality));}
 catch(error){
  console.warn('Granea: HEIF export failed',error instanceof Error?error.message:error);
  throw new Error('No se pudo crear el archivo HEIF. Elige JPEG e inténtalo de nuevo.',{cause:error});
 }
}

/** Any failure resolves to false, because the photo can still be exported without HDR. */
export async function extractGainMap(photoUri:string,outputUri:string){
 try{return await native()?.extractGainMap?.(photoUri,outputUri)??false;}
 catch(error){
  console.warn('Granea: gain map unavailable',error instanceof Error?error.message:error);
  return false;
 }
}

export async function writeHdrJpeg(outputUri:string,quality:number,gainMapUri:string,pixels:Uint8Array,width:number,height:number){
 try{return await withPixels(pixels,width,height,async encoder=>await encoder.writeHdrJpeg?.(outputUri,quality,gainMapUri)??false);}
 catch(error){
  console.warn('Granea: HDR export failed',error instanceof Error?error.message:error);
  return false;
 }
}
