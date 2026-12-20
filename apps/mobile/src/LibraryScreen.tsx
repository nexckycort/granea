import { Alert, FlatList, Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ArrowLeft, Bookmark, Camera, Check, CheckSquare, ChevronRight, Circle, Crop, Download, Droplets, Ellipsis, Focus, Folder, FolderOpen, Frame, Heart, Images, ImageIcon, Layers, Plus, RotateCcw, ScanLine, SettingsIcon, SlidersHorizontal, Triangle, X, type LucideIcon } from 'lucide-react-native';
import { C } from './theme';
import { builtInRecipes, type Edit, type Photo, type Recipe } from './model';
import { PhotoRender } from './engine';
import { type Panel } from './Editor';
import { useTranslation } from './localization/LanguageProvider';
import { type Library } from './storage';
import { Brand, Button, IconButton, Segments, TabBar, Txt, s } from './ui';

export type LibraryTab='Fotos'|'Recetas'|'Herramientas';
const gridGap=5;
const recipeThumbs=[require('../assets/coast.jpg'),require('../assets/waves.jpg'),require('../assets/city.jpg'),require('../assets/mountain.jpg')];
const toolItems:{name:string;panel:Panel;icon:LucideIcon}[]=[{name:'Recortar',panel:'Recortar',icon:Crop},{name:'Rotar',panel:'Recortar',icon:RotateCcw},{name:'Perspectiva',panel:'Perspectiva',icon:ScanLine},{name:'Enderezar',panel:'Recortar',icon:Focus},{name:'Grano',panel:'Grano',icon:Circle},{name:'Viñeta',panel:'Viñeta',icon:Frame},{name:'Nitidez',panel:'Detalles',icon:Triangle},{name:'Desenfoque',panel:'Detalles',icon:Droplets}];

type LibraryScreenProps = {
  db: Library;
  tab: LibraryTab;
  section: string;
  album: string | null;
  selected: string[];
  selection: boolean;
  recipeFor: Recipe | null;
  recipeTab: string;
  chooseTool: Panel;
  active: Photo | undefined;
  setTab: (tab: LibraryTab) => void;
  setSection: (section: string) => void;
  setAlbum: (album: string | null) => void;
  setSelected: (selected: string[]) => void;
  setSelection: (selection: boolean) => void;
  setRecipeFor: (recipe: Recipe | null) => void;
  setRecipeTab: (tab: string) => void;
  setChooseTool: (tool: Panel) => void;
  setImportMenu: (show: boolean) => void;
  setBatchMenu: (show: boolean) => void;
  openSettings: () => void;
  createAlbum: () => void;
  pick: (source: string) => void;
  demo: () => void;
  openPhoto: (id: string, panel?: Panel) => void;
  selectionToggle: (id: string) => void;
  finishSelection: () => void;
  saveRecipe: (edit: Edit) => void;
  applyRecipe: (recipe: Recipe, ids: string[]) => void;
  choosePhotosForRecipe: (recipe: Recipe) => void;
  deleteRecipe: (id: string) => void;
};

