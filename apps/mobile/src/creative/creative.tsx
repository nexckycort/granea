import {useState} from 'react';
import { FlatList, Image, KeyboardAvoidingView, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import {Press} from '../components/ui/press';
import { showDialog, Modal } from '../components/ui/dialog';
import {showToast} from '../components/ui/toast';
import {haptic} from '../components/ui/haptics';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Button,Chips,Control,Header,IconButton,Txt,s} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import {fonts} from '../stamp/photo-stamp';
import {C} from '../theme/theme';
import {useTranslation} from '../i18n/language-provider';
import {effects,formats,type Layer,type Project} from './layout';
import {Preview} from './preview';
import {flatten} from './flatten';

import {FolderOpen} from 'lucide-react-native';
import {Projects} from './projects';
import type {Entry} from './project-files';
import {reportError} from '../lib/report-error';

type Props={photo:Photo;photos:Photo[];close:()=>void;save:(uri:string)=>Promise<void>};
const colors={'Marfil':C.paper,'Carbón':C.black,'Blanco':'#ffffff','Ámbar':C.amber,'Rosa':'#F59AB9','Azul':'#5884B5'};
const palette=Object.keys(colors) as (keyof typeof colors)[];
function Palette({value,change}:{value:string;change:(color:string)=>void}){
 return <Chips items={palette} value={palette.find(name=>colors[name]===value)??'Marfil'} onChange={name=>change(colors[name])}/>;
}
const tools=['Lienzo','Díptico','Texto','Pegatina'] as const;

