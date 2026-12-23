import {useState} from 'react';
import {ScrollView,StyleSheet,View} from 'react-native';
import {Press} from '../components/ui/press';
import {eyeLabels,eyeTools,lenses,neutralEyes,type EyeEdit,type EyeTool} from './eye-tools';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {Chips,Control,Txt} from '../components/ui/ui';

const styles=StyleSheet.create({
 body:{gap:8,paddingBottom:8},colors:{gap:8},tile:{alignItems:'center',gap:3,minWidth:62,paddingVertical:4},
 rim:{width:41,height:41,borderRadius:21,padding:3,borderWidth:2},
 iris:{flex:1,borderRadius:18,alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:'#0004'},
 pupil:{height:13,width:13,borderRadius:7,backgroundColor:'#171514'},
 shine:{position:'absolute',width:6,height:6,borderRadius:3,left:8,top:7,backgroundColor:'#FFFFFFCA'},
});
const tabs=eyeTools.map(key=>eyeLabels[key]);

export function EyePanel({value=neutralEyes,onChange,canSharpen}:{value?:EyeEdit;onChange:(value:EyeEdit)=>void;canSharpen:boolean}){
 const t=useTranslation();
 const [tool,setTool]=useState<EyeTool>('lens');
 return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
  <Chips items={tabs} value={eyeLabels[tool]} onChange={label=>setTool(eyeTools[tabs.indexOf(label)]!)}/>
  {tool==='lens'?<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colors}>
   {lenses.map(({color,name})=>{
    const selected=value.color===color&&value.lens>0;
    return <Press key={color} accessibilityRole="button" accessibilityLabel={t(name)} accessibilityState={{selected}}
     style={styles.tile} onPress={()=>onChange({...value,color,lens:selected?0:value.lens||60})}>
     <View style={[styles.rim,{borderColor:selected?C.amber:'transparent'}]}>
      <View style={[styles.iris,{backgroundColor:color}]}><View style={styles.pupil}/><View style={styles.shine}/></View>
     </View>
     <Txt size={11} color={selected?C.amber:C.muted}>{t(name)}</Txt>
    </Press>;
   })}
  </ScrollView>:null}
  {tool==='sharpness'&&!canSharpen&&!value.sharpness?<Txt color={C.muted}>{t('Desactiva un efecto espacial para ajustar la nitidez de los ojos.')}</Txt>:
   <Control key={tool} name={t(tool==='lens'?'Intensidad':eyeLabels[tool])} min={0} max={100} value={value[tool]}
    format={amount=>String(Math.round(amount))} onChange={amount=>onChange({...value,[tool]:amount})}/>}
 </ScrollView>;
}
