import React from 'react';
import {ScrollView,TextInput} from 'react-native';
import {blankStamp,stampPositions,type PhotoStamp} from './photoStamp';
import {C} from './theme';
import {Button,Chips,s} from './ui';

export function PhotoStampPanel({stamp,captured,onChange}:{stamp?:PhotoStamp;captured:number;onChange:(stamp?:PhotoStamp)=>void}){
 const value=stamp??blankStamp;
 const date=new Date(captured);
 const capturedDate=Number.isFinite(date.getTime())?date.toISOString().slice(0,10):undefined;
 return <ScrollView contentContainerStyle={{gap:8,paddingBottom:12}} keyboardShouldPersistTaps="handled">
  <TextInput accessibilityLabel="Photo caption" placeholder="Caption" placeholderTextColor={C.muted}
   value={value.text} maxLength={60} style={s.textInput}
   onChangeText={text=>onChange({...value,text:text.replace(/[\r\n]/g,' ')})}/>
  <Chips items={[...stampPositions]} value={value.position} onChange={position=>{
   const selected=stampPositions.find(item=>item===position);
   if(selected)onChange({...value,position:selected});
  }}/>
  {capturedDate&&<Button secondary onPress={()=>onChange({...value,date:value.date?undefined:capturedDate})}>{value.date?'Remove date':'Add project date'}</Button>}
  <Button secondary onPress={()=>onChange({...value,light:!value.light})}>{value.light?'Use dark ink':'Use light ink'}</Button>
  {stamp&&<Button secondary onPress={()=>onChange(undefined)}>Clear caption and date</Button>}
 </ScrollView>;
}
