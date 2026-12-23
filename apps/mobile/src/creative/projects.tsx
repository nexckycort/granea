import {useEffect,useMemo,useRef,useState} from 'react';
import { FlatList, TextInput, View } from 'react-native';
import {Press} from '../components/ui/press';
import { showDialog } from '../components/ui/dialog';
import {Copy,Trash2} from 'lucide-react-native';
import {Button,IconButton,Sheet,Txt,s} from '../components/ui/ui';
import {uid,type Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import type {Project} from './layout';
import {draft,restoreDraft} from './project-codec';
import {listProjects,removeProject,writeProject,type Entry} from './project-files';

type Props={
 project:Project;photos:Photo[];active?:Entry;close:()=>void;
 opened:(entry:Entry,project:Project)=>void;deleted:()=>void;
};
export function Projects({project,photos,active,close,opened,deleted}:Props){
 const t=useTranslation();
 const [name,rename]=useState(active?.data.name??project.photo.name.slice(0,64));
 const [list,setList]=useState<Awaited<ReturnType<typeof listProjects>>>();
 const [busy,setBusy]=useState(false);
 const writing=useRef(false);
 const index=useMemo(()=>new Map(photos.map(photo=>[photo.id,photo])),[photos]);
 useEffect(()=>{
  let alive=true;
  void listProjects().then(items=>{if(alive)setList(items);},()=>{if(alive)showDialog(t('No se pudieron leer los proyectos.'));});
  return ()=>{alive=false;};
 },[t]);
 async function change(action:()=>Promise<void>){
  if(writing.current)return;
  writing.current=true;
  setBusy(true);
  try{await action();}
  catch{showDialog(t('No se pudo guardar el cambio.'));}
  finally{writing.current=false;setBusy(false);}
 }
 function store(){
  const entry={id:active?.id??uid(),data:draft(project,name)};
  void change(async()=>{await writeProject(entry);opened(entry,project);});
 }
 function duplicate(item:Entry){
  const copy={id:uid(),data:{...item.data,name:item.data.name.slice(0,54)+' · '+t('Copia'),updated:Date.now()}};
  void change(async()=>{
   await writeProject(copy);
   setList(prev=>prev&&{...prev,entries:[copy,...prev.entries]});
  });
 }
 function remove(item:Entry){
  showDialog(t('¿Eliminar proyecto?'),item.data.name+'\n'+t('Las fotos seguirán en el carrete.'),[
   {text:t('Cancelar'),style:'cancel'},
   {text:t('Eliminar'),style:'destructive',onPress:()=>void change(async()=>{
    removeProject(item.id);
    setList(prev=>prev&&{...prev,entries:prev.entries.filter(row=>row.id!==item.id)});
    if(item.id===active?.id)deleted();
   })},
  ]);
 }
 return <Sheet visible title={t('Proyectos')} onClose={()=>{if(!writing.current)close();}}>
  <FlatList keyboardShouldPersistTaps="handled" data={list?.entries??[]} keyExtractor={item=>item.id}
   ListHeaderComponent={<View style={{gap:10,paddingBottom:14}}>
    <TextInput cursorColor={C.amber} selectionColor={C.amber} style={s.textInput} accessibilityLabel={t('Nombre del proyecto')} maxLength={64} value={name} onChangeText={rename}/>
    <Button disabled={!list||busy||!name.trim()} onPress={store}>{t(active?'Actualizar proyecto':'Guardar proyecto')}</Button>
    <Txt size={13} color={C.muted}>{t('Las capas usan las fotos actuales del carrete. Guarda antes de abrir otro proyecto.')}</Txt>
    {!!list?.unreadable&&<Txt color={C.danger}>{t('Hay proyectos que no se pudieron leer. Se conservaron sus archivos.')}</Txt>}
   </View>}
   renderItem={({item})=>{
    const restored=restoreDraft(item.data,index);
    return <View style={{flexDirection:'row',alignItems:'center',borderTopWidth:1,borderColor:C.line}}>
     <Press accessibilityRole="button" accessibilityLabel={item.data.name} style={{flex:1,paddingVertical:12,gap:4}}
      disabled={busy||!restored} onPress={()=>{if(restored)showDialog(t('¿Abrir proyecto?'),t('Se perderán los cambios sin guardar.'),[
       {text:t('Cancelar'),style:'cancel'},{text:t('Abrir proyecto'),onPress:()=>opened(item,restored)},
      ]);}}>
      <Txt color={active?.id===item.id?C.amber:C.ink}>{item.data.name}</Txt>
      <Txt size={12} color={restored?C.muted:C.danger}>{restored?new Date(item.data.updated).toLocaleString():t('Faltan fotos del carrete. No se puede abrir.')}</Txt>
     </Press>
     <IconButton icon={Copy} disabled={busy||!restored} label={t('Duplicar proyecto')+' · '+item.data.name} onPress={()=>duplicate(item)}/>
     <IconButton icon={Trash2} color={C.danger} disabled={busy} label={t('Eliminar proyecto')+' · '+item.data.name} onPress={()=>remove(item)}/>
    </View>;
   }}/>
 </Sheet>;
}
