import {librarySession} from './library-session';
import {settleInterruptedRestore} from '../backup/device';
import {commitLibrary} from './commit';
import {createPersister} from './persister';
import {savedPhotos} from './saved-photos';
import {useEffect,useRef,useState} from 'react';
import type {Commit} from '../backup/restore';
import {watchCheckpoints} from './checkpoints';
import {backfillCaptureDates,withCaptureDates} from './photo-dates';
import {createPhotoRepair,withDerivedFiles} from './photo-repair';
import {onImageFailure} from '../lib/image-cache';
import {useLatest} from '../lib/use-latest';
import { AppState } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import {clearStaleCache} from '../lib/picked-files';
import {blank,store,sealBackup,refreshDerivedFiles,load,starterLibrary,hasPreservedData,type Library} from './storage';
import {removeOrphanFiles} from './orphan-sweep';
import type {Translate} from '../i18n/copy';
import {reportError} from '../lib/report-error';
import {photoWidget} from '../widget/photo-widget';



/** Photos imported before grid thumbnails existed get a fresh preview and a thumbnail in the background, one at a time. */
async function backfillThumbnails(library:Library,active:()=>boolean,apply:(id:string,files:{preview:string;thumb:string})=>void){
 for(const photo of library.photos){
  if(photo.thumb)continue;
  if(!active())return;
  try{const files=await refreshDerivedFiles(photo);if(active())apply(photo.id,files);}catch{}
 }
}

/** Tells the rest of the app which photos the library file on disk holds. */
function announce({photos}:Library){
 photoWidget?.saved(photos);
 savedPhotos.publish(photos);
}

/**
 * Owns the persisted library. Saving starts only after a successful load, so a read failure can never
 * replace saved photos with an empty library. Writes are debounced and flushed when the app leaves the
 * foreground.
 */
export function useLibrary(t:Translate){
 const [db,setDB]=useState<Library>(blank);
 const [status,setStatus]=useState<'loading'|'ready'|'readOnly'>('loading');
 const tRef=useLatest(t);

 const latest=useLatest(db);
 const checkpoints=useRef<ReturnType<typeof watchCheckpoints>|null>(null);
 const [writeError,setWriteError]=useState<unknown>(null);
 const [persister]=useState(()=>createPersister(async(library,rotate)=>{
  await store(library,rotate);
  announce(library);
 },setWriteError,sealBackup));

 /** Keeps automatic saves out while a restored library takes the place of this one. */
 const held=useRef(false);
 /** The library a restore replaced. It stays in `latest` until React renders the new one, and must not be saved. */
 const superseded=useRef<Library|null>(null);

 useEffect(()=>{
  if(!writeError)return;
  console.warn('Granea: library write failed',writeError instanceof Error?writeError.message:writeError);
  showDialog(tRef.current('No se pudieron guardar los cambios'),tRef.current('Libera espacio en el dispositivo e inténtalo de nuevo.'),[{text:'OK',onPress:()=>setWriteError(null)}]);
 },[writeError,tRef]);

 useEffect(()=>{
  let active=true;
  const t=tRef.current;
  load().then(async ({library:saved,dropped,recovered,firstRun,stored})=>{
   const library=firstRun?await starterLibrary(t,()=>active):saved;
   if(!active)return;
   const session=librarySession(library,recovered,dropped);
   // A recovered library cannot tell whether the restore was saved, so its files wait for a clean launch.
   if(session.persistence==='checkpoint'&&!firstRun){
    try{await settleInterruptedRestore(library);}catch(error){reportError('restore',error);console.warn('Granea: could not settle a restore',error);}
    if(!active)return;
   }
   if(session.persistence==='protect-backup')persister.protectBackup();
   setDB(library);setStatus('ready');
   if(session.persistence==='protect-backup')showDialog(t('Biblioteca recuperada'),t('Algunos datos dañados no se pudieron recuperar.'));
   else{
    if(stored)persister.adopt(library);
    const shown=()=>{
     if(!active||held.current||latest.current===superseded.current)return undefined;
     // The sweep can get here before React shows the library that was just loaded.
     return latest.current===blank?library:latest.current;
    };
    persister.saveAndSweep(library,saved=>removeOrphanFiles(saved,shown,hasPreservedData)).catch(()=>{});
    // After the backup is sealed, because captures are deleted once their photos are known to be on disk.
    if(stored)announce(library);
   }
   try{clearStaleCache();}catch{}
   void backfillThumbnails(library,()=>active,(id,files)=>setDB(d=>({...d,photos:d.photos.map(p=>p.id===id?{...p,...files}:p)})));
   void backfillCaptureDates(library.photos,()=>active,dates=>setDB(d=>({...d,photos:withCaptureDates(d.photos,dates)})));
  },(error:unknown)=>{
   reportError('library-load',error);
   if(!active)return;
   setStatus('readOnly');
   showDialog(t('No se pudo leer la biblioteca'),t('Tus datos se conservan. Los cambios no se guardarán hasta que se pueda leer la biblioteca.'));
  });
  return()=>{active=false;};
 },[persister,tRef]);

 useEffect(()=>{
  if(status!=='ready')return undefined;
  const watcher=watchCheckpoints(()=>latest.current,value=>{
   if(!held.current&&latest.current!==superseded.current)void persister.checkpoint(value);
  });
  checkpoints.current=watcher;
  let active=true;
  const sub=AppState.addEventListener('change',state=>{
   if(active&&state!=='active')watcher.flush();
   active=state==='active';
  });
  return()=>{
   sub.remove();
   watcher.dispose();
   checkpoints.current=null;
  };
 },[status,persister,latest]);

 useEffect(()=>{
  if(status!=='ready')return undefined;
  const repair=createPhotoRepair(()=>latest.current.photos,refreshDerivedFiles,(broken,files)=>
   setDB(d=>({...d,photos:withDerivedFiles(d.photos,broken,files)})));
  const unsubscribe=onImageFailure(uri=>{void repair.report(uri);});
  return()=>{unsubscribe();repair.dispose();};
 },[status,latest]);

 useEffect(()=>{
  if(status==='ready'&&db===latest.current)checkpoints.current?.schedule();
 },[db,status,latest]);

 /** Saves and shows a restored library. Nothing may be written before the first load, so it needs one. */
 const commit:Commit=(...steps)=>{
  if(status!=='ready')return Promise.reject(new Error('No se pudo leer la biblioteca'));
  return commitLibrary({
   read:()=>latest.current,writer:persister,
   show:update=>{superseded.current=latest.current;setDB(update);},
   hold:value=>{held.current=value;if(!value)checkpoints.current?.schedule();},
  },...steps);
 };

 return {db,setDB,commit,entry:librarySession(db,false,0).entry,loaded:status!=='loading',readOnly:status==='readOnly'};
}
