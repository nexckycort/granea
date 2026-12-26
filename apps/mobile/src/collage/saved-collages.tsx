import {useFocusEffect} from 'expo-router';
import {Copy,Trash2} from 'lucide-react-native';
import {memo,useCallback,type ReactNode,useRef,useState} from 'react';
import {FlatList,Image,StyleSheet,View,useWindowDimensions} from 'react-native';
import {showDialog} from '../components/ui/dialog';
import {Press} from '../components/ui/press';
import {IconButton,Txt} from '../components/ui/ui';
import {uid} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {useLatest} from '../lib/use-latest';
import {C} from '../theme/theme';
import {dimensions} from './composition';
import type {CollageKind} from './project-codec';
import {listCollages,removeCollage,saveCover,writeCollage,type SavedCollage} from './project-files';
import {renderCover} from './save';

const cardWidth=112,coverHeight=150;
type Actions={reuse:(entry:SavedCollage)=>void;open:(entry:SavedCollage)=>void;copy:(entry:SavedCollage)=>void;remove:(entry:SavedCollage)=>void};
const Card=memo(function Card({entry,disabled,open,copy,remove,reuse}:Actions&{entry:SavedCollage;disabled:boolean}){
 const t=useTranslation();
 const {name,updated,board,cover}=entry.project;
 const [w,h]=dimensions[board.ratio],scale=Math.min(cardWidth/w,coverHeight/h);
 const date=new Date(updated).toLocaleDateString();
 const pages=t(board.pages===1?'{count} página':'{count} páginas',{count:board.pages});
 return <View style={styles.card}>
  <Press accessibilityRole="button" accessibilityLabel={t('Abrir proyecto')+' · '+name} accessibilityHint={date+' · '+pages} disabled={disabled} onPress={()=>open(entry)} style={styles.open}>
   <View style={styles.stage}>
    <View style={[styles.cover,{width:w*scale,height:h*scale}]}>{cover&&<Image source={{uri:cover}} style={StyleSheet.absoluteFill}/>}</View>
   </View>
   <Txt size={13} lines={1}>{name}</Txt>
   <Txt size={11} color={C.muted} lines={2}>{date} · {pages}</Txt>
  </Press>
  <Press accessibilityRole="button" disabled={disabled} onPress={()=>reuse(entry)} style={{minHeight:44,justifyContent:'center'}}>
   <Txt size={13} color={C.amber}>{t('Usar diseño')} ↗</Txt>
  </Press>
  <View style={styles.actions}>
   <IconButton icon={Copy} size={18} disabled={disabled} label={t('Duplicar proyecto')+' · '+name} onPress={()=>copy(entry)}/>
   <IconButton icon={Trash2} size={18} color={C.danger} disabled={disabled} label={t('Eliminar proyecto')+' · '+name} onPress={()=>remove(entry)}/>
  </View>
 </View>;
});

/** Show recent projects as a grid, or as a horizontal shelf inside the photo picker. */
export function SavedCollages({kind,disabled=false,open,reuse,empty}:{empty?:ReactNode;reuse:Actions['reuse'];kind?:CollageKind;disabled?:boolean;open:(entry:SavedCollage)=>void}){
 const t=useTranslation();
 const translate=useLatest(t);
 const columns=Math.max(1,Math.floor((useWindowDimensions().width-20)/(cardWidth+12)));
 const [list,setList]=useState<Awaited<ReturnType<typeof listCollages>>>();
 const [busy,wait]=useState(false);
 const working=useRef(false);
 useFocusEffect(useCallback(()=>{
  let active=true;
  // A saved project has no cover until someone looks at the list, so editing never waits for one.
  async function load(){
   const result=await listCollages(kind);
   if(!active)return;
   setList(result);
   for(const entry of result.entries){
    if(entry.project.cover)continue;
    try{
     // Covers decode photos, so they are drawn one after another.
     // oxlint-disable-next-line no-await-in-loop
     const updated=await saveCover(entry,await renderCover(entry.project.board));
     if(!active)return;
     if(updated)setList(old=>old&&{...old,entries:old.entries.map(item=>item.id===updated.id?updated:item)});
    }catch{if(!active)return;}
   }
  }
  load().catch(()=>{if(active)showDialog(translate.current('No se pudieron leer los proyectos.'));});
  return ()=>{active=false;};
 },[kind,translate]));
 async function change(action:()=>Promise<void>){
  if(working.current)return;
  working.current=true;
  wait(true);
  try{await action();}
  catch{showDialog(t('No se pudo guardar el cambio.'));}
  finally{working.current=false;wait(false);}
 }
 // The copy shares the photo files, which stay until the last project that uses them is deleted.
 const copy=({project}:SavedCollage)=>void change(async()=>{
  const entry={id:uid(),project:{...project,name:project.name.slice(0,70)+' · '+t('Copia'),updated:Date.now()}};
  await writeCollage(entry);
  setList(old=>old&&{...old,entries:[entry,...old.entries]});
 });
 const remove=({id,project}:SavedCollage)=>showDialog(t('¿Eliminar proyecto?'),project.name+'\n'+t('Las fotos seguirán en el carrete.'),[
  {text:t('Cancelar'),style:'cancel'},
  {text:t('Eliminar'),style:'destructive',onPress:()=>void change(async()=>{
   await removeCollage(id);
   setList(old=>old&&{...old,entries:old.entries.filter(entry=>entry.id!==id)});
  })},
 ]);
 const actions=useLatest({open,copy,remove,reuse});
 const [stable]=useState<Actions>(()=>({
  reuse:entry=>actions.current.reuse(entry),open:entry=>actions.current.open(entry),copy:entry=>actions.current.copy(entry),remove:entry=>actions.current.remove(entry),
 }));
 if(!list)return null;
 if(!list.entries.length&&!list.unreadable)return empty?<View style={styles.empty}>{empty}</View>:null;
 if(empty)return <FlatList key={columns} numColumns={columns} data={list.entries} keyExtractor={entry=>entry.id}
  contentContainerStyle={styles.grid} columnWrapperStyle={columns>1?styles.columns:undefined}
  ListHeaderComponent={list.unreadable>0?<Txt size={13} color={C.danger}>{t('Hay proyectos que no se pudieron leer. Se conservaron sus archivos.')}</Txt>:undefined}
  initialNumToRender={6} windowSize={3} renderItem={({item})=><Card entry={item} disabled={disabled||busy} {...stable}/>}/>;
 return <View style={styles.section}>
  <Txt color={C.muted}>{t('Proyectos')}</Txt>
  {list.unreadable>0&&<Txt size={13} color={C.danger}>{t('Hay proyectos que no se pudieron leer. Se conservaron sus archivos.')}</Txt>}
  <FlatList horizontal showsHorizontalScrollIndicator={false} data={list.entries} keyExtractor={entry=>entry.id} contentContainerStyle={styles.row}
   initialNumToRender={4} windowSize={3} renderItem={({item})=><Card entry={item} disabled={disabled||busy} {...stable}/>}/>
 </View>;
}
const styles=StyleSheet.create({
 grid:{padding:16,gap:16},
 columns:{gap:12,justifyContent:'space-evenly'},
 empty:{padding:24,alignItems:'center'},
 section:{gap:8,alignSelf:'stretch'},
 row:{gap:12},
 card:{width:cardWidth},
 open:{gap:4},
 stage:{height:coverHeight,alignItems:'center',justifyContent:'center'},
 cover:{backgroundColor:C.raised,borderRadius:4,overflow:'hidden'},
 actions:{flexDirection:'row',justifyContent:'space-between'},
});
