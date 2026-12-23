import {useMemo,useRef,useState,type ReactNode} from 'react';
import { FlatList, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { showDialog, Modal } from '../components/ui/dialog';
import {SafeAreaView} from 'react-native-safe-area-context';
import {CalendarHeart,ChevronLeft,ChevronRight} from 'lucide-react-native';
import {Button,Chips,Group,Header,IconButton,Row,Segments,Txt,s} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import {useLanguage,useTranslation} from '../i18n/language-provider';
import {captureDate} from '../library/capture-date';
import {PhotoRender} from '../render/engine';
import {PermissionError} from '../lib/permission-error';
import {failureActions} from '../lib/permissions';
import {C} from '../theme/theme';
import {categories,collections,layout,pageCapacity,pageHeight,templates,type Category,type Memory,type Template} from './groups';
import {background,saveMemory} from './save';
import {yearToReview,type Selection} from './year-review';
import {YearReview} from './year-screen';

type Props={photos:Photo[];close:()=>void;open:(p:Photo)=>void};

export function Memories({photos,close,open}:Props){
 const t=useTranslation();
 const language=useLanguage();
 const [category,setCategory]=useState<Category>('Por mes');
 const [id,setId]=useState('');
 const [page,setPage]=useState(0);
 const [selections,setSelections]=useState<Record<string,Selection|undefined>>({});
 const [today]=useState(()=>new Date());
 /** Set while pages are being saved. Leaving first stops the export, when it can be stopped. */
 const saving=useRef<(()=>void)|undefined>(undefined);
 const [busy,setBusy]=useState(false);
 function onSaving(cancel:(()=>void)|undefined){saving.current=cancel;setBusy(!!cancel);}
 const groups=useMemo(()=>collections(photos,category,today),[photos,category,today]);
 const suggested=useMemo(()=>yearToReview(collections(photos,'Tu año',today).map(group=>group.id),today),[photos,today]);
 const group=groups.find(g=>g.id===id)??(category==='Tu año'?groups.find(g=>g.id===suggested):undefined)??groups[0];
 const date=useMemo(()=>new Intl.DateTimeFormat(language,{month:'short',year:'numeric'}),[language]);
 const undated=useMemo(()=>photos.some(photo=>photo.takenAt===null),[photos]);
 function dismiss(){if(saving.current)saving.current();else close();}
 function label({id:key,photos:items}:Memory,index:number){
  if(category==='Tu año')return key;
  return (category==='Rollos'?t('Rollo {number}',{number:groups.length-index})+' · ':'')+date.format(captureDate(items[0]));
 }
 const note=t(category==='Hace un año'?'Este mes del año pasado':'Según la fecha de captura');
 const top=<>
  <Txt size={13} color={C.muted}>{note}{undated?'. '+t('Las fotos sin fecha de captura usan el día en que las importaste.'):''}</Txt>
  {!group?<Txt>{t('Sin fotos en esta selección')}</Txt>
  :<FlatList horizontal key={category} data={groups} keyExtractor={g=>g.id} showsHorizontalScrollIndicator={false}
   renderItem={({item,index})=>{
    const selected=item.id===group.id;
    return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={()=>{setId(item.id);setPage(0);}}
     style={{minHeight:44,justifyContent:'center',paddingHorizontal:14,marginRight:8,borderRadius:12,backgroundColor:selected?C.paper:C.surface}}>
     <Txt color={selected?C.black:C.ink}>{label(item,index)} · {item.photos.length}</Txt>
    </Pressable>;
   }}/>}
 </>;
 return <Modal visible animationType="slide" onRequestClose={dismiss}>
  <SafeAreaView style={s.screen}>
   <Header title={t('Recuerdos')} back={dismiss}/>
   <View pointerEvents={busy?'none':'auto'} style={{paddingHorizontal:18,paddingBottom:8}}>
    <Chips items={categories} value={category} onChange={next=>{setCategory(next);setId('');setPage(0);}}/>
   </View>
   {!group?<View style={{paddingHorizontal:18,gap:12}}>{top}</View>
   :category==='Tu año'?<YearReview page={page} setPage={setPage} year={group.id} photos={group.photos} today={today} onSaving={onSaving}
     edited={selections[group.id]} change={next=>setSelections(all=>({...all,[group.id]:next}))}>{top}</YearReview>
   :<ContactSheets page={page} setPage={setPage} photos={group.photos} open={photo=>{close();open(photo);}} onSaving={onSaving}>
    {category==='Por mes'&&suggested!==undefined&&<Group><Row divider={false} chevron icon={CalendarHeart} title={t('Tu {year} en fotos',{year:suggested})}
     subtitle={t('Portada, meses y cierre listos para compartir')} onPress={()=>{setCategory('Tu año');setId(suggested);setPage(0);}}/></Group>}
    {top}
   </ContactSheets>}
  </SafeAreaView>
 </Modal>;
}

function ContactSheets({photos,page,setPage,open,onSaving,children}:{photos:Photo[];page:number;setPage:(page:number)=>void;open:(photo:Photo)=>void;onSaving:(cancel:(()=>void)|undefined)=>void;children:ReactNode}){
 const t=useTranslation();
 const [template,setTemplate]=useState<Template>('Hoja de contactos');
 const [done,setDone]=useState<number|null>(null);
 const saving=useRef(false);
 const busy=done!==null;
 const capacity=pageCapacity(template);
 const total=Math.ceil(photos.length/capacity);
 const current=Math.max(0,Math.min(total-1,page));
 const items=photos.slice(current*capacity,(current+1)*capacity);
 const {width,height}=useWindowDimensions();
 const scale=Math.min((width-36)/1080,Math.max(220,height-390)/pageHeight(template));
 async function save(){
  if(saving.current||!items.length)return;
  saving.current=true;
  onSaving(()=>{});
  setDone(0);
  try{
   await saveMemory(items,template,setDone);
   showDialog(t('Página guardada'));
  }catch(error){
   showDialog(t('No se pudo guardar la página.'),error instanceof PermissionError?t(error.message):undefined,failureActions(error,t));
  }finally{saving.current=false;onSaving(undefined);setDone(null);}
 }
 return <>
  <ScrollView pointerEvents={busy?'none':'auto'} contentContainerStyle={{paddingHorizontal:18,gap:12,paddingBottom:18}}>
   {children}
   <Segments items={templates} value={template} onChange={next=>{setTemplate(next);setPage(0);}}/>
   <View style={{width:1080*scale,height:pageHeight(template)*scale,alignSelf:'center',backgroundColor:background(template)}}>
    {layout(items,template).map(({photo,x,y,width:w,height:h})=><Pressable key={photo.id} accessibilityRole="button" accessibilityLabel={photo.name}
     onPress={()=>{if(!saving.current)open(photo);}} style={{position:'absolute',left:x*scale,top:y*scale}}>
     <PhotoRender uri={photo.thumb??photo.preview} fallback={photo.preview} edit={photo.edit} face={photo.face} width={w*scale} height={h*scale} sourceW={photo.width} sourceH={photo.height}/>
    </Pressable>)}
   </View>
   <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}>
    <IconButton icon={ChevronLeft} disabled={current===0} label={t('Página anterior')} onPress={()=>setPage(current-1)}/>
    <Txt>{current+1} / {total}</Txt>
    <IconButton icon={ChevronRight} disabled={current+1>=total} label={t('Página siguiente')} onPress={()=>setPage(current+1)}/>
   </View>
  </ScrollView>
  <Button style={{marginHorizontal:18,marginBottom:12}} disabled={busy} onPress={()=>void save()}>
   {busy?done+' / '+items.length:t('Guardar página')}
  </Button>
 </>;
}
