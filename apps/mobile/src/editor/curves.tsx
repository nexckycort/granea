import React,{useRef,useState} from 'react';
import {ScrollView,StyleSheet,View,type GestureResponderEvent} from 'react-native';
import {Press} from '../components/ui/press';
import {haptic} from '../components/ui/haptics';
import {ChartSpline} from 'lucide-react-native';
import Svg,{Line,Polyline,Circle as Dot} from 'react-native-svg';
import {C} from '../theme/theme';
import {clamp,type Edit,type Channel} from './model';
import {Segments,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';

const inset=6;
const steps=[{name:'increment'},{name:'decrement'}];
const shapes=[{name:'Lineal',curve:[0,.25,.5,.75,1]},{name:'Contraste',curve:[.04,.18,.5,.85,.98]},{name:'Suave',curve:[.1,.32,.53,.73,.93]}];

/**
 * The curve takes the height its panel leaves. While everything fits there is nothing to scroll, so Android
 * cannot turn a quick vertical drag of a point into a scroll of the panel.
 */
export function Curves({edit,set}:{edit:Edit;set:(value:Partial<Edit>)=>void}){
 const t=useTranslation();
 const [channel,setChannel]=useState<Channel>('RGB');
 const [active,setActive]=useState(2);
 const [{width,height},setSize]=useState({width:280,height:130});
 const held=useRef(2);
 const values=edit.curves[channel];
 const x=(i:number)=>inset+i*(width-2*inset)/4,y=(value:number)=>height-inset-value*(height-2*inset);
 const color=channel==='R'?'#C65B54':channel==='G'?'#78A66B':channel==='B'?'#6694CF':C.sand;
 function put(point:number,value:number){
  const next=[...values];
  next[point]=clamp(value,0,1);
  set({curves:{...edit.curves,[channel]:next}});
 }
 function move(event:GestureResponderEvent){
  put(held.current,(height-inset-event.nativeEvent.locationY)/(height-2*inset));
 }
 function grab(event:GestureResponderEvent){
  held.current=clamp(Math.round((event.nativeEvent.locationX-inset)/(width-2*inset)*4),0,4);
  haptic('tick');
  setActive(held.current);
  move(event);
  // Keeps the panel still when a small screen does make it scroll.
  return true;
 }
 return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
  <Segments items={['RGB','R','G','B']} value={channel} onChange={setChannel}/>
  <View style={styles.graph} onLayout={e=>{const {width:w,height:h}=e.nativeEvent.layout;setSize({width:w,height:h});}}
   onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderTerminationRequest={()=>false}
   onResponderGrant={grab} onResponderMove={move}>
   <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
    {[0,1,2,3,4].map(i=><React.Fragment key={i}><Line x1={x(i)} y1={0} x2={x(i)} y2={height} stroke={C.line}/><Line x1={0} y1={y(i/4)} x2={width} y2={y(i/4)} stroke={C.line}/></React.Fragment>)}
    <Line x1={x(0)} y1={y(0)} x2={x(4)} y2={y(1)} stroke={C.faint} strokeDasharray="4 4"/>
    <Polyline points={values.map((value,i)=>x(i)+','+y(value)).join(' ')} fill="none" stroke={color} strokeWidth={1.8}/>
    {values.map((value,i)=><Dot key={i} cx={x(i)} cy={y(value)} r={active===i?5.5:4} fill={C.ink}/>)}
   </Svg>
   {values.map((value,i)=><View key={i} pointerEvents="none" accessible accessibilityRole="adjustable" accessibilityLabel={`${t('Curvas')} ${channel} ${i*25} %`}
    accessibilityValue={{min:0,max:100,now:Math.round(value*100)}} accessibilityActions={steps}
    onAccessibilityAction={e=>put(i,value+(e.nativeEvent.actionName==='increment'?.05:-.05))} style={[styles.point,{left:x(i)-22}]}/>)}
  </View>
  <View style={styles.shapes}>{shapes.map(({name,curve})=><Press key={name} accessibilityRole="button" haptic="tap" onPress={()=>set({curves:{...edit.curves,[channel]:curve}})} style={styles.shape}>
   <ChartSpline color={C.sand} size={16}/><Txt size={12} color={C.muted}>{t(name)}</Txt>
  </Press>)}</View>
 </ScrollView>;
}

const styles=StyleSheet.create({
 body:{flexGrow:1,gap:8,paddingBottom:4},
 graph:{flex:1,minHeight:80,backgroundColor:'#131312',borderWidth:1,borderColor:C.line,borderRadius:5,overflow:'hidden'},
 point:{position:'absolute',top:0,bottom:0,width:44},
 shapes:{flexDirection:'row',gap:8},
 shape:{flex:1,minHeight:44,flexDirection:'row',gap:6,backgroundColor:C.raised,borderRadius:8,alignItems:'center',justifyContent:'center'},
});
