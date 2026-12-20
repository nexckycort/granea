import {LivePhotoCamera} from './LivePhotoCamera';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Alert,FlatList,Pressable,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import {Camera,Heart} from 'lucide-react-native';
import {Asset} from 'expo-asset';
import {cameraEdit,cameras,captureFormats,isCaptureFormat,type CameraId,type CameraLook,type CaptureFormat} from './analogCamera';
import {PhotoRender} from './engine';
import {C} from './theme';
import {Button,Chips,Control,Header,IconButton,Segments,Txt,s} from './ui';
import {useTranslation} from './localization/LanguageProvider';

const key='granea.analog-camera.1';
type Preferences={profile:CameraId;favorites:CameraId[];exposure:number;temperature:number;timer:number;format?:CaptureFormat};
const defaults:Preferences={profile:'field',favorites:[],exposure:0,temperature:0,timer:0};
const profileFormat='Del perfil';
const formatLabels:Record<CaptureFormat,string>={'1:1':'1:1','4:5':'4:5 · Feed','9:16':'9:16 · Historia','3:4':'3:4','16:9':'16:9','3:2':'3:2','4:3':'4:3'};
const testImage=require('../assets/portrait.jpg');

export function AnalogCameraScreen({back,onCapture}:{back:()=>void;onCapture:(asset:ImagePicker.ImagePickerAsset,look:Omit<CameraLook,'seed'>&{seed?:number})=>Promise<void>}){
 const t=useTranslation();
 const [prefs,setPrefs]=useState(defaults);
 const [ready,setReady]=useState(false);
 const [uri,setUri]=useState<string>();
 const [busy,setBusy]=useState(false);
 const [live,setLive]=useState(false);
 const [seed]=useState(()=>Math.floor(Math.random()*0x100000000));
 const look=useMemo<CameraLook>(()=>({profile:prefs.profile,seed,exposure:prefs.exposure,temperature:prefs.temperature,crop:prefs.format}),[prefs.profile,prefs.exposure,prefs.temperature,prefs.format,seed]);
 const active=useRef(false);
 useEffect(()=>{
  active.current=true;
  AsyncStorage.getItem(key).then(raw=>{
   if(!raw||!active.current)return;
   const value:Partial<Preferences>=JSON.parse(raw);
   const ids=cameras.map(camera=>camera.id);
   setPrefs({
    profile:value.profile&&ids.includes(value.profile)?value.profile:defaults.profile,
    favorites:Array.isArray(value.favorites)?value.favorites.filter(id=>ids.includes(id)):[],
    exposure:typeof value.exposure==='number'&&Math.abs(value.exposure)<=50?value.exposure:0,
    temperature:typeof value.temperature==='number'&&Math.abs(value.temperature)<=50?value.temperature:0,
    timer:[0,3,10].includes(value.timer??0)?value.timer??0:0,
    format:isCaptureFormat(value.format)?value.format:undefined,
   });
  }).catch(()=>{}).finally(()=>{if(active.current)setReady(true);});
  Asset.fromModule(testImage).downloadAsync().then(asset=>{if(active.current)setUri(asset.localUri??asset.uri);}).catch(()=>{});
  return ()=>{active.current=false;};
 },[]);
 useEffect(()=>{if(ready)AsyncStorage.setItem(key,JSON.stringify(prefs)).catch(()=>{});},[prefs,ready]);
 const profile=cameras.find(item=>item.id===prefs.profile)??cameras[0];
 async function acquire(){
  if(busy)return;
  setBusy(true);
  try{
   const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:1});
   if(!result.canceled&&active.current)await onCapture(result.assets[0],{profile:prefs.profile,exposure:prefs.exposure,temperature:prefs.temperature,crop:prefs.format});
  }catch(error){
   if(active.current)Alert.alert(t('Cámara analógica'),error instanceof Error?error.message:String(error));
  }finally{
   if(active.current)setBusy(false);
  }
 }
 return <View style={s.screen}>
  <Header title={t('Cámaras analógicas')} back={live?()=>setLive(false):back}/>
  {live&&<LivePhotoCamera look={look} timer={prefs.timer} onCapture={asset=>onCapture(asset,look)}/>}
  <FlatList
   data={cameras}
   horizontal
   keyExtractor={camera=>camera.id}
   style={{flexGrow:0}}
   contentContainerStyle={{gap:12,padding:16}}
   renderItem={({item})=><Pressable accessibilityRole="button" accessibilityState={{selected:item.id===prefs.profile}} onPress={()=>setPrefs(value=>({...value,profile:item.id}))} style={{width:125,gap:5}}>
    {!live&&uri&&<PhotoRender uri={uri} edit={cameraEdit({profile:item.id,seed:50,exposure:0,temperature:0})} width={125} height={100} sourceW={125} sourceH={100}/>}
    <Txt color={item.id===prefs.profile?C.sand:C.ink}>{t(item.name)}</Txt>
    <Txt size={11} color={C.muted}>{t(item.format)}{prefs.favorites.includes(item.id)?' ♥':''}</Txt>
   </Pressable>}
  />
  <View style={{paddingHorizontal:16,gap:5}}>
   <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
    <Txt weight="600">{t(profile.name)}</Txt>
    <IconButton icon={Heart} label={t('Cambiar cámara favorita')} fill={prefs.favorites.includes(profile.id)}
     onPress={()=>setPrefs(value=>({...value,favorites:value.favorites.includes(profile.id)?value.favorites.filter(id=>id!==profile.id):[...value.favorites,profile.id]}))}/>
   </View>
   <Control name={t('Exposición digital')} value={prefs.exposure} min={-50} max={50} onChange={exposure=>setPrefs(value=>({...value,exposure}))}/>
   <Control name={t('Temperatura digital')} value={prefs.temperature} min={-50} max={50} onChange={temperature=>setPrefs(value=>({...value,temperature}))}/>
   <Txt size={12} color={C.muted}>{t('Temporizador de captura')}</Txt>
   <Txt size={12} color={C.muted}>{t('Formato')}</Txt>
   <Chips items={[profileFormat,...captureFormats.map(format=>formatLabels[format])]} value={prefs.format?formatLabels[prefs.format]:profileFormat}
    onChange={label=>setPrefs(value=>({...value,format:captureFormats.find(format=>formatLabels[format]===label)}))}/>
   <Segments items={['0 s','3 s','10 s']} value={prefs.timer+' s'} onChange={value=>setPrefs(p=>({...p,timer:parseInt(value,10)}))}/>
   {!live&&<>
    <Button icon={Camera} disabled={busy||!ready} onPress={()=>setLive(true)}>{t('Abrir cámara')}</Button>
    <Button secondary disabled={busy||!ready} onPress={()=>void acquire()}>{t('Elegir foto')}</Button>
   </>}
  </View>
 </View>;
}
