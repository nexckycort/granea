type Point={x:number;y:number};
/** What the fingers on the viewfinder are doing. Only a press that never moved is a tap or can become a hold. */
export type Gesture=
 |{kind:'idle'}
 |{kind:'pressed';at:Point}
 |{kind:'meter';at:Point;initial:number}
 |{kind:'exposure';from:number;initial:number}
 |{kind:'moved'}
 |{kind:'pinch';distance:number;zoom:number}
 |{kind:'formats';/** Where the finger would be on the first format shown. */from:number;start:number;index:number;count:number};

export const holdDelay=400;
/** Pixels between two formats. */
export const formatStride=44;
const slop=10;
// The finger must pass the midpoint by this much, so a hand that shakes there does not flip between two formats.
const grip=.6;

export const fingerGap=([a,b]:readonly Point[])=>a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;

/** The press was held long enough. `index` is the format shown among `count` formats. */
export function hold(gesture:Gesture,index:number,count:number):Gesture{
 if(gesture.kind!=='pressed'||index<0||count<2)return gesture;
 return {kind:'formats',from:gesture.at.y,start:index,index,count};
}

/** Sliding up steps towards the first format, which is the tallest. */
function slide(gesture:Extract<Gesture,{kind:'formats'}>,y:number):Gesture{
 const {start,count,index}=gesture;
 const raw=start+(y-gesture.from)/formatStride;
 const bounded=Math.min(count-1,Math.max(0,raw));
 const next=Math.abs(bounded-index)<grip?index:Math.round(bounded);
 // Past the last format the reference follows the finger, so turning back answers at once.
 const from=gesture.from+(raw-bounded)*formatStride;
 return next===index&&from===gesture.from?gesture:{...gesture,from,index:next};
}

export function touch(gesture:Gesture,fingers:readonly Point[],zoom:number,ev?:number):Gesture{
 if(gesture.kind==='idle')return gesture;
 const distance=fingerGap(fingers);
 if(distance)return gesture.kind==='pinch'?gesture:{kind:'pinch',distance,zoom};
 const [finger]=fingers;
 switch(gesture.kind){
  case 'meter':
   if(!finger||Math.hypot(finger.x-gesture.at.x,finger.y-gesture.at.y)<=slop)return gesture;
   return {kind:'exposure',from:gesture.at.y,initial:gesture.initial};
  case 'pressed':{
   if(!finger)return gesture;
   const dx=finger.x-gesture.at.x,dy=finger.y-gesture.at.y;
   if(Math.hypot(dx,dy)<=slop)return gesture;
   if(ev!==undefined&&Math.abs(dy)>Math.abs(dx))return {kind:'exposure',from:gesture.at.y,initial:ev};
   return {kind:'moved'};
  }
  case 'exposure':return gesture;
  case 'formats':return finger?slide(gesture,finger.y):gesture;
  case 'pinch':case 'moved':return {kind:'moved'};
 }
}
