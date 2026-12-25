import {depthOf} from '../lens/depth';
import {useMemo,useRef,useState,type ReactNode} from 'react';
import {StyleSheet,View} from 'react-native';
import {Press} from '../components/ui/press';
import { showDialog, Modal } from '../components/ui/dialog';
import {showToast} from '../components/ui/toast';
import {haptic} from '../components/ui/haptics';
import {SafeAreaView} from 'react-native-safe-area-context';
import {CalendarDays,CalendarHeart,Camera,ChevronLeft,ChevronRight,Film,Heart,ImageIcon,Images,type LucideIcon} from 'lucide-react-native';
import {EmptyState} from '../components/ui/empty-state';
import {Button,Chips,Group,Header,IconButton,Row,Txt,s} from '../components/ui/ui';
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
import {yearToReview,type Selection} from './year-review';
import {YearReview} from './year-screen';
import {reportError} from '../lib/report-error';

type Props={photos:Photo[];close:()=>void;open:(p:Photo)=>void;/** Both leave this screen for the place that fills it. */add:()=>void;camera:()=>void};
type Saving=(cancel:(()=>void)|undefined)=>void;

export function Memories({photos,close,open,add,camera}:Props){
 const t=useTranslation();
 const [category,setCategory]=useState<Category>('Por mes');
 const [id,setId]=useState('');
 const [page,setPage]=useState(0);
 const [selections,setSelections]=useState<Record<string,Selection|undefined>>({});
 const [today]=useState(()=>new Date());
 /** Set while pages are being saved. Leaving first stops the export, when it can be stopped. */
 const saving=useRef<(()=>void)|undefined>(undefined);
 const [busy,setBusy]=useState(false);
 const onSaving:Saving=cancel=>{saving.current=cancel;setBusy(!!cancel);};
 const groups=useMemo(()=>collections(photos,category,today),[photos,category,today]);
 const suggested=useMemo(()=>yearToReview(collections(photos,'Tu año',today).map(group=>group.id),today),[photos,today]);
 const group=groups.find(g=>g.id===id)??(category==='Tu año'?groups.find(g=>g.id===suggested):undefined)??groups[0];
 const undated=useMemo(()=>groups.some(({photos:items})=>items.some(photo=>photo.takenAt===null)),[groups]);
 function dismiss(){if(saving.current)saving.current();else close();}
 function show(next:Category,group=''){setCategory(next);setId(group);setPage(0);}
 const strip=group&&<GroupStrip groups={groups} category={category} selected={group.id} select={next=>{setId(next);setPage(0);}}/>;
 const note=<Txt lines={2} size={12} color={C.muted}>
  {t(category==='Hace un año'?'Este mes del año pasado':'Según la fecha de captura')}{undated?'. '+t('Las fotos sin fecha de captura usan el día en que las importaste.'):''}
 </Txt>;
 return <Modal visible animationType="slide" onRequestClose={dismiss}>
  <SafeAreaView style={s.screen}>
   <Header title={t('Recuerdos')} back={dismiss}/>
   <View style={styles.content}>
    <View pointerEvents={busy?'none':'auto'} style={styles.categories}><Chips items={categories} value={category} onChange={next=>show(next)}/></View>
    {!group?<EmptyMemories key={category} category={category} add={add} camera={camera}/>
    :category==='Tu año'?<YearReview page={page} setPage={setPage} year={group.id} photos={group.photos} today={today} onSaving={onSaving}
      edited={selections[group.id]} change={next=>setSelections(all=>({...all,[group.id]:next}))}>
      <View style={styles.bleed}>{strip}</View>{note}
     </YearReview>
    :<>
     <View pointerEvents={busy?'none':'auto'} style={styles.top}>
      {category==='Por mes'&&suggested!==undefined&&<View style={styles.shortcut}><Group><Row divider={false} chevron icon={CalendarHeart} title={t('Tu {year} en fotos',{year:suggested})}
       subtitle={t('Portada, meses y cierre listos para compartir')} onPress={()=>show('Tu año',suggested)}/></Group></View>}
      {strip}
     </View>
     <ContactSheets page={page} setPage={setPage} photos={group.photos} open={photo=>{close();open(photo);}} onSaving={onSaving}>{note}</ContactSheets>
    </>}
   </View>
  </SafeAreaView>
 </Modal>;
}

