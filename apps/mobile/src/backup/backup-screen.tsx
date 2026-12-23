import {Stack,router} from 'expo-router';
import {Archive,FolderOpen,TriangleAlert} from 'lucide-react-native';
import {useEffect,type ReactNode} from 'react';
import {BackHandler,ScrollView,StyleSheet,View} from 'react-native';
import {showDialog} from '../components/ui/dialog';
import {ProgressBar} from '../components/ui/progress';
import {Button,Group,Header,Row,Txt,s} from '../components/ui/ui';
import {useLanguage,useTranslation} from '../i18n/language-provider';
import {useLatest} from '../lib/use-latest';
import {C} from '../theme/theme';
import {canCancel,type BackupState,type Step} from './backup-state';
import {formatBytes} from './errors';
import type {Manifest} from './manifest';
import type {Mode} from './plan';
import {useBackup} from './use-backup';

export function BackupScreen(){
 const t=useTranslation();
 const {state,last,create,choose,restore,back}=useBackup();
 const goBack=()=>{if(!back())router.back();};
 const latestBack=useLatest(back);
 useEffect(()=>{
  const listener=BackHandler.addEventListener('hardwareBackPress',()=>latestBack.current());
  return()=>listener.remove();
 },[latestBack]);
 return <View style={s.screen}>
  <Stack.Screen options={{gestureEnabled:state.kind==='idle'}}/>
  <Header title={t('Copia de seguridad')} back={goBack}/>
  <ScrollView contentContainerStyle={styles.page}>
   {state.kind==='idle'&&<Start last={last} create={create} choose={choose}/>}
   {state.kind==='running'&&<Running state={state} cancel={back}/>}
   {state.kind==='found'&&<Found manifest={state.manifest} restore={restore} cancel={back}/>}
  </ScrollView>
 </View>;
}

const Note=({children}:{children:ReactNode})=><Txt size={13} color={C.muted} style={styles.note}>{children}</Txt>;

/** The value goes under its name, so both stay readable with large text on a narrow screen. */
const Detail=({name,value,divider}:{name:string;value:string;divider?:boolean})=><Row title={name} subtitle={value} divider={divider}/>;

function useDate(){
 const language=useLanguage();
 return (time:number)=>new Date(time).toLocaleString(language,{dateStyle:'long',timeStyle:'short'});
}

function Start({last,create,choose}:{last:number|null;create:()=>void;choose:()=>void}){
 const t=useTranslation(),date=useDate();
 return <>
  <Txt>{t('Guarda en un solo archivo tus fotos originales, ediciones, álbumes, presets, proyectos y preferencias. Granea no lo sube a ninguna nube.')}</Txt>
  <Group><Detail name={t('Última copia')} value={last===null?t('Todavía no has creado ninguna en este dispositivo.'):date(last)} divider={false}/></Group>
  <Button icon={Archive} onPress={create}>{t('Crear copia de seguridad')}</Button>
  <Note>{t('Podrás elegir dónde guardarla. El archivo no está cifrado: quien lo tenga puede ver tus fotos.')}</Note>
  <Txt weight="600" style={styles.section}>{t('Restaurar copia')}</Txt>
  <Note>{t('Verás qué contiene la copia antes de cambiar nada.')}</Note>
  <Button secondary icon={FolderOpen} onPress={choose}>{t('Elegir archivo')}</Button>
 </>;
}

const steps:Record<Step,string>={
 preparing:'Preparando…',copying:'Copiando tus fotos…',extracting:'Leyendo y comprobando la copia…',
 comparing:'Comparando con tu biblioteca…',saving:'Guardando la biblioteca…',
};
function Running({state,cancel}:{state:Extract<BackupState,{kind:'running'}>;cancel:()=>void}){
 const t=useTranslation();
 const label=t(steps[state.step]);
 return <View style={styles.running}>
  <View accessibilityLiveRegion="polite"><Txt weight="600">{label}</Txt></View>
  <ProgressBar value={state.step==='saving'?1:state.fraction} label={label}/>
  <Note>{t('Mantén Granea abierta hasta que termine.')}</Note>
  <Button secondary disabled={!canCancel(state)} onPress={cancel}>{t('Cancelar')}</Button>
 </View>;
}

function Found({manifest,restore,cancel}:{manifest:Manifest;restore:(mode:Mode)=>void;cancel:()=>void}){
 const t=useTranslation(),language=useLanguage(),date=useDate();
 const replace=()=>showDialog(t('¿Reemplazar tu biblioteca?'),
  t('Se borrarán de Granea las fotos, ediciones, álbumes, presets y proyectos de este dispositivo que no estén en la copia. Esta acción no se puede deshacer.'),[
   {text:t('Cancelar'),style:'cancel'},
   {text:t('Reemplazar'),style:'destructive',onPress:()=>restore('replace')},
  ]);
 return <>
  <Group>
   <Detail name={t('Fecha de la copia')} value={date(manifest.created)}/>
   <Detail name={t('Versión de Granea')} value={manifest.app}/>
   <Detail name={t('Fotos')} value={String(manifest.photos)}/>
   <Detail name={t('Tamaño')} value={formatBytes(manifest.bytes,language)} divider={false}/>
  </Group>
  {manifest.missing>0&&<View style={styles.warning}><TriangleAlert size={18} color={C.amber}/><Txt size={13} color={C.sand} style={styles.fill}>{t('Al crear la copia faltaban archivos: {count}',{count:manifest.missing})}</Txt></View>}
  <Button onPress={()=>restore('merge')}>{t('Combinar con mi biblioteca')}</Button>
  <Note>{t('Añade lo que falta y conserva todo lo que ya tienes. Si una foto se editó por separado, se guardan las dos versiones.')}</Note>
  <Button secondary onPress={cancel}>{t('Cancelar')}</Button>
  <Group style={styles.section}><Row danger divider={false} title={t('Reemplazar mi biblioteca')} subtitle={t('Borra lo que tienes ahora y deja solo el contenido de la copia.')} onPress={replace}/></Group>
 </>;
}

const styles=StyleSheet.create({
 page:{padding:18,gap:15,paddingBottom:40},
 note:{lineHeight:19},
 section:{marginTop:18},
 running:{gap:16,paddingTop:12},
 warning:{flexDirection:'row',gap:10,alignItems:'center'},
 fill:{flex:1},
});
