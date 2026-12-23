import {useMemo,useRef,useState} from 'react';
import { FlatList, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { showDialog, Modal } from '../components/ui/dialog';
import {SafeAreaView} from 'react-native-safe-area-context';
import {ChevronLeft,ChevronRight} from 'lucide-react-native';
import {Button,Chips,Header,IconButton,Segments,Txt,s} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import {useLanguage,useTranslation} from '../i18n/language-provider';
import {PhotoRender} from '../render/engine';
import {PermissionError} from '../lib/permission-error';
import {failureActions} from '../lib/permissions';
import {C} from '../theme/theme';
import {categories,collections,layout,pageCapacity,pageHeight,templates,type Category,type Template} from './groups';
import {background,saveMemory} from './save';

type Props={photos:Photo[];close:()=>void;open:(p:Photo)=>void};

export function Memories({photos,close,open}:Props){
 const t=useTranslation();
 const language=useLanguage();
 const [category,setCategory]=useState<Category>('Por mes');
 const [id,setId]=useState('');
 const [page,setPage]=useState(0);
 const [template,setTemplate]=useState<Template>('Hoja de contactos');
 const [done,setDone]=useState<number|null>(null);
 const saving=useRef(false);
 const busy=done!==null;
 const [today]=useState(()=>new Date());
 const groups=useMemo(()=>collections(photos,category,today),[photos,category,today]);
 const date=useMemo(()=>new Intl.DateTimeFormat(language,{month:'short',year:'numeric'}),[language]);
 const group=groups.find(g=>g.id===id)??groups[0];
 const capacity=pageCapacity(template);
 const total=Math.ceil((group?.photos.length??0)/capacity);
 const current=Math.max(0,Math.min(total-1,page));
 const items=group?.photos.slice(current*capacity,(current+1)*capacity)??[];
 const {width,height}=useWindowDimensions();
 const scale=Math.min((width-36)/1080,Math.max(220,height-390)/pageHeight(template));
 function dismiss(){if(!saving.current)close();}
 async function save(){
  if(saving.current||!items.length)return;
  saving.current=true;
  setDone(0);
  try{
   await saveMemory(items,template,setDone);
   showDialog(t('Página guardada'));
  }catch(error){
   showDialog(t('No se pudo guardar la página.'),error instanceof PermissionError?t(error.message):undefined,failureActions(error,t));
  }finally{saving.current=false;setDone(null);}
 }
 return <Modal visible animationType="slide" onRequestClose={dismiss}>
  <SafeAreaView style={s.screen}>
   <Header title={t('Recuerdos')} back={dismiss}/>
   <ScrollView pointerEvents={busy?'none':'auto'} contentContainerStyle={{paddingHorizontal:18,gap:12,paddingBottom:18}}>
    <Chips items={categories} value={category} onChange={next=>{setCategory(next);setId('');setPage(0);}}/>
    <Txt size={13} color={C.muted}>{category==='Hace un año'?t('Este mes del año pasado'):t('Según la fecha de importación')}</Txt>
    {!group?<Txt>{t('Sin fotos en esta selección')}</Txt>:<>
     <FlatList horizontal key={category} data={groups} keyExtractor={g=>g.id} showsHorizontalScrollIndicator={false}
      renderItem={({item,index})=>{
       const selected=item.id===group.id;
       return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={()=>{setId(item.id);setPage(0);}}
        style={{minHeight:44,justifyContent:'center',paddingHorizontal:14,marginRight:8,borderRadius:12,backgroundColor:selected?C.paper:C.surface}}>
        <Txt color={selected?C.black:C.ink}>{category==='Rollos'?t('Rollo {number}',{number:groups.length-index})+' · ':''}{date.format(item.photos[0].created)} · {item.photos.length}</Txt>
       </Pressable>;
      }}/>
     <Segments items={templates} value={template} onChange={next=>{setTemplate(next);setPage(0);}}/>
     <View style={{width:1080*scale,height:pageHeight(template)*scale,alignSelf:'center',backgroundColor:background(template)}}>
      {layout(items,template).map(({photo,x,y,width:w,height:h})=><Pressable key={photo.id} accessibilityRole="button" accessibilityLabel={photo.name}
       onPress={()=>{if(!saving.current){close();open(photo);}}} style={{position:'absolute',left:x*scale,top:y*scale}}>
       <PhotoRender uri={photo.thumb??photo.preview} fallback={photo.preview} edit={photo.edit} face={photo.face} width={w*scale} height={h*scale} sourceW={photo.width} sourceH={photo.height}/>
      </Pressable>)}
     </View>
     <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}>
      <IconButton icon={ChevronLeft} disabled={current===0} label={t('Página anterior')} onPress={()=>setPage(current-1)}/>
      <Txt>{current+1} / {total}</Txt>
      <IconButton icon={ChevronRight} disabled={current+1>=total} label={t('Página siguiente')} onPress={()=>setPage(current+1)}/>
     </View>
    </>}
   </ScrollView>
   {group&&<Button style={{marginHorizontal:18,marginBottom:12}} disabled={busy} onPress={()=>void save()}>
    {busy?done+' / '+items.length:t('Guardar página')}
   </Button>}
  </SafeAreaView>
 </Modal>;
}
