import {Canvas,Picture,createPicture} from '@shopify/react-native-skia';
import {memo,useMemo,useRef} from 'react';
import {Pressable,StyleSheet,View,type GestureResponderEvent} from 'react-native';
import {Plus,RotateCw} from 'lucide-react-native';
import {useSharedImage} from '../lib/image-cache';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {drawPrint} from './print';
import {dimensions,type Print,type Board} from './composition';

export const PrintArt=memo(function PrintArt({item,scale}:{item:Print;scale:number}){
 const image=useSharedImage(item.photo?.preview);
 const {width,height,frame,photo}=item;
 const picture=useMemo(()=>createPicture(canvas=>{
  canvas.scale(scale,scale);
  drawPrint(canvas,{width,height,frame,photo,x:0,y:0,angle:0},image);
 },{width:width*scale,height:height*scale}),[image,scale,width,height,frame,photo]);
 return <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}><Picture picture={picture}/></Canvas>;
});

type Props={board:Board;width:number;selected?:number;choose?:(index:number)=>void;move?:(item:Print,first:boolean)=>void};
function Piece({item,scale,selected,press,move}:{item:Print;scale:number;selected:boolean;press?:()=>void;move?:Props['move']}){
 const t=useTranslation();
 const drag=useRef<{x:number;y:number;item:Print;first:boolean} | null>(null);
 const w=item.width*scale,h=item.height*scale;
 function gestures(mode:'drag'|'rotate'|number){
  return {
   onStartShouldSetResponder:()=>true,
   onResponderTerminationRequest:()=>false,
   onResponderGrant:(e:GestureResponderEvent)=>{drag.current={x:e.nativeEvent.pageX,y:e.nativeEvent.pageY,item,first:true};},
   onResponderMove:(e:GestureResponderEvent)=>{
    const start=drag.current;
    if(!start||!move)return;
    const dx=(e.nativeEvent.pageX-start.x)/scale,dy=(e.nativeEvent.pageY-start.y)/scale;
    const p=start.item;
    const a=p.angle*Math.PI/180;
    const next={...p};
    if(mode==='drag'){next.x+=dx;next.y+=dy;}
    else if(mode==='rotate'){
     const r=p.height/2;
     next.angle=Math.atan2(r*Math.sin(a)+dx,r*Math.cos(a)-dy)*180/Math.PI;
    }else{
     const x=(mode%2?1:-1)*p.width/2,y=(mode>1?1:-1)*p.height/2;
     const k=Math.min(2300/Math.max(p.width,p.height),Math.max(95/Math.min(p.width,p.height),1+((x*Math.cos(a)-y*Math.sin(a))*dx+(x*Math.sin(a)+y*Math.cos(a))*dy)/(x*x+y*y)));
     next.width*=k;next.height*=k;next.x+=(p.width-next.width)/2;next.y+=(p.height-next.height)/2;
    }
    move(next,start.first);start.first=false;
   },
  };
 }
 return <View pointerEvents="box-none" style={{position:'absolute',width:w,height:h,left:item.x*scale,top:item.y*scale,transform:[{rotate:item.angle+'deg'}]}}>
  <PrintArt item={item} scale={scale}/>
  {press&&<Pressable accessibilityRole="button" accessibilityLabel={t(item.photo?'Seleccionar foto':'Agregar foto')} onPress={press} style={styles.hit}>
   {!item.photo&&<View style={styles.plus}><Plus color={C.paper} size={20}/></View>}
  </Pressable>}
  {selected&&<View style={styles.border} pointerEvents={move?'auto':'none'} {...(move?gestures('drag'):{})}>
   {move&&[0,1,2,3].map(i=><View key={i} {...gestures(i)} style={[styles.handle,{left:i%2?w-24:0,top:i>1?h-24:0}]}><View pointerEvents="none" style={styles.dot}/></View>)}
   {move&&<View {...gestures('rotate')} style={[styles.handle,{left:w/2-12,top:0,backgroundColor:C.amber}]}><RotateCw size={15} color={C.black} pointerEvents="none"/></View>}
  </View>}
 </View>;
}
export function BoardView({board,width,selected,choose,move}:Props){
 const [w,h]=dimensions[board.ratio],scale=width/w;
 return <View style={{width:width*board.pages,height:h*scale,backgroundColor:C.paper,overflow:'hidden'}}>
  {board.items.map((item,i)=>!item.photo&&!choose?null:<Piece key={i} item={item} scale={scale} selected={selected===i} press={choose?()=>choose(i):undefined} move={move}/>)}
  {choose&&Array.from({length:board.pages-1},(_,i)=><View key={i} pointerEvents="none" style={{position:'absolute',left:width*(i+1),height:'100%',width:1,backgroundColor:'#17151270'}}/>)}
 </View>;
}
const styles=StyleSheet.create({
 hit:{position:"absolute",inset:0,alignItems:'center',justifyContent:'center'},
 plus:{padding:6,borderRadius:20,backgroundColor:'#0008'},
 border:{position:"absolute",inset:0,borderWidth:1,borderColor:C.amber},
 handle:{position:'absolute',width:24,height:24,borderRadius:12,alignItems:'center',justifyContent:'center'},
 dot:{width:11,height:11,borderRadius:6,backgroundColor:C.paper,borderColor:C.black,borderWidth:1},
});
