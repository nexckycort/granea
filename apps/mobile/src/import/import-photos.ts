import {File,FileMode} from 'expo-file-system';
import type {Photo} from '../editor/model';
import {hasTranslation,type Translate} from '../i18n/copy';
import {discardPicked} from '../lib/picked-files';
import {reportError} from '../lib/report-error';
import {isSequentialJpeg,storedExtension} from '../library/photo-format';
import {importOne} from '../library/storage';
import {keepNegative} from '../raw/raw-files';
import {developReceived} from './develop-raw';
import {datedInOrder,runBatch} from './import-batch';
import type {PendingItem} from './imports-provider';

/** Photos imported at once when their decoding is bounded. */
const atOnce=3;

/** Anything that may need every pixel in memory goes alone, because two of those can close the app on a small phone. */
async function isLight(item:PendingItem){
 if(item.received==='raw'||!storedExtension(item).keepsBytes)return false;
 try{
  const handle=new File(item.uri).open(FileMode.ReadOnly);
  try{
   return await isSequentialJpeg(async(offset,length)=>{
    handle.offset=offset;
    return handle.readBytes(length);
   });
  }finally{handle.close();}
 }catch{return false;}
}

type Options={album:string|null;signal:AbortSignal;t:Translate;/** Copies of the first photos stay, because the screen shows them. */shown:number;onProgress:(done:number)=>void};
/** Imports the photos and returns them in the order they were picked. An abort keeps the ones already started. */
export async function importPhotos(items:readonly PendingItem[],{album,signal,t,shown,onProgress}:Options){
 const sources:string[]=[];
 let withoutNegative=0,done=0;
 async function run(item:PendingItem,index:number,alone:()=>Promise<void>):Promise<{photo:Photo}|{failure:string}|undefined>{
  try{
   const source=item.received==='raw'?await developReceived(item,signal):item;
   if(!source)return;
   sources.push(source.uri);
   const photo=await importOne(source,t,undefined,alone);
   // The photo is already safe, so losing the negative must not count as a failed import.
   await keepNegative(source.uri,photo).catch(()=>withoutNegative++);
   // Freed one by one, so a long import never needs room for every photo twice.
   if(index>=shown)discardPicked(item.uri);
   onProgress(++done);
   return {photo:album?{...photo,albumId:album}:photo};
  }catch(error){
   reportError('import',error);
   onProgress(++done);
   // A damaged file sent by another app fails with the technical text of the decoder.
   const known=!item.received||(error instanceof Error&&hasTranslation(error.message));
   return {failure:t(known?(error instanceof Error?error.message:String(error)):'No se pudo abrir la imagen.')};
  }
 }
 const outcomes=await runBatch(items,{limit:atOnce,signal,light:isLight,run});
 return {
  photos:datedInOrder(outcomes.flatMap(outcome=>outcome&&'photo' in outcome?[outcome.photo]:[])),
  failures:outcomes.flatMap(outcome=>outcome&&'failure' in outcome?[outcome.failure]:[]),
  sources,withoutNegative,
 };
}
