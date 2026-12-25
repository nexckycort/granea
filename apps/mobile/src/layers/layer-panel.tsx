import {LayerGradingControls} from './layer-grading-controls';
import {FilmControls} from '../frames/film-controls';
import {addBelowFilm,filmKind} from '../frames/film-geometry';
import {LayerLightControls} from './layer-light-controls';
import {lightKind} from './layer-lights';
import {discardPicked} from '../lib/picked-files';
import {gradingEffects} from './layer-grading';
import * as DocumentPicker from 'expo-document-picker';
import {File} from 'expo-file-system';
import {maxCubeFileBytes,parseCube} from '../presets/cube-lut';
import React,{useState} from 'react';
import { ScrollView, View } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import {Copy,Eye,EyeOff,Plus,RotateCcw,Trash2} from 'lucide-react-native';
import {ReorderRow,Reorderable} from './reorder';
import type {Lens} from '../lens/lens';
import {effects,fitsSpatialBudget,layerLimit,spatialCost,type EffectLayer} from './layers';
import {uid} from '../editor/model';
import {changeFilm,filmForPhoto} from '../film/stock-layers';
import {PushControl} from '../film/film-controls';
import {halationThreshold} from '../film/halation';
import {filmIds} from '../film/stocks';
import {Button,Chips,Control,IconButton,Row,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';

let clipboard:EffectLayer[]=[];

export function LayerPanel({layers,onChange,eyeSharpness,noise,lens,films}:{lens?:Lens;/** Previews of the films that can surround the photo. */films?:(select:(id?:string)=>void)=>React.ReactNode;eyeSharpness?:number;noise?:number;layers:EffectLayer[];onChange:(layers:EffectLayer[])=>void}){
 const t=useTranslation();
 const commit=(next:EffectLayer[])=>{
  if(!fitsSpatialBudget(next,eyeSharpness,noise,lens)&&spatialCost(next)>spatialCost(layers)){
   showDialog(t('Demasiados efectos espaciales'),t('Los desenfoques, brillos y distorsiones suman demasiado trabajo para el teléfono. Desactiva uno antes de añadir otro.'));
   return;
  }
  onChange(next);
 };
 const [selected,setSelected]=useState<string>();
 const [adding,setAdding]=useState(false);
 const [copied,setCopied]=useState(false);
 const [dragging,setDragging]=useState(false);
 const layer=layers.find(item=>item.id===selected);
 const definition=effects.find(item=>item.id===layer?.type);
 function add(type:EffectLayer['type'],amount:number){
  const added=type==='film-stock'?filmForPhoto(filmIds[0],uid):[{id:uid(),type,amount,intensity:100,enabled:true}];
  if(layers.length+added.length>layerLimit){showDialog(t('Película simulada'),t('Límite de {count} capas',{count:layerLimit}));return;}
  commit(added.reduce(addBelowFilm,layers));
  setSelected(added.find(item=>item.type===type)?.id);
  setAdding(false);
 }
 const update=(id:string,values:Partial<EffectLayer>)=>commit(layers.map(item=>item.id===id?{...item,...values}:item));
 function move(from:number,to:number){
  if(from===to)return;
  const reordered=[...layers];
  const [item]=reordered.splice(from,1);
  reordered.splice(to,0,item);
  commit(reordered);
 }
 async function importCube(){
  try{
   const result=await DocumentPicker.getDocumentAsync({type:'*/*',copyToCacheDirectory:true});
   if(result.canceled)return;
   const asset=result.assets[0];
   const file=new File(asset.uri);
   try{
    if(!asset.name.toLowerCase().endsWith('.cube')||file.size>maxCubeFileBytes)throw new Error(t('Elige un archivo .cube de menos de 2 MB.'));
    const lut=parseCube(await file.text());
    const id=uid();
    commit(addBelowFilm(layers,{id,type:'cube-lut',lut,amount:100,intensity:100,enabled:true}));
    setSelected(id);
    setAdding(false);
   }finally{discardPicked(asset.uri);}
  }catch(error){showDialog(t('LUT 3D'),t(error instanceof Error?error.message:String(error)));}
 }
 return <ScrollView scrollEnabled={!dragging} contentContainerStyle={{paddingBottom:12,gap:6}}>
  <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
   <Button secondary onPress={()=>setAdding(value=>!value)}>{t(adding?'Cerrar biblioteca':'Agregar efecto')}</Button>
   {layers.length>0&&<Button secondary onPress={()=>{clipboard=layers.map(item=>({...item}));setCopied(true);}}>{t(copied?'Capas copiadas':'Copiar capas')}</Button>}
   {clipboard.length>0&&layers.length+clipboard.length<=layerLimit&&<Button secondary onPress={()=>commit([...layers,...clipboard.map(item=>({...item,id:uid()}))])}>{t('Pegar capas')}</Button>}
  </View>
  {adding&&layers.length<layerLimit&&films?.(id=>{setSelected(id);if(id)setAdding(false);})}
  {adding&&layers.length<layerLimit&&<Button secondary onPress={()=>void importCube()}>{t('Importar LUT .cube')}</Button>}
  {adding&&layers.length<layerLimit&&effects.filter(effect=>effect.id!=='cube-lut'&&!filmKind(effect.id)).map(effect=><Row key={effect.id} title={t(effect.name)} icon={Plus} onPress={()=>add(effect.id,effect.initial)}/>)}
  {layers.length===layerLimit&&<Txt size={12}>{t('Límite de {count} capas',{count:layerLimit})}</Txt>}
  <Reorderable key={layers.map(item=>item.id).join()}>{drag=>layers.map((item,index)=><ReorderRow key={item.id} drag={drag} index={index} count={layers.length} move={move} onDragging={setDragging}>
   <View style={{flex:1}}><Row title={t(effects.find(effect=>effect.id===item.type)?.name??item.type)} onPress={()=>setSelected(item.id)}/></View>
   <IconButton icon={item.enabled?Eye:EyeOff} label={t(item.enabled?'Ocultar capa':'Mostrar capa')} onPress={()=>update(item.id,{enabled:!item.enabled})}/>
  </ReorderRow>)}</Reorderable>
  {layer&&definition&&<>
   <Txt weight="600">{t(definition.name)}</Txt>
   {gradingEffects.some(effect=>effect.id===layer.type)&&<LayerGradingControls key={layer.id} layer={layer} onChange={grading=>update(layer.id,{grading})}/>}
   {filmKind(layer.type)?<FilmControls layer={layer} onChange={values=>update(layer.id,values)}/>:<>
   {layer.film?<>
    <Chips items={filmIds} value={layer.film} onChange={film=>commit(changeFilm(layers,layer.id,{film},uid))}/>
    <PushControl film={layer.film} push={layer.amount} onChange={push=>commit(changeFilm(layers,layer.id,{push},uid))}/>
   </>:<Control name={t(definition.name)} value={layer.amount} min={definition.min} max={definition.max} resetValue={definition.initial} onChange={amount=>update(layer.id,{amount})}/>}
   {['grain','organic-grain','gaussian-blur','directional-blur','bloom','halation','film-halation','star-filter'].includes(layer.type)&&
    <Control name={t(layer.type.endsWith('grain')?'Tamaño del grano':'Radio')} value={layer.radius??30} min={1} max={100} onChange={radius=>update(layer.id,{radius})}/>}
   {lightKind(layer.type)&&<LayerLightControls layer={layer} onChange={values=>update(layer.id,values)}/>}
   {['bloom','halation','film-halation','star-filter'].includes(layer.type)&&
    <Control name={t('Umbral')} value={layer.threshold??(layer.type==='film-halation'?halationThreshold:65)} min={0} max={100} onChange={threshold=>update(layer.id,{threshold})}/>}
   {['directional-blur','prism'].includes(layer.type)&&
    <Control name={t('Ángulo')} value={layer.angle??0} min={-180} max={180} onChange={angle=>update(layer.id,{angle})}/>}
   <Control name={t('Intensidad')} resetValue={100} value={layer.intensity} min={0} max={100} onChange={intensity=>update(layer.id,{intensity})}/>
   </>}
   <View style={{flexDirection:'row'}}>
    <IconButton icon={RotateCcw} label={t('Restablecer capa')} onPress={()=>update(layer.id,{amount:definition.initial,intensity:100,radius:undefined,threshold:undefined,angle:undefined,grading:undefined,variant:undefined,x:undefined,y:undefined,label:undefined})}/>
    <IconButton icon={Copy} label={t('Duplicar capa')} disabled={layers.length===layerLimit||!!filmKind(layer.type)} onPress={()=>{const id=uid();const index=layers.indexOf(layer);commit([...layers.slice(0,index+1),{...layer,id},...layers.slice(index+1)]);setSelected(id);}}/>
    <IconButton icon={Trash2} label={t('Eliminar capa')} onPress={()=>{commit(layers.filter(item=>item.id!==layer.id));setSelected(undefined);}}/>
   </View>
  </>}
 </ScrollView>;
}
