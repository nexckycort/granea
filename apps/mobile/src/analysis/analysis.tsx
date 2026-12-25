import {depthOf} from '../lens/depth';
import {useEffect,useMemo,useState} from 'react';
import {ActivityIndicator,FlatList,ScrollView,View,useWindowDimensions} from 'react-native';
import {Press} from '../components/ui/press';
import Svg,{Path} from 'react-native-svg';
import {Button,Control,Sheet,Txt} from '../components/ui/ui';
import {cropSize,type Edit,type Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {withoutFilm} from '../frames/film-geometry';
import {PhotoRender} from '../render/engine';
import {C} from '../theme/theme';
import {levelHorizon} from './horizon';
import {sample} from './sample';
import {automatic,matchColor,measure,neutralize,type Sample,type Stats} from './statistics';
export {autoEdit} from './sample';

function Histogram({stats}:{stats:Stats}){
 const t=useTranslation();
 const percent=(n:number)=>(n*100/Math.max(1,stats.count)).toFixed(1)+'%';
 const {R,G,B}=stats.bins;
 const peak=Math.sqrt(Math.max(1,...R,...G,...B));
 function path(values:Uint32Array){
  return Array.from(values,(value,i)=>(i?'L':'M')+i+' '+(58-56*Math.sqrt(value)/peak)).join(' ');
 }
 return <View style={{gap:6}}>
  <Svg width="100%" height={60} viewBox="0 0 256 60" preserveAspectRatio="none">
   {[R,G,B].map((bins,i)=><Path key={['red','green','blue'][i]} d={path(bins)} stroke={['#ff625b','#6fde8f','#6bafff'][i]} fill="none"/>)}
  </Svg>
  <Txt size={13} color={stats.shadows||stats.lights?C.amber:C.muted}>
   {t('Recorte RGB · Sombras {low} · Luces {high}',{low:percent(stats.shadows),high:percent(stats.lights)})}
  </Txt>
 </View>;
}

type Props={photo:Photo;photos:Photo[];close:()=>void;apply:(edit:Edit)=>void};
export function Analysis({photo,photos,close,apply}:Props){
 const t=useTranslation();
 const [edit,setEdit]=useState(photo.edit);
 const [reference,setReference]=useState<Photo>();
 const [match,setMatch]=useState<{base:Edit;source:Stats;target:Stats}>();
 const [strength,setStrength]=useState(65);
 const [result,setResult]=useState<{edit:Edit;frame:Sample;stats:Stats}>();
 const [retry,setRetry]=useState(0);
 const [error,setError]=useState(false);
 const [uncertain,setUncertain]=useState(false);
 const [badPoint,setBadPoint]=useState(false);
 const {width,height}=useWindowDimensions();
 const shown=useMemo(()=>withoutFilm(edit),[edit]);
 const {w,h}=cropSize(photo.width,photo.height,edit);
 const scale=Math.min((width-40)/w,height*.32/h);
 const others=useMemo(()=>photos.filter(item=>item.id!==photo.id),[photos,photo.id]);
 const active=result?.edit===edit?result:undefined;
 useEffect(()=>{
  const controller=new AbortController();
  const {signal}=controller;
  const timer=setTimeout(()=>{
   sample({...photo,edit},signal).then(frame=>{
    if(!signal.aborted)setResult({edit,frame,stats:measure(frame)});
   }).catch(()=>{if(!signal.aborted)setError(true);});
  },175);
  return ()=>{clearTimeout(timer);controller.abort();};
 },[photo,edit,retry]);
 useEffect(()=>{
  if(!reference||!result)return undefined;
  const controller=new AbortController();
  const {signal}=controller;
  sample(reference,signal).then(frame=>{
   if(signal.aborted)return;
   const target=measure(frame);
   setMatch({base:result.edit,source:result.stats,target});
   setStrength(65);
   setEdit(matchColor(result.edit,result.stats,target,65));
   setReference(undefined);
  }).catch(()=>{if(!signal.aborted){setError(true);setReference(undefined);}});
  return ()=>controller.abort();
 },[reference,result]);

 function adjust(next:Edit){
  if(error)setRetry(n=>n+1);
  setUncertain(false);setMatch(undefined);setReference(undefined);setError(false);setBadPoint(false);setEdit(next);
 }
 const disabled=!active||!!reference||error;
 return <Sheet visible onClose={close} title={t('Análisis de color')}>
  <ScrollView contentContainerStyle={{gap:12,paddingBottom:12}}>
   <Press scale={1} dim={1} faded={1} style={{alignSelf:'center'}} disabled={disabled} accessibilityRole="button"
    accessibilityLabel={t('Cuentagotas de balance de blancos')}
    onPress={({nativeEvent:e})=>{
     if(!active)return;
     const next=neutralize(edit,active.frame,e.locationX/(w*scale),e.locationY/(h*scale));
     if(next)adjust(next);else setBadPoint(true);
    }}>
    <View pointerEvents="none"><PhotoRender uri={photo.preview} edit={shown} face={photo.face} depth={depthOf(photo)}
     sourceW={photo.width} sourceH={photo.height} width={w*scale} height={h*scale}/></View>
   </Press>
   <Txt size={13} color={badPoint?C.amber:C.muted}>{badPoint?t('Elige un gris con más detalle.'):t('Toca un gris neutro para corregir el balance de blancos.')}</Txt>
   {error?<Txt>{t('No se pudo analizar la foto.')}</Txt>:active&&!reference?<Histogram stats={active.stats}/>:<View style={{height:84,justifyContent:'center'}}><ActivityIndicator color={C.amber}/></View>}
   <Button secondary disabled={disabled} onPress={()=>{if(active)adjust(automatic(edit,active.stats));}}>{t('Luz automática')}</Button>
   <Button secondary disabled={disabled} onPress={()=>{
    if(!active)return;
    const next=levelHorizon(edit,active.frame);
    if(next)adjust(next);else setUncertain(true);
   }}>{t('Enderezar horizonte')}</Button>
   {uncertain&&<Txt size={13} color={C.amber}>{t('No se detectó un horizonte claro. La inclinación se conserva.')}</Txt>}
   {others.length>0&&<>
    <Txt weight="600">{t('Igualar color con otra foto')}</Txt>
    <FlatList horizontal data={others} keyExtractor={item=>item.id} initialNumToRender={5} windowSize={3}
     renderItem={({item})=><Press accessibilityRole="button" accessibilityLabel={item.name} disabled={disabled}
      style={{marginRight:8,borderRadius:8,overflow:'hidden'}} onPress={()=>setReference(item)}>
      <PhotoRender uri={item.thumb??item.preview} fallback={item.preview} face={item.face} depth={depthOf(item)} width={74} height={74} edit={item.edit} sourceW={item.width} sourceH={item.height}/>
     </Press>}/>
    {match&&!reference&&<Control name={t('Intensidad')} min={0} max={100} value={strength} onChange={value=>{
     setStrength(value);setEdit(matchColor(match.base,match.source,match.target,value));
    }}/>}
   </>}
  </ScrollView>
  <View style={{flexDirection:'row',gap:10}}>
   <Button secondary style={{flex:1}} onPress={()=>adjust(photo.edit)}>{t('Restablecer')}</Button>
   <Button style={{flex:1}} disabled={disabled||edit===photo.edit} onPress={()=>apply(edit)}>{t('Aplicar análisis')}</Button>
  </View>
 </Sheet>;
}
