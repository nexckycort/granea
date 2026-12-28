import {useIsFocused} from 'expo-router';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import {reportError} from '../lib/report-error';
import {type CameraRef,useCameraDevice,useCameraPermission,usePhotoOutput} from 'react-native-vision-camera';
import type {SkiaCameraRef} from 'react-native-vision-camera-skia';
import {showDialog} from '../components/ui/dialog';
import {useTranslation} from '../i18n/language-provider';
import {useLatest} from '../lib/use-latest';
import {isSlow,rememberSlow,steadyRate,viewfinderConstraints,viewfinderRate} from './viewfinder-rate';

export type CameraSession=ReturnType<typeof useCameraSession>;

/** The native camera: which one is open, whether it runs, and the zoom and exposure it was asked for. */
export function useCameraSession({fast=false,flash=false}:{/** Asks for the shortest wait after pressing the shutter. */fast?:boolean;flash?:boolean}={}){
 const t=useTranslation();
 const [facing,setFacing]=useState<'back'|'front'>('back');
 const nativeCamera=useRef<CameraRef>(null);
 const camera=useRef<SkiaCameraRef>(null);
 const [controller,setController]=useState<SkiaCameraRef['controller']>();
 const [isoState,setExposure]=useState<{iso?:number;phase:'ready'|'adjusting'}>({phase:'ready'});
 const {iso}=isoState;
 const setIso=(value?:number)=>setExposure({phase:'ready',iso:value});
 const [ev,setEv]=useState<number>();
 const [zoom,setZoom]=useState<number>();
 const [state,setState]=useState<'stopped'|'started'|'failed'>('stopped');
 const started=state==='started';
 const running=useRef(false);
 const setStarted=(ready:boolean)=>setState(previous=>previous==='failed'?previous:ready?'started':'stopped');
 const chosenZoom=useLatest(zoom);
 const focused=useIsFocused();
 const [appActive,setAppActive]=useState(AppState.currentState!=='background'&&AppState.currentState!=='inactive');
 const foreground=focused&&appActive;
 const active=useRef(false);
 const generation=useRef(0);
 const device=useCameraDevice(facing);
 const other=useCameraDevice(facing==='back'?'front':'back');
 const permission=useCameraPermission();
 // Both extras are dropped for as long as the screen is open once the camera has failed with them.
 const [plain,setPlain]=useState(false);
 const [slow,setSlow]=useState(isSlow);
 const best=useMemo(()=>viewfinderRate(device),[device]);
 const rate=plain||slow?steadyRate:best;
 // Zero shutter lag cannot use the flash, and cameras without it reject the request.
 const quick=fast&&!flash&&!plain&&!!device?.supportsSpeedQualityPrioritization;
 const photoOutput=usePhotoOutput({containerFormat:'jpeg',quality:1,qualityPrioritization:quick?'speed':'balanced'});
 const outputs=useMemo(()=>[photoOutput],[photoOutput]);
 const constraints=useMemo(()=>viewfinderConstraints(rate,photoOutput),[rate,photoOutput]);
 // The native view is created again for another mode, so the shutter waits until the new session reports its start.
 const mode=(quick?'speed':'balanced')+rate;
 const [shownMode,setShownMode]=useState(mode);
 if(mode!==shownMode){
  setShownMode(mode);
  setStarted(false);setController(undefined);setIso(undefined);
 }
 useEffect(()=>{running.current=false;},[mode]);
 /** Remembered until the app closes, so the viewfinder does not try again every time it opens. */
 const slowDown=useCallback(()=>{rememberSlow();setSlow(true);},[]);

 useEffect(()=>{
  active.current=true;
  const subscription=AppState.addEventListener('change',next=>{
   setAppActive(next==='active');
   // Only the camera says when it stops. CameraX stays open through a short pause and reports no new start.
   if(next!=='active')generation.current++;
  });
  return ()=>{active.current=false;generation.current++;subscription.remove();};
 },[]);
 // The new controller arrives in the same render as `started`.
 useEffect(()=>{if(started)setController(camera.current?.controller);},[started]);

 // CameraX cancels a previous exposure request when a drag supplies a newer one.
 // The declarative exposure prop forwards that cancellation to the session error handler.
 const bias=started&&foreground&&device?.supportsExposureBias&&iso===undefined&&ev!==undefined
  ?Math.max(device.minExposureBias,Math.min(device.maxExposureBias,Platform.OS==='android'?Math.round(ev):ev)):undefined;
 useEffect(()=>{
  if(bias===undefined)return;
  const target=camera.current?.controller??nativeCamera.current?.controller;
  if(!target)return;
  let current=true;
  target.setExposureBias(bias).catch((error:unknown)=>{
   if(current){reportError('camera-exposure',error);setEv(undefined);}
  });
  return ()=>{current=false;};
 },[bias,device,mode]);

 // Pinches and zoom steps can supersede a pending zoom. Keep those rejections out of onError.
 useEffect(()=>{
  const target=camera.current?.controller;
  if(!started||!foreground||zoom===undefined||!target)return;
  const value=Math.max(target.minZoom,Math.min(target.maxZoom,zoom));
  let current=true;
  target.setZoom(value).catch((error:unknown)=>{
   if(current)reportError('camera-zoom',error);
  });
  return ()=>{current=false;};
 },[started,foreground,zoom,device,mode]);

 // CameraX forgets the zoom when it stops and opens the camera at 1×. Moving to an ultra-wide lens during that
 // first frame is not always obeyed, so the stopped camera gets the zoom before it opens. CameraX keeps
 // the value for the first frame but answers that the camera is not active, so that rejection is expected.
 useEffect(()=>{
  if(foreground&&chosenZoom.current!==undefined)camera.current?.controller?.setZoom(chosenZoom.current).catch(()=>{});
 },[foreground,chosenZoom]);

 /** Goes back to the settings every camera accepts. Returns whether there was anything to give up. */
 function fallBack(){
  if(!quick&&rate===steadyRate)return false;
  setPlain(true);
  return true;
 }
 function fail(){
  generation.current++;
  if(fallBack())return;
  setState('failed');setZoom(undefined);setEv(undefined);
 }
 function changeIso(target:NonNullable<SkiaCameraRef['controller']>,next:number|undefined){
  const duration=Math.min(target.maxExposureDuration,Math.max(target.minExposureDuration,target.exposureDuration||1/125));
  const request={phase:'adjusting' as const,iso};
  // A failed or restarted session replaces the request, so its late answer must not change the new one.
  const settle=(value?:number)=>setExposure(current=>current===request?{phase:'ready',iso:value}:current);
  setExposure(request);
  const update=next===undefined?target.resetFocus():target.setExposureLocked(duration,next);
  void update.then(()=>settle(next),()=>{settle(iso);showDialog(t('No se pudo ajustar el ISO'));});
 }
 return {
  camera,nativeCamera,controller,device,other,permission,photoOutput,outputs,constraints,mode,rate,slowDown,fallBack,started,failed:state==='failed',
  foreground,iso,adjusting:isoState.phase==='adjusting',changeIso,ev,setEv,zoom,setZoom,
  /** Starts a shot. The answer turns false once the session is interrupted or the screen closes. */
  begin(){const token=++generation.current;return ()=>active.current&&generation.current===token;},
  mounted:()=>active.current,
  stop:()=>setStarted(false),
  retry:()=>setState('stopped'),
  switchCamera(){
   setStarted(false);setController(undefined);setZoom(undefined);setEv(undefined);setIso(undefined);
   setFacing(facing==='back'?'front':'back');
  },
  native:{onStarted:()=>setStarted(true),onStopped:()=>setStarted(false),onError:fail},
  skia:{
   // iOS swaps the camera of a running session without stopping it, so no start event follows.
   // Android reopens the camera and reports the start itself.
   onConfigured:()=>{if(Platform.OS==='ios'&&running.current)setStarted(true);},
   onStarted:()=>{running.current=true;setStarted(true);setController(camera.current?.controller);},
   onStopped:()=>{running.current=false;setStarted(false);setController(undefined);setIso(undefined);},
   onError:()=>{running.current=false;fail();setController(undefined);setIso(undefined);},
  },
 };
}
