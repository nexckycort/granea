import {failureActions,requireCamera} from '../lib/permissions';
import {discardPicked} from '../lib/picked-files';
import {LivePhotoCamera} from '../camera/live-photo-camera';
import {SafeAreaView} from 'react-native-safe-area-context';
import {defaultMotion,type PhotoMotion} from './photo-motion';
import {blankCompositionMask,maxMaskSegments} from './composition-mask';
import React,{useRef,useState} from 'react';
import { ScrollView, View } from 'react-native';
import { showDialog, Modal } from '../components/ui/dialog';
import type {CameraLook} from '../camera/analog-camera';
import {C} from '../theme/theme';
import * as ImagePicker from 'expo-image-picker';
import {blendModes,defaultFraming,type Composition,type Framing} from './composition';
import {importOne} from '../library/storage';
import {Button,Chips,Control,Header,Segments,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {reportError} from '../lib/report-error';

const guideLook:CameraLook={profile:'field',seed:0,exposure:0,temperature:0};
const modes={'Half Frame':'half-frame','Doble exposición':'double-exposure',Wiggle:'wiggle',Parallax:'parallax'} as const;
type Mode=keyof typeof modes;
const modeNames:Mode[]=['Half Frame','Doble exposición','Wiggle','Parallax'];

export function CompositionPanel({photoId,alignment,value,onChange,painting,onPainting,playing,onPlaying}:{photoId:string;alignment:{uri:string;aspect:number};value?:Composition;onChange:(value?:Composition)=>void;painting:boolean;onPainting:(painting:boolean)=>void;playing:boolean;onPlaying:(playing:boolean)=>void}){
 const t=useTranslation();
 const [initialMode,setInitialMode]=useState<Mode>('Half Frame');
 const [sourceMode,setSourceMode]=useState<'idle'|'guide'|'camera'|'library'>('idle');
 const captureGuide=sourceMode==='guide';
 const setCaptureGuide=(show:boolean)=>setSourceMode(show?'guide':'idle');
 const mode=modeNames.find(key=>modes[key]===value?.kind)??initialMode;
 const kind=modes[mode];
 const [editing,setEditing]=useState<'first'|'second'>('second');
 const busy=sourceMode==='camera'||sourceMode==='library';
 const inFlight=useRef(false);
 async function attach(item:ImagePicker.ImagePickerAsset){
  const {uri,preview,width,height}=await importOne(item,t,photoId);
  onChange(value?{...value,source:{uri,preview,width,height}}:{
   source:{uri,preview,width,height},kind,first:defaultFraming,second:defaultFraming,blend:'Screen',opacity:65,swapped:false,
  });
 }
 async function select(source:'camera'|'library'){
  if(inFlight.current)return;
  inFlight.current=true;
  setSourceMode(source);
  try{
   if(source==='camera')await requireCamera();
   const options={mediaTypes:['images'] as ['images'],quality:1};
   const result=source==='camera'?await ImagePicker.launchCameraAsync(options):await ImagePicker.launchImageLibraryAsync(options);
   if(result.canceled)return;
   try{await attach(result.assets[0]);}finally{discardPicked(result.assets[0].uri);}
  }catch(error){
   reportError('composition',error);
   showDialog(t('Segunda foto'),t(error instanceof Error?error.message:String(error)),failureActions(error,t));
  }finally{
   inFlight.current=false;
   setSourceMode('idle');
  }
 }
 const motion=value?.motion??defaultMotion;
 const modifyMotion=(change:Partial<PhotoMotion>)=>{if(value)onChange({...value,motion:{...motion,...change}});};
 const modify=(delta:Partial<Framing>)=>{if(value)onChange({...value,[value.kind==='parallax'?'first':editing]:{...value[value.kind==='parallax'?'first':editing],...delta}});};
 return <ScrollView contentContainerStyle={{gap:8,paddingBottom:12}}>
  <Chips items={modeNames} value={mode} onChange={next=>{
   onPainting(false);onPlaying(false);setInitialMode(next);
   if(value)onChange({...value,kind:modes[next]});
  }}/>
  <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
   <Button secondary disabled={busy} onPress={()=>void select('library')}>{t(kind==='parallax'?'Importar mapa de profundidad':'Elegir segunda foto')}</Button>
   {kind!=='parallax'&&<Button secondary disabled={busy} onPress={()=>{
    if(kind==='wiggle'){onPlaying(false);setCaptureGuide(true);}
    else void select('camera');
   }}>{t(kind==='wiggle'?'Capturar siguiente perspectiva':'Capturar segunda foto')}</Button>}
  </View>
  <Modal visible={captureGuide} animationType="slide" onRequestClose={()=>setCaptureGuide(false)}>
   <SafeAreaView style={{flex:1,backgroundColor:C.bg,gap:16}}>
    <Header title={t('Alinear segunda perspectiva')} back={()=>setCaptureGuide(false)}/>
    <Txt style={{paddingHorizontal:16}}>{t('Mueve el teléfono un poco hacia un lado y usa la primera foto para alinear la escena.')}</Txt>
    {captureGuide&&<LivePhotoCamera look={guideLook} timer={0} alignment={alignment} onCapture={async item=>{
     await attach(item);setCaptureGuide(false);
    }}/>}
   </SafeAreaView>
  </Modal>
  {value&&<>
   {(value.kind==='wiggle'||value.kind==='parallax')&&<>
    <Txt size={12}>{t(value.kind==='wiggle'?'Usa dos fotos tomadas desde posiciones ligeramente distintas. Alinea cada foto antes de ver el bucle.':'Usa un mapa de profundidad en escala de grises alineado con la foto original. Las zonas claras se mueven distinto de las oscuras.')}</Txt>
    <Button secondary onPress={()=>onPlaying(!playing)}>{t(playing?'Pausar movimiento':'Reproducir movimiento')}</Button>
    <Control name={t('Velocidad')} value={motion.speed*10} min={2} max={40} format={speed=>(speed/10).toFixed(1)+'×'} onChange={speed=>modifyMotion({speed:speed/10})}/>
    <Control name={t('Posición de la exportación fija')} value={motion.phase*100} min={0} max={100} onChange={phase=>modifyMotion({phase:phase/100})}/>
    {value.kind==='wiggle'?<Control name={t('Suavidad de transición')} value={motion.smoothness} min={0} max={100} onChange={smoothness=>modifyMotion({smoothness})}/>:<>
     <Control name={t('Intensidad de profundidad')} value={motion.strength} min={0} max={100} onChange={strength=>modifyMotion({strength})}/>
     <Control name={t('Dirección')} value={motion.direction} min={-180} max={180} onChange={direction=>modifyMotion({direction})}/>
    </>}
   </>}

   {value.kind==='double-exposure'&&<>
    <Chips items={[...blendModes]} value={value.blend} onChange={mode=>{const blend=blendModes.find(item=>item===mode);if(blend)onChange({...value,blend});}}/>
    <Control name={t('Opacidad')} value={value.opacity} min={0} max={100} onChange={opacity=>onChange({...value,opacity})}/>
    <Button secondary onPress={()=>{
     if(!value.mask)onChange({...value,mask:blankCompositionMask});
     onPainting(!painting);
    }}>{t(painting?'Terminar de pintar':'Pintar máscara de mezcla')}</Button>
    {value.mask&&<>
     {painting&&<Txt size={12}>{t('{count}/{max} trazos · Arrastra sobre la foto',{count:value.mask.segments.length,max:maxMaskSegments})}</Txt>}
     <Control name={t('Radio del pincel')} min={1} max={45} value={value.mask.radius*100}
      onChange={radius=>{if(value.mask)onChange({...value,mask:{...value.mask,radius:radius/100}});}}/>
     <Control name={t('Suavidad del pincel')} min={0} max={100} value={value.mask.softness*100}
      onChange={softness=>{if(value.mask)onChange({...value,mask:{...value.mask,softness:softness/100}});}}/>
     <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
      <Button secondary onPress={()=>{if(value.mask)onChange({...value,mask:{...value.mask,invert:!value.mask.invert}});}}>{t('Invertir máscara')}</Button>
      <Button secondary onPress={()=>{if(value.mask)onChange({...value,mask:{...value.mask,segments:[]}});}}>{t('Borrar trazos')}</Button>
      <Button secondary onPress={()=>{onPainting(false);onChange({...value,mask:undefined});}}>{t('Quitar máscara')}</Button>
     </View>
    </>}

   </>}
   {value.kind!=='parallax'&&<Segments items={[t('Foto original'),t('Segunda foto')]} value={t(editing==='first'?'Foto original':'Segunda foto')} onChange={label=>setEditing(label===t('Foto original')?'first':'second')}/>}
   <Control name={t('Encuadre horizontal')} value={value[value.kind==='parallax'?'first':editing].x*100} min={-50} max={50} onChange={x=>modify({x:x/100})}/>
   <Control name={t('Encuadre vertical')} value={value[value.kind==='parallax'?'first':editing].y*100} min={-50} max={50} onChange={y=>modify({y:y/100})}/>
   <Control name={t('Escala')} value={value[value.kind==='parallax'?'first':editing].zoom*100} min={100} max={300} onChange={zoom=>modify({zoom:zoom/100})}/>
   <Control name={t('Rotación')} value={value[value.kind==='parallax'?'first':editing].rotation} min={-180} max={180} onChange={rotation=>modify({rotation})}/>
   <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
    {value.kind!=='parallax'&&<Button secondary onPress={()=>onChange({...value,swapped:!value.swapped})}>{t('Intercambiar fotos')}</Button>}
    <Button secondary onPress={()=>modify(defaultFraming)}>{t('Restablecer encuadre')}</Button>
    <Button secondary onPress={()=>onChange(undefined)}>{t('Quitar composición')}</Button>
   </View>
  </>}
 </ScrollView>;
}
