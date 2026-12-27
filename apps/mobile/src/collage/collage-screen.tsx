import {PermissionError} from '../lib/permission-error';
import {failureActions} from '../lib/permissions';
import type {BoothPlan} from './sequence';
import {Booth} from './booth';
import {router,useFocusEffect} from 'expo-router';
import {Eye,Images} from 'lucide-react-native';
import {useCallback,useEffect,useRef,useState} from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, View } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import {showToast} from '../components/ui/toast';
import {haptic} from '../components/ui/haptics';
import {File} from 'expo-file-system';
import {Button,Chips,Control,Header,IconButton,Segments,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {changeDesign,designs,frames,insert,pageHeight,start,type Picture,type Project} from './layout';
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
 const [area,setArea]=useState({width:0,height:0});
 const files=useRef(new Set<string>());
 const height=pageHeight(project.format);
 const width=Math.floor(Math.min(area.width*.93,area.height*1080/height));
 const photo=selected===undefined?null:project.photos[selected];
 const count=project.photos.filter(Boolean).length;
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
 async function add(index?:number){
  if(busy)return;
  setJob('adding');
  try{
   const items=await pickPictures(index!==undefined?1:9-count,uri=>files.current.add(uri));
   if(!items.length)return;
   setProject(insert(project,items,index));
   select(undefined);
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
  select(undefined);
  if(!count){haptic('warn');showToast(t('Agrega una foto en cada página.'));return;}
  setPreview(true);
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
   {width>0?<Paper key={width+'-'+String(preview)} page={0} project={project} width={width} selected={selected} onFrame={preview?undefined:adjust} onSlot={preview?undefined:index=>{
    if(!project.photos[index]){void add(index);return;}
    setTab('Fotos');select(index);
   }}/>:null}
  </View>
  <View style={styles.footer}>
   {preview?<Button disabled={busy} onPress={()=>void save()}>{pending?t('Reintentar pendientes'):t('Exportar')}</Button>:<>
    {project.design==='Fotomatón'&&tab==='Fotos'&&!count?<Button secondary onPress={()=>setBooth({index:0,shots:4})}>{t('Tomar cuatro fotos')}</Button>:null}
    {tab==='Diseño'?<View><Chips items={designs} value={project.design} onChange={design=>{
     setProject(changeDesign(project,design));select(undefined);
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
    </View>:<Button icon={Images} disabled={busy||count>=9} onPress={()=>void add()}>{t('Agregar fotos')}</Button>}
    <Segments underline items={tabs} value={tab} onChange={value=>{select(undefined);setTab(value);}}/>
   </>}
  </View>
 </View>;
}
const styles=StyleSheet.create({
 stage:{flex:1,justifyContent:'center',alignItems:'center',overflow:'hidden'},
 counter:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:18,minHeight:46},
 footer:{padding:16,gap:10},
});
