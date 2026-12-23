import {useEffect,useRef,type ReactNode} from 'react';
import Animated,{Easing,useAnimatedStyle,useSharedValue,withTiming} from 'react-native-reanimated';
import { View, Text, Pressable, StyleSheet, ScrollView, Switch, ViewStyle, TextStyle } from 'react-native';
import { Modal } from './dialog';
import Slider from '@react-native-community/slider';
import {ChevronLeft,ChevronRight,X, type LucideIcon} from 'lucide-react-native';
import { useTranslation } from '../../i18n/language-provider';
import {C,R} from '../../theme/theme';
export function Txt({children,size=15,color=C.ink,weight='400',style,lines}:{children:ReactNode;size?:number;color?:string;weight?:TextStyle['fontWeight'];style?:TextStyle;lines?:number}){
 return <Text numberOfLines={lines} style={[{color,fontSize:size,fontFamily:weight==='600'||weight==='700'?'Inter_600SemiBold':'Inter_400Regular'},style]}>{children}</Text>;
}
export function Brand({size=36}:{size?:number}){return <Text style={{fontFamily:'InstrumentSerif_400Regular_Italic',fontSize:size,color:C.paper,letterSpacing:-1.9}}>granea.</Text>;}
export function Title({children,size=34,color=C.paper,style}:{children:ReactNode;size?:number;color?:string;style?:TextStyle}){
 return <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.6} style={[{fontFamily:'InstrumentSerif_400Regular_Italic',fontSize:size,color,letterSpacing:-.8},style]}>{children}</Text>;
}
export function IconButton({icon:Icon,onPress,label,disabled=false,size=21,color=C.ink,fill=false}:{icon:LucideIcon;onPress:()=>void;label:string;disabled?:boolean;size?:number;color?:string;fill?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({pressed})=>({width:44,height:44,alignItems:'center',justifyContent:'center',opacity:disabled?.35:pressed?.65:1,borderRadius:22})}><Icon size={size} color={color} strokeWidth={1.65} fill={fill?color:'none'}/></Pressable>;
}
export function Button({children,onPress,secondary=false,disabled=false,icon:Icon,style}:{children:ReactNode;onPress:()=>void;secondary?:boolean;disabled?:boolean;icon?:LucideIcon;style?:ViewStyle}){
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>[{minHeight:49,borderRadius:R.medium,backgroundColor:secondary?C.raised:C.paper,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:9,opacity:disabled?.45:pressed?.8:1,paddingHorizontal:16},style]}>{Icon&&<Icon size={19} color={secondary?C.ink:C.black} strokeWidth={1.8}/>}<Txt weight="600" color={secondary?C.ink:C.black}>{children}</Txt></Pressable>;
}
export function Header({title,back,right}:{title:string;back?:()=>void;right?:ReactNode}){
 const t = useTranslation();
 return <View style={s.header}><View style={{width:70,alignItems:'flex-start'}}>{back&&<IconButton icon={ChevronLeft} label={t('Volver')} onPress={back}/>}</View><Title size={27} style={{flex:1,textAlign:'center'}}>{title}</Title><View style={{width:70,alignItems:'flex-end'}}>{right}</View></View>;
}
export function Segments<T extends string>({items,value,onChange,underline=false}:{items:readonly T[];value:T;onChange:(v:T)=>void;underline?:boolean}){
 const t = useTranslation();
 return <View style={{flexDirection:'row',backgroundColor:underline?'transparent':C.surface,borderRadius:10,padding:underline?0:3,gap:3}}>{items.map(i=><Pressable key={i} accessibilityRole="button" accessibilityState={{selected:value===i}} onPress={()=>onChange(i)} style={{flex:1,paddingVertical:10,alignItems:'center',borderRadius:8,backgroundColor:!underline&&value===i?C.paper:'transparent',borderBottomWidth:underline?(value===i?1.5:0):0,borderBottomColor:C.amber}}><Txt size={13} weight={value===i?'600':'400'} color={value===i?(underline?C.amber:C.black):C.muted}>{t(i)}</Txt></Pressable>)}</View>;
}
export function Chips<T extends string>({items,value,onChange}:{items:readonly T[];value:T;onChange:(v:T)=>void}){
 const t = useTranslation();
 return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:18,paddingVertical:2}}>{items.map(i=><Pressable key={i} accessibilityRole="button" accessibilityState={{selected:value===i}} onPress={()=>onChange(i)} style={{minHeight:40,justifyContent:'center',borderBottomWidth:1.5,borderBottomColor:value===i?C.amber:'transparent'}}><Txt size={14} color={value===i?C.amber:C.muted} weight={value===i?'600':'400'}>{t(i)}</Txt></Pressable>)}</ScrollView>;
}
export function Control({name,value,onChange,min=-100,max=100,step=1,format,resetValue=0}:{name:string;value:number;onChange:(v:number)=>void;min?:number;max?:number;step?:number;resetValue?:number;format?:(v:number)=>string}){
 const t=useTranslation();
 const previousTap=useRef<number|null>(null);
 const reset=()=>{previousTap.current=null;onChange(Math.min(max,Math.max(min,resetValue)));};
 return <View style={{minHeight:55}}><View><View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Txt size={14}>{name}</Txt><Pressable accessibilityHint={t('Toca dos veces para restablecer')} onLongPress={reset} onPress={()=>{const now=Date.now();if(previousTap.current!==null&&now-previousTap.current<300)reset();else previousTap.current=now;}}><Txt size={14} color={C.amber} style={{fontVariant:['tabular-nums']}}>{format?format(value):value>0?'+'+Math.round(value):Math.round(value)}</Txt></Pressable></View><Slider accessibilityLabel={name} style={{height:34,marginHorizontal:-10}} minimumValue={min} maximumValue={max} step={step} value={value} minimumTrackTintColor={C.amber} maximumTrackTintColor={C.faint} thumbTintColor={C.paper} onValueChange={onChange}/></View></View>;
}
export function Row({title,subtitle,icon:Icon,right,onPress,divider=true}:{title:string;subtitle?:string;icon?:LucideIcon;right?:ReactNode;onPress?:()=>void;divider?:boolean}){
 return <Pressable disabled={!onPress} accessibilityLabel={onPress?title:undefined} accessibilityHint={onPress?subtitle:undefined} accessibilityRole={onPress?'button':undefined} onPress={onPress} style={{flexDirection:'row',gap:13,alignItems:'center',minHeight:56,paddingHorizontal:13,paddingVertical:10,borderBottomWidth:divider?StyleSheet.hairlineWidth:0,borderBottomColor:C.line}}>{Icon&&<Icon color={C.ink} size={21} strokeWidth={1.5}/>}<View style={{flex:1,gap:4}}><Txt>{title}</Txt>{subtitle&&<Txt size={12} color={C.muted}>{subtitle}</Txt>}</View>{right??(onPress?<ChevronRight color={C.muted} size={17}/>:null)}</Pressable>;
}
export function Group({children,style}:{children:ReactNode;style?:ViewStyle}){return <View style={[{backgroundColor:C.surface,borderRadius:14,overflow:'hidden'},style]}>{children}</View>;}
// The scrim fades with the native window while only the panel slides, so no shade travels across the screen.
export function Sheet({visible,title,onClose,onDismiss,children}:{visible:boolean;onDismiss?:()=>void;title:string;onClose:()=>void;children:ReactNode}){
 const t = useTranslation();
 return <Modal visible={visible} onDismiss={onDismiss} transparent animationType="fade" onRequestClose={onClose}><View style={s.scrim}><Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Cerrar')} style={{flex:1}}/><SheetPanel><View style={s.handle}/><View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:12}}><Title size={32} style={{flexShrink:1}}>{title}</Title><IconButton icon={X} label={t('Cerrar')} onPress={onClose}/></View>{children}</SheetPanel></View></Modal>;
}
function SheetPanel({children}:{children:ReactNode}){
 const offset=useSharedValue(100);
 useEffect(()=>{offset.set(withTiming(0,{duration:280,easing:Easing.out(Easing.cubic)}));},[offset]);
 const slide=useAnimatedStyle(()=>({transform:[{translateY:`${offset.get()}%`}]}));
 return <Animated.View style={[s.panel,slide]}>{children}</Animated.View>;
}
export function Toggle({value,onChange,label}:{value:boolean;onChange:(v:boolean)=>void;label?:string}){return <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{true:C.amber,false:C.line}} thumbColor={value?C.paper:C.muted}/>;}
export function TabBar({items,active,onChange}:{items:{name:string;icon:LucideIcon;action?:"primary"|"secondary"}[];active:string;onChange:(v:string)=>void}){
 const t = useTranslation();
 return <View style={{flexDirection:'row',justifyContent:'space-around',alignItems:'center',borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,paddingVertical:8,minHeight:64,backgroundColor:C.bg}}>{items.map(({name,icon:Icon,action})=><Pressable key={name} accessibilityRole={action?"button":"tab"} accessibilityLabel={t(name)} accessibilityState={action?undefined:{selected:active===name}} onPress={()=>onChange(name)} style={{flex:1,alignItems:'center',justifyContent:'center',gap:4,minHeight:46}}>{action==="primary"?<View style={{width:43,height:43,borderRadius:24,backgroundColor:C.amber,alignItems:'center',justifyContent:'center'}}><Icon size={23} color={C.black} strokeWidth={1.7}/></View>:<><Icon size={22} color={active===name?C.amber:C.ink} strokeWidth={1.6}/><Text adjustsFontSizeToFit numberOfLines={1} style={{fontFamily:'InstrumentSerif_400Regular',fontSize:16,color:active===name?C.amber:C.ink,borderBottomWidth:active===name?1.5:0,borderBottomColor:C.amber}}>{t(name)}</Text></>}</Pressable>)}</View>;
}
export const s=StyleSheet.create({
 scrim:{flex:1,justifyContent:'flex-end',backgroundColor:'#0009'},
 panel:{backgroundColor:C.panel,borderTopLeftRadius:25,borderTopRightRadius:25,padding:19,paddingBottom:40,maxHeight:'88%',borderWidth:1,borderColor:C.line},
 handle:{width:36,height:4,backgroundColor:C.faint,borderRadius:4,alignSelf:'center',marginBottom:8},
 header:{height:54,paddingHorizontal:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},screen:{flex:1,backgroundColor:C.bg},page:{paddingHorizontal:18,paddingBottom:24,gap:16},textInput:{backgroundColor:C.raised,borderRadius:9,padding:13,color:C.ink,borderWidth:1,borderColor:C.line,fontSize:15}});
