import React,{useEffect,useRef,type ReactNode} from 'react';
import {StyleSheet,View,type GestureResponderEvent} from 'react-native';
import Animated,{useAnimatedStyle,useSharedValue} from 'react-native-reanimated';
import {haptic} from '../components/ui/haptics';
import {clamp} from './model';
import {useTranslation} from '../i18n/language-provider';
import {useLatest} from '../lib/use-latest';

type Transform={scale:number;x:number;y:number};
const initial:Transform={scale:1,x:0,y:0};

function touchGeometry(event:GestureResponderEvent){
 const [a,b]=event.nativeEvent.touches;
 if(!a)return;
 return b?{x:(a.pageX+b.pageX)/2,y:(a.pageY+b.pageY)/2,distance:Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY)}
  :{x:a.pageX,y:a.pageY,distance:0};
}

export function PreviewGestures({overlay,children,width,height,enabled,zoomable=true,onCompare}:{
 overlay?:ReactNode;children:ReactNode;width:number;height:number;enabled:boolean;zoomable?:boolean;onCompare:(active:boolean)=>void;
}){
 const t=useTranslation();
 const transform=useSharedValue(initial);
 const current=useRef(initial);
 const start=useRef<{gesture:NonNullable<ReturnType<typeof touchGeometry>>;transform:Transform}|undefined>(undefined);
 const hold=useRef<{kind:'idle'|'comparing'}|{kind:'waiting';timer:ReturnType<typeof setTimeout>}>({kind:'idle'});
 const animated=useAnimatedStyle(()=>({transform:[
  {translateX:transform.value.x},{translateY:transform.value.y},{scale:transform.value.scale},
 ]}));
 function endHold(){
  if(hold.current.kind==='waiting')clearTimeout(hold.current.timer);
  if(hold.current.kind==='comparing')onCompare(false);
  hold.current={kind:'idle'};
 }
 useEffect(()=>()=>{
  if(hold.current.kind==='waiting')clearTimeout(hold.current.timer);
 },[]);
 const endHoldLatest=useLatest(endHold);
 useEffect(()=>{
  if(!enabled)endHoldLatest.current();
 },[enabled,endHoldLatest]);
 useEffect(()=>{
  if(enabled&&zoomable)return;
  transform.set(initial);
  current.current=initial;
 },[enabled,zoomable,transform]);
 return <>
  <Animated.View style={[StyleSheet.absoluteFill,animated]}>{children}</Animated.View>
  {enabled&&<View style={StyleSheet.absoluteFill} accessibilityLabel={t('Mantén pulsado para comparar y pellizca para ampliar')}
   onStartShouldSetResponder={()=>true}
   onResponderGrant={event=>{
    const gesture=touchGeometry(event);
    if(!gesture)return;
    start.current={gesture,transform:current.current};
    if(gesture.distance===0)hold.current={kind:'waiting',timer:setTimeout(()=>{hold.current={kind:'comparing'};haptic('tap');onCompare(true);},220)};
   }}
   onResponderMove={event=>{
    const next=touchGeometry(event);
    const first=start.current;
    if(!next||!first)return;
    if((next.distance===0)!==(first.gesture.distance===0)){
     endHold();start.current={gesture:next,transform:current.current};return;
    }
    const dx=next.x-first.gesture.x,dy=next.y-first.gesture.y;
    if(Math.hypot(dx,dy)>5||next.distance>0)endHold();
    if(!zoomable)return;
    const scale=next.distance>0?clamp(first.transform.scale*next.distance/Math.max(1,first.gesture.distance),1,5):first.transform.scale;
    const xBound=width*(scale-1)/2,yBound=height*(scale-1)/2;
    const value={scale,x:clamp(first.transform.x+dx,-xBound,xBound),y:clamp(first.transform.y+dy,-yBound,yBound)};
    current.current=value;
    transform.set(value);
   }}
   onResponderRelease={endHold}
   onResponderTerminate={endHold}/>}
  {overlay&&<Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill,animated]}>{overlay}</Animated.View>}
 </>;
}
