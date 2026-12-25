import {depthOf} from '../lens/depth';
import {useRef,useState} from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { haptic } from '../components/ui/haptics';
import { Press } from '../components/ui/press';
import { Modal, showDialog } from '../components/ui/dialog';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Plus,Trash2} from 'lucide-react-native';
import {Button,Chips,Control,Header,IconButton,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {cropSize,clamp,type Edit,type Photo} from '../editor/model';
import {withoutFilm} from '../frames/film-geometry';
import {PhotoRender} from '../render/engine';
import {C} from '../theme/theme';
import {newPoint,pointLimit,type Point} from './points';

type Props={photo:Photo;close:()=>void;apply:(edit:Edit)=>void};
export function Selective({photo,close,apply}:Props){
 const t=useTranslation();
 const [initial]=useState(()=>photo.edit.points??[]);
 const [points,setPoints]=useState(initial);
 const [index,select]=useState(points.length?0:-1);
 const [before,compare]=useState(false);
 const {width,height}=useWindowDimensions();
 const {w,h}=cropSize(photo.width,photo.height,photo.edit);
 const scale=Math.min((width-32)/w,height*.4/h);
 const pw=w*scale,ph=h*scale;
 const current=points[index];
 const edit={...photo.edit,points:points.length?points:undefined};
 // A pin marks a place on the photo, which film around it would move.
 const bare=withoutFilm(edit);
 function update(patch:Partial<Point>){
  setPoints(list=>list.map((p,i)=>i===index?{...p,...patch}:p));
 }
 function place(x:number,y:number){
  if(current){update({x,y});return;}
  if(points.length>=pointLimit)return;
  select(points.length);
  setPoints([...points,newPoint(x,y)]);
 }
 /** Holding a pin picks it up, and touching anywhere else brings the selected one there. */
 const grab=useRef<{index:number;dx:number;dy:number}|null>(null);
 const [dragging,setDragging]=useState(false);
 // Returning true keeps the scroll view from taking the drag over on Android.
 function start({nativeEvent:e}:GestureResponderEvent){
  const x=clamp(e.locationX/pw,0,1),y=clamp(e.locationY/ph,0,1);
  const near=points.map((p,i)=>({i,distance:Math.hypot((p.x-x)*pw,(p.y-y)*ph)})).filter(item=>item.distance<28).sort((a,b)=>a.distance-b.distance)[0];
  haptic('tick');
  setDragging(true);
  if(near){
   select(near.i);
   grab.current={index:near.i,dx:points[near.i].x-x,dy:points[near.i].y-y};
   return true;
  }
  grab.current=current||points.length<pointLimit?{index:current?index:points.length,dx:0,dy:0}:null;
  place(x,y);
  return true;
 }
 function drag({nativeEvent:e}:GestureResponderEvent){
  const held=grab.current;
  if(!held)return;
  const x=clamp(e.locationX/pw+held.dx,0,1),y=clamp(e.locationY/ph+held.dy,0,1);
  setPoints(list=>list.map((p,i)=>i===held.index?{...p,x,y}:p));
 }
 const drop=()=>{grab.current=null;setDragging(false);};
 function leave(){
  if(points===initial){close();return;}
  showDialog(t('¿Descartar los puntos?'),t('La foto original no ha cambiado.'),[
   {text:t('Cancelar'),style:'cancel'},{text:t('Descartar'),style:'destructive',onPress:close},
  ]);
 }
 const labels=points.map((_,i)=>t('Punto {n}',{n:i+1}));
 const diameter=current?2*current.radius*Math.min(pw,ph):0;
 return <Modal visible animationType="slide" onRequestClose={leave}><SafeAreaView style={s.screen}>
  <Header title={t('Puntos de control')} back={leave} right={<IconButton icon={Plus} label={t('Añadir punto')} disabled={points.length>=pointLimit||!current} onPress={()=>select(-1)}/>}/>
  <ScrollView scrollEnabled={!dragging} contentContainerStyle={styles.body}>
   <View accessible accessibilityRole="button" accessibilityLabel={t('Colocar punto en la foto')} style={[styles.frame,{width:pw,height:ph}]}
    accessibilityActions={[{name:'activate'}]} onAccessibilityAction={()=>place(.5,.5)}
    onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderTerminationRequest={()=>false}
    onResponderGrant={start} onResponderMove={drag} onResponderRelease={drop} onResponderTerminate={drop}>
    <View pointerEvents="none">
     <PhotoRender uri={photo.preview} face={photo.face} depth={depthOf(photo)} edit={before?{...bare,points:undefined}:bare}
      sourceW={photo.width} sourceH={photo.height} width={pw} height={ph}/>
     {!before&&current&&<View style={[styles.ring,{width:diameter,height:diameter,borderRadius:diameter/2,left:current.x*pw-diameter/2,top:current.y*ph-diameter/2}]}/>}
     {!before&&points.map((p,i)=><View key={i} style={[styles.pin,{left:p.x*pw-11,top:p.y*ph-11,backgroundColor:i===index?C.amber:C.paper}]}>
      <Txt color={C.bg} size={12}>{i+1}</Txt></View>)}
    </View>
   </View>
   <Txt size={13} color={C.muted}>{current?t('Arrastra el punto o toca la foto para moverlo.'):t('Toca la zona que quieras ajustar.')}</Txt>
   {points.length>0&&<Chips items={labels} value={labels[index]??''} onChange={label=>select(labels.indexOf(label))}/>}
   {current&&<>
    <Control name={t('Radio')} min={3} max={100} resetValue={25} value={current.radius*100} onChange={radius=>update({radius:radius/100})}/>
    <Control name={t('Exposición')} value={current.exposure} onChange={exposure=>update({exposure})}/>
    <Control name={t('Contraste')} value={current.contrast} onChange={contrast=>update({contrast})}/>
    <Control name={t('Saturación')} value={current.saturation} onChange={saturation=>update({saturation})}/>
    <Control name={t('Temperatura')} value={current.temperature} onChange={temperature=>update({temperature})}/>
    <Button secondary icon={Trash2} onPress={()=>{setPoints(points.filter((_,i)=>i!==index));select(points.length>1?0:-1);}}>{t('Eliminar punto')}</Button>
   </>}
  </ScrollView>
  <View style={styles.actions}>
   <Press accessibilityRole="button" onPressIn={()=>{haptic('tap');compare(true);}} onPressOut={()=>compare(false)} style={styles.compare}><Txt>{t('Ver original')}</Txt></Press>
   <Button style={styles.apply} onPress={()=>apply(edit)}>{t('Aplicar ajustes')}</Button>
  </View>
 </SafeAreaView></Modal>;
}
const styles=StyleSheet.create({
 body:{paddingHorizontal:16,paddingBottom:18,gap:7},
 frame:{alignSelf:'center',overflow:'hidden'},
 ring:{position:'absolute',borderWidth:1,borderColor:'#ffffffaa'},
 pin:{position:'absolute',width:22,height:22,borderRadius:11,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.bg},
 actions:{flexDirection:'row',alignItems:'center',padding:14,gap:14},
 compare:{padding:12,minHeight:44,justifyContent:'center'},apply:{flex:1},
});
