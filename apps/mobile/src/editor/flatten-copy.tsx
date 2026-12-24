import {useRef} from 'react';
import { showDialog } from '../components/ui/dialog';
import {Users} from 'lucide-react-native';
import {File} from 'expo-file-system';
import {useTranslation} from '../i18n/language-provider';
import {Row} from '../components/ui/ui';
import {renderFile} from '../render/engine';
import {defaults,type Photo} from './model';
import {reportError} from '../lib/report-error';

/** JPEG has no transparency, and a full-size PNG of a photo takes several times more space. */
const keepsAlpha=(photo:Photo)=>/\.(png|webp)$/i.test(photo.uri);

export function FlattenCopy({photo,save,busy,setBusy}:{busy:boolean;setBusy:(busy:boolean)=>void;photo:Photo;save:(uri:string)=>Promise<void>}){
 const t=useTranslation();
 const lock=useRef(false);
 async function flatten(){
  if(lock.current)return;
  lock.current=true;
  setBusy(true);
  try{
   const uri=await renderFile(photo,photo.edit,{...defaults,format:keepsAlpha(photo)?'PNG':'JPEG',size:'Original',signature:false});
   try{await save(uri);}finally{new File(uri).delete();}
  }catch(error){reportError('flatten',error);showDialog(t('No se pudo guardar la copia.'));}
  finally{lock.current=false;setBusy(false);}
 }
 return <Row icon={Users} title={busy?t('Guardando…'):t('Crear copia con ajustes')}
  subtitle={t('Integra los ajustes y abre la copia en Maquillaje.')} onPress={()=>void flatten()}/>;
}
