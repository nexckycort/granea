import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {useLatest} from '../lib/use-latest';
import type {ScrollView,GestureResponderEvent} from 'react-native';

export function usePageScroll(pages:number,width:number,margin:number,preview:boolean,hidden:boolean){
 const list=useRef<ComponentRef<typeof ScrollView>>(null);
 const [page,go]=useState(0);
 const start=useRef({x:0,page:0});
 // The last page makes room for the button even on a narrow phone.
 const extra=preview||pages>=1000?0:Math.max(0,54-margin);
 const end=(pages-1)*width+extra;
 const current=Math.min(page,pages-1);
 const latest=useLatest(current);
 useEffect(()=>{
  if(!width||hidden)return;
  const i=latest.current;
  list.current?.scrollTo({x:i===pages-1?end:i*width,animated:false});
 },[width,pages,hidden,preview,end,latest]);
 function jump(i:number){
  go(i);
  if(i>=pages)return;
  list.current?.scrollTo({x:i===pages-1?end:i*width,animated:true});
 }
 function finish(e:GestureResponderEvent){
  const first=start.current;
  const delta=first.x-e.nativeEvent.pageX;
  const shift=!width||Math.abs(delta)<width*.18?0:Math.sign(delta)*Math.max(1,Math.round(Math.abs(delta)/width));
  jump(Math.min(pages-1,Math.max(0,first.page+shift)));
 }
 function gestures(reset:()=>void){
  return {
   onStartShouldSetResponder:()=>!preview,
   onResponderGrant:(e:GestureResponderEvent)=>{
    start.current={x:e.nativeEvent.pageX,page:current};
    reset();
    return true;
   },
   onResponderMove:(e:GestureResponderEvent)=>{
    const first=start.current;
    const origin=first.page===pages-1?end:first.page*width;
    const x=Math.min(end,Math.max(0,origin+first.x-e.nativeEvent.pageX));
    list.current?.scrollTo({x,animated:false});
   },
   onResponderRelease:finish,
   onResponderTerminate:()=>jump(start.current.page),
  };
 }
 return {list,page:current,go,jump,gestures};
}
