import React,{useMemo} from 'react';
import {ScrollView,StyleSheet,TextInput,View} from 'react-native';
import {haptic} from '../components/ui/haptics';
import {Press} from '../components/ui/press';
import {Control,Txt,s} from '../components/ui/ui';
import {cropSize,uid,type Edit,type Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {defaultLabel,effects,type EffectLayer} from '../layers/layers';
import {depthOf} from '../lens/depth';
import {PhotoRender} from '../render/engine';
import {C} from '../theme/theme';
import {labelLimit} from './edge-font';
import {filmKind,filmKinds,withoutFilm,type FilmKind} from './film-geometry';

const tile=84;
const nameOf=(film:FilmKind)=>effects.find(effect=>effect.id===film)!.name;

export const newFilm=(film:FilmKind,previous?:EffectLayer,label=defaultLabel):EffectLayer=>({
 id:uid(),type:film,amount:previous?.amount??1,label:previous?.label??label.slice(0,labelLimit),intensity:previous?.intensity??100,enabled:true,
});

/** Chooses the film around the photo. A photo has one film at most, and changing it keeps the number and the text. */
export function FilmPicker({photo,edit,label,onChange}:{photo:Photo;edit:Edit;/** Text for a new film, such as the camera of the photo. */label?:string;onChange:(layers:EffectLayer[],selected?:string)=>void}){
 const t=useTranslation();
 const current=edit.layers?.findLast(layer=>filmKind(layer.type));
 const choices=useMemo(()=>{
  const bare=withoutFilm(edit);
  return [undefined,...filmKinds].map(film=>{
   const layer=film&&newFilm(film,current,label);
   return {film,layer,edit:layer?{...bare,layers:[...bare.layers??[],layer]}:bare};
  });
 },[edit,current,label]);
 const {w,h}=cropSize(photo.width,photo.height,edit);
 const scale=tile/Math.max(w,h);
 return <View style={styles.box}>
  <Txt size={13} color={C.ink}>{t('Bordes de película')}</Txt>
  <Txt size={12} color={C.muted}>{t('La película rodea la foto a tamaño real y no la tapa.')}</Txt>
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
   {choices.map(({film,layer,edit:shown})=>{
    const name=t(film?nameOf(film):'Sin borde'),selected=film===(current&&filmKind(current.type));
    return <Press key={film??'none'} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected}} style={styles.choice}
     onPress={()=>{haptic('tick');if(!selected)onChange(shown.layers??[],layer?.id);}}>
     <View style={[styles.frame,selected&&styles.selected]}>
      <PhotoRender uri={photo.thumb??photo.preview} fallback={photo.preview} face={photo.face} depth={depthOf(photo)} edit={shown}
       sourceW={photo.width} sourceH={photo.height} width={w*scale} height={h*scale}/>
     </View>
     <Txt size={12} lines={1} color={selected?C.paper:C.muted}>{name}</Txt>
    </Press>;
   })}
  </ScrollView>
 </View>;
}

/** What the edge of the film says. */
export function FilmControls({layer,onChange}:{layer:EffectLayer;onChange:(values:Partial<EffectLayer>)=>void}){
 const t=useTranslation();
 return <View style={styles.box}>
  <TextInput cursorColor={C.amber} selectionColor={C.amber} accessibilityLabel={t('Texto del borde')} placeholder={t('Texto del borde')} placeholderTextColor={C.muted}
   autoCapitalize="characters" value={layer.label??defaultLabel} maxLength={labelLimit} style={s.textInput} onChangeText={label=>onChange({label:label.replace(/[\r\n]/g,' ')})}/>
  <Control name={t('Número de fotograma')} value={layer.amount} min={0} max={99} resetValue={1} format={value=>String(Math.round(value))} onChange={amount=>onChange({amount})}/>
  <Control name={t('Brillo del texto')} value={layer.intensity} min={1} max={100} resetValue={100} onChange={intensity=>onChange({intensity})}/>
 </View>;
}

const styles=StyleSheet.create({
 box:{gap:6},
 row:{gap:8,alignItems:'flex-end'},
 choice:{alignItems:'center',gap:4,minWidth:tile+8,minHeight:44},
 frame:{height:tile+8,justifyContent:'center',padding:2,borderWidth:1.5,borderRadius:6,borderColor:'transparent'},
 selected:{borderColor:C.amber},
});
