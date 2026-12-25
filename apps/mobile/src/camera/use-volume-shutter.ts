import {requireOptionalNativeModule} from 'expo';
import {useEffect} from 'react';
import {useScreenCovered} from '../components/ui/dialog';
import {useLatest} from '../lib/use-latest';

type VolumeShutter={addListener(event:'onPress',listener:()=>void):{remove():void}};

// Missing in builds made before the module existed.
const native=requireOptionalNativeModule<VolumeShutter>('GraneaVolumeShutter');

/** Takes the volume buttons from the system while `active` and nothing covers the screen. */
export function useVolumeShutter(active:boolean,press:()=>void){
 const latest=useLatest(press);
 const listening=!useScreenCovered()&&active;
 useEffect(()=>{
  if(!listening)return undefined;
  const subscription=native?.addListener('onPress',()=>latest.current());
  return ()=>subscription?.remove();
 },[listening,latest]);
}
