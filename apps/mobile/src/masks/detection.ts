import type {FoundKind} from './mask-model';
import {reportError} from '../lib/report-error';

export type Found={raster:string;doubtful:boolean};
export type Detection=
 | {kind:'idle'}
 | {kind:'running'|'empty'|'doubtful'|'failed';target:FoundKind};
export const idle:Detection={kind:'idle'};

/**
 * Runs one detection at a time. The models cannot be interrupted, so a cancelled or replaced run ends in the
 * background: its result reaches nobody and the file it may have written is discarded.
 */
export function createDetector({run,discard,found,change}:{
 run:(target:FoundKind,signal:AbortSignal)=>Promise<Found|null>;
 discard:(raster:string)=>void;found:(target:FoundKind,raster:string)=>void;change:(state:Detection)=>void;
}){
 let controller:AbortController|undefined;
 function stop(){
  controller?.abort();
  controller=undefined;
 }
 return {
  async start(target:FoundKind){
   stop();
   const current=controller=new AbortController();
   change({kind:'running',target});
   try{
    const result=await run(target,current.signal);
    if(controller!==current){
     if(result)discard(result.raster);
     return;
    }
    controller=undefined;
    if(!result){change({kind:'empty',target});return;}
    found(target,result.raster);
    change(result.doubtful?{kind:'doubtful',target}:idle);
   }catch(error){
    if(controller!==current)return;
    controller=undefined;
    reportError('mask-detection',error);
    console.warn('Granea: mask detection failed',error instanceof Error?error.message:error);
    change({kind:'failed',target});
   }
  },
  /** Also clears the message of the last run. */
  cancel:()=>{stop();change(idle);},
  /** For a view that is going away and can no longer receive changes. */
  dispose:stop,
 };
}
