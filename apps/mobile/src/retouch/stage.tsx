import {useEffect,useRef,useState} from 'react';
import {StyleSheet,View,type GestureResponderEvent} from 'react-native';
import {Canvas,Circle,FilterMode,Group,Image,MipmapMode,Paint,Points,type SkImage,type SkPoint} from '@shopify/react-native-skia';
import {useDerivedValue,useSharedValue} from 'react-native-reanimated';
import {C} from '../theme/theme';
import type {Point,Stroke} from './model';

type Transform={scale:number;x:number;y:number};
const still:Transform={scale:1,x:0,y:0};
const maxScale=8;
const between=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));

/**
 * The photo with its brush. One finger paints and two fingers zoom and move. The mark follows the
 * finger on the UI thread without rendering React components.
 */
export function Stage({image,brush,label,enabled,pending,source,clone,showBrush,onStart,onStroke}:{
 image:SkImage;
 /** Brush radius in points on the screen, at any zoom. */
 brush:number;
 label:string;enabled:boolean;
 /** Marks waiting to be applied. */
 pending:Stroke[];
 source?:Point;clone?:{dx:number;dy:number};showBrush:boolean;
 /** Returns false when the touch was used for something else, such as choosing the clone source. */
 onStart:(point:Point)=>{dx:number;dy:number}|boolean;
 onStroke:(stroke:Stroke)=>void;
}){
 const [size,setSize]=useState({width:0,height:0});
 const fit=Math.min(size.width/image.width(),size.height/image.height())||0;
 const width=image.width()*fit,height=image.height()*fit;
 const left=(size.width-width)/2,top=(size.height-height)/2,side=Math.min(width,height);
 const transform=useSharedValue(still),line=useSharedValue<SkPoint[]>([]),radius=useSharedValue(0);
 const finger=useSharedValue({x:-1e4,y:-1e4}),origin=useSharedValue({x:-1e4,y:-1e4});
 const current=useRef(still);
 const stroke=useRef<number[]|undefined>(undefined);
 const trace=useRef<SkPoint[]>([]);
 const pinch=useRef<{distance:number;x:number;y:number;from:Transform}|undefined>(undefined);
 const shift=useRef<{dx:number;dy:number}|undefined>(undefined);
 const matrix=useDerivedValue(()=>[{translateX:transform.value.x},{translateY:transform.value.y},{scale:transform.value.scale}]);
 const diameter=useDerivedValue(()=>radius.value*2);

 // The mark stays visible while it is applied, so there is no gap between the brush and the result.
 useEffect(()=>{if(enabled&&!stroke.current)line.set([]);},[enabled,image,pending,line]);

 const locate=(x:number,y:number):Point=>({
  x:((x-current.current.x)/current.current.scale-left)/width,
  y:((y-current.current.y)/current.current.scale-top)/height,
 });
 const place=(point:Point)=>({x:left+point.x*width,y:top+point.y*height});
 function draw(point:Point){
  const points=stroke.current;
  if(!points)return;
  points.push(point.x,point.y);
  const at=place(point);
  // Two points at least: a single one draws nothing in polygon mode.
  trace.current=trace.current.length?[...trace.current,at]:[at,{x:at.x+.01,y:at.y}];
  line.set(trace.current);
  finger.set(at);
  if(shift.current)origin.set(place({x:point.x+shift.current.dx,y:point.y+shift.current.dy}));
 }
 function hide(){
  finger.set({x:-1e4,y:-1e4});
  origin.set({x:-1e4,y:-1e4});
 }
 function startPinch(event:GestureResponderEvent){
  const [a,b]=event.nativeEvent.touches;
  if(!a||!b)return false;
  if(!pinch.current){
   stroke.current=undefined;line.set([]);hide();
   pinch.current={distance:Math.max(1,Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY)),x:(a.locationX+b.locationX)/2,y:(a.locationY+b.locationY)/2,from:current.current};
  }
  return true;
 }
 function grant(event:GestureResponderEvent){
  if(startPinch(event)||!enabled||!width)return;
  const point=locate(event.nativeEvent.locationX,event.nativeEvent.locationY);
  if(point.x<0||point.y<0||point.x>1||point.y>1)return;
  const start=onStart(point);
  if(!start)return;
  shift.current=start===true?undefined:start;
  stroke.current=[];trace.current=[];
  radius.set(brush/current.current.scale);
  line.set([]);
  draw(point);
 }
 function move(event:GestureResponderEvent){
  if(startPinch(event)){
   const [a,b]=event.nativeEvent.touches,start=pinch.current;
   if(!a||!b||!start)return;
   const scale=between(start.from.scale*Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY)/start.distance,1,maxScale);
   const x=(a.locationX+b.locationX)/2,y=(a.locationY+b.locationY)/2,ratio=scale/start.from.scale;
   current.current={
    scale,x:between(x-(start.x-start.from.x)*ratio,size.width*(1-scale),0),
    y:between(y-(start.y-start.from.y)*ratio,size.height*(1-scale),0),
   };
   transform.set(current.current);
   return;
  }
  // Lifting one of two fingers ends the pinch, so the next one starts from its own distance.
  pinch.current=undefined;
  const points=stroke.current;
  if(!points)return;
  const point=locate(event.nativeEvent.locationX,event.nativeEvent.locationY);
  const gap=Math.hypot((point.x-points.at(-2)!)*width,(point.y-points.at(-1)!)*height);
  if(gap>Math.max(.6,brush/current.current.scale*.16))draw(point);
 }
 function end(){
  pinch.current=undefined;
  const points=stroke.current;
  stroke.current=undefined;
  hide();
  if(points?.length)onStroke({points,radius:brush/current.current.scale/side});
 }
 function cancel(){
  pinch.current=undefined;stroke.current=undefined;
  line.set([]);hide();
 }
 const anchor=source&&place(source);
 return <View style={styles.stage} onLayout={event=>{
   const next=event.nativeEvent.layout;
   setSize({width:next.width,height:next.height});
   current.current=still;transform.set(still);
  }}>
  <Canvas style={StyleSheet.absoluteFill}>
   <Group transform={matrix}>
    <Image image={image} x={left} y={top} width={width} height={height} fit="fill" sampling={{filter:FilterMode.Linear,mipmap:MipmapMode.Linear}}/>
    {/* One layer for the whole mark, so it does not darken where it crosses itself. */}
    <Group layer={<Paint opacity={.42}/>} clip={{x:left,y:top,width,height}}>
     {pending.map((item,index)=><Points key={index} points={markPoints(item,place)} mode="polygon" style="stroke" strokeCap="round" strokeJoin="round" strokeWidth={item.radius*side*2} color={C.amber}/>)}
     <Points points={line} mode="polygon" style="stroke" strokeCap="round" strokeJoin="round" strokeWidth={diameter} color={C.amber}/>
    </Group>
    <Circle c={finger} r={radius} style="stroke" strokeWidth={1} color={C.ink}/>
    {clone&&<Circle c={origin} r={radius} style="stroke" strokeWidth={1.5} color={C.amber}/>}
    {anchor&&<Circle c={anchor} r={5} style="stroke" strokeWidth={2} color={C.amber}/>}
   </Group>
   {showBrush&&<Circle cx={size.width/2} cy={size.height/2} r={brush} style="stroke" strokeWidth={1.5} color={C.ink}/>}
  </Canvas>
  <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={label}
   onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderTerminationRequest={()=>false}
   onResponderGrant={grant} onResponderStart={startPinch} onResponderMove={move} onResponderRelease={end} onResponderTerminate={cancel}/>
 </View>;
}
function markPoints({points}:Stroke,place:(point:Point)=>SkPoint){
 const output=Array.from({length:points.length/2},(_,i)=>place({x:points[i*2]!,y:points[i*2+1]!}));
 return output.length>1?output:[output[0]!,{x:output[0]!.x+.01,y:output[0]!.y}];
}
const styles=StyleSheet.create({stage:{flex:1,overflow:'hidden'}});