function ContactSheets({photos,page,setPage,open,onSaving,children}:{photos:Photo[];page:number;setPage:(page:number)=>void;open:(photo:Photo)=>void;onSaving:Saving;children:ReactNode}){
 const t=useTranslation();
 const [template,setTemplate]=useState<Template>('Hoja de contactos');
 const [done,setDone]=useState<number|null>(null);
 const [area,setArea]=useState({width:0,height:0});
 const saving=useRef(false);
 const busy=done!==null;
 const capacity=pageCapacity(template);
 const total=Math.ceil(photos.length/capacity);
 const current=Math.max(0,Math.min(total-1,page));
 const items=photos.slice(current*capacity,(current+1)*capacity);
 const scale=Math.min(area.width/1080,area.height/pageHeight(template));
 async function save(){
  if(saving.current||!items.length)return;
  saving.current=true;
  onSaving(()=>{});
  setDone(0);
  try{
   await saveMemory(items,template,setDone);
   haptic('success');
   showToast(t('Página guardada'));
  }catch(error){
   reportError('memories-save',error);
   showDialog(t('No se pudo guardar la página.'),error instanceof PermissionError?t(error.message):undefined,failureActions(error,t));
  }finally{saving.current=false;onSaving(undefined);setDone(null);}
 }
 return <View pointerEvents={busy?'none':'auto'} style={styles.content}>
  <View style={styles.info}>
   <View style={styles.note}>{children}</View>
   {total>1&&<>
    <IconButton icon={ChevronLeft} disabled={current===0} label={t('Página anterior')} onPress={()=>setPage(current-1)}/>
    <Txt size={13} style={s.tabular}>{current+1} / {total}</Txt>
    <IconButton icon={ChevronRight} disabled={current+1>=total} label={t('Página siguiente')} onPress={()=>setPage(current+1)}/>
   </>}
  </View>
  <View style={styles.area} onLayout={({nativeEvent:{layout:{width,height}}})=>setArea({width,height})}>
   {scale>0&&<View style={{width:1080*scale,height:pageHeight(template)*scale,backgroundColor:background(template),outlineWidth:1,outlineColor:C.line}}>
    {layout(items,template).map(({photo,x,y,width:w,height:h})=><Press key={photo.id} accessibilityRole="button" accessibilityLabel={photo.name}
     onPress={()=>{if(!saving.current)open(photo);}} style={{position:'absolute',left:x*scale,top:y*scale}}>
     <PhotoRender uri={photo.thumb??photo.preview} fallback={photo.preview} edit={photo.edit} face={photo.face} depth={depthOf(photo)} width={w*scale} height={h*scale} sourceW={photo.width} sourceH={photo.height}/>
    </Press>)}
   </View>}
  </View>
  <View style={styles.footer}>
   <FormatPicker value={template} onChange={next=>{setTemplate(next);setPage(0);}}/>
   <Button disabled={busy} onPress={()=>void save()}>{busy?done+' / '+items.length:t('Guardar página')}</Button>
  </View>
 </View>;
}

const empty:Record<Category,{icon:LucideIcon;title:string;text:string}>={
 'Por mes':{icon:Images,title:'Aún no hay recuerdos',text:'Importa tus fotos y Granea las reúne por mes en una página lista para guardar. Las de ejemplo no cuentan.'},
 'Tu año':{icon:CalendarHeart,title:'Tu año está en blanco',text:'Importa tus fotos y Granea prepara una portada, tus meses y un cierre para compartir.'},
 'Hace un año':{icon:CalendarDays,title:'Nada de hace un año',text:'Aquí vuelven las fotos que tomaste en este mismo mes del año pasado.'},
 'Favoritas':{icon:Heart,title:'Aún no tienes favoritas',text:'Mantén pulsada una foto y elige “Añadir a favoritas” en Acciones.'},
 'Rollos':{icon:Film,title:'Aún no hay rollos',text:'Elige un rollo de 24 o 36 en los ajustes de la cámara. Sus fotos se reúnen aquí.'},
};
function EmptyMemories({category,add,camera}:{category:Category}&Pick<Props,'add'|'camera'>){
 const t=useTranslation();
 const {icon,title,text}=empty[category];
 return <EmptyState icon={icon} title={t(title)} text={t(text)}>
  {category==='Por mes'||category==='Tu año'?<Button icon={ImageIcon} onPress={add}>{t('Importar fotos')}</Button>
   :category==='Rollos'?<Button icon={Camera} onPress={camera}>{t('Abrir la cámara')}</Button>:null}
 </EmptyState>;
}

const styles=StyleSheet.create({
 content:{flex:1,gap:8},
 top:{gap:8},
 categories:{paddingHorizontal:18},
 shortcut:{paddingHorizontal:18},
 // The strip scrolls to the edges of the screen, past the padding of the page around it.
 bleed:{marginHorizontal:-18},
 info:{minHeight:44,paddingLeft:18,paddingRight:6,flexDirection:'row',alignItems:'center'},
 note:{flex:1},
 area:{flex:1,marginHorizontal:18,alignItems:'center',justifyContent:'center'},
 footer:{paddingHorizontal:18,paddingTop:4,paddingBottom:12,gap:10},
});
