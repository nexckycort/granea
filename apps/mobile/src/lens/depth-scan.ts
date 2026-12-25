import {AlphaType,ColorType,FilterMode,MipmapMode,Skia} from '@shopify/react-native-skia';
import {requireOptionalNativeModule} from 'expo';
import {File} from 'expo-file-system';
import type {Raster} from '../cutout/mask-math';
import type {Photo} from '../editor/model';
import {bounded} from '../lib/validate';
import {depthSize,subjectNearness} from './depth';
import {depthQueue,ScanCancelled} from './depth-queue';
import {refineDepth} from './depth-refine';

type DepthModule={
 depth?:boolean;
 /** `original` is read only on iOS, where a Portrait photo carries its own depth. */
 estimateDepth(uri:string,original:string,width:number,height:number):Promise<unknown>;
};
export type ScannedPhoto=Pick<Photo,'uri'|'preview'|'width'|'height'|'face'>;

const failed='No se pudo medir la profundidad de la foto. Quita la lente para continuar.';
const pause=()=>new Promise<void>(resolve=>setTimeout(resolve,0));

// Builds made before the lens existed have the module without `depth`.
function native(){
 const module=requireOptionalNativeModule<DepthModule>('GraneaFaceLandmarks');
 return module?.depth?module:null;
}
export const canMeasureDepth=()=>native()!==null;

async function readColors(uri:string,size:{width:number;height:number}):Promise<Raster>{
 const data=Skia.Data.fromBytes(await new File(uri).bytes());
 const image=Skia.Image.MakeImageFromEncoded(data);
 data.dispose();
 const surface=image&&Skia.Surface.Make(size.width,size.height);
 try{
  if(!image||!surface)throw new Error(failed);
  const canvas=surface.getCanvas();
  canvas.drawImageRectOptions(image,Skia.XYWHRect(0,0,image.width(),image.height()),Skia.XYWHRect(0,0,size.width,size.height),FilterMode.Linear,MipmapMode.Linear);
  surface.flush();
  const pixels=canvas.readPixels(0,0,{...size,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Premul});
  if(!(pixels instanceof Uint8Array))throw new Error(failed);
  return {...size,pixels};
 }finally{surface?.dispose();image?.dispose();}
}

/** Middle of the main face when the photo already has one. The privacy policy lists what analyzes faces, and this does not. */
function faceCenter(face:Photo['face']){
 const line=face?.noseBridge;
 return line?.length?{x:bounded(line[0],0,1,.5),y:bounded(line[1],0,1,.5)}:undefined;
}

/** Measures the depth of the uncropped photo on its preview. Shared by the editor, the background scans and exports. */
export const measureDepth=depthQueue<ScannedPhoto>(async(photo,signal)=>{
 const module=native();
 if(!module)throw new Error('Esta versión de Granea no puede medir la profundidad de las fotos.');
 const size=depthSize(photo.width,photo.height);
 const data=await module.estimateDepth(photo.preview,photo.uri,size.width,size.height).catch((cause:unknown)=>{
  console.warn('Granea: depth estimation failed',cause instanceof Error?cause.message:cause);
  throw new Error(failed);
 });
 if(!(data instanceof Uint8Array)||data.length!==size.width*size.height)throw new Error(failed);
 if(signal.aborted)throw new ScanCancelled();
 const steps=refineDepth({...size,data},await readColors(photo.preview,size));
 let step=steps.next();
 while(!step.done){
  // oxlint-disable-next-line no-await-in-loop
  await pause();
  if(signal.aborted)throw new ScanCancelled();
  step=steps.next();
 }
 return {map:step.value,focus:subjectNearness(step.value,faceCenter(photo.face))};
});
