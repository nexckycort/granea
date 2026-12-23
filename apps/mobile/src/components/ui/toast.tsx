import {useEffect,useSyncExternalStore} from 'react';
import {AccessibilityInfo,StyleSheet,View} from 'react-native';
import Animated from 'react-native-reanimated';
import {C,R} from '../../theme/theme';
import {enterToast,exitToast} from './motion';
import {Press} from './press';
import {createToasts} from './toast-store';
import {Txt} from './ui';

const toasts=createToasts();
export const showToast=toasts.show;

export function ToastRoot(){
 const toast=useSyncExternalStore(toasts.subscribe,()=>toasts.current());
 useEffect(()=>{if(toast)AccessibilityInfo.announceForAccessibility(toast.message);},[toast]);
 return <View pointerEvents="box-none" style={styles.area}>
  {toast&&<Animated.View key={toast.id} entering={enterToast} exiting={exitToast} style={styles.toast}>
   <Txt size={14} style={styles.message}>{toast.message}</Txt>
   {toast.action&&<Press accessibilityRole="button" haptic="tap" onPress={()=>toasts.act(toast)} style={styles.action}>
    <Txt size={14} weight="600" color={C.amber}>{toast.action.text}</Txt>
   </Press>}
  </Animated.View>}
 </View>;
}

const styles=StyleSheet.create({
 area:{position:'absolute',left:14,right:14,bottom:80,alignItems:'center'},
 toast:{maxWidth:440,minHeight:48,flexDirection:'row',alignItems:'center',backgroundColor:C.raised,borderRadius:R.medium,borderWidth:1,borderColor:C.line,paddingLeft:16,boxShadow:'0px 6px 18px #0007'},
 message:{flexShrink:1,paddingVertical:13,paddingRight:16},
 action:{minHeight:48,justifyContent:'center',paddingHorizontal:16},
});
