import type {CameraPreferences} from './analog-camera';

export type LookPatch=Partial<Pick<CameraPreferences,'exposure'|'grain'|'light'>>;

/**
 * Holds the look while the ruler moves. Each change rebuilds the live filter, so `show` runs at most once per `frame`.
 * The camera screen, with its wheel of thumbnails and its storage, only hears about the value once it settles.
 */
export function createLookDraft({show,commit}:{show:(patch:LookPatch|undefined)=>void;commit:(patch:LookPatch)=>void},frame=80,settle=250){
 let patch:LookPatch|undefined;
 let stale=false;
 let painting:ReturnType<typeof setTimeout>|undefined;
 let settling:ReturnType<typeof setTimeout>|undefined;
 function paint(){
  stale=false;
  show(patch);
  painting=setTimeout(()=>{painting=undefined;if(stale)paint();},frame);
 }
 function flush(){
  clearTimeout(settling);
  clearTimeout(painting);
  painting=undefined;stale=false;
  if(!patch)return;
  const final=patch;
  patch=undefined;
  commit(final);
  show(undefined);
 }
 return {
  adjust(change:LookPatch){
   patch={...patch,...change};
   clearTimeout(settling);
   settling=setTimeout(flush,settle);
   if(painting)stale=true;
   else paint();
  },
  flush,
 };
}
