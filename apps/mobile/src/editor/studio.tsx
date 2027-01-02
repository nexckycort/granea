import {FlattenCopy} from './flatten-copy';
import {lazy,Suspense,useState,useRef} from 'react';
import {Platform,ScrollView} from 'react-native';
import {showToast} from '../components/ui/toast';
import {haptic} from '../components/ui/haptics';
import {Aperture,Target,Camera,ChartColumn,Copy,Contrast,PanelsTopLeft,Scissors,Brush} from 'lucide-react-native';
import {Sheet,Group,Row} from '../components/ui/ui';
import {NameSheet} from '../components/name-sheet';
import {useCatalog} from '../library/catalog-provider';
import {captureDate} from '../library/capture-date';
import {importOne} from '../library/storage';
import {useTranslation} from '../i18n/language-provider';
import {useEditing} from './editing-provider';
import type {Photo,Edit} from './model';
import {applyBatch,negative,retouchedVersion,version} from './versions';

import {findNegative,keepNegative} from '../raw/raw-files';
const RawStudio=lazy(async()=>({default:(await import('../raw/raw-studio')).RawStudio}));
const Negative=lazy(async()=>({default:(await import('../negative/negative')).Negative}));
const Selective=lazy(async()=>({default:(await import('../selective/selective')).Selective}));
const Darkroom=lazy(async()=>({default:(await import('../camera/darkroom')).Darkroom}));
const Analysis=lazy(async()=>({default:(await import('../analysis/analysis')).Analysis}));
const Creative=lazy(async()=>({default:(await import('../creative/creative')).Creative}));
const Retouch=lazy(async()=>({default:(await import('../retouch/retouch')).Retouch}));
const Cutout=lazy(async()=>({default:(await import('../cutout/cutout')).Cutout}));
type Tool='raw'|'negative'|'selective'|'cutout'|'retouch'|'menu'|'version'|'darkroom'|'analysis'|'creative';
type Props={photo:Photo;close:()=>void;apply:(edit:Edit,name:string)=>void};
export function Studio({photo,close,apply}:Props){
 const {db,setDB,importBlocked}=useCatalog();
 const {setCurrent,setInitialPanel,setEditorVersion}=useEditing();
 const t=useTranslation();
 const [tool,setTool]=useState<Tool>('menu');
 const [hasRaw]=useState(()=>!!findNegative(photo));
 const [flattening,setFlattening]=useState(false);
 const [pending,choose]=useState<Tool|null>(null);
 const closeCutout=useRef<(()=>void)|null>(null);
 const collection=db.albums.find(item=>item.id===photo.albumId);
 const album=collection&&{
  name:collection.name,
  photos:db.photos.filter(p=>p.albumId===collection.id),
  apply(results:Map<Photo,Edit>){
   if(importBlocked())return;
   const current=Array.from(results.keys()).find(p=>p.id===photo.id);
   const next=current&&results.get(current);
   if(!current||!next)return;
   const others=new Map(results);
   others.delete(current);
   setDB(d=>({...d,photos:applyBatch(d.photos,others,'Cuarto oscuro')}));
   apply(next,'Cuarto oscuro');
  },
 };
 function insert(copy:Photo,makeup=false){
  setDB(current=>({...current,photos:[copy,...current.photos]}));
  setCurrent(copy.id);
  setInitialPanel(makeup?'Maquillaje':undefined);
  setEditorVersion(v=>v+1);
  close();
 }
 async function save(uri:string,makeup=false){
  if(importBlocked())throw new Error('No se pudo guardar la copia.');
  const copy=await importOne({uri,takenAt:captureDate(photo)},t);
  if(tool==='raw'&&!await keepNegative(uri,copy))throw new Error('No se pudo guardar la copia.');
  if(tool==='raw'){insert(retouchedVersion(photo,copy,'Revelado RAW'));return;}
  insert(tool==='retouch'?retouchedVersion(photo,copy):copy,makeup);
 }
 if(tool==='version')return <NameSheet title={t('Nueva versión')} placeholder={photo.name} onClose={close}
  onSave={name=>{if(!importBlocked())insert(version(photo,name));}}/>;
 // Android stalls while replacing one dialog window with another. Keep the sheet's window
 // through the handoff. iOS presents the full-screen modal after the sheet has dismissed.
 const nextScreen=Platform.OS==='android'&&pending==='cutout'?{
  content:<Suspense fallback={null}><Cutout photo={photo} photos={db.photos} close={close} save={save} backRef={closeCutout}/></Suspense>,
  onClose:()=>{if(closeCutout.current)closeCutout.current();else close();},
 }:undefined;
 if(tool==='menu')return <Sheet visible={pending===null} nextScreen={nextScreen} onDismiss={()=>{if(pending)setTool(pending);}} title={t('Laboratorio')} onClose={()=>{if(!flattening)close();}}>
  <ScrollView pointerEvents={flattening?'none':'auto'}><Group>
   {photo.face&&(photo.edit.makeup||photo.edit.eyes||!!photo.edit.people?.length)?<FlattenCopy photo={photo} save={uri=>save(uri,true)} busy={flattening} setBusy={setFlattening}/>:null}
   {hasRaw&&<Row icon={Aperture} title={t('Revelado RAW')} onPress={()=>choose('raw')}/>}
   <Row icon={Camera} title={t('Cuarto oscuro')} subtitle={t('Cambia la cámara y compara películas')} onPress={()=>choose('darkroom')}/>
   <Row icon={ChartColumn} title={t('Análisis de color')} subtitle={t('Histograma, luz, horizonte y color de referencia')} onPress={()=>choose('analysis')}/>
   <Row icon={Target} title={t('Puntos de control')} onPress={()=>choose('selective')}/>
   <Row icon={Contrast} title={t('Escáner de negativos')} onPress={()=>choose('negative')}/>
   <Row icon={PanelsTopLeft} title={t('Estudio creativo')} subtitle={t('Marcos, dípticos, texto y pegatinas')} onPress={()=>choose('creative')}/>
   <Row icon={Brush} title={t('Retoque con pincel')} subtitle={t('Retoca la original. La copia recupera el encuadre y los ajustes.')} onPress={()=>choose('retouch')}/>
   <Row icon={Scissors} title={t('Recorte y fondos')} subtitle={t('Selecciona sujeto, cielo o fondo')} onPress={()=>choose('cutout')}/>
   <Row icon={Contrast} title={t('Invertir negativo')} onPress={()=>{
    const next=negative(photo.edit);
    if(next)apply(next,'Invertir negativo');else {haptic('warn');showToast(t('Quita una capa para invertir el negativo.'));}
   }}/>
   <Row icon={Copy} title={t('Nueva versión')} subtitle={t('Edita otra copia sin duplicar el archivo original')} onPress={()=>choose('version')}/>
  </Group></ScrollView>
 </Sheet>;
 return <Suspense fallback={null}>
  {tool==='raw'&&<RawStudio photo={photo} close={close} save={save}/>}
  {tool==='negative'&&<Negative photo={photo} close={close} apply={edit=>apply(edit,'Escáner de negativos')}/>}
  {tool==='selective'&&<Selective photo={photo} close={close} apply={edit=>apply(edit,'Puntos de control')}/>}
  {tool==='darkroom'&&<Darkroom album={album} photo={photo} close={close} apply={edit=>apply(edit,'Cuarto oscuro')}/>}
  {tool==='analysis'&&<Analysis photo={photo} photos={db.photos} close={close} apply={edit=>apply(edit,'Análisis de color')}/>}
  {tool==='retouch'&&<Retouch photo={photo} close={close} save={save}/>}
  {tool==='cutout'&&<Cutout photo={photo} photos={db.photos} close={close} save={save}/>}
  {tool==='creative'&&<Creative photo={photo} photos={db.photos} close={close} save={save}/>}
 </Suspense>;
}
