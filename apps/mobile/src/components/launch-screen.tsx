import {useEffect} from 'react';
import {ActivityIndicator,StyleSheet,View} from 'react-native';
import Animated,{useAnimatedStyle,useSharedValue,withDelay,withTiming} from 'react-native-reanimated';
import {C} from '../theme/theme';
import {Appear} from './ui/appear';
import {dur} from './ui/motion';
import {Brand} from './ui/ui';

/** Shown while the library loads. The spinner only appears when loading takes long enough to need one. */
export function LaunchScreen(){
 const waiting=useSharedValue(0);
 useEffect(()=>{waiting.set(withDelay(400,withTiming(1,{duration:dur.base})));},[waiting]);
 const spinner=useAnimatedStyle(()=>({opacity:waiting.get()}));
 return <View style={styles.screen}>
  <Appear duration={dur.fast}><Brand size={51}/></Appear>
  <Animated.View style={[styles.spinner,spinner]}><ActivityIndicator color={C.sand}/></Animated.View>
 </View>;
}

const styles=StyleSheet.create({
 screen:{flex:1,backgroundColor:C.bg,alignItems:'center',justifyContent:'center'},
 // Out of the flow, so the name stays centered when the spinner arrives.
 spinner:{position:'absolute',top:'50%',marginTop:52},
});
