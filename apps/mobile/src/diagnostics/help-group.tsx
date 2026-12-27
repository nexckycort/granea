import {router} from 'expo-router';
import {useState} from 'react';
import {Bug,Lightbulb} from 'lucide-react-native';
import {Group,Row,ToggleRow,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {showDialog} from '../components/ui/dialog';
import {reportError} from '../lib/report-error';
import {C} from '../theme/theme';
import {nexo,setErrorReports} from './nexo';

/** Hidden in builds without a Nexo key, where nothing could be sent. */
export function HelpGroup(){
 const t=useTranslation();
 const [reports,setReports]=useState(nexo.isErrorReportingEnabled);
 if(!nexo.enabled)return null;
 function change(next:boolean){
  try{setErrorReports(next);}
  catch(error){
   reportError('error-report-choice',error);
   showDialog(t('No se pudo guardar la preferencia'),next?t('Los informes siguen desactivados.'):t('Los informes están desactivados por ahora. Al reiniciar podrían volver a activarse.'),[
    {text:t('Cancelar'),style:'cancel'},{text:t('Reintentar'),onPress:()=>change(next)},
   ]);
  }
  setReports(nexo.isErrorReportingEnabled());
 }
 return <>
  <Txt weight="600">{t('Ayuda y comentarios')}</Txt>
  <Group>
   <Row title={t('Pedir una función')} chevron icon={Lightbulb} onPress={()=>router.push({pathname:'/settings/feedback',params:{kind:'idea'}})}/>
   <Row title={t('Reportar un error')} chevron icon={Bug} onPress={()=>router.push({pathname:'/settings/feedback',params:{kind:'bug'}})}/>
   <ToggleRow divider={false} title={t('Enviar informes de errores')} value={reports} onChange={change}/>
  </Group>
  <Txt size={12} color={C.muted}>{t('Si algo falla, Granea envía el detalle técnico para poder corregirlo. Nunca incluye tus fotos.')}</Txt>
 </>;
}
