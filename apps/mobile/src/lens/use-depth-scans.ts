import {useCallback,useEffect,useMemo,useState} from 'react';
import type {Photo} from '../editor/model';
import {useLatest} from '../lib/use-latest';
import {reportError} from '../lib/report-error';
import {depthOf,type PhotoDepth} from './depth';
import {discardDepth,saveDepth} from './depth-files';
import {canMeasureDepth,measureDepth} from './depth-scan';
import {nextScan} from './scan-order';

/**
 * Measures photos whose edit has a lens and that have no depth yet, which covers pasted edits and presets applied to
 * several photos, and the one the editor asks for. Each photo is measured once and `apply` stores the result.
 */
export function useDepthScans(photos:Photo[],apply:(uri:string,depth:PhotoDepth)=>void){
 const [supported]=useState(canMeasureDepth);
 const [requested,setRequested]=useState<string|null>(null);
 // Failures are kept for the session only, so a later build or a retry can measure the photo.
 const [failed,setFailed]=useState<ReadonlySet<string>>(new Set());
 const latest=useLatest({photos,apply});
 const uri=supported?nextScan(photos,requested,failed)?.uri:undefined;
 useEffect(()=>{
  const photo=uri===undefined?undefined:latest.current.photos.find(item=>item.uri===uri);
  if(!photo)return;
  const controller=new AbortController(),{signal}=controller;
  const run=async()=>{
   const {map,focus}=await measureDepth(photo,signal);
   const file=await saveDepth(map);
   if(signal.aborted){discardDepth(file);return;}
   latest.current.apply(photo.uri,{map:file,source:photo.uri,focus});
  };
  run().catch((error:unknown)=>{
   if(signal.aborted)return;
   reportError('depth-scan',error);
   console.warn('Granea: depth scan failed',error instanceof Error?error.message:error);
   setFailed(previous=>new Set(previous).add(photo.uri));
  });
  return()=>controller.abort();
 },[uri,latest]);
 const request=useCallback((photo:string|null)=>setRequested(photo),[]);
 const retry=useCallback((source:string)=>setFailed(previous=>new Set([...previous].filter(item=>item!==source))),[]);
 return useMemo(()=>({supported,request,retry,failed}),[supported,request,retry,failed]);
}
export type DepthScans=ReturnType<typeof useDepthScans>;
export type DepthState='ready'|'measuring'|'failed'|'unsupported';
export function depthState(photo:Photo,{supported,failed}:Pick<DepthScans,'supported'|'failed'>):DepthState{
 if(depthOf(photo))return 'ready';
 if(!supported)return 'unsupported';
 return failed.has(photo.uri)?'failed':'measuring';
}
