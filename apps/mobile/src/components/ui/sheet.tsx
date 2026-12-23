import {useLayoutEffect,useRef,type ReactNode,type RefObject} from 'react';
import {KeyboardAvoidingView,Pressable,StyleSheet,View,type ViewProps} from 'react-native';
import {X} from 'lucide-react-native';
import Animated,{useAnimatedStyle,useSharedValue,withSpring,withTiming} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {scheduleOnRN} from 'react-native-worklets';
import {useTranslation} from '../../i18n/language-provider';
import {useLatest} from '../../lib/use-latest';
import {C} from '../../theme/theme';
import {Modal} from './dialog';
import {dur,ease,spring} from './motion';
import {IconButton,Title} from './ui';

type Props={visible:boolean;/** Runs once the sheet has finished coming up. */onEntered?:()=>void;onDismiss?:()=>void;title:string;onClose:()=>void;children:ReactNode};

// The scrim fades with the native window while only the panel slides, so no shade travels across the screen.
export function Sheet({visible,title,onClose,onEntered,onDismiss,children}:Props){
 const leaveRef=useRef<(()=>void)|undefined>(undefined);
 return <Modal visible={visible} onDismiss={onDismiss} transparent animationType="fade" onRequestClose={()=>(leaveRef.current??onClose)()}>
  <Body title={title} onClose={onClose} leaveRef={leaveRef} onEntered={onEntered}>{children}</Body>
 </Modal>;
}

function Body({title,onClose,onEntered,leaveRef,children}:Pick<Props,'title'|'onClose'|'onEntered'|'children'>&{leaveRef:RefObject<(()=>void)|undefined>}){
 const t=useTranslation();
 const {bottom}=useSafeAreaInsets();
 const offset=useSharedValue(100),drag=useSharedValue(0),shade=useSharedValue(1);
 const leaving=useRef(false);
 const latest=useLatest(onClose),entered=useLatest(onEntered);
 useLayoutEffect(()=>{
  const arrive=()=>entered.current?.();
  offset.set(withTiming(0,{duration:dur.sheet,easing:ease.sheet},finished=>{'worklet';if(finished)scheduleOnRN(arrive);}));
 },[offset,entered]);
 useLayoutEffect(()=>{
  const finish=()=>latest.current();
  leaveRef.current=()=>{
   if(leaving.current)return;
   leaving.current=true;
   shade.set(withTiming(0,{duration:dur.exit}));
   offset.set(withTiming(100,{duration:dur.exit,easing:ease.in},()=>{'worklet';scheduleOnRN(finish);}));
  };
  return ()=>{leaveRef.current=undefined;};
 },[leaveRef,latest,offset,shade]);
 const close=()=>leaveRef.current?.();
 const slide=useAnimatedStyle(()=>({transform:[{translateY:`${offset.get()}%`},{translateY:drag.get()}]}));
 const dim=useAnimatedStyle(()=>({opacity:shade.get()}));
 const start=useRef<{y:number;time:number}|undefined>(undefined);
 const settle=()=>{start.current=undefined;drag.set(withSpring(0,spring.snappy));};
 const grip:ViewProps={
  // The close button is deeper in the tree, so it still gets its own taps.
  onStartShouldSetResponder:()=>true,
  onResponderTerminationRequest:()=>false,
  onResponderGrant:event=>{start.current={y:event.nativeEvent.pageY,time:event.nativeEvent.timestamp};},
  onResponderMove:event=>{if(start.current)drag.set(Math.max(0,event.nativeEvent.pageY-start.current.y));},
  onResponderRelease:event=>{
   const from=start.current;
   if(!from)return;
   const distance=event.nativeEvent.pageY-from.y;
   const speed=distance/Math.max(1,event.nativeEvent.timestamp-from.time);
   if(distance>90||(distance>24&&speed>.6))close();
   else settle();
  },
  onResponderTerminate:settle,
 };
 return <KeyboardAvoidingView behavior="padding" style={styles.root}>
  <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,styles.scrim,dim]}/>
  {/* Screen readers close the sheet with its button, or with their own back gesture. */}
  <Pressable accessible={false} onPress={close} style={styles.root}/>
  <Animated.View accessibilityViewIsModal onAccessibilityEscape={close} style={[styles.panel,{paddingBottom:bottom+16},slide]}>
   <View {...grip} style={styles.grip}>
    <View style={styles.handle}/>
    <View style={styles.title}><Title size={32} style={{flexShrink:1}}>{title}</Title><IconButton icon={X} label={t('Cerrar')} onPress={close}/></View>
   </View>
   {children}
  </Animated.View>
 </KeyboardAvoidingView>;
}

const styles=StyleSheet.create({
 root:{flex:1},
 scrim:{backgroundColor:'#0009'},
 panel:{backgroundColor:C.panel,borderTopLeftRadius:25,borderTopRightRadius:25,paddingHorizontal:19,maxHeight:'88%',borderWidth:1,borderBottomWidth:0,borderColor:C.line},
 grip:{paddingTop:12,paddingBottom:12},
 handle:{width:36,height:4,backgroundColor:C.faint,borderRadius:4,alignSelf:'center',marginBottom:8},
 title:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
});
