import {useRef} from 'react';
import {View,type GestureResponderEvent} from 'react-native';
import {useSharedImage} from '../lib/image-cache';
import {useTranslation} from '../i18n/language-provider';
import {reframed,type Box,type Framing,type Picture} from './layout';

type Touch={x:number;y:number;spread:number;fingers:number};
/** Center of the fingers and, with two of them, the distance between both. */
function read({nativeEvent}:GestureResponderEvent):Touch{
 const [a,b]=nativeEvent.touches;
 if(!a)return {x:nativeEvent.pageX,y:nativeEvent.pageY,spread:0,fingers:0};
 if(!b)return {x:a.pageX,y:a.pageY,spread:0,fingers:1};
 return {x:(a.pageX+b.pageX)/2,y:(a.pageY+b.pageY)/2,spread:Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY),fingers:2};
}

/** Moves and scales a photo inside its print with the fingers. A touch that does not move is still a tap. */
export function FrameTouch({photo,box,scale,angle,most,onChange,onTap}:{
 photo:Picture;/** Window of the print, in units of the page. */box:Box;/** Points per unit of the page. */scale:number;angle:number;
 /** Largest zoom. */most:number;onChange:(framing:Framing)=>void;onTap?:()=>void;
}){
 const t=useTranslation();
 const image=useSharedImage(photo.preview);
 const from=useRef<{touch:Touch;photo:Picture;moved:boolean}|null>(null);
 function move(event:GestureResponderEvent){
  const start=from.current;
  if(!start||!image)return;
  const touch=read(event);
  // A finger that arrives or leaves starts over from what is on screen, so the photo does not jump.
  if(touch.fingers!==start.touch.fingers){from.current={touch,photo,moved:true};return;}
  const dx=touch.x-start.touch.x,dy=touch.y-start.touch.y;
  if(!start.moved&&touch.fingers<2&&Math.hypot(dx,dy)<4)return;
  start.moved=true;
  const turn=-angle*Math.PI/180;
  onChange(reframed(box,image.width(),image.height(),start.photo,{
   x:(dx*Math.cos(turn)-dy*Math.sin(turn))/scale,y:(dx*Math.sin(turn)+dy*Math.cos(turn))/scale,
   stretch:start.touch.spread?touch.spread/start.touch.spread:1,
  },most));
 }
 return <View accessible accessibilityLabel={t('Arrastra para encuadrar y pellizca para ampliar')}
  style={{position:'absolute',left:box.x*scale,top:box.y*scale,width:box.width*scale,height:box.height*scale}}
  onStartShouldSetResponder={()=>true} onResponderTerminationRequest={()=>false}
  onResponderGrant={event=>{
   from.current={touch:read(event),photo,moved:false};
   // Keeps the pages from scrolling with the photo on Android.
   return true;
  }}
  onResponderMove={move} onResponderTerminate={()=>{from.current=null;}}
  onResponderRelease={()=>{const tap=from.current&&!from.current.moved;from.current=null;if(tap)onTap?.();}}/>;
}
