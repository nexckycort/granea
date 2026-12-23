import {useEffect,useRef,useState,type ReactNode} from 'react';
import {StyleSheet,View,type ViewStyle} from 'react-native';
import {Check} from 'lucide-react-native';
import Animated,{useAnimatedStyle,useReducedMotion,useSharedValue,withSpring,withTiming} from 'react-native-reanimated';
import {haptic} from '../components/ui/haptics';
import {dur,spring} from '../components/ui/motion';
import {Press} from '../components/ui/press';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';

/** A photo of the library. `children` is the image and `footer` stays below it, outside the selection. */
export function PhotoTile({name,children,footer,style,tap,edit,menu,checked=false,selecting=false}:{
 name:string;children:ReactNode;footer?:ReactNode;style?:ViewStyle;tap:()=>void;edit?:()=>void;menu?:()=>void;checked?:boolean;selecting?:boolean;
}){
 const t=useTranslation();
 const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 // A second tap opens the photo, so the selection itself waits. The mark answers the first tap at once.
 const [early,setEarly]=useState<boolean>();
 const marked=early??checked;
 function clear(){clearTimeout(timer.current);timer.current=undefined;setEarly(undefined);}
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 function press(){
  if(!edit){tap();return;}
  if(timer.current!==undefined){clear();edit();return;}
  haptic('tap');
  setEarly(!checked);
  timer.current=setTimeout(()=>{clear();tap();},270);
 }
 return <Press accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected:checked}}
  accessibilityHint={edit?t('Toca para seleccionar, toca dos veces para editar o mantén pulsado para ver opciones.'):undefined}
  accessibilityActions={edit?[{name:'edit',label:t('Editar')}]:undefined}
  onAccessibilityAction={event=>{if(event.nativeEvent.actionName==='edit')edit?.();}}
  onPress={press} onLongPress={menu?()=>{clear();haptic('hold');menu();}:undefined}>
  <Picture style={style} marked={marked} selecting={selecting||marked}>{children}</Picture>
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
