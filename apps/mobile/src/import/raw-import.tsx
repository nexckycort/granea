import * as DocumentPicker from 'expo-document-picker';
import {router} from 'expo-router';
import {Aperture} from 'lucide-react-native';
import {useEffect,useRef,useState} from 'react';
import { Platform, View } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import {Button,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {useCatalog} from '../library/catalog-provider';
import {C} from '../theme/theme';
import {rawModule} from '../raw/raw-module';
import {developRawFiles} from './develop-raw';
import {useImports} from './imports-provider';
import {reportError} from '../lib/report-error';

/** Picks RAW files, develops them on the device and continues with the regular import flow. */
export function RawImport(){
 const t=useTranslation();
 const {importBlocked}=useCatalog();
 const {setPending,setImportMenu}=useImports();
 const [progress,setProgress]=useState<{current:number;total:number}|null>(null);
 const [picking,setPicking]=useState(false);
 const task=useRef<AbortController|null>(null);
 // Leaving the screen cancels the rest, so finished work never navigates away from somewhere else.
 useEffect(()=>()=>task.current?.abort(),[]);

 async function run(){
  if(task.current||importBlocked())return;
  const module=rawModule();
  if(!module){showDialog(t('Importar RAW'),t('Esta versión de Granea no incluye el revelado RAW.'));return;}
  const controller=new AbortController();
  task.current=controller;
  setPicking(true);
  try{
   // Android has no MIME type for most RAW files, and narrower filters hide them.
   const picked=await DocumentPicker.getDocumentAsync({type:'*/*',multiple:true,copyToCacheDirectory:true});
   if(picked.canceled)return;
   const total=picked.assets.length;
   const {items,failures}=await developRawFiles(module,picked.assets,controller.signal,current=>setProgress({current,total}));
   if(controller.signal.aborted)return;
   if(failures.length)showDialog(t('No se pudieron revelar algunos RAW'),[
    ...failures.slice(0,5).map(({name,message})=>name+': '+t(message)),
    failures.length>5?t('Y {count} archivos más con errores.',{count:failures.length-5}):'',
   ].filter(Boolean).join('\n\n'));
   if(!items.length)return;
   setImportMenu(false);
   setPending(items);
   router.push('/import');
  }catch(error){
   if(!controller.signal.aborted)reportError('raw-import',error);
   if(!controller.signal.aborted)showDialog(t('Importar RAW'),t('No se pudo revelar el archivo RAW.'));
  }finally{
   task.current=null;
   setPicking(false);
   setProgress(null);
  }
 }

 return <View style={{gap:8}}>
  <Button secondary icon={Aperture} disabled={picking} onPress={()=>{void run();}}>{progress?t('Revelando {current} de {total}',progress):t('Importar RAW')}</Button>
  <Txt size={12} color={C.muted}>{Platform.OS==='ios'?t('DNG y los RAW de cámara que reconoce tu dispositivo. El archivo RAW no se modifica.'):t('DNG sin comprimir y Canon CR2 de sensor Bayer. El archivo RAW no se modifica.')} {t('Granea guarda una copia privada para volver a revelarlo.')}</Txt>
 </View>;
}
