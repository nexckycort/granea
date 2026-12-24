import {Guides} from './gear';
import type {Gear} from './film';
import {FinderGuide} from './finder-guide';
import {ShutterBlink,ViewfinderTouch,type Shutter} from './viewfinder-touch';
import {finders} from './finder';
import {SignatureGuide} from '../signature/signature-ui';
import {useIsFocused} from 'expo-router';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import { AppState, Image, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import { Press } from '../components/ui/press';
import {Camera,CameraOff,SwitchCamera,Zap,ZapOff} from 'lucide-react-native';
import {File} from 'expo-file-system';
import type {ImagePickerAsset} from 'expo-image-picker';
import {Camera as NativeCamera,useCameraDevice,useCameraPermission,usePhotoOutput} from 'react-native-vision-camera';
import {SkiaCamera,type SkiaCameraRef} from 'react-native-vision-camera-skia';
import {cameraEdit,cameras,type CameraId,type CameraLook} from './analog-camera';
import {freshEdit} from '../editor/model';
import {createLiveFrameRenderer} from './live-camera-renderer';
import {C} from '../theme/theme';
import {openSettings} from '../lib/permissions';
import {EmptyState} from '../components/ui/empty-state';
import {CameraPermission} from './camera-permission';
import {Button,Chips,Control,IconButton,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {reportError} from '../lib/report-error';

const android=Platform.OS==="android";
const nativePreview={width:640,height:480};
const constraints=[{fps:30}];

export function LivePhotoCamera({gear,count=1,look,finderId,timer,onCapture,alignment,deck,leading,trailing,renderSettings}:{renderSettings?:(controls:React.ReactNode)=>React.ReactNode;gear?:Gear;count?:number;finderId?:CameraId;deck?:React.ReactNode;leading?:React.ReactNode;trailing?:React.ReactNode;look:CameraLook;timer:number;alignment?:{uri:string;aspect:number};onCapture:(asset:ImagePickerAsset,remaining?:ImagePickerAsset[])=>Promise<void>}){
 const t=useTranslation();
 const [compatibility,setCompatibility]=useState(false);
 const [showGuide,setShowGuide]=useState(true);
 const [facing,setFacing]=useState<'back'|'front'>('back');
 const camera=useRef<SkiaCameraRef>(null);
 const [session,setSession]=useState<SkiaCameraRef['controller']>();
 const [isoState,setExposure]=useState<{iso?:number;phase:'ready'|'adjusting'}>({phase:'ready'});
 const {iso}=isoState;
 const adjusting=isoState.phase==='adjusting';
 const setIso=(iso?:number)=>setExposure({phase:'ready',iso});
 const [ev,setEv]=useState<number>();
 const [zoom,setZoom]=useState<number>();
 const [flash,setFlash]=useState(false);
 const [sessionState,setSessionState]=useState<'stopped'|'started'|'failed'>('stopped');
 const started=sessionState==='started';
 const error=sessionState==='failed';
 const running=useRef(false);
 const setStarted=(ready:boolean)=>setSessionState(previous=>previous==='failed'?previous:ready?'started':'stopped');
 const [capturePhase,setCapture]=useState<{kind:'idle'}|{kind:'countdown';seconds:number}|{kind:'shooting';index:number}>({kind:'idle'});
 const busy=capturePhase.kind!=='idle';
 const shot=capturePhase.kind==='shooting'?capturePhase.index:0;
 const remaining=capturePhase.kind==='countdown'?capturePhase.seconds:0;
 const capturing=useRef(false);
 const shutterRef=useRef<Shutter>(null);
 const focused=useIsFocused();
 const [appActive,setAppActive]=useState(AppState.currentState!=='background'&&AppState.currentState!=='inactive');
 const foreground=focused&&appActive;
 const active=useRef(false);
 const generation=useRef(0);
 const device=useCameraDevice(facing);
 const other=useCameraDevice(facing==='back'?'front':'back');
 const permission=useCameraPermission();
 const photoOutput=usePhotoOutput({containerFormat:'jpeg',quality:1});
 const outputs=useMemo(()=>[photoOutput],[photoOutput]);
 const onFrame=useMemo(()=>createLiveFrameRenderer(alignment?freshEdit():cameraEdit(look)),[look,alignment]);
 const profile=cameras.find(camera=>camera.id===look.profile)??cameras[0];
 const shutter=alignment?{accent:C.paper,radius:30}:finders[profile.id];
 const [ratioW,ratioH]=(look.crop??profile.crop).split(':').map(Number);
 const {width:screenWidth}=useWindowDimensions();
 const [slot,setSlot]=useState({width:0,height:0});
 const aspect=alignment?.aspect??ratioW/ratioH;
 // Measure after the header, pending rolls, film wheel and shutter take their space.
 const previewWidth=deck?Math.min(slot.width,slot.height*aspect):Math.min(screenWidth,380*aspect);

 useEffect(()=>{
  active.current=true;
  const subscription=AppState.addEventListener('change',state=>{
   setAppActive(state==='active');
   if(state!=='active'){generation.current++;setStarted(false);}
  });
  return ()=>{active.current=false;generation.current++;subscription.remove();};
 },[]);

 // iOS swaps the camera of a running session without stopping it, so no start event follows.
 // Android reopens the camera and reports the start itself.
 const configured=()=>{if(Platform.OS==='ios'&&running.current)setStarted(true);};
 // The new controller arrives in the same render as `started`.
 useEffect(()=>{if(started)setSession(camera.current?.controller);},[started]);

 async function capture(){
  if(!started||busy||capturing.current)return;
  if(!count){showDialog(t('No quedan suficientes fotos. Cambia el rollo o el modo de disparo.'));return;}
  capturing.current=true;
  const frames:ImagePickerAsset[]=[];
  const token=++generation.current;
  const valid=()=>active.current&&generation.current===token;
  try{
   for(let seconds=timer;seconds>0;seconds--){
    if(!valid())return;
    setCapture({kind:'countdown',seconds});
    await new Promise(resolve=>setTimeout(resolve,1000));
   }
   if(!valid())return;
   for(let i=0;i<count&&valid();i++){
    setCapture({kind:'shooting',index:i+1});
    const pending=photoOutput.capturePhotoToFile({flashMode:flash&&device?.hasFlash?'on':'off'},{});
    shutterRef.current?.blink();
    const photo=await pending;
    const uri='file://'+photo.filePath;
    const rotated=photo.orientation==="left"||photo.orientation==="right";
    frames.push({uri,width:rotated?photo.height:photo.width,height:rotated?photo.width:photo.height});
   }
   if(valid())await onCapture(frames[0],frames.slice(1));
  }catch(reason){
   reportError('capture',reason);
   if(valid())showDialog(t('No se pudo capturar la foto'),reason instanceof Error?reason.message:String(reason));
  }finally{
   capturing.current=false;
   for(const frame of frames){try{new File(frame.uri).delete();}catch{}}
   if(active.current)setCapture({kind:'idle'});
  }
 }

 const shutterRow=<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',width:'82%'}}>
  <View style={styles.side} pointerEvents={busy?'none':'auto'}>{leading}</View>
  <Press accessibilityRole="button" accessibilityLabel={t('Capturar foto')} disabled={!started||busy||adjusting||!foreground} onPress={()=>void capture()}
   haptic="tap" scale={.9} faded={started&&foreground?1:.5} style={{padding:4,borderWidth:2,borderRadius:shutter.radius+6,borderColor:shutter.accent}}>
   <View style={{height:60,width:60,borderRadius:shutter.radius,justifyContent:'center',alignItems:'center',backgroundColor:busy?C.paper:shutter.accent}}>
    {remaining>0?<Txt color={C.black}>{remaining} s</Txt>:shot>0&&count>1?<Txt color={C.black}>{shot}/{count}</Txt>:null}
   </View>
  </Press>
  <View style={[styles.side,{alignItems:'flex-end'}]} pointerEvents={busy?'none':'auto'}>{trailing}</View>
 </View>;
 // The catalogue opens from the deck, and React sends its touches through here. Without this, the first one only hid the keyboard.
 const deckArea=deck&&<ScrollView style={styles.deck} keyboardShouldPersistTaps="handled" contentContainerStyle={{width:'100%'}} bounces={false} pointerEvents={busy?'none':'auto'}>{deck}</ScrollView>;
 // Without an image the notice takes the place of the viewfinder and everything else stays where it will be.
 const unavailable=(notice:React.ReactNode)=><View style={styles.unavailable}>{notice}{deckArea}{deck?shutterRow:null}{renderSettings?.(null)}</View>;
 if(!permission.hasPermission)return unavailable(permission.canRequestPermission
  ?<EmptyState icon={Camera} title={t('Tu cámara de película')}>
   <CameraPermission reason={t('Granea usa la cámara para tomar fotos, que se guardan en este dispositivo.')} request={permission.requestPermission}/>
  </EmptyState>
  :<EmptyState icon={CameraOff} title={t('La cámara está desactivada')} text={t('Activa el permiso de cámara de Granea en los ajustes del dispositivo y vuelve aquí.')}>
   <Button onPress={openSettings}>{t('Abrir ajustes')}</Button>
  </EmptyState>);
 if(!device)return unavailable(<EmptyState icon={CameraOff} title={t('Sin cámara')} text={t('Cámara no disponible en este dispositivo.')}/>);
 if(error)return unavailable(<EmptyState icon={CameraOff} title={t('No se pudo iniciar la cámara.')} text={t('Cierra otras apps que la estén usando e inténtalo de nuevo.')}>
  <Button onPress={()=>{setSessionState('stopped');}}>{t('Reintentar cámara')}</Button>
 </EmptyState>);

 const manual=Platform.OS==='ios'&&device.supportsExposureLocking&&!alignment&&started;
 const controller=manual?session:undefined;
 const minimum=session?.minZoom??device.minZoom;
 const maximum=session?.maxZoom??device.maxZoom;
 const zoomSteps=[...new Set([minimum,1,1.5,2,3,5].filter(n=>n<=maximum&&n>=minimum))];
 const exposure=Math.max(device.minExposureBias,Math.min(device.maxExposureBias,ev??0));
 // CameraX rejects even neutral zoom and EV requests before the session starts.
 const interactive=foreground&&started;
 const bias=interactive&&ev!==undefined&&device.supportsExposureBias&&iso===undefined?exposure:undefined;
 const controls=<>
  {controller&&controller.maxISO>0?<View pointerEvents={busy||adjusting?'none':'auto'}>
   <Chips items={['ISO Auto',...[50,100,200,400,800,1600,3200].filter(n=>n>=controller.minISO&&n<=controller.maxISO).map(n=>'ISO '+n)]}
    value={iso===undefined?'ISO Auto':'ISO '+iso} onChange={label=>{
     const next=label==='ISO Auto'?undefined:Number(label.slice(4));
     const duration=Math.min(controller.maxExposureDuration,Math.max(controller.minExposureDuration,controller.exposureDuration||1/125));
     const request={phase:'adjusting' as const,iso};
     // A failed or restarted session replaces the request, so its late answer must not change the new one.
     const settle=(iso?:number)=>setExposure(value=>value===request?{phase:'ready',iso}:value);
     setExposure(request);
     const update=next===undefined?controller.resetFocus():controller.setExposureLocked(duration,next);
     void update.then(()=>settle(next),()=>{settle(iso);showDialog(t('No se pudo ajustar el ISO'));});
    }}/>
  </View>:null}
  {iso===undefined&&device.supportsExposureBias&&device.maxExposureBias>device.minExposureBias&&!alignment?<View style={{width:'88%'}} pointerEvents={busy?'none':'auto'}>
   <Control name={t('Exposición de cámara')} min={device.minExposureBias} max={device.maxExposureBias} step={0.1} value={exposure} format={v=>v.toFixed(1)+' EV'} onChange={setEv}/>
  </View>:null}
  {compatibility&&<Txt size={12}>{t('El perfil elegido se aplica después de capturar.')}</Txt>}
  {android&&<Button secondary disabled={busy} onPress={()=>{setStarted(false);setCompatibility(value=>!value);}}>
   {t(compatibility?'Activar filtros en vivo':'Usar visor sin filtro')}
  </Button>}
 </>;
 return <View style={[{gap:6,alignItems:'center'},deck?styles.camera:{flexShrink:1}]}>
  <View style={deck?styles.slot:undefined} onLayout={deck?({nativeEvent:{layout:{width,height}}})=>setSlot({width,height}):undefined}>
   {previewWidth>0&&(
  <View style={{width:previewWidth,aspectRatio:aspect,overflow:'hidden',backgroundColor:'#111'}}>
   {compatibility?<NativeCamera exposure={bias} enableNativeZoomGesture enableNativeTapToFocusGesture={device.supportsFocusMetering} device={device} isActive={foreground} outputs={outputs} constraints={constraints}
    style={StyleSheet.absoluteFill} onStarted={()=>setStarted(true)} onStopped={()=>setStarted(false)}
    onError={()=>{generation.current++;setSessionState('failed');setZoom(undefined);setEv(undefined);}}/>
   :<SkiaCamera zoom={gear&&interactive&&zoom!==undefined?Math.max(minimum,Math.min(maximum,zoom)):undefined} ref={camera} exposure={bias} device={device} isActive={foreground} outputs={outputs} constraints={constraints} targetResolution={nativePreview}
    style={StyleSheet.absoluteFill} onFrame={onFrame} onConfigured={configured} onStarted={()=>{running.current=true;setStarted(true);setSession(camera.current?.controller);}} onStopped={()=>{running.current=false;setStarted(false);setSession(undefined);setIso(undefined);}}
    onError={()=>{running.current=false;generation.current++;setSessionState('failed');setSession(undefined);setIso(undefined);setZoom(undefined);setEv(undefined);}}/>}
   {!compatibility&&started&&!busy&&!adjusting?<ViewfinderTouch
    focus={iso===undefined&&device.supportsFocusMetering?point=>{camera.current?.focusTo(point).catch(()=>{});}:undefined}
    zoom={gear?{value:Math.max(minimum,Math.min(maximum,zoom??1)),range:{min:minimum,max:Math.min(maximum,8)},change:setZoom}:undefined}/>:null}
   {alignment&&showGuide&&<View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Image source={{uri:alignment.uri}} resizeMode="cover" style={[StyleSheet.absoluteFill,{opacity:.4}]}/>
   </View>}
   {gear&&foreground&&<Guides grid={gear.grid} level={gear.level}/>}
   {gear&&!compatibility&&zoomSteps.length>1&&<View style={{position:'absolute',bottom:6,alignSelf:'center',backgroundColor:'#111c',paddingHorizontal:12,borderRadius:20}} pointerEvents={busy?'none':'auto'}>
    <Chips items={zoomSteps.map(n=>Number(n.toFixed(2))+'×')} value={Number((zoom??1).toFixed(2))+'×'} onChange={label=>setZoom(parseFloat(label))}/>
   </View>}
   <ShutterBlink ref={shutterRef}/>
   {finderId&&!alignment?<FinderGuide id={finderId}/>:null}
   {look.signature?<SignatureGuide width={previewWidth} height={previewWidth/aspect}/>:null}
   <View style={styles.overlay}>
    {device.hasFlash?<View style={styles.round}><IconButton icon={flash?Zap:ZapOff} label={t(flash?'Desactivar flash':'Activar flash')} disabled={busy} onPress={()=>setFlash(value=>!value)}/></View>:<View/>}
    {other?<View style={styles.round}><IconButton icon={SwitchCamera} label={t('Cambiar cámara')} disabled={busy||adjusting} onPress={()=>{setStarted(false);setSession(undefined);setZoom(undefined);setEv(undefined);setFlash(false);setIso(undefined);setFacing(facing==='back'?'front':'back');}}/></View>:null}
   </View>
  </View>)}
  </View>
  {deckArea}
  {shutterRow}
  {renderSettings?renderSettings(controls):controls}
  {alignment&&<Button secondary onPress={()=>setShowGuide(value=>!value)}>{t(showGuide?'Ocultar guía de alineación':'Mostrar guía de alineación')}</Button>}
 </View>;
}

const styles=StyleSheet.create({
 camera:{flex:1},
 unavailable:{flex:1,gap:6,alignItems:'center'},
 slot:{flex:1,width:'100%',alignItems:'center',justifyContent:'center'},
 deck:{flexGrow:0,maxHeight:'46%',width:'100%'},
 overlay:{position:'absolute',top:8,left:8,right:8,flexDirection:'row',justifyContent:'space-between'},
 round:{borderRadius:22,backgroundColor:'#0008'},
 side:{width:64,alignItems:'flex-start'},
});
