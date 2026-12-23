import {Fragment} from 'react';
import {StyleSheet} from 'react-native';
import Svg,{Line,Rect} from 'react-native-svg';
import {C} from '../theme/theme';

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
