import {useCallback,useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,StyleSheet,View} from 'react-native';
import Animated from 'react-native-reanimated';
import {enterHud,exitHud} from '../components/ui/motion';
import {Txt} from '../components/ui/ui';

/** A short message over the photo that names what just changed. */
export function useHud(){
 const [message,setMessage]=useState<string>();
 const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 const show=useCallback((text:string)=>{
  clearTimeout(timer.current);
  setMessage(text);
  AccessibilityInfo.announceForAccessibility(text);
  timer.current=setTimeout(()=>setMessage(undefined),900);
 },[]);
 return {message,show};
}

export function EditHud({message}:{message:string|undefined}){
 return <View pointerEvents="none" style={styles.area}>
  {message!==undefined&&<Animated.View entering={enterHud} exiting={exitHud} style={styles.pill}><Txt size={13} lines={1}>{message}</Txt></Animated.View>}
 </View>;
}

const styles=StyleSheet.create({
 area:{position:'absolute',top:12,left:60,right:60,alignItems:'center'},
 pill:{paddingHorizontal:14,paddingVertical:8,borderRadius:18,backgroundColor:'#111110D9'},
});
