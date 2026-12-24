import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {requireOptionalNativeModule} from 'expo';
import {pickFace,type Face} from './face';
import {pickPeople} from './people';
import {faceQueue,needsFace} from './face-queue';
import {useLatest} from '../lib/use-latest';
import type {Photo} from '../editor/model';
import {reportError} from '../lib/report-error';

type FaceLandmarksModule={detect(uri:string):Promise<unknown>;detectPeople(uri:string):Promise<unknown>};

function faceDetector(){
 const detector=requireOptionalNativeModule<FaceLandmarksModule>('GraneaFaceLandmarks');
 if(!detector)throw new Error('Esta versión de Granea no incluye la detección de rostros.');
 return detector;
}

/** Finds the largest face of a photo on the device. Resolves to `null` when the photo shows no face. */
export async function detectFace(uri:string):Promise<Face|null>{
 return pickFace(await faceDetector().detect(uri));
}

/** Finds everyone in a photo on the device, from left to right. */
export async function detectPeople(uri:string):Promise<Face[]>{
 return pickPeople(await faceDetector().detectPeople(uri));
}

/**
 * Scans photos for a face once, on the bounded preview, and hands the result to `apply` to be stored
 * with the photo. A photo is scanned when its edit carries makeup, which covers pasted edits and
 * presets applied to several photos, or when the editor asks for it. Scans run one at a time.
 */
export function useFaceScans(photos:Photo[],apply:(id:string,face:Face|null)=>void){
 const [requested,setRequested]=useState<string|null>(null);
 // Failures are kept for the session only, so a build with the detector can try again.
 const [failed,setFailed]=useState<ReadonlySet<string>>(new Set());
 const scanning=useRef<string|null>(null);
 const latest=useLatest(photos);
 const scan=useMemo(()=>faceQueue(detectFace,apply),[apply]);
 // Bumped when a scan ends, so the effect runs again for the next photo in line.
 const [finished,setFinished]=useState(0);
 const next=photos.find(photo=>photo.face===undefined&&!failed.has(photo.id)&&(photo.id===requested||needsFace(photo)));
 useEffect(()=>{
  if(!next||scanning.current)return;
  const {id}=next;
  scanning.current=id;
  scan(next).catch(error=>{
   reportError('face-scan',error);
   console.warn('Granea: face scan failed',error instanceof Error?error.message:error);
   setFailed(previous=>new Set(previous).add(id));
  }).finally(()=>{scanning.current=null;setRequested(value=>value===id?null:value);setFinished(count=>count+1);});
 },[next,finished,scan]);
 const request=useCallback((photo:string)=>setRequested(photo),[]);
 /** Exports wait for the landmarks, so a photo is never saved without the makeup its edit carries. */
 const prepare=useCallback(async(photo:Photo)=>{
  if(!needsFace(photo)||photo.face!==undefined)return photo;
  const current=latest.current.find(item=>item.id===photo.id)??photo;
  try{return {...photo,face:await scan(current)};}
  catch(error){
   reportError('face-scan',error);
   console.warn('Granea: face scan failed',error instanceof Error?error.message:error);
   throw new Error('No se pudo detectar el rostro.');
  }
 },[latest,scan]);
 return {request,failed,prepare};
}