export function Creative({photo,photos,close,save}:Props){
 const t=useTranslation();
 const {width,height}=useWindowDimensions();
 const [project,set]=useState<Project>({photo,format:'Automático',paper:C.paper,horizontal:5,vertical:5,layers:[]});
 const [tool,setTool]=useState<typeof tools[number]>('Lienzo');
 const [current,select]=useState(-1);
 const [busy,setBusy]=useState(false);
 const [showProjects,show]=useState(false);
 const [active,setActive]=useState<Entry>();
 const {layers}=project;
 const layer=layers[current];
 const update=(patch:Partial<Project>)=>set(previous=>({...previous,...patch}));
 const replace=(next:Layer)=>update({layers:layers.map((item,i)=>i===current?next:item)});
 const add=(next:Layer)=>{
  if(layers.length>=6){haptic('warn');showToast(t('Puedes añadir hasta seis capas.'));return;}
  select(layers.length);
  update({layers:[...layers,next]});
 };
 const names=layers.map((item,i)=>(i+1)+' · '+(item.kind==='text'?t('Texto'):t('Pegatina')));
 async function create(){
  if(busy)return;
  setBusy(true);
  try{await flatten(project,save);close();}
  catch(error){reportError('creative-save',error);setBusy(false);showDialog(t('No se pudo guardar la copia.'));}
 }
 return <Modal visible animationType="slide" onRequestClose={()=>{if(!busy)close();}}>
  <SafeAreaView style={s.screen}>
   <Header title={t('Estudio creativo')} back={busy?undefined:close}
    right={<IconButton icon={FolderOpen} label={t('Proyectos')} disabled={busy} onPress={()=>show(true)}/>}/>
   {showProjects&&<Projects project={project} active={active} photos={photos} close={()=>show(false)} deleted={()=>setActive(undefined)}
    opened={(entry,next)=>{setActive(entry);set(next);select(-1);setTool('Lienzo');show(false);}}/>}
   <KeyboardAvoidingView style={{flex:1}} behavior="padding">
    <ScrollView contentContainerStyle={{paddingHorizontal:15,gap:8,paddingBottom:26}} keyboardShouldPersistTaps="handled" pointerEvents={busy?'none':'auto'}>
     <Preview project={project} w={width-30} h={height*.39}/>
     <Chips items={tools} value={tool} onChange={value=>{setTool(value);select(-1);}}/>
     {tool==='Lienzo'&&<>
      <Chips items={formats} value={project.format} onChange={format=>update({format})}/>
      <Palette value={project.paper} change={paper=>update({paper})}/>
      <Control name={t('Margen lateral')} min={0} max={35} value={project.horizontal} onChange={horizontal=>update({horizontal})}/>
      <Control name={t('Margen vertical')} min={0} max={35} value={project.vertical} onChange={vertical=>update({vertical})}/>
     </>}
     {tool==='Texto'&&<Button secondary onPress={()=>add({kind:'text',text:t('Texto'),font:'Serif',effect:'Sombra',ink:C.paper,size:12,x:50,y:50,rotation:0})}>{t('Añadir texto')}</Button>}
     {(tool==='Pegatina'||tool==='Díptico')&&<>
      <Txt size={13} color={C.muted}>{tool==='Díptico'?t('Elige la segunda foto'):t('Elige una foto para añadirla como capa')}</Txt>
      <FlatList horizontal data={photos} initialNumToRender={6} windowSize={3} keyExtractor={item=>item.id} renderItem={({item})=>
       <Press accessibilityRole="button" accessibilityLabel={item.name} onPress={()=>tool==='Díptico'?update({pair:item}):add({kind:'sticker',photo:item,x:50,y:50,size:35,rotation:0,round:true})}>
        <Image source={{uri:item.thumb??item.preview}} style={{width:66,height:66,borderRadius:8,marginRight:8}}/>
       </Press>}/>
      {tool==='Díptico'&&project.pair&&<Button secondary onPress={()=>update({pair:undefined})}>{t('Quitar segunda foto')}</Button>}
     </>}
     {layers.length>0&&<Chips items={names} value={names[current]??''} onChange={name=>{const i=names.indexOf(name);select(i);setTool(layers[i].kind==='text'?'Texto':'Pegatina');}}/>}
     {layer&&<>
      {layer.kind==='text'?<>
       <TextInput cursorColor={C.amber} selectionColor={C.amber} style={s.textInput} accessibilityLabel={t('Texto')} maxLength={96} value={layer.text} onChangeText={text=>replace({...layer,text})}/>
       <Chips items={fonts} value={layer.font} onChange={font=>replace({...layer,font})}/>
       <Chips items={effects} value={layer.effect} onChange={effect=>replace({...layer,effect})}/>
       <Palette value={layer.ink} change={ink=>replace({...layer,ink})}/>
      </>:<Button secondary onPress={()=>replace({...layer,round:!layer.round})}>{t(layer.round?'Mostrar foto completa':'Recorte circular')}</Button>}
      <Control name={t('Tamaño')} min={2} max={layer.kind==='text'?36:100} value={layer.size} onChange={size=>replace({...layer,size})}/>
      <Control name={t('Posición horizontal')} min={0} resetValue={50} value={layer.x} onChange={x=>replace({...layer,x})}/>
      <Control name={t('Posición vertical')} min={0} resetValue={50} value={layer.y} onChange={y=>replace({...layer,y})}/>
      <Control name={t('Ángulo')} min={-180} max={180} value={layer.rotation} onChange={rotation=>replace({...layer,rotation})}/>
      {current<layers.length-1&&<Button secondary onPress={()=>{
       update({layers:[...layers.filter((_,i)=>i!==current),layer]});select(layers.length-1);
      }}>{t('Traer al frente')}</Button>}
      <Button secondary onPress={()=>{update({layers:layers.filter((_,i)=>i!==current)});select(-1);}}>{t('Eliminar capa')}</Button>
     </>}
    </ScrollView>
    <View style={{padding:12}}>
     <Button disabled={busy} onPress={()=>void create()}>{t(busy?'Guardando…':'Guardar copia · 2048 px máx.')}</Button>
    </View>
   </KeyboardAvoidingView>
  </SafeAreaView>
 </Modal>;
}
