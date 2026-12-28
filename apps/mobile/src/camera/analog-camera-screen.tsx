import {LinearGradient} from 'expo-linear-gradient';
import {useLatest} from '../lib/use-latest';
import {useResource} from '../lib/use-resource';
import {discardPicked} from '../lib/picked-files';
import {GearSettings} from './gear';
import {DevelopStatus} from './develop-status';
import {shots,type Gear} from './film';
import {dates,inks,fonts} from '../stamp/photo-stamp';
import {finders} from './finder';
import {SignatureControl} from '../signature/signature-ui';
import {QuickSettings,type CameraSection} from './quick-settings';
import {nextTimer,withLightAmount,varyLight} from './look-controls';
import {LightKinds} from './adjust-bar';
import {FilmSettings} from './finder-menu';
import {CameraWheel} from './camera-wheel';
import {LivePhotoCamera} from './live-photo-camera';
import {CameraBusy,PendingRolls,useRollLab} from './roll-lab';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import { ActivityIndicator, BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import {useFocusEffect} from 'expo-router';
import { showDialog, Modal } from '../components/ui/dialog';
import * as ImagePicker from 'expo-image-picker';
import type {Photo} from '../editor/model';
import {Press} from '../components/ui/press';
import {Thumbnail} from '../library/thumbnail';
import {ImageIcon,Maximize2,Minimize2,SlidersHorizontal} from 'lucide-react-native';
import {cameras,captureFormats,captureOptions,defaultCameraPreferences as defaults,type CameraLook,type CameraPreferences,type CaptureOptions} from './analog-camera';
import {formatLabel,formatSteps,isScreenFormat,screenFormat} from './capture-format';
import {loadCameraPreferences,saveCameraPreferences} from '../library/storage';
import {C} from '../theme/theme';
import {Button,Chips,Control,Group,Header,IconButton,Sheet,ToggleRow,Txt,s} from '../components/ui/ui';
import {useSavePreferences} from './use-save-preferences';
import {useTranslation} from '../i18n/language-provider';
import {reportError} from '../lib/report-error';

const profileFormat='Del perfil';
type Asset=ImagePicker.ImagePickerAsset;

export function AnalogCameraScreen({back,onUse,onCapture,onPick,openLast,developing,latest,openCaptures}:{
 latest?:Photo;openCaptures:()=>void;
 developing:boolean;back:()=>void;
 /** Called when the user goes on using the camera. */onUse:()=>void;
 /** Stores one press of the shutter, to be developed later. Resolves to false if it was not accepted. */
 onCapture:(assets:Asset[],shot:{prefs:CameraPreferences;seed:number;created:number})=>Promise<boolean>;
 onPick:(assets:Asset[],look:CaptureOptions)=>Promise<void>;
 openLast?:()=>void;
}){
 const t=useTranslation();
 const [override,overridePrefs]=useState<typeof defaults>();
 const loaded=useResource(loadCameraPreferences);
 const ready=loaded.kind!=='loading';
 const stored=override??(loaded.kind==='ready'?loaded.value:defaults);
 const [area,setArea]=useState({width:0,height:0});
 const [headerHeight,setHeaderHeight]=useState(0);
 const screen=screenFormat(area);
 const full=isScreenFormat(stored.format);
 // Full screen follows the area of this phone, which changes with a rotation or a restored backup.
 const prefs=useMemo(()=>full&&screen&&stored.format!==screen?{...stored,format:screen}:stored,[stored,full,screen]);
 const setPrefs=(update:(prefs:typeof defaults)=>typeof defaults)=>{onUse();overridePrefs(value=>update(value??stored));};
 const [source,setSource]=useState<{kind:'idle'|'picking'}|{kind:'importing';count:number}>({kind:'idle'});
 const busy=source.kind!=='idle';
 const importCount=source.kind==='importing'?source.count:0;
 const pickAfterClose=useRef(false);
 const [settings,setSettings]=useState<'menu'|CameraSection>();
 useEffect(()=>{
  if(settings!=='menu')return;
  const handler=BackHandler.addEventListener('hardwareBackPress',()=>{setSettings(undefined);return true;});
  return ()=>handler.remove();
 },[settings]);
 const [seed]=useState(()=>Math.floor(Math.random()*0x100000000));
 const change=(patch:Gear)=>setPrefs(p=>({...p,...patch}));
 const look=useMemo<CameraLook>(()=>({film:prefs.film,push:prefs.push,halation:prefs.halation,fish:prefs.fish,flashTone:prefs.flashTone,profile:prefs.profile,signature:prefs.signature,seed,exposure:prefs.exposure,temperature:prefs.temperature,grain:prefs.grain,light:prefs.light,crop:prefs.format}),[prefs.film,prefs.push,prefs.halation,prefs.fish,prefs.flashTone,prefs.signature,prefs.profile,prefs.exposure,prefs.temperature,prefs.grain,prefs.light,prefs.format,seed]);
 const formats=useMemo(()=>[...captureFormats,...(screen?[screen]:[])],[screen]);
 const steps=useMemo(()=>formatSteps(formats),[formats]);
 const lab=useRollLab(prefs,rollId=>setPrefs(p=>p.roll?.id===rollId?{...p,roll:{...p.roll,id:'roll-'+Date.now(),used:0}}:p));
 const locked=busy||!!lab.progress;
 useEffect(()=>{
  if(!locked)return undefined;
  const subscription=BackHandler.addEventListener('hardwareBackPress',()=>true);
  return()=>{subscription.remove();};
 },[locked]);
 const active=useRef(false);
 useEffect(()=>{
  active.current=true;
  return ()=>{active.current=false;};
 },[]);
 useSavePreferences(prefs,ready);
 const profile=cameras.find(item=>item.id===prefs.profile)??cameras[0];
 // Favorites go first, but only from the next visit, so a camera does not jump away from the finger that marks it.
 const [leading,setLeading]=useState<typeof prefs.favorites>();
 const first=leading??(loaded.kind==='ready'?loaded.value.favorites:defaults.favorites);
 const ordered=useMemo(()=>[...cameras].sort((a,b)=>Number(first.includes(b.id))-Number(first.includes(a.id))),[first]);
 const favorites=useLatest(ready?prefs.favorites:undefined);
 useFocusEffect(useCallback(()=>()=>setLeading(favorites.current),[favorites]));

 function toggleFavorite(id:typeof profile.id){
  setPrefs(value=>({...value,favorites:value.favorites.includes(id)?value.favorites.filter(item=>item!==id):[...value.favorites,id]}));
 }

 async function acquire(){
  if(busy)return;
  onUse();
  setSource({kind:'picking'});
  let copies:string[]=[];
  try{
   const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:1,allowsMultipleSelection:true,selectionLimit:12,orderedSelection:true});
   copies=(result.assets??[]).map(asset=>asset.uri);
   if(!result.canceled&&active.current&&result.assets.length){
    if(result.assets.length>1)setSource({kind:'importing',count:result.assets.length});
    await onPick(result.assets,{...captureOptions(prefs,seed),dateStamp:false});
   }
  }catch(error){
   reportError('camera-import',error);
   if(active.current)showDialog(t('Cámara analógica'),t(error instanceof Error?error.message:String(error)));
  }finally{
   discardPicked(...copies);
   if(active.current)setSource({kind:'idle'});
  }
 }
 /** The shutter is free again when this ends, so it only stores the frames and moves the counter of the roll. */
 async function capture(assets:Asset[],shotAt:number){
  const {roll}=prefs;
  if(roll?.deferred)await lab.keep(assets,prefs,roll,seed,shotAt);
  else if(!await onCapture(assets,{prefs,seed,created:shotAt}))return;
  if(!roll)return;
  const count=(value:CameraPreferences)=>value.roll?.id===roll.id?{...value,roll:{...value.roll,used:Math.min(roll.size,value.roll.used+assets.length)}}:value;
  if(active.current)overridePrefs(value=>count(value??stored));
  // The photo arrived after the screen closed, which already wrote its preferences.
  else await saveCameraPreferences(count(await loadCameraPreferences()));
 }
 const cameraSettings=(controls:React.ReactNode)=>(
  <Sheet visible={!!settings&&settings!=='menu'} title={settings&&settings!=='menu'?t(settings):t('Ajustes de cámara')} onDismiss={()=>{
   if(pickAfterClose.current){pickAfterClose.current=false;void acquire();}
  }} onClose={()=>setSettings(undefined)}>
   <ScrollView contentContainerStyle={{gap:12}}>
    {settings==='Efectos'&&<>
     <FilmSettings prefs={prefs} look={look} change={patch=>setPrefs(p=>({...p,...patch}))}/>
     <Txt>{t('Luz')}</Txt>
     <LightKinds look={look} place={patch=>setPrefs(p=>({...p,...patch}))}/>
     <Control name={t('Luz')} min={0} value={prefs.light?.amount??0} onChange={amount=>setPrefs(p=>({...p,light:withLightAmount(p.light,amount)}))}/>
     <Button secondary onPress={()=>setPrefs(p=>({...p,light:varyLight(p.light)}))}>{t('Variar la luz')}</Button>
    </>}
    {settings==='Disparo'&&<GearSettings gear={prefs} change={change}/>}
    {settings==='Formato'&&<Chips items={[profileFormat,...formats.map(formatLabel)]} value={prefs.format?formatLabel(prefs.format):profileFormat}
     onChange={label=>{setPrefs(value=>({...value,format:formats.find(format=>formatLabel(format)===label)}));setSettings(undefined);}}/>}
    {settings==='Opciones avanzadas'&&<>
    <View style={{gap:4}}>
     <Txt size={17} color={finders[profile.id].accent}>{t(profile.name)}</Txt>
     <Txt size={14} color={C.ink}>{t(profile.tip)}</Txt>
    </View>
    <Button secondary disabled={locked} onPress={()=>{pickAfterClose.current=true;setSettings(undefined);}}>{t('Importar')}</Button>
    <Group>
     <ToggleRow title={t('Diales de exposición y zoom')} value={!!prefs.dials} onChange={dials=>setPrefs(p=>({...p,dials}))}/>
     <ToggleRow title={t('Modo mínimo')} subtitle={t('Deja solo el visor, el disparador, la cámara actual, la galería y los ajustes.')} value={!!prefs.minimal} onChange={minimal=>setPrefs(p=>({...p,minimal}))}/>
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
    <SignatureControl value={!!prefs.signature} onChange={signature=>setPrefs(p=>({...p,signature}))}/>
    </>}
    {settings==='Exposición'&&<>
    {controls}
    <Control name={t('Exposición digital')} value={prefs.exposure} min={-50} max={50} onChange={exposure=>setPrefs(value=>({...value,exposure}))}/>
    <Control name={t('Temperatura digital')} value={prefs.temperature} min={-50} max={50} onChange={temperature=>setPrefs(value=>({...value,temperature}))}/>
    </>}
   </ScrollView>
  </Sheet>
 );
 const {accent}=finders[profile.id],title=t('Cámara');
 const formatName=prefs.format?t(formatLabel(prefs.format)):t(profile.format);
 const minimalButton=<IconButton icon={prefs.minimal?Maximize2:Minimize2} label={t(prefs.minimal?'Mostrar todos los controles':'Modo mínimo')} haptic="tap" size={19}
  onPress={()=>setPrefs(p=>({...p,minimal:!p.minimal}))}/>;
 const wheel=<CameraWheel favorites={prefs.favorites} toggleFavorite={toggleFavorite} look={look} key={first.join(',')} items={ordered} select={item=>setPrefs(p=>({...p,profile:item.id}))}/>;
 const deck=prefs.minimal
  ?<View accessible accessibilityLabel={t('Cámara actual: {name}',{name:t(profile.name)})} accessibilityValue={{text:formatName}} style={styles.deck}>
   <Txt color={accent}>{t(profile.name)}</Txt>
   <Txt color={accent} size={11} style={styles.format}>{formatName}</Txt>
  </View>
  :prefs.roll?<Txt size={12} color={accent} style={{textAlign:'center'}}>{prefs.roll.used} / {prefs.roll.size}</Txt>:null;
 return <View style={s.screen} onLayout={({nativeEvent:{layout:{width,height}}})=>setArea({width,height})}>
  <LinearGradient pointerEvents="box-none" colors={['#0008','#0000']} style={styles.over} onLayout={event=>setHeaderHeight(event.nativeEvent.layout.height)}>
   <View pointerEvents="box-none">
    <Header title={title} back={locked?undefined:back} right={minimalButton}/>
    <View pointerEvents="box-none" style={styles.status}><DevelopStatus openLast={locked?undefined:openLast}/></View>
   </View>
   {lab.rolls.length>0&&<ScrollView horizontal style={{flexGrow:0}}><PendingRolls rolls={lab.rolls} onPress={lab.ask}/></ScrollView>}
  </LinearGradient>
  <View style={{flex:1,backgroundColor:'#000'}}>
   {ready&&!developing&&!lab.progress&&<LivePhotoCamera renderSettings={cameraSettings} look={look} timer={prefs.timer} gear={prefs} count={shots(prefs)} durable onShoot={onUse} onCapture={(asset,rest,shotAt)=>capture([asset,...rest],shotAt)}
    quick={{on:!!prefs.fast,change:fast=>setPrefs(p=>({...p,fast}))}}
    filters={wheel} showDials={prefs.dials} minimal={prefs.minimal} top={headerHeight}
    quickPanel={settings==='menu'?<QuickSettings timer={prefs.timer} format={prefs.format??profile.crop} close={()=>setSettings(undefined)}
     choose={key=>{if(key==='Temporizador')setPrefs(p=>({...p,timer:nextTimer(p.timer)}));else setSettings(key);}}/>:null} onAdjust={patch=>setPrefs(p=>({...p,...patch}))}
    formats={{selected:prefs.format,shown:prefs.format??profile.crop,steps,change:format=>setPrefs(p=>({...p,format}))}}
    leading={<Press accessibilityRole="button" accessibilityLabel={t('Fotos tomadas')} disabled={locked} onPress={openCaptures} style={styles.captures}>
     {latest?<Thumbnail key={latest.id} photo={latest} style={StyleSheet.absoluteFill}/>:<ImageIcon size={24} color={C.ink}/>}
    </Press>}
    trailing={<View style={[styles.settings,settings?styles.active:null]}><IconButton icon={SlidersHorizontal} label={t('Ajustes de cámara')} color={settings?'#FFDA48':C.ink} onPress={()=>setSettings(settings?undefined:'menu')}/></View>}
    finderId={prefs.hideGuide?undefined:profile.id} deck={deck}/>}
  </View>
  <Modal transparent animationType="fade" visible={importCount>0} onRequestClose={()=>{}}>
   <View style={{flex:1,backgroundColor:'#000b',justifyContent:'center',alignItems:'center',gap:14}}>
    <ActivityIndicator color={C.amber}/><Txt>{t('Importando {count} fotos…',{count:importCount})}</Txt>
   </View>
  </Modal>
  {lab.progress?<CameraBusy>{t('Revelando {done} de {total}…',lab.progress)}</CameraBusy>:null}
 </View>;
}

const styles=StyleSheet.create({
 settings:{backgroundColor:'#151316DE',borderRadius:24,borderWidth:1,borderColor:'transparent'},
 active:{borderColor:'#FFDA48'},
 captures:{width:50,height:50,borderRadius:13,overflow:'hidden',alignItems:'center',justifyContent:'center',backgroundColor:C.raised},
 deck:{width:'100%',alignItems:'center'},
 format:{letterSpacing:1},
 // Beside the button of the header, so nothing moves when it comes and goes.
 status:{position:'absolute',right:54,top:0,bottom:0,justifyContent:'center'},
 over:{position:'absolute',top:0,left:0,right:0,zIndex:1},
});
