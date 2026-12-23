import {useImperativeHandle,useRef,useState,type Ref} from 'react';
import {StyleSheet,View,type GestureResponderEvent} from 'react-native';
import Animated,{useAnimatedStyle,useSharedValue,withDelay,withSequence,withSpring,withTiming} from 'react-native-reanimated';
import {haptic} from '../components/ui/haptics';
import {dur,spring} from '../components/ui/motion';
import {C} from '../theme/theme';
import {pinchedZoom,type ZoomRange} from './pinch-zoom';

const ring=68;
export type Shutter={blink:()=>void};

/** Closes over the viewfinder for a moment, so a shot is felt when it is taken and not when it is saved. */
export function ShutterBlink({ref}:{ref:Ref<Shutter>}){
 const closed=useSharedValue(0);
 useImperativeHandle(ref,()=>({blink(){
  closed.set(withSequence(withTiming(.9,{duration:40}),withTiming(0,{duration:dur.base})));
 }}),[closed]);
 const style=useAnimatedStyle(()=>({opacity:closed.get()}));
 return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,styles.blink,style]}/>;
}

/** Touches on the viewfinder: a tap focuses there and shows where, and two fingers zoom. */
export function ViewfinderTouch({focus,zoom}:{
 focus?:(point:{x:number;y:number})=>void;
 zoom?:{value:number;range:ZoomRange;change:(value:number)=>void};
}){
 const [at,setAt]=useState({x:0,y:0});
 const size=useSharedValue(1),shown=useSharedValue(0);
 const start=useRef<{x:number;y:number;pinch?:{distance:number;zoom:number};moved:boolean}|null>(null);
 const reticle=useAnimatedStyle(()=>({opacity:shown.get(),transform:[{scale:size.get()}]}));
 const gap=(event:GestureResponderEvent)=>{
  const [a,b]=event.nativeEvent.touches;
  return a&&b?Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY):0;
 };
 function point(x:number,y:number){
  if(!focus)return;
  focus({x,y});
  haptic('tick');
  setAt({x,y});
  size.set(1.35);shown.set(1);
  size.set(withSpring(1,spring.snappy));
  shown.set(withDelay(750,withTiming(0,{duration:dur.base})));
 }
 return <>
  <View style={StyleSheet.absoluteFill} accessible={false} onStartShouldSetResponder={()=>true}
   onResponderGrant={event=>{start.current={x:event.nativeEvent.locationX,y:event.nativeEvent.locationY,moved:false};}}
   onResponderMove={event=>{
    const current=start.current,distance=gap(event);
    if(!current)return;
    if(!distance){
     if(Math.hypot(event.nativeEvent.locationX-current.x,event.nativeEvent.locationY-current.y)>10)current.moved=true;
     current.pinch=undefined;
     return;
    }
    current.moved=true;
    if(!zoom)return;
    current.pinch??={distance,zoom:zoom.value};
    const next=pinchedZoom(current.pinch.zoom,distance/current.pinch.distance,zoom.range);
    if(next===zoom.value)return;
    if(next===zoom.range.min||next===zoom.range.max||Math.floor(next)!==Math.floor(zoom.value))haptic('tick');
    zoom.change(next);
   }}
   onResponderRelease={()=>{const tap=start.current;start.current=null;if(tap&&!tap.moved)point(tap.x,tap.y);}}
   onResponderTerminate={()=>{start.current=null;}}/>
  <Animated.View pointerEvents="none" style={[styles.reticle,{left:at.x-ring/2,top:at.y-ring/2},reticle]}/>
 </>;
}

const styles=StyleSheet.create({
 blink:{backgroundColor:'#000'},
 reticle:{position:'absolute',width:ring,height:ring,borderRadius:8,borderWidth:1.5,borderColor:C.amber},
});
