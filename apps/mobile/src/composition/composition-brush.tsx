import React,{useLayoutEffect,useRef} from 'react';
import {StyleSheet,View} from 'react-native';
import type {Composition} from './composition';
import {maxMaskSegments} from './composition-mask';
import {clamp,type Edit} from '../editor/model';
import {uniforms} from '../render/shader';
import {useTranslation} from '../i18n/language-provider';

export function CompositionBrush({edit,width,height,sourceWidth,sourceHeight,onChange}:{
 edit:Edit;width:number;height:number;sourceWidth:number;sourceHeight:number;onChange:(composition:Composition)=>void;
}){
 const t=useTranslation();
 const last=useRef<[number,number]|undefined>(undefined);
 // Strokes accumulate here between renders so fast moves never drop segments.
 const latest=useRef(edit.composition);
 useLayoutEffect(()=>{latest.current=edit.composition;},[edit.composition]);
 const {geom,geometry}=uniforms(edit,width,height,sourceWidth,sourceHeight);
 function paint(x:number,y:number,start=false){
  if(!start&&!last.current)return;
  const composition=latest.current;
  if(!composition?.mask||composition.mask.segments.length>=maxMaskSegments)return;
  const rawY=(y/height-.5)*geom[1];
  const rawX=(x/width-.5)*geom[0]*(1+geometry[2]*rawY)*geom[3]*geometry[0];
  const cos=Math.cos(geom[2]),sin=Math.sin(geom[2]);
  const point:[number,number]=[
   clamp((cos*rawX+sin*rawY)*geometry[3]/geometry[1]+.5,0,1),
   clamp((-sin*rawX+cos*rawY)*geometry[3]+.5,0,1),
  ];
  const previous=start?point:last.current??point;
  if(!start&&Math.hypot(point[0]-previous[0],point[1]-previous[1])<.018)return;
  last.current=point;
  latest.current={...composition,mask:{...composition.mask,segments:[...composition.mask.segments,[...previous,...point]]}};
  onChange(latest.current);
 }
 return <View style={StyleSheet.absoluteFill} accessibilityLabel={t('Pintar la máscara de mezcla')}
  onStartShouldSetResponder={()=>true}
  onResponderGrant={event=>paint(event.nativeEvent.locationX,event.nativeEvent.locationY,true)}
  onResponderMove={event=>paint(event.nativeEvent.locationX,event.nativeEvent.locationY)}
  onResponderTerminate={()=>{last.current=undefined;}}
  onResponderRelease={event=>{paint(event.nativeEvent.locationX,event.nativeEvent.locationY);last.current=undefined;}}/>;
}
