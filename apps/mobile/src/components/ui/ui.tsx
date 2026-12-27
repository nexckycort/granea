import {useEffect,useState,type ReactNode} from 'react';
import Animated,{useAnimatedStyle,useSharedValue,withSpring} from 'react-native-reanimated';
import { ActivityIndicator, View, Text, StyleSheet, ScrollView, Switch, ViewStyle, TextStyle } from 'react-native';
import {ChevronLeft,ChevronRight,type LucideIcon} from 'lucide-react-native';
import { useTranslation } from '../../i18n/language-provider';
import {C,R} from '../../theme/theme';
import {Indicator,useIndicator} from './indicator';
import {haptic,type Haptic} from './haptics';
import {spring} from './motion';
import {Press,PressRow} from './press';
import {Fill} from './progress';
import {SliderHeader,SliderTrack} from './slider';
export {Sheet} from './sheet';
/** Shared by the bar of a tab and the bar of a page, so nothing below moves between them. */
export const barHeight=56;
export function Txt({children,size=15,color=C.ink,weight='400',style,lines}:{children:ReactNode;size?:number;color?:string;weight?:TextStyle['fontWeight'];style?:TextStyle;lines?:number}){
 return <Text numberOfLines={lines} style={[{color,fontSize:size,fontFamily:weight==='600'||weight==='700'?'Inter_600SemiBold':'Inter_400Regular'},style]}>{children}</Text>;
}
export function Notice({text,busy,children}:{text:string;busy?:boolean;children?:ReactNode}){
 return <ScrollView contentContainerStyle={s.notice}>
  {busy&&<ActivityIndicator color={C.amber}/>}
  <View accessible accessibilityLiveRegion="polite"><Txt size={14}>{text}</Txt></View>
  {children}
 </ScrollView>;
}
export function Brand({size=36}:{size?:number}){return <Text style={{fontFamily:'InstrumentSerif_400Regular_Italic',fontSize:size,color:C.paper,letterSpacing:-1.9}}>granea.</Text>;}
export function Title({children,size=34,color=C.paper,style}:{children:ReactNode;size?:number;color?:string;style?:TextStyle}){
 return <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.6} style={[{fontFamily:'InstrumentSerif_400Regular_Italic',fontSize:size,color,letterSpacing:-.8},style]}>{children}</Text>;
}
export function IconButton({icon:Icon,onPress,label,disabled=false,size=21,color=C.ink,fill=false,haptic:kind}:{icon:LucideIcon;onPress:()=>void;label:string;disabled?:boolean;size?:number;color?:string;fill?:boolean;haptic?:Haptic}){
 return <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} haptic={kind} onPress={onPress} scale={.92} dim={.65} faded={.35} style={s.icon}><Icon size={size} color={color} strokeWidth={1.65} fill={fill?color:'none'}/></Press>;
}
/** `progress` turns the button into its own progress bar while the work it started runs. */
export function Button({children,onPress,secondary=false,disabled=false,icon:Icon,style,progress}:{children:ReactNode;onPress:()=>void;secondary?:boolean;disabled?:boolean;icon?:LucideIcon;style?:ViewStyle;progress?:number}){
 const busy=progress!==undefined,color=secondary||busy?C.ink:C.black;
 return <Press accessibilityRole="button" accessibilityState={{disabled:disabled||busy,busy}} disabled={disabled||busy} faded={busy?1:.45} onPress={onPress} style={[s.button,{backgroundColor:secondary||busy?C.raised:C.paper},style]}>{busy&&<Fill value={progress} color="#FFB45C33"/>}{busy?<ActivityIndicator size="small" color={C.amber}/>:Icon&&<Icon size={19} color={color} strokeWidth={1.8}/>}<Txt weight="600" color={color} style={s.tabular}>{children}</Txt></Press>;
}
export function Header({title,back,right}:{title:string;back?:()=>void;right?:ReactNode}){
 const t = useTranslation();
 return <View style={s.header}><View style={{width:70,alignItems:'flex-start'}}>{back&&<IconButton icon={ChevronLeft} label={t('Volver')} onPress={back}/>}</View><Title size={27} style={{flex:1,textAlign:'center'}}>{title}</Title><View style={{width:70,alignItems:'flex-end'}}>{right}</View></View>;
}
export function Segments<T extends string>({items,value,onChange,underline=false}:{items:readonly T[];value:T;onChange:(v:T)=>void;underline?:boolean}){
 const t = useTranslation();
 const line=useIndicator(underline?value:undefined);
 const select=(i:T)=>{if(i!==value)haptic('tick');onChange(i);};
 return <View style={{flexDirection:'row',backgroundColor:underline?'transparent':C.surface,borderRadius:10,padding:underline?0:3,gap:3}}>{!underline&&<Pill index={items.indexOf(value)} count={items.length}/>}{items.map(i=><Press key={i} accessibilityRole="button" accessibilityState={{selected:value===i}} onLayout={line.measure(i)} onPress={()=>select(i)} style={{flex:1,paddingVertical:10,minHeight:underline?44:undefined,justifyContent:'center',alignItems:'center',borderRadius:8}}><Txt size={13} weight={value===i?'600':'400'} color={value===i?(underline?C.amber:C.black):C.muted}>{t(i)}</Txt></Press>)}{underline&&<Indicator style={line.style}/>}</View>;
}
function Pill({index,count}:{index:number;count:number}){
 const [width,setWidth]=useState(0);
 return <View pointerEvents="none" style={s.pillArea} onLayout={event=>setWidth(event.nativeEvent.layout.width)}>{width>0&&index>=0&&<PillThumb index={index} width={(width-3*(count-1))/count}/>}</View>;
}
function PillThumb({index,width}:{index:number;width:number}){
 const x=useSharedValue(index);
 useEffect(()=>{x.set(withSpring(index,spring.snappy));},[index,x]);
 const slide=useAnimatedStyle(()=>({transform:[{translateX:x.get()*(width+3)}]}));
 return <Animated.View style={[s.pill,{width},slide]}/>;
}
export function Chips<T extends string>({items,value,onChange}:{items:readonly T[];value:T;onChange:(v:T)=>void}){
 const t = useTranslation();
 const line=useIndicator(value);
 return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:18,paddingVertical:2}}>{items.map(i=><Press key={i} accessibilityRole="button" accessibilityState={{selected:value===i}} hitSlop={{left:8,right:8}} onLayout={line.measure(i)} onPress={()=>{if(i!==value)haptic('tick');onChange(i);}} style={{minHeight:44,justifyContent:'center'}}><Txt size={14} color={value===i?C.amber:C.muted} weight={value===i?'600':'400'}>{t(i)}</Txt></Press>)}<Indicator style={line.style} bottom={2}/></ScrollView>;
}
export function Control({name,value,onChange,min=-100,max=100,step=1,format,resetValue}:{name:string;value:number;onChange:(v:number)=>void;min?:number;max?:number;step?:number;resetValue?:number;format?:(v:number)=>string}){
 const t=useTranslation();
 const [active,setActive]=useState(false);
 const rest=Math.min(max,Math.max(min,resetValue??0));
 return <View style={{minHeight:55}}><SliderHeader name={<Txt size={14}>{name}</Txt>} value={<Txt size={14} color={active?C.paper:C.amber} style={s.tabular}>{format?format(value):value>0?'+'+Math.round(value):Math.round(value)}</Txt>} changed={(resetValue!==undefined||min<0)&&value!==rest} active={active} resetLabel={t('Restablecer {name}',{name})} hint={t('Toca dos veces para restablecer')} onReset={()=>onChange(rest)}/><SliderTrack label={name} value={value} onChange={onChange} min={min} max={max} step={step} rest={rest} onActive={setActive}/></View>;
}
export function Row({title,subtitle,icon:Icon,right,onPress,divider=true,chevron=false,danger=false}:{title:string;subtitle?:string;icon?:LucideIcon;right?:ReactNode;onPress?:()=>void;divider?:boolean;chevron?:boolean;danger?:boolean}){
 return <PressRow disabled={!onPress} accessibilityLabel={onPress?title:undefined} accessibilityHint={onPress?subtitle:undefined} accessibilityRole={onPress?'button':undefined} onPress={onPress} style={{flexDirection:'row',gap:13,alignItems:'center',minHeight:56,paddingHorizontal:13,paddingVertical:10,borderBottomWidth:divider?StyleSheet.hairlineWidth:0,borderBottomColor:C.line}}>{Icon&&<Icon color={danger?C.danger:C.ink} size={21} strokeWidth={1.5}/>}<View style={{flex:1,gap:4}}><Txt color={danger?C.danger:C.ink}>{title}</Txt>{subtitle&&<Txt size={12} color={C.muted}>{subtitle}</Txt>}</View>{right??(chevron?<ChevronRight color={C.muted} size={17}/>:null)}</PressRow>;
}
export function Group({children,style}:{children:ReactNode;style?:ViewStyle}){return <View style={[{backgroundColor:C.surface,borderRadius:14,overflow:'hidden'},style]}>{children}</View>;}
export function Toggle({value,onChange,label}:{value:boolean;onChange:(v:boolean)=>void;label?:string}){return <Switch accessibilityLabel={label} value={value} onValueChange={next=>{haptic('tick');onChange(next);}} trackColor={{true:C.amber,false:C.line}} thumbColor={value?C.paper:C.muted}/>;}
/** A row that turns a setting on or off wherever it is touched. */
export function ToggleRow({title,subtitle,value,onChange,divider=true}:{title:string;subtitle?:string;value:boolean;onChange:(v:boolean)=>void;divider?:boolean}){
 return <PressRow accessibilityRole="switch" accessibilityLabel={title} accessibilityHint={subtitle} accessibilityState={{checked:value}} onPress={()=>{haptic('tick');onChange(!value);}} style={{flexDirection:'row',gap:13,alignItems:'center',minHeight:56,paddingHorizontal:13,paddingVertical:10,borderBottomWidth:divider?StyleSheet.hairlineWidth:0,borderBottomColor:C.line}}><View style={{flex:1,gap:4}}><Txt>{title}</Txt>{subtitle&&<Txt size={12} color={C.muted}>{subtitle}</Txt>}</View><View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden><Toggle value={value} onChange={onChange}/></View></PressRow>;
}
export function TabBar({items,active,onChange}:{items:{name:string;icon:LucideIcon;action?:"primary"}[];active:string;onChange:(v:string)=>void}){
 const t = useTranslation();
 return <View style={{flexDirection:'row',justifyContent:'space-around',alignItems:'center',borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,paddingVertical:8,minHeight:64,backgroundColor:C.bg}}>{items.map(({name,icon:Icon,action})=><Press key={name} scale={.92} accessibilityRole={action?"button":"tab"} accessibilityLabel={t(name)} accessibilityState={action?undefined:{selected:active===name}} onPress={()=>{if(!action&&active!==name)haptic('tick');onChange(name);}} style={{flex:1,alignItems:'center',justifyContent:'center',gap:4,minHeight:46}}>{action==="primary"?<View style={{width:43,height:43,borderRadius:24,backgroundColor:C.amber,alignItems:'center',justifyContent:'center'}}><Icon size={23} color={C.black} strokeWidth={1.7}/></View>:<><Icon size={22} color={active===name?C.amber:C.ink} strokeWidth={1.6}/><Text adjustsFontSizeToFit numberOfLines={1} style={{fontFamily:'InstrumentSerif_400Regular',fontSize:16,color:active===name?C.amber:C.ink,borderBottomWidth:1.5,borderBottomColor:active===name?C.amber:'transparent'}}>{t(name)}</Text></>}</Press>)}</View>;
}
export const s=StyleSheet.create({
 notice:{gap:12,paddingVertical:12},
 icon:{width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:22},
 button:{minHeight:49,borderRadius:R.medium,overflow:'hidden',alignItems:'center',justifyContent:'center',flexDirection:'row',gap:9,paddingHorizontal:16},
 pillArea:{position:'absolute',top:3,bottom:3,left:3,right:3},
 pill:{height:'100%',borderRadius:8,backgroundColor:C.paper},
 tabular:{fontVariant:['tabular-nums']},
 header:{height:barHeight,paddingHorizontal:6,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},screen:{flex:1,backgroundColor:C.bg},page:{paddingHorizontal:18,paddingBottom:24,gap:16},textInput:{backgroundColor:C.raised,borderRadius:9,padding:13,color:C.ink,borderWidth:1,borderColor:C.line,fontSize:15}});
