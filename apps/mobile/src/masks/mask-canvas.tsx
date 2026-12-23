import {useMemo,useRef,useState} from 'react';
import {StyleSheet,View,type GestureResponderEvent} from 'react-native';
import Svg,{Circle,Line,Polyline} from 'react-native-svg';
import {showDialog} from '../components/ui/dialog';
import {haptic} from '../components/ui/haptics';
import {clamp,type Edit,type Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {uniforms} from '../render/shader';
import {C} from '../theme/theme';
import {photoMapper,photoScale} from './mask-geometry';
import {addStroke,isShape,maxStrokes,type RasterArea,type ShapeArea} from './mask-model';
import type {Masks} from './use-masks';

type Frame={width:number;height:number};

/** Touches and outlines of the selected mask, over the preview. */
export function MaskCanvas({masks,photo,edit,...frame}:Frame&{masks:Masks;photo:Photo;edit:Edit}){
 const area=masks.selected?.area;
 if(!masks.touching||!area)return null;
 return isShape(area)?<ShapeHandle area={area} onChange={next=>masks.patch({area:next})} {...frame}/>
  :<BrushCanvas area={area} masks={masks} photo={photo} edit={edit} {...frame}/>;
}

const nudges={up:'Mover arriba',down:'Mover abajo',left:'Mover a la izquierda',right:'Mover a la derecha'};
function ShapeHandle({area,width,height,onChange}:Frame&{area:ShapeArea;onChange:(area:ShapeArea)=>void}){
 const t=useTranslation();
 const move=({nativeEvent:e}:GestureResponderEvent)=>onChange({...area,x:clamp(e.locationX/width,0,1),y:clamp(e.locationY/height,0,1)});
 const {x,y,radius}=area;
 return <>
  <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
   {area.kind==='Degradado'?<>
    <Line x1={0} y1={height*y} x2={width} y2={height*y} stroke={C.ink} strokeWidth={2}/>
    <Line x1={0} y1={height*(y-radius)} x2={width} y2={height*(y-radius)} stroke="#ffffff80"/>
   </>:<Circle cx={x*width} cy={y*height} r={radius*height} fill="#ffffff08" stroke={C.ink} strokeWidth={1.2}/>}
   <Circle cx={x*width} cy={y*height} r={5} fill={C.ink}/>
  </Svg>
  <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={t('Toca la foto para mover la máscara.')}
   accessibilityActions={Object.entries(nudges).map(([name,label])=>({name,label:t(label)}))}
   onAccessibilityAction={({nativeEvent:{actionName:to}})=>onChange({...area,
    x:clamp(x+(to==='right'?.1:to==='left'?-.1:0),0,1),y:clamp(y+(to==='down'?.1:to==='up'?-.1:0),0,1)})}
   onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderGrant={event=>{haptic('tick');move(event);}} onResponderMove={move}/>
 </>;
}

/** Draws the finger's path on its own and hands over one finished stroke, so the photo renders once per stroke. */
function BrushCanvas({area,masks,photo,edit,width,height}:Frame&{area:RasterArea;masks:Masks;photo:Photo;edit:Edit}){
 const t=useTranslation();
 const {session:{brush,size},selected,change,dispatch}=masks;
 const path=useRef<number[]|null>(null);
 const [live,setLive]=useState<number[]>([]);
 const map=useMemo(()=>photoMapper(uniforms(edit,width,height,photo.width,photo.height)),[edit,width,height,photo.width,photo.height]);
 const diameter=size*Math.max(width,height);
 function extend({nativeEvent:{locationX,locationY}}:GestureResponderEvent){
  const points=path.current;
  if(!points)return;
  const x=clamp(locationX,0,width),y=clamp(locationY,0,height);
  if(Math.hypot(x-points[points.length-2],y-points[points.length-1])<Math.max(3,diameter*.12))return;
  points.push(x,y);
  setLive([...points]);
 }
 function clear(){path.current=null;setLive([]);}
 function finish(){
  const points=path.current;
  clear();
  if(!points||!selected)return;
  if(area.strokes.length>=maxStrokes){showDialog(t('Llegaste al máximo de trazos. Deshaz alguno para continuar.'));return;}
  const placed=points.flatMap((_,i)=>i%2?[]:map(points[i]/width,points[i+1]/height));
  change(list=>addStroke(list,selected.id,{path:placed,size:diameter*photoScale(map,width,height,photo.width,photo.height),add:brush==='add'}));
 }
 const color=brush==='add'?C.danger:C.paper;
 const line=live.reduce((text,value,i)=>text+value+(i%2?' ':','),'');
 return <>
  <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
   {live.length===2?<Circle cx={live[0]} cy={live[1]} r={diameter/2} fill={color} opacity={.55}/>
    :live.length>2?<Polyline points={line} fill="none" stroke={color} strokeWidth={diameter} strokeLinecap="round" strokeLinejoin="round" opacity={.55}/>:null}
  </Svg>
  <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={t(brush==='add'?'Pinta sobre la foto para añadir a la máscara.':'Pinta sobre la foto para quitar de la máscara.')}
   onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderTerminationRequest={()=>false}
   onResponderGrant={({nativeEvent:e})=>{path.current=[e.locationX,e.locationY];setLive(path.current);dispatch({type:'overlay',visible:true});}}
   onResponderMove={extend} onResponderRelease={finish} onResponderTerminate={clear}/>
 </>;
}
