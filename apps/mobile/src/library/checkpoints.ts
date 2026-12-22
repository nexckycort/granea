import {recovery} from '../editor/recovery';
import type {Library} from './library-codec';

// Coalesce library events and draft edits into a single writer. Even a long
// uninterrupted gesture should leave checkpoints along the way.
export function watchCheckpoints(read:()=>Library,save:(value:Library)=>void,drafts=recovery,delay=400,maxWait=2000){
 let disposed=false;
 let quiet:ReturnType<typeof setTimeout>|undefined;
 let deadline:ReturnType<typeof setTimeout>|undefined;
 function clear(){
  clearTimeout(quiet);
  clearTimeout(deadline);
  quiet=deadline=undefined;
 }
 function flush(){
  if(disposed)return;
  clear();
  save(drafts.snapshot(read()));
 }
 function schedule(){
  if(disposed)return;
  clearTimeout(quiet);
  quiet=setTimeout(flush,delay);
  deadline??=setTimeout(flush,maxWait);
 }
 // Commit/cancel must supersede any draft that is on disk or still writing.
 const unsubscribe=drafts.subscribe(cleared=>cleared?flush():schedule());
 return {schedule,flush,dispose(){disposed=true;unsubscribe();clear();}};
}
