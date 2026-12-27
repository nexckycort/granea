import {lazy,Suspense,useState} from 'react';
import {useLibraryBack} from './use-library-back';
import {router} from 'expo-router';
import {LibraryNav} from './library-nav';
import {Roll} from './roll';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import {Images,Plus,SettingsIcon} from 'lucide-react-native';
import { type Edit, type Photo, type Recipe } from '../editor/model';
import type { Origin } from '../editor/flight';
import { type Panel } from '../editor/editor-categories';
import { useTranslation } from '../i18n/language-provider';
import { type Library } from './storage';
import type { LibraryBrowser } from './use-library-browser';
import { Appear } from '../components/ui/appear';
import { dur, fadeOut } from '../components/ui/motion';
import {templateParams} from '../collage/template-route';
import { TabHeader } from '../components/ui/tab-header';
import { IconButton, s } from '../components/ui/ui';
import { PhotoLibrary } from './photo-library';

// The app opens on the roll. The other tabs load their modules when first shown, so starting does not evaluate the camera, the collages, the memories or the presets.
const CameraScreen=lazy(async()=>({default:(await import('../camera/camera-screen')).CameraScreen}));
const Memories=lazy(async()=>({default:(await import('../memories/memories')).Memories}));
const RecipeLibrary=lazy(async()=>({default:(await import('../presets/recipe-library')).RecipeLibrary}));
const TemplatesScreen=lazy(async()=>({default:(await import('../collage/templates-screen')).TemplatesScreen}));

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
 const [memories,setMemories]=useState(false);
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
      <Suspense fallback={null}><RecipeLibrary recipes={db.recipes} onChange={props.setRecipes} onRemove={props.removeRecipe} onApply={browser.choosePhotosForRecipe}/></Suspense></>
     :tab==='Cámara'?<Suspense fallback={null}><CameraScreen back={browser.leaveCamera} onLock={setLocked}/></Suspense>
     :<>
      <TabHeader title={t(tab)}>
       <IconButton icon={Plus} label={t('Nuevo proyecto')} onPress={()=>router.push('/collage')}/>
       <IconButton icon={Images} label={t('Recuerdos')} onPress={()=>setMemories(true)}/>
       <IconButton icon={SettingsIcon} label={t('Configuración')} onPress={openSettings}/>
      </TabHeader>
      <Suspense fallback={null}><TemplatesScreen disabled={false} selection={[]} projects={(projectId,reuse)=>router.push({pathname:'/collage',params:{projectId,reuse:reuse?'1':'0'}})}
       begin={board=>router.push({pathname:'/collage',params:templateParams(board)})}/></Suspense>
      {memories&&<Suspense fallback={null}><Memories photos={db.photos} close={()=>setMemories(false)} open={p=>openPhoto(p.id)}
       add={()=>{setMemories(false);setImportMenu(true);}} camera={()=>{setMemories(false);setTab('Cámara');}}/></Suspense>}
     </>}
    </Appear>
   </Animated.View>}
  </View>
  {!selection&&tab!=='Cámara'&&<LibraryNav active={tab} locked={locked} add={()=>setImportMenu(true)} onChange={setTab}/>}
 </View>;
}

const styles=StyleSheet.create({views:{flex:1,overflow:'hidden'}});
