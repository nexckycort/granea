import React from 'react';
import {ScrollView,TextInput} from 'react-native';
import {inks,fonts,dates,blankStamp,stampPositions,type PhotoStamp} from './photo-stamp';
import {C} from '../theme/theme';
import {Button,Chips,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';

export function PhotoStampPanel({stamp,captured,onChange}:{stamp?:PhotoStamp;captured:number;onChange:(stamp?:PhotoStamp)=>void}){
 const t=useTranslation();
 const value=stamp??blankStamp;
 const date=new Date(captured);
 const capturedDate=Number.isFinite(date.getTime())?date.toISOString().slice(0,10):undefined;
 return <ScrollView contentContainerStyle={{gap:8,paddingBottom:12}} keyboardShouldPersistTaps="handled">
  <TextInput cursorColor={C.amber} selectionColor={C.amber} accessibilityLabel={t('Texto de la foto')} placeholder={t('Texto')} placeholderTextColor={C.muted}
   value={value.text} maxLength={60} style={s.textInput}
   onChangeText={text=>onChange({...value,text:text.replace(/[\r\n]/g,' ')})}/>
  <Chips items={[...stampPositions]} value={value.position} onChange={position=>{
   const selected=stampPositions.find(item=>item===position);
   if(selected)onChange({...value,position:selected});
  }}/>
  <Chips items={fonts} value={value.font??'Inter'} onChange={font=>onChange({...value,font})}/>
  <Chips items={inks} value={value.ink??'Classic'} onChange={ink=>onChange({...value,ink})}/>
  {value.date&&<Chips items={dates} value={value.format??dates[0]} onChange={format=>onChange({...value,format})}/>}
  {capturedDate&&<Button secondary onPress={()=>onChange({...value,date:value.date?undefined:capturedDate})}>{t(value.date?'Quitar fecha':'Añadir fecha del proyecto')}</Button>}
  <Button secondary onPress={()=>onChange({...value,ink:'Classic',light:!value.light})}>{t(value.light?'Usar tinta oscura':'Usar tinta clara')}</Button>
  {stamp&&<Button secondary onPress={()=>onChange(undefined)}>{t('Borrar texto y fecha')}</Button>}
 </ScrollView>;
}
