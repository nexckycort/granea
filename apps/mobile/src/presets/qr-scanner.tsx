import React,{useEffect,useMemo,useRef,useState} from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import {Camera,useCameraDevice,useCameraPermission,useFrameOutput,type Frame} from 'react-native-vision-camera';
import {createSynchronizable,scheduleOnRN} from 'react-native-worklets';
import {Button,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {useLatest} from '../lib/use-latest';
import {C} from '../theme/theme';
import {centerLuma,readQr} from './qr-image';

/** Leaves the JS thread free between attempts, since decoding runs on it. */
const restBetweenFrames=200;
const ignoreDropped=()=>{};

export function QrScanner({onCode}:{onCode:(code:string)=>void}){
 const t=useTranslation();
 const device=useCameraDevice('back');
 const permission=useCameraPermission();
 if(!permission.hasPermission)return <Button onPress={()=>void permission.requestPermission().then(granted=>{
  if(!granted)showDialog(t('Cámara'),t('Permite el acceso a la cámara en los ajustes del dispositivo.'));
 })}>{t('Permitir acceso a la cámara')}</Button>;
 if(!device)return <Txt>{t('Cámara no disponible en este dispositivo.')}</Txt>;
 return <Viewfinder device={device} onCode={onCode}/>;
}

function Viewfinder({device,onCode}:{device:NonNullable<ReturnType<typeof useCameraDevice>>;onCode:(code:string)=>void}){
 const t=useTranslation();
 const [failed,setFailed]=useState(false);
 const [foreground,setForeground]=useState(AppState.currentState==='active');
 const latest=useLatest(onCode);
 useEffect(()=>{
  const subscription=AppState.addEventListener('change',state=>setForeground(state==='active'));
  return()=>subscription.remove();
 },[]);

 const [busy]=useState(()=>createSynchronizable(false));
 const active=useRef(false);
 useEffect(()=>{
  active.current=true;
  return()=>{active.current=false;};
 },[]);
 const onFrame=useMemo(()=>{
  const decode=(luma:ArrayBuffer,side:number)=>{
   if(!active.current)return;
   const code=readQr({data:new Uint8Array(luma),width:side,height:side},'I420',80);
   if(code)latest.current(code);
   setTimeout(()=>busy.setBlocking(false),restBetweenFrames);
  };
  return (frame:Frame)=>{
   'worklet';
   try{
    if(busy.getBlocking())return;
    const planes=frame.getPlanes();
    try{
     const plane=planes[0];
     if(!plane)return;
     const {data,side}=centerLuma(plane.getPixelBuffer(),plane.bytesPerRow,plane.width,plane.height);
     busy.setBlocking(true);
     scheduleOnRN(decode,data,side);
    }finally{for(const plane of planes)plane.dispose();}
   }finally{frame.dispose();}
  };
 },[busy,latest]);
 const output=useFrameOutput({pixelFormat:'yuv',onFrame,onFrameDropped:ignoreDropped});
 const outputs=useMemo(()=>[output],[output]);

 if(failed)return <View style={styles.message}><Txt>{t('No se pudo iniciar la cámara.')}</Txt><Button secondary onPress={()=>setFailed(false)}>{t('Reintentar cámara')}</Button></View>;
 return <View style={styles.finder}>
  <Camera device={device} isActive={foreground} outputs={outputs} style={StyleSheet.absoluteFill} resizeMode="cover" implementationMode="compatible"
   enableNativeTapToFocusGesture={device.supportsFocusMetering} onError={()=>setFailed(true)}/>
  <View pointerEvents="none" style={styles.guide}/>
 </View>;
}

const styles=StyleSheet.create({
 finder:{aspectRatio:1,borderRadius:14,overflow:'hidden',backgroundColor:C.black},
 guide:{position:'absolute',top:'8%',left:'8%',right:'8%',bottom:'8%',borderWidth:2,borderColor:C.amber,borderRadius:16},
 message:{gap:8},
});
