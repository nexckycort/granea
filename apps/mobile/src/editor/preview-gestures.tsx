import React,{useEffect,useLayoutEffect,useRef,type ReactNode} from 'react';
import {StyleSheet,View,type GestureResponderEvent} from 'react-native';
import Animated,{cancelAnimation,useAnimatedStyle,useSharedValue,withDecay,withSpring} from 'react-native-reanimated';
import {haptic} from '../components/ui/haptics';
import {spring} from '../components/ui/motion';
import {useTranslation} from '../i18n/language-provider';
import {useLatest} from '../lib/use-latest';
import {bounds,landing,pan,pinch,settled,toggled,unzoomed,type Zoom} from './zoom';

type Touch={x:number;y:number;distance:number;time:number};
type Gesture={
 /** Page position of the center of the frame, which does not move with the photo. */
 center:{x:number;y:number};
 from:Touch;zoom:Zoom;now:Zoom;
 /** The last two positions, for the speed the photo leaves the finger with. */
 last:Touch;before:Touch;
 tap:boolean;
};
const doubleTap={time:280,distance:24};

/** In points of the frame, which the screen shows `shrink` times as large. */
function touchOf(event:GestureResponderEvent,center:{x:number;y:number},shrink:number):Touch|undefined{
 const {touches:[a,b],timestamp:time}=event.nativeEvent;
 if(!a)return undefined;
 const x=b?(a.pageX+b.pageX)/2:a.pageX,y=b?(a.pageY+b.pageY)/2:a.pageY;
 return {x:(x-center.x)/shrink,y:(y-center.y)/shrink,distance:b?Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY):0,time};
}

