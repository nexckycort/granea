import {showDialog} from '../components/ui/dialog';
import {router,useFocusEffect} from 'expo-router';
import {File} from 'expo-file-system';
import {type ComponentRef,useCallback,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,BackHandler,Pressable,ScrollView,StyleSheet,View} from 'react-native';
import {ArrowLeft,Undo2,Redo2,Images,Check} from 'lucide-react-native';
import {Button,Chips,Control,Header,IconButton,Title,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {arrange,changePage,dimensions,onPage,reframe,template,type Board,type Print} from './composition';
import {BoardView} from './board-view';
import {Designs,Frames,Ratios,Templates} from './choices';
import {pickPictures,saveCollage} from './save';
import type {Picture} from './layout';

export function LayoutScreen(){return <Workspace structured/>;}
export function FreeScreen(){return <Workspace structured={false}/>;}
const tools=['Fotos','Marco','Páginas'] as const;
type Tool=typeof tools[number]|'Encuadre'|'Espaciado'|'Diseño';
function Action({label,run}:{label:string;run:()=>void}){
 const t=useTranslation();
 return <Pressable accessibilityRole="button" onPress={run} style={ui.action}><Txt size={13}>{t(label)}</Txt></Pressable>;
}
function Workspace({structured}:{structured:boolean}){
 const t=useTranslation();
 const [board,set]=useState<Board>();
 const [past,undo]=useState<Board[]>([]),[future,redo]=useState<Board[]>([]);
 const [index,select]=useState<number>();
 const [tab,tool]=useState<Tool>(structured?'Diseño':'Fotos');
 const [preview,show]=useState(false),[busy,wait]=useState(false),[swap,exchange]=useState(false);
 const [area,measure]=useState({width:0,height:0});
 const [page,go]=useState(0);
 const list=useRef<ComponentRef<typeof ScrollView>>(null);
 const sliding=useRef({key:"",time:0});
 const files=useRef(new Set<string>());
 useEffect(()=>{
  const temp=files.current;
  return ()=>{for(const uri of temp){try{new File(uri).delete();}catch{}}};
 },[]);
 const [w,h]=dimensions[board?.ratio??'4:5'];
 const pages=board?.pages??1;
 const width=Math.floor(Math.min(area.width*(pages>1?.86:.94),area.height*w/h));
 const current=index===undefined?undefined:board?.items[index];
 function reset(){
  select(undefined);exchange(false);tool(structured?'Diseño':'Fotos');
 }
 function commit(next:Board,remember=true,slider=""){
  if(slider&&sliding.current.key===slider&&Date.now()-sliding.current.time<500)remember=false;
  sliding.current={key:slider,time:Date.now()};
  if(board&&remember)undo(old=>[...old.slice(-49),board]);
  redo([]);set(next);
 }
 function travel(back:boolean){
  sliding.current.key="";
  const stack=back?past:future,next=stack.at(-1);
  if(!next||!board)return;
  (back?undo:redo)(stack.slice(0,-1));
  (back?redo:undo)(old=>[...old,board]);
  set(next);go(Math.min(page,next.pages-1));reset();
 }
 function patch(item:Print,remember=true,slider=""){
  if(board)commit({...board,items:board.items.map((p,i)=>i===index?item:p)},remember,slider);
 }
 const back=useCallback(()=>{
  if(busy)return;
  if(preview){show(false);return;}
  if(!board){router.back();return;}
  if(index!==undefined){select(undefined);exchange(false);tool(structured?'Diseño':'Fotos');return;}
  function leave(){set(undefined);undo([]);redo([]);go(0);tool(structured?'Diseño':'Fotos');}
  if(board.items.some(i=>i.photo))showDialog(t(structured?'¿Descartar el diseño?':'¿Descartar el collage?'),t('Las fotos originales se conservarán.'),[
   {text:t('Cancelar'),style:'cancel'},{text:t('Descartar'),style:'destructive',onPress:leave},
  ]);else leave();
 },[board,busy,index,preview,structured,t]);
 useFocusEffect(useCallback(()=>{
  const listener=BackHandler.addEventListener('hardwareBackPress',()=>{back();return true;});
  return ()=>listener.remove();
 },[back]));
 function fail(error:unknown){showDialog(t('No se pudo crear el collage.'),t(error instanceof Error?error.message:String(error)));}
 async function pick(target?:number){
  if(busy)return;
  wait(true);
  try{
   const photos=await pickPictures(target===undefined?0:1,uri=>files.current.add(uri));
   if(!photos.length)return;
   if(!board){
    if(photos.length<2){showDialog(t('Selecciona al menos dos fotos.'));return;}
    const items=photos.map(photo=>({...template(0,'4:5')[0],photo,frame:0}));
    set(arrange({items,ratio:'4:5',design:0,pages:1,gap:0,margin:0}));return;
   }
   const items=[...board.items];
   if(target!==undefined){items[target]={...items[target],photo:photos[0]};select(target);}
   else for(const photo of photos){
    const empty=items.findIndex(p=>!p.photo&&Math.floor((p.x+p.width/2)/w)===page);
    if(empty>=0){items[empty]={...items[empty],photo};select(empty);}
    else{
     const delta=(items.length%5)*38;
     items.push({x:page*w+155+delta,y:h*.22+delta,width:600,height:680,angle:0,frame:1,photo});
     select(items.length-1);
    }
   }
   commit({...board,items});tool('Fotos');
  }catch(error){fail(error);}finally{wait(false);}
 }
 async function save(){
  if(!board||busy)return;
  for(let i=0;i<board.pages;i++){
   if(!board.items.some(item=>item.photo&&onPage(item,board.ratio,i))){
    show(false);jump(i);showDialog(t('Agrega una foto en cada página.'));return;
   }
  }
  wait(true);
  try{await saveCollage(board,()=>{});showDialog(t('Exportación completada'));show(false);}
  catch(error){fail(error);}finally{wait(false);}
 }
 if(!board)return structured?<View style={s.screen}><Header title="Layout" back={back}/>
  <View style={ui.intro}><Images size={54} color={C.amber}/><Title>{t('Seleccionar fotos')}</Title>
   <Txt color={C.muted}>{t('Selecciona al menos dos fotos.')}</Txt>
   <Button disabled={busy} onPress={()=>void pick()}>{t('Desde el dispositivo')}</Button>{busy&&<ActivityIndicator/>}
  </View></View>:<Templates begin={set}/>;
 const project=board;
 function choose(i:number){
  if(swap&&current&&index!==undefined){
   const items=[...project.items];
   items[index]={...current,photo:items[i].photo};items[i]={...items[i],photo:current.photo};
   commit({...project,items});reset();return;
  }
  if(!project.items[i].photo&&tab!=='Marco'){void pick(i);return;}
  select(i);tool(structured?'Encuadre':'Fotos');
 }
 function crop(delta:Partial<Picture>){
  if(current?.photo)patch({...current,photo:{...current.photo,...delta}},true,String(index)+Object.keys(delta)[0]);
 }
 function jump(i:number){
  go(i);requestAnimationFrame(()=>list.current?.scrollTo({x:i*width,animated:true}));
 }
 function pagesAction(action:Parameters<typeof changePage>[2]){
  const next=changePage(project,page,action);
  commit(next);select(undefined);
  jump(Math.max(0,Math.min(next.pages-1,page+(action==='left'?-1:action==='remove'?0:1))));
 }
 function layer(action:'copy'|'delete'|'front'|'back'){
  if(!current||index===undefined)return;
  const items=[...project.items];
  if(action!=='copy')items.splice(index,1);
  if(action==='delete')reset();
  else if(action==='back'){items.unshift(current);select(0);}
  else{items.push(action==='copy'?{...current,x:current.x+30,y:current.y+30}:current);select(items.length-1);}
  commit({...project,items});
 }
 const enabled=board.items.some(p=>p.photo)&&!busy;
 const photo=current?.photo;
 return <View style={s.screen}>
  <View style={ui.header}>
   <IconButton icon={ArrowLeft} label={t('Volver')} onPress={back}/>
   {!preview&&<><IconButton icon={Undo2} label={t('Deshacer')} disabled={!past.length||busy} onPress={()=>travel(true)}/>
   <IconButton icon={Redo2} label={t('Rehacer')} disabled={!future.length||busy} onPress={()=>travel(false)}/></>}
   <View style={{flex:1}}/>
   <Pressable accessibilityRole="button" disabled={!enabled} onPress={()=>{if(preview)void save();else{reset();show(true);}}} style={ui.export}>
    <Title size={23} color={enabled?C.amber:C.muted}>{t('Exportar')} ↗</Title>
   </Pressable>
  </View>
  <View style={ui.stage} onLayout={e=>measure(e.nativeEvent.layout)}>
   {width>0&&<ScrollView horizontal ref={list} key={width} contentOffset={{x:page*width,y:0}}
    scrollEnabled={pages>1&&index===undefined} snapToInterval={width} decelerationRate="fast" showsHorizontalScrollIndicator={false}
    onScrollEndDrag={e=>go(Math.max(0,Math.min(pages-1,Math.round(e.nativeEvent.contentOffset.x/width))))}
    onMomentumScrollEnd={e=>go(Math.max(0,Math.min(pages-1,Math.round(e.nativeEvent.contentOffset.x/width))))}
    contentContainerStyle={{alignItems:'center',paddingHorizontal:(area.width-width)/2}}>
    <BoardView board={board} width={width} selected={index} choose={preview?undefined:choose}
     move={structured?undefined:(item,first)=>patch({...item,x:Math.max(-item.width/2,Math.min(w*pages-item.width/2,item.x)),y:Math.max(-item.height/2,Math.min(h-item.height/2,item.y))},first)}/>
   </ScrollView>}
  </View>
  <View style={ui.info}>
   {pages>1&&<Action label={'‹'} run={()=>jump(Math.max(0,page-1))}/>}
   <Txt size={12} color={C.muted}>{w} × {h} px · JPG {pages>1?t('{current} de {total}',{current:page+1,total:pages}):''}</Txt>
   {pages>1&&<Action label={'›'} run={()=>jump(Math.min(pages-1,page+1))}/>}
  </View>
  {preview?<View style={ui.panel}><Button disabled={busy} onPress={()=>void save()}>{t('Guardar en el dispositivo')}</Button></View>:
  <View style={ui.panel}>
   {tab==='Encuadre'&&photo?<View>
    <Control name={t('Ampliación')} min={100} max={300} value={photo.zoom*100} onChange={v=>crop({zoom:v/100})}/>
    <Control name={t('Posición horizontal')} value={photo.horizontal*100} onChange={v=>crop({horizontal:v/100})}/>
    <Control name={t('Posición vertical')} value={photo.vertical*100} onChange={v=>crop({vertical:v/100})}/>
   </View>:structured?tab==='Espaciado'?<>
    <Control name={t('Separación')} value={board.gap} min={0} max={80} onChange={gap=>commit(arrange({...board,gap}),true,"gap")}/>
    <Control name={t('Margen exterior')} value={board.margin} min={0} max={160} onChange={margin=>commit(arrange({...board,margin}),true,"margin")}/>
   </>:<>
    <Ratios value={board.ratio} pick={ratio=>commit(arrange({...board,ratio}))}/>
    <Designs board={board} pick={design=>commit(arrange({...board,design}))}/>
   </>:tab==='Páginas'?<ScrollView horizontal contentContainerStyle={ui.row}>
    <Action label={'+ Agregar página'} run={()=>pagesAction('add')}/><Action label={'Duplicar'} run={()=>pagesAction('copy')}/>
    {page>0&&<Action label={'Mover a la izquierda'} run={()=>pagesAction('left')}/>}
    {page<pages-1&&<Action label={'Mover a la derecha'} run={()=>pagesAction('right')}/>}
    {pages>1&&<Action label={'Eliminar'} run={()=>pagesAction('remove')}/>}
   </ScrollView>:!current?<Button secondary onPress={()=>void pick()}>{t('Agregar fotos')}</Button>:null}
   {current&&index!==undefined?<View style={ui.row}>
    <ScrollView horizontal contentContainerStyle={ui.row}>
     {structured?<Action label={swap?'Selecciona otra foto':'Intercambiar'} run={()=>exchange(!swap)}/>:<>
      <Action label={'Marco'} run={()=>tool('Marco')}/>{photo&&<Action label={'Encuadre'} run={()=>tool('Encuadre')}/>}
      <Action label={'Duplicar'} run={()=>layer('copy')}/><Action label={'Al frente'} run={()=>layer('front')}/><Action label={'Al fondo'} run={()=>layer('back')}/>
      <Action label={'Eliminar'} run={()=>layer('delete')}/>
     </>}
     <Action label={'Reemplazar'} run={()=>void pick(index)}/>
    </ScrollView>
    <IconButton icon={Check} label={t('Listo')} onPress={reset}/>
   </View>:structured?<Chips items={['Diseño','Espaciado'] as const} value={tab==='Espaciado'?tab:'Diseño'} onChange={tool}/>:<Chips items={tools} value={tab==='Páginas'?tab:'Fotos'} onChange={v=>{
    if(v==='Marco'){
     const i=board.items.findIndex(item=>Math.floor((item.x+item.width/2)/w)===page);
     if(i<0){void pick();return;}
     select(i);
    }
    tool(v);
   }}/>}
   {tab==='Marco'&&current&&<Frames selected={current.frame} close={()=>{if(!current.photo)reset();else tool('Fotos');}} pick={frame=>{patch(reframe(current,frame));if(!current.photo)reset();else tool('Fotos');}}/>}
  </View>}
  {busy&&<View style={ui.busy}><ActivityIndicator color={C.amber}/></View>}
 </View>;
}
const ui=StyleSheet.create({
 intro:{flex:1,alignItems:'center',justifyContent:'center',gap:22},
 stage:{flex:1,overflow:'hidden'},header:{flexDirection:'row',alignItems:'center',paddingHorizontal:8},
 panel:{paddingHorizontal:16,paddingBottom:14,paddingTop:10,borderTopWidth:1,borderColor:C.line,gap:5},
 row:{flexDirection:'row',alignItems:'center',gap:6},info:{flexDirection:'row',justifyContent:'center',alignItems:'center',minHeight:38,gap:10},
 action:{minHeight:43,justifyContent:'center',borderRadius:12,paddingHorizontal:13,backgroundColor:C.raised},
 export:{padding:12},busy:{position:"absolute",inset:0,backgroundColor:'#0009',justifyContent:'center'},
});
