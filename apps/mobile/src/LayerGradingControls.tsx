import React,{useState} from 'react';
import {View} from 'react-native';
import {bands,line,type Channel,type ColorBand} from './model';
import {validateGrading,type LayerGrading} from './layerGrading';
import type {EffectLayer} from './layers';
import {Chips,Control,Segments} from './ui';

export function LayerGradingControls({layer,onChange}:{layer:EffectLayer;onChange:(grading:LayerGrading)=>void}){
 const [channel,setChannel]=useState<Channel>('RGB');
 const [band,setBand]=useState<ColorBand>('Rojo');
 const grading=layer.grading??validateGrading(undefined);
 if(layer.type==='layer-hsl')return <View>
  <Chips items={bands} value={band} onChange={value=>setBand(value as ColorBand)}/>
  {['Hue','Saturation','Lightness'].map((label,index)=><Control key={label} name={label} value={grading.hsl[band][index]} onChange={value=>{
   const next:[number,number,number]=[...grading.hsl[band]];
   next[index]=value;
   onChange({...grading,hsl:{...grading.hsl,[band]:next}});
  }}/>)}
 </View>;
 const luminance=layer.type==='luminance-curve';
 const points=luminance?grading.luminance:grading.curves[channel];
 return <View>
  {!luminance&&<Segments items={['RGB','R','G','B']} value={channel} onChange={value=>setChannel(value as Channel)}/>}
  {points.map((point,index)=><Control key={index} name={['Black','Shadows','Midtones','Highlights','White'][index]}
   value={point*100} min={0} max={100} resetValue={line[index]*100} onChange={value=>{
    const next=[...points];next[index]=value/100;
    onChange(luminance?{...grading,luminance:next}:{...grading,curves:{...grading.curves,[channel]:next}});
   }}/>)}
 </View>;
}
