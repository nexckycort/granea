import {Fragment,useRef,useState} from 'react';
import {StyleSheet,View} from 'react-native';
import Svg,{Line,Path,Rect} from 'react-native-svg';
import {C} from '../theme/theme';
import {useTranslation} from '../i18n/language-provider';
import {cropDrag,type CropFrame} from './crop-frame';

type Props={width:number;height:number;shrink:number;frame:CropFrame;locked:boolean;onChange:(frame:CropFrame)=>void};

export function CropGrid({width,height,shrink,frame,locked,onChange}:Props){
 const t=useTranslation();
 const [draft,setDraft]=useState<CropFrame>();
 const latest=useRef<CropFrame|undefined>(undefined);
 const drag=useRef<((x:number,y:number)=>CropFrame)|null>(null);
 const rect=draft??frame;
 const x=rect.x*width,y=rect.y*height,w=rect.w*width,h=rect.h*height;
 const right=x+w,bottom=y+h,unit=1/shrink;
 const a=Math.min(18*unit,w/5,h/5),b=a/2;
 const handles=[
  'M'+x+' '+(y+a)+'v-'+a+'h'+a,'M'+(right-a)+' '+y+'h'+a+'v'+a,
  'M'+x+' '+(bottom-a)+'v'+a+'h'+a,'M'+(right-a)+' '+bottom+'h'+a+'v-'+a,
  ...[x,right].map(left=>'M'+left+' '+(y+h/2-b)+'v'+a),
  ...[y,bottom].map(top=>'M'+(x+w/2-b)+' '+top+'h'+a),
 ].join(' ');
 const end=()=>{drag.current=null;latest.current=undefined;setDraft(undefined);};
 return <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={t('Arrastra los bordes para recortar o el centro para mover')}
  onStartShouldSetResponder={()=>true}
  onResponderGrant={({nativeEvent:e})=>{
   const move=cropDrag(frame,width*shrink,height*shrink,e.locationX/width,e.locationY/height,locked);
   const {pageX,pageY}=e;
   drag.current=(px,py)=>move((px-pageX)/width/shrink,(py-pageY)/height/shrink);
   return true;
  }}
  onResponderMove={({nativeEvent:e})=>{if(e.touches.length>1)return end();
   if(!drag.current)return;
   latest.current=drag.current(e.pageX,e.pageY);
   setDraft(latest.current);}}
  onResponderRelease={()=>{if(latest.current)onChange(latest.current);end();}}
  onResponderTerminate={end}>
  <Svg width={width} height={height} pointerEvents="none">
   <Path d={`M0 0H${width}V${height}H0Z M${x} ${y}h${w}v${h}h-${w}Z`} fill="#0009" fillRule="evenodd"/>
   <Rect x={x} y={y} width={w} height={h} stroke={C.ink} fill="transparent" strokeWidth={2*unit}/>
   {[1,2].map(i=><Fragment key={i}>
    <Line x1={x+w*i/3} y1={y} x2={x+w*i/3} y2={bottom} stroke="#ffffff80" strokeWidth={unit}/>
    <Line x1={x} y1={y+h*i/3} x2={right} y2={y+h*i/3} stroke="#ffffff80" strokeWidth={unit}/>
   </Fragment>)}
   <Path d={handles} fill="none" stroke="#0009" strokeWidth={9*unit}/>
   <Path d={handles} fill="none" stroke={C.amber} strokeWidth={6*unit}/>
  </Svg>
 </View>;
}
