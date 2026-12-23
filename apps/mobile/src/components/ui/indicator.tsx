import {useLayoutEffect,useRef} from 'react';
import type {LayoutChangeEvent,ViewStyle} from 'react-native';
import Animated,{useAnimatedStyle,useSharedValue,withSpring,withTiming} from 'react-native-reanimated';
import {useLatest} from '../../lib/use-latest';
import {C} from '../../theme/theme';
import {dur,spring} from './motion';

const unit=100;

/**
 * Tracks where each option of a row sits, so one underline can slide between them. Pass `measure(key)`
 * to the `onLayout` of every option. `inset` leaves out the padding on each side of the label.
 */
export function useIndicator(selected:string|undefined,inset=0){
 const frames=useRef(new Map<string,{x:number;width:number}>());
 const placed=useRef(false);
 const x=useSharedValue(0),width=useSharedValue(0),shown=useSharedValue(0);
 function move(key:string|undefined){
  const frame=key===undefined?undefined:frames.current.get(key);
  if(!frame){
   placed.current=false;
   shown.set(withTiming(0,{duration:dur.fast}));
   return;
  }
  // The first position is not a change of selection, so the line appears there instead of flying in.
  if(placed.current){
   x.set(withSpring(frame.x,spring.snappy));
   width.set(withSpring(frame.width,spring.snappy));
  }else{x.set(frame.x);width.set(frame.width);}
  placed.current=true;
  shown.set(withTiming(1,{duration:dur.fast}));
 }
 const latest=useLatest({selected,move});
 useLayoutEffect(()=>{latest.current.move(selected);},[selected,latest]);
 const measure=(key:string)=>(event:LayoutChangeEvent)=>{
  const {x:left,width:size}=event.nativeEvent.layout;
  frames.current.set(key,{x:left+inset,width:size-inset*2});
  if(latest.current.selected===key)latest.current.move(key);
 };
 const style=useAnimatedStyle(()=>({opacity:shown.get(),transform:[{translateX:x.get()},{scaleX:width.get()/unit}]}));
 return {measure,style};
}

export function Indicator({style,bottom=0,height=1.5}:{style:ReturnType<typeof useIndicator>['style'];bottom?:number;height?:number}){
 return <Animated.View pointerEvents="none" style={[line,{bottom,height},style]}/>;
}
const line:ViewStyle={position:'absolute',left:0,width:unit,backgroundColor:C.amber,transformOrigin:'left'};
