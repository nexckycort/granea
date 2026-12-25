import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import { AppState, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import {haptic} from '../components/ui/haptics';
import {useIsFocused} from 'expo-router';
import {File} from 'expo-file-system';
import {CameraPermission} from '../camera/camera-permission';
import {useVolumeShutter} from '../camera/use-volume-shutter';
import {Camera,useCameraDevice,useCameraPermission,usePhotoOutput} from 'react-native-vision-camera';
import {Button,Header,Segments,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {aperture,slots,type Picture,type Project} from './layout';
import {jpeg} from './save';
import {delays,takeStrip,type BoothPlan,type Delay} from './sequence';
import {reportError} from '../lib/report-error';

export function Booth({project,plan,close,finish}:{project:Project;plan:BoothPlan;close:()=>void;finish:(photos:Picture[])=>void}){
 const t=useTranslation();
 const [delay,setDelay]=useState<Delay>(3);
 const [front,setFront]=useState(true);
 const selfie=useCameraDevice('front');
 const rear=useCameraDevice('back');
 const device=front?selfie??rear:rear??selfie;
 const permission=useCameraPermission();
 const output=usePhotoOutput({containerFormat:'jpeg',quality:1});
 const outputs=useMemo(()=>[output],[output]);
 const [ready,setReady]=useState(false);
 const [progress,setProgress]=useState<{shot:number;seconds:number}>();
 const generation=useRef(0);
 const running=useRef(false);
 const live=useRef(false);
 const focused=useIsFocused();
 const [active,setActive]=useState(AppState.currentState==='active');
 const position=project.format==='Post'?plan.index:plan.index%4;
 const box=aperture(slots(project,0)[position]);
 useLayoutEffect(()=>{
  const listener=AppState.addEventListener('change',state=>{
   setActive(state==='active');
   if(state!=='active'){generation.current++;setReady(false);setProgress(undefined);}
  });
  return ()=>{generation.current++;listener.remove();};
 },[focused]);
 async function start(){
  if(running.current||!ready||!active||!focused)return;
  running.current=true;
  const token=++generation.current;
  try{
   await takeStrip({
    shots:plan.shots,delay,
    active:()=>generation.current===token,
    tick:(shot,seconds)=>setProgress({shot,seconds}),
    wait:()=>new Promise(resolve=>setTimeout(resolve,1000)),
    capture:async track=>{
     const photo=await output.capturePhotoToFile({flashMode:'off'},{});
     const uri='file://'+photo.filePath;
     track(uri);
     const rotated=photo.orientation==='left'||photo.orientation==='right';
     const sourceWidth=rotated?photo.height:photo.width;
     const sourceHeight=rotated?photo.width:photo.height;
     const preview=await jpeg(uri,960,sourceWidth,sourceHeight);
     track(preview.uri);
     return {uri,preview:preview.uri,sourceWidth,sourceHeight,zoom:1,horizontal:0,vertical:0};
    },
    discard:uri=>{try{new File(uri).delete();}catch{}},
    finish,
   });
  }catch(error){
   if(token===generation.current)reportError('booth',error);
   if(token===generation.current)showDialog(t('No se pudo capturar la foto'));
  }finally{
   running.current=false;
   if(token===generation.current)setProgress(undefined);
  }
 }
 useVolumeShutter(active&&focused&&permission.hasPermission&&!!device,()=>{if(!ready||progress)return;haptic('tap');void start();});
 return <View style={s.screen}>
  <Header title={t('Fotomatón')} back={close}/>
  <ScrollView contentContainerStyle={styles.body}>
   {!permission.hasPermission?<CameraPermission reason={t('Granea usa la cámara para tomar fotos, que se guardan en este dispositivo.')} request={permission.requestPermission}/>:!device?<Txt>{t('Cámara no disponible en este dispositivo.')}</Txt>:<>
    <View style={{aspectRatio:box.width/box.height,width:'100%',backgroundColor:C.black}}>
     <Camera device={device} outputs={outputs} isActive={active&&focused} style={StyleSheet.absoluteFill}
      // iOS swaps the camera of a running session without stopping it, so no start event follows.
      onConfigured={()=>{if(Platform.OS==='ios'&&live.current)setReady(true);}}
      onStarted={()=>{live.current=true;setReady(true);}} onStopped={()=>{live.current=false;generation.current++;setReady(false);setProgress(undefined);}}
      onError={()=>{live.current=false;generation.current++;setReady(false);setProgress(undefined);showDialog(t('No se pudo capturar la foto'));}}/>
    </View>
    <Txt color={C.amber} size={22}>{progress?t('{current} de {total}',{current:progress.shot,total:plan.shots}):plan.shots===1?t('Repetir foto {count}',{count:position+1}):t('Tomar cuatro fotos')}</Txt>
    {progress?<Txt size={42}>{progress.seconds||'●'}</Txt>:<>
     <View style={{width:'100%',gap:6}}>
      <Txt color={C.muted}>{t('Tiempo por toma')}</Txt>
      <Segments items={delays.map(n=>n+' s')} value={delay+' s'} onChange={label=>setDelay(delays.find(n=>n+' s'===label)??3)}/>
     </View>
     <Button disabled={!ready} onPress={()=>void start()}>{plan.shots===1?t('Repetir toma'):t('Iniciar serie')}</Button>
     {selfie&&rear?<Button secondary onPress={()=>{setReady(false);setFront(!front);}}>{t('Cambiar cámara')}</Button>:null}
    </>}
    <Button secondary onPress={close}>{t('Cancelar')}</Button>
   </>}
  </ScrollView>
 </View>;
}

const styles=StyleSheet.create({body:{padding:16,gap:16,alignItems:'center'}});
