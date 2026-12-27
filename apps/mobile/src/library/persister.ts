import type {Library} from './library-codec';
import {reportError} from '../lib/report-error';

/** Coalesces frequent library changes into sequential writes of the latest value. */
export function createPersister(store:(value:Library,rotate:boolean)=>Promise<void>,onError:(error:unknown)=>void){
 let rotate=true;
 let latest:Library|null=null;
 let writing:Promise<Library|null>|null=null;
 let committed:Library|null=null;
 const drain=async()=>{
  while(latest){
   const value=latest;latest=null;
   // A rejected write may already have replaced the file.
   committed=null;
   try{await store(value,rotate);rotate=true;committed=value;}
   catch(error){
    reportError('library-save',error);
    onError(error);
    if(!latest){latest=value;break;}
   }
  }
  writing=null;
  return committed;
 };
 const save=(value:Library)=>{latest=value;writing??=drain();return writing;};
 return {
  protectBackup(){rotate=false;},
  save,
  checkpoint(value:Library){
   if(!writing&&!latest&&rotate&&committed===value)return Promise.resolve(null);
   return save(value);
  },
  async saveAndSweep(value:Library,sweep:(saved:Library)=>void){
   const saved=await save(value);
   if(saved===value)sweep(saved);
  },
  /** Forgets a value that could not be written, so a later flush cannot save it. */
  abandon(value:Library){if(latest===value)latest=null;},
  flush(){return writing??(latest?writing=drain():Promise.resolve(null));},
 };
}
