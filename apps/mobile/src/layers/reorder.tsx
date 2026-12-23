import {useMemo,useRef,type ReactNode} from 'react';
import {StyleSheet,View} from 'react-native';
import {GripVertical} from 'lucide-react-native';
import Animated,{useAnimatedStyle,useSharedValue,withSpring,withTiming,type SharedValue} from 'react-native-reanimated';
import {haptic} from '../components/ui/haptics';
import {scheduleOnRN} from 'react-native-worklets';
import {dur,spring} from '../components/ui/motion';
import {clamp} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';

export const rowHeight=48;
type Drag={/** Row being held, or -1. */from:SharedValue<number>;to:SharedValue<number>;offset:SharedValue<number>};

/**
 * Rows that can be dragged into another order. Give it a `key` made from that order: a new list then starts
 * with every row in place, in the same frame that shows the new order.
 */
export function Reorderable({children}:{children:(drag:Drag)=>ReactNode}){
 const from=useSharedValue(-1),to=useSharedValue(-1),offset=useSharedValue(0);
 return <View>{children(useMemo(()=>({from,to,offset}),[from,to,offset]))}</View>;
}

/** A row that is moved by its handle. It follows the finger while the others open a gap for it. */
export function ReorderRow({drag:{from,to,offset},index,count,move,onDragging,children}:{
 drag:Drag;index:number;count:number;move:(from:number,to:number)=>void;onDragging:(active:boolean)=>void;children:ReactNode;
}){
 const t=useTranslation();
 const origin=useRef<number|null>(null);
 const slot=useRef(index);
 const row=useAnimatedStyle(()=>{
  const held=from.get(),target=to.get();
  if(held===index)return {zIndex:2,backgroundColor:C.raised,transform:[{translateY:offset.get()},{scale:withSpring(1.02,spring.snappy)}]};
  const shift=held<0?0:index>held&&index<=target?-rowHeight:index<held&&index>=target?rowHeight:0;
  // Once the row is dropped the list renders in its new order, so nothing has to travel back.
  return {zIndex:0,backgroundColor:'transparent',transform:[{translateY:held<0?0:withSpring(shift,spring.snappy)},{scale:1}]};
 });
 const release=()=>{
  if(slot.current===index){from.set(-1);to.set(-1);offset.set(0);}
  else move(index,slot.current);
 };
 /** Slides into its slot before the list changes order, so the row lands where the finger left it. */
 function drop(target:number){
  origin.current=null;slot.current=target;
  onDragging(false);
  to.set(target);
  offset.set(withTiming((target-index)*rowHeight,{duration:dur.instant},()=>{'worklet';scheduleOnRN(release);}));
 }
 return <Animated.View style={[styles.row,row]}>
  <View style={styles.handle} accessible accessibilityLabel={t('Reordenar capa')} accessibilityActions={[{name:'increment'},{name:'decrement'}]}
   onAccessibilityAction={event=>move(index,clamp(index+(event.nativeEvent.actionName==='increment'?1:-1),0,count-1))}
   onStartShouldSetResponder={()=>true} onResponderTerminationRequest={()=>false}
   onResponderGrant={event=>{
    origin.current=event.nativeEvent.pageY;slot.current=index;
    offset.set(0);to.set(index);from.set(index);
    haptic('hold');onDragging(true);
    // Keeps the scroll view from taking the drag over on Android.
    return true;
   }}
   onResponderMove={event=>{
    if(origin.current===null)return;
    const distance=clamp(event.nativeEvent.pageY-origin.current,-(index+.4)*rowHeight,(count-index-.6)*rowHeight);
    offset.set(distance);
    const next=clamp(index+Math.round(distance/rowHeight),0,count-1);
    if(next===slot.current)return;
    slot.current=next;to.set(next);haptic('tick');
   }}
   onResponderRelease={()=>{if(origin.current!==null)drop(slot.current);}}
   onResponderTerminate={()=>drop(index)}>
   <GripVertical size={18} color={C.muted}/>
  </View>
  {children}
 </Animated.View>;
}

const styles=StyleSheet.create({
 row:{height:rowHeight,flexDirection:'row',alignItems:'center',borderRadius:10},
 handle:{width:44,height:44,alignItems:'center',justifyContent:'center'},
});
