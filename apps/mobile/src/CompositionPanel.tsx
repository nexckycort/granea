import {LivePhotoCamera} from './LivePhotoCamera';
import {SafeAreaView} from 'react-native-safe-area-context';
import {defaultMotion,type PhotoMotion} from './photoMotion';
import {blankCompositionMask,maxMaskSegments} from './compositionMask';
import React,{useRef,useState} from 'react';
import {Alert,Modal,ScrollView,View} from 'react-native';
import type {CameraLook} from './analogCamera';
import {C} from './theme';
import * as ImagePicker from 'expo-image-picker';
import {blendModes,defaultFraming,type Composition,type Framing} from './composition';
import {importOne} from './storage';
import {Button,Chips,Control,Header,Segments,Txt} from './ui';
import {useTranslation} from './localization/LanguageProvider';

const guideLook:CameraLook={profile:'field',seed:0,exposure:0,temperature:0};
const modes={'Half Frame':'half-frame','Doble exposición':'double-exposure',Wiggle:'wiggle',Parallax:'parallax'} as const;
type Mode=keyof typeof modes;

export function CompositionPanel({photoId,alignment,value,onChange,painting,onPainting,playing,onPlaying}:{photoId:string;alignment:{uri:string;aspect:number};value?:Composition;onChange:(value?:Composition)=>void;painting:boolean;onPainting:(painting:boolean)=>void;playing:boolean;onPlaying:(playing:boolean)=>void}){
 const t=useTranslation();
 const [initialMode,setInitialMode]=useState<Mode>('Half Frame');
 const [captureGuide,setCaptureGuide]=useState(false);
 const mode=(Object.keys(modes) as Mode[]).find(key=>modes[key]===value?.kind)??initialMode;
 const kind=modes[mode];
 const [editing,setEditing]=useState<'first'|'second'>('second');
 const [busy,setBusy]=useState(false);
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
  setBusy(true);
  try{
   if(source==='camera'&&!(await ImagePicker.requestCameraPermissionsAsync()).granted)throw new Error('Permite el acceso a la cámara en los ajustes del dispositivo.');
   const options={mediaTypes:['images'] as ['images'],quality:1};
   const result=source==='camera'?await ImagePicker.launchCameraAsync(options):await ImagePicker.launchImageLibraryAsync(options);
   if(result.canceled)return;
   await attach(result.assets[0]);
  }catch(error){
   Alert.alert('Segunda foto',error instanceof Error?error.message:String(error));
  }finally{
   inFlight.current=false;
   setBusy(false);
  }
 }
 const motion=value?.motion??defaultMotion;
 const modifyMotion=(change:Partial<PhotoMotion>)=>{if(value)onChange({...value,motion:{...motion,...change}});};
 const modify=(delta:Partial<Framing>)=>{if(value)onChange({...value,[value.kind==='parallax'?'first':editing]:{...value[value.kind==='parallax'?'first':editing],...delta}});};
 return <ScrollView contentContainerStyle={{gap:8,paddingBottom:12}}>
  <Chips items={Object.keys(modes)} value={mode} onChange={selected=>{
   const next=Object.keys(modes).find(item=>item===selected) as Mode|undefined;
   if(!next)return;
   onPainting(false);onPlaying(false);setInitialMode(next);
   if(value)onChange({...value,kind:modes[next]});
  }}/>
  <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
   <Button secondary disabled={busy} onPress={()=>void select('library')}>{kind==='parallax'?'Import depth map':'Elegir segunda foto'}</Button>
   {kind!=='parallax'&&<Button secondary disabled={busy} onPress={()=>{
    if(kind==='wiggle'){onPlaying(false);setCaptureGuide(true);}
    else void select('camera');
   }}>{kind==='wiggle'?'Capture next perspective':'Capturar segunda foto'}</Button>}
  </View>
  <Modal visible={captureGuide} animationType="slide" onRequestClose={()=>setCaptureGuide(false)}>
   <SafeAreaView style={{flex:1,backgroundColor:C.bg,gap:16}}>
    <Header title="Align second perspective" back={()=>setCaptureGuide(false)}/>
    <Txt style={{paddingHorizontal:16}}>Move the phone slightly sideways and use the first photo to align the scene.</Txt>
    {captureGuide&&<LivePhotoCamera look={guideLook} timer={0} alignment={alignment} onCapture={async item=>{
     await attach(item);setCaptureGuide(false);
    }}/>}
   </SafeAreaView>
  </Modal>
  {value&&<>
   {(value.kind==='wiggle'||value.kind==='parallax')&&<>
    <Txt size={12}>{value.kind==='wiggle'?'Use two photos taken from slightly different positions. Align each photo before previewing the loop.':'Use a grayscale depth map aligned to the original photo. Bright regions move differently from dark regions.'}</Txt>
    <Button secondary onPress={()=>onPlaying(!playing)}>{playing?'Pause motion preview':'Play motion preview'}</Button>
    <Control name="Speed" value={motion.speed*10} min={2} max={40} format={speed=>(speed/10).toFixed(1)+'×'} onChange={speed=>modifyMotion({speed:speed/10})}/>
    <Control name="Still export position" value={motion.phase*100} min={0} max={100} onChange={phase=>modifyMotion({phase:phase/100})}/>
    {value.kind==='wiggle'?<Control name="Transition softness" value={motion.smoothness} min={0} max={100} onChange={smoothness=>modifyMotion({smoothness})}/>:<>
     <Control name="Depth strength" value={motion.strength} min={0} max={100} onChange={strength=>modifyMotion({strength})}/>
     <Control name="Direction" value={motion.direction} min={-180} max={180} onChange={direction=>modifyMotion({direction})}/>
    </>}
   </>}

   {value.kind==='double-exposure'&&<>
    <Chips items={[...blendModes]} value={value.blend} onChange={mode=>{const blend=blendModes.find(item=>item===mode);if(blend)onChange({...value,blend});}}/>
    <Control name="Opacidad" value={value.opacity} min={0} max={100} onChange={opacity=>onChange({...value,opacity})}/>
    <Button secondary onPress={()=>{
     if(!value.mask)onChange({...value,mask:blankCompositionMask});
     onPainting(!painting);
    }}>{painting?'Finish painting':'Paint blend mask'}</Button>
    {value.mask&&<>
     {painting&&<Txt size={12}>{value.mask.segments.length}/{maxMaskSegments} brush segments · Drag on the photo</Txt>}
     <Control name="Brush radius" min={1} max={45} value={value.mask.radius*100}
      onChange={radius=>{if(value.mask)onChange({...value,mask:{...value.mask,radius:radius/100}});}}/>
     <Control name="Brush softness" min={0} max={100} value={value.mask.softness*100}
      onChange={softness=>{if(value.mask)onChange({...value,mask:{...value.mask,softness:softness/100}});}}/>
     <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
      <Button secondary onPress={()=>{if(value.mask)onChange({...value,mask:{...value.mask,invert:!value.mask.invert}});}}>Invert mask</Button>
      <Button secondary onPress={()=>{if(value.mask)onChange({...value,mask:{...value.mask,segments:[]}});}}>Clear strokes</Button>
      <Button secondary onPress={()=>{onPainting(false);onChange({...value,mask:undefined});}}>Remove mask</Button>
     </View>
    </>}

   </>}
   {value.kind!=='parallax'&&<Segments items={['Foto original','Segunda foto']} value={editing==='first'?'Foto original':'Segunda foto'} onChange={label=>setEditing(label==='Foto original'?'first':'second')}/>}
   <Control name="Encuadre horizontal" value={value[value.kind==='parallax'?'first':editing].x*100} min={-50} max={50} onChange={x=>modify({x:x/100})}/>
   <Control name="Encuadre vertical" value={value[value.kind==='parallax'?'first':editing].y*100} min={-50} max={50} onChange={y=>modify({y:y/100})}/>
   <Control name="Escala" value={value[value.kind==='parallax'?'first':editing].zoom*100} min={100} max={300} onChange={zoom=>modify({zoom:zoom/100})}/>
   <Control name="Rotación" value={value[value.kind==='parallax'?'first':editing].rotation} min={-180} max={180} onChange={rotation=>modify({rotation})}/>
   <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
    {value.kind!=='parallax'&&<Button secondary onPress={()=>onChange({...value,swapped:!value.swapped})}>Intercambiar fotos</Button>}
    <Button secondary onPress={()=>modify(defaultFraming)}>Restablecer encuadre</Button>
    <Button secondary onPress={()=>onChange(undefined)}>Quitar composición</Button>
   </View>
  </>}
 </ScrollView>;
}
