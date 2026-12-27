import {useRef} from 'react';
import {StyleSheet,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import {haptic} from '../components/ui/haptics';
import {Txt} from '../components/ui/ui';
import {C} from '../theme/theme';

// Two paths rotate as one, independent of the number of engraved marks.
function marks(major:boolean){
 return Array.from({length:48},(_,index)=>{
  if((index%4===0)!==major)return '';
  const angle=index*Math.PI/24;
  const point=(radius:number)=>(41+Math.cos(angle)*radius)+','+(41+Math.sin(angle)*radius);
  return 'M'+point(major?34:37)+'L'+point(41);
 }).join('');
}
const ticks=<Svg width={82} height={82}>
 <Path d={marks(false)} stroke={C.faint}/>
 <Path d={marks(true)} stroke={C.sand} strokeWidth={2}/>
</Svg>;

type Props={label:string;unit:'EV'|'×';min:number;max:number;value:number;change:(value:number)=>void;tap:()=>void;hint:string};

export function ThumbDial({label,unit,min,max,value,change,tap,hint}:Props){
 const drag=useRef({y:0,start:value,last:value,moved:false});
 const zoom=unit==='×';
 const text=zoom?Number(value.toFixed(2))+'×':(value>0?'+':'')+value.toFixed(1);
 function update(raw:number){
  const next=Math.min(max,Math.max(min,Math.round(raw*10)/10));
  if(next===drag.current.last)return;
  if(Math.floor(next)!==Math.floor(drag.current.last)||next===min||next===max)haptic('tick');
  drag.current.last=next;
  change(next);
 }
 return <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityHint={hint}
  accessibilityValue={{text:zoom?text:text+' EV'}} accessibilityActions={[{name:'increment'},{name:'decrement'},{name:'activate'}]}
  onAccessibilityAction={({nativeEvent:{actionName}})=>{
   if(actionName==='activate'){tap();return;}
   drag.current.last=value;
   update(value+(actionName==='increment'?0.1:-0.1));
  }}
  style={styles.dial} onStartShouldSetResponder={()=>true}
  onResponderGrant={event=>{drag.current={y:event.nativeEvent.pageY,start:value,last:value,moved:false};return true;}}
  onResponderMove={event=>{
   const delta=drag.current.y-event.nativeEvent.pageY;
   if(Math.abs(delta)<5&&!drag.current.moved)return;
   drag.current.moved=true;
   update(drag.current.start+delta/60);
  }}
  onResponderRelease={()=>{if(!drag.current.moved){haptic('tap');tap();}}}>
  <View pointerEvents="none" style={[styles.rim,{transform:[{rotate:(value-(zoom?1:0))*75+'deg'}]}]}>{ticks}</View>
  <View pointerEvents="none" style={styles.face}>
   <Txt size={11} color={C.sand}>{zoom?'ZOOM':'EV'}</Txt>
   <Txt size={16} weight="600" color={C.paper} style={{fontVariant:['tabular-nums']}}>{text}</Txt>
  </View>
  <View pointerEvents="none" style={styles.mark}/>
 </View>;
}

const styles=StyleSheet.create({
 dial:{width:88,height:88,alignItems:'center',justifyContent:'center',borderRadius:44,backgroundColor:C.black,borderColor:C.line,borderWidth:1},
 rim:{position:'absolute',width:82,height:82,alignItems:'center',justifyContent:'center'},
 face:{height:62,width:62,borderRadius:31,backgroundColor:C.raised,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},
 mark:{position:'absolute',top:0,width:3,height:10,backgroundColor:C.amber},
});
