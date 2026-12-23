import {useEffect,type ReactNode} from 'react';
import type {StyleProp,ViewStyle} from 'react-native';
import Animated,{useAnimatedStyle,useReducedMotion,useSharedValue,withTiming} from 'react-native-reanimated';
import {dur,ease} from './motion';

/** Fades its children in when it mounts. Give it a key to play again when the content changes. */
export function Appear({children,style,rise=0,duration=dur.base}:{children:ReactNode;style?:StyleProp<ViewStyle>;rise?:number;duration?:number}){
 const shown=useSharedValue(0);
 const distance=useReducedMotion()?0:rise;
 useEffect(()=>{shown.set(withTiming(1,{duration,easing:ease.out}));},[shown,duration]);
 const animated=useAnimatedStyle(()=>({opacity:shown.get(),transform:[{translateY:distance*(1-shown.get())}]}));
 return <Animated.View style={[style,animated]}>{children}</Animated.View>;
}
