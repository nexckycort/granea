import type {Library} from './library-codec';

/** Coalesces frequent library changes into sequential writes of the latest value. */
export function createPersister(store:(value:Library,rotate:boolean)=>Promise<void>,onError:(error:unknown)=>void){
 let rotate=true;
 let latest:Library|null=null;
 let writing:Promise<Library|null>|null=null;
 const drain=async()=>{
  let committed:Library|null=null;
  while(latest){
   const value=latest;latest=null;
   try{await store(value,rotate);rotate=true;committed=value;}
   catch(error){
    onError(error);
    if(!latest){latest=value;committed=null;break;}
   }
  }
  writing=null;
  return committed;
 };
 const save=(value:Library)=>{latest=value;writing??=drain();return writing;};
 return {
  protectBackup(){rotate=false;},
  save,
  async saveAndSweep(value:Library,sweep:(saved:Library)=>void){
   const saved=await save(value);
   if(saved===value)sweep(saved);
  },
  flush(){return writing??(latest?writing=drain():Promise.resolve(null));},
 };
}
