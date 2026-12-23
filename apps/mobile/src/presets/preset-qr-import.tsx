import {ColorType,AlphaType,Skia} from '@shopify/react-native-skia';
import {discardPicked} from '../lib/picked-files';
import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Image,ScrollView,View} from 'react-native';
import {File} from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import {ImageIcon} from 'lucide-react-native';
import {jpeg} from '../collage/save';
import {Button,Txt} from '../components/ui/ui';
import {freshEdit,photoRecipeEdit,type Recipe} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {assetFile} from '../lib/asset-file';
import {images} from '../lib/images';
import {PhotoRender} from '../render/engine';
import {C} from '../theme/theme';
import {decodePresetQr,recipeAuthor} from './preset-qr';
import {readQr} from './qr-image';
import {QrScanner} from './qr-scanner';

const sample={width:1080,height:1350};
const print={width:140,height:175};

async function readImage(uri:string){
 const data=Skia.Data.fromBytes(await new File(uri).bytes());
 try{
  const image=Skia.Image.MakeImageFromEncoded(data);
  if(!image)return;
  try{
   const width=image.width(),height=image.height();
   const pixels=image.readPixels(0,0,{width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul});
   return pixels instanceof Uint8Array?readQr({data:pixels,width,height},'RGBA',1500):undefined;
  }finally{image.dispose();}
 }finally{data.dispose();}
}

/** Tries a fast small copy first, then a larger one for a small code inside a big photo. */
async function codeFromPhoto(asset:ImagePicker.ImagePickerAsset){
 for(const edge of [1600,3200]){
  const {uri}=await jpeg(asset.uri,edge,asset.width,asset.height);
  try{
   const code=await readImage(uri);
   if(code)return code;
  }finally{new File(uri).delete();}
  if(Math.max(asset.width,asset.height)<=edge)break;
 }
 throw new Error('No se encontró un código QR en la imagen.');
}

export function PresetQrImport({onImport}:{onImport:(recipe:Recipe)=>void}){
 const t=useTranslation();
 const [found,setFound]=useState<Recipe>();
 const [error,setError]=useState<string>();
 const [busy,setBusy]=useState(false);
 const fail=(reason:unknown)=>setError(reason instanceof Error?reason.message:String(reason));
 function read(code:string){
  try{setFound(decodePresetQr(code));setError(undefined);}
  catch(reason){fail(reason);}
 }
 async function choose(){
  setBusy(true);
  try{
   const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:1});
   const asset=result.assets?.[0];
   if(asset)try{read(await codeFromPhoto(asset));}finally{discardPicked(asset.uri);}
  }catch(reason){fail(reason);}
  finally{setBusy(false);}
 }
 if(found)return <FoundPreset recipe={found} onImport={()=>onImport(found)} onCancel={()=>setFound(undefined)}/>;
 return <ScrollView contentContainerStyle={{gap:10}}>
  {busy?<ActivityIndicator color={C.sand}/>:<QrScanner onCode={read}/>}
  <Txt size={13} color={error?C.danger:C.muted} style={{textAlign:'center'}}>{t(error??'Apunta al código de una tarjeta de Granea o elige su imagen.')}</Txt>
  <Button secondary icon={ImageIcon} disabled={busy} onPress={()=>void choose()}>{t('Elegir imagen con QR')}</Button>
 </ScrollView>;
}

function FoundPreset({recipe,onImport,onCancel}:{recipe:Recipe;onImport:()=>void;onCancel:()=>void}){
 const t=useTranslation();
 const [uri,setUri]=useState<string>();
 const [edit]=useState(()=>photoRecipeEdit(freshEdit(),recipe));
 useEffect(()=>{
  let active=true;
  assetFile(images.portrait).then(file=>{if(active)setUri(file.uri);},()=>{});
  return()=>{active=false;};
 },[]);
 const author=recipeAuthor(recipe);
 return <ScrollView contentContainerStyle={{gap:12}}>
  <View style={{flexDirection:'row',justifyContent:'center',gap:12}}>
   <View style={{gap:6,alignItems:'center'}}><Image source={images.portrait} style={[print,{borderRadius:8}]}/><Txt size={12} color={C.muted}>{t('Antes')}</Txt></View>
   <View style={{gap:6,alignItems:'center'}}>
    <View style={[print,{borderRadius:8,overflow:'hidden',backgroundColor:C.surface}]}>{uri&&<PhotoRender uri={uri} edit={edit} {...print} sourceW={sample.width} sourceH={sample.height}/>}</View>
    <Txt size={12} color={C.muted}>{t('Después')}</Txt>
   </View>
  </View>
  <View style={{gap:4,alignItems:'center'}}>
   <Txt weight="600" size={18} lines={2}>{recipe.name}</Txt>
   {author&&<Txt color={C.amber} lines={1}>{t('Por {author}',{author})}</Txt>}
  </View>
  <Button onPress={onImport}>{t('Añadir a mis presets')}</Button>
  <Button secondary onPress={onCancel}>{t('Escanear otro código')}</Button>
 </ScrollView>;
}
