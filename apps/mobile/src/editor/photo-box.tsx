import {useLayoutEffect,useRef,useState,type ComponentRef,type ReactNode} from 'react';
import {StyleSheet,View} from 'react-native';
import Animated,{cubicBezier,useAnimatedStyle,useReducedMotion,useSharedValue} from 'react-native-reanimated';
import {dur} from '../components/ui/motion';
import {C} from '../theme/theme';
import type {Flight} from './flight';
import {flown,takeoff} from './flight-path';

/**
 * The photo of the editor. Its canvas keeps one size, and a panel that opens only scales and lifts it.
 * Resizing the canvas instead shows black or stale frames, because its Android surface follows late.
 * With a `flight` it also travels between here and its thumbnail in the library.
 */
export function PhotoBox({width,height,scale,lift,open,flight,children}:{
 width:number;height:number;scale:number;lift:number;/** Whether a panel covers the lower part. */open:boolean;flight?:Flight;children:ReactNode;
}){
 const reduced=useReducedMotion();
 // Only a panel travels. A new crop or window size applies at once.
 const [last,setLast]=useState({open,scale,lift,travels:false});
 if(last.open!==open||last.scale!==scale||last.lift!==lift)setLast({open,scale,lift,travels:last.open!==open});
 // A CSS transition starts with the same native commit as the panel, however busy JavaScript is after it.
 const panel={transform:[{translateY:-lift},{scale}],transitionProperty:'transform' as const,transitionDuration:last.travels&&!reduced?dur.sheet:0,transitionTimingFunction:settle};
 const frame=useRef<ComponentRef<typeof View>>(null);
 const start=useSharedValue({x:0,y:0,scale:1,cropX:1,cropY:1});
 useLayoutEffect(()=>{
  if(!flight)return;
  frame.current?.measureInWindow((x,top,w,h)=>{
   start.set(takeoff(flight.origin,{x,y:top,width:w,height:h}));
   flight.aimed();
  });
 },[flight,width,height,start]);
 const progress=flight?.progress;
 const place=useAnimatedStyle(()=>{
  const at=progress?progress.get():1,path=flown(start.get(),at,scale,-lift);
  // Android gives a canvas no surface while its view is fully transparent, and it would take off empty.
  return {opacity:at>0?1:.01,transform:[{translateX:path.x},{translateY:path.y},{scaleX:path.scale*path.cropX},{scaleY:path.scale*path.cropY}]};
 });
 // The frame squeezes to the shape of the thumbnail, and the photo inside undoes it, so it is cropped and not squashed.
 const steady=useAnimatedStyle(()=>{
  const at=progress?progress.get():1,path=flown(start.get(),at,scale,-lift);
  return {transform:[{scaleX:1/path.cropX},{scaleY:1/path.cropY}]};
 });
 return <View ref={frame} collapsable={false}><Animated.View style={panel}><Animated.View style={[styles.box,{width,height},place]}><Animated.View style={[{width,height},steady]}>{children}</Animated.View></Animated.View></Animated.View></View>;
}

const settle=cubicBezier(.22,.8,.36,1);
const styles=StyleSheet.create({box:{overflow:'hidden',backgroundColor:C.surface}});
