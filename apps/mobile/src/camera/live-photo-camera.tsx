import React,{useMemo,useState} from 'react';
import {Image,ScrollView,StyleSheet,View,useWindowDimensions} from 'react-native';
import {Camera,CameraOff} from 'lucide-react-native';
import {Camera as NativeCamera} from 'react-native-vision-camera';
import {SkiaCamera} from 'react-native-vision-camera-skia';
import {EmptyState} from '../components/ui/empty-state';
import {haptic} from '../components/ui/haptics';
import {Press} from '../components/ui/press';
import {Button,Txt} from '../components/ui/ui';
import {freshEdit} from '../editor/model';
import {filmShare} from '../frames/film-geometry';
import {useTranslation} from '../i18n/language-provider';
import {openSettings} from '../lib/permissions';
import {SignatureGuide} from '../signature/signature-ui';
import {C} from '../theme/theme';
import {AdjustBar,LightKinds,ValuePill} from './adjust-bar';
import {cameraEdit,cameras,filmGrain,type CameraId,type CameraLook,type CameraPreferences} from './analog-camera';
import {CameraPermission} from './camera-permission';
import {formatRatio,isScreenFormat} from './capture-format';
import type {Gear} from './film';
import {finders} from './finder';
import {pacedFrames} from './paced-frames';
import {FinderGuide} from './finder-guide';
import {FlashButton,SwitchButton,ZoomSteps} from './finder-tools';
import {Guides} from './gear';
import {createLiveFrameRenderer} from './live-camera-renderer';
import {jump,menu,nextTimer,visibleLight,type OpenControl} from './look-controls';
import type {LookPatch} from './look-draft';
import {flashKind} from './screen-flash';
import {SessionControls,exposureBias,type QuickShutter} from './session-controls';
import {ThumbDial} from './thumb-dial';
import {useCameraSession,type CameraSession} from './use-camera-session';
import {useLookDraft} from './use-look-draft';
import {useShutter,type Capture} from './use-shutter';
import {useVolumeShutter} from './use-volume-shutter';
import {steadyRate} from './viewfinder-rate';
import {ShutterBlink,ViewfinderTouch,type FormatChoice} from './viewfinder-touch';

const nativePreview={width:640,height:480};
const longestZoom=8;

type Props={
 look:CameraLook;timer:number;count?:number;gear?:Gear;finderId?:CameraId;onCapture:Capture;
 /** Called when the shutter is pressed, before the countdown. */
 onShoot?:()=>void;
 /** `onCapture` works without this screen, so photos already taken reach it whatever happens. */
 durable?:boolean;
 /** Offers the quick shutter on the cameras that have it. */
 quick?:QuickShutter;
 alignment?:{uri:string;aspect:number};
 deck?:React.ReactNode;leading?:React.ReactNode;trailing?:React.ReactNode;
 renderSettings?:(controls:React.ReactNode)=>React.ReactNode;
 /** Adds the row of adjustments next to the shutter. */
 onAdjust?:(patch:LookPatch&Partial<Pick<CameraPreferences,'timer'>>)=>void;
 formats?:FormatChoice;
 /** Hides the tools over the photo and the row of adjustments. */
 minimal?:boolean;
 /** Height covered by the header when the photo reaches behind it. */
 top?:number;
};

/** Rebuilds the live filter only when something it draws changes. Lights and frames are placed on the framed photo. */
function useLiveFilter({profile,crop,film,push,halation,flashTone,fish,seed,exposure,temperature,grain,light:chosen}:CameraLook,neutral:boolean,{rate,mode,slowDown}:CameraSession){
 const light=visibleLight(chosen);
 const draw=useMemo(()=>createLiveFrameRenderer(neutral?freshEdit():cameraEdit({
  profile,crop,film,push,halation,flashTone,fish,seed,exposure,temperature,...(grain===undefined?{}:{grain}),...(light?{light}:{}),
 })),[neutral,profile,crop,film,push,halation,flashTone,fish,seed,exposure,temperature,grain,light]);
 return useMemo(()=>rate>steadyRate?pacedFrames(draw,mode,slowDown):draw,[draw,rate,mode,slowDown]);
}

