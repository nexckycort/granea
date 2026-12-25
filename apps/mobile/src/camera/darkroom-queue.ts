import type {Photo} from '../editor/model';
import type {Translate} from '../i18n/copy';
import {reportError} from '../lib/report-error';
import {savedPhotos} from '../library/saved-photos';
import type {Library} from '../library/storage';
import {captureOptions} from './analog-camera';
import type {Attempt,Darkroom} from './develop-runner';
import {discardPhotos,importCapture,placeCapture} from './import-capture';
import {markDeveloped} from './pending-rolls';
import {discardShot,maxAttempts,noteAttempts,noteCopies,openShot,queuedShots,wantsCopies,type QueuedShot} from './queued-shots';

/** The library as the screen shows it, read again at each step because it changes while a photo develops. */
export type Catalog={db:Library;setDB:(update:(library:Library)=>Library)=>void;t:Translate};

const present=(photos:readonly Photo[],ids:readonly string[])=>photos.filter(photo=>ids.includes(photo.id));

/**
 * The photos of this press when they are in the library under a folder that does not know it. It happens when a backup
 * made before developing is merged later. The time of the press, to the millisecond, tells them apart.
 */
const twins=(photos:readonly Photo[],{created}:QueuedShot)=>photos.filter(photo=>photo.created===created&&photo.takenAt===created);

export function createDarkroom(read:()=>Catalog):Darkroom{
 let galleryFailure:Error|undefined;

 async function importShot(shot:QueuedShot,{place}:Attempt){
  const {prefs,seed,created,frames}=shot;
  const {roll}=prefs;
  const photos=await importCapture(frames,captureOptions(prefs,seed),{roll,drive:prefs.drive},read().t,created);
  // Written before the photos enter the library, so a crash in between cannot import them twice.
  try{await markDeveloped(shot,photos.map(photo=>photo.id));}
  catch(error){discardPhotos(photos);throw error;}
  const {setDB,t}=read();
  setDB(library=>placeCapture(library,photos,roll,t,created));
  place(photos.map(photo=>photo.id));
  return photos;
 }

 async function copyShot(shot:QueuedShot,photos:Photo[],{interrupted}:Attempt){
  let done=shot.copies;
  const {copyToGallery}=await import('./gallery');
  const failure=await copyToGallery(photos,shot.prefs,read().db.settings,done,copies=>{done=copies;return noteCopies(shot,copies);});
  if(failure&&interrupted())throw failure;
  galleryFailure??=failure;
  // A copy that failed is not tried again, because the user is told about it.
  await noteCopies(shot,done,true).catch((error:unknown)=>reportError('develop-copies',error));
 }

 return {
  async find(known){
   const {db}=read();
   const found:Awaited<ReturnType<Darkroom['find']>>={waiting:[],exhausted:[],placed:[]};
   for(const shot of await queuedShots(known)){
    const {id,photoIds}=shot,item={id,frames:shot.frames.length};
    const developed=present(db.photos,photoIds).length>0,exhausted=shot.attempts>=maxAttempts;
    if(developed&&(exhausted||!wantsCopies(shot)))found.placed.push({id,photoIds});
    else (exhausted?found.exhausted:found.waiting).push(item);
   }
   return found;
  },
  async develop({id},attempt){
   const shot=await openShot(id);
   if(!shot)return [];
   const {photos:library}=read().db;
   let photos=present(library,shot.photoIds);
   // They were added in this session and the user has deleted them since.
   if(!photos.length&&attempt.placed)return [];
   if(!photos.length){
    const same=twins(library,shot);
    if(same.length){
     const photoIds=same.map(photo=>photo.id);
     await markDeveloped(shot,photoIds);
     attempt.place(photoIds);
     return [];
    }
   }else if(!attempt.placed)attempt.place(shot.photoIds);
   try{
    await noteAttempts(shot,shot.attempts+1);
    if(!photos.length)photos=await importShot(shot,attempt);
    if(wantsCopies(shot))await copyShot(shot,photos,attempt);
   }catch(error){
    if(attempt.interrupted())await noteAttempts(shot,shot.attempts).catch(()=>{});
    throw error;
   }
   return photos;
  },
  discard:discardShot,
  shown(){
   const ids=new Set(read().db.photos.map(photo=>photo.id));
   return id=>ids.has(id);
  },
  saved(){
   const photos=savedPhotos.current();
   if(!photos)return;
   const ids=new Set(photos.map(photo=>photo.id));
   return id=>ids.has(id);
  },
  failed(error){
   reportError('develop-shot',error);
   console.warn('Granea: could not develop a photo',error instanceof Error?error.message:error);
  },
  drained(){
   const failure=galleryFailure;
   if(!failure)return;
   galleryFailure=undefined;
   const {t}=read();
   void import('./gallery').then(({showGalleryFailure})=>showGalleryFailure(failure,t));
  },
 };
}
