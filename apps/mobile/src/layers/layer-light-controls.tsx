import React from 'react';
import {View} from 'react-native';
import {Control,Segments} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {lightKind,lightPlacement,lightVariants} from './layer-lights';
import type {EffectLayer} from './layers';

const variants=Array.from({length:lightVariants},(_,index)=>String(index+1));

/** Picks a placement of a light, or moves it from there. A leak only moves along the edge it enters by. */
export function LayerLightControls({layer,onChange}:{layer:EffectLayer;onChange:(values:Partial<EffectLayer>)=>void}){
 const t=useTranslation();
 const kind=lightKind(layer.type);
 if(!kind)return null;
 const fixed=lightPlacement(kind,layer.variant);
 const {x=fixed.x,y=fixed.y}=layer;
 const leak=kind==='edge-leak',upright=fixed.angle%180===0;
 return <View>
  <Segments items={variants} value={String((layer.variant??0)%lightVariants+1)} onChange={value=>onChange({variant:Number(value)-1,x:undefined,y:undefined})}/>
  {!(leak&&upright)&&<Control name={t('Posición horizontal')} value={x*100} min={0} max={100} resetValue={fixed.x*100} onChange={value=>onChange({x:value/100,y})}/>}
  {!(leak&&!upright)&&<Control name={t('Posición vertical')} value={y*100} min={0} max={100} resetValue={fixed.y*100} onChange={value=>onChange({x,y:value/100})}/>}
 </View>;
}
