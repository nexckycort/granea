import {File,Paths} from 'expo-file-system';
import {uid} from '../editor/model';
import {readCaptureDate} from '../library/photo-dates';
import type {ImportItem} from '../library/storage';
import {stageNegative,discardDeveloped} from '../raw/raw-files';
import {cameraSettings} from '../raw/raw-model';
import {nativeOptions,rawModule,type RawModule} from '../raw/raw-module';
import {developedName,developedSize,rawErrorMessage} from './raw-file';

type PickedFile={uri:string;name:string};
export type RawFailure={name:string;message:string};

function discard(uri:string){
 // The picker hands over copies in the cache. Anything outside it could be the user's own file.
 if(!uri.startsWith(Paths.cache.uri))return;
 try{const file=new File(uri);if(file.exists)file.delete();}catch{}
}

/**
 * Develops picked RAW copies one by one into JPEG files ready for the import flow. Each developed copy
 * waits next to its JPEG until `keepNegative` stores it with the imported photo. After an abort nothing
 * is left behind.
 */
export async function developRawFiles(module:RawModule,files:PickedFile[],signal:AbortSignal,onProgress:(current:number)=>void){
 const items:ImportItem[]=[],failures:RawFailure[]=[];
 for(const [index,{uri,name}] of files.entries()){
  if(signal.aborted){discard(uri);continue;}
  onProgress(index+1);
  const output=new File(Paths.cache,'granea-raw-'+uid()+'.jpg').uri;
  try{
   const size=developedSize(await module.develop(uri,output,nativeOptions(cameraSettings)));
   // The developed JPEG carries no metadata, so the date comes from the RAW.
   const takenAt=await readCaptureDate(uri).catch(()=>null);
   await stageNegative(output,{uri,name});
   items.push({uri:output,name:developedName(name),...size,takenAt});
  }catch(error){
   discardDeveloped(output);
   failures.push({name,message:rawErrorMessage(error)});
  }finally{discard(uri);}
 }
 if(signal.aborted)for(const item of items.splice(0))discardDeveloped(item.uri);
 return {items,failures};
}

/** Develops one RAW file sent by another app. Resolves to undefined when it was cancelled. */
export async function developReceived(file:{uri:string;name?:string},signal:AbortSignal):Promise<ImportItem|undefined>{
 const module=rawModule();
 if(!module)throw new Error('Esta versión de Granea no incluye el revelado RAW.');
 const {items,failures}=await developRawFiles(module,[{uri:file.uri,name:file.name??'RAW.dng'}],signal,()=>{});
 if(failures[0])throw new Error(failures[0].message);
 return items[0];
}
