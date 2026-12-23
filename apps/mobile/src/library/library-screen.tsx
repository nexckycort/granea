import {useState} from 'react';
import {CameraScreen} from '../camera/camera-screen';
import {Memories} from '../memories/memories';
import {useLibraryBack} from './use-library-back';
import {router} from 'expo-router';
import {LibraryNav} from './library-nav';
import {Roll} from './roll';
import {RecipeLibrary} from '../presets/recipe-library';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { Circle, Crop, Droplets, Focus, Frame, LayoutGrid, Images, Plus, RotateCcw, ScanLine, SettingsIcon, Triangle, type LucideIcon } from 'lucide-react-native';
import { C } from '../theme/theme';
import { type Edit, type Photo, type Recipe } from '../editor/model';
import type { Origin } from '../editor/flight';
import { type Panel } from '../editor/editor';
import { useTranslation } from '../i18n/language-provider';
import { type Library } from './storage';
import type { LibraryBrowser } from './use-library-browser';
import { Appear } from '../components/ui/appear';
import { dur, fadeOut } from '../components/ui/motion';
import { Press } from '../components/ui/press';
import { TabHeader } from '../components/ui/tab-header';
import { IconButton, Txt, s } from '../components/ui/ui';
import { PhotoLibrary } from './photo-library';

const toolItems:{name:string;panel:Panel;icon:LucideIcon}[]=[{name:'Layout',panel:null,icon:LayoutGrid},{name:'Collages',panel:null,icon:Images},{name:'Recortar',panel:'Recortar',icon:Crop},{name:'Rotar',panel:'Recortar',icon:RotateCcw},{name:'Perspectiva',panel:'Perspectiva',icon:ScanLine},{name:'Enderezar',panel:'Recortar',icon:Focus},{name:'Grano',panel:'Grano',icon:Circle},{name:'Viñeta',panel:'Viñeta',icon:Frame},{name:'Nitidez',panel:'Detalles',icon:Triangle},{name:'Desenfoque',panel:'Detalles',icon:Droplets}];

type LibraryScreenProps = {
  db: Library;
  browser: LibraryBrowser;
  active: Photo | undefined;
  saveRecipe: (edit: Edit, preview: string) => void;
  setImportMenu: (show: boolean) => void;
  setBatchMenu: (show: boolean) => void;
  openSettings: () => void;
  createAlbum: () => void;
  openPhoto: (id: string, panel?: Panel, from?: Origin) => void;
  applyRecipe: (recipe: Recipe, ids: string[]) => void;
  copied: boolean;
  copyEdit: (id: string) => void;
  chooseGroups: () => void;
  pasteEdit: (ids: string[]) => void;
  setRecipes: (recipes: Recipe[]) => void;
  removeRecipe: (recipe: Recipe) => void;
};

export function LibraryScreen(props: LibraryScreenProps) {
 useLibraryBack(props.browser);
 const t = useTranslation();
 const { db, browser, active, setImportMenu, setBatchMenu, openSettings, openPhoto } = props;
 const { tab, setTab, section, album, selection, recipeFor, chooseTool } = browser;
 const [locked,setLocked]=useState(false);
 const rolling=tab==='Fotos'&&section==='Recientes'&&!album&&!recipeFor&&!chooseTool;
 // A preset starts from an edited photo: the last one open, or one the user picks and styles now.
 const createPreset=()=>{if(active)props.saveRecipe(active.edit,active.preview);else browser.choosePhotoForTool('Filtros');};
 // Each view fades in over the roll, which stays mounted so its scroll position and decoded photos survive.
 const view=[tab,section,album,recipeFor?.id,chooseTool].join('/');
 return <View style={s.screen}>
  <View style={styles.views}>
   <Roll shown={rolling} actions={()=>setBatchMenu(true)} photos={db.photos} browser={browser} open={openPhoto} settings={openSettings} add={()=>setImportMenu(true)}/>
   {!rolling&&<Animated.View key={view} exiting={fadeOut} style={StyleSheet.absoluteFill}>
    <Appear duration={dur.fast} style={s.screen}>
     {tab==='Fotos'?<PhotoLibrary db={db} browser={browser} copied={props.copied} openPhoto={openPhoto} openSettings={openSettings} createAlbum={props.createAlbum}
      importPhotos={()=>setImportMenu(true)} showActions={()=>setBatchMenu(true)} applyRecipe={props.applyRecipe} copyEdit={props.copyEdit} pasteEdit={props.pasteEdit} chooseGroups={props.chooseGroups}/>
     :tab==='Presets'?<><TabHeader title={t(tab)}><IconButton icon={Plus} label={t('Crear preset')} onPress={createPreset}/></TabHeader>
      <RecipeLibrary recipes={db.recipes} onChange={props.setRecipes} onRemove={props.removeRecipe} onApply={browser.choosePhotosForRecipe}/></>
     :tab==='Cámara'?<CameraScreen onLock={setLocked}/>
     :<><TabHeader title={t(tab)}><IconButton icon={SettingsIcon} label={t('Configuración')} onPress={openSettings}/></TabHeader><Tools photos={db.photos} open={openPhoto} add={()=>setImportMenu(true)} camera={()=>setTab('Cámara')} choose={browser.choosePhotoForTool}/></>}
    </Appear>
   </Animated.View>}
  </View>
  {!selection&&<LibraryNav active={tab} locked={locked} add={()=>setImportMenu(true)} onChange={setTab}/>}
 </View>;
}

function Tools({photos,open,add,camera,choose}:{photos:Photo[];add:()=>void;camera:()=>void;open:(id:string)=>void;choose:(panel:NonNullable<Panel>)=>void}){
 const t=useTranslation();
 const {width}=useWindowDimensions();
 const [memories,setMemories]=useState(false);
 return <ScrollView contentContainerStyle={styles.tools}>
  <Press accessibilityRole="button" scale={.98} onPress={()=>setMemories(true)} style={styles.memories}><Images color={C.sand}/><Txt>{t('Recuerdos')}</Txt></Press>
  {memories&&<Memories photos={photos} close={()=>setMemories(false)} open={p=>open(p.id)}
   add={()=>{setMemories(false);add();}} camera={()=>{setMemories(false);camera();}}/>}
  {toolItems.map(({name,panel,icon:Icon})=><Press key={name} accessibilityRole="button" style={[styles.tool,{width:(width-42)/2}]}
   onPress={()=>{if(panel)choose(panel);else router.push(name==='Layout'?'/layout-grid':'/collage');}}>
   <Icon size={29} strokeWidth={1.5} color={C.sand}/><Txt>{t(name)}</Txt>
  </Press>)}
 </ScrollView>;
}

const styles=StyleSheet.create({
 views:{flex:1,overflow:'hidden'},
 tools:{padding:16,flexDirection:'row',flexWrap:'wrap',gap:10},
 memories:{width:'100%',padding:18,backgroundColor:C.surface,borderRadius:13,flexDirection:'row',alignItems:'center',gap:12},
 tool:{paddingVertical:26,borderRadius:13,borderColor:C.line,borderWidth:1,backgroundColor:C.surface,alignItems:'center',gap:10},
});
