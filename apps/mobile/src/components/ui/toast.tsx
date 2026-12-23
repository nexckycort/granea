import {useEffect,useRef,useSyncExternalStore} from 'react';
import {AccessibilityInfo,StyleSheet,View} from 'react-native';
import Animated,{useAnimatedStyle,useSharedValue,withSpring} from 'react-native-reanimated';
import {C,R} from '../../theme/theme';
import {enterToast,exitToast,spring} from './motion';
import {Press} from './press';
import {createToasts,type Toast} from './toast-store';
import {Txt} from './ui';

const toasts=createToasts();
export const showToast=toasts.show;

/** Reads each toast aloud once, whichever window shows it. */
export function ToastAnnouncer(){
 const toast=useSyncExternalStore(toasts.subscribe,()=>toasts.current());
 useEffect(()=>{if(toast)AccessibilityInfo.announceForAccessibility(toast.message);},[toast]);
 return null;
}

export function ToastArea({active}:{active:boolean}){
 const toast=useSyncExternalStore(toasts.subscribe,()=>active?toasts.current():undefined);
 return <View pointerEvents="box-none" style={styles.area}>
  {toast&&<Animated.View key={toast.id} entering={enterToast} exiting={exitToast} style={styles.slot}><Message toast={toast}/></Animated.View>}
 </View>;
}

/** Goes away when it is pushed down. */
function Message({toast}:{toast:Toast}){
 const drag=useSharedValue(0);
 const start=useRef(0);
 const moved=useAnimatedStyle(()=>({opacity:1-Math.min(1,Math.max(0,drag.get())/90),transform:[{translateY:drag.get()}]}));
 const settle=()=>{drag.set(withSpring(0,spring.snappy));};
 return <Animated.View style={[styles.toast,moved]}
  onStartShouldSetResponder={()=>true}
  // Takes the touch over from the action button once it turns into a drag.
  onMoveShouldSetResponderCapture={event=>Math.abs(event.nativeEvent.pageY-start.current)>8}
  onStartShouldSetResponderCapture={event=>{start.current=event.nativeEvent.pageY;return false;}}
  onResponderTerminationRequest={()=>false}
  onResponderMove={event=>{
   const distance=event.nativeEvent.pageY-start.current;
   drag.set(distance>0?distance:-Math.sqrt(-distance));
  }}
  onResponderRelease={event=>{if(event.nativeEvent.pageY-start.current>22)toasts.dismiss(toast.id);else settle();}}
  onResponderTerminate={settle}>
  <Txt size={14} style={styles.message}>{toast.message}</Txt>
  {toast.action&&<Press accessibilityRole="button" haptic="tap" onPress={()=>toasts.act(toast)} style={styles.action}>
   <Txt size={14} weight="600" color={C.amber}>{toast.action.text}</Txt>
  </Press>}
 </Animated.View>;
}

const styles=StyleSheet.create({
 area:{position:'absolute',left:14,right:14,bottom:80,alignItems:'center'},
 slot:{maxWidth:440},
 toast:{minHeight:48,flexDirection:'row',alignItems:'center',backgroundColor:C.raised,borderRadius:R.medium,borderWidth:1,borderColor:C.line,paddingLeft:16,boxShadow:'0px 6px 18px #0007'},
 message:{flexShrink:1,paddingVertical:13,paddingRight:16},
 action:{minHeight:48,justifyContent:'center',paddingHorizontal:16},
});
