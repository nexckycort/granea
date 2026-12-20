import React,{useEffect,useRef,useState} from 'react';
import {View,Image,ImageBackground,Pressable,FlatList,ScrollView,StyleSheet,Alert,TextInput,ActivityIndicator,BackHandler,Platform,useWindowDimensions,Vibration} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import {useFonts} from 'expo-font';
import {InstrumentSerif_400Regular} from '@expo-google-fonts/instrument-serif/400Regular';
import {Inter_400Regular} from '@expo-google-fonts/inter/400Regular';
import {Inter_600SemiBold} from '@expo-google-fonts/inter/600SemiBold';
import {LinearGradient} from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import {ArrowRight,ArrowLeft,Image as Picture,Images,Settings2,Settings as Gear,Plus,Camera,Folder,FolderOpen,Layers,Heart,Check,CheckSquare,Square,ChevronRight,Ellipsis,Download,Share2,X,Bookmark,History,Palette,Info,Code2,SlidersHorizontal,Crop,RotateCcw,ScanLine,Focus,Circle,Droplets,Triangle,Frame,Trash2,FolderPlus,Grid2X2,CheckCircle2,Import,Scissors, type LucideIcon} from 'lucide-react-native';
import {C} from './src/theme';
import {Photo,Edit,Settings,Recipe,Album,defaults,freshEdit,addStep,builtInRecipes,uid,cropSize} from './src/model';
import {Library,blank,load,store,importOne,ImportItem,demoItems,deletePhoto} from './src/storage';
import {PhotoRender,renderFile} from './src/engine';
import {Editor} from './src/Editor';
import {Brand,Txt,Button,IconButton,Header,Row,Group,Sheet,Chips,Control,Segments,Toggle,TabBar,s} from './src/ui';
type Screen='welcome'|'library'|'editor'|'importConfirm'|'importing'|'importDone'|'export'|'history'|'settings'|'preferences'|'color'|'exportSettings'|'about'|'license';
type LibraryTab='Fotos'|'Recetas'|'Herramientas';
const gridGap=5;
const recipeThumbs=[require('./assets/coast.jpg'),require('./assets/waves.jpg'),require('./assets/city.jpg'),require('./assets/mountain.jpg')];
const toolItems:{name:string;panel:string;icon:LucideIcon}[]=[{name:'Recortar',panel:'Recortar',icon:Crop},{name:'Rotar',panel:'Recortar',icon:RotateCcw},{name:'Perspectiva',panel:'Perspectiva',icon:ScanLine},{name:'Enderezar',panel:'Recortar',icon:Focus},{name:'Grano',panel:'Grano',icon:Circle},{name:'Viñeta',panel:'Viñeta',icon:Frame},{name:'Nitidez',panel:'Detalles',icon:Triangle},{name:'Desenfoque',panel:'Detalles',icon:Droplets}];
const err=(e:unknown)=>e instanceof Error?e.message:String(e);
function Root(){
 const [db,setDB]=useState<Library>(blank);const [loaded,setLoaded]=useState(false);
 const [screen,setScreen]=useState<Screen>('welcome');const [tab,setTab]=useState<LibraryTab>('Fotos');
 const [section,setSection]=useState('Recientes');const [album,setAlbum]=useState<string|null>(null);
 const [selected,setSelected]=useState<string[]>([]);const [selection,setSelection]=useState(false);
 const [importMenu,setImportMenu]=useState(false);const [batchMenu,setBatchMenu]=useState(false);const [albumMenu,setAlbumMenu]=useState(false);
 const [pending,setPending]=useState<ImportItem[]>([]);const [progress,setProgress]=useState(0);const [imported,setImported]=useState(0);const cancelImport=useRef(false);
 const [current,setCurrent]=useState<string|null>(null);const [initialPanel,setInitialPanel]=useState<string|undefined>();
 const [editorVersion,setEditorVersion]=useState(0);const [recipeDraft,setRecipeDraft]=useState<Edit|null>(null);const [recipeName,setRecipeName]=useState('');const [recipeFor,setRecipeFor]=useState<Recipe|null>(null);
 const [recipeTab,setRecipeTab]=useState('Mis recetas');const [recipeMenu,setRecipeMenu]=useState(false);const [nameModal,setNameModal]=useState<'album'|'recipe'|null>(null);const [newName,setNewName]=useState('');
 const [opts,setOpts]=useState<Settings>(defaults);const [exportIds,setExportIds]=useState<string[]>([]);const [exportBusy,setExportBusy]=useState(false);
 const [historyIndex,setHistoryIndex]=useState<number|null>(null);const [chooseTool,setChooseTool]=useState<string|null>(null);
 const [busyDemo,setBusyDemo]=useState(false);
 const {width}=useWindowDimensions();
 const active=db.photos.find(p=>p.id===current);
 const recipes=[...db.recipes,...builtInRecipes];
 const settings=db.settings;
 const dbRef=useRef(db);dbRef.current=db;
 useEffect(()=>{load().then(data=>{setDB(data);setScreen(data.onboarded?'library':'welcome');setLoaded(true);}).catch(()=>{setLoaded(true);Alert.alert('No se pudo leer la biblioteca','Puedes importar de nuevo tus fotografías.');});},[]);
 useEffect(()=>{if(loaded)store(db).catch(e=>console.warn('Granea: error de persistencia',e));},[db,loaded]);
 const update=(delta:Partial<Library>)=>setDB(d=>({...d,...delta}));
 const markOnboard=()=>{update({onboarded:true});setScreen('library');};
 const buzz=()=>{if(settings.haptics&&Platform.OS==='android')Vibration.vibrate(8);};
 const openPhoto=(id:string,panel?:string)=>{setCurrent(id);setInitialPanel(panel);setEditorVersion(v=>v+1);setScreen('editor');buzz();};
 function savePhoto(photo:Photo){setDB(d=>({...d,photos:d.photos.map(p=>p.id===photo.id?{...photo,favorite:p.favorite,albumId:p.albumId}:p)}));}
 const toggleFavorite=(id:string)=>setDB(d=>({...d,photos:d.photos.map(p=>p.id===id?{...p,favorite:!p.favorite}:p)}));
 const backLibrary=()=>{setScreen('library');setInitialPanel(undefined);};
 const goBack=()=>{switch(screen){case 'editor':return false;case 'export':setScreen(current?'editor':'library');break;case 'history':setScreen('editor');break;case 'preferences':case 'color':case 'exportSettings':case 'about':setScreen('settings');break;case 'license':setScreen('about');break;case 'importConfirm':case 'importDone':case 'settings':backLibrary();break;case 'importing':cancelImport.current=true;break;default:return false;}return true;};
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',goBack);return()=>sub.remove();},[screen,current]);
 async function pick(source:string){
  setImportMenu(false);try{
   if(source==='files'){
    const r=await DocumentPicker.getDocumentAsync({type:'image/*',multiple:true,copyToCacheDirectory:true});
    if(!r.canceled)confirm(r.assets.map(a=>({uri:a.uri,name:a.name})));
   }else if(source==='camera'){
    const permission=await ImagePicker.requestCameraPermissionsAsync();if(!permission.granted)throw new Error('Permite el acceso a la cámara en los ajustes del dispositivo.');
    const r=await ImagePicker.launchCameraAsync({mediaTypes:['images'],quality:1,base64:false});if(!r.canceled)confirm(r.assets.map(a=>({uri:a.uri,name:a.fileName??undefined,width:a.width,height:a.height})));
   }else{
    const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsMultipleSelection:true,orderedSelection:true,quality:1,selectionLimit:0});
    if(!r.canceled)confirm(r.assets.map(a=>({uri:a.uri,name:a.fileName??undefined,width:a.width,height:a.height})));
   }
  }catch(e){Alert.alert('No se pudieron importar fotos',err(e));}
 }
 function confirm(items:ImportItem[]){if(!items.length)return;setPending(items);setProgress(0);setScreen('importConfirm');}
 async function performImport(items:ImportItem[]=pending){
  if(!items.length)return;
  update({onboarded:true});setProgress(0);setScreen('importing');cancelImport.current=false;
  const results:Photo[]=[];const failures:string[]=[];
  for(const item of items){
   if(cancelImport.current)break;
   try{const p=await importOne(item);results.push(album?{...p,albumId:album}:p);}catch(e){failures.push(err(e));}
   setProgress(v=>v+1);
  }
  setDB(d=>({...d,onboarded:true,photos:[...results,...d.photos]}));setImported(results.length);setPending([]);
  if(failures.length)Alert.alert('Importación parcial',`${failures.length} fotos no se pudieron abrir. ${failures[0]}`);
  setScreen(results.length?'importDone':'library');
 }
 async function demo(){if(busyDemo)return;setBusyDemo(true);try{markOnboard();confirm(await demoItems());}catch(e){Alert.alert('Fotos de ejemplo',err(e));}finally{setBusyDemo(false);}}
 function setPref(delta:Partial<Settings>){setDB(d=>({...d,settings:{...d.settings,...delta}}));}
 function selectionToggle(id:string){setSelected(a=>a.includes(id)?a.filter(x=>x!==id):[...a,id]);}
 function finishSelection(){setSelection(false);setSelected([]);}
 function choosePhotosForRecipe(recipe:Recipe){setRecipeFor(recipe);setTab('Fotos');setSection('Recientes');setAlbum(null);setSelection(true);setSelected([]);}
 function applyRecipe(recipe:Recipe,ids:string[]){
  setDB(d=>({...d,photos:d.photos.map(p=>ids.includes(p.id)?addStep(p,{...recipe.edit,crop:p.edit.crop,rotation:p.edit.rotation,flip:p.edit.flip,straighten:p.edit.straighten,perspective:p.edit.perspective},'Receta · '+recipe.name):p)}));finishSelection();setRecipeFor(null);setBatchMenu(false);buzz();
 }
 function removeSelected(){
  Alert.alert('Eliminar fotos',`Se eliminarán ${selected.length} proyectos de Granea, no las fotos de tu dispositivo.`,[{text:'Cancelar',style:'cancel'},{text:'Eliminar',style:'destructive',onPress:()=>{db.photos.filter(p=>selected.includes(p.id)).forEach(deletePhoto);setDB(d=>({...d,photos:d.photos.filter(p=>!selected.includes(p.id))}));finishSelection();setBatchMenu(false);}}]);
 }
 function showExport(ids:string[],photo?:Photo){if(photo)savePhoto(photo);setInitialPanel(undefined);setOpts({...settings});setExportIds(ids);setScreen('export');}
 async function exportPhotos(share=false){
  if(exportBusy)return;setExportBusy(true);try{
   const photos=dbRef.current.photos.filter(p=>exportIds.includes(p.id));
   if(!photos.length)throw new Error('No hay fotos seleccionadas.');
   if(share&&photos.length!==1)throw new Error('Usa Guardar en el dispositivo para exportar varias fotos.');
   if(!share){const permission=await MediaLibrary.requestPermissionsAsync(true,['photo']);if(!permission.granted)throw new Error('Permite guardar fotos en los ajustes del dispositivo.');}
   let done=0;
   for(const photo of photos){const uri=await renderFile(photo,photo.edit,opts);if(share){if(!await Sharing.isAvailableAsync())throw new Error('Compartir no está disponible.');await Sharing.shareAsync(uri,{mimeType:opts.format==='PNG'?'image/png':'image/jpeg',dialogTitle:'Compartir foto'});}else{await MediaLibrary.Asset.create(uri);done++;}}
   if(!share){buzz();Alert.alert('Exportación completada',`${done} ${done===1?'foto guardada':'fotos guardadas'} en tu dispositivo.`);}
  }catch(e){Alert.alert('No se pudo exportar',err(e));}finally{setExportBusy(false);}
 }
 function createName(){
  if(!newName.trim())return;const name=newName.trim();
  if(nameModal==='album'){const id=uid();setDB(d=>({...d,albums:[...d.albums,{id,name}],photos:d.photos.map(p=>selected.includes(p.id)?{...p,albumId:id}:p)}));setSection('Álbumes');setAlbum(id);finishSelection();}
  else if(recipeDraft){update({recipes:[{id:uid(),name,description:'Receta personalizada',edit:recipeDraft,image:active?.preview},...db.recipes]});setRecipeDraft(null);}
  setNameModal(null);setNewName('');buzz();
 }
 function saveRecipe(edit:Edit){setRecipeDraft(edit);setNameModal('recipe');setNewName('');}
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
 function libraryScreen(){
  const tile=(width-26-gridGap*2)/3;
  return <View style={s.screen}>
   <View style={{paddingHorizontal:17,paddingTop:7,paddingBottom:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>{tab==='Fotos'?<Brand size={33}/>:<Txt weight="600" size={24}>{tab}</Txt>}<View style={{flexDirection:'row'}}>{tab==='Fotos'&&<IconButton icon={selection?X:CheckSquare} label={selection?'Cancelar selección':'Seleccionar fotos'} onPress={()=>{if(selection){finishSelection();setRecipeFor(null);}else setSelection(true);}}/>}{tab==='Recetas'?<IconButton icon={Plus} label="Crear receta" onPress={()=>{if(active)saveRecipe(active.edit);else{Alert.alert('Crea una receta','Abre una foto, ajusta tus tonos y guarda la edición como receta desde el menú del editor.');}}}/>:<IconButton icon={Gear} label="Ajustes" onPress={()=>setScreen('settings')}/>}</View></View>
   {tab==='Fotos'?<>
   <View style={{paddingHorizontal:14,gap:12,paddingBottom:12}}>
    {!selection&&!chooseTool&&<View style={{flexDirection:'row',gap:8}}>{[{name:'Importar',icon:Download,fn:()=>setImportMenu(true)},{name:'Cámara',icon:Camera,fn:()=>pick('camera')},{name:'Lote',icon:Layers,fn:()=>{setSelection(true);}}].map(({name,icon:Icon,fn})=><Pressable key={name} onPress={fn} style={{flex:1,borderRadius:12,borderColor:C.line,borderWidth:1,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',paddingVertical:13,gap:7}}><Icon size={22} color={C.sand} strokeWidth={1.6}/><Txt size={12}>{name}</Txt></Pressable>)}</View>}
    {selection?<View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Txt weight="600">{selectedRecipe?'Aplicar '+selectedRecipe.name:selected.length+' seleccionadas'}</Txt><Pressable onPress={()=>setSelected(showing.map(p=>p.id))}><Txt color={C.sand} size={13}>Seleccionar todo</Txt></Pressable></View>:chooseTool?<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Txt>Elige una foto · {chooseTool}</Txt><IconButton icon={X} label="Cancelar herramienta" onPress={()=>setChooseTool(null)}/></View>:<Segments items={['Recientes','Álbumes','Favoritas']} value={section} onChange={v=>{setSection(v);setAlbum(null);}} underline/>}
   </View>
   {section==='Álbumes'&&!album&&!selection?<ScrollView style={{flex:1}} contentContainerStyle={{padding:14,gap:9}}><View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Txt size={18} weight="600">Álbumes</Txt><IconButton icon={Plus} label="Crear álbum" onPress={()=>{setNameModal('album');setNewName('');}}/></View>{db.albums.length===0?<View style={{padding:24,alignItems:'center',gap:13}}><FolderOpen size={46} color={C.faint}/><Txt color={C.muted}>Organiza tus fotografías en álbumes.</Txt><Button onPress={()=>{setNameModal('album');setNewName('');}} secondary>Crear álbum</Button></View>:db.albums.map(a=>{const photos=db.photos.filter(p=>p.albumId===a.id);return <Pressable key={a.id} onPress={()=>setAlbum(a.id)} style={{flexDirection:'row',alignItems:'center',gap:12,padding:9,backgroundColor:C.surface,borderRadius:12}}>{photos[0]?<Image source={{uri:photos[0].preview}} style={{width:70,height:65,borderRadius:6}}/>:<View style={{width:70,height:65,backgroundColor:C.raised,borderRadius:6,alignItems:'center',justifyContent:'center'}}><Folder size={28} color={C.sand}/></View>}<View style={{flex:1,gap:5}}><Txt weight="600">{a.name}</Txt><Txt size={12} color={C.muted}>{photos.length} fotos</Txt></View><ChevronRight color={C.muted}/></Pressable>})}</ScrollView>:<>
   {album&&<View style={{flexDirection:'row',alignItems:'center',paddingHorizontal:12}}><IconButton icon={ArrowLeft} label="Volver a álbumes" onPress={()=>setAlbum(null)}/><Txt weight="600">{db.albums.find(a=>a.id===album)?.name}</Txt></View>}
   {showing.length? <><View style={{paddingHorizontal:14,paddingBottom:8,flexDirection:'row',justifyContent:'space-between'}}><Txt size={13} color={C.muted}>{showing.length} {showing.length===1?'foto':'fotos'}</Txt><Txt size={12} color={C.muted}>Orden: Recientes</Txt></View><FlatList data={showing} keyExtractor={p=>p.id} numColumns={3} renderItem={({item})=>photoTile(item,tile)} columnWrapperStyle={{gap:gridGap}} contentContainerStyle={{paddingHorizontal:13,gap:gridGap,paddingBottom:20}} showsVerticalScrollIndicator={false} initialNumToRender={12} maxToRenderPerBatch={9} windowSize={5}/></>:<View style={{flex:1,alignItems:'center',justifyContent:'center',paddingHorizontal:36,gap:15}}><Images color={C.faint} size={58} strokeWidth={1.2}/><Txt size={20} weight="600" style={{textAlign:'center'}}>{section==='Favoritas'?'Aún no tienes favoritas':'Tu biblioteca está vacía'}</Txt><Txt color={C.muted} style={{textAlign:'center',lineHeight:22}}>Importa fotos para empezar a editar y organizarlas.</Txt><Button onPress={()=>setImportMenu(true)} style={{alignSelf:'stretch'}} icon={Picture}>Importar fotos</Button>{db.photos.length===0&&<Pressable onPress={demo}><Txt color={C.sand} size={13}>Explorar con fotos de ejemplo</Txt></Pressable>}</View>}</>}
   {selection&&<View style={{padding:13,flexDirection:'row',gap:9,borderTopWidth:1,borderColor:C.line}}><Button secondary style={{flex:1}} onPress={()=>{finishSelection();setRecipeFor(null)}}>Cancelar</Button><Button disabled={!selected.length} style={{flex:1}} onPress={()=>selectedRecipe?applyRecipe(selectedRecipe,selected):setBatchMenu(true)}>{selectedRecipe?'Aplicar receta':'Acciones ('+selected.length+')'}</Button></View>}
   </>:tab==='Recetas'?<ScrollView contentContainerStyle={{padding:16,gap:12}}><Segments items={['Mis recetas','Descubrir']} value={recipeTab} onChange={setRecipeTab}/>{(recipeTab==='Mis recetas'?db.recipes:builtInRecipes).length===0&&<View style={{padding:25,gap:15,alignItems:'center'}}><Bookmark color={C.faint} size={43}/><Txt weight="600">Tu estilo, guardado.</Txt><Txt color={C.muted} style={{textAlign:'center'}}>Guarda una edición como receta para volver a usarla en cualquier foto.</Txt><Button secondary onPress={()=>setRecipeTab('Descubrir')}>Descubrir recetas</Button></View>}{(recipeTab==='Mis recetas'?db.recipes:builtInRecipes).map((r,i)=><Pressable key={r.id} onPress={()=>choosePhotosForRecipe(r)} style={{flexDirection:'row',backgroundColor:C.surface,borderRadius:11,padding:7,gap:13,alignItems:'center'}}><Image source={r.image?{uri:r.image}:recipeThumbs[i%4]} style={{width:77,height:74,borderRadius:7}} resizeMode="cover"/><View style={{flex:1,gap:6}}><Txt weight="600">{r.name}</Txt><Txt size={12} color={C.muted}>{r.description}</Txt></View><IconButton icon={Ellipsis} label="Opciones de receta" onPress={()=>Alert.alert(r.name,'Aplica esta receta a una o varias fotos.',[{text:'Cancelar'},{text:'Usar receta',onPress:()=>choosePhotosForRecipe(r)},...(db.recipes.some(x=>x.id===r.id)?[{text:'Eliminar',style:'destructive' as const,onPress:()=>update({recipes:db.recipes.filter(x=>x.id!==r.id)})}]:[])])}/></Pressable>)}</ScrollView>:<ScrollView contentContainerStyle={{padding:16,flexDirection:'row',flexWrap:'wrap',gap:10}}>{toolItems.map(({name,panel,icon:Icon})=><Pressable key={name} onPress={()=>{setChooseTool(panel);setTab('Fotos');setSection('Recientes');setAlbum(null);}} style={{width:(width-42)/2,aspectRatio:1.6,borderRadius:13,borderColor:C.line,borderWidth:1,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',gap:10}}><Icon size={29} strokeWidth={1.5} color={C.sand}/><Txt>{name}</Txt></Pressable>)}</ScrollView>}
   <TabBar active={tab} items={[{name:'Fotos',icon:Picture},{name:'Importar',icon:Plus,action:true},{name:'Recetas',icon:Bookmark},{name:'Herramientas',icon:SlidersHorizontal}]} onChange={v=>{if(v==='Importar')setImportMenu(true);else{setTab(v as LibraryTab);finishSelection();setRecipeFor(null);setChooseTool(null);}}}/>
  </View>;
 }
 function welcome(){return <View style={{flex:1,backgroundColor:C.bg}}><ImageBackground source={require('./assets/cover.jpg')} resizeMode="cover" style={{flex:1}}><LinearGradient colors={['#11111025','#11111010','#11111099','#111110']} locations={[0,.45,.72,1]} style={StyleSheet.absoluteFill}/><View style={{flex:1,padding:25,justifyContent:'space-between'}}><View style={{marginTop:80,alignItems:'center',gap:8}}><Brand size={65}/><Txt size={17} color={C.sand}>Editor de fotos.</Txt></View><View style={{gap:18,paddingBottom:19}}><Txt size={16} style={{textAlign:'center',lineHeight:24}}>Edición profesional.{"\n"}Filtros con carácter.{"\n"}Totalmente gratis.</Txt><Button icon={ArrowRight} onPress={()=>{markOnboard();setImportMenu(true)}}>Comenzar</Button><Pressable onPress={markOnboard} style={{alignItems:'center',padding:8}}><Txt color={C.sand}>Ver biblioteca</Txt></Pressable><Txt size={11} color={C.muted} style={{textAlign:'center'}}>De evuo.</Txt></View></View></ImageBackground></View>}
 function importScreen(){
  if(screen==='importConfirm')return <View style={s.screen}><Header title={'Importar '+pending.length+' fotos'} back={()=>setScreen('library')}/><View style={{flex:1,alignItems:'center',justifyContent:'center',gap:22,padding:25}}><View style={{height:265,width:230,alignItems:'center',justifyContent:'center'}}>{pending.slice(0,3).reverse().map((p,i)=><Image key={p.uri+i} source={{uri:p.uri}} style={{width:166,height:218,borderRadius:10,position:'absolute',transform:[{rotate:(i-1)*8+'deg'},{translateX:(i-1)*20}],borderWidth:1,borderColor:C.line}} resizeMode="cover"/>)}</View><Txt size={19} weight="600">Vas a importar {pending.length} {pending.length===1?'foto':'fotos'}</Txt><Txt color={C.muted} style={{textAlign:'center'}}>Se guardarán de forma privada en tu biblioteca local.</Txt></View><View style={{padding:20}}><Button onPress={()=>performImport()}>Importar</Button></View></View>;
  if(screen==='importing')return <View style={{flex:1,padding:25,justifyContent:'center',gap:25,alignItems:'center'}}><View style={{height:112,width:112,borderRadius:56,borderWidth:4,borderColor:C.line,borderTopColor:C.sand,alignItems:'center',justifyContent:'center'}}><Picture size={36} color={C.sand} strokeWidth={1.5}/></View><Txt size={18} weight="600">Importando fotos…</Txt><Txt color={C.muted}>{progress} de {pending.length}</Txt><View style={{width:'80%',height:4,backgroundColor:C.line,borderRadius:8}}><View style={{width:((progress/Math.max(1,pending.length))*100)+'%',height:4,borderRadius:8,backgroundColor:C.sand}}/></View><Button secondary style={{width:'100%',marginTop:15}} onPress={()=>{cancelImport.current=true;}}>Cancelar</Button></View>;
  return <View style={{flex:1,padding:26,justifyContent:'center',alignItems:'center',gap:17}}><View style={{width:82,height:82,backgroundColor:C.olive,borderRadius:45,alignItems:'center',justifyContent:'center'}}><Check size={41} color={C.sand}/></View><Txt size={22} weight="600">{imported} {imported===1?'foto importada':'fotos importadas'}</Txt><Txt color={C.muted} style={{textAlign:'center'}}>Ya puedes editarlas, organizarlas y usar tus recetas.</Txt><Button style={{width:'100%',marginTop:20}} onPress={()=>{setScreen('library');setTab('Fotos')}}>Ver en la biblioteca</Button><Pressable onPress={()=>{setScreen('library');setImportMenu(true)}} style={{padding:12}}><Txt color={C.sand}>Importar más</Txt></Pressable></View>
 }
 const exportConfig=(value:Settings,change:(v:Partial<Settings>)=>void)=><View style={{gap:19}}><View style={{gap:9}}><Txt weight="600" size={14}>Formato</Txt><Segments items={['JPEG','PNG']} value={value.format} onChange={v=>change({format:v as Settings['format']})}/></View><View style={{gap:9}}><Txt weight="600" size={14}>Resolución</Txt><Segments items={['Original','Alta','Media']} value={value.size} onChange={v=>change({size:v as Settings['size']})}/><Txt size={12} color={C.muted}>{value.size==='Alta'?'Hasta 2048 px':value.size==='Media'?'Hasta 1280 px':'Conservar dimensiones de origen, tras el recorte.'}</Txt></View>{value.format==='JPEG'&&<Control name="Calidad" value={value.quality} onChange={quality=>change({quality})} min={1} max={100} format={v=>v+'%'}/>}<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderTopWidth:1,borderColor:C.line,paddingVertical:13}}><Txt>Marca de agua</Txt><Txt color={C.sand}>Nunca</Txt></View></View>;
 function exportScreen(){
  const p=db.photos.find(x=>x.id===exportIds[0]);const r=p?cropSize(p.width,p.height,p.edit):null;
  return <View style={s.screen}><Header title="Exportar" back={goBack}/><ScrollView contentContainerStyle={{padding:20,gap:23}}>{p&&<View style={{flexDirection:'row',alignItems:'center',gap:14}}><View style={{borderRadius:8,overflow:'hidden'}}><PhotoRender uri={p.preview} edit={p.edit} width={80} height={100} sourceW={p.width} sourceH={p.height}/></View><View style={{gap:6}}><Txt weight="600">{exportIds.length} {exportIds.length===1?'foto':'fotos'}</Txt>{r&&exportIds.length===1&&<Txt size={13} color={C.muted}>{Math.round(r.w)} × {Math.round(r.h)} px</Txt>}<Txt size={12} color={C.muted}>Procesamiento local</Txt></View></View>}{exportConfig(opts,v=>setOpts(o=>({...o,...v})))}<Txt size={12} color={C.muted}>La exportación crea una copia sin modificar el archivo original.</Txt>{p&&exportIds.length===1&&<Group><Row title="Guardar como receta" icon={Bookmark} onPress={()=>saveRecipe(p.edit)}/></Group>}</ScrollView><View style={{padding:19,gap:10}}>{exportBusy?<View style={{padding:12,alignItems:'center',gap:8}}><ActivityIndicator color={C.sand}/><Txt color={C.muted}>Procesando imagen…</Txt></View>:<><Button icon={Download} onPress={()=>exportPhotos()}>Guardar en el dispositivo</Button>{exportIds.length===1&&<Button secondary icon={Share2} onPress={()=>exportPhotos(true)}>Compartir…</Button>}</>}</View></View>;
 }
 function historyScreen(){if(!active)return libraryScreen();const h=[...active.history].reverse();return <View style={s.screen}><Header title="Historial de edición" back={goBack}/><ScrollView contentContainerStyle={{padding:16,gap:6}}>{h.map((step,i)=><Pressable key={step.time+':'+i} onPress={()=>setHistoryIndex(i)} style={{flexDirection:'row',alignItems:'center',padding:10,backgroundColor:(historyIndex??0)===i?C.raised:C.surface,borderRadius:8,gap:12}}><View style={{borderRadius:5,overflow:'hidden'}}><PhotoRender uri={active.preview} edit={step.edit} width={46} height={56} sourceW={active.width} sourceH={active.height}/></View><View style={{flex:1,gap:5}}><Txt>{i===0?'Estado actual':step.name}</Txt><Txt color={C.muted} size={12}>{new Date(step.time).toLocaleString()}</Txt></View>{(historyIndex??0)===i&&<Check size={18} color={C.sand}/>}</Pressable>)}</ScrollView><View style={{padding:18}}><Button onPress={()=>{const step=h[historyIndex??0];savePhoto(addStep(active,step.edit,'Restaurar · '+step.name));setHistoryIndex(null);setEditorVersion(v=>v+1);setScreen('editor')}}>Restaurar a este punto</Button></View></View>}
 function settingsScreen(){
  const title={settings:'Ajustes',preferences:'Preferencias',color:'Gestión del color',exportSettings:'Exportación',about:'Acerca de Granea',license:'Código abierto'}[screen as 'settings'];
  return <View style={s.screen}><Header title={title} back={goBack}/><ScrollView contentContainerStyle={{padding:18,gap:17}}>
  {screen==='settings'&&<><Group><Row title="Preferencias" icon={Gear} onPress={()=>setScreen('preferences')}/><Row title="Gestión del color" icon={Palette} onPress={()=>setScreen('color')}/><Row title="Exportación" icon={Download} onPress={()=>setScreen('exportSettings')}/><Row title="Historial de edición" icon={History} onPress={()=>{if(active)setScreen('history');else Alert.alert('Historial de edición','Abre una foto para acceder a su historial.')}}/><Row title="Acerca de Granea" icon={Info} onPress={()=>setScreen('about')}/><Row title="Código abierto" icon={Code2} onPress={()=>setScreen('license')} divider={false}/></Group><View style={{marginTop:30}}><Brand size={27}/><Txt size={12} color={C.muted}>v0.1.0 · De evuo.</Txt></View></>}
  {screen==='preferences'&&<><Txt weight="600">Apariencia</Txt><Group><Row title="Modo oscuro" right={<Check size={18} color={C.sand}/>}/></Group><Group><Row title="Idioma" right={<Txt color={C.muted}>Español</Txt>}/><Row title="Mostrar información de la foto" right={<Toggle value={settings.info} onChange={info=>setPref({info})}/>}/><Row title="Vibración al editar" right={<Toggle value={settings.haptics} onChange={haptics=>setPref({haptics})}/>}/></Group><Txt size={12} color={C.muted}>Las fotos y las recetas se guardan en este dispositivo.</Txt></>}
  {screen==='color'&&<><Txt weight="600">Perfil de color</Txt><Group><Row title="sRGB (recomendado)" right={<Check size={18} color={C.sand}/>}/></Group><Txt size={13} color={C.muted}>El motor de esta versión trabaja en sRGB con exportación de 8 bits. Display P3, Adobe RGB y 16 bits aún no están disponibles.</Txt><Txt weight="600">Profundidad de color</Txt><Group><Row title="8 bits por canal" right={<Check size={18} color={C.sand}/>}/></Group></>}
  {screen==='exportSettings'&&exportConfig(settings,setPref)}
  {screen==='about'&&<><View style={{alignItems:'center',gap:12,padding:24}}><Brand size={54}/><Txt>v0.1.0</Txt><Txt color={C.muted} style={{textAlign:'center'}}>Editor de fotos libre y de código abierto. Sin suscripción, sin anuncios y sin marca de agua.</Txt></View><Group><Row title="Licencia" icon={Code2} right={<Txt color={C.muted}>MIT</Txt>} onPress={()=>setScreen('license')}/><Row title="Privacidad" icon={Info} onPress={()=>Alert.alert('Privacidad','Granea no tiene backend, cuenta, anuncios ni telemetría. Tus fotos se guardan localmente.')}/></Group></>}
  {screen==='license'&&<><Brand size={33}/><Txt weight="600">Licencia MIT</Txt><Txt color={C.muted}>El código fuente de Granea se entrega bajo la licencia MIT. Conserva el aviso de copyright y la licencia cuando redistribuyas el software. Las dependencias conservan sus propias licencias.</Txt><Group><Row title="Expo + React Native"/><Row title="React Native Skia"/><Row title="Lucide Icons"/><Row title="React Native SVG"/></Group></>}
  </ScrollView></View>;
 }
 if(!loaded)return <SafeAreaView style={{flex:1,backgroundColor:C.bg,justifyContent:'center',alignItems:'center'}}><Brand size={51}/><ActivityIndicator color={C.sand} style={{marginTop:20}}/></SafeAreaView>;
 return <SafeAreaView style={s.screen} edges={['top','bottom']}><StatusBar style="light"/>
 {screen==='welcome'?welcome():screen==='library'?libraryScreen():screen==='editor'&&active?<View style={{flex:1}}>{settings.info&&<Txt size={11} color={C.muted} style={{textAlign:'center',paddingVertical:3}}>{active.name} · {active.width} × {active.height}</Txt>}<Editor key={active.id+editorVersion} photo={active} initialPanel={initialPanel as any} onSave={savePhoto} onBack={backLibrary} onExport={p=>showExport([p.id],p)} onRecipe={saveRecipe} onHistory={p=>{savePhoto(p);setHistoryIndex(null);setScreen('history')}} onFavorite={()=>toggleFavorite(active.id)}/></View>:screen.startsWith('import')?importScreen():screen==='export'?exportScreen():screen==='history'?historyScreen():settingsScreen()}
 <Sheet visible={importMenu} title="Importar fotos" onClose={()=>setImportMenu(false)}><Group><Row title="Desde el dispositivo" icon={Picture} onPress={()=>pick('device')}/><Row title="Desde un álbum" icon={Folder} onPress={()=>pick('album')}/><Row title="Desde archivos" icon={FolderOpen} onPress={()=>pick('files')}/><Row title="Hacer una foto" icon={Camera} onPress={()=>pick('camera')}/><Row title="Fotos de ejemplo" icon={Images} onPress={()=>{setImportMenu(false);demo();}} divider={false}/></Group></Sheet>
 <Sheet visible={batchMenu} title={selected.length+' fotos seleccionadas'} onClose={()=>setBatchMenu(false)}><Group><Row title="Exportar lote" icon={Download} onPress={()=>{setBatchMenu(false);setCurrent(null);showExport(selected);}}/><Row title="Añadir a favoritas" icon={Heart} onPress={()=>{setDB(d=>({...d,photos:d.photos.map(p=>selected.includes(p.id)?{...p,favorite:true}:p)}));setBatchMenu(false);finishSelection();}}/><Row title="Mover a álbum" icon={FolderPlus} onPress={()=>{setBatchMenu(false);setAlbumMenu(true);}}/><Row title="Aplicar receta" icon={Bookmark} onPress={()=>{setBatchMenu(false);setRecipeMenu(true);}}/><Row title="Eliminar de Granea" icon={Trash2} onPress={removeSelected}/></Group></Sheet>
 <Sheet visible={recipeMenu} title="Aplicar receta" onClose={()=>setRecipeMenu(false)}><ScrollView style={{maxHeight:360}}><Group>{recipes.map(r=><Row key={r.id} title={r.name} subtitle={r.description} icon={Bookmark} onPress={()=>{setRecipeMenu(false);applyRecipe(r,selected);}}/>)}</Group></ScrollView></Sheet>
 <Sheet visible={albumMenu} title="Mover a álbum" onClose={()=>setAlbumMenu(false)}><Group>{db.albums.map(a=><Row key={a.id} title={a.name} icon={Folder} onPress={()=>{setDB(d=>({...d,photos:d.photos.map(p=>selected.includes(p.id)?{...p,albumId:a.id}:p)}));setAlbumMenu(false);finishSelection();}}/>)}<Row title="Sin álbum" icon={FolderOpen} onPress={()=>{setDB(d=>({...d,photos:d.photos.map(p=>selected.includes(p.id)?{...p,albumId:undefined}:p)}));setAlbumMenu(false);finishSelection();}}/><Row title="Crear álbum" icon={Plus} onPress={()=>{setAlbumMenu(false);setNameModal('album');setNewName('');}}/></Group></Sheet>
 <Sheet visible={!!nameModal} title={nameModal==='album'?'Nuevo álbum':'Guardar receta'} onClose={()=>setNameModal(null)}><TextInput placeholder={nameModal==='album'?'Nombre del álbum':'Nombre de la receta'} placeholderTextColor={C.faint} autoFocus value={newName} onChangeText={setNewName} style={s.textInput}/><View style={{height:14}}/><Button disabled={!newName.trim()} onPress={createName}>Guardar</Button></Sheet>
 </SafeAreaView>;
}
export default function App(){const [fonts,error]=useFonts({InstrumentSerif_400Regular,Inter_400Regular,Inter_600SemiBold});if(!fonts&&!error)return <View style={{flex:1,backgroundColor:C.bg,justifyContent:'center',alignItems:'center'}}><ActivityIndicator color={C.sand}/></View>;return <SafeAreaProvider><Root/></SafeAreaProvider>;}
