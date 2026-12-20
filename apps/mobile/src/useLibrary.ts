import {useEffect,useState} from 'react';
import {useLatest} from './useLatest';
import {Alert,AppState} from 'react-native';
import {blank,clearStaleCache,createPersister,refreshDerivedFiles,load,removeOrphanFiles,type Library} from './storage';
import type {Translate} from './localization/copy';

const persistDelay=400;

/** Photos imported before grid thumbnails existed get a fresh preview and a thumbnail in the background, one at a time. */
async function backfillThumbnails(library:Library,active:()=>boolean,apply:(id:string,files:{preview:string;thumb:string})=>void){
 for(const photo of library.photos){
  if(photo.thumb)continue;
  if(!active())return;
  try{apply(photo.id,await refreshDerivedFiles(photo));}catch{}
 }
}

/**
 * Owns the persisted library. Saving starts only after a successful load, so a read failure can never
 * replace saved photos with an empty library. Writes are debounced and flushed when the app leaves the
 * foreground.
 */
export function useLibrary(t:Translate,onLoaded:(library:Library)=>void){
 const [db,setDB]=useState<Library>(blank);
 const [status,setStatus]=useState<'loading'|'ready'|'readOnly'>('loading');
 const tRef=useLatest(t);
 const onLoadedRef=useLatest(onLoaded);
 const latest=useLatest(db);
 const [writeError,setWriteError]=useState<unknown>(null);
 const [persister]=useState(()=>createPersister(setWriteError));

 useEffect(()=>{
  if(!writeError)return;
  console.warn('Granea: library write failed',writeError instanceof Error?writeError.message:writeError);
  Alert.alert(tRef.current('No se pudieron guardar los cambios'),tRef.current('Libera espacio en el dispositivo e inténtalo de nuevo.'),[{text:'OK',onPress:()=>setWriteError(null)}]);
 },[writeError,tRef]);

 useEffect(()=>{
  let active=true;
  const t=tRef.current;
  load().then(({library,dropped,recovered})=>{
   if(!active)return;
   setDB(library);setStatus('ready');onLoadedRef.current(library);
   if(dropped||recovered)Alert.alert(t('Biblioteca recuperada'),t('Algunos datos dañados no se pudieron recuperar.'));
   else persister.save(library).then(()=>removeOrphanFiles(library)).catch(()=>{});
   try{clearStaleCache();}catch{}
   void backfillThumbnails(library,()=>active,(id,files)=>setDB(d=>({...d,photos:d.photos.map(p=>p.id===id?{...p,...files}:p)})));
  },()=>{
   if(!active)return;
   setStatus('readOnly');
   Alert.alert(t('No se pudo leer la biblioteca'),t('Tus datos se conservan. Los cambios no se guardarán hasta que se pueda leer la biblioteca.'));
  });
  return()=>{active=false;};
 },[persister,tRef,onLoadedRef]);

 useEffect(()=>{
  if(status!=='ready')return;
  const timer=setTimeout(()=>{void persister.save(db);},persistDelay);
  return()=>clearTimeout(timer);
 },[db,status,persister]);

 useEffect(()=>{
  if(status!=='ready')return;
  const sub=AppState.addEventListener('change',state=>{if(state!=='active')void persister.save(latest.current);});
  return()=>sub.remove();
 },[status,persister,latest]);

 return {db,setDB,loaded:status!=='loading',readOnly:status==='readOnly'};
}
