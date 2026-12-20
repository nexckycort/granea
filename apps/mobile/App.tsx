import {exportMotionGif} from './src/exportMotionGif';
import {exportBatch} from './src/exportBatch';
import {AnalogCameraScreen} from './src/AnalogCameraScreen';
import {makeNegative} from './src/analogCamera';
import {useEffect,useRef,useState} from 'react';
import {View,Pressable,ScrollView,Alert,TextInput,ActivityIndicator,BackHandler,Platform,Vibration} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import {useFonts} from 'expo-font';
import {InstrumentSerif_400Regular} from '@expo-google-fonts/instrument-serif/400Regular';
import {Inter_400Regular} from '@expo-google-fonts/inter/400Regular';
import {Inter_600SemiBold} from '@expo-google-fonts/inter/600SemiBold';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import {ImageIcon,Images,Plus,Camera,Folder,FolderOpen,Heart,Check,Download,Share2,Bookmark,Trash2,FolderPlus} from 'lucide-react-native';
import {C} from './src/theme';
import {defaults,addStep,applyPhotoRecipe,builtInRecipes,uid,cropSize,type Photo,type Edit,type Settings,type Recipe} from './src/model';
import {importOne,demoItems,recipeThumbnail,type Library,type ImportItem} from './src/storage';
import {useLibrary} from './src/useLibrary';
import {PhotoRender} from './src/engine';
import {Editor, type Panel} from './src/Editor';
import {Brand,Txt,Button,Header,Row,Group,Sheet,s} from './src/ui';
import { LanguageProvider, useTranslation } from './src/localization/LanguageProvider';
import { historyLabel } from './src/localization/copy';
import { LibraryScreen, type LibraryTab } from './src/LibraryScreen';
import { ImportScreen, WelcomeScreen } from './src/ImportScreens';
import { ExportConfig, SettingsScreen, type SettingsRoute } from './src/SettingsScreen';
type Screen='welcome'|'analogCamera'|'library'|'editor'|'importConfirm'|'importing'|'importDone'|'export'|'history'|SettingsRoute;
function Root(){
 const t = useTranslation();
 const err = (error: unknown) => t(error instanceof Error ? error.message : String(error));
 const [screen,setScreen]=useState<Screen>('welcome');const [tab,setTab]=useState<LibraryTab>('Fotos');
 const {db,setDB,loaded,readOnly}=useLibrary(t,data=>setScreen(data.onboarded?'library':'welcome'));
 const [section,setSection]=useState('Recientes');const [album,setAlbum]=useState<string|null>(null);
 const [selected,setSelected]=useState<string[]>([]);const [selection,setSelection]=useState(false);
 const [importMenu,setImportMenu]=useState(false);const [batchMenu,setBatchMenu]=useState(false);const [albumMenu,setAlbumMenu]=useState(false);
 const [pending,setPending]=useState<ImportItem[]>([]);const [progress,setProgress]=useState(0);const [imported,setImported]=useState(0);const cancelImport=useRef(false);
 const [current,setCurrent]=useState<string|null>(null);const [initialPanel,setInitialPanel]=useState<Panel>();
 const [editorVersion,setEditorVersion]=useState(0);const [recipeDraft,setRecipeDraft]=useState<Edit|null>(null);const [recipeFor,setRecipeFor]=useState<Recipe|null>(null);
 const [recipeMenu,setRecipeMenu]=useState(false);const [nameModal,setNameModal]=useState<'album'|'recipe'|null>(null);const [newName,setNewName]=useState('');
 const [opts,setOpts]=useState<Settings>(defaults);const [exportIds,setExportIds]=useState<string[]>([]);const [exportBusy,setExportBusy]=useState(false);const [exportProgress,setExportProgress]=useState(0);const exportJob=useRef<AbortController|null>(null);
 const [historyIndex,setHistoryIndex]=useState<number|null>(null);const [chooseTool,setChooseTool]=useState<Panel>(null);
 const [busyDemo,setBusyDemo]=useState(false);
 const active=db.photos.find(p=>p.id===current);
 const recipes=[...db.recipes,...builtInRecipes];
 const settings=db.settings;
 const update=(delta:Partial<Library>)=>setDB(d=>({...d,...delta}));
 const markOnboard=()=>{update({onboarded:true});setScreen('library');};
 const buzz=()=>{if(settings.haptics&&Platform.OS==='android')Vibration.vibrate(8);};
 const openPhoto=(id:string,panel?:Panel)=>{setCurrent(id);setInitialPanel(panel);setEditorVersion(v=>v+1);setScreen('editor');buzz();};
 function savePhoto(photo:Photo){setDB(d=>({...d,photos:d.photos.map(p=>p.id===photo.id?{...photo,favorite:p.favorite,albumId:p.albumId}:p)}));}
 const toggleFavorite=(id:string)=>setDB(d=>({...d,photos:d.photos.map(p=>p.id===id?{...p,favorite:!p.favorite}:p)}));
 const backLibrary=()=>{setScreen('library');setInitialPanel(undefined);};
 const goBack=()=>{switch(screen){case 'editor':return false;case 'export':if(exportJob.current){exportJob.current.abort();break;}setScreen(current?'editor':'library');break;case 'history':setScreen('editor');break;case 'preferences':case 'color':case 'exportSettings':case 'about':setScreen('settings');break;case 'license':setScreen('about');break;case 'analogCamera':case 'importConfirm':case 'importDone':case 'settings':backLibrary();break;case 'importing':cancelImport.current=true;break;default:return false;}return true;};
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',goBack);return()=>sub.remove();},[screen,current]);
 function importBlocked(){
  if(readOnly)Alert.alert(t('No se pudo leer la biblioteca'),t('Tus datos se conservan. Los cambios no se guardarán hasta que se pueda leer la biblioteca.'));
  return readOnly;
 }
 async function pick(source:string){
  setImportMenu(false);
  if(importBlocked())return;
  try{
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
  }catch(e){Alert.alert(t('No se pudieron importar fotos'),err(e));}
 }
 function confirm(items:ImportItem[]){if(!items.length)return;setPending(items);setProgress(0);setScreen('importConfirm');}
 async function performImport(items:ImportItem[]=pending){
  if(!items.length||importBlocked())return;
  update({onboarded:true});setProgress(0);setScreen('importing');cancelImport.current=false;
  const results:Photo[]=[];const failures:string[]=[];
  for(const item of items){
   if(cancelImport.current)break;
   try{const p=await importOne(item,t);results.push(album?{...p,albumId:album}:p);}catch(e){failures.push(err(e));}
   setProgress(v=>v+1);
  }
  setDB(d=>({...d,onboarded:true,photos:[...results,...d.photos]}));setImported(results.length);setPending([]);
  if(failures.length)Alert.alert(t('Importación parcial'),t(failures.length===1?'No se pudo abrir {count} foto. {error}':'No se pudieron abrir {count} fotos. {error}',{count:failures.length,error:failures[0]}));
  setScreen(results.length?'importDone':'library');
 }
 async function demo(){if(busyDemo)return;setBusyDemo(true);try{markOnboard();confirm(await demoItems(t));}catch(e){Alert.alert(t('Fotos de ejemplo'),err(e));}finally{setBusyDemo(false);}}
 function setPref(delta:Partial<Settings>){setDB(d=>({...d,settings:{...d.settings,...delta}}));}
 function selectionToggle(id:string){setSelected(a=>a.includes(id)?a.filter(x=>x!==id):[...a,id]);}
 function finishSelection(){setSelection(false);setSelected([]);}
 function choosePhotosForRecipe(recipe:Recipe){setRecipeFor(recipe);setTab('Fotos');setSection('Recientes');setAlbum(null);setSelection(true);setSelected([]);}
 function applyRecipe(recipe:Recipe,ids:string[]){
  setDB(d=>({...d,photos:d.photos.map(p=>ids.includes(p.id)?applyPhotoRecipe(p,recipe):p)}));finishSelection();setRecipeFor(null);setBatchMenu(false);buzz();
 }
 function removeSelected(){
  Alert.alert(t('Eliminar fotos'),t(selected.length===1?'Se eliminará {count} proyecto de Granea. La foto original se conservará.':'Se eliminarán {count} proyectos de Granea. Las fotos originales se conservarán.',{count:selected.length}),[{text:t('Cancelar'),style:'cancel'},{text:t('Eliminar'),style:'destructive',onPress:()=>{setDB(d=>({...d,photos:d.photos.filter(p=>!selected.includes(p.id))}));finishSelection();setBatchMenu(false);}}]);
 }
 function showExport(ids:string[],photo?:Photo){if(photo)savePhoto(photo);setInitialPanel(undefined);setOpts({...settings});setExportIds(ids);setScreen('export');}
 async function exportPhotos(share=false,gif=false){
  if(exportJob.current)return;
  const job=new AbortController();exportJob.current=job;setExportBusy(true);setExportProgress(0);
  try{
   const photos=db.photos.filter(photo=>exportIds.includes(photo.id));
   if(gif&&photos.length===1){await exportMotionGif(photos[0],opts,t('Compartir foto animada'),job.signal,setExportProgress);return;}
   const done=await exportBatch({photos,settings:opts,share,shareTitle:t('Compartir foto'),signal:job.signal,onProgress:setExportProgress});
   if(!share){buzz();Alert.alert(t('Exportación completada'),t(done===1?'{count} foto guardada en tu dispositivo.':'{count} fotos guardadas en tu dispositivo.',{count:done}));}
  }catch(error){
   if(!job.signal.aborted)Alert.alert(t('No se pudo exportar'),err(error));
  }finally{exportJob.current=null;setExportBusy(false);}
 }
 function createName(){
  if(!newName.trim())return;const name=newName.trim();
  if(nameModal==='album'){const id=uid();setDB(d=>({...d,albums:[...d.albums,{id,name}],photos:d.photos.map(p=>selected.includes(p.id)?{...p,albumId:id}:p)}));setSection('Álbumes');setAlbum(id);finishSelection();}
  else if(recipeDraft){
   const recipe:Recipe={id:uid(),name,description:'Preset personalizado',edit:recipeDraft};
   setDB(d=>({...d,recipes:[recipe,...d.recipes]}));setRecipeDraft(null);
   if(active)recipeThumbnail(active.preview).then(image=>setDB(d=>({...d,recipes:d.recipes.map(r=>r.id===recipe.id?{...r,image}:r)}))).catch(()=>{});
  }
  setNameModal(null);setNewName('');buzz();
 }
 function saveRecipe(edit:Edit){setRecipeDraft({...edit,composition:undefined});setNameModal('recipe');setNewName('');}
 function exportScreen(){
  const p=db.photos.find(x=>x.id===exportIds[0]);const r=p?cropSize(p.width,p.height,p.edit):null;
  return <View style={s.screen}><Header title={t('Exportar')} back={goBack}/><ScrollView contentContainerStyle={{padding:20,gap:23}}>{p&&<View style={{flexDirection:'row',alignItems:'center',gap:14}}><View style={{borderRadius:8,overflow:'hidden'}}><PhotoRender uri={p.preview} edit={p.edit} width={80} height={100} sourceW={p.width} sourceH={p.height}/></View><View style={{gap:6}}><Txt weight="600">{t(exportIds.length===1?'{count} foto':'{count} fotos',{count:exportIds.length})}</Txt>{r&&exportIds.length===1&&<Txt size={13} color={C.muted}>{Math.round(r.w)} × {Math.round(r.h)} px</Txt>}<Txt size={12} color={C.muted}>{t('Procesamiento local')}</Txt></View></View>}<ExportConfig value={opts} change={v=>setOpts(o=>({...o,...v}))}/><Txt size={12} color={C.muted}>{t('La exportación crea una copia sin modificar el archivo original.')}</Txt>{p&&exportIds.length===1&&<Group><Row title={t('Guardar como preset')} icon={Bookmark} onPress={()=>saveRecipe(p.edit)}/></Group>}</ScrollView><View style={{padding:19,gap:10}}>{exportBusy?<View style={{padding:12,alignItems:'center',gap:8}}><ActivityIndicator color={C.sand}/><Txt color={C.muted}>{t('Procesando imagen…')} {Math.round(exportProgress/exportIds.length*100)}%</Txt><Button secondary onPress={()=>exportJob.current?.abort()}>{t('Cancelar')}</Button></View>:<><Button icon={Download} onPress={()=>exportPhotos()}>{t('Guardar en el dispositivo')}</Button>{exportIds.length===1&&<Button secondary icon={Share2} onPress={()=>exportPhotos(true)}>{t('Compartir…')}</Button>}{exportIds.length===1&&(p?.edit.composition?.kind==='wiggle'||p?.edit.composition?.kind==='parallax')&&<Button secondary onPress={()=>exportPhotos(true,true)}>{t('Compartir GIF')}</Button>}</>}</View></View>;
 }
 const libraryView = <LibraryScreen
   db={db}
   tab={tab}
   section={section}
   album={album}
   selected={selected}
   selection={selection}
   recipeFor={recipeFor}
   chooseTool={chooseTool}
   active={active}
   setTab={setTab}
   setSection={setSection}
   setAlbum={setAlbum}
   setSelected={setSelected}
   setSelection={setSelection}
   openAnalogCamera={()=>setScreen('analogCamera')}
   setRecipeFor={setRecipeFor}
   setChooseTool={setChooseTool}
   setImportMenu={setImportMenu}
   setBatchMenu={setBatchMenu}
   openSettings={()=>setScreen('settings')}
   createAlbum={()=>{setNameModal('album');setNewName('');}}
   demo={demo}
   openPhoto={openPhoto}
   selectionToggle={selectionToggle}
   finishSelection={finishSelection}
   saveRecipe={saveRecipe}
   applyRecipe={applyRecipe}
   choosePhotosForRecipe={choosePhotosForRecipe}
   setRecipes={recipes=>update({recipes})}
 />;
 function historyScreen(){if(!active)return libraryView;const h=[...active.history].reverse();return <View style={s.screen}><Header title={t('Historial de edición')} back={goBack}/><ScrollView contentContainerStyle={{padding:16,gap:6}}>{h.map((step,i)=><Pressable key={step.time+':'+i} onPress={()=>setHistoryIndex(i)} style={{flexDirection:'row',alignItems:'center',padding:10,backgroundColor:(historyIndex??0)===i?C.raised:C.surface,borderRadius:8,gap:12}}><View style={{borderRadius:5,overflow:'hidden'}}><PhotoRender uri={active.preview} edit={step.edit} width={46} height={56} sourceW={active.width} sourceH={active.height}/></View><View style={{flex:1,gap:5}}><Txt>{i===0?t('Estado actual'):historyLabel(step.name,t)}</Txt><Txt color={C.muted} size={12}>{new Date(step.time).toLocaleString()}</Txt></View>{(historyIndex??0)===i&&<Check size={18} color={C.sand}/>}</Pressable>)}</ScrollView><View style={{padding:18}}><Button onPress={()=>{const step=h[historyIndex??0];savePhoto(addStep(active,step.edit,'Restaurar · '+step.name));setHistoryIndex(null);setEditorVersion(v=>v+1);setScreen('editor')}}>{t('Restaurar a este punto')}</Button></View></View>}
 if(!loaded)return <SafeAreaView style={{flex:1,backgroundColor:C.bg,justifyContent:'center',alignItems:'center'}}><Brand size={51}/><ActivityIndicator color={C.sand} style={{marginTop:20}}/></SafeAreaView>;
 return <SafeAreaView style={s.screen} edges={['top','bottom']}><StatusBar style="light"/>{readOnly&&<Txt size={12} color={C.muted} style={{textAlign:'center',padding:6}}>{t('Biblioteca en solo lectura: los cambios no se guardarán.')}</Txt>}
 {screen==='welcome'?<WelcomeScreen onStart={()=>{markOnboard();setImportMenu(true)}} onOpenLibrary={markOnboard}/>:screen==='library'?libraryView:screen==='editor'&&active?<View style={{flex:1}}>{settings.info&&<Txt size={11} color={C.muted} style={{textAlign:'center',paddingVertical:3}}>{active.name} · {active.width} × {active.height}</Txt>}<Editor key={active.id+editorVersion} photo={active} recipes={db.recipes} initialPanel={initialPanel} onSave={savePhoto} onBack={backLibrary} onExport={p=>showExport([p.id],p)} onRecipe={saveRecipe} onHistory={p=>{savePhoto(p);setHistoryIndex(null);setScreen('history')}} onFavorite={()=>toggleFavorite(active.id)}/></View>:(screen==='importConfirm'||screen==='importing'||screen==='importDone')?<ImportScreen
   screen={screen} pending={pending} progress={progress} imported={imported}
   onBack={()=>setScreen('library')} onImport={()=>performImport()}
   onCancel={()=>{cancelImport.current=true;}}
   onOpenLibrary={()=>{setScreen('library');setTab('Fotos');}}
   onImportMore={()=>{setScreen('library');setImportMenu(true);}}
 />:screen==='analogCamera'?<AnalogCameraScreen back={backLibrary} onCapture={async(asset,look)=>{
   if(importBlocked())return;
   const imported=await importOne({uri:asset.uri,name:asset.fileName??undefined,width:asset.width,height:asset.height},t);
   const negative=makeNegative(imported,look);
   setDB(value=>({...value,photos:[negative,...value.photos]}));
   openPhoto(negative.id);
  }}/>:screen==='export'?exportScreen():screen==='history'?historyScreen():screen==='editor'?libraryView:<SettingsScreen
    screen={screen} settings={settings} setPref={setPref} goBack={goBack} setScreen={setScreen}
    openHistory={()=>{if(active)setScreen('history');else Alert.alert(t('Historial de edición'),t('Abre una foto para acceder a su historial.'));}}
 />}
 <Sheet visible={importMenu} title={t('Importar fotos')} onClose={()=>setImportMenu(false)}><Group><Row title={t('Desde el dispositivo')} icon={ImageIcon} onPress={()=>pick('device')}/><Row title={t('Desde un álbum')} icon={Folder} onPress={()=>pick('album')}/><Row title={t('Desde archivos')} icon={FolderOpen} onPress={()=>pick('files')}/><Row title={t('Cámaras analógicas')} icon={Camera} onPress={()=>{setImportMenu(false);setScreen('analogCamera');}}/><Row title={t('Hacer una foto')} icon={Camera} onPress={()=>pick('camera')}/><Row title={t('Fotos de ejemplo')} icon={Images} onPress={()=>{setImportMenu(false);void demo();}} divider={false}/></Group></Sheet>
 <Sheet visible={batchMenu} title={t(selected.length===1?'{count} foto seleccionada':'{count} fotos seleccionadas',{count:selected.length})} onClose={()=>setBatchMenu(false)}><Group><Row title={t('Exportar lote')} icon={Download} onPress={()=>{setBatchMenu(false);setCurrent(null);showExport(selected);}}/><Row title={t('Añadir a favoritas')} icon={Heart} onPress={()=>{setDB(d=>({...d,photos:d.photos.map(p=>selected.includes(p.id)?{...p,favorite:true}:p)}));setBatchMenu(false);finishSelection();}}/><Row title={t('Mover a álbum')} icon={FolderPlus} onPress={()=>{setBatchMenu(false);setAlbumMenu(true);}}/><Row title={t('Aplicar preset')} icon={Bookmark} onPress={()=>{setBatchMenu(false);setRecipeMenu(true);}}/><Row title={t('Eliminar de Granea')} icon={Trash2} onPress={removeSelected}/></Group></Sheet>
 <Sheet visible={recipeMenu} title={t('Aplicar preset')} onClose={()=>setRecipeMenu(false)}><ScrollView style={{maxHeight:360}}><Group>{recipes.map(r=><Row key={r.id} title={builtInRecipes.includes(r)?t(r.name):r.name} subtitle={t(r.description)} icon={Bookmark} onPress={()=>{setRecipeMenu(false);applyRecipe(r,selected);}}/>)}</Group></ScrollView></Sheet>
 <Sheet visible={albumMenu} title={t('Mover a álbum')} onClose={()=>setAlbumMenu(false)}><Group>{db.albums.map(a=><Row key={a.id} title={a.name} icon={Folder} onPress={()=>{setDB(d=>({...d,photos:d.photos.map(p=>selected.includes(p.id)?{...p,albumId:a.id}:p)}));setAlbumMenu(false);finishSelection();}}/>)}<Row title={t('Sin álbum')} icon={FolderOpen} onPress={()=>{setDB(d=>({...d,photos:d.photos.map(p=>selected.includes(p.id)?{...p,albumId:undefined}:p)}));setAlbumMenu(false);finishSelection();}}/><Row title={t('Crear álbum')} icon={Plus} onPress={()=>{setAlbumMenu(false);setNameModal('album');setNewName('');}}/></Group></Sheet>
 <Sheet visible={!!nameModal} title={nameModal==='album'?t('Nuevo álbum'):t('Guardar preset')} onClose={()=>setNameModal(null)}><TextInput placeholder={nameModal==='album'?t('Nombre del álbum'):t('Nombre del preset')} placeholderTextColor={C.faint} autoFocus value={newName} onChangeText={setNewName} style={s.textInput}/><View style={{height:14}}/><Button disabled={!newName.trim()} onPress={createName}>{t('Guardar')}</Button></Sheet>
 </SafeAreaView>;
}
export default function App(){const [fonts,error]=useFonts({InstrumentSerif_400Regular,Inter_400Regular,Inter_600SemiBold});if(!fonts&&!error)return <View style={{flex:1,backgroundColor:C.bg,justifyContent:'center',alignItems:'center'}}><ActivityIndicator color={C.sand}/></View>;return <SafeAreaProvider><LanguageProvider><Root/></LanguageProvider></SafeAreaProvider>;}
