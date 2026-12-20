import {blankCompositionMask,maxMaskSegments} from './compositionMask';
import React,{useRef,useState} from 'react';
import {Alert,ScrollView,View} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {blendModes,defaultFraming,type Composition,type Framing} from './composition';
import {importOne} from './storage';
import {Button,Chips,Control,Segments,Txt} from './ui';
import {useTranslation} from './localization/LanguageProvider';

export function CompositionPanel({photoId,value,onChange,painting,onPainting}:{photoId:string;value?:Composition;onChange:(value?:Composition)=>void;painting:boolean;onPainting:(painting:boolean)=>void}){
 const t=useTranslation();
 const [editing,setEditing]=useState<'first'|'second'>('second');
 const [busy,setBusy]=useState(false);
 const inFlight=useRef(false);
 async function select(source:'camera'|'library'){
  if(inFlight.current)return;
  inFlight.current=true;
  setBusy(true);
  try{
   if(source==='camera'&&!(await ImagePicker.requestCameraPermissionsAsync()).granted)throw new Error('Permite el acceso a la cámara en los ajustes del dispositivo.');
   const options={mediaTypes:['images'] as ['images'],quality:1};
   const result=source==='camera'?await ImagePicker.launchCameraAsync(options):await ImagePicker.launchImageLibraryAsync(options);
   if(result.canceled)return;
   const item=result.assets[0];
   const {uri,preview,width,height}=await importOne(item,t,photoId);
   onChange(value?{...value,source:{uri,preview,width,height}}:{
    source:{uri,preview,width,height},kind:'half-frame',first:defaultFraming,second:defaultFraming,blend:'Screen',opacity:65,swapped:false,
   });
  }catch(error){
   Alert.alert('Segunda foto',error instanceof Error?error.message:String(error));
  }finally{
   inFlight.current=false;
   setBusy(false);
  }
 }
 const modify=(delta:Partial<Framing>)=>{if(value)onChange({...value,[editing]:{...value[editing],...delta}});};
 return <ScrollView contentContainerStyle={{gap:8,paddingBottom:12}}>
  <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
   <Button secondary disabled={busy} onPress={()=>void select('library')}>Elegir segunda foto</Button>
   <Button secondary disabled={busy} onPress={()=>void select('camera')}>Capturar segunda foto</Button>
  </View>
  {value&&<>
   <Segments items={['Half Frame','Doble exposición']} value={value.kind==='half-frame'?'Half Frame':'Doble exposición'} onChange={mode=>{onPainting(false);onChange({...value,kind:mode==='Half Frame'?'half-frame':'double-exposure'});}}/>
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
   <Segments items={['Foto original','Segunda foto']} value={editing==='first'?'Foto original':'Segunda foto'} onChange={label=>setEditing(label==='Foto original'?'first':'second')}/>
   <Control name="Encuadre horizontal" value={value[editing].x*100} min={-50} max={50} onChange={x=>modify({x:x/100})}/>
   <Control name="Encuadre vertical" value={value[editing].y*100} min={-50} max={50} onChange={y=>modify({y:y/100})}/>
   <Control name="Escala" value={value[editing].zoom*100} min={100} max={300} onChange={zoom=>modify({zoom:zoom/100})}/>
   <Control name="Rotación" value={value[editing].rotation} min={-180} max={180} onChange={rotation=>modify({rotation})}/>
   <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
    <Button secondary onPress={()=>onChange({...value,swapped:!value.swapped})}>Intercambiar fotos</Button>
    <Button secondary onPress={()=>modify(defaultFraming)}>Restablecer encuadre</Button>
    <Button secondary onPress={()=>onChange(undefined)}>Quitar composición</Button>
   </View>
  </>}
 </ScrollView>;
}
