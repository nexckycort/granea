import {File,FileMode} from 'expo-file-system';
import type {Photo} from '../editor/model';
import {negativeUri} from '../raw/raw-files';
import {findCaptureDate} from './capture-date';

/** Reads the capture date of a photo file without decoding it. Rejects when the file cannot be opened. */
export async function readCaptureDate(uri:string){
 const handle=new File(uri).open(FileMode.ReadOnly);
 try{
  return await findCaptureDate(async(offset,length)=>{
   handle.offset=offset;
   return handle.readBytes(length);
  },handle.size??0);
 }finally{handle.close();}
}

const batchSize=300;
/** The first screen and its thumbnails go first. */
const startDelay=2500;

/**
 * Finds the capture date of photos imported before Granea kept it. It reads a few kilobytes of each stored original
 * once, one at a time, and hands the results over in batches because every change writes the library again. Versions share
 * their original, so each file is read once.
 */
export async function backfillCaptureDates(photos:readonly Photo[],active:()=>boolean,apply:(dates:ReadonlyMap<string,number|null>)=>void,delay=startDelay){
 const pending=new Set(photos.filter(photo=>photo.takenAt===undefined).map(photo=>photo.uri));
 if(!pending.size)return;
 await new Promise(resolve=>setTimeout(resolve,delay));
 let dates=new Map<string,number|null>();
 for(const uri of pending){
  if(!active())return;
  // A developed RAW has no metadata, but the RAW kept next to the library does.
  try{dates.set(uri,await readCaptureDate(negativeUri({uri})??uri));}catch{}
  if(dates.size<batchSize)continue;
  if(!active())return;
  apply(dates);
  dates=new Map();
 }
 if(dates.size&&active())apply(dates);
}

/** Never replaces a date the photo got in the meantime. */
export function withCaptureDates(photos:Photo[],dates:ReadonlyMap<string,number|null>){
 return photos.map(photo=>{
  const takenAt=photo.takenAt===undefined?dates.get(photo.uri):undefined;
  return takenAt===undefined?photo:{...photo,takenAt};
 });
}
