import {LinearGradient} from 'expo-linear-gradient';
import {useLatest} from '../lib/use-latest';
import {useResource} from '../lib/use-resource';
import {CompositionGuide,GallerySettings} from './gear';
import {DevelopStatus} from './develop-status';
import {nextDrive,shots,type Gear} from './film';
import {dates,inks,fonts} from '../stamp/photo-stamp';
import {SignatureControl} from '../signature/signature-ui';
import {QuickSettings,type CameraSection} from './quick-settings';
import {nextTimer} from './look-controls';
import {EffectStrip,EffectButton,EffectEditor} from './effect-strip';
import {selectedEffect,type CameraEffect} from './camera-effect';
import {FilmTones} from './finder-menu';
import {CameraWheel} from './camera-wheel';
import {LivePhotoCamera} from './live-photo-camera';
import {CameraBusy,PendingRolls,useRollLab} from './roll-lab';
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import {useFocusEffect} from 'expo-router';
import type * as ImagePicker from 'expo-image-picker';
import type {Photo} from '../editor/model';
import {Press} from '../components/ui/press';
import {Thumbnail} from '../library/thumbnail';
import {ImageIcon,SlidersHorizontal} from 'lucide-react-native';
import {cameras,captureFormats,defaultCameraPreferences as defaults,type CameraLook,type CameraPreferences} from './analog-camera';
import {useOrientation} from 'react-native-vision-camera';
import {nextFormat,orientedFormat,formatSteps,isScreenFormat,screenFormat} from './capture-format';
import {loadCameraPreferences} from '../library/storage';
import {C} from '../theme/theme';
import {Chips,Group,Header,IconButton,Sheet,ToggleRow,Txt,s} from '../components/ui/ui';
import {useSavePreferences} from './use-save-preferences';
import {useTranslation} from '../i18n/language-provider';

type Asset=ImagePicker.ImagePickerAsset;

