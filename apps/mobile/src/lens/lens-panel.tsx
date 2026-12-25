import {useState,type ReactNode} from 'react';
import {ActivityIndicator,ScrollView,StyleSheet,View} from 'react-native';
import {Crosshair,RotateCcw,SlidersHorizontal,Trash2,X} from 'lucide-react-native';
import {Button,Chips,Control,Txt} from '../components/ui/ui';
import type {Edit} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {fitsSpatialBudget} from '../layers/layers';
import {eyeSharpness} from '../makeup/person-edit';
import {C} from '../theme/theme';
import {apertureLabel,bladeRange,characterOf,characters,looseLens,newLens,stopIndex,stops,type CharacterName,type Lens,type Look} from './lens';
import type {DepthState} from './use-depth-scans';

const none='Sin lente';
const choices=[none,...characters.map(({name})=>name)] as const;
const base=characters[0].look;
const details:{key:Exclude<keyof Look,'blades'>;name:string;min?:number}[]=[
 {key:'roundness',name:'Redondez de las hojas',min:0},{key:'catEye',name:'Ojo de gato en las esquinas',min:0},
 {key:'swirl',name:'Remolino del fondo',min:0},{key:'glow',name:'Resplandor',min:0},{key:'rim',name:'Borde de las luces'},
];

/** `depth` says whether the photo has been measured, which starts as soon as the edit gets a lens. */
export function LensPanel({edit,depth,change,retry}:{edit:Edit;depth:DepthState;change:(delta:{lens:Lens|undefined})=>void;retry:()=>void}){
 const t=useTranslation();
 const {lens}=edit;
 const remove=()=>change({lens:undefined});
 if(edit.composition)return <Notice text={t('El desenfoque de lente no está disponible con composiciones de dos fotos.')}>
  {lens&&<Button secondary icon={Trash2} onPress={remove}>{t('Quitar lente')}</Button>}
 </Notice>;
 if(!lens&&!fitsSpatialBudget(edit.layers??[],eyeSharpness(edit),edit.cleanup?.noise,newLens()))
  return <Notice text={t('Desactiva un efecto espacial o la reducción de ruido para usar una lente.')}/>;
 if(lens&&depth==='measuring')return <Notice busy text={t('Midiendo la profundidad de la foto…')}>
  <Button secondary icon={X} onPress={remove}>{t('Cancelar')}</Button>
 </Notice>;
 if(lens&&depth!=='ready')return <Notice text={t('No se pudo medir la profundidad de la foto. Vuelve a intentarlo o quita la lente.')}>
  <Button icon={RotateCcw} onPress={retry}>{t('Reintentar')}</Button>
  <Button secondary icon={Trash2} onPress={remove}>{t('Quitar lente')}</Button>
 </Notice>;
 function choose(name:typeof none|CharacterName){
  const character=characters.find(item=>item.name===name);
  if(!character)remove();
  else change({lens:{...(lens??newLens()),...character.look}});
 }
 return <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
  <Chips<string> items={choices} value={lens?characterOf(lens)??'':none} onChange={name=>choose(name as CharacterName)}/>
  {lens?<Settings lens={lens} onChange={next=>change({lens:next})}/>:
   <Txt size={13} color={C.muted}>{t('Elige una lente para desenfocar según la distancia. La foto se mide en tu dispositivo.')}</Txt>}
 </ScrollView>;
}

function Settings({lens,onChange}:{lens:Lens;onChange:(lens:Lens)=>void}){
 const t=useTranslation();
 const [open,setOpen]=useState(false);
 return <>
  <Txt size={12} color={C.muted}>{t('Toca la foto para elegir qué queda enfocado.')}</Txt>
  <Control name={t('Apertura')} min={0} max={stops.length-1} resetValue={stopIndex(newLens().aperture)} value={stopIndex(lens.aperture)}
   format={()=>apertureLabel(lens.aperture)} onChange={index=>onChange({...lens,aperture:stops[Math.round(index)]})}/>
  {open&&<>
   <Control name={t('Hojas del diafragma')} min={bladeRange[0]} max={bladeRange[1]} resetValue={base.blades} format={String} value={lens.blades} onChange={blades=>onChange({...lens,blades:Math.round(blades)})}/>
   {details.map(({key,name,min})=><Control key={key} name={t(name)} min={min} resetValue={base[key]} value={lens[key]} onChange={value=>onChange({...lens,[key]:value})}/>)}
  </>}
  <View style={styles.actions}>
   <Button secondary icon={SlidersHorizontal} style={styles.grow} onPress={()=>setOpen(!open)}>{t(open?'Menos ajustes':'Más ajustes')}</Button>
   {lens.focus&&<Button secondary icon={Crosshair} style={styles.grow} onPress={()=>onChange(looseLens(lens))}>{t('Enfoque automático')}</Button>}
  </View>
 </>;
}

function Notice({text,busy,children}:{text:string;busy?:boolean;children?:ReactNode}){
 return <ScrollView contentContainerStyle={styles.notice}>
  {busy&&<ActivityIndicator color={C.amber}/>}
  <View accessible accessibilityLiveRegion="polite"><Txt size={14}>{text}</Txt></View>
  {children}
 </ScrollView>;
}

const styles=StyleSheet.create({
 content:{gap:4,paddingBottom:12},
 notice:{gap:12,paddingVertical:12},
 actions:{flexDirection:'row',gap:8,paddingTop:6},
 grow:{flex:1},
});
