import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {Platform,Pressable,StyleSheet,View} from 'react-native';
import Slider from '@react-native-community/slider';
import Animated,{useAnimatedStyle,useSharedValue,withSpring} from 'react-native-reanimated';
import {C} from '../../theme/theme';
import {detent,type Stop} from './detent';
import {haptic} from './haptics';
import {spring} from './motion';

// How far the native thumb center stays from each end of the view.
const inset=Platform.OS==='android'?16:14;

/**
 * The native slider keeps the thumb, so it follows the finger without waiting for React. The track is
 * drawn here because the native one always fills from the left, which reads as 50 % on a control that
 * rests at its center.
 */
export function SliderTrack({label,value,onChange,min,max,step,rest,onActive}:{
 label:string;value:number;onChange:(value:number)=>void;min:number;max:number;step:number;rest:number;onActive?:(active:boolean)=>void;
}){
 const [width,setWidth]=useState(0);
 const travel=Math.max(0,width-inset*2);
 const at=(next:number)=>(next-min)/(max-min);
 const position=useSharedValue(at(value));
 // An amount grows from its minimum. A correction grows from zero to either side.
 const origin=at(min<0&&max>0?0:min);
 const mark=at(rest);
 const dragging=useRef(false);
 const stop=useRef<Stop>(null);
 const place=at(value);
 // While dragging, the touch moves the fill. A render that is still on its way would pull it back.
 useLayoutEffect(()=>{if(!dragging.current)position.set(place);},[place,position]);
 const fill=useAnimatedStyle(()=>({transform:[
  {translateX:Math.min(origin,position.get())*travel},
  {scaleX:Math.max(.0001,Math.abs(position.get()-origin))},
 ]}));
 function change(raw:number){
  const next=detent(raw,min,max,rest);
  if(next.stop&&next.stop!==stop.current&&dragging.current)haptic('tick');
  stop.current=next.stop;
  position.set(at(next.value));
  onChange(next.value);
 }
 return <View onLayout={event=>setWidth(event.nativeEvent.layout.width)} style={styles.slider}>
  <View pointerEvents="none" style={styles.track}>
   {rest>min&&rest<max&&<View style={[styles.mark,{left:mark*travel-.5}]}/>}
   <Animated.View style={[styles.fill,{width:travel},fill]}/>
  </View>
  <Slider accessibilityLabel={label} style={styles.native} minimumValue={min} maximumValue={max} step={step} value={value}
   minimumTrackTintColor="transparent" maximumTrackTintColor="transparent" thumbTintColor={C.paper}
   onSlidingStart={()=>{dragging.current=true;stop.current=detent(value,min,max,rest).stop;onActive?.(true);}}
   onSlidingComplete={()=>{dragging.current=false;onActive?.(false);}}
   onValueChange={change}/>
 </View>;
}

/** The name and value above a slider. Tapping twice anywhere on it, or holding, restores the default. */
export function SliderHeader({name,value,changed,resetLabel,hint,onReset,active}:{
 name:ReactNode;value:ReactNode;changed:boolean;resetLabel:string;hint:string;onReset:()=>void;active:boolean;
}){
 const previous=useRef<number|null>(null);
 const lifted=useSharedValue(0);
 useLayoutEffect(()=>{lifted.set(withSpring(active?1:0,spring.snappy));},[active,lifted]);
 const lift=useAnimatedStyle(()=>({transform:[{scale:1+.12*lifted.get()}]}));
 function reset(){previous.current=null;haptic('hold');onReset();}
 return <Pressable accessibilityRole="button" accessibilityLabel={resetLabel} accessibilityHint={hint}
  accessibilityActions={activate} onAccessibilityAction={reset} onLongPress={reset}
  onPress={()=>{
   const now=Date.now();
   if(previous.current!==null&&now-previous.current<300)reset();
   else previous.current=now;
  }} style={styles.header}>
  <View style={styles.name}>{name}{changed&&<View style={styles.dot}/>}</View>
  <Animated.View style={[styles.value,lift]}>{value}</Animated.View>
 </Pressable>;
}
const activate=[{name:'activate'}];

const styles=StyleSheet.create({
 slider:{height:34,marginHorizontal:-10,justifyContent:'center'},
 native:{height:34},
 track:{position:'absolute',left:inset,right:inset,height:2,borderRadius:1,backgroundColor:C.faint},
 fill:{position:'absolute',left:0,height:2,backgroundColor:C.amber,transformOrigin:'left'},
 mark:{position:'absolute',top:-4,width:1,height:10,backgroundColor:C.muted},
 header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 name:{flexDirection:'row',alignItems:'center',gap:7,flexShrink:1},
 dot:{width:5,height:5,borderRadius:3,backgroundColor:C.amber},
 value:{transformOrigin:'right'},
});
