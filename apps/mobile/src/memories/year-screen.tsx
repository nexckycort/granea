import {depthOf} from '../lens/depth';
import {Canvas,Picture,createPicture,useTypeface} from '@shopify/react-native-skia';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {ScrollView,StyleSheet,View,useWindowDimensions} from 'react-native';
import {ChevronLeft,ChevronRight,RotateCcw} from 'lucide-react-native';
import {showDialog} from '../components/ui/dialog';
import {haptic} from '../components/ui/haptics';
import {Press} from '../components/ui/press';
import {Button,IconButton,Segments,Txt,s} from '../components/ui/ui';
import {faces} from '../creative/font';
import type {Photo} from '../editor/model';
import {useLanguage,useTranslation} from '../i18n/language-provider';
import {PermissionError} from '../lib/permission-error';
import {failureActions} from '../lib/permissions';
import {PhotoRender} from '../render/engine';
import {C} from '../theme/theme';
import {PhotoChooser} from './photo-chooser';
import {pageLayout,pageWidth,yearFormats,type PageLayout,type YearFormat} from './year-layout';
import {paintPage,type Faces} from './year-paint';
import {monthCounts,removePhoto,replacements,selectYear,swapPhoto,yearPages,type Selection,type Slot} from './year-review';
import {saveYear} from './year-save';
import {yearWords} from './year-words';
import {reportError} from '../lib/report-error';

type Target={slot:Slot;photo:Photo};
type Props={
 year:string;photos:Photo[];today:Date;
 /** The choices of the user, kept by the parent while Memories is open. */
 edited:Selection|undefined;change:(selection:Selection|undefined)=>void;
 /** Receives how to stop the export while one runs. */
 onSaving:(cancel:(()=>void)|undefined)=>void;
 page:number;setPage:(page:number)=>void;
 children:ReactNode;
};

export function YearReview({year,photos,today,edited,change,onSaving,page:index,setPage:setIndex,children}:Props){
 const t=useTranslation(),language=useLanguage();
 const [format,setFormat]=useState<YearFormat>(yearFormats[0]);
 const [target,setTarget]=useState<Target>();
 const [done,setDone]=useState<number>();
 const [written,setWritten]=useState(0);
 const job=useRef<AbortController|undefined>(undefined);
 useEffect(()=>()=>job.current?.abort(),[]);
 const serif=useTypeface(faces.Italic),sans=useTypeface(faces.Inter);
 const type=useMemo(()=>serif&&sans?{serif,sans}:undefined,[serif,sans]);
 const automatic=useMemo(()=>selectYear(photos),[photos]);
 const selection=edited??automatic;
 const pages=useMemo(()=>{
  const counts=monthCounts(photos),words=yearWords(year,photos,counts,language,t,today);
  return yearPages(photos,selection).map((page,at)=>pageLayout(page,at,format,words,counts));
 },[photos,selection,year,language,t,today,format]);
 const current=Math.min(index,pages.length-1),page=pages[current]!;
 const total=pages.reduce((sum,item)=>sum+item.photos.length,0);
 const busy=done!==undefined;
 const {width,height}=useWindowDimensions();
 const scale=Math.min((width-36)/pageWidth,Math.max(260,height-460)/page.height);

 async function save(){
  if(job.current||!type)return;
  const controller=new AbortController();
  job.current=controller;
  onSaving(()=>controller.abort());
  setDone(0);
  setWritten(0);
  let saved=0;
  try{
   await saveYear(pages,type,{signal:controller.signal,onProgress:setDone,onSaved:count=>{saved=count;setWritten(count);}});
   haptic('success');
   showDialog(t('{count} páginas guardadas',{count:saved}));
  }catch(error){
   if(!controller.signal.aborted)reportError('year-save',error);
   const partial=saved?t('Se guardaron {saved} de {total} páginas.',{saved,total:pages.length}):undefined;
   if(!controller.signal.aborted)showDialog(t('No se pudieron guardar las páginas.'),error instanceof PermissionError?t(error.message):partial,failureActions(error,t));
   else if(partial)showDialog(t('Exportación cancelada.'),partial);
  }finally{
   job.current=undefined;
   onSaving(undefined);
   setDone(undefined);
  }
 }
 function finish(next?:Selection){
  if(next)change(next);
  setTarget(undefined);
 }

 return <>
  <ScrollView pointerEvents={busy?'none':'auto'} contentContainerStyle={{paddingHorizontal:18,gap:12,paddingBottom:18}}>
   {children}
   <Segments items={yearFormats} value={format} onChange={setFormat}/>
   <PageView page={page} scale={scale} faces={type} press={setTarget}/>
   {total>0&&<Txt size={13} color={C.muted} style={{textAlign:'center'}}>{t('Toca una foto para cambiarla o quitarla.')}</Txt>}
   {edited&&<Button secondary icon={RotateCcw} onPress={()=>change(undefined)}>{t('Restablecer selección')}</Button>}
  </ScrollView>
  {/* Outside the scroll view, so it is always clear that there are more pages. */}
  <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginHorizontal:18}}>
   <IconButton icon={ChevronLeft} disabled={current===0} label={t('Página anterior')} onPress={()=>setIndex(current-1)}/>
   <Txt style={s.tabular}>{current+1} / {pages.length}</Txt>
   <IconButton icon={ChevronRight} disabled={current+1>=pages.length} label={t('Página siguiente')} onPress={()=>setIndex(current+1)}/>
  </View>
  <View style={{flexDirection:'row',gap:10,marginHorizontal:18,marginBottom:12}}>
   {busy&&<Button secondary onPress={()=>job.current?.abort()}>{t('Cancelar')}</Button>}
   <Button style={{flex:1}} disabled={!type} progress={busy?total?done/total:0:undefined} onPress={()=>void save()}>
    {busy?written+' / '+pages.length:t('Guardar {count} páginas',{count:pages.length})}
   </Button>
  </View>
  {target&&<PhotoChooser photos={replacements(photos,selection,target.slot,target.photo)} close={()=>setTarget(undefined)}
   choose={photo=>finish(swapPhoto(selection,target.slot,target.photo.id,photo.id))}
   remove={()=>finish(removePhoto(selection,target.slot,target.photo.id))}/>}
 </>;
}

function PageView({page,scale,faces:type,press}:{page:PageLayout;scale:number;faces:Faces|undefined;press:(target:Target)=>void}){
 const t=useTranslation();
 const width=pageWidth*scale,height=page.height*scale;
 const picture=useMemo(()=>type&&createPicture(canvas=>{
  canvas.scale(scale,scale);
  paintPage(canvas,page,pageWidth,type);
 },{width,height}),[page,scale,type,width,height]);
 return <View style={{width,height,alignSelf:'center',backgroundColor:page.background}}>
  <View accessible accessibilityRole="image" accessibilityLabel={page.label} style={StyleSheet.absoluteFill}>
   {picture&&<Canvas pointerEvents="none" style={StyleSheet.absoluteFill}><Picture picture={picture}/></Canvas>}
  </View>
  {page.photos.map(({photo,slot,x,y,width:w,height:h})=><Press key={slot+photo.id} accessibilityRole="button" accessibilityLabel={photo.name} accessibilityHint={t('Cambiar foto')}
   onPress={()=>press({slot,photo})} style={{position:'absolute',left:x*scale,top:y*scale}}>
   <PhotoRender uri={photo.preview} placeholder={photo.thumb} edit={photo.edit} face={photo.face} depth={depthOf(photo)} width={w*scale} height={h*scale} sourceW={photo.width} sourceH={photo.height}/>
  </Press>)}
 </View>;
}
