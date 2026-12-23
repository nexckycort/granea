import {useEffect} from 'react';
import {StyleSheet,View,type ViewStyle} from 'react-native';
import Animated,{useAnimatedStyle,useSharedValue,withTiming} from 'react-native-reanimated';
import {C} from '../../theme/theme';
import {dur,ease} from './motion';

/** The filled part of a progress track. `value` goes from 0 to 1. */
export function Fill({value,color}:{value:number;color:string}){
 const filled=useSharedValue(value);
 useEffect(()=>{filled.set(withTiming(value,{duration:dur.sheet,easing:ease.inOut}));},[filled,value]);
 const animated=useAnimatedStyle(()=>({transform:[{scaleX:filled.get()}]}));
 return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,styles.fill,{backgroundColor:color},animated]}/>;
}

export function ProgressBar({value,label,style}:{value:number;label:string;style?:ViewStyle}){
 return <View accessible accessibilityRole="progressbar" accessibilityLabel={label}
  accessibilityValue={{min:0,max:100,now:Math.round(value*100)}} style={[styles.track,style]}>
  <Fill value={value} color={C.sand}/>
 </View>;
}

const styles=StyleSheet.create({
 fill:{transformOrigin:'left'},
 track:{height:4,borderRadius:4,overflow:'hidden',backgroundColor:C.line},
});
