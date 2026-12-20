import {LivePhotoCamera} from './LivePhotoCamera';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Alert,FlatList,Pressable,ScrollView,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import {Heart,ImageIcon,SlidersHorizontal} from 'lucide-react-native';
import {cameras,captureFormats,isCaptureFormat,type CameraId,type CameraLook,type CaptureFormat} from './analogCamera';
import {C} from './theme';
import {Chips,Control,Header,IconButton,Segments,Txt,s} from './ui';
import {useTranslation} from './localization/LanguageProvider';

const key='granea.analog-camera.1';
type Preferences={profile:CameraId;favorites:CameraId[];exposure:number;temperature:number;timer:number;format?:CaptureFormat};
const defaults:Preferences={profile:'field',favorites:[],exposure:0,temperature:0,timer:0};
const profileFormat='Del perfil';
const formatLabels:Record<CaptureFormat,string>={'1:1':'1:1','4:5':'4:5 · Feed','9:16':'9:16 · Historia','3:4':'3:4','16:9':'16:9','3:2':'3:2','4:3':'4:3'};

export function AnalogCameraScreen({back,onCapture}:{back:()=>void;onCapture:(asset:ImagePicker.ImagePickerAsset,look:Omit<CameraLook,'seed'>&{seed?:number})=>Promise<void>}){
 const t=useTranslation();
 const [prefs,setPrefs]=useState(defaults);
 const [ready,setReady]=useState(false);
 const [busy,setBusy]=useState(false);
 const [tuning,setTuning]=useState(false);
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
  return ()=>{active.current=false;};
 },[]);
 useEffect(()=>{if(ready)AsyncStorage.setItem(key,JSON.stringify(prefs)).catch(()=>{});},[prefs,ready]);
 const profile=cameras.find(item=>item.id===prefs.profile)??cameras[0];
 const ordered=useMemo(()=>[...cameras].sort((a,b)=>Number(prefs.favorites.includes(b.id))-Number(prefs.favorites.includes(a.id))),[prefs.favorites]);
 const favorite=prefs.favorites.includes(profile.id);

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
  <Header title={t(profile.name)} back={back} right={<IconButton icon={Heart} label={t('Cambiar cámara favorita')} fill={favorite}
   onPress={()=>setPrefs(value=>({...value,favorites:favorite?value.favorites.filter(id=>id!==profile.id):[...value.favorites,profile.id]}))}/>}/>
  <ScrollView contentContainerStyle={{gap:10,paddingBottom:24}}>
   {ready&&<LivePhotoCamera look={look} timer={prefs.timer} onCapture={asset=>onCapture(asset,look)}/>}
   <FlatList
    data={ordered}
    horizontal
    keyExtractor={camera=>camera.id}
    showsHorizontalScrollIndicator={false}
    contentContainerStyle={{gap:8,paddingHorizontal:16}}
    renderItem={({item})=>{
     const selected=item.id===prefs.profile;
     return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={()=>setPrefs(value=>({...value,profile:item.id}))}
      style={{paddingHorizontal:14,paddingVertical:9,borderRadius:14,backgroundColor:selected?C.sand:C.raised,gap:2}}>
      <Txt size={13} weight="600" color={selected?C.black:C.ink}>{t(item.name)}{prefs.favorites.includes(item.id)?' ♥':''}</Txt>
      <Txt size={11} color={selected?C.black:C.muted}>{t(item.format)}</Txt>
     </Pressable>;
    }}
   />
   <View style={{paddingHorizontal:16,gap:8}}>
    <Chips items={[profileFormat,...captureFormats.map(format=>formatLabels[format])]} value={prefs.format?formatLabels[prefs.format]:profileFormat}
     onChange={label=>setPrefs(value=>({...value,format:captureFormats.find(format=>formatLabels[format]===label)}))}/>
    <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
     <View style={{flex:1}}><Segments items={['0 s','3 s','10 s']} value={prefs.timer+' s'} onChange={value=>setPrefs(p=>({...p,timer:parseInt(value,10)}))}/></View>
     <IconButton icon={ImageIcon} label={t('Elegir foto')} disabled={busy||!ready} onPress={()=>void acquire()}/>
     <IconButton icon={SlidersHorizontal} label={t(tuning?'Ocultar ajustes digitales':'Mostrar ajustes digitales')} color={tuning?C.sand:C.ink} onPress={()=>setTuning(value=>!value)}/>
    </View>
    {tuning&&<>
     <Control name={t('Exposición digital')} value={prefs.exposure} min={-50} max={50} onChange={exposure=>setPrefs(value=>({...value,exposure}))}/>
     <Control name={t('Temperatura digital')} value={prefs.temperature} min={-50} max={50} onChange={temperature=>setPrefs(value=>({...value,temperature}))}/>
    </>}
   </View>
  </ScrollView>
 </View>;
}
