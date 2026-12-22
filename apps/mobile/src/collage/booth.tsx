import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Alert,AppState,ScrollView,StyleSheet,View} from 'react-native';
import {useIsFocused} from 'expo-router';
import {File} from 'expo-file-system';
import {Camera,useCameraDevice,useCameraPermission,usePhotoOutput} from 'react-native-vision-camera';
import {Button,Header,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {aperture,slots,type Picture,type Project} from './layout';
import {jpeg} from './save';
import {takeStrip} from './sequence';

export function Booth({project,close,finish}:{project:Project;close:()=>void;finish:(photos:Picture[])=>void}){
 const t=useTranslation();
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
 const focused=useIsFocused();
 const [active,setActive]=useState(AppState.currentState==='active');
 const box=aperture(slots(project,0)[0]);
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
  }catch{
   if(token===generation.current)Alert.alert(t('No se pudo capturar la foto'));
  }finally{
   running.current=false;
   if(token===generation.current)setProgress(undefined);
  }
 }
 return <View style={s.screen}>
  <Header title={t('Fotomatón')} back={close}/>
  <ScrollView contentContainerStyle={styles.body}>
   {!permission.hasPermission?<Button onPress={()=>void permission.requestPermission().then(ok=>{
    if(!ok)Alert.alert(t('Permite el acceso a la cámara en los ajustes del dispositivo.'));
   })}>{t('Permitir acceso a la cámara')}</Button>:!device?<Txt>{t('Cámara no disponible en este dispositivo.')}</Txt>:<>
    <View style={{aspectRatio:box.width/box.height,width:'100%',backgroundColor:C.black}}>
     <Camera device={device} outputs={outputs} isActive={active&&focused} style={StyleSheet.absoluteFill}
      onStarted={()=>setReady(true)} onStopped={()=>{generation.current++;setReady(false);setProgress(undefined);}}
      onError={()=>{generation.current++;setReady(false);setProgress(undefined);Alert.alert(t('No se pudo capturar la foto'));}}/>
    </View>
    <Txt color={C.amber} size={22}>{progress?t('{current} de {total}',{current:progress.shot,total:4}):t('Cuatro fotos con tres segundos para posar en cada una.')}</Txt>
    {progress?<Txt size={42}>{progress.seconds||'●'}</Txt>:<>
     <Button disabled={!ready} onPress={()=>void start()}>{t('Iniciar serie')}</Button>
     {selfie&&rear?<Button secondary onPress={()=>{setReady(false);setFront(!front);}}>{t('Cambiar cámara')}</Button>:null}
    </>}
    <Button secondary onPress={close}>{t('Cancelar')}</Button>
   </>}
  </ScrollView>
 </View>;
}

const styles=StyleSheet.create({body:{padding:16,gap:16,alignItems:'center'}});