export function PreviewGestures({overlay,children,width,height,shrink,enabled,zoomable=true,onCompare,onTap}:{
 /** One tap that no second one follows, as a place of the frame from 0 to 1. */onTap?:(x:number,y:number)=>void;
 overlay?:ReactNode;children:ReactNode;width:number;height:number;shrink:number;enabled:boolean;zoomable?:boolean;onCompare:(active:boolean)=>void;
}){
 const t=useTranslation();
 const scale=useSharedValue(1),x=useSharedValue(0),y=useSharedValue(0);
 const gesture=useRef<Gesture|undefined>(undefined);
 const lastTap=useRef<Touch|undefined>(undefined);
 const single=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const hold=useRef<{kind:'idle'|'comparing'}|{kind:'waiting';timer:ReturnType<typeof setTimeout>}>({kind:'idle'});
 const animated=useAnimatedStyle(()=>({transform:[{translateX:x.get()},{translateY:y.get()},{scale:scale.get()}]}));
 const frame={width,height};
 function endHold(){
  if(hold.current.kind==='waiting')clearTimeout(hold.current.timer);
  if(hold.current.kind==='comparing')onCompare(false);
  hold.current={kind:'idle'};
 }
 function place(next:Zoom){scale.set(next.scale);x.set(next.x);y.set(next.y);}
 function spread(next:Zoom){
  scale.set(withSpring(next.scale,spring.gentle));
  x.set(withSpring(next.x,spring.gentle));
  y.set(withSpring(next.y,spring.gentle));
 }
 useEffect(()=>()=>{
  if(hold.current.kind==='waiting')clearTimeout(hold.current.timer);
  clearTimeout(single.current);
 },[]);
 const latest=useLatest({endHold,spread,onTap});
 useEffect(()=>{
  if(!enabled)latest.current.endHold();
 },[enabled,latest]);
 useEffect(()=>{
  if(enabled&&zoomable)return;
  gesture.current=undefined;
  latest.current.spread(unzoomed);
 },[enabled,zoomable,latest]);
 // A new crop or window size changes the frame, and the same part of the photo stays in view.
 const size=useRef(frame);
 useLayoutEffect(()=>{
  const old=size.current;
  size.current={width,height};
  if(old.width===width&&old.height===height)return;
  gesture.current=undefined;
  x.set(x.get()*width/old.width);
  y.set(y.get()*height/old.height);
 },[width,height,x,y]);

 function grant(event:GestureResponderEvent){
  const {pageX,pageY,locationX,locationY}=event.nativeEvent;
  const center={x:pageX+(width/2-locationX)*shrink,y:pageY+(height/2-locationY)*shrink};
  const from=touchOf(event,center,shrink);
  if(!from)return;
  // Touching the photo catches it wherever its last movement had taken it.
  for(const value of [scale,x,y])cancelAnimation(value);
  const zoom={scale:scale.get(),x:x.get(),y:y.get()};
  gesture.current={center,from,zoom,now:zoom,last:from,before:from,tap:from.distance===0};
  if(from.distance===0)hold.current={kind:'waiting',timer:setTimeout(()=>{hold.current={kind:'comparing'};haptic('tap');onCompare(true);},220)};
 }
 function move(event:GestureResponderEvent){
  const current=gesture.current;
  const next=current&&touchOf(event,current.center,shrink);
  if(!current||!next)return;
  // Adding or lifting a finger starts again from here, so the photo does not jump between both centers.
  if((next.distance===0)!==(current.from.distance===0)){
   endHold();
   gesture.current={...current,from:next,zoom:current.now,last:next,before:next,tap:false};
   return;
  }
  const dx=next.x-current.from.x,dy=next.y-current.from.y;
  if(Math.hypot(dx,dy)>5||next.distance>0){endHold();current.tap=false;}
  current.before=current.last;current.last=next;
  if(!zoomable)return;
  if(next.distance>0)current.now=pinch(current.zoom,next.distance/Math.max(1,current.from.distance),current.from,next);
  else if(current.zoom.scale>1)current.now=pan(current.zoom,dx,dy,frame);
  else return;
  place(current.now);
 }
 function release(event:GestureResponderEvent){
  const comparing=hold.current.kind==='comparing';
  endHold();
  const current=gesture.current;
  gesture.current=undefined;
  clearTimeout(single.current);
  if(!current||!zoomable)return;
  if(current.tap&&!comparing){tap(current,event.nativeEvent.timestamp);return;}
  lastTap.current=undefined;
  settle(current);
 }
 function tap(current:Gesture,time:number){
  const at=current.from,previous=lastTap.current;
  if(previous&&time-previous.time<doubleTap.time&&Math.hypot(at.x-previous.x,at.y-previous.y)<doubleTap.distance){
   lastTap.current=undefined;
   haptic('tick');
   spread(toggled(current.now,frame,at));
   return;
  }
  lastTap.current={...at,time};
  if(onTap){
   const u=(at.x-current.now.x)/current.now.scale/width+.5,v=(at.y-current.now.y)/current.now.scale/height+.5;
   single.current=setTimeout(()=>latest.current.onTap?.(u,v),doubleTap.time);
  }
  // The touch may have caught the photo on its way back to the frame.
  settle(current);
 }
 function settle({now,from,last,before}:Gesture){
  const target=settled(now,frame,last);
  if(target.scale!==now.scale){spread(target);return;}
  const limit=bounds(now.scale,frame);
  const elapsed=last.time-before.time;
  const speed=(axis:'x'|'y')=>from.distance===0&&elapsed>0&&elapsed<60?(last[axis]-before[axis])/elapsed*1000:0;
  for(const [value,axis] of [[x,'x'],[y,'y']] as const){
   const velocity=speed(axis);
   const next=landing(now[axis],velocity,limit[axis]);
   if(next.kind==='edge')value.set(withSpring(next.at,{...spring.gentle,velocity:next.velocity}));
   else if(next.kind==='glide')value.set(withDecay({velocity}));
  }
 }
 function cancel(){
  endHold();
  const current=gesture.current;
  gesture.current=undefined;
  if(current&&zoomable)spread(settled(current.now,frame,current.last));
 }
 return <>
  <Animated.View style={[StyleSheet.absoluteFill,animated]}>{children}</Animated.View>
  {enabled&&<View style={StyleSheet.absoluteFill} accessibilityLabel={t('Mantén pulsado para comparar y pellizca para ampliar')}
   onStartShouldSetResponder={()=>true}
   onResponderGrant={grant} onResponderMove={move} onResponderRelease={release} onResponderTerminate={cancel}/>}
  {overlay&&<Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill,animated]}>{overlay}</Animated.View>}
 </>;
}
