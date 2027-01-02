import {memo,useEffect,useImperativeHandle,useLayoutEffect,useRef,useState,type ReactNode,type RefObject} from 'react';
import {KeyboardAvoidingView,Platform,Pressable,StyleSheet,View,type ViewProps} from 'react-native';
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

type Props={
 /** Keep this window for the next screen after the panel has slid out. */
 nextScreen?:{content:ReactNode;onClose:()=>void};
 visible:boolean;/** Runs once the sheet has finished coming up. */onEntered?:()=>void;onDismiss?:()=>void;title:string;onClose:()=>void;children:ReactNode};
type Motion={enter:()=>void;/** Slides the panel out, then calls `done`. */leave:(done:()=>void)=>void};

/**
 * The scrim fades with the native window while only the panel slides, so no shade travels across the screen.
 * The window stays until the panel has left, also when the owner closes the sheet by clearing `visible`.
 */
export function Sheet({visible,title,onClose,onEntered,onDismiss,children,nextScreen}:Props){
 const [open,setOpen]=useState(visible);
 if(visible&&!open)setOpen(true);
 const motion=useRef<Motion>(null);
 const latest=useLatest({visible,onClose});
 useLayoutEffect(()=>{
  if(visible){motion.current?.enter();return;}
  const hide=()=>{if(!latest.current.visible)setOpen(false);};
  if(motion.current)motion.current.leave(hide);
  else hide();
 },[visible,latest]);
 // React Native reports the dismissal of a modal on iOS only.
 const wasOpen=useRef(false),dismissed=useLatest(onDismiss);
 useEffect(()=>{
  if(wasOpen.current&&!open&&!nextScreen&&Platform.OS!=='ios')dismissed.current?.();
  wasOpen.current=open;
 },[open,dismissed,nextScreen]);
 const close=()=>{
  if(!motion.current){onClose();return;}
  motion.current.leave(()=>{
   latest.current.onClose();
   // An owner that is still working may refuse to close. The sheet comes back instead of leaving an empty window.
   setTimeout(()=>{if(latest.current.visible)motion.current?.enter();},50);
  });
 };
 return <Modal visible={open||!!nextScreen} leaving={!visible&&!nextScreen} onDismiss={onDismiss} transparent animationType="fade" onRequestClose={nextScreen?.onClose??close}>
  {!open&&nextScreen?nextScreen.content:<View style={styles.root} pointerEvents={visible?'auto':'none'}>
   <Body visible={visible} motion={motion} title={title} close={close} onEntered={onEntered}>{children}</Body>
  </View>}
 </Modal>;
}

type BodyProps=Pick<Props,'visible'|'title'|'onEntered'|'children'>&{close:()=>void;motion:RefObject<Motion|null>};
/** While the sheet leaves it keeps the content it had, because its owner may already have cleared it. */
const Body=memo(function Body({title,close,onEntered,motion,children}:BodyProps){
 const t=useTranslation();
 const {bottom}=useSafeAreaInsets();
 const offset=useSharedValue(100),drag=useSharedValue(0),shade=useSharedValue(1);
 const phase=useRef<'in'|'leaving'|'out'>('in');
 const finished=useRef<(()=>void)[]>([]);
 const entered=useLatest(onEntered);
 useImperativeHandle(motion,()=>{
  const arrive=()=>entered.current?.();
  const finish=()=>{
   if(phase.current!=='leaving')return;
   phase.current='out';
   for(const done of finished.current.splice(0))done();
  };
  return {
   enter(){
    phase.current='in';
    finished.current=[];
    shade.set(withTiming(1,{duration:dur.fast}));
    drag.set(withSpring(0,spring.snappy));
    offset.set(withTiming(0,{duration:dur.sheet,easing:ease.sheet},done=>{'worklet';if(done)scheduleOnRN(arrive);}));
   },
   leave(done){
    if(phase.current==='out'){done();return;}
    finished.current.push(done);
    if(phase.current==='leaving')return;
    phase.current='leaving';
    shade.set(withTiming(0,{duration:dur.exit}));
    offset.set(withTiming(100,{duration:dur.exit,easing:ease.in},()=>{'worklet';scheduleOnRN(finish);}));
   },
  };
 },[drag,entered,offset,shade]);
 useLayoutEffect(()=>{motion.current?.enter();},[motion]);
 const slide=useAnimatedStyle(()=>({transform:[{translateY:`${offset.get()}%`},{translateY:drag.get()}]}));
 const dim=useAnimatedStyle(()=>({opacity:shade.get()}));
 const start=useRef<{y:number;time:number}|undefined>(undefined);
 const settle=()=>{start.current=undefined;drag.set(withSpring(0,spring.snappy));};
 const grip:ViewProps={
  // The close button is deeper in the tree, so it still gets its own taps.
  onStartShouldSetResponder:()=>true,
  onResponderTerminationRequest:()=>false,
  onResponderGrant:event=>{start.current={y:event.nativeEvent.pageY,time:event.nativeEvent.timestamp};},
  onResponderMove:event=>{
   if(!start.current)return;
   const distance=event.nativeEvent.pageY-start.current.y;
   // Pulling up gives a little and resists, instead of ignoring the finger.
   drag.set(distance>0?distance:-Math.sqrt(-distance)*.8);
  },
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
  <Animated.View accessibilityViewIsModal onAccessibilityEscape={close} style={[styles.panel,{paddingBottom:bottom+16+slack,marginBottom:-slack},slide]}>
   <View {...grip} style={styles.grip}>
    <View style={styles.handle}/>
    <View style={styles.title}><Title size={32} style={{flexShrink:1}}>{title}</Title><IconButton icon={X} label={t('Cerrar')} onPress={close}/></View>
   </View>
   {children}
  </Animated.View>
 </KeyboardAvoidingView>;
},(_,next)=>!next.visible);

// Extra panel below the screen, so pulling the sheet up does not open a gap under it.
const slack=24;
const styles=StyleSheet.create({
 root:{flex:1},
 scrim:{backgroundColor:'#0009'},
 panel:{backgroundColor:C.panel,borderTopLeftRadius:25,borderTopRightRadius:25,paddingHorizontal:19,maxHeight:'88%',borderWidth:1,borderBottomWidth:0,borderColor:C.line},
 grip:{paddingTop:12,paddingBottom:12},
 handle:{width:36,height:4,backgroundColor:C.faint,borderRadius:4,alignSelf:'center',marginBottom:8},
 title:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
});
