import {memo,useRef,useState} from 'react';
import {ScrollView,StyleSheet,View,type AccessibilityActionEvent,type ScrollViewInstance} from 'react-native';
import {haptic} from '../components/ui/haptics';
import {C} from '../theme/theme';
import {rulerOffset,rulerStep,rulerTicks,rulerValue,tickGap,type Scale} from './ruler-scale';

const height=48;
const actions=[{name:'increment'},{name:'decrement'}];

const Ticks=memo(function Ticks({min,max,step}:Scale){
 return <View style={{width:rulerOffset(max,{min,max,step}),height}}>
  {rulerTicks({min,max,step}).map(({value,x,major})=>
   <View key={value} style={[styles.tick,major?styles.major:null,value===0&&min<0?styles.zero:null,{left:x}]}/>)}
 </View>;
});

/**
 * The scroll view moves the ticks natively, so they follow the finger even while the live filter is being rebuilt.
 * It reads `value` once. Mount it again to place it somewhere else.
 */
export function Ruler({label,text,value,min,max,step,onChange}:Scale&{label:string;/** The value as it is read aloud. */text:string;value:number;onChange:(value:number)=>void}){
 const scale={min,max,step};
 const [track,setTrack]=useState<{width:number;start:{x:number;y:number}}>();
 const view=useRef<ScrollViewInstance>(null);
 const last=useRef(value);
 // Placing the ruler also reports a scroll, which must not round a value nobody moved.
 const touched=useRef(false);
 function report(next:number){
  if(next===last.current)return;
  last.current=next;
  haptic('tick');
  onChange(next);
 }
 function act({nativeEvent:{actionName}}:AccessibilityActionEvent){
  if(actionName!=='increment'&&actionName!=='decrement')return;
  const next=rulerStep(last.current,actionName==='increment'?1:-1,scale);
  report(next);
  view.current?.scrollTo({x:rulerOffset(next,scale),animated:false});
 }
 return <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{min,max,now:Math.round(value),text}}
  accessibilityActions={actions} onAccessibilityAction={act} style={styles.ruler} onLayout={event=>setTrack({width:event.nativeEvent.layout.width,start:{x:rulerOffset(last.current,scale),y:0}})}>
  {track?<ScrollView ref={view} key={track.width} horizontal showsHorizontalScrollIndicator={false} contentOffset={track.start}
   contentContainerStyle={{paddingHorizontal:track.width/2}} snapToInterval={tickGap} decelerationRate="fast" bounces={false} overScrollMode="never"
   scrollEventThrottle={16} onScrollBeginDrag={()=>{touched.current=true;}}
   onScroll={event=>{if(touched.current)report(rulerValue(event.nativeEvent.contentOffset.x,scale));}}>
   <Ticks min={min} max={max} step={step}/>
  </ScrollView>:null}
  <View pointerEvents="none" style={styles.mark}/>
 </View>;
}

const styles=StyleSheet.create({
 ruler:{flex:1,height,overflow:'hidden'},
 tick:{position:'absolute',top:18,marginLeft:-.5,width:1,height:12,backgroundColor:C.faint},
 major:{top:14,height:20,backgroundColor:C.sand},
 zero:{backgroundColor:C.amber},
 mark:{position:'absolute',left:'50%',top:8,marginLeft:-1,width:2,height:32,borderRadius:1,backgroundColor:C.amber},
});
