import {useRef} from 'react';
import { showDialog } from '../components/ui/dialog';
import {Users} from 'lucide-react-native';
import {File} from 'expo-file-system';
import {useTranslation} from '../i18n/language-provider';
import {Row} from '../components/ui/ui';
import {renderFile} from '../render/engine';
import type {Photo} from './model';

export function FlattenCopy({photo,save,busy,setBusy}:{busy:boolean;setBusy:(busy:boolean)=>void;photo:Photo;save:(uri:string)=>Promise<void>}){
 const t=useTranslation();
 const lock=useRef(false);
 async function flatten(){
  if(lock.current)return;
  lock.current=true;
  setBusy(true);
  try{
   const uri=await renderFile(photo,photo.edit,{format:'PNG',size:'Original',quality:100,info:false,haptics:false,signature:false});
   try{await save(uri);}finally{new File(uri).delete();}
  }catch{showDialog(t('No se pudo guardar la copia.'));}
  finally{lock.current=false;setBusy(false);}
 }
 return <Row icon={Users} title={busy?t('Guardando…'):t('Crear copia PNG')}
  subtitle={t('Integra los ajustes y abre la copia en Maquillaje.')} onPress={()=>void flatten()}/>;
}
