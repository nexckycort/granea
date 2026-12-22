import {requireOptionalNativeModule} from 'expo';
import {convincing,readPlanes,type ConfidenceMask} from './confidence';
import {fitEdge,type Base} from './cutout-model';
import type {Size} from './cutout-shader';

type SegmentName='person'|'hair'|'sky';
type SegmentationModule={
 segments?:readonly SegmentName[];
 segmentPeople(uri:string,width:number,height:number):Promise<unknown>;
 segmentSky(uri:string,width:number,height:number):Promise<unknown>;
};
/** The models work at 256 px or less, so larger masks only make the steps between values smoother. */
const defaultEdge=256;

// Builds made before segmentation existed have the module without `segments`.
const native=()=>requireOptionalNativeModule<SegmentationModule>('GraneaFaceLandmarks');
function detector(name:SegmentName){
 const module=native();
 return module?.segments?.includes(name)?module:null;
}

/** False on iOS, where the system offers no hair detection, and in builds without the native module. */
export const canDetectHair=()=>detector('hair')!==null;

/**
 * Finds hair on the device, without a network. `uri` is a local file and `photo` its pixel size. The mask
 * covers the whole file as stored, without EXIF rotation, with `edge` (up to 1024) as its long side.
 * Resolves to `null` when hair cannot be detected here or the photo shows none, and rejects when the
 * file cannot be read.
 */
export async function detectHair(uri:string,photo:Size,edge=defaultEdge):Promise<ConfidenceMask|null>{
 const size=fitEdge(photo.width,photo.height,edge);
 const planes=await detector('hair')?.segmentPeople(uri,size.width,size.height);
 if(planes===undefined)return null;
 const hair=readPlanes(planes,size).at(1);
 return hair&&convincing(hair)?hair:null;
}

/** Returns the model's mask for a base, or `undefined` when the colour analysis has to do the work. */
export type MaskFinder=(base:Base)=>Promise<ConfidenceMask|undefined>;

/** Finds the masks of the photo file `source` prepares, each model at most once. A failing model only costs the better mask. */
export function maskFinder(source:()=>Promise<string>,size:Size):MaskFinder{
 const attempt=async(name:SegmentName,run:(module:SegmentationModule,uri:string)=>Promise<unknown>)=>{
  const module=detector(name);
  if(!module)return [];
  try{return readPlanes(await run(module,await source()),size);}
  catch(error){
   console.warn('Granea: segmentation failed',error instanceof Error?error.message:error);
   return [];
  }
 };
 let people:Promise<ConfidenceMask[]>|undefined,sky:Promise<ConfidenceMask[]>|undefined;
 return async base=>{
  if(base==='sky')return (await (sky??=attempt('sky',(module,uri)=>module.segmentSky(uri,size.width,size.height)))).at(0);
  const [person,hair]=await (people??=attempt('person',(module,uri)=>module.segmentPeople(uri,size.width,size.height)));
  // Without a person the subject can still be an object, which the colour analysis may find.
  const found=base==='hair'?hair:person;
  return found&&convincing(found)?found:undefined;
 };
}
