import {useEffect,useImperativeHandle,useRef,useState,type Ref} from 'react';
import {StyleSheet,View,type GestureResponderEvent} from 'react-native';
import Animated,{useAnimatedStyle,useSharedValue,withDelay,withSequence,withSpring,withTiming} from 'react-native-reanimated';
import {haptic} from '../components/ui/haptics';
import {dur,spring} from '../components/ui/motion';
import {Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {useLatest} from '../lib/use-latest';
import {C} from '../theme/theme';
import type {CaptureFormat} from './analog-camera';
import {formatLabel} from './capture-format';
import {pinchedZoom,type ZoomRange} from './pinch-zoom';
import {fingerGap,hold,holdDelay,touch,type Gesture} from './viewfinder-gesture';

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

export type FormatChoice={
 /** Left out while the camera uses the format of its profile. */
 selected?:CaptureFormat;
 shown:CaptureFormat;
 steps:readonly CaptureFormat[];
 change:(format:CaptureFormat|undefined)=>void;
};

/** Touches on the viewfinder: a tap focuses there and shows where, two fingers zoom, and holding before sliding up or down changes the format. */
export function ViewfinderTouch({focus,zoom,formats}:{
 focus?:(point:{x:number;y:number})=>void;
 zoom?:{value:number;range:ZoomRange;change:(value:number)=>void};
 formats?:FormatChoice;
}){
 const t=useTranslation();
 const [at,setAt]=useState({x:0,y:0});
 const [choosing,setChoosing]=useState(false);
 const size=useSharedValue(1),shown=useSharedValue(0);
 const gesture=useRef<Gesture>({kind:'idle'});
 const tap=useRef({x:0,y:0});
 const timer=useRef<ReturnType<typeof setTimeout>>(undefined);
 const picking=useRef<FormatChoice>(undefined);
 const latest=useLatest(formats);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 const reticle=useAnimatedStyle(()=>({opacity:shown.get(),transform:[{scale:size.get()}]}));
 function point({x,y}:{x:number;y:number}){
  if(!focus)return;
  focus({x,y});
  haptic('tick');
  setAt({x,y});
  size.set(1.35);shown.set(1);
  size.set(withSpring(1,spring.snappy));
  shown.set(withDelay(750,withTiming(0,{duration:dur.base})));
 }
 function startHold(){
  const choice=latest.current;
  if(!choice)return;
  const next=hold(gesture.current,choice.steps.indexOf(choice.shown),choice.steps.length);
  if(next.kind!=='formats')return;
  gesture.current=next;
  picking.current=choice;
  haptic('hold');
  setChoosing(true);
 }
 function end(){
  clearTimeout(timer.current);
  gesture.current={kind:'idle'};
  picking.current=undefined;
  setChoosing(false);
 }
 function pick(index:number,start:number){
  const choice=picking.current;
  // The first format may be the one of the profile, which is not the same as choosing it.
  choice?.change(index===start?choice.selected:choice.steps[index]);
 }
 function track(event:GestureResponderEvent){
  const fingers=event.nativeEvent.touches.map(({pageX,pageY})=>({x:pageX,y:pageY}));
  const before=gesture.current,next=touch(before,fingers,zoom?.value??1);
  gesture.current=next;
  if(next.kind!=='pressed'&&next.kind!=='formats')clearTimeout(timer.current);
  if(before.kind==='formats'){
   if(next.kind!=='formats'){
    // A second finger takes the format back and zooms.
    pick(before.start,before.start);
    setChoosing(false);
   }else if(next.index!==before.index){haptic('tick');pick(next.index,next.start);}
  }
  if(next.kind!=='pinch'||!zoom)return;
  const value=pinchedZoom(next.zoom,fingerGap(fingers)/next.distance,zoom.range);
  if(value===zoom.value)return;
  if(value===zoom.range.min||value===zoom.range.max||Math.floor(value)!==Math.floor(zoom.value))haptic('tick');
  zoom.change(value);
 }
 return <>
  <View style={StyleSheet.absoluteFill} accessible={false} onStartShouldSetResponder={()=>true}
   onResponderTerminationRequest={()=>gesture.current.kind!=='formats'}
   onResponderGrant={({nativeEvent:{locationX,locationY,pageX,pageY}})=>{
    tap.current={x:locationX,y:locationY};
    gesture.current={kind:'pressed',at:{x:pageX,y:pageY}};
    clearTimeout(timer.current);
    timer.current=setTimeout(startHold,holdDelay);
   }}
   onResponderStart={track} onResponderMove={track}
   onResponderRelease={()=>{const pressed=gesture.current.kind==='pressed';end();if(pressed)point(tap.current);}}
   onResponderTerminate={end}/>
  <Animated.View pointerEvents="none" style={[styles.reticle,{left:at.x-ring/2,top:at.y-ring/2},reticle]}/>
  {choosing&&formats?<View pointerEvents="none" style={styles.format}>
   <View style={styles.label}><Txt weight="600" lines={1} color={C.amber}>{t(formatLabel(formats.shown))}</Txt></View>
  </View>:null}
 </>;
}

const styles=StyleSheet.create({
 blink:{backgroundColor:'#000'},
 reticle:{position:'absolute',width:ring,height:ring,borderRadius:8,borderWidth:1.5,borderColor:C.amber},
 format:{position:'absolute',inset:0,alignItems:'center',justifyContent:'center'},
 label:{paddingHorizontal:16,paddingVertical:9,borderRadius:100,backgroundColor:'#101010C8'},
});
