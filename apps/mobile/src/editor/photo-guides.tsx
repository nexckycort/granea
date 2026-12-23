import {Fragment} from 'react';
import {StyleSheet,View,type GestureResponderEvent} from 'react-native';
import Svg,{Circle,Line,Rect} from 'react-native-svg';
import {haptic} from '../components/ui/haptics';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {clamp,type Mask} from './model';

/** The frame and thirds shown while cropping. */
export function CropGrid({width,height}:{width:number;height:number}){
 return <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
  <Rect x={1} y={1} width={width-2} height={height-2} stroke={C.ink} fill="transparent" strokeWidth={1.5}/>
  {[1,2].map(i=><Fragment key={i}>
   <Line x1={width*i/3} y1={0} x2={width*i/3} y2={height} stroke="#ffffff80"/>
   <Line x1={0} y1={height*i/3} x2={width} y2={height*i/3} stroke="#ffffff80"/>
  </Fragment>)}
 </Svg>;
}

const nudges=[{name:'up'},{name:'down'},{name:'left'},{name:'right'}];
/** Shows the reach of a mask. Touching or dragging anywhere on the photo moves its center there. */
export function MaskGuide({mask,width,height,onChange}:{mask:Mask;width:number;height:number;onChange:(mask:Mask)=>void}){
 const t=useTranslation();
 const x=mask.x*width,y=mask.y*height,reach=mask.radius*height;
 const place=({nativeEvent:e}:GestureResponderEvent)=>onChange({...mask,x:clamp(e.locationX/width,0,1),y:clamp(e.locationY/height,0,1)});
 return <>
  <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
   {mask.type==='Degradado'?<>
    <Line x1={0} y1={y} x2={width} y2={y} stroke={C.ink} strokeWidth={2}/>
    <Line x1={0} y1={y-reach} x2={width} y2={y-reach} stroke="#ffffff80"/>
   </>:<Circle cx={x} cy={y} r={reach} fill="#ffffff08" stroke={C.ink} strokeWidth={1.2}/>}
   <Circle cx={x} cy={y} r={13} fill="#0006" stroke={C.ink} strokeWidth={1.5}/>
   <Circle cx={x} cy={y} r={4} fill={C.ink}/>
  </Svg>
  <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={t('Toca la foto para mover la máscara.')}
   accessibilityActions={nudges.map(({name})=>({name,label:t(directions[name])}))}
   onAccessibilityAction={({nativeEvent:{actionName:to}})=>onChange({...mask,
    x:clamp(mask.x+(to==='right'?.1:to==='left'?-.1:0),0,1),y:clamp(mask.y+(to==='down'?.1:to==='up'?-.1:0),0,1)})}
   onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true}
   onResponderGrant={event=>{haptic('tick');place(event);}} onResponderMove={place}/>
 </>;
}
const directions:Record<string,string>={up:'Mover arriba',down:'Mover abajo',left:'Mover a la izquierda',right:'Mover a la derecha'};
