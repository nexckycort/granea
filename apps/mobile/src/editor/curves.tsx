import React,{useState} from 'react';
import {View,Pressable} from 'react-native';
import {ChartSpline} from 'lucide-react-native';
import Svg,{Line,Polyline,Circle as Dot} from 'react-native-svg';
import {C} from '../theme/theme';
import {clamp,type Edit,type Channel} from './model';
import {Segments,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';

export function Curves({edit,set}:{edit:Edit;set:(value:Partial<Edit>)=>void}){
 const t = useTranslation();
 const [channel,setChannel]=useState<Channel>('RGB');
 const [active,setActive]=useState(2);const [width,setWidth]=useState(280);
 const height=165; const values=edit.curves[channel];
 const data=values.map((v,i)=>[i*(width-12)/4+6,height-6-v*(height-12)]);
 const change=(v:number,i=active)=>{const next=[...values];next[i]=clamp(v,0,1);set({curves:{...edit.curves,[channel]:next}})};
 const color=channel==='R'?'#C65B54':channel==='G'?'#78A66B':channel==='B'?'#6694CF':C.sand;
 return <View style={{gap:12}}><Segments items={['RGB','R','G','B']} value={channel} onChange={setChannel}/><View onLayout={e=>setWidth(e.nativeEvent.layout.width)} style={{height,backgroundColor:'#131312',borderWidth:1,borderColor:C.line,borderRadius:5,overflow:'hidden'}} onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderGrant={e=>{const i=clamp(Math.round((e.nativeEvent.locationX-6)/(width-12)*4),0,4);setActive(i);change((height-6-e.nativeEvent.locationY)/(height-12),i)}} onResponderMove={e=>change((height-6-e.nativeEvent.locationY)/(height-12))}><Svg width={width} height={height} pointerEvents="none">{[0,1,2,3,4].map(i=><React.Fragment key={i}><Line x1={6+i*(width-12)/4} y1={0} x2={6+i*(width-12)/4} y2={height} stroke={C.line}/><Line x1={0} y1={6+i*(height-12)/4} x2={width} y2={6+i*(height-12)/4} stroke={C.line}/></React.Fragment>)}<Line x1={6} y1={height-6} x2={width-6} y2={6} stroke={C.faint} strokeDasharray="4 4"/><Polyline points={data.map(d=>d.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={1.8}/>{data.map(([x,y],i)=><Dot key={i} cx={x} cy={y} r={active===i?5.5:4} fill={C.ink}/>)}</Svg></View><View style={{flexDirection:'row',gap:8}}>{[[0,.25,.5,.75,1],[.04,.18,.5,.85,.98],[.1,.32,.53,.73,.93]].map((curve,i)=><Pressable key={i} onPress={()=>set({curves:{...edit.curves,[channel]:curve}})} style={{flex:1,padding:10,backgroundColor:C.raised,borderRadius:8,alignItems:'center'}}><ChartSpline color={C.sand} size={18}/><Txt size={10} color={C.muted}>{t(['Lineal','Contraste','Suave'][i])}</Txt></Pressable>)}</View></View>;
}
