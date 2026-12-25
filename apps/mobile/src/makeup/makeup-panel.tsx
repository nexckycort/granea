import React,{useState} from 'react';
import {ActivityIndicator,ScrollView,StyleSheet,View} from 'react-native';
import {Press} from '../components/ui/press';
import {Ban} from 'lucide-react-native';
import {EyePanel} from './eye-panel';
import {eyesActive} from './eye-tools';
import type {Lens} from '../lens/lens';
import {fitsSpatialBudget,type EffectLayer} from '../layers/layers';
import type {Retouch} from './person-edit';
import type {Face} from './face';
import {PersonPicker} from './person-picker';
import {applyMakeupLook,defaultMakeupStrength,makeupLooks,makeupPalettes,makeupPartNames,makeupParts,setMakeupPart,type Makeup,type MakeupLook,type MakeupPart} from './makeup';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {Chips,Control,Txt} from '../components/ui/ui';

const fullFace='Rostro completo';
const tabs=[fullFace,...makeupParts.map(part=>makeupPartNames[part])];
const styles=StyleSheet.create({
 body:{gap:4,paddingBottom:12},
 notice:{alignItems:'center',gap:10,paddingVertical:22},
 row:{gap:12,paddingVertical:10,paddingRight:8},
 tile:{width:66,alignItems:'center',gap:6},
 ring:{width:52,height:52,borderRadius:26,borderWidth:2,padding:3},
 look:{flex:1,borderRadius:22,overflow:'hidden',flexDirection:'row'},
 none:{flex:1,borderRadius:22,backgroundColor:C.raised,alignItems:'center',justifyContent:'center'},
 half:{flex:1},
 swatchRing:{width:34,height:34,borderRadius:17,borderWidth:2,padding:3},
 swatch:{flex:1,borderRadius:12},
 message:{textAlign:'center'},
});
const notices={failed:'No se pudo analizar esta foto para buscar un rostro.',none:'No se encontró ningún rostro en esta foto.',scanning:'Buscando el rostro…'};
const ring=(selected:boolean)=>({borderColor:selected?C.sand:'transparent'});

function LookTile({name,selected,onPress,look}:{name:string;selected:boolean;onPress:()=>void;look?:MakeupLook}){
 return <Press accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected}} onPress={onPress} style={styles.tile}>
  <View style={[styles.ring,ring(selected)]}>
   {look?<View style={styles.look}>
    <View style={[styles.half,{backgroundColor:look.parts.lips?.color}]}/>
    <View style={[styles.half,{backgroundColor:look.parts.blush?.color}]}/>
   </View>:<View style={styles.none}><Ban size={20} color={C.muted} strokeWidth={1.6}/></View>}
  </View>
  <Txt size={11} lines={1} color={selected?C.ink:C.muted}>{name}</Txt>
 </Press>;
}

function Looks({value,onChange}:{value?:Makeup;onChange:(makeup?:Makeup)=>void}){
 const t=useTranslation();
 return <>
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
   <LookTile name={t('Sin maquillaje')} selected={!value} onPress={()=>onChange(undefined)}/>
   {makeupLooks.map(look=><LookTile key={look.id} look={look} name={t(look.name)} selected={value?.look===look.id}
    onPress={()=>onChange(applyMakeupLook(value,look))}/>)}
  </ScrollView>
  {value&&<Control name={t('Intensidad')} value={value.strength} min={0} max={100} resetValue={defaultMakeupStrength}
   format={amount=>String(Math.round(amount))} onChange={strength=>onChange({...value,strength})}/>}
 </>;
}

function Part({part,value,onChange}:{part:MakeupPart;value?:Makeup;onChange:(makeup?:Makeup)=>void}){
 const t=useTranslation();
 const palette=makeupPalettes[part];
 const tone=value?.[part];
 return <>
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
   {palette.map((color,index)=><Press key={color} accessibilityRole="button" accessibilityLabel={t('Tono {count}',{count:index+1})}
    accessibilityState={{selected:tone?.color===color}} onPress={()=>onChange(setMakeupPart(value,part,{color,amount:tone?.amount||60}))}
    style={[styles.swatchRing,ring(tone?.color===color)]}><View style={[styles.swatch,{backgroundColor:color}]}/></Press>)}
  </ScrollView>
  <Control name={t('Intensidad')} value={tone?.amount??0} min={0} max={100} format={amount=>String(Math.round(amount))}
   onChange={amount=>onChange(setMakeupPart(value,part,{color:tone?.color??palette[0]!,amount}))}/>
 </>;
}

/**
 * `face` and `value` are the landmarks and the settings of the selected person. `face` is `undefined` while the photo is being scanned, `null` when it shows no face, and
 * `'failed'` when the scan did not run. Without a face the makeup has nowhere to go, so the
 * panel explains that instead of offering controls.
 */
export function RetouchPanel({face,value,layers=[],noise,lens,change,panel,select}:{noise?:number;lens?:Lens;select:(face:Face)=>void;face:Face|null|undefined|'failed';value:Retouch;layers?:EffectLayer[];change:(patch:Retouch)=>void;panel:'Ojos'|'Maquillaje'}){
 const t=useTranslation();
 const [tab,setTab]=useState(fullFace);
 if(!face||face==='failed')return <View style={styles.notice}>
  {face===undefined&&<ActivityIndicator color={C.sand}/>}
  <Txt size={13} color={C.muted} style={styles.message}>{t(notices[face??(face===null?'none':'scanning')])}</Txt>
 </View>;
 if(panel==='Ojos')return <><PersonPicker face={face} select={select}/><EyePanel value={value.eyes} canSharpen={fitsSpatialBudget(layers,100,noise,lens)}
  onChange={eyes=>change({eyes:eyesActive(eyes)?eyes:undefined})}/></>;
 const onChange=(makeup?:Makeup)=>change({makeup});
 const part=makeupParts.find(item=>makeupPartNames[item]===tab);
 return <><PersonPicker face={face} select={select}/><ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
  <Chips items={tabs} value={tab} onChange={setTab}/>
  {part?<Part key={part} part={part} value={value.makeup} onChange={onChange}/>:<Looks value={value.makeup} onChange={onChange}/>}
 </ScrollView></>;
}
