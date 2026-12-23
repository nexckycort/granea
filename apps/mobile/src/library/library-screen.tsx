import {Thumbnail} from './thumbnail';
import {PhotoTile} from './photo-tile';
import {useMemo,useState} from 'react';
import {Memories} from '../memories/memories';
import {useLibraryBack} from './use-library-back';
import {router} from 'expo-router';
import {LibraryNav} from './library-nav';
import {Roll} from './roll';
import {RecipeLibrary} from '../presets/recipe-library';
import { FlatList, Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import { ArrowLeft, Check, CheckSquare, ChevronRight, ClipboardPaste, Copy, Circle, Crop, Droplets, Focus, Folder, FolderOpen, Frame, LayoutGrid, Heart, Images, ImageIcon, Layers, Plus, RotateCcw, ScanLine, SettingsIcon, Triangle, X, type LucideIcon } from 'lucide-react-native';
import { C } from '../theme/theme';
import { builtInRecipes, type Edit, type Photo, type Recipe } from '../editor/model';
import { PhotoRender } from '../render/engine';
import { type Panel } from '../editor/editor';
import { useTranslation } from '../i18n/language-provider';
import { type Library } from './storage';
import type { LibraryBrowser } from './use-library-browser';
import { Brand, Button, IconButton, Segments, Txt, s } from '../components/ui/ui';

const gridGap=3;
const toolItems:{name:string;panel:Panel;icon:LucideIcon}[]=[{name:'Layout',panel:null,icon:LayoutGrid},{name:'Collages',panel:null,icon:Images},{name:'Recortar',panel:'Recortar',icon:Crop},{name:'Rotar',panel:'Recortar',icon:RotateCcw},{name:'Perspectiva',panel:'Perspectiva',icon:ScanLine},{name:'Enderezar',panel:'Recortar',icon:Focus},{name:'Grano',panel:'Grano',icon:Circle},{name:'Viñeta',panel:'Viñeta',icon:Frame},{name:'Nitidez',panel:'Detalles',icon:Triangle},{name:'Desenfoque',panel:'Detalles',icon:Droplets}];

type LibraryScreenProps = {
  menu:(photo:Photo)=>void;
  db: Library;
  browser: LibraryBrowser;
  active: Photo | undefined;
  setImportMenu: (show: boolean) => void;
  setBatchMenu: (show: boolean) => void;
  openSettings: () => void;
  createAlbum: () => void;
  openAnalogCamera: () => void;
  openPhoto: (id: string, panel?: Panel) => void;
  saveRecipe: (edit: Edit, preview: string) => void;
  applyRecipe: (recipe: Recipe, ids: string[]) => void;
  copied: boolean;
  copyEdit: (id: string) => void;
  chooseGroups: () => void;
  pasteEdit: (ids: string[]) => void;
  setRecipes: (recipes: Recipe[]) => void;
};

export function LibraryScreen(props: LibraryScreenProps) {
 useLibraryBack(props.browser);
 const t = useTranslation();
 const { width } = useWindowDimensions();
 const [memories,setMemories]=useState(false);
 const { db, browser, active, setImportMenu, setBatchMenu, openSettings, createAlbum, openAnalogCamera, openPhoto, saveRecipe, applyRecipe, copied, copyEdit, pasteEdit, setRecipes } = props;
 const { tab, setTab, section, setSection, album, setAlbum, selected, setSelected, selection, startSelection, recipeFor,  chooseTool, choosePhotoForTool, selectionToggle, finishSelection, choosePhotosForRecipe } = browser;
 function photoTile(p:Photo,size:number){
  const checked=browser.selectedIds.has(p.id);
  return <PhotoTile key={p.id} name={p.name} checked={checked}
   tap={()=>{if(chooseTool){openPhoto(p.id,chooseTool);finishSelection();}else{selectionToggle(p.id);}}}
   menu={chooseTool||recipeFor?undefined:()=>props.menu(p)}
   edit={chooseTool||recipeFor?undefined:()=>{finishSelection();openPhoto(p.id,p.history.length<=1?'Filtros':undefined);}} style={{width:size,height:size*1.15,borderRadius:5,overflow:'hidden',backgroundColor:C.surface}}>
   {p.history.length>1?<PhotoRender uri={p.thumb??p.preview} fallback={p.preview} face={p.face} edit={p.edit} width={size} height={size*1.15} sourceW={p.width} sourceH={p.height}/>:<Thumbnail photo={p} style={StyleSheet.absoluteFill} resizeMode="cover"/>}
   {p.favorite&&!selection&&<View style={{position:'absolute',top:6,right:6,padding:4,backgroundColor:'#0008',borderRadius:12}}><Heart size={14} color={C.sand} fill={C.sand}/></View>}
   {selection&&<View style={{position:'absolute',top:7,right:7,width:23,height:23,borderRadius:13,backgroundColor:checked?C.sand:'#0004',borderWidth:1,borderColor:C.sand,alignItems:'center',justifyContent:'center'}}>{checked&&<Check size={15} color={C.black}/>}</View>}
  </PhotoTile>
 }
 const showing=useMemo(()=>{
  if(album)return db.photos.filter(p=>p.albumId===album);
  if(section==='Favoritas')return db.photos.filter(p=>p.favorite);
  return db.photos;
 },[db.photos,album,section]);
 const showAlbums=section==='Álbumes'&&!album&&!selection;
 const summaries=useMemo(()=>{
  const result=new Map<string,{cover:Photo;count:number}>();
  if(showAlbums)for(const photo of db.photos){
   if(photo.albumId===undefined)continue;
   const summary=result.get(photo.albumId);
   if(summary)summary.count++;
   else result.set(photo.albumId,{cover:photo,count:1});
  }
  return result;
 },[db.photos,showAlbums]);
 const selectedRecipe=recipeFor;
 const copySource=selected.length===1?db.photos.find(p=>p.id===selected[0]):undefined;
 const canCopy=!selectedRecipe&&!!copySource&&copySource.history.length>1;
 const canPaste=!selectedRecipe&&copied&&selected.length>0;

  if(tab==='Fotos'&&section==='Recientes'&&!album&&!recipeFor&&!chooseTool){
   return <Roll actions={()=>setBatchMenu(true)} menu={props.menu} photos={db.photos} browser={browser} open={p=>openPhoto(p.id,'Filtros')} camera={openAnalogCamera} settings={openSettings} add={()=>setImportMenu(true)}/>;
  }
  const tile=(width-16-gridGap*2)/3;
  return <View style={s.screen}>
   <View style={{paddingHorizontal:17,paddingTop:7,paddingBottom:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>{tab==='Fotos'?<Brand size={38}/>:<Txt weight="600" size={24}>{t(tab)}</Txt>}<View style={{flexDirection:'row'}}>{tab==='Fotos'&&<IconButton icon={selection?X:CheckSquare} label={selection?t('Cancelar selección'):t('Seleccionar fotos')} onPress={()=>{if(selection){finishSelection();}else startSelection();}}/>}{tab==='Presets'?<IconButton icon={Plus} label={t('Crear preset')} onPress={()=>{if(active)saveRecipe(active.edit,active.preview);else{showDialog(t('Crea un preset'),t('Abre una foto, ajusta tus tonos y guarda la edición como preset desde el menú del editor.'));}}}/>:<IconButton icon={SettingsIcon} label={t('Configuración')} onPress={()=>openSettings()}/>}</View></View>
   {tab==='Fotos'?<>
   <View style={{paddingHorizontal:14,gap:6,paddingBottom:8}}>
    {!selection&&!chooseTool&&<View style={{flexDirection:'row',gap:8}}>
     <Pressable accessibilityRole="button" onPress={()=>startSelection()} style={{flex:1,flexDirection:'row',borderRadius:12,borderColor:C.line,borderWidth:1,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',paddingVertical:12,gap:7}}><Layers size={20} color={C.sand} strokeWidth={1.6}/><Txt size={13}>{t('Lote')}</Txt></Pressable>
    </View>}
    {selection?<View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Txt weight="600">{selectedRecipe?t('Aplicar {recipe}',{recipe:builtInRecipes.includes(selectedRecipe)?t(selectedRecipe.name):selectedRecipe.name}):t(selected.length===1?'{count} foto seleccionada':'{count} fotos seleccionadas',{count:selected.length})}</Txt><Pressable onPress={()=>setSelected(showing.map(p=>p.id))}><Txt color={C.sand} size={13}>{t('Seleccionar todo')}</Txt></Pressable></View>:chooseTool?<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Txt>{t('Elige una foto · {tool}',{tool:t(chooseTool)})}</Txt><IconButton icon={X} label={t('Cancelar herramienta')} onPress={()=>finishSelection()}/></View>:<Segments items={['Recientes','Álbumes','Favoritas']} value={section} onChange={v=>{setSection(v);setAlbum(null);}} underline/>}
   </View>
   {showAlbums?<ScrollView style={{flex:1}} contentContainerStyle={{padding:14,gap:9}}><View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Txt size={18} weight="600">{t('Álbumes')}</Txt><IconButton icon={Plus} label={t('Crear álbum')} onPress={()=>createAlbum()}/></View>{db.albums.length===0?<View style={{padding:24,alignItems:'center',gap:13}}><FolderOpen size={46} color={C.faint}/><Txt color={C.muted}>{t('Organiza tus fotografías en álbumes.')}</Txt><Button onPress={()=>createAlbum()} secondary>{t('Crear álbum')}</Button></View>:db.albums.map(a=>{const summary=summaries.get(a.id),cover=summary?.cover,count=summary?.count??0;return <Pressable key={a.id} onPress={()=>setAlbum(a.id)} style={{flexDirection:'row',alignItems:'center',gap:12,padding:9,backgroundColor:C.surface,borderRadius:12}}>{cover?<Image source={{uri:cover.thumb??cover.preview}} style={{width:70,height:65,borderRadius:6}}/>:<View style={{width:70,height:65,backgroundColor:C.raised,borderRadius:6,alignItems:'center',justifyContent:'center'}}><Folder size={28} color={C.sand}/></View>}<View style={{flex:1,gap:5}}><Txt weight="600">{a.name}</Txt><Txt size={12} color={C.muted}>{t(count===1?'{count} foto':'{count} fotos',{count:count})}</Txt></View><ChevronRight color={C.muted}/></Pressable>})}</ScrollView>:<>
   {album&&<View style={{flexDirection:'row',alignItems:'center',paddingHorizontal:12}}><IconButton icon={ArrowLeft} label={t('Volver a álbumes')} onPress={()=>setAlbum(null)}/><Txt weight="600">{db.albums.find(a=>a.id===album)?.name}</Txt></View>}
   {showing.length? <><View style={{paddingHorizontal:14,paddingBottom:8,flexDirection:'row',justifyContent:'space-between'}}><Txt size={13} color={C.muted}>{t(showing.length===1?'{count} foto':'{count} fotos',{count:showing.length})}</Txt><Txt size={12} color={C.muted}>{t('Orden: Recientes')}</Txt></View><FlatList data={showing} keyExtractor={p=>p.id} numColumns={3} renderItem={({item})=>photoTile(item,tile)} columnWrapperStyle={{gap:gridGap}} contentContainerStyle={{paddingHorizontal:8,gap:gridGap,paddingBottom:92}} showsVerticalScrollIndicator={false} initialNumToRender={12} maxToRenderPerBatch={9} windowSize={5}/></>:<View style={{flex:1,alignItems:'center',justifyContent:'center',paddingHorizontal:36,gap:15}}><Images color={C.faint} size={58} strokeWidth={1.2}/><Txt size={20} weight="600" style={{textAlign:'center'}}>{section==='Favoritas'?t('Aún no tienes favoritas'):t('Tu biblioteca está vacía')}</Txt><Txt color={C.muted} style={{textAlign:'center',lineHeight:22}}>{t('Importa fotos para empezar a editar y organizarlas.')}</Txt><Button onPress={()=>setImportMenu(true)} style={{alignSelf:'stretch'}} icon={ImageIcon}>{t('Importar fotos')}</Button></View>}</>}
   {selection&&<View style={{backgroundColor:C.bg,padding:13,gap:9,borderTopWidth:1,borderColor:C.line}}>{!selectedRecipe&&copied&&!selected.length&&<Txt size={12} color={C.muted} style={{textAlign:'center'}}>{t('Edición copiada. Selecciona las fotos donde quieres pegarla.')}</Txt>}{(canCopy||canPaste)&&<View style={{flexDirection:'row',gap:9}}>{canCopy&&<Button secondary icon={Copy} style={{flex:1}} onPress={()=>copyEdit(selected[0])}>{t('Copiar edición')}</Button>}{canPaste&&<Button secondary icon={ClipboardPaste} style={{flex:1}} onPress={()=>pasteEdit(selected)}>{t('Pegar edición')}</Button>}</View>}{canPaste&&<Button secondary onPress={props.chooseGroups}>{t('Pegar ajustes')}</Button>}<View style={{flexDirection:'row',gap:9}}><Button secondary style={{flex:1}} onPress={()=>{finishSelection();}}>{t('Cancelar')}</Button><Button disabled={!selected.length} style={{flex:1}} onPress={()=>selectedRecipe?applyRecipe(selectedRecipe,selected):setBatchMenu(true)}>{selectedRecipe?t('Aplicar preset'):t('Acciones ({count})',{count:selected.length})}</Button></View></View>}
   </>:tab==='Presets'?<RecipeLibrary recipes={db.recipes} onChange={setRecipes} onApply={choosePhotosForRecipe}/>:<ScrollView contentContainerStyle={{padding:16,flexDirection:'row',flexWrap:'wrap',gap:10}}><Pressable accessibilityRole="button" onPress={()=>setMemories(true)} style={{width:'100%',padding:18,backgroundColor:C.surface,borderRadius:13,flexDirection:'row',alignItems:'center',gap:12}}><Images color={C.sand}/><Txt>{t('Recuerdos')}</Txt></Pressable>
   {memories&&<Memories photos={db.photos} close={()=>setMemories(false)} open={p=>openPhoto(p.id)}/>}
   {toolItems.map(({name,panel,icon:Icon})=><Pressable key={name} onPress={()=>{if(!panel){router.push(name==='Layout'?'/layout-grid':'/collage');return;}choosePhotoForTool(panel);}} style={{width:(width-42)/2,aspectRatio:1.6,borderRadius:13,borderColor:C.line,borderWidth:1,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',gap:10}}><Icon size={29} strokeWidth={1.5} color={C.sand}/><Txt>{t(name)}</Txt></Pressable>)}</ScrollView>}
   <LibraryNav active={tab} camera={openAnalogCamera} add={()=>setImportMenu(true)} onChange={v=>{setTab(v);finishSelection();}}/>
  </View>;
}
