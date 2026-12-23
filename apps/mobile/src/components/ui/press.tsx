import type {ReactNode} from 'react';
import {Pressable,StyleSheet,type GestureResponderEvent,type PressableProps,type StyleProp,type ViewStyle} from 'react-native';
import Animated,{useAnimatedStyle,useReducedMotion,useSharedValue,withSpring,withTiming} from 'react-native-reanimated';
import {haptic,type Haptic} from './haptics';
import {dur,spring} from './motion';

const AnimatedPressable=Animated.createAnimatedComponent(Pressable);

type PressProps=Omit<PressableProps,'style'|'children'>&{
 children?:ReactNode;
 style?:StyleProp<ViewStyle>;
 scale?:number;
 /** Opacity while pressed. */
 dim?:number;
 /** Opacity while disabled. */
 faded?:number;
 haptic?:Haptic;
};

/**
 * Touchable that answers on the UI thread, without rendering React. It has no Android ripple because
 * the ripple shader compiles on the first touch and drops that frame.
 */
export function Press({children,style,scale=.97,dim=.85,faded=.4,haptic:kind,onPress,onPressIn,onPressOut,disabled,...props}:PressProps){
 const pressed=useSharedValue(0);
 const reduced=useReducedMotion();
 const rest=disabled?faded:1;
 const target=reduced?1:scale;
 const animated=useAnimatedStyle(()=>({
  opacity:rest*(1-(1-dim)*pressed.get()),
  transform:[{scale:1-(1-target)*pressed.get()}],
 }));
 return <AnimatedPressable {...props} disabled={disabled} style={[style,animated]}
  onPressIn={(event:GestureResponderEvent)=>{pressed.set(withTiming(1,{duration:dur.instant}));onPressIn?.(event);}}
  onPressOut={(event:GestureResponderEvent)=>{pressed.set(withSpring(0,spring.snappy));onPressOut?.(event);}}
  onPress={onPress&&((event:GestureResponderEvent)=>{if(kind)haptic(kind);onPress(event);})}>{children}</AnimatedPressable>;
}

/** Full-width rows light up instead of shrinking, which would detach them from their group. */
export function PressRow({children,style,onPressIn,onPressOut,...props}:Omit<PressProps,'scale'|'dim'|'faded'|'haptic'>){
 const pressed=useSharedValue(0);
 const light=useAnimatedStyle(()=>({opacity:pressed.get()}));
 return <Pressable {...props} style={style}
  onPressIn={event=>{pressed.set(withTiming(1,{duration:dur.instant}));onPressIn?.(event);}}
  onPressOut={event=>{pressed.set(withTiming(0,{duration:dur.base}));onPressOut?.(event);}}>
  <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,styles.light,light]}/>
  {children}
 </Pressable>;
}

const styles=StyleSheet.create({light:{backgroundColor:'#FFFFFF0D'}});
