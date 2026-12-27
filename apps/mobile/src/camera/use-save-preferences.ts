import {useEffect,useRef} from 'react';
import {AppState} from 'react-native';
import {saveCameraPreferences} from '../library/storage';
import type {CameraPreferences} from './analog-camera';

/** Stores the camera preferences as they change, once they have been loaded. */
export function useSavePreferences(prefs:CameraPreferences,ready:boolean){
 const unsaved=useRef<(()=>void)|null>(null);
 const counted=useRef<number>(undefined);
 useEffect(()=>{
  if(!ready)return;
  let confirmed=false;
  const save=()=>{
   unsaved.current=null;
   void saveCameraPreferences(prefs).then(()=>{confirmed=true;},()=>{});
  };
  unsaved.current=save;
  const used=prefs.roll?.used;
  // The photo is already on disk. If the app closed before the counter was stored, the roll would take one too many.
  if(used!==counted.current){
   counted.current=used;
   save();
   return;
  }
  // Slider drags change preferences on every tick, so storage writes wait for the value to settle.
  // Only a successful flush of this change can skip the retry.
  const timer=setTimeout(()=>{if(!confirmed)save();},500);
  return()=>clearTimeout(timer);
 },[prefs,ready]);
 // Leaving the screen or the app writes the last change immediately, or the roll could forget photos it already holds.
 useEffect(()=>{
  const save=()=>unsaved.current?.();
  const subscription=AppState.addEventListener('change',state=>{if(state!=='active')save();});
  return ()=>{subscription.remove();save();};
 },[]);
}
