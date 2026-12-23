import {useEffect,useState,type ComponentProps} from 'react';
import {StyleSheet,View} from 'react-native';
import {MotionPhotoPreview} from '../composition/motion-photo-preview';
import {PhotoRender} from '../render/engine';
import {settle} from './flight';

/**
 * The live canvas has its own Android surface, which is black until its first frame and can neither fade nor
 * be clipped. While the photo travels an ordinary canvas stands in. Each stays until the other has drawn.
 */
export function LivePhoto({still,playing,...photo}:{/** While the photo or its screen moves. */still:boolean;playing:boolean}&ComponentProps<typeof PhotoRender>){
 const [settled,setSettled]=useState(still);
 useEffect(()=>{
  const timer=setTimeout(()=>setSettled(still),still?settle.standIn:settle.live);
  return ()=>clearTimeout(timer);
 },[still]);
 return <>
  {!(still&&settled)&&<MotionPhotoPreview direct playing={playing} {...photo}/>}
  {(still||settled)&&<View style={StyleSheet.absoluteFill}><PhotoRender {...photo}/></View>}
 </>;
}
