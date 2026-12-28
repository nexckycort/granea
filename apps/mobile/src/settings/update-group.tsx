import * as Updates from 'expo-updates';
import {RefreshCw} from 'lucide-react-native';
import {useRef,useState} from 'react';
import {Group,Row} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {reportError} from '../lib/report-error';
import {checkForUpdates} from './update-check';

type Status='idle'|'checking'|'downloading'|'pending'|'current'|'failed';

export function UpdateGroup(){
 const t=useTranslation();
 const {isUpdatePending,isChecking,isDownloading}=Updates.useUpdates();
 const [status,setStatus]=useState<Status>('idle');
 const running=useRef(false);
 const pending=isUpdatePending||status==='pending';
 const downloading=isDownloading||status==='downloading';
 const busy=downloading||isChecking||status==='checking';
 async function check(){
  if(running.current)return;
  running.current=true;
  setStatus('checking');
  try{
   setStatus(await checkForUpdates(Updates,()=>setStatus('downloading')));
  }catch(error){
   reportError('settings.updates',error);
   setStatus('failed');
  }finally{
   running.current=false;
  }
 }
 const active=Updates.isEmbeddedLaunch?t('Versión de la tienda'):Updates.updateId;
 const message=status==='failed'?t('Revisa tu conexión y vuelve a intentarlo.'):status==='current'?t('Granea está al día.'):undefined;
 return <Group>
  <Row title={t('OTA activa')} subtitle={active??t('Sin identificador')}/>
  {!Updates.isEnabled?<Row title={t('Actualizaciones OTA desactivadas')} divider={false}/>:
   pending?<Row title={t('Actualización descargada')} subtitle={t('Cierra y vuelve a abrir Granea para aplicarla.')} divider={false}/>:
   <Row icon={RefreshCw} title={downloading?t('Descargando actualización…'):busy?t('Buscando actualizaciones…'):t('Buscar actualizaciones')}
    subtitle={busy?undefined:message} divider={false} onPress={busy?undefined:()=>{void check();}}/>}
 </Group>;
}
