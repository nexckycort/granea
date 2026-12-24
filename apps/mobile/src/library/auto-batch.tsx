import {useEffect,useRef,useState} from 'react';
import { showDialog } from '../components/ui/dialog';
import {Sun} from 'lucide-react-native';
import {Row} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import type {Photo,Edit} from '../editor/model';
import {applyBatch} from '../editor/versions';
import {useCatalog} from './catalog-provider';
import {reportError} from '../lib/report-error';

export function AutoBatch({selected,done}:{selected:string[];done:()=>void}){
 const {db,setDB,importBlocked}=useCatalog();
 const t=useTranslation();
 const [progress,setProgress]=useState<number|null>(null);
 const job=useRef<AbortController|null>(null);
 useEffect(()=>()=>{job.current?.abort();},[]);
 async function start(){
  if(importBlocked())return;
  if(job.current){job.current.abort();job.current=null;setProgress(null);return;}
  const task=new AbortController();
  job.current=task;
  setProgress(0);
  try{
   const {autoEdit}=await import('../analysis/sample');
   const results=new Map<Photo,Edit>();
   const ids=new Set(selected);
   for(const photo of db.photos){
    if(!ids.has(photo.id))continue;
    if(task.signal.aborted)return;
    results.set(photo,await autoEdit(photo,task.signal));
    if(task.signal.aborted)return;
    setProgress(results.size);
   }
   if(task.signal.aborted)return;
   setDB(current=>({...current,photos:applyBatch(current.photos,results)}));
   done();
  }catch(error){
   if(!task.signal.aborted){reportError('auto-batch',error);setProgress(null);showDialog(t('No se pudo ajustar el lote'));}
  }finally{if(job.current===task)job.current=null;}
 }
 return <Row icon={Sun} title={progress===null?t('Luz automática'):t('Cancelar')+' · '+progress+'/'+selected.length} onPress={()=>void start()}/>;
}
