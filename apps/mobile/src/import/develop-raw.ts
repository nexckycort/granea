import {requireOptionalNativeModule} from 'expo';
import {File,Paths} from 'expo-file-system';
import {uid} from '../editor/model';
import type {ImportItem} from '../library/storage';
import {developedName,developedSize,rawErrorMessage} from './raw-file';

type RawModule={develop(inputUri:string,outputUri:string):Promise<unknown>};
type PickedFile={uri:string;name:string};
export type RawFailure={name:string;message:string};

/** Missing in builds made before the module existed. */
export const rawModule=()=>requireOptionalNativeModule<RawModule>('GraneaRaw');

function discard(uri:string){
 // The picker hands over copies in the cache. Anything outside it could be the user's own file.
 if(!uri.startsWith(Paths.cache.uri))return;
 try{const file=new File(uri);if(file.exists)file.delete();}catch{}
}

/**
 * Develops picked RAW copies one by one into JPEG files ready for the import flow. Each copy is
 * deleted as soon as it is used, because RAW files are large. After an abort nothing is left behind.
 * Results use the `granea-` prefix, so `clearStaleCache` removes them if the import never happens.
 */
export async function developRawFiles(module:RawModule,files:PickedFile[],signal:AbortSignal,onProgress:(current:number)=>void){
 const items:ImportItem[]=[],failures:RawFailure[]=[];
 for(const [index,{uri,name}] of files.entries()){
  if(signal.aborted){discard(uri);continue;}
  onProgress(index+1);
  const output=new File(Paths.cache,'granea-raw-'+uid()+'.jpg').uri;
  try{
   const size=developedSize(await module.develop(uri,output));
   items.push({uri:output,name:developedName(name),...size});
  }catch(error){
   discard(output);
   failures.push({name,message:rawErrorMessage(error)});
  }finally{discard(uri);}
 }
 if(signal.aborted)for(const item of items.splice(0))discard(item.uri);
 return {items,failures};
}
