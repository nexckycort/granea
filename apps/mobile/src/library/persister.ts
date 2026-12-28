import type {Library} from './library-codec';
import {reportError} from '../lib/report-error';

/**
 * Coalesces frequent library changes into sequential writes of the latest value. `seal` copies the main file over the
 * backup, which covers both files without encoding the library again when the main one already holds it.
 */
export function createPersister(store:(value:Library,rotate:boolean)=>Promise<void>,onError:(error:unknown)=>void,seal:()=>void){
 let rotate=true;
 let latest:Library|null=null;
 let writing:Promise<Library|null>|null=null;
 let committed:Library|null=null;
 let backupMatches=false;
 let untouched=true;
 const drain=async()=>{
  while(latest){
   const value=latest;latest=null;
   const previous=committed,rotating=rotate;
   // A rejected write may already have replaced the file.
   committed=null;
   backupMatches=false;
   rotate=true;
   try{
    await store(value,rotating);
    committed=value;
    // Rotation copies the previous file, so it takes two writes to cover both files.
    backupMatches=rotating&&rotate&&previous===value;
   }catch(error){
    if(!rotating)rotate=false;
    reportError('library-save',error);
    onError(error);
    if(!latest){latest=value;break;}
   }
  }
  writing=null;
  return committed;
 };
 const save=(value:Library)=>{untouched=false;latest=value;writing??=drain();return writing;};
 /** Leaves `value` in both files. Resolves to it, or to whatever was saved last. */
 const cover=(value:Library)=>{
  if(writing||latest||committed!==value||!rotate)return save(value);
  if(backupMatches)return Promise.resolve(value);
  // A full write also replaces a main file that cannot be copied, and tells the user if it fails.
  try{seal();}catch(error){reportError('library-seal',error);return save(value);}
  backupMatches=true;
  return Promise.resolve(value);
 };
 return {
  /** Starts from a library that the main file already holds. Ignored after a save, which may have replaced the file. */
  adopt(value:Library){if(untouched)committed=value;},
  protectBackup(){rotate=false;backupMatches=false;},
  save,
  checkpoint:cover,
  async saveAndSweep(value:Library,sweep:(saved:Library)=>unknown){
   // The backup must not name files the sweep deletes.
   const saved=await cover(value);
   if(saved===value)await sweep(saved);
  },
  /** Forgets a value that could not be written, so a later flush cannot save it. */
  abandon(value:Library){if(latest===value)latest=null;},
  flush(){return writing??(latest?writing=drain():Promise.resolve(null));},
 };
}
