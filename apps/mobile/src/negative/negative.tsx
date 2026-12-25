import {depthOf} from '../lens/depth';
import {useEffect,useMemo,useState} from 'react';
import {ActivityIndicator,ScrollView,View,useWindowDimensions} from 'react-native';
import {Press} from '../components/ui/press';
import {sample} from '../analysis/sample';
import type {Sample} from '../analysis/statistics';
import {Button,Control,Sheet,Txt} from '../components/ui/ui';
import {cropSize,uid,type Edit,type Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {layerLimit} from '../layers/layers';
import {withoutFilm} from '../frames/film-geometry';
import {PhotoRender} from '../render/engine';
import {C} from '../theme/theme';
import {develop,sampleBase,scanFilm,type Base,type Film} from './film';
import {reportError} from '../lib/report-error';

type Props={photo:Photo;close:()=>void;apply:(edit:Edit)=>void};
export function Negative({photo,close,apply}:Props){
 const t=useTranslation();
 const [id]=useState(uid);
 const [data,setData]=useState<{frame:Sample;initial:Film;film:Film}>();
 const [failed,setFailed]=useState(false);
 const [picking,setPicking]=useState(false);
 const [invalid,setInvalid]=useState(false);
 const {width,height}=useWindowDimensions();
 const {w,h}=cropSize(photo.width,photo.height,photo.edit);
 const scale=Math.min((width-44)/w,height*.28/h);
 const full=(photo.edit.layers?.length??0)>=layerLimit;
 useEffect(()=>{
  if(full)return undefined;
  const controller=new AbortController();
  sample(photo,controller.signal).then(frame=>{
   if(controller.signal.aborted)return;
   const initial=scanFilm(frame);
   setData({frame,initial,film:initial});
  }).catch((error:unknown)=>{if(controller.signal.aborted)return;reportError('negative',error);setFailed(true);});
  return ()=>controller.abort();
 },[photo,full]);
 const bare=useMemo(()=>withoutFilm(photo.edit),[photo.edit]);
 const edit=data&&develop(photo.edit,data.film,id);
 const names=[t('Base roja'),t('Base verde'),t('Base azul')];
 return <Sheet visible onClose={close} title={t('Escáner de negativos')}>
  {full?<Txt>{t('Quita una capa para invertir el negativo.')}</Txt>:failed?<Txt>{t('No se pudo analizar la foto.')}</Txt>:data&&edit?<View style={{flexShrink:1,gap:10}}>
   <Press scale={1} dim={1} style={{alignSelf:'center'}} accessibilityRole="button" accessibilityLabel={t('Muestra de la película')}
    onPress={({nativeEvent:e})=>{
     if(!picking){setPicking(true);return;}
     const base=sampleBase(data.frame,e.locationX/(w*scale),e.locationY/(h*scale));
     setInvalid(!base);
     if(base){setData({...data,film:{...data.film,base}});setPicking(false);}
    }}>
    <View pointerEvents="none"><PhotoRender uri={photo.preview} edit={picking?bare:withoutFilm(edit)} face={photo.face} depth={depthOf(photo)}
     sourceW={photo.width} sourceH={photo.height} width={w*scale} height={h*scale}/></View>
   </Press>
   {picking&&<Txt size={13} color={invalid?C.amber:C.muted}>{invalid?t('Prueba con una zona más clara.'):t('Toca el borde sin exponer del negativo.')}</Txt>}
   <ScrollView contentContainerStyle={{gap:8}}>
    <Button secondary onPress={()=>{setInvalid(false);setPicking(!picking);}}>{picking?t('Ver positivo'):t('Muestrear borde')}</Button>
    <Button secondary onPress={()=>{setInvalid(false);setPicking(false);setData({...data,film:data.initial});}}>{t('Detectar base automáticamente')}</Button>
    {names.map((name,c)=><Control key={name} name={name} min={32} max={255} value={data.film.base[c]}
     resetValue={data.initial.base[c]} format={String} onChange={value=>{
      const base:Base=[...data.film.base];base[c]=value;
      setPicking(false);setInvalid(false);setData({...data,film:{...data.film,base}});
     }}/>)}
    <Control name={t('Contraste')} value={data.film.contrast} onChange={contrast=>{
     setPicking(false);setInvalid(false);setData({...data,film:{...data.film,contrast}});
    }}/>
   </ScrollView>
   <Button disabled={picking} onPress={()=>apply(edit)}>{t('Aplicar positivo')}</Button>
  </View>:<ActivityIndicator color={C.amber}/>}
 </Sheet>;
}
