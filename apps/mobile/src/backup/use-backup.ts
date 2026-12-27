import Constants from 'expo-constants';
import {useEffect,useReducer,useRef,useState} from 'react';
import {showDialog} from '../components/ui/dialog';
import {haptic} from '../components/ui/haptics';
import {useLanguage,useTranslation} from '../i18n/language-provider';
import {useLatest} from '../lib/use-latest';
import {useCatalog} from '../library/catalog-provider';
import {libraryVersion} from '../library/library-codec';
import {loadLastBackup,readPreferences,saveLastBackup} from '../library/storage';
import {backupModule,type BackupModule} from './backup-module';
import {backupState,canCancel} from './backup-state';
import {createBackup} from './create';
import {deviceDisk,deviceHost,deviceWorkshop,requireSpace,withProgress} from './device';
import {backupErrorMessage,Cancelled,formatBytes,isCancelled} from './errors';
import {decodeManifest} from './manifest';
import type {Mode} from './plan';
import {restoreBackup,type RestoreResult} from './restore';
import {reportError} from '../lib/report-error';
import {useDeveloper} from '../camera/develop-provider';

/** Runs one backup or restore at a time. Leaving the screen cancels it. */
export function useBackup(){
 const t=useTranslation(),language=useLanguage();
 const {db,commit,importBlocked}=useCatalog();
 const library=useLatest(db);
 const developer=useDeveloper();
 const [state,dispatch]=useReducer(backupState,{kind:'idle'});
 const [last,setLast]=useState<number|null>(null);
 const job=useRef<{cancelled:boolean}|null>(null);
 useEffect(()=>{
  let active=true;
  loadLastBackup().then(time=>{if(active)setLast(time);},()=>{});
  return()=>{active=false;};
 },[]);

 function cancel(){
  if(!job.current)return;
  job.current.cancelled=true;
  backupModule()?.cancel();
 }
 useEffect(()=>cancel,[]);

 async function run(title:string,work:(module:BackupModule,check:()=>void)=>Promise<void>){
  if(job.current||importBlocked())return;
  const module=backupModule();
  if(!module){showDialog(title,t('Esta versión de Granea no incluye las copias de seguridad.'));return;}
  const task={cancelled:false};
  job.current=task;
  module.begin();
  dispatch({type:'run'});
  // The camera develops in the background and deletes its negatives, which would change the files being copied.
  const resume=await developer.hold();
  try{
   await work(module,()=>{if(task.cancelled)throw new Cancelled();});
  }catch(error){
   dispatch({type:'end'});
   if(!isCancelled(error)){
    reportError('backup',error);
    console.warn('Granea: backup failed',error instanceof Error?error.message:error);
    haptic('warn');
    showDialog(title,backupErrorMessage(error,t,language));
   }
  }finally{job.current=null;resume();}
 }

 const create=()=>run(t('Copia de seguridad'),async(module,check)=>{
  const result=await createBackup({
   workshop:deviceWorkshop(module),library:library.current,preferences:await readPreferences(),app:Constants.expoConfig?.version??'?',check,
   onProgress:fraction=>dispatch({type:'step',step:'copying',fraction}),
  });
  dispatch({type:'end'});
  if(!result)return;
  const time=Date.now();
  setLast(time);
  await saveLastBackup(time).catch(()=>{});
  haptic('success');
  showDialog(t('Copia de seguridad creada'),[
   t('Fotos: {count} · Tamaño: {size}',{count:result.photos,size:formatBytes(result.bytes,language)}),
   result.missing?t('Archivos que faltaban en tu biblioteca y no se copiaron: {count}',{count:result.missing}):'',
   t('Guarda el archivo fuera de este teléfono para poder recuperarlo si lo pierdes.'),
  ].filter(Boolean).join('\n\n'));
 });

 const choose=()=>run(t('Restaurar copia'),async(module,check)=>{
  const uri=await module.chooseArchive();
  check();
  if(uri===null){dispatch({type:'end'});return;}
  const manifest=decodeManifest(await module.readManifest(uri),libraryVersion);
  check();
  dispatch({type:'found',uri,manifest});
 });

 function restored(mode:Mode,result:RestoreResult){
  if(result.kind==='pending'){
   reportError('backup',result.error);
   haptic('warn');
   showDialog(t('Restaurar copia'),t('La biblioteca se guardó, pero la restauración no terminó. Vuelve a abrir Granea para reintentar los pasos pendientes.'));
   return;
  }
  const lines=mode==='replace'?[t('Fotos restauradas: {count}',{count:result.added})]:[
   t('Fotos añadidas: {count}',{count:result.added}),
   result.updated?t('Fotos actualizadas con las ediciones de la copia: {count}',{count:result.updated}):'',
   result.kept?t('Fotos que ya estaban en tu biblioteca: {count}',{count:result.kept}):'',
  ];
  if(result.lost)lines.push(t('Fotos sin archivos en la copia que no se restauraron: {count}',{count:result.lost}));
  if(result.conflicts)lines.push(t('Archivos que no se pudieron combinar: {count}',{count:result.conflicts}));
  if(result.dropped)lines.push(t('Algunos datos dañados no se pudieron recuperar.'));
  haptic('success');
  showDialog(t('Copia restaurada'),lines.filter(Boolean).join('\n'));
 }

 const restore=(mode:Mode)=>{
  if(state.kind!=='found')return;
  const {uri,manifest}=state;
  void run(t('Restaurar copia'),async(module,check)=>{
   const result=await restoreBackup({
    disk:deviceDisk(module),host:deviceHost,manifest,mode,commit,check,library:()=>library.current,
    extract:async(folder,files,onBytes)=>{
     requireSpace(manifest.bytes);
     await withProgress(module,onBytes,()=>module.extract(uri,folder,files.map(({path})=>path),files.map(({size})=>size)));
    },
    onStep:step=>dispatch(step.phase==='saving'?{type:'step',step:'saving'}:{type:'step',step:step.phase,fraction:step.fraction}),
   });
   dispatch({type:'end'});
   restored(mode,result);
  });
 };

 /** Returns whether there was something to go back from, so the screen stays open. */
 function back(){
  if(state.kind==='idle')return false;
  if(state.kind==='found')dispatch({type:'end'});
  else if(canCancel(state))cancel();
  return true;
 }
 return {state,last,create:()=>void create(),choose:()=>void choose(),restore,back};
}
