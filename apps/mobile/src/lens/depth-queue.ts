import {createQueue} from '../lib/serial';
import type {DepthMap} from './depth';

/** What a scan found, before it is stored. */
export type Measured={map:DepthMap;focus:number};
type Source={uri:string};

export class ScanCancelled extends Error{}

/**
 * Measures one photo at a time, because the model takes most of a small phone's memory and processor. Everyone who asks
 * for the same picture shares one scan, versions included. It stops once the last of them has left: the model itself
 * cannot be interrupted, but what follows can, and a scan still in line never starts.
 */
export function depthQueue<T extends Source>(measure:(photo:T,signal:AbortSignal)=>Promise<Measured>){
 const enqueue=createQueue();
 const running=new Map<string,{result:Promise<Measured>;controller:AbortController;waiting:number}>();
 function scanOf(photo:T){
  const known=running.get(photo.uri);
  if(known)return known;
  const controller=new AbortController(),{signal}=controller;
  const check=()=>{if(signal.aborted)throw new ScanCancelled();};
  const result=enqueue(async()=>{
   check();
   const found=await measure(photo,signal);
   check();
   return found;
  });
  const scan={result,controller,waiting:0};
  const forget=()=>{if(running.get(photo.uri)===scan)running.delete(photo.uri);};
  result.then(forget,forget);
  running.set(photo.uri,scan);
  return scan;
 }
 return (photo:T,signal?:AbortSignal)=>new Promise<Measured>((resolve,reject)=>{
  if(signal?.aborted){reject(new ScanCancelled());return;}
  const scan=scanOf(photo);
  scan.waiting++;
  const leave=()=>{
   reject(new ScanCancelled());
   if(--scan.waiting)return;
   running.delete(photo.uri);
   scan.controller.abort();
  };
  signal?.addEventListener('abort',leave,{once:true});
  scan.result.then(resolve,reject).finally(()=>signal?.removeEventListener('abort',leave));
 });
}
