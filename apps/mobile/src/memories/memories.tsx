import {useMemo,useRef,useState} from 'react';
import {StyleSheet,View} from 'react-native';
import {Press} from '../components/ui/press';
import { showDialog, Modal } from '../components/ui/dialog';
import {showToast} from '../components/ui/toast';
import {haptic} from '../components/ui/haptics';
import {SafeAreaView} from 'react-native-safe-area-context';
import {CalendarDays,Camera,ChevronLeft,ChevronRight,Film,Heart,ImageIcon,Images,type LucideIcon} from 'lucide-react-native';
import {EmptyState} from '../components/ui/empty-state';
import {Button,Chips,Header,IconButton,Txt,s} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {PhotoRender} from '../render/engine';
import {PermissionError} from '../lib/permission-error';
import {failureActions} from '../lib/permissions';
import {C} from '../theme/theme';
import {categories,collections,layout,pageCapacity,pageHeight,type Category,type Template} from './groups';
import {FormatPicker} from './format-picker';
import {GroupStrip} from './group-strip';
import {background,saveMemory} from './save';

type Props={photos:Photo[];close:()=>void;open:(p:Photo)=>void;/** Both leave this screen for the place that fills it. */add:()=>void;camera:()=>void};

export function Memories({photos,close,open,add,camera}:Props){
 const t=useTranslation();
 const [category,setCategory]=useState<Category>('Por mes');
 const [id,setId]=useState('');
 const [page,setPage]=useState(0);
 const [template,setTemplate]=useState<Template>('Hoja de contactos');
 const [done,setDone]=useState<number|null>(null);
 const saving=useRef(false);
 const busy=done!==null;
 const [today]=useState(()=>new Date());
 const groups=useMemo(()=>collections(photos,category,today),[photos,category,today]);
 const group=groups.find(g=>g.id===id)??groups[0];
 const capacity=pageCapacity(template);
 const total=Math.ceil((group?.photos.length??0)/capacity);
 const current=Math.max(0,Math.min(total-1,page));
 const items=group?.photos.slice(current*capacity,(current+1)*capacity)??[];
 const [area,setArea]=useState({width:0,height:0});
 const scale=Math.min(area.width/1080,area.height/pageHeight(template));
 function dismiss(){if(!saving.current)close();}
 async function save(){
  if(saving.current||!items.length)return;
  saving.current=true;
  setDone(0);
  try{
   await saveMemory(items,template,setDone);
   haptic('success');
   showToast(t('Página guardada'));
  }catch(error){
   showDialog(t('No se pudo guardar la página.'),error instanceof PermissionError?t(error.message):undefined,failureActions(error,t));
  }finally{saving.current=false;setDone(null);}
 }
 return <Modal visible animationType="slide" onRequestClose={dismiss}>
  <SafeAreaView style={s.screen}>
   <Header title={t('Recuerdos')} back={dismiss}/>
   <View pointerEvents={busy?'none':'auto'} style={styles.content}>
    <View style={styles.categories}><Chips items={categories} value={category} onChange={next=>{setCategory(next);setId('');setPage(0);}}/></View>
    {!group?<EmptyMemories key={category} category={category} add={add} camera={camera}/>:<>
     <GroupStrip groups={groups} category={category} selected={group.id} select={next=>{setId(next);setPage(0);}}/>
     <View style={styles.info}>
      <Txt lines={1} size={12} color={C.muted} style={styles.note}>{category==='Hace un año'?t('Este mes del año pasado'):t('Según la fecha de importación')}</Txt>
      {total>1&&<>
       <IconButton icon={ChevronLeft} disabled={current===0} label={t('Página anterior')} onPress={()=>setPage(current-1)}/>
       <Txt size={13} style={s.tabular}>{current+1} / {total}</Txt>
       <IconButton icon={ChevronRight} disabled={current+1>=total} label={t('Página siguiente')} onPress={()=>setPage(current+1)}/>
      </>}
     </View>
     <View style={styles.area} onLayout={({nativeEvent:{layout:{width,height}}})=>setArea({width,height})}>
      {scale>0&&<View style={{width:1080*scale,height:pageHeight(template)*scale,backgroundColor:background(template),outlineWidth:1,outlineColor:C.line}}>
       {layout(items,template).map(({photo,x,y,width:w,height:h})=><Press key={photo.id} accessibilityRole="button" accessibilityLabel={photo.name}
        onPress={()=>{if(!saving.current){close();open(photo);}}} style={{position:'absolute',left:x*scale,top:y*scale}}>
        <PhotoRender uri={photo.thumb??photo.preview} fallback={photo.preview} edit={photo.edit} face={photo.face} width={w*scale} height={h*scale} sourceW={photo.width} sourceH={photo.height}/>
       </Press>)}
      </View>}
     </View>
     <View style={styles.footer}>
      <FormatPicker value={template} onChange={next=>{setTemplate(next);setPage(0);}}/>
      <Button disabled={busy} onPress={()=>void save()}>{busy?done+' / '+items.length:t('Guardar página')}</Button>
     </View>
    </>}
   </View>
  </SafeAreaView>
 </Modal>;
}

const empty:Record<Category,{icon:LucideIcon;title:string;text:string}>={
 'Por mes':{icon:Images,title:'Aún no hay recuerdos',text:'Importa tus fotos y Granea las reúne por mes en una página lista para guardar. Las de ejemplo no cuentan.'},
 'Hace un año':{icon:CalendarDays,title:'Nada de hace un año',text:'Aquí vuelven las fotos que añadiste este mismo mes del año pasado.'},
 'Favoritas':{icon:Heart,title:'Aún no tienes favoritas',text:'Mantén pulsada una foto y elige “Añadir a favoritas” en Acciones.'},
 'Rollos':{icon:Film,title:'Aún no hay rollos',text:'Elige un rollo de 24 o 36 en los ajustes de la cámara. Sus fotos se reúnen aquí.'},
};
function EmptyMemories({category,add,camera}:{category:Category}&Pick<Props,'add'|'camera'>){
 const t=useTranslation();
 const {icon,title,text}=empty[category];
 return <EmptyState icon={icon} title={t(title)} text={t(text)}>
  {category==='Por mes'?<Button icon={ImageIcon} onPress={add}>{t('Importar fotos')}</Button>
   :category==='Rollos'?<Button icon={Camera} onPress={camera}>{t('Abrir la cámara')}</Button>:null}
 </EmptyState>;
}

const styles=StyleSheet.create({
 content:{flex:1,gap:8},
 categories:{paddingHorizontal:18},
 info:{minHeight:44,paddingLeft:18,paddingRight:6,flexDirection:'row',alignItems:'center'},
 note:{flex:1},
 area:{flex:1,marginHorizontal:18,alignItems:'center',justifyContent:'center'},
 footer:{paddingHorizontal:18,paddingTop:4,paddingBottom:12,gap:10},
});
