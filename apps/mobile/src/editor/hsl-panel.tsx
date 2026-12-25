import {View} from 'react-native';
import {haptic} from '../components/ui/haptics';
import {Press} from '../components/ui/press';
import {Control} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {bandColors,bands,type ColorBand,type Edit} from './model';

export function HslPanel({edit,change,band,setBand}:{edit:Edit;change:(delta:Partial<Edit>)=>void;band:ColorBand;setBand:(band:ColorBand)=>void}){
 const t=useTranslation();
 return <>
  <View style={{flexDirection:'row',justifyContent:'space-between',paddingVertical:12}}>{bands.map((b,i)=>
   <Press scale={.88} key={b} accessibilityRole="button" accessibilityState={{selected:band===b}} hitSlop={9} accessibilityLabel={t(b)} onPress={()=>{haptic('tick');setBand(b);}}
    style={{width:26,height:26,borderRadius:15,borderColor:band===b?C.ink:'transparent',borderWidth:2,padding:3}}><View style={{flex:1,backgroundColor:bandColors[i],borderRadius:12}}/></Press>)}</View>
  {['Tono','Saturación','Luminancia'].map((name,i)=><Control key={name} name={t(name)} value={edit.hsl[band][i]} onChange={value=>{
   const next=[...edit.hsl[band]] as [number,number,number];
   next[i]=value;
   change({hsl:{...edit.hsl,[band]:next}});
  }}/>)}
 </>;
}