export function AnalogCameraScreen({back,onUse,onCapture,developing,latest,openCaptures}:{
 latest?:Photo;openCaptures:()=>void;
 developing:boolean;back:()=>void;
 /** Called when the user goes on using the camera. */onUse:()=>void;
 /** Stores one press of the shutter, to be developed later. Resolves to false if it was not accepted. */
 onCapture:(assets:Asset[],shot:{prefs:CameraPreferences;seed:number;created:number})=>Promise<boolean>;
}){
 const t=useTranslation();
 const orientation=useOrientation('device');
 const landscape=orientation==='left'||orientation==='right';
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
 const [settings,setSettings]=useState<'menu'|Exclude<CameraSection,'Formato'|'Temporizador'|'Disparo'>>();
 const [effects,setEffects]=useState<{kind:'filters'|'effects'}|{kind:'edit';draft:CameraEffect}>({kind:'filters'});
 const selected=selectedEffect(prefs);
 const draft=effects.kind==='edit'?effects.draft:undefined;
 const effect=draft??prefs.effect;
 const showList=()=>setEffects({kind:'effects'});
 const showFilters=()=>setEffects({kind:'filters'});
 const selectEffect=(next:CameraEffect)=>setPrefs(p=>({...p,effect:next,grain:undefined,fish:false,light:undefined,halation:undefined}));
 const editEffect=(value:CameraEffect)=>setEffects({kind:'edit',draft:value});
 useEffect(()=>{
  if(settings!=='menu'&&effects.kind==='filters')return;
  const handler=BackHandler.addEventListener('hardwareBackPress',()=>{if(settings)setSettings(undefined);else setEffects({kind:effects.kind==='edit'?'effects':'filters'});return true;});
  return ()=>handler.remove();
 },[settings,effects.kind]);
 const [seed]=useState(()=>Math.floor(Math.random()*0x100000000));
 const change=(patch:Gear)=>setPrefs(p=>({...p,...patch}));
 const look=useMemo<CameraLook>(()=>({effect,film:prefs.film,push:prefs.push,halation:prefs.halation,fish:prefs.fish,profile:prefs.profile,signature:prefs.signature,seed,exposure:prefs.exposure,temperature:prefs.temperature,grain:prefs.grain,light:prefs.light,crop:prefs.format}),[effect,prefs.film,prefs.push,prefs.halation,prefs.fish,prefs.signature,prefs.profile,prefs.exposure,prefs.temperature,prefs.grain,prefs.light,prefs.format,seed]);
 const formats=useMemo(()=>[...captureFormats,...(screen?[screen]:[])],[screen]);
 const steps=useMemo(()=>formatSteps(formats),[formats]);
 const lab=useRollLab(prefs);
 const locked=!!lab.progress;
 useEffect(()=>{
  if(!locked)return undefined;
  const subscription=BackHandler.addEventListener('hardwareBackPress',()=>true);
  return()=>{subscription.remove();};
 },[locked]);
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

 function choose(key:CameraSection){
  if(key==='Formato')setPrefs(p=>({...p,format:nextFormat(p.format)}));
  else if(key==='Temporizador')setPrefs(p=>({...p,timer:nextTimer(p.timer)}));
  else if(key==='Disparo')setPrefs(p=>({...p,drive:nextDrive(p.drive)}));
  else setSettings(key);
 }
 const closeMenu=()=>setSettings(undefined);
 const cameraSettings=(controls:React.ReactNode)=>(
  <Sheet visible={!!settings&&settings!=='menu'} title={settings&&settings!=='menu'?t(settings):t('Ajustes de cámara')} onClose={()=>setSettings(undefined)}>
   <ScrollView contentContainerStyle={{gap:12}}>
    {settings==='Tonos de color'&&<FilmTones prefs={prefs} change={patch=>setPrefs(p=>({...p,...patch}))}/>}
    {settings==='Opciones avanzadas'&&<>
    <CompositionGuide gear={prefs} change={change}/>
    <Group>
     <ToggleRow title={t('Revelar con efectos variados')} subtitle={t('Cada foto combina pequeños cambios de luz y color con polvo, rayones o filtraciones de luz.')} value={!!prefs.surprise} onChange={surprise=>setPrefs(p=>({...p,surprise,vary:surprise}))} divider={false}/>
    </Group>
    <GallerySettings gear={prefs} change={change}/>
    <Txt size={17}>{t('Fecha y firma')}</Txt>
    <Group>
     <ToggleRow title={t('Sellar fecha al disparar')} value={!!prefs.dateStamp} onChange={dateStamp=>setPrefs(p=>({...p,dateStamp}))}/>
     <SignatureControl value={!!prefs.signature} onChange={signature=>setPrefs(p=>({...p,signature}))}/>
    </Group>
    {prefs.dateStamp&&<>
     <Chips items={dates} value={prefs.stampStyle?.format??dates[0]} onChange={format=>setPrefs(p=>({...p,stampStyle:{...p.stampStyle,format}}))}/>
     <Chips items={fonts} value={prefs.stampStyle?.font??fonts[0]} onChange={font=>setPrefs(p=>({...p,stampStyle:{...p.stampStyle,font}}))}/>
     <Chips items={inks} value={prefs.stampStyle?.ink??inks[0]} onChange={ink=>setPrefs(p=>({...p,stampStyle:{...p.stampStyle,ink}}))}/>
    </>}
    </>}
    {settings==='Exposición'&&<>
    {controls}
    </>}
   </ScrollView>
  </Sheet>
 );
 const title=t('Cámara');
 const wheel=<CameraWheel favorites={prefs.favorites} toggleFavorite={toggleFavorite} look={look} key={first.join(',')} items={ordered} select={item=>setPrefs(p=>({...p,profile:item.id}))}/>;
 return <View style={s.screen} onLayout={({nativeEvent:{layout:{width,height}}})=>setArea({width,height})}>
  <LinearGradient pointerEvents={settings==='menu'?'none':'box-none'} colors={['#0008','#0000']} style={styles.over} onLayout={event=>setHeaderHeight(event.nativeEvent.layout.height)}>
   <View pointerEvents="box-none">
    <Header title={title} back={locked?undefined:back}/>
    <View pointerEvents="box-none" style={styles.status}><DevelopStatus/></View>
   </View>
   {lab.rolls.length>0&&<ScrollView horizontal style={{flexGrow:0}}><PendingRolls rolls={lab.rolls} onPress={lab.ask}/></ScrollView>}
  </LinearGradient>
  <View style={{flex:1,backgroundColor:'#000'}}>
   {ready&&!developing&&!lab.progress&&<LivePhotoCamera renderSettings={cameraSettings} look={look} timer={prefs.timer} gear={prefs} count={shots(prefs)} durable onShoot={onUse} onCapture={async(asset,rest,shotAt)=>{
     // The device can turn while the camera finishes writing the file.
     const format=prefs.format&&orientedFormat(prefs.format,asset.width>asset.height);
     await onCapture([asset,...rest],{prefs:{...prefs,effect,format},seed,created:shotAt});
    }}
    quick={{on:!!prefs.fast,change:fast=>setPrefs(p=>({...p,fast}))}}
    effectButton={draft?null:<EffectButton open={effects.kind==='effects'} toggle={effects.kind==='effects'?showFilters:showList}/>}
    filters={draft?<EffectEditor effect={draft} update={editEffect} cancel={showList} save={()=>{selectEffect(draft);showList();}}/>:
     effects.kind==='effects'?<EffectStrip effect={selected} edit={editEffect} select={selectEffect} close={showFilters}/>:wheel} top={headerHeight}
    quickPanel={settings==='menu'?{close:closeMenu,content:<QuickSettings count={shots(prefs)} timer={prefs.timer} format={orientedFormat(prefs.format??profile.crop,landscape)} close={closeMenu}
     choose={choose}/>}:undefined} onAdjust={patch=>setPrefs(p=>({...p,...patch}))}
    formats={{selected:prefs.format,shown:prefs.format??profile.crop,steps,change:format=>setPrefs(p=>({...p,format}))}}
    leading={<Press accessibilityRole="button" accessibilityLabel={t('Fotos tomadas')} disabled={locked} onPress={openCaptures} style={styles.captures}>
     {latest?<Thumbnail key={latest.id} photo={latest} style={StyleSheet.absoluteFill}/>:<ImageIcon size={24} color={C.ink}/>}
    </Press>}
    trailing={<View style={[styles.settings,settings?styles.active:null]}><IconButton icon={SlidersHorizontal} label={t('Ajustes de cámara')} color={settings?'#FFDA48':C.ink} onPress={()=>setSettings(settings?undefined:'menu')}/></View>}/>}
  </View>
  {lab.progress?<CameraBusy>{t('Revelando {done} de {total}…',lab.progress)}</CameraBusy>:null}
 </View>;
}

const styles=StyleSheet.create({
 settings:{backgroundColor:'#151316DE',borderRadius:24,borderWidth:1,borderColor:'transparent'},
 active:{borderColor:'#FFDA48'},
 captures:{width:50,height:50,borderRadius:13,overflow:'hidden',alignItems:'center',justifyContent:'center',backgroundColor:C.raised},
 // Beside the button of the header, so nothing moves when it comes and goes.
 status:{position:'absolute',right:54,top:0,bottom:0,justifyContent:'center'},
 over:{position:'absolute',top:0,left:0,right:0,zIndex:1},
});
