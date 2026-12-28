import {useEffect,useImperativeHandle,useRef,useState,type Ref} from 'react';
import {Platform,StyleSheet,View,type GestureResponderEvent} from 'react-native';
import Animated,{useAnimatedStyle,useSharedValue,withDelay,withSequence,withTiming} from 'react-native-reanimated';
import {SunMedium} from 'lucide-react-native';
import {haptic} from '../components/ui/haptics';
import {dur} from '../components/ui/motion';
import {Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {useLatest} from '../lib/use-latest';
import {C} from '../theme/theme';
import type {CaptureFormat} from './analog-camera';
import {formatLabel} from './capture-format';
import {pinchedZoom,type ZoomRange} from './pinch-zoom';
import {fingerGap,hold,holdDelay,touch,type Gesture} from './viewfinder-gesture';

const ring=68,meterOffset=ring/2+8+13;
const meterDuration=1800;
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

/** Touches on the viewfinder: a tap focuses, a vertical drag adjusts exposure, two fingers zoom, and holding before sliding up or down changes the format. */
export function ViewfinderTouch({focus,zoom,formats,exposure}:{
 exposure?:{value:number;min:number;max:number;change:(ev:number)=>void};
 focus?:(point:{x:number;y:number})=>void;
 zoom?:{value:number;range:ZoomRange;change:(value:number)=>void};
 formats?:FormatChoice;
}){
 const t=useTranslation();
 const [at,setAt]=useState({x:0,y:0});
 const [width,setWidth]=useState(Infinity);
 const anchorX=Math.min(at.x,width-meterOffset-18);
 const visibleUntil=useRef(0);
 const [choosing,setChoosing]=useState(false);
 const size=useSharedValue(1),shown=useSharedValue(0);
 const gesture=useRef<Gesture>({kind:'idle'});
 const tap=useRef({x:0,y:0});
 const timer=useRef<ReturnType<typeof setTimeout>>(undefined);
 const picking=useRef<FormatChoice>(undefined);
 const latest=useLatest(formats);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 const reticle=useAnimatedStyle(()=>({opacity:shown.get(),transform:[{scale:size.get()}]}));
 function fadeLater(){
  visibleUntil.current=Date.now()+meterDuration+dur.base;
  shown.set(withDelay(meterDuration,withTiming(0,{duration:dur.base})));
 }
 function point({x,y}:{x:number;y:number}){
  if(!focus&&!exposure)return;
  focus?.({x,y});
  haptic('tick');
  setAt({x,y});
  size.set(1.12);shown.set(1);
  size.set(withTiming(1,{duration:dur.fast}));
  fadeLater();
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
  if(gesture.current.kind==='exposure'||gesture.current.kind==='meter')fadeLater();
  gesture.current={kind:'idle'};
  picking.current=undefined;
  setChoosing(false);
 }
 function release(){
  const {kind}=gesture.current;
  end();
  // Only a deliberate tap clears compensation. A drag continues from the last value.
  if(kind!=='pressed'&&kind!=='meter')return;
  if(exposure&&exposure.value!==0)exposure.change(0);
  if(kind==='pressed')point(tap.current);
 }
 function pick(index:number,start:number){
  const choice=picking.current;
  // The first format may be the one of the profile, which is not the same as choosing it.
  choice?.change(index===start?choice.selected:choice.steps[index]);
 }
 function track(event:GestureResponderEvent){
  const fingers=event.nativeEvent.touches.map(({pageX,pageY})=>({x:pageX,y:pageY}));
  const before=gesture.current,next=touch(before,fingers,zoom?.value??1,exposure?.value);
  gesture.current=next;
  if(next.kind!=='pressed'&&next.kind!=='formats')clearTimeout(timer.current);
  if((before.kind==='exposure'||before.kind==='meter')&&next.kind!=='exposure'&&next.kind!=='meter'){visibleUntil.current=0;shown.set(0);}
  if(next.kind==='exposure'&&exposure&&fingers[0]){
   if(before.kind==='pressed'){
    if(Date.now()>=visibleUntil.current)point(tap.current);
    shown.set(1);
   }
   const step=Platform.OS==='android'?1:.1;
   const raw=next.initial+(next.from-fingers[0].y)*(exposure.max-exposure.min)/300;
   const value=Math.max(exposure.min,Math.min(exposure.max,Math.round(raw/step)*step));
   if(value!==exposure.value)exposure.change(value);
   return;
  }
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
   onLayout={event=>setWidth(event.nativeEvent.layout.width)}
   onResponderTerminationRequest={()=>gesture.current.kind!=='formats'&&gesture.current.kind!=='exposure'&&gesture.current.kind!=='meter'}
   onResponderGrant={({nativeEvent:{locationX,locationY,pageX,pageY}})=>{
    tap.current={x:locationX,y:locationY};
    gesture.current={kind:'pressed',at:{x:pageX,y:pageY}};
    clearTimeout(timer.current);
    // Grab the whole track, including a stationary hold before dragging.
    if(exposure&&Date.now()<visibleUntil.current&&Math.abs(locationX-anchorX-meterOffset)<=24&&Math.abs(locationY-at.y)<=66){
     gesture.current={kind:'meter',at:{x:pageX,y:pageY},initial:exposure.value};
     shown.set(1);
    }else timer.current=setTimeout(startHold,holdDelay);
    return true;
   }}
   onResponderStart={track} onResponderMove={track}
   onResponderRelease={release}
   onResponderTerminate={end}/>
  <Animated.View pointerEvents="none" style={[styles.reticle,{left:anchorX-ring/2,top:at.y-ring/2},reticle]}>
   {exposure&&<View style={styles.meter}>
    <View style={styles.track}/>
    <View style={[styles.sun,{top:88*(exposure.max-exposure.value)/(exposure.max-exposure.min)}]}><SunMedium color={C.amber} size={18}/></View>
   </View>}
  </Animated.View>
  {choosing&&formats?<View pointerEvents="none" style={styles.format}>
   <View style={styles.label}><Txt weight="600" lines={1} color={C.amber}>{t(formatLabel(formats.shown))}</Txt></View>
  </View>:null}
 </>;
}

const styles=StyleSheet.create({
 blink:{backgroundColor:'#000'},
 meter:{position:'absolute',left:ring+8,top:-23,width:26,height:114,alignItems:'center'},
 track:{position:'absolute',top:12,bottom:12,width:1,backgroundColor:C.amber},
 sun:{position:'absolute',width:26,height:26,borderRadius:13,backgroundColor:'#141414BB',alignItems:'center',justifyContent:'center'},
 reticle:{position:'absolute',width:ring,height:ring,borderRadius:ring/2,borderWidth:1.5,borderColor:C.amber},
 format:{position:'absolute',inset:0,alignItems:'center',justifyContent:'center'},
 label:{paddingHorizontal:16,paddingVertical:9,borderRadius:100,backgroundColor:'#101010C8'},
});
