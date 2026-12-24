import {PermissionError} from '../lib/permission-error';
import {failureActions} from '../lib/permissions';
import type {BoothPlan} from './sequence';
import {Booth} from './booth';
import {router,useFocusEffect} from 'expo-router';
import {Eye,Images,Plus} from 'lucide-react-native';
import {useCallback,useEffect,useRef,useState} from 'react';
import { ActivityIndicator, BackHandler, FlatList, StyleSheet, View } from 'react-native';
import {Press} from '../components/ui/press';
import { showDialog } from '../components/ui/dialog';
import {showToast} from '../components/ui/toast';
import {haptic} from '../components/ui/haptics';
import {File} from 'expo-file-system';
import {Button,Chips,Control,Header,IconButton,Segments,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {capacity,changeDesign,designs,frames,insert,pageCount,pageHeight,slots,start,type Picture,type Project} from './layout';
import {Paper} from './paper';
import {defaultScale,type Scale} from './resolution';
import {pickPictures,saveCollage} from './save';
import {reportError} from '../lib/report-error';


const tabs=['Fotos','Diseño','Marco'] as const;
export function CollageScreen(){
 const [initial]=useState<Project>(()=>start('Post','Fotomatón'));
 return <Editor initial={initial} close={()=>router.back()}/>;
}

function Editor({initial,close}:{initial:Project;close:()=>void}){
 const t=useTranslation();
 const [project,setProject]=useState(initial);
 const [tab,setTab]=useState<typeof tabs[number]>('Fotos');
 const [selected,select]=useState<number>();
 const [mode,transition]=useState<{kind:'edit'|'preview'}|{kind:'booth';plan:BoothPlan}>({kind:'edit'});
 const preview=mode.kind==='preview';
 const booth=mode.kind==='booth'?mode.plan:undefined;
 const setBooth=(plan?:BoothPlan)=>transition(plan?{kind:'booth',plan}:{kind:'edit'});
 const setPreview=(show:boolean)=>transition({kind:show?'preview':'edit'});
 const [resume,setResume]=useState<{project:Project;saved:number;scale:Scale}>();
 const started=resume?.project===project?resume:undefined;
 const pending=started?.saved??0;
 const [job,setJob]=useState<'idle'|'adding'|'saving'>('idle');
 const busy=job!=='idle';
 const [page,go]=useState(0);
 const setPage=(next:number)=>{go(next);select(undefined);};
 const [area,setArea]=useState({width:0,height:0});
 const list=useRef<FlatList<number>>(null);
 const files=useRef(new Set<string>());
 const total=pageCount(project);
 const multiple=project.format!=='Post';
 const height=pageHeight(project.format);
 const width=Math.floor(Math.min(area.width*(total>1?.87:.93),area.height*1080/height));
 const photo=selected===undefined?null:project.photos[selected];
 const count=project.photos.filter(Boolean).length;
 const pageNumbers=Array.from({length:total},(_,i)=>i);
 const isEmpty=(i:number)=>!slots(project,i).some(slot=>project.photos[slot.index]);
 const empty=pageNumbers.find(isEmpty);
 const back=useCallback(()=>{
  if(busy)return;
  if(booth)setBooth(undefined);
  else if(preview)setPreview(false);
  else if(selected!==undefined)select(undefined);
  else if(!count)close();
  else showDialog(t('¿Descartar el collage?'),t('Las fotos originales se conservarán.'),[
   {text:t('Cancelar'),style:'cancel'},{text:t('Descartar'),style:'destructive',onPress:close},
  ]);
 },[booth,busy,preview,selected,count,close,t]);
 useFocusEffect(useCallback(()=>{
  const sub=BackHandler.addEventListener('hardwareBackPress',()=>{back();return true;});
  return ()=>sub.remove();
 },[back]));
 useEffect(()=>{
  const cache=files.current;
  return ()=>{for(const uri of cache){try{new File(uri).delete();}catch{}}};
 },[]);
 useEffect(()=>{
  if(width>0)list.current?.scrollToOffset({offset:page*width,animated:false});
 },[width,page,total,booth]);
 async function add(index?:number){
  if(busy)return;
  setJob('adding');
  try{
   const items=await pickPictures(index!==undefined?1:multiple?0:9-count,uri=>files.current.add(uri));
   if(!items.length)return;
   const next=insert(project,items,index);
   setProject(next);
   select(undefined);
   if(index===undefined){
    const first=next.photos.indexOf(items[0]);
    setPage(multiple?Math.floor(first/capacity(next.design)):0);
   }
  }catch(error){reportError('collage-import',error);showDialog(t('No se pudieron importar fotos'));}
  finally{setJob('idle');}
 }
 function adjust(changes:Partial<Picture>){
  setProject(p=>({...p,photos:p.photos.map((item,i)=>item&&i===selected?{...item,...changes}:item)}));
 }
 async function save(){
  if(busy)return;
  setJob('saving');
  let saved=pending,scale=started?.scale??defaultScale;
  try{
   await saveCollage(project,{resume:started,onPage:(pages,used)=>{saved=pages;scale=used;}});
   setResume(undefined);
   haptic('success');showToast(t('Páginas guardadas en tu galería: {count}',{count:saved}));
  }catch(error){
   reportError('collage-save',error);
   if(saved)setResume({project,saved,scale});
   showDialog(t('No se pudo crear el collage.'),saved?t('Páginas guardadas en tu galería: {count}',{count:saved}):error instanceof PermissionError?t(error.message):t('Vuelve a intentarlo con otras fotos.'),failureActions(error,t));
  }finally{setJob('idle');}
 }
 const enterPreview=()=>{
  if(empty!==undefined){setPage(empty);haptic('warn');showToast(t('Agrega una foto en cada página.'));return;}
  select(undefined);setPreview(true);
 };
 if(booth)return <Booth plan={booth} project={project} close={()=>setBooth(undefined)} finish={photos=>{
  for(const item of photos){files.current.add(item.uri);files.current.add(item.preview);}
  const next=insert(project,photos,booth.index);
  const old=project.photos[booth.index];
  if(old)for(const uri of [old.uri,old.preview]){
   if(!files.current.has(uri)||next.photos.some(item=>item?.uri===uri||item?.preview===uri))continue;
   try{new File(uri).delete();files.current.delete(uri);}catch{}
  }
  setProject(next);
  setBooth(undefined);
 }}/>;
 return <View style={s.screen} pointerEvents={busy?'none':'auto'}>
  <Header title={preview?t('Vista previa'):t('Collages')} back={back}
   right={busy?<ActivityIndicator color={C.amber}/>:!preview?<IconButton icon={Eye} label={t('Vista previa')} onPress={enterPreview}/>:null}/>
  <View style={styles.stage} onLayout={e=>setArea(e.nativeEvent.layout)}>
   {width>0?<FlatList horizontal ref={list} key={width+'-'+String(preview)} data={pageNumbers}
    style={{height:width*height/1080,flexGrow:0,width:preview?width:area.width,alignSelf:'center'}} contentContainerStyle={{paddingHorizontal:preview?0:(area.width-width)/2}}
    showsHorizontalScrollIndicator={false} snapToInterval={width} decelerationRate="fast"
    initialScrollIndex={page} initialNumToRender={2} windowSize={3} removeClippedSubviews={false}
    getItemLayout={(_,i)=>({index:i,length:width,offset:i*width})}
    onMomentumScrollEnd={e=>{setPage(Math.max(0,Math.min(total-1,Math.round(e.nativeEvent.contentOffset.x/width))));select(undefined);}}
    renderItem={({item})=><View>
     <Paper page={item} project={project} width={width} selected={selected} onFrame={preview?undefined:adjust} onSlot={preview?undefined:index=>{
      if(!project.photos[index]){void add(index);return;}
      setTab('Fotos');select(index);
     }}/>
     {!preview&&item>0?<View pointerEvents="none" style={styles.cut}/>:null}
    </View>}/>:null}
  </View>
  {multiple?<View style={styles.counter}>
   <Txt color={C.muted}>{t('{current} de {total}',{current:page+1,total})}</Txt>
   {!preview?<Press accessibilityRole="button" style={styles.action} onPress={()=>{
    setProject({...project,pages:total+1});setPage(total);select(undefined);setTab('Fotos');
   }}><Plus color={C.amber} size={17}/><Txt color={C.amber}>{t('Página')}</Txt></Press>:null}
   {!preview&&total>1&&page===total-1&&isEmpty(page)&&(project.format==='Historia'||total>2)?
    <Press onPress={()=>{setProject({...project,pages:total-1});setPage(total-2);}}><Txt>{t('Quitar página')}</Txt></Press>:null}
  </View>:null}
  <View style={styles.footer}>
   {preview?<Button disabled={busy} onPress={()=>void save()}>{pending?t('Reintentar pendientes'):t('Exportar')}</Button>:<>
    {project.design==='Fotomatón'&&tab==='Fotos'&&isEmpty(page)?<Button secondary onPress={()=>setBooth({index:page*4,shots:4})}>{t('Tomar cuatro fotos')}</Button>:null}
    {tab==='Diseño'?<View><Chips items={designs} value={project.design} onChange={design=>{
     const next=changeDesign(project,design);setProject(next);setPage(Math.min(page,pageCount(next)-1));
    }}/></View>:tab==='Marco'?<Segments items={frames} value={frames[Number(project.framed)]} onChange={value=>setProject({...project,framed:value===frames[1]})}/>
    :photo?<View>
     {project.design==='Fotomatón'&&selected!==undefined?<Button secondary onPress={()=>setBooth({index:selected,shots:1})}>{t('Repetir toma')}</Button>:null}
     <Control name={t('Ampliación')} min={100} max={250} resetValue={100} value={Math.round(photo.zoom*100)} onChange={value=>adjust({zoom:value/100})}/>
     <Control name={t('Posición horizontal')} value={Math.round(photo.horizontal*100)} onChange={value=>adjust({horizontal:value/100})}/>
     <Control name={t('Posición vertical')} value={Math.round(photo.vertical*100)} onChange={value=>adjust({vertical:value/100})}/>
     <View style={styles.counter}>
      <Button secondary onPress={()=>void add(selected)}>{t('Reemplazar')}</Button>
      <Button onPress={()=>select(undefined)}>{t('Listo')}</Button>
     </View>
    </View>:<Button icon={Images} disabled={busy||(!multiple&&count>=9)} onPress={()=>void add()}>{t('Agregar fotos')}</Button>}
    <Segments underline items={tabs} value={tab} onChange={value=>{select(undefined);setTab(value);}}/>
   </>}
  </View>
 </View>;
}
const styles=StyleSheet.create({
 stage:{flex:1,justifyContent:'center',overflow:'hidden'},
 cut:{position:'absolute',left:0,top:0,bottom:0,width:1,backgroundColor:C.bg},
 counter:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:18,minHeight:46},
 action:{flexDirection:'row',alignItems:'center',gap:4,minHeight:44},
 footer:{padding:16,gap:10},
});
