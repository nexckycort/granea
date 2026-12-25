import {useEffect,useRef} from 'react';
import {AppState} from 'react-native';
import {saveCameraPreferences} from '../library/storage';
import type {CameraPreferences} from './analog-camera';

/** Stores the camera preferences as they change, once they have been loaded. */
export function useSavePreferences(prefs:CameraPreferences,ready:boolean){
 const unsaved=useRef<CameraPreferences|null>(null);
 const counted=useRef<number>(undefined);
 useEffect(()=>{
  if(!ready)return;
  unsaved.current=prefs;
  const save=()=>{unsaved.current=null;saveCameraPreferences(prefs).catch(()=>{});};
  const used=prefs.roll?.used;
  // The photo is already on disk. If the app closed before the counter was stored, the roll would take one too many.
  if(used!==counted.current){
   counted.current=used;
   save();
   return;
  }
  // Slider drags change preferences on every tick, so storage writes wait for the value to settle.
  const timer=setTimeout(save,500);
  return()=>clearTimeout(timer);
 },[prefs,ready]);
 // Leaving the screen or the app writes the last change immediately, or the roll could forget photos it already holds.
 useEffect(()=>{
  const save=()=>{
   const value=unsaved.current;
   unsaved.current=null;
   if(value)saveCameraPreferences(value).catch(()=>{});
  };
  const subscription=AppState.addEventListener('change',state=>{if(state!=='active')save();});
  return ()=>{subscription.remove();save();};
 },[]);
}