export function LibraryScreen(props: LibraryScreenProps) {
 const t = useTranslation();
 const { width } = useWindowDimensions();
 const {
   db,
   tab,
   section,
   album,
   selected,
   selection,
   recipeFor,
   recipeTab,
   chooseTool,
   active,
   setTab,
   setSection,
   setAlbum,
   setSelected,
   setSelection,
   setRecipeFor,
   setRecipeTab,
   setChooseTool,
   setImportMenu,
   setBatchMenu,
   openSettings,
   createAlbum,
   pick,
   demo,
   openPhoto,
   selectionToggle,
   finishSelection,
   saveRecipe,
   applyRecipe,
   choosePhotosForRecipe,
   deleteRecipe
 } = props;
 function photoTile(p:Photo,size:number){
  const checked=selected.includes(p.id);
  return <Pressable key={p.id} accessibilityLabel={p.name} accessibilityRole="button" onLongPress={()=>{setSelection(true);selectionToggle(p.id);}} onPress={()=>{if(selection)selectionToggle(p.id);else if(chooseTool){openPhoto(p.id,chooseTool);setChooseTool(null);}else openPhoto(p.id)}} style={{width:size,height:size*1.23,borderRadius:5,overflow:'hidden',backgroundColor:C.surface}}>
   {p.history.length>1?<PhotoRender uri={p.preview} edit={p.edit} width={size} height={size*1.23} sourceW={p.width} sourceH={p.height}/>:<Image source={{uri:p.preview}} style={StyleSheet.absoluteFill} resizeMode="cover"/>}
   {p.favorite&&!selection&&<View style={{position:'absolute',top:6,right:6,padding:4,backgroundColor:'#0008',borderRadius:12}}><Heart size={14} color={C.sand} fill={C.sand}/></View>}
   {selection&&<View style={{position:'absolute',top:7,right:7,width:23,height:23,borderRadius:13,backgroundColor:checked?C.sand:'#0004',borderWidth:1,borderColor:C.sand,alignItems:'center',justifyContent:'center'}}>{checked&&<Check size={15} color={C.black}/>}</View>}
  </Pressable>
 }
 const showing=db.photos.filter(p=>album?p.albumId===album:section==='Favoritas'?p.favorite:true);
 const selectedRecipe=recipeFor;

  const tile=(width-26-gridGap*2)/3;
  return <View style={s.screen}>
   <View style={{paddingHorizontal:17,paddingTop:7,paddingBottom:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>{tab==='Fotos'?<Brand size={33}/>:<Txt weight="600" size={24}>{t(tab)}</Txt>}<View style={{flexDirection:'row'}}>{tab==='Fotos'&&<IconButton icon={selection?X:CheckSquare} label={selection?t('Cancelar selección'):t('Seleccionar fotos')} onPress={()=>{if(selection){finishSelection();setRecipeFor(null);}else setSelection(true);}}/>}{tab==='Recetas'?<IconButton icon={Plus} label={t('Crear receta')} onPress={()=>{if(active)saveRecipe(active.edit);else{Alert.alert(t('Crea una receta'),t('Abre una foto, ajusta tus tonos y guarda la edición como receta desde el menú del editor.'));}}}/>:<IconButton icon={SettingsIcon} label={t('Configuración')} onPress={()=>openSettings()}/>}</View></View>
   {tab==='Fotos'?<>
   <View style={{paddingHorizontal:14,gap:12,paddingBottom:12}}>
    {!selection&&!chooseTool&&<View style={{flexDirection:'row',gap:8}}>{[{name:'Importar',icon:Download,fn:()=>setImportMenu(true)},{name:'Cámara',icon:Camera,fn:()=>pick('camera')},{name:'Lote',icon:Layers,fn:()=>{setSelection(true);}}].map(({name,icon:Icon,fn})=><Pressable key={name} onPress={fn} style={{flex:1,borderRadius:12,borderColor:C.line,borderWidth:1,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',paddingVertical:13,gap:7}}><Icon size={22} color={C.sand} strokeWidth={1.6}/><Txt size={12}>{t(name)}</Txt></Pressable>)}</View>}
    {selection?<View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Txt weight="600">{selectedRecipe?t('Aplicar {recipe}',{recipe:builtInRecipes.includes(selectedRecipe)?t(selectedRecipe.name):selectedRecipe.name}):t(selected.length===1?'{count} foto seleccionada':'{count} fotos seleccionadas',{count:selected.length})}</Txt><Pressable onPress={()=>setSelected(showing.map(p=>p.id))}><Txt color={C.sand} size={13}>{t('Seleccionar todo')}</Txt></Pressable></View>:chooseTool?<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Txt>{t('Elige una foto · {tool}',{tool:t(chooseTool)})}</Txt><IconButton icon={X} label={t('Cancelar herramienta')} onPress={()=>setChooseTool(null)}/></View>:<Segments items={['Recientes','Álbumes','Favoritas']} value={section} onChange={v=>{setSection(v);setAlbum(null);}} underline/>}
   </View>
   {section==='Álbumes'&&!album&&!selection?<ScrollView style={{flex:1}} contentContainerStyle={{padding:14,gap:9}}><View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Txt size={18} weight="600">{t('Álbumes')}</Txt><IconButton icon={Plus} label={t('Crear álbum')} onPress={()=>createAlbum()}/></View>{db.albums.length===0?<View style={{padding:24,alignItems:'center',gap:13}}><FolderOpen size={46} color={C.faint}/><Txt color={C.muted}>{t('Organiza tus fotografías en álbumes.')}</Txt><Button onPress={()=>createAlbum()} secondary>{t('Crear álbum')}</Button></View>:db.albums.map(a=>{const photos=db.photos.filter(p=>p.albumId===a.id);return <Pressable key={a.id} onPress={()=>setAlbum(a.id)} style={{flexDirection:'row',alignItems:'center',gap:12,padding:9,backgroundColor:C.surface,borderRadius:12}}>{photos[0]?<Image source={{uri:photos[0].preview}} style={{width:70,height:65,borderRadius:6}}/>:<View style={{width:70,height:65,backgroundColor:C.raised,borderRadius:6,alignItems:'center',justifyContent:'center'}}><Folder size={28} color={C.sand}/></View>}<View style={{flex:1,gap:5}}><Txt weight="600">{a.name}</Txt><Txt size={12} color={C.muted}>{t(photos.length===1?'{count} foto':'{count} fotos',{count:photos.length})}</Txt></View><ChevronRight color={C.muted}/></Pressable>})}</ScrollView>:<>
   {album&&<View style={{flexDirection:'row',alignItems:'center',paddingHorizontal:12}}><IconButton icon={ArrowLeft} label={t('Volver a álbumes')} onPress={()=>setAlbum(null)}/><Txt weight="600">{db.albums.find(a=>a.id===album)?.name}</Txt></View>}
   {showing.length? <><View style={{paddingHorizontal:14,paddingBottom:8,flexDirection:'row',justifyContent:'space-between'}}><Txt size={13} color={C.muted}>{t(showing.length===1?'{count} foto':'{count} fotos',{count:showing.length})}</Txt><Txt size={12} color={C.muted}>{t('Orden: Recientes')}</Txt></View><FlatList data={showing} keyExtractor={p=>p.id} numColumns={3} renderItem={({item})=>photoTile(item,tile)} columnWrapperStyle={{gap:gridGap}} contentContainerStyle={{paddingHorizontal:13,gap:gridGap,paddingBottom:20}} showsVerticalScrollIndicator={false} initialNumToRender={12} maxToRenderPerBatch={9} windowSize={5}/></>:<View style={{flex:1,alignItems:'center',justifyContent:'center',paddingHorizontal:36,gap:15}}><Images color={C.faint} size={58} strokeWidth={1.2}/><Txt size={20} weight="600" style={{textAlign:'center'}}>{section==='Favoritas'?t('Aún no tienes favoritas'):t('Tu biblioteca está vacía')}</Txt><Txt color={C.muted} style={{textAlign:'center',lineHeight:22}}>{t('Importa fotos para empezar a editar y organizarlas.')}</Txt><Button onPress={()=>setImportMenu(true)} style={{alignSelf:'stretch'}} icon={ImageIcon}>{t('Importar fotos')}</Button>{db.photos.length===0&&<Pressable onPress={demo}><Txt color={C.sand} size={13}>{t('Explorar con fotos de ejemplo')}</Txt></Pressable>}</View>}</>}
   {selection&&<View style={{padding:13,flexDirection:'row',gap:9,borderTopWidth:1,borderColor:C.line}}><Button secondary style={{flex:1}} onPress={()=>{finishSelection();setRecipeFor(null)}}>{t('Cancelar')}</Button><Button disabled={!selected.length} style={{flex:1}} onPress={()=>selectedRecipe?applyRecipe(selectedRecipe,selected):setBatchMenu(true)}>{selectedRecipe?t('Aplicar receta'):t('Acciones ({count})',{count:selected.length})}</Button></View>}
   </>:tab==='Recetas'?<ScrollView contentContainerStyle={{padding:16,gap:12}}><Segments items={['Mis recetas','Descubrir']} value={recipeTab} onChange={setRecipeTab}/>{(recipeTab==='Mis recetas'?db.recipes:builtInRecipes).length===0&&<View style={{padding:25,gap:15,alignItems:'center'}}><Bookmark color={C.faint} size={43}/><Txt weight="600">{t('Tu estilo, guardado.')}</Txt><Txt color={C.muted} style={{textAlign:'center'}}>{t('Guarda una edición como receta para volver a usarla en cualquier foto.')}</Txt><Button secondary onPress={()=>setRecipeTab('Descubrir')}>{t('Descubrir recetas')}</Button></View>}{(recipeTab==='Mis recetas'?db.recipes:builtInRecipes).map((r,i)=><Pressable key={r.id} onPress={()=>choosePhotosForRecipe(r)} style={{flexDirection:'row',backgroundColor:C.surface,borderRadius:11,padding:7,gap:13,alignItems:'center'}}><Image source={r.image?{uri:r.image}:recipeThumbs[i%4]} style={{width:77,height:74,borderRadius:7}} resizeMode="cover"/><View style={{flex:1,gap:6}}><Txt weight="600">{builtInRecipes.includes(r)?t(r.name):r.name}</Txt><Txt size={12} color={C.muted}>{t(r.description)}</Txt></View><IconButton icon={Ellipsis} label={t('Opciones de receta')} onPress={()=>Alert.alert(builtInRecipes.includes(r)?t(r.name):r.name,t('Aplica esta receta a una o varias fotos.'),[{text:t('Cancelar')},{text:t('Usar receta'),onPress:()=>choosePhotosForRecipe(r)},...(db.recipes.some(x=>x.id===r.id)?[{text:t('Eliminar'),style:'destructive' as const,onPress:()=>deleteRecipe(r.id)}]:[])])}/></Pressable>)}</ScrollView>:<ScrollView contentContainerStyle={{padding:16,flexDirection:'row',flexWrap:'wrap',gap:10}}>{toolItems.map(({name,panel,icon:Icon})=><Pressable key={name} onPress={()=>{setChooseTool(panel);setTab('Fotos');setSection('Recientes');setAlbum(null);}} style={{width:(width-42)/2,aspectRatio:1.6,borderRadius:13,borderColor:C.line,borderWidth:1,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',gap:10}}><Icon size={29} strokeWidth={1.5} color={C.sand}/><Txt>{t(name)}</Txt></Pressable>)}</ScrollView>}
   <TabBar active={tab} items={[{name:'Fotos',icon:ImageIcon},{name:'Importar',icon:Plus,action:true},{name:'Recetas',icon:Bookmark},{name:'Herramientas',icon:SlidersHorizontal}]} onChange={v=>{if(v==='Importar')setImportMenu(true);else{setTab(v as LibraryTab);finishSelection();setRecipeFor(null);setChooseTool(null);}}}/>
  </View>;
}
