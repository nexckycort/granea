import {captionFace} from './caption-font';
import {reportError} from '../lib/report-error';
import {Canvas,Picture,createPicture,type SkTypeface} from '@shopify/react-native-skia';
import {memo,useMemo,useRef,useState,useEffect} from 'react';
import {StyleSheet,View,type GestureResponderEvent} from 'react-native';
import {Press} from '../components/ui/press';
import {Plus,RotateCw} from 'lucide-react-native';
import {useSharedImage} from '../lib/image-cache';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {FrameTouch} from './frame-touch';
import type {Framing} from './layout';
import {drawPrint} from './print';
import {backdrop,windowBox,dimensions,type Print,type Board} from './composition';

export const PrintArt=memo(function PrintArt({item,scale,clip}:{item:Print;scale:number;clip?:number}){
 const image=useSharedImage(item.photo?.preview);
 const {width,height,frame,month,serif,text,photo}=item;
 const [face,setFace]=useState<SkTypeface>();
 useEffect(()=>{if(text||month!==undefined)void captionFace(!!serif||month!==undefined).then(setFace,error=>reportError("collage",error));},[text,serif,month]);
 const offset=clip?item.x:0;
 const picture=useMemo(()=>createPicture(canvas=>{
  canvas.scale(scale,scale);canvas.translate(offset,0);
  if(!text||face)drawPrint(canvas,{width,height,frame,month,serif,text,photo,x:0,y:0,angle:0},image,face);
 },{width:clip??width*scale,height:height*scale}),[face,clip,offset,image,scale,width,height,frame,month,serif,text,photo]);
 return <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}><Picture picture={picture}/></Canvas>;
});

