import {reportError} from '../lib/report-error';
/**
 * Keeps the last version of a draft on disk. Changes are written once the user pauses and at least every
 * `maxWait` during a long gesture. Writes never overlap, and a failed one stays pending for the next try.
 */
export function createAutosave<T>(write:(value:T)=>Promise<void>,onError:(error:unknown)=>void,delay=500,maxWait=3000){
 let pending:{value:T}|undefined;
 let writing:Promise<boolean>|undefined;
 let quiet:ReturnType<typeof setTimeout>|undefined;
 let deadline:ReturnType<typeof setTimeout>|undefined;
 function clear(){
  clearTimeout(quiet);
  clearTimeout(deadline);
  quiet=deadline=undefined;
 }
 async function drain(){
  let saved=true;
  while(pending){
   const next=pending;
   pending=undefined;
   // Each write must finish before the next one replaces the same file.
   // oxlint-disable-next-line no-await-in-loop
   try{await Promise.resolve().then(()=>write(next.value));}
   catch(error){
    pending??=next;
    saved=false;
    reportError('collage-autosave',error);
    onError(error);
    break;
   }
  }
  writing=undefined;
  return saved;
 }
 /** Resolves to false when the latest version could not be written. */
 function flush(){
  clear();
  if(!writing&&!pending)return Promise.resolve(true);
  return writing??=drain();
 }
 const run=()=>{void flush();};
 return {
  change(value:T){
   pending={value};
   clearTimeout(quiet);
   quiet=setTimeout(run,delay);
   deadline??=setTimeout(run,maxWait);
  },
  flush,
  /** Forgets changes that were not written yet. */
  discard(){clear();pending=undefined;},
 };
}
