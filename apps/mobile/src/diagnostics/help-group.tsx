import {router} from 'expo-router';
import {useState} from 'react';
import {Bug,Lightbulb} from 'lucide-react-native';
import {Group,Row,ToggleRow,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {nexo,setErrorReports} from './nexo';

/** Hidden in builds without a Nexo key, where nothing could be sent. */
export function HelpGroup(){
 const t=useTranslation();
 const [reports,setReports]=useState(nexo.isErrorReportingEnabled);
 if(!nexo.enabled)return null;
 return <>
  <Txt weight="600">{t('Ayuda y comentarios')}</Txt>
  <Group>
   <Row title={t('Pedir una función')} chevron icon={Lightbulb} onPress={()=>router.push({pathname:'/settings/feedback',params:{kind:'idea'}})}/>
   <Row title={t('Reportar un error')} chevron icon={Bug} onPress={()=>router.push({pathname:'/settings/feedback',params:{kind:'bug'}})}/>
   <ToggleRow divider={false} title={t('Enviar informes de errores')} value={reports} onChange={next=>{setReports(next);void setErrorReports(next);}}/>
  </Group>
  <Txt size={12} color={C.muted}>{t('Si algo falla, Granea envía el detalle técnico para poder corregirlo. Nunca incluye tus fotos.')}</Txt>
 </>;
}
