import * as Brightness from 'expo-brightness';
import {useSyncExternalStore} from 'react';
import {AppState,Platform,StyleSheet,View} from 'react-native';
import type {CameraDevice} from 'react-native-vision-camera';

/** The screen needs time to reach full brightness, and the camera to adapt its exposure to the new light. */
const settle=700;

/** What lights the photo. Few front cameras have a flash of their own, so the screen takes its place. */
export function flashKind(device:Pick<CameraDevice,'hasFlash'|'position'>|undefined){
 if(device?.hasFlash)return 'unit';
 return device?.position==='front'?'screen':undefined;
}

let lit=false;
const listeners=new Set<()=>void>();
function light(on:boolean){lit=on;for(const listener of listeners)listener();}
function subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};}

/** Keeps the whole screen white and at full brightness while the photos are taken. */
export async function withScreenFlash(shoot:()=>Promise<void>){
 // Android drops the brightness of the window by itself. iOS changes the one of the device, so it has to be put back.
 const before=Platform.OS==='ios'?await Brightness.getBrightnessAsync().catch(()=>undefined):undefined;
 let on=true;
 function off(){
  if(!on)return;
  on=false;
  subscription.remove();
  light(false);
  // Without the brightness the white screen still gives light, so a failure here never costs the photo.
  if(Platform.OS==='android')Brightness.restoreSystemBrightnessAsync().catch(()=>{});
  else if(before!==undefined)Brightness.setBrightnessAsync(before).catch(()=>{});
 }
 // Timers stop in the background, and the phone must not stay at full brightness there.
 const subscription=AppState.addEventListener('change',next=>{if(next!=='active')off();});
 light(true);
 try{
  if(Platform.OS==='android'||before!==undefined)await Brightness.setBrightnessAsync(1).catch(()=>{});
  await new Promise(resolve=>setTimeout(resolve,settle));
  await shoot();
 }finally{off();}
}

/** Covers every screen, and takes the touches, while the flash is on. */
export function ScreenFlash(){
 return useSyncExternalStore(subscribe,()=>lit)?<View testID="screen-flash" style={styles.light}/>:null;
}

const styles=StyleSheet.create({light:{...StyleSheet.absoluteFill,zIndex:1,backgroundColor:'#fff'}});