export function LivePhotoCamera({gear,count=1,look:stored,finderId,timer,onCapture,onShoot,durable,quick,alignment,deck,leading,trailing,renderSettings,onAdjust,formats,minimal=false,top=0}:Props){
 const t=useTranslation();
 const [zoomMenu,setZoomMenu]=useState(false);
 const [flash,setFlash]=useState(false);
 const session=useCameraSession({fast:quick?.on,flash});
 const {device,permission,started,foreground,adjusting,iso,zoom,setZoom}=session;
 const [compatibility,setCompatibility]=useState(false);
 const [showGuide,setShowGuide]=useState(true);
 const [control,setControl]=useState<OpenControl>(menu);
 const {look,adjust,flush}=useLookDraft(stored,onAdjust);
 const {phase,busy,blink,capture}=useShutter({session,timer,count,flash,durable,onShoot,prepare:flush,onCapture});
 const ready=started&&foreground&&!busy&&!adjusting;
 // The buttons stay with the camera while it is busy, so an extra press does not change the volume.
 useVolumeShutter(foreground&&permission.hasPermission&&!!device&&!session.failed,()=>{if(!ready)return;haptic('tap');void capture();});
 const onFrame=useLiveFilter(look,!!alignment,session);
 const profile=cameras.find(camera=>camera.id===look.profile)??cameras[0];
 const shutter=alignment?{accent:C.paper,radius:30}:finders[profile.id];
 const {width:screenWidth}=useWindowDimensions();
 const [slot,setSlot]=useState({width:0,height:0});
 const format=look.crop??profile.crop;
 const full=!!deck&&isScreenFormat(format);
 const aspect=alignment?.aspect??formatRatio(format);
 // Measure after the header, pending rolls, film wheel and shutter take their space.
 const previewWidth=deck?Math.min(slot.width,slot.height*aspect):Math.min(screenWidth,380*aspect);
 const open=onAdjust&&!minimal?control:menu;
 function place(patch:LookPatch){adjust(patch);flush();setControl(jump);}

 const dials=!!deck&&!minimal&&!!gear&&!!device&&permission.hasPermission&&!session.failed;
 const minimum=session.controller?.minZoom??device?.minZoom??1;
 const maximum=session.controller?.maxZoom??device?.maxZoom??1;
 const zoomed=(value:number)=>Math.max(minimum,Math.min(maximum,value));
 const zoomDial=dials&&!compatibility&&maximum>minimum;
 const evDial=dials&&iso===undefined&&device.supportsExposureBias&&device.maxExposureBias>device.minExposureBias;
 const shutterRow=<View style={styles.shutterRow}>
  <View style={styles.side} pointerEvents={busy?'none':'auto'}>
   {evDial?<ThumbDial label={t('Exposición de cámara')} unit="EV" min={device.minExposureBias} max={device.maxExposureBias}
    value={exposureBias(session)} change={session.setEv} tap={()=>session.setEv(0)} hint={t('Desliza para ajustar. Toca para restablecer.')}/>:leading}
  </View>
  <Press accessibilityRole="button" accessibilityLabel={t('Capturar foto')} disabled={!ready} onPress={()=>void capture()}
   haptic="tap" scale={.9} faded={started&&foreground?1:.5} style={{padding:4,borderWidth:2,borderRadius:shutter.radius+6,borderColor:shutter.accent}}>
   <View style={{height:60,width:60,borderRadius:shutter.radius,justifyContent:'center',alignItems:'center',backgroundColor:busy?C.paper:shutter.accent}}>
    {phase.kind==='countdown'?<Txt color={C.black}>{phase.seconds} s</Txt>:phase.kind==='shooting'&&count>1?<Txt color={C.black}>{phase.index}/{count}</Txt>:null}
   </View>
  </Press>
  <View style={[styles.side,{alignItems:'flex-end'}]} pointerEvents={busy?'none':'auto'}>
   {zoomDial?<ThumbDial label={t('Ampliación')} unit="×" min={minimum} max={Math.min(maximum,longestZoom)} value={zoomed(zoom??1)}
    change={setZoom} tap={()=>setZoomMenu(value=>!value)} hint={t('Desliza para ajustar. Toca para elegir un aumento.')}/>:trailing}
  </View>
 </View>;
 const header=deck?<ScrollView style={[styles.deck,{top}]} keyboardShouldPersistTaps="handled" contentContainerStyle={{width:'100%'}} bounces={false} pointerEvents={busy?'none':'auto'}>{deck}</ScrollView>:null;
 const panel=(strip:React.ReactNode)=><View pointerEvents="box-none" style={[styles.panel,full?styles.scrim:null]}>
  {strip}
  <View style={styles.adjustments} pointerEvents={busy?'none':'auto'}>
  {evDial?leading:null}
  <View style={{flex:1,alignItems:'center'}}>
  {onAdjust&&!minimal?<AdjustBar open={open} setOpen={setControl} look={look} grain={filmGrain(look)} timer={timer} cycleTimer={()=>onAdjust({timer:nextTimer(timer)})}
   adjust={adjust} place={place} locked={busy}/>:null}
  </View>
  {zoomDial?trailing:null}
  </View>
  {shutterRow}
 </View>;
 // Without an image the notice takes the place of the viewfinder and everything else stays where it will be.
 const unavailable=(notice:React.ReactNode)=><View style={styles.unavailable}>{header}{notice}{deck?panel(null):null}{renderSettings?.(null)}</View>;
 if(!permission.hasPermission)return unavailable(permission.canRequestPermission
  ?<EmptyState icon={Camera} title={t('Tu cámara de película')}>
   <CameraPermission reason={t('Granea usa la cámara para tomar fotos, que se guardan en este dispositivo.')} request={permission.requestPermission}/>
  </EmptyState>
  :<EmptyState icon={CameraOff} title={t('La cámara está desactivada')} text={t('Activa el permiso de cámara de Granea en los ajustes del dispositivo y vuelve aquí.')}>
   <Button onPress={openSettings}>{t('Abrir ajustes')}</Button>
  </EmptyState>);
 if(!device)return unavailable(<EmptyState icon={CameraOff} title={t('Sin cámara')} text={t('Cámara no disponible en este dispositivo.')}/>);
 if(session.failed)return unavailable(<EmptyState icon={CameraOff} title={t('No se pudo iniciar la cámara.')} text={t('Cierra otras apps que la estén usando e inténtalo de nuevo.')}>
  <Button onPress={session.retry}>{t('Reintentar cámara')}</Button>
 </EmptyState>);

 // CameraX rejects even neutral zoom and EV requests before the session starts.
 const interactive=foreground&&started;
 const bias=interactive&&session.ev!==undefined&&device.supportsExposureBias&&iso===undefined?exposureBias(session):undefined;
 const ruler=open.kind==='ruler'?open.control:undefined;
 const floating=ruler==='light'?<LightKinds look={look} place={place}/>
  :gear&&!compatibility&&!minimal&&(!deck||zoomMenu)?<ZoomSteps value={zoom??1} min={minimum} max={maximum} change={setZoom}/>:null;
 const strip=floating?<View style={[styles.strip,full?null:styles.floating]} pointerEvents={busy?'none':'auto'}>{floating}</View>:null;
 const controls=<SessionControls session={session} busy={busy} manual={!alignment} compatibility={compatibility} quick={quick}
  switchCompatibility={()=>{session.stop();setCompatibility(value=>!value);}}/>;
 const shared={exposure:bias,device,isActive:foreground,outputs:session.outputs,constraints:session.constraints,style:StyleSheet.absoluteFill};
 return <View style={[{gap:6,alignItems:'center'},deck?styles.camera:{flexShrink:1}]}>
  {header}
  <View style={deck?full?styles.full:[styles.slot,{marginTop:gear?.roll?68:50}]:undefined} onLayout={deck?({nativeEvent:{layout:{width,height}}})=>setSlot({width,height}):undefined}>
   {previewWidth>0&&(
  <View style={{width:previewWidth,aspectRatio:aspect,overflow:'hidden',backgroundColor:'#111'}}>
   {compatibility?<NativeCamera key={session.mode} {...shared} {...session.native} enableNativeZoomGesture enableNativeTapToFocusGesture={device.supportsFocusMetering}/>
   :<SkiaCamera key={session.mode} {...shared} {...session.skia} zoom={gear&&interactive&&zoom!==undefined?zoomed(zoom):undefined} ref={session.camera} targetResolution={nativePreview} onFrame={onFrame}/>}
   {!compatibility&&started&&!busy&&!adjusting?<ViewfinderTouch formats={formats}
    focus={iso===undefined&&device.supportsFocusMetering?point=>{session.camera.current?.focusTo(point).catch(()=>{});}:undefined}
    zoom={gear?{value:zoomed(zoom??1),range:{min:minimum,max:Math.min(maximum,longestZoom)},change:setZoom}:undefined}/>:null}
   {alignment&&showGuide&&<View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Image source={{uri:alignment.uri}} resizeMode="cover" style={[StyleSheet.absoluteFill,{opacity:.4}]}/>
   </View>}
   {gear&&foreground&&<Guides grid={gear.grid} level={gear.level}/>}
   <ShutterBlink ref={blink}/>
   {!ruler&&finderId&&!alignment?<FinderGuide id={finderId}/>:null}
   {look.signature?<SignatureGuide width={previewWidth} height={previewWidth/aspect} share={alignment?1:filmShare(cameraEdit(look).layers)}/>:null}
  </View>)}
   {/* The tools span the screen, because a narrow photo has no room for them. */}
   {previewWidth>0&&<View pointerEvents="box-none" style={deck?[styles.tools,{height:previewWidth/aspect}]:StyleSheet.absoluteFill}>
    {full?null:strip}
    {/* The value takes the place of the camera code. */}
    {ruler?<View pointerEvents="none" style={[styles.value,full?{top:top+64}:null]}><ValuePill control={ruler} look={look}/></View>:null}
    <View pointerEvents="box-none" style={[styles.overlay,{top:full?top+(gear?.roll?76:58):8}]}>
     {/* A flash that is on stays in sight, or the next photo would surprise. */}
     {flashKind(device)&&(!minimal||flash)?<FlashButton on={flash} toggle={()=>setFlash(value=>!value)} disabled={busy}/>:<View/>}
     {session.other&&!minimal?<SwitchButton disabled={busy||adjusting} onPress={()=>{setFlash(false);session.switchCamera();}}/>:null}
    </View>
   </View>}
  </View>
  {panel(full?strip:null)}
  {renderSettings?renderSettings(controls):controls}
  {alignment&&<Button secondary onPress={()=>setShowGuide(value=>!value)}>{t(showGuide?'Ocultar guía de alineación':'Mostrar guía de alineación')}</Button>}
 </View>;
}

const styles=StyleSheet.create({
 camera:{flex:1,justifyContent:'flex-end'},
 unavailable:{flex:1,gap:6,alignItems:'center'},
 slot:{flex:1,width:'100%',alignItems:'center',justifyContent:'center'},
 full:{position:'absolute',inset:0,alignItems:'center',justifyContent:'center'},
 panel:{width:'100%',maxHeight:'68%',gap:6,alignItems:'center'},
 scrim:{backgroundColor:'#0008',paddingVertical:8},
 deck:{position:'absolute',width:'100%',maxHeight:'60%',zIndex:2},
 adjustments:{flexDirection:'row',width:'96%',alignItems:'center'},
 shutterRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',width:'92%'},
 tools:{position:'absolute',left:0,right:0},
 // Without a height, the scroll view inside grows over the shutter.
 strip:{height:48,maxWidth:'94%',backgroundColor:'#111c',paddingHorizontal:12,borderRadius:20},
 floating:{position:'absolute',bottom:6,alignSelf:'center'},
 value:{position:'absolute',top:14,left:52,right:52,alignItems:'center'},
 overlay:{position:'absolute',left:8,right:8,flexDirection:'row',justifyContent:'space-between'},
 side:{width:88,alignItems:'flex-start'},
});
