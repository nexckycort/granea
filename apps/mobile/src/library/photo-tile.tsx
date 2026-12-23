import {useEffect,useRef,type ComponentRef,type ReactNode} from 'react';
import {StyleSheet,View,type ViewStyle} from 'react-native';
import {Check} from 'lucide-react-native';
import Animated,{useAnimatedStyle,useReducedMotion,useSharedValue,withSpring,withTiming} from 'react-native-reanimated';
import {haptic} from '../components/ui/haptics';
import {dur,spring} from '../components/ui/motion';
import {Press} from '../components/ui/press';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import type {Origin} from '../editor/flight';

type Props={
 name:string;children:ReactNode;footer?:ReactNode;style?:ViewStyle;checked?:boolean;selecting?:boolean;
 /** Opens the photo, or marks it while photos are being selected. */
 press:(from?:Origin)=>void;
 /** Starts a selection with this photo. */
 select?:()=>void;
};

/** A photo of the library. `children` is the image and `footer` stays below it, outside the selection. */
export function PhotoTile({name,children,footer,style,press,select,checked=false,selecting=false}:Props){
 const t=useTranslation();
 const start=selecting?undefined:select;
 const picture=useRef<ComponentRef<typeof View>>(null);
 function open(){
  if(selecting||!picture.current){press();return;}
  picture.current.measureInWindow((x,y,width,height)=>press({x,y,width,height}));
 }
 function hold(){
  if(start){haptic('hold');start();}
  else{haptic('tap');open();}
 }
 return <Press accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected:checked}}
  accessibilityHint={start?t('Toca para editar o mantén pulsado para seleccionar.'):undefined}
  accessibilityActions={start?[{name:'select',label:t('Seleccionar fotos')}]:undefined}
  onAccessibilityAction={event=>{if(event.nativeEvent.actionName==='select')start?.();}}
  haptic={selecting?'tap':undefined} onPress={open}
  // Always set: if it went away while the finger is down, letting go would count as a tap and undo the selection.
  onLongPress={select&&hold}>
  <View ref={picture} collapsable={false}><Picture style={style} marked={checked} selecting={selecting}>{children}</Picture></View>
  {footer}
 </Press>;
}

function Picture({children,style,marked,selecting}:{children:ReactNode;style?:ViewStyle;marked:boolean;selecting:boolean}){
 const selected=useSharedValue(marked?1:0);
 const reduced=useReducedMotion();
 useEffect(()=>{selected.set(withSpring(marked?1:0,spring.gentle));},[marked,selected]);
 const mat=useAnimatedStyle(()=>({opacity:Math.min(1,selected.get()*3)}));
 const image=useAnimatedStyle(()=>({transform:[{scale:reduced?1:1-.08*selected.get()}]}));
 return <View style={[styles.frame,style]}>
  <Animated.View style={[StyleSheet.absoluteFill,styles.mat,mat]}/>
  <Animated.View style={image}>{children}</Animated.View>
  {selecting&&<Mark checked={marked}/>}
 </View>;
}

function Mark({checked}:{checked:boolean}){
 const shown=useSharedValue(0),filled=useSharedValue(checked?1:0);
 useEffect(()=>{shown.set(withTiming(1,{duration:dur.fast}));},[shown]);
 useEffect(()=>{filled.set(checked?withSpring(1,spring.bouncy):withTiming(0,{duration:dur.fast}));},[checked,filled]);
 const ring=useAnimatedStyle(()=>({opacity:shown.get()}));
 const badge=useAnimatedStyle(()=>({opacity:Math.min(1,filled.get()*2),transform:[{scale:.6+.4*filled.get()}]}));
 return <Animated.View pointerEvents="none" style={[styles.mark,ring]}>
  <Animated.View style={[styles.badge,badge]}><Check size={15} strokeWidth={2.4} color={C.black}/></Animated.View>
 </Animated.View>;
}

const styles=StyleSheet.create({
 frame:{overflow:'hidden'},
 mat:{backgroundColor:C.amber},
 mark:{position:'absolute',top:7,right:7,width:24,height:24,borderRadius:12,borderWidth:1.5,borderColor:C.paper,backgroundColor:'#0005'},
 badge:{position:'absolute',top:-1.5,left:-1.5,width:24,height:24,borderRadius:12,backgroundColor:C.amber,alignItems:'center',justifyContent:'center'},
});
