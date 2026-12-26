import {Booth} from './booth';
import {start,type Picture} from './layout';
import {ui} from './workspace-style';
import {PhotoEditor} from './photo-editor';
import {usePhotoPicker} from './photo-picker';
import {routedPhotos} from './photo-source';
import {useCatalog} from '../library/catalog-provider';
import type {Photo} from '../editor/model';
import {BackgroundSheet} from './background';
import {showDialog} from '../components/ui/dialog';
import {showToast} from '../components/ui/toast';
import {haptic} from '../components/ui/haptics';
import {router,useFocusEffect,useLocalSearchParams} from 'expo-router';
import {File} from 'expo-file-system';
import {type ComponentRef,useCallback,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,BackHandler,ScrollView,View} from 'react-native';
import {Press} from '../components/ui/press';
import {ArrowLeft,Undo2,Redo2,Check,Copy,Trash2,Ellipsis} from 'lucide-react-native';
import {Button,Chips,Control,IconButton,Segments,Title,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {routedBoard,type TemplateRoute} from './template-route';
import {positionPrint,backdrop,paintBackground,changePage,dimensions,onPage,reframe,templates,type Board,type Print} from './composition';
import {BoardView} from './board-view';
import {Designs,Frames} from './choices';
import {adoptPicture,withoutMissing,type SavedCollage} from './project-files';
import {hasContent} from './project-codec';
import {allowedScales,defaultScale,fitScale,type Scale} from './resolution';
import {preparePicture,saveCollage} from './save';
import {Caption,PageMenu,Action} from './workspace-controls';
import {Tray} from './tray';
import {resize,fill,gridBoard,localItems,redesign,addPhotos,space,placeSpare} from './designs';

import {TemplatesScreen} from './templates-screen';
import {useCollageProject} from './use-collage-project';

import {reportError} from '../lib/report-error';

export function LayoutScreen(){return <Workspace/>;}
export function FreeScreen(){return <Workspace/>;}
const tools=['Fotos','Marco','Fondo'] as const;
type Tool=typeof tools[number]|'Posición'|'Encuadre'|'Espaciado'|'Diseño';
function Workspace(){
 const [selection,collect]=useState<Picture[]>([]);
 const [camera,shoot]=useState(false);
 const [writing,write]=useState(false);
 const [browse,explore]=useState(false);
 const t=useTranslation();
 const params=useLocalSearchParams<TemplateRoute>();
 const {ids}=params;
 const [board,set]=useState(()=>routedBoard(params));
 const [past,undo]=useState<Board[]>([]),[future,redo]=useState<Board[]>([]);
 const [index,select]=useState<number>();
 const [tab,tool]=useState<Tool>('Fotos');
 const [preview,show]=useState(false),[busy,wait]=useState(false),[swap,exchange]=useState(false);
 const pan=useRef(0);
 const [manage,menu]=useState(false);
 const [area,measure]=useState({width:0,height:0});
 const [page,go]=useState(0);
 const grid=board?.layouts?.[page];
 const structured=!!grid;
 const list=useRef<ComponentRef<typeof ScrollView>>(null);
 const sliding=useRef({key:"",time:0});
 const files=useRef(new Set<string>());
 const track=(uri:string)=>{files.current.add(uri);};
 const picker=usePhotoPicker(track);
 const resume=useRef<{board:Board;requested:Scale;saved:number;scale:Scale}>(undefined);
 const [resolution,setScale]=useState<Scale>(defaultScale);
 const scale=fitScale(board?.ratio??'3:4',resolution);
 const project=useCollageProject('free');
 const {change,close,discard}=project;
 useEffect(()=>{if(board)change({board,scale:resolution});},[board,resolution,change]);
 const [editing,edit]=useState(false);
 const {db}=useCatalog();

 const started=useRef(false);
 useEffect(()=>{
  if(started.current)return;
  if(board){started.current=true;project.start(board.layouts?'Cuadrículas':templates[board.design]);return;}
  if(!ids){started.current=true;return;}
  started.current=true;
  const photos=routedPhotos(db.photos,ids);
  if(photos.length>=2)void pick(undefined,photos);
 },[board,ids,db.photos]);
 useEffect(()=>{
  const temp=files.current;
  return ()=>{for(const uri of temp){try{new File(uri).delete();}catch{}}};
 },[]);
 const [w,h]=dimensions[board?.ratio??'4:5'];
 const pages=board?.pages??1;
 const width=Math.floor(Math.min(area.width*(pages>1?.86:.94),area.height*w/h));
 const offset=useRef(0);
 useEffect(()=>{
  if(width&&pages>1)list.current?.scrollTo({x:width*offset.current,animated:false});
 },[width,pages,browse,camera]);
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
  if(camera){shoot(false);return;}
  if(browse){explore(false);return;}
  if(editing){edit(false);return;}
  if(preview){show(false);return;}
  if(!board){router.back();return;}
  if(index!==undefined){select(undefined);exchange(false);tool(structured?'Diseño':'Fotos');return;}
  const leave=()=>{
   if(params.kind){router.back();return;}
   offset.current=0;resume.current=undefined;
   set(undefined);undo([]);redo([]);go(0);setScale(defaultScale);tool(structured?'Diseño':'Fotos');
  };
  wait(true);
  void close().then(saved=>{
   if(saved){leave();if(hasContent(board))showToast(t('Proyecto guardado'));return;}
   showDialog(t('No se pudo guardar el proyecto.'),t('Los últimos cambios se perderán si sales ahora.'),[
    {text:t('Cancelar'),style:'cancel'},{text:t('Salir sin guardar'),style:'destructive',onPress:()=>{discard();leave();}},
   ]);
  }).finally(()=>wait(false));
 },[camera,edit,setScale,browse,board,busy,close,discard,editing,index,preview,structured,t,params.kind]);
 useFocusEffect(useCallback(()=>{
  const listener=BackHandler.addEventListener('hardwareBackPress',()=>{back();return true;});
  return ()=>listener.remove();
 },[back]));
 function fail(error:unknown){reportError('layout',error);showDialog(t('No se pudo crear el collage.'),t(error instanceof Error?error.message:String(error)));}
 async function pick(target?:number,initial?:Photo[],onEdit?:()=>void,captured?:Picture[]){
  if(busy)return;
  wait(true);
  try{
   const photos:Picture[]=[];
   if(initial){for(const p of initial)photos.push(await adoptPicture(await preparePicture(p,track)));}
   else for(const picture of captured??await picker.choose(target===undefined,onEdit))photos.push(await adoptPicture(picture));
   if(!photos.length)return;
   if(!board){
    if(initial){project.start('Cuadrículas');set(fill(gridBoard(photos.length,'4:5'),photos));}
    else collect(old=>old.concat(photos));
    return;
   }
   const {next,selected}=addPhotos(board,page,photos,target);
   commit(next);select(selected);tool(target!==undefined?'Encuadre':'Fotos');
  }catch(error){fail(error);}finally{wait(false);}
 }
 async function applyPhoto(source:Photo){
  if(!current?.photo||busy)return;
  wait(true);
  try{
   const photo=await adoptPicture(await preparePicture(source,track,current.photo));
   patch({...current,photo});
   edit(false);
  }catch(error){fail(error);}finally{wait(false);}
 }
 async function save(confirmed=false){
  if(!board||busy)return;
  if(!confirmed&&board.items.some(p=>p.month!==undefined&&!p.photo)){
   showDialog('Faltan fotos','¿Quieres completar los meses pendientes o exportar ahora?',[
    {text:'Completar',style:'cancel',onPress:()=>show(false)},{text:'Exportar',onPress:()=>void save(true)}]);return;
  }
  for(let i=0;i<board.pages;i++){
   if(!backdrop(board,i).value&&!board.items.some(item=>(item.photo||item.text)&&onPage(item,board.ratio,i))){
    show(false);jump(i);haptic('warn');showToast(t('Agrega una foto en cada página.'));return;
   }
  }
  wait(true);
  const earlier=resume.current?.board===board&&resume.current.requested===scale?resume.current:undefined;
  try{
   await project.flush();
   const used=await saveCollage(board,{scale,resume:earlier,onPage:(saved,actual)=>{resume.current={board,requested:scale,saved,scale:actual};}});
   resume.current=undefined;
   if(used<scale)showDialog(t('Exportación completada'),t('La memoria no alcanzó para esa resolución. Se exportó a {width} × {height} px.',{width:w*used,height:h*used}));
   else{haptic('success');showToast(t('Exportación completada'));}
   show(false);
  }catch(error){fail(error);}finally{wait(false);}
 }
 function open(entry:SavedCollage){
  const {board:available,missing}=withoutMissing(entry.project.board);
  if(entry.project.kind==='layout')available.layouts=[{design:available.design,gap:available.gap,margin:available.margin}];
  project.open(entry,{board:available,scale:entry.project.scale});
  setScale(entry.project.scale);set(available);
  if(missing)showDialog(t('No se encontraron algunas fotos. Sus marcos quedaron vacíos: {count}.',{count:missing}));
 }
 if(camera)return <Booth project={start('Post','Fotomatón')} plan={{index:0,shots:index===undefined?4:1}} close={()=>shoot(false)} finish={photos=>{
  shoot(false);for(const p of photos){track(p.uri);track(p.preview);}
  void pick(index,undefined,undefined,photos);
 }}/>;
 if(!board)return <View style={s.screen}><TemplatesScreen disabled={busy} selection={selection} change={collect} add={()=>void pick()} back={back} open={open} begin={next=>{
  project.start(next.layouts?'Cuadrículas':templates[next.design]);collect([]);set(next);
 }}/>{picker.sheet}</View>;
 if(browse)return <TemplatesScreen disabled={busy} initial={board.ratio} applySize={ratio=>{commit(resize(board,ratio));reset();explore(false);}} back={back} selection={localItems(board,page).flatMap(p=>p.photo?[p.photo]:[]).concat(board.spare??[])} begin={next=>{
  commit(redesign(board,page,next));reset();explore(false);
 }}/>;
 const months=board.items.filter(p=>p.month!==undefined);
 const canvas=board;
 function choose(i:number){
  if(swap&&current&&index!==undefined&&!canvas.items[i].text){
   const items=[...canvas.items];
   items[index]={...current,photo:items[i].photo};items[i]={...items[i],photo:current.photo};
   commit({...canvas,items});reset();return;
  }
  if(canvas.items[i].text){select(i);tool("Fotos");return;}
  if(!canvas.items[i].photo&&canvas.spare?.length&&index!==i){select(i);return;}
  if(!canvas.items[i].photo){void pick(i);return;}
  if(index!==i||tab!=='Encuadre'){select(i);tool('Encuadre');return;}
  void pick(i,undefined,()=>edit(true));
 }
 function crop(delta:Partial<Picture>,slider=Object.keys(delta)[0]){
  if(current?.photo)patch({...current,photo:{...current.photo,...delta}},true,String(index)+slider);
 }
 function jump(i:number){
  offset.current=i;go(i);requestAnimationFrame(()=>list.current?.scrollTo({x:i*width,animated:true}));
 }
 function pagesAction(action:Parameters<typeof changePage>[2]){
  menu(false);reset();
  const next=changePage(canvas,page,action);
  commit(next);select(undefined);
  jump(Math.max(0,Math.min(next.pages-1,page+(action==='left'?-1:action==='remove'?0:1))));
 }
 function layer(action:'copy'|'delete'|'front'|'back'){
  if(!current||index===undefined)return;
  const items=[...canvas.items];
  if(action!=='copy')items.splice(index,1);
  if(action==='delete')reset();
  else if(action==='back'){items.unshift(current);select(0);}
  else{items.push(action==='copy'?{...current,x:current.x+30,y:current.y+30}:current);select(items.length-1);}
  commit({...canvas,items});
 }
 const enabled=hasContent(board)&&!busy;
 const photo=current?.photo;
 return <View style={s.screen}>
  <View style={{flex:1,opacity:editing?0:1}} pointerEvents={editing?'none':'auto'}
   importantForAccessibility={editing?'no-hide-descendants':'auto'} accessibilityElementsHidden={editing}>
  <View style={ui.header}>
   <IconButton icon={ArrowLeft} label={t('Volver')} onPress={back}/>
   {!preview&&<><IconButton icon={Undo2} label={t('Deshacer')} disabled={!past.length||busy} onPress={()=>travel(true)}/>
   <IconButton icon={Redo2} label={t('Rehacer')} disabled={!future.length||busy} onPress={()=>travel(false)}/></>}
   <View style={{flex:1}}/>
   <Press accessibilityRole="button" disabled={!enabled} onPress={()=>{if(preview)void save();else{reset();show(true);}}} style={ui.export}>
    <Title size={23} color={enabled?C.amber:C.muted}>{t('Exportar')} ↗</Title>
   </Press>
  </View>
  <View style={ui.stage} onLayout={e=>measure(e.nativeEvent.layout)}>
   {width>0&&<ScrollView horizontal ref={list} key={width}
    scrollEnabled={preview&&pages>1} decelerationRate="fast" showsHorizontalScrollIndicator={false}
    scrollEventThrottle={32} onScroll={e=>{offset.current=e.nativeEvent.contentOffset.x/width;}}

    onScrollEndDrag={e=>go(Math.max(0,Math.min(pages-1,Math.round(e.nativeEvent.contentOffset.x/width))))}
    onMomentumScrollEnd={e=>go(Math.max(0,Math.min(pages-1,Math.round(e.nativeEvent.contentOffset.x/width))))}
    contentContainerStyle={{alignItems:'center',paddingHorizontal:(area.width-width)/2}}>
    <View onStartShouldSetResponder={()=>!preview}
     onResponderGrant={e=>{pan.current=e.nativeEvent.pageX+offset.current*width;reset();return true;}}
     onResponderMove={e=>{
      const x=Math.max(0,Math.min((pages-1)*width,pan.current-e.nativeEvent.pageX));
      offset.current=x/width;
      list.current?.scrollTo({x,animated:false});
      go(Math.round(x/width));
     }}>
    <BoardView board={board} width={width} selected={index} swapping={swap} choose={preview?undefined:choose} frame={tab==='Encuadre'&&!preview&&!swap?framing=>crop(framing,'frame'):undefined}
     start={i=>{select(i);tool('Fotos');}}
     move={structured||preview?undefined:(item,first,id)=>{
      const moved=positionPrint(board,item);
      commit({...board,items:board.items.map((p,i)=>i===id?moved:p)},first);
     }}/>
    </View>
   </ScrollView>}
   {!structured&&current&&!current.locked&&!preview&&<View style={ui.floating}>
    <IconButton icon={Copy} label={t('Duplicar')} onPress={()=>layer('copy')}/>
    <IconButton icon={Trash2} label={t('Eliminar')} onPress={()=>layer('delete')}/>
   </View>}
  </View>
  {!preview&&<ScrollView horizontal style={{flexGrow:0}} contentContainerStyle={ui.row}>
  {!grid&&!current?.text&&localItems(board,page).some(p=>p.booth)&&<Action label={current?'Repetir toma':'Tomar cuatro fotos'} run={()=>shoot(true)}/>}
  {!grid&&<Action label="Texto" run={()=>{reset();write(true);}}/>}
  <Action label="Diseño y tamaño" run={()=>explore(true)}/>
  {grid&&<Action label="Agregar fotos" run={()=>void pick()}/>}
  {months.length>0&&<Txt>{months.filter(p=>p.photo).length} de {months.length} fotos</Txt>}
  {Array.from({length:pages},(_,i)=><Action key={i} label={String(i+1)} run={()=>{if(!swap)reset();jump(i);}}/>)}
 </ScrollView>}
 {!!board.spare?.length&&!preview&&<Tray photos={board.spare} use={i=>{
  const next=placeSpare(canvas,page,i,index);
  if(next)commit(next);else showToast('Selecciona una foto');
 }}/>}
 <View style={ui.info}>
   <Txt size={12} color={C.muted}>{w*scale} × {h*scale} px · JPG {pages>1?t('{current} de {total}',{current:page+1,total:pages}):''}</Txt>
   {!preview&&page===pages-1&&<Action label="+ Agregar página" run={()=>pagesAction('add')}/>}
   {!preview&&<IconButton icon={Ellipsis} label={t('Más opciones')} onPress={()=>menu(true)}/>}
  </View>
  {preview?<View style={ui.panel}>
   <Txt size={13} color={C.muted}>{t('Resolución')}</Txt>
   <Segments items={allowedScales(board.ratio).map(item=>`${item}x`)} value={`${scale}x`} onChange={value=>setScale(allowedScales(board.ratio).find(item=>`${item}x`===value)??defaultScale)}/>
   <Button disabled={busy} onPress={()=>void save()}>{t('Guardar en el dispositivo')}</Button></View>:
  <View style={ui.panel}>
   {tab==='Encuadre'&&photo?<View>
    <Control name={t('Ampliación')} min={100} max={300} value={photo.zoom*100} onChange={v=>crop({zoom:v/100})}/>
    <Control name={t('Posición horizontal')} value={photo.horizontal*100} onChange={v=>crop({horizontal:v/100})}/>
    <Control name={t('Posición vertical')} value={photo.vertical*100} onChange={v=>crop({vertical:v/100})}/>
   </View>:grid?tab==='Espaciado'?<>
    <Control name={t('Separación')} value={grid.gap} min={0} max={80} onChange={gap=>commit(space(board,page,{...grid,gap}),true,"gap")}/>
    <Control name={t('Margen exterior')} value={grid.margin} min={0} max={160} onChange={margin=>commit(space(board,page,{...grid,margin}),true,"margin")}/>
   </>:<>
    <Designs board={{...board,...grid,items:localItems(board,page)}} pick={design=>commit(space(board,page,{...grid,design}))}/>
   </>:tab==='Posición'?<View style={ui.row}>
    <Action label="Al frente" run={()=>layer('front')}/><Action label="Al fondo" run={()=>layer('back')}/>
   </View>:!current?<Button secondary onPress={()=>void pick()}>{t('Agregar fotos')}</Button>:null}
   {current&&index!==undefined?<View style={ui.row}>
    <ScrollView horizontal contentContainerStyle={ui.row}>
     {current.text?<Action label="Editar texto" run={()=>write(true)}/>:<><Action label={swap?'Selecciona otra foto':'Intercambiar'} run={()=>exchange(!swap)}/></>}{!structured&&<>
      {!current.locked&&<>
       {!current.text&&<Action label="Marco" run={()=>tool('Marco')}/>}<Action label="Posición" run={()=>tool('Posición')}/>
      </>}
      <Action label={current.locked?'Desbloquear':'Bloquear'} run={()=>{patch({...current,locked:!current.locked});tool('Fotos');}}/>
      {photo&&!current.locked&&<Action label="Encuadre" run={()=>tool('Encuadre')}/>}
     </>}
     {photo&&!current.locked&&<Action label="Editar foto" run={()=>edit(true)}/>}
     {!current.text&&<Action label="Reemplazar" run={()=>void pick(index)}/>}
    </ScrollView>
    <IconButton icon={Check} label={t('Listo')} onPress={reset}/>
   </View>:structured?<Chips items={['Diseño','Espaciado'] as const} value={tab==='Espaciado'?tab:'Diseño'} onChange={tool}/>:<Chips items={tools} value={tab==='Fondo'?tab:'Fotos'} onChange={v=>{
    if(v==='Marco'){
     const i=board.items.findIndex(item=>!item.text&&!item.locked&&Math.floor((item.x+item.width/2)/w)===page);
     if(i<0){void pick();return;}
     select(i);
    }
    tool(v);
   }}/>}
   {tab==='Marco'&&current&&<Frames selected={current.frame} close={()=>{if(!current.photo)reset();else tool('Fotos');}} pick={frame=>{patch(reframe(current,frame));if(!current.photo)reset();else tool('Fotos');}}/>}
  </View>}
  {manage&&<PageMenu page={page} pages={pages} menu={menu} pagesAction={pagesAction}/>}
  {tab==='Fondo'&&<BackgroundSheet ratio={w/h} pages={pages} initial={backdrop(board,page).value} continuous={!board.overrides?.[page]}
   close={reset} own={adoptPicture} apply={(value,all)=>{commit(paintBackground(board,page,value,all));reset();}}
   track={track} fail={fail}/>}
  {writing&&<Caption initial={current?.text} close={()=>write(false)} save={text=>{
   if(current?.text)patch({...current,text});
   else commit({...board,items:[...board.items,{text,x:(page+.1)*w,y:h*.42,width:w*.8,height:h*.12,angle:0,frame:0}]});
   write(false);
  }}/>}
  {picker.sheet}
  </View>
  {editing&&photo&&<PhotoEditor picture={photo} cancel={()=>edit(false)} confirm={source=>void applyPhoto(source)}/>}
  {busy&&!picker.sheet&&<View style={ui.busy}><ActivityIndicator color={C.amber}/></View>}
 </View>;
}
