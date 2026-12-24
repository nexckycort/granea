import {useResource} from '../lib/use-resource';
import {discardPicked} from '../lib/picked-files';
import {CameraBody,GearSettings} from './gear';
import {shots,type Gear} from './film';
import {dates,inks,fonts} from '../stamp/photo-stamp';
import {finders} from './finder';
import {SignatureControl} from '../signature/signature-ui';
import {CameraWheel} from './camera-wheel';
import {LivePhotoCamera} from './live-photo-camera';
import {CameraBusy,PendingRolls,useRollLab} from './roll-lab';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import { ActivityIndicator, BackHandler, ScrollView, View } from 'react-native';
import { showDialog, Modal } from '../components/ui/dialog';
import * as ImagePicker from 'expo-image-picker';
import {haptic} from '../components/ui/haptics';
import {TabHeader} from '../components/ui/tab-header';
import {ImageIcon,SlidersHorizontal} from 'lucide-react-native';
import {cameras,captureFormats,captureOptions,defaultCameraPreferences as defaults,type CameraLook,type CaptureOptions,type CaptureFormat} from './analog-camera';
import {loadCameraPreferences,saveCameraPreferences} from '../library/storage';
import {C} from '../theme/theme';
import {Chips,Control,Group,Header,IconButton,Segments,Sheet,ToggleRow,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {reportError} from '../lib/report-error';

const profileFormat='Del perfil';
const formatLabels:Record<CaptureFormat,string>={'1:1':'1:1','4:5':'4:5 · Feed','9:16':'9:16 · Historia','3:4':'3:4','16:9':'16:9','3:2':'3:2','4:3':'4:3'};

export function AnalogCameraScreen({back,onLock,onCapture,developing}:{developing:boolean;back?:()=>void;onLock?:(locked:boolean)=>void;onCapture:(assets:ImagePicker.ImagePickerAsset[],look:CaptureOptions,gear:Gear,shotAt?:number)=>Promise<number>}){
 const t=useTranslation();
 const [override,overridePrefs]=useState<typeof defaults>();
 const loaded=useResource(loadCameraPreferences);
 const ready=loaded.kind!=='loading';
 const prefs=override??(loaded.kind==='ready'?loaded.value:defaults);
 const setPrefs=(update:(prefs:typeof defaults)=>typeof defaults)=>overridePrefs(value=>update(value??prefs));
 const [source,setSource]=useState<{kind:'idle'|'picking'}|{kind:'importing';count:number}>({kind:'idle'});
 const busy=source.kind!=='idle';
 const importCount=source.kind==='importing'?source.count:0;
 const [settings,setSettings]=useState(false);
 const [saving,setSaving]=useState<'developing'|'gallery'|null>(null);
 const [seed]=useState(()=>Math.floor(Math.random()*0x100000000));
 const change=(patch:Gear)=>setPrefs(p=>({...p,...patch}));
 const look=useMemo<CameraLook>(()=>({film:prefs.film,fish:prefs.fish,flashTone:prefs.flashTone,profile:prefs.profile,signature:prefs.signature,seed,exposure:prefs.exposure,temperature:prefs.temperature,crop:prefs.format}),[prefs.film,prefs.fish,prefs.flashTone,prefs.signature,prefs.profile,prefs.exposure,prefs.temperature,prefs.format,seed]);
 const lab=useRollLab(prefs,rollId=>setPrefs(p=>p.roll?.id===rollId?{...p,roll:{...p.roll,id:'roll-'+Date.now(),used:0}}:p));
 const locked=saving!==null||busy||!!lab.progress;
 useEffect(()=>{
  if(!locked)return undefined;
  onLock?.(true);
  const subscription=BackHandler.addEventListener('hardwareBackPress',()=>true);
  return()=>{subscription.remove();onLock?.(false);};
 },[locked,onLock]);
 const active=useRef(false);
 useEffect(()=>{
  active.current=true;
  return ()=>{active.current=false;};
 },[]);
 const unsaved=useRef<typeof prefs|null>(null);
 useEffect(()=>{
  if(!ready)return;
  // Slider drags change preferences on every tick, so storage writes wait for the value to settle.
  unsaved.current=prefs;
  const timer=setTimeout(()=>{unsaved.current=null;saveCameraPreferences(prefs).catch(()=>{});},500);
  return()=>clearTimeout(timer);
 },[prefs,ready]);
 // Leaving the screen cancels the pending timer, so the last change is written immediately instead.
 useEffect(()=>()=>{if(unsaved.current)saveCameraPreferences(unsaved.current).catch(()=>{});},[]);
 const profile=cameras.find(item=>item.id===prefs.profile)??cameras[0];
 const ordered=useMemo(()=>[...cameras].sort((a,b)=>Number(prefs.favorites.includes(b.id))-Number(prefs.favorites.includes(a.id))),[prefs.favorites]);
 const favorite=prefs.favorites.includes(profile.id);

 function toggleFavorite(){
  setPrefs(value=>({...value,favorites:favorite?value.favorites.filter(id=>id!==profile.id):[...value.favorites,profile.id]}));
  haptic('tap');
 }

 async function acquire(){
  if(busy)return;
  setSource({kind:'picking'});
  let copies:string[]=[];
  try{
   const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:1,allowsMultipleSelection:true,selectionLimit:12,orderedSelection:true});
   copies=(result.assets??[]).map(asset=>asset.uri);
   if(!result.canceled&&active.current&&result.assets.length){
    if(result.assets.length>1)setSource({kind:'importing',count:result.assets.length});
    await onCapture(result.assets,{...captureOptions(prefs,seed),dateStamp:false},{});
   }
  }catch(error){
   reportError('camera-import',error);
   if(active.current)showDialog(t('Cámara analógica'),t(error instanceof Error?error.message:String(error)));
  }finally{
   discardPicked(...copies);
   if(active.current)setSource({kind:'idle'});
  }
 }
 async function capture(assets:ImagePicker.ImagePickerAsset[]){
  const {roll}=prefs;
  setSaving(!roll?.deferred&&(prefs.keepOriginal||prefs.keepDeveloped)?'gallery':'developing');
  try{
   if(roll?.deferred){
    await lab.keep(assets,prefs,roll,seed);
    change({roll:{...roll,used:roll.used+assets.length}});
    return;
   }
   const used=await onCapture(assets,captureOptions(prefs,seed),prefs,Date.now());
   if(roll&&used)change({roll:{...roll,used:roll.used+used}});
  }finally{setSaving(null);}
 }
 const cameraSettings=(controls:React.ReactNode)=>(
  <Sheet visible={settings} title={t('Ajustes de cámara')} onClose={()=>setSettings(false)}>
   <ScrollView contentContainerStyle={{gap:12}}>
    <View style={{gap:4}}>
     <Txt size={17} color={finders[profile.id].accent}>{t(profile.name)}</Txt>
     <Txt size={14} color={C.ink}>{t(profile.tip)}</Txt>
    </View>
    <Txt size={13} color={C.muted}>{t('Formato')}</Txt>
    <Chips items={[profileFormat,...captureFormats.map(format=>formatLabels[format])]} value={prefs.format?formatLabels[prefs.format]:profileFormat}
     onChange={label=>setPrefs(value=>({...value,format:captureFormats.find(format=>formatLabels[format]===label)}))}/>
    <Txt size={13} color={C.muted}>{t('Temporizador')}</Txt>
    <Segments items={['0 s','3 s','10 s']} value={prefs.timer+' s'} underline onChange={value=>setPrefs(p=>({...p,timer:parseInt(value,10)}))}/>
    <Group>
     <ToggleRow title={t('Sellar fecha al disparar')} value={!!prefs.dateStamp} onChange={dateStamp=>setPrefs(p=>({...p,dateStamp}))}/>
     <ToggleRow title={t('Revelar con textura sorpresa')} value={!!prefs.surprise} onChange={surprise=>setPrefs(p=>({...p,surprise}))}/>
     <ToggleRow title={t('Variar el revelado en cada foto')} value={!!prefs.vary} onChange={vary=>setPrefs(p=>({...p,vary}))}/>
     <ToggleRow title={t('Guía del visor')} value={!prefs.hideGuide} onChange={guide=>setPrefs(p=>({...p,hideGuide:!guide}))} divider={false}/>
    </Group>
    {prefs.dateStamp&&<>
     <Chips items={dates} value={prefs.stampStyle?.format??dates[0]} onChange={format=>setPrefs(p=>({...p,stampStyle:{...p.stampStyle,format}}))}/>
     <Chips items={fonts} value={prefs.stampStyle?.font??fonts[0]} onChange={font=>setPrefs(p=>({...p,stampStyle:{...p.stampStyle,font}}))}/>
     <Chips items={inks} value={prefs.stampStyle?.ink??inks[0]} onChange={ink=>setPrefs(p=>({...p,stampStyle:{...p.stampStyle,ink}}))}/>
    </>}
    {controls}
    <GearSettings gear={prefs} change={change}/>
    <SignatureControl value={!!prefs.signature} onChange={signature=>setPrefs(p=>({...p,signature}))}/>
    <Control name={t('Exposición digital')} value={prefs.exposure} min={-50} max={50} onChange={exposure=>setPrefs(value=>({...value,exposure}))}/>
    <Control name={t('Temperatura digital')} value={prefs.temperature} min={-50} max={50} onChange={temperature=>setPrefs(value=>({...value,temperature}))}/>
   </ScrollView>
  </Sheet>
 );
 return <View style={s.screen}>
  {back?<Header title={t('Cámara')} back={locked?undefined:back}/>:<TabHeader title={t('Cámara')}/>}
  <View style={{flex:1,paddingBottom:8}}>
   {lab.rolls.length>0&&<ScrollView horizontal style={{flexGrow:0}}><PendingRolls rolls={lab.rolls} onPress={lab.ask}/></ScrollView>}
   {ready&&!developing&&!lab.progress&&<LivePhotoCamera renderSettings={cameraSettings} look={look} timer={prefs.timer} gear={prefs} count={shots(prefs)} onCapture={(asset,rest=[])=>capture([asset,...rest])}
    leading={<IconButton icon={ImageIcon} label={t('Elegir foto')} disabled={busy} onPress={()=>void acquire()}/>}
    trailing={<IconButton icon={SlidersHorizontal} label={t('Ajustes de cámara')} color={settings?C.amber:C.ink} onPress={()=>setSettings(true)}/>}
    finderId={prefs.hideGuide?undefined:profile.id}
    deck={<View style={{width:'100%',alignItems:'center'}}>
     <CameraBody gear={prefs} change={change} id={profile.id}/>
     <View style={{width:'100%'}}><CameraWheel favorites={prefs.favorites} toggleFavorite={toggleFavorite} look={look} key={prefs.favorites.join(',')} items={ordered} select={item=>setPrefs(p=>({...p,profile:item.id}))}/></View>
     <Txt color={finders[profile.id].accent} size={11} style={{letterSpacing:1}}>{prefs.format??t(profile.format)}</Txt>
    </View>}/>}
  </View>
  <Modal transparent animationType="fade" visible={importCount>0} onRequestClose={()=>{}}>
   <View style={{flex:1,backgroundColor:'#000b',justifyContent:'center',alignItems:'center',gap:14}}>
    <ActivityIndicator color={C.amber}/><Txt>{t('Importando {count} fotos…',{count:importCount})}</Txt>
   </View>
  </Modal>
  {lab.progress?<CameraBusy>{t('Revelando {done} de {total}…',lab.progress)}</CameraBusy>:saving==='gallery'?<CameraBusy>{t('Guardando en la galería…')}</CameraBusy>:null}
 </View>;
}
