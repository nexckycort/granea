import React,{useEffect,useRef,useState} from 'react';
import { ActivityIndicator, Image, ScrollView, TextInput, View } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import {File} from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {ImageIcon,Upload} from 'lucide-react-native';
import {pickPictures} from '../collage/save';
import {Button,Txt,s} from '../components/ui/ui';
import type {Recipe} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {authorLimit} from './preset-qr';
import {cardSize} from './qr-card';
import {useQrCard} from './use-qr-card';

export function PresetQrShare({recipe,author,onAuthor}:{recipe:Recipe;author:string;onAuthor:(author:string)=>void}){
 const t=useTranslation();
 const [photo,setPhoto]=useState(recipe.image);
 const [busy,setBusy]=useState(false);
 const picked=useRef<string[]>([]);
 const {preview,uri,error}=useQrCard(recipe,author,photo);
 useEffect(()=>{
  const files=picked.current;
  return()=>{for(const file of files){try{new File(file).delete();}catch{}}};
 },[]);

 async function run(action:()=>Promise<void>){
  setBusy(true);
  try{await action();}
  catch(reason){showDialog(t('Compartir con QR'),t(reason instanceof Error?reason.message:String(reason)));}
  finally{setBusy(false);}
 }
 const choosePhoto=()=>run(async()=>{
  const [picture]=await pickPictures(1,file=>picked.current.push(file));
  if(picture)setPhoto(picture.preview);
 });
 const share=(file:string)=>run(async()=>{
  if(!await Sharing.isAvailableAsync())throw new Error('Compartir no está disponible en este dispositivo.');
  await Sharing.shareAsync(file,{mimeType:'image/jpeg',UTI:'public.jpeg'});
 });

 return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:10}}>
  <TextInput cursorColor={C.amber} selectionColor={C.amber} accessibilityLabel={t('Autor del preset')} placeholder={t('Autor (opcional)')} placeholderTextColor={C.muted}
   value={author} maxLength={authorLimit} onChangeText={onAuthor} style={s.textInput}/>
  {error!==undefined?<Txt color={C.danger}>{t(error)}</Txt>:<View style={{aspectRatio:cardSize.width/cardSize.height,borderRadius:12,overflow:'hidden',backgroundColor:C.surface,justifyContent:'center'}}>
   {preview?<Image source={{uri:preview}} accessibilityLabel={t('Tarjeta QR de {name}',{name:recipe.name})} style={{width:'100%',height:'100%'}}/>:<ActivityIndicator color={C.sand}/>}
  </View>}
  <Txt size={12} color={C.muted}>{t('La tarjeta incluye la foto que ves. Los ajustes viajan dentro del código, sin internet ni cuentas.')}</Txt>
  <Button secondary icon={ImageIcon} disabled={busy} onPress={()=>void choosePhoto()}>{t('Cambiar foto')}</Button>
  <Button icon={Upload} disabled={busy||!uri} onPress={()=>{if(uri)void share(uri);}}>{t('Compartir tarjeta')}</Button>
 </ScrollView>;
}
