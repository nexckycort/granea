import {requireOptionalNativeModule} from 'expo';
import {reportError} from '../lib/report-error';
import {convincing,objectMask,readPlanes,type ConfidenceMask} from './confidence';
import {fitEdge,type Base} from './cutout-model';
import type {Size} from './cutout-shader';

type SegmentName='person'|'hair'|'sky'|'object';
type SegmentationModule={
 segments?:readonly SegmentName[];
 segmentPeople(uri:string,width:number,height:number):Promise<unknown>;
 segmentObject(uri:string,width:number,height:number):Promise<unknown>;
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
export const canDetectObject=()=>detector('object')!==null;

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
export type MaskFinder=(base:Base)=>Promise<(ConfidenceMask&{person?:true})|undefined>;

// One unframed preview only. Keep completed byte planes, never photos, native models or pending work.
type Scans=Partial<Record<SegmentName,ConfidenceMask[]>>;
let last: {uri:string;size:Size;scans:Scans}|undefined;
function scansFor(uri:string|undefined,size:Size){
 if(!uri)return;
 if(!last||last.uri!==uri||last.size.width!==size.width||last.size.height!==size.height){
  last={uri,size,scans:{}};
 }
 return last.scans;
}

/** Finds the masks of the photo file `source` prepares, each model at most once. A failing model only costs the better mask. */
export function maskFinder(source:()=>Promise<string>,size:Size,signal?:AbortSignal,preview?:string):MaskFinder{
 const scans=scansFor(preview,size);
 const attempt=async(name:SegmentName,run:(module:SegmentationModule,uri:string)=>Promise<unknown>)=>{
  const module=detector(name);
  if(!module||signal?.aborted)return [];
  try{
   const cached=scans?.[name];
   if(cached)return cached;
   const uri=await source();
   if(signal?.aborted)return [];
   const planes=readPlanes(await run(module,uri),size);
   if(signal?.aborted)return [];
   if(scans&&uri===preview)scans[name]=planes;
   return planes;
  }catch{
   if(signal?.aborted)return [];
   // Native errors may include the local path.
   const error=new Error('La detección devolvió un resultado que no se puede leer.');
   reportError('cutout-'+name,error);
   console.warn('Granea:',name,error.message);
   return [];
  }
 };
 let people:Promise<ConfidenceMask[]>|undefined,sky:Promise<ConfidenceMask[]>|undefined;
 let object:Promise<ConfidenceMask|undefined>|undefined;
 const findObject=()=>object??=attempt('object',(module,uri)=>module.segmentObject(uri,size.width,size.height)).then(objectMask);
 return async base=>{
  if(base==='object')return findObject();
  if(base==='sky')return (await (sky??=attempt('sky',(module,uri)=>module.segmentSky(uri,size.width,size.height)))).at(0);
  const [person,hair]=await (people??=attempt('person',(module,uri)=>module.segmentPeople(uri,size.width,size.height)));
  if(base==='hair')return hair&&convincing(hair)?hair:undefined;
  if(person&&convincing(person))return {...person,person:true};
  // A second scan is only useful when there is no convincing person. Share it across point corrections.
  return findObject();
 };
}