type Props={page?:number;swapping?:boolean;board:Board;width:number;selected?:number;choose?:(index:number)=>void;start?:(index:number)=>void;move?:(item:Print,first:boolean,index:number)=>void;/** Lets the fingers frame the selected photo instead of moving its print. */frame?:(framing:Framing)=>void};
function Piece({item,scale,selected,press,move,start,frame,id}:{frame?:Props['frame'];item:Print;scale:number;selected:boolean;press?:()=>void;move?:Props['move'];start?:Props['start'];id:number}){
 const t=useTranslation();
 const drag=useRef<{x:number;y:number;item:Print;first:boolean} | null>(null);
 const w=item.width*scale,h=item.height*scale;
 function gestures(mode:'drag'|'rotate'|number){
  return {
   onStartShouldSetResponder:()=>true,
   onResponderTerminationRequest:()=>false,
   onResponderRelease:()=>{drag.current=null;},onResponderTerminate:()=>{drag.current=null;},
   onResponderGrant:(e:GestureResponderEvent)=>{start?.(id);drag.current={x:e.nativeEvent.pageX,y:e.nativeEvent.pageY,item,first:true};return true;},
   onResponderMove:(e:GestureResponderEvent)=>{
    const start=drag.current;
    if(!start||!move||item.locked)return;
    const dx=(e.nativeEvent.pageX-start.x)/scale,dy=(e.nativeEvent.pageY-start.y)/scale;
    const p=start.item;
    const a=p.angle*Math.PI/180;
    const next={...p};
    if(mode==='drag'){next.x+=dx;next.y+=dy;}
    else if(mode==='rotate'){
     const r=Math.max(1,p.height/2-12/scale);
     next.angle=Math.atan2(r*Math.sin(a)+dx,r*Math.cos(a)-dy)*180/Math.PI;
    }else{
     const x=(mode%2?1:-1)*p.width/2,y=(mode>1?1:-1)*p.height/2;
     const k=Math.min(2300/Math.max(p.width,p.height),Math.max(95/Math.min(p.width,p.height),1+((x*Math.cos(a)-y*Math.sin(a))*dx+(x*Math.sin(a)+y*Math.cos(a))*dy)/(x*x+y*y)));
     next.width*=k;next.height*=k;next.x+=(p.width-next.width)/2;next.y+=(p.height-next.height)/2;
    }
    move(next,start.first,id);start.first=false;
   },
  };
 }
 const box=windowBox(item);
 const x=Math.min(w*.29,Math.max(12,box.x*scale));
 const y=Math.min(h*.29,Math.max(12,box.y*scale));
 const bottom=Math.min(h*.35,Math.max(12,h-(box.y+box.height)*scale));
 return <View pointerEvents={item.serif?"none":"box-none"}  style={{position:'absolute',width:w,height:h,left:item.x*scale,top:item.y*scale,transform:[{rotate:item.angle+'deg'}]}}>
  <PrintArt item={item} scale={scale}/>
  {move&&<View style={StyleSheet.absoluteFill} {...gestures('drag')}/>}
  {press&&<Press accessibilityRole="button" accessibilityLabel={t(item.photo?'Seleccionar foto':'Agregar foto')} onPress={item.locked?()=>{start?.(id);}:press} style={[styles.hit,move&&{left:x,right:x,top:y,bottom,borderRadius:item.frame===12?w/2:0}]}>
   {!item.photo&&!item.text&&<View style={styles.plus}><Plus color={C.paper} size={20}/></View>}
  </Press>}
  {selected&&frame&&item.photo&&!item.locked&&<FrameTouch photo={item.photo} box={box} scale={scale} angle={item.angle} most={3} onChange={frame} onTap={press}/>}
  {selected&&<View style={styles.border} pointerEvents="box-none" >
   {move&&!item.locked&&[0,1,2,3].map(i=><View key={i} {...gestures(i)} style={[styles.handle,{left:i%2?w-24:0,top:i>1?h-24:0}]}><View pointerEvents="none" style={styles.dot}/></View>)}
   {move&&!item.locked&&<View {...gestures('rotate')} style={[styles.handle,{left:w/2-12,top:0,backgroundColor:C.amber}]}><RotateCw size={15} color={C.black} pointerEvents="none"/></View>}
  </View>}
 </View>;
}
export function BoardView({board,width,page,selected,choose,move,start,frame,swapping}:Props){
 const [w,h]=dimensions[board.ratio],scale=width/w;
 return <View style={{width:width*board.pages,height:h*scale,backgroundColor:C.paper,overflow:'hidden'}}>
  {Array.from({length:board.pages},(_,page)=>{
   const {value,print}=backdrop(board,page);
   return value?<View key={'bg'+page} pointerEvents="none" style={{position:'absolute',left:page*width,width,height:h*scale,backgroundColor:value.color}}>
    {value.photo&&<PrintArt item={print} scale={scale} clip={width}/>}
   </View>:null;
  })}
  {board.items.map((item,i)=>{
   if(!item.photo&&!item.text&&item.month===undefined&&!choose)return null;
   // Keep nearby pages mounted, including rotated prints across their cuts.
   if(page!==undefined&&board.pages>5){
    const distance=Math.abs(item.x+item.width/2-(page+.5)*w);
    if(distance>2*w+Math.hypot(item.width,item.height)/2)return null;
   }
   return <Piece id={i} start={start} key={i} item={item} scale={scale} selected={selected===i} press={choose?()=>choose(i):undefined} move={move} frame={frame}/>;
  })}
  {swapping&&selected!==undefined&&choose&&<Drop board={board} index={selected} scale={scale} choose={choose}/>}
  {choose&&Array.from({length:board.pages-1},(_,i)=><View key={i} pointerEvents="none" style={{position:'absolute',left:width*(i+1),height:'100%',width:1,backgroundColor:'#17151270'}}/>)}
 </View>;
}
const styles=StyleSheet.create({
 hit:{position:"absolute",top:0,bottom:0,left:0,right:0,alignItems:'center',justifyContent:'center'},
 plus:{padding:6,borderRadius:20,backgroundColor:'#0008'},
 border:{position:"absolute",inset:0,borderWidth:1,borderColor:C.amber},
 handle:{position:'absolute',width:24,height:24,borderRadius:12,alignItems:'center',justifyContent:'center'},
 dot:{width:11,height:11,borderRadius:6,backgroundColor:C.paper,borderColor:C.black,borderWidth:1},
});

function Drop({board,index,scale,choose}:{board:Board;index:number;scale:number;choose:(i:number)=>void}){
 const start=useRef({x:0,y:0});
 const p=board.items[index];
 return <View style={{position:'absolute',left:p.x*scale,top:p.y*scale,width:p.width*scale,height:p.height*scale}}
  onStartShouldSetResponder={()=>true} onResponderTerminationRequest={()=>false}
  onResponderGrant={({nativeEvent:e})=>{start.current={x:e.pageX,y:e.pageY};return true;}}
  onResponderRelease={({nativeEvent:e})=>{
   const x=p.x+p.width/2+(e.pageX-start.current.x)/scale,y=p.y+p.height/2+(e.pageY-start.current.y)/scale;
   const target=board.items.findIndex((q,i)=>i!==index&&!q.text&&x>=q.x&&x<=q.x+q.width&&y>=q.y&&y<=q.y+q.height);
   if(target>=0)choose(target);
  }}/>;
}
