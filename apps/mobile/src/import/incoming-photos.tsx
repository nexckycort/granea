import {router,usePathname} from 'expo-router';
import {useEffect,useState,useSyncExternalStore} from 'react';
import {showDialog,useModalOpen} from '../components/ui/dialog';
import {showToast} from '../components/ui/toast';
import {recovery} from '../editor/recovery';
import {useTranslation} from '../i18n/language-provider';
import {useCatalog} from '../library/catalog-provider';
import {useLatest} from '../lib/use-latest';
import {createIncoming,failureMessages,maxReceivedFiles,nextStep,placeOf,type Arrival,type Step} from './incoming';
import {discardReceived,sortArrivals} from './incoming-files';
import {watchIncoming} from './incoming-source';
import {useImports} from './imports-provider';

const incoming=createIncoming();

/**
 * Brings photos sent by other apps into the import flow. It mounts once the library has loaded, and never
 * takes the user away from an editor, export or camera without asking.
 */
export function IncomingPhotos(){
 const t=useTranslation();
 const {setDB,importBlocked}=useCatalog();
 const {pending,pickerOpen,confirm}=useImports();
 const queue=useSyncExternalStore(incoming.subscribe,incoming.current);
 const pathname=usePathname();
 const modal=useModalOpen();
 const [receiving,setReceiving]=useState(false);
 const step=nextStep(queue,placeOf({pathname,modal,importing:pickerOpen||pending.length>0}));

 async function receive(arrivals:Arrival[]){
  const {photos,failures,skipped}=await sortArrivals(arrivals);
  incoming.dispatch({type:'received',photos});
  const count=failures.length+skipped;
  if(count)showDialog(t(count===1?'No se pudo abrir la foto':'No se pudieron abrir {count} fotos',{count}),[
   ...failureMessages(failures).map(message=>t(message)),
   ...(skipped?[t('Granea recibe hasta {limit} fotos a la vez.',{limit:maxReceivedFiles})]:[]),
  ].join('\n\n'));
 }
 function leave(){
  // An open editor panel is saved as a step before its screen goes away.
  setDB(library=>recovery.snapshot(library));
  incoming.dispatch({type:'now'});
  router.dismissTo('/');
 }
 function run(step:Step){
  if(step==='wait')return;
  if(step==='import'){
   const photos=incoming.take();
   if(importBlocked()){for(const photo of photos)discardReceived(photo.uri);return;}
   if(pathname!=='/')router.dismissTo('/');
   confirm(photos);
   return;
  }
  const count=queue.kind==='empty'?0:queue.photos.length;
  const title=t(count===1?'Recibiste una foto':'Recibiste {count} fotos',{count});
  incoming.dispatch({type:'asked'});
  if(step==='notify'){
   incoming.dispatch({type:'later'});
   showDialog(title,t(count===1?'Se importará al cerrar esta ventana.':'Se importarán al cerrar esta ventana.'));
   return;
  }
  showDialog(title,t('Si continúas ahora, saldrás de esta pantalla y perderás lo que no hayas guardado. También puedes hacerlo al volver a la biblioteca.'),[
   {text:t('Al volver'),style:'cancel',onPress:()=>incoming.dispatch({type:'later'})},
   {text:t('Abrir ahora'),onPress:leave},
  ]);
 }
 const latest=useLatest({receive,run});
 useEffect(()=>watchIncoming(arrivals=>{void latest.current.receive(arrivals);},setReceiving),[latest]);
 useEffect(()=>{latest.current.run(step);},[step,latest]);
 useEffect(()=>{
  if(!receiving)return undefined;
  // Photos already on the phone take an instant. Those in the cloud can take a while.
  const timer=setTimeout(()=>showToast(t('Recibiendo fotos…')),800);
  return ()=>clearTimeout(timer);
 },[receiving,t]);
 return null;
}
