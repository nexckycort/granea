import {useState} from 'react';
import {Memories} from '../memories/memories';
import {useLibraryBack} from './use-library-back';
import {router} from 'expo-router';
import {LibraryNav} from './library-nav';
import {Roll} from './roll';
import {RecipeLibrary} from '../presets/recipe-library';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import { Circle, Crop, Droplets, Focus, Frame, LayoutGrid, Images, Plus, RotateCcw, ScanLine, SettingsIcon, Triangle, type LucideIcon } from 'lucide-react-native';
import { C } from '../theme/theme';
import { type Edit, type Photo, type Recipe } from '../editor/model';
import { type Panel } from '../editor/editor';
import { useTranslation } from '../i18n/language-provider';
import { type Library } from './storage';
import type { LibraryBrowser } from './use-library-browser';
import { Appear } from '../components/ui/appear';
import { dur } from '../components/ui/motion';
import { Press } from '../components/ui/press';
import { IconButton, Title, Txt, s } from '../components/ui/ui';
import { PhotoLibrary } from './photo-library';

const toolItems:{name:string;panel:Panel;icon:LucideIcon}[]=[{name:'Layout',panel:null,icon:LayoutGrid},{name:'Collages',panel:null,icon:Images},{name:'Recortar',panel:'Recortar',icon:Crop},{name:'Rotar',panel:'Recortar',icon:RotateCcw},{name:'Perspectiva',panel:'Perspectiva',icon:ScanLine},{name:'Enderezar',panel:'Recortar',icon:Focus},{name:'Grano',panel:'Grano',icon:Circle},{name:'Viñeta',panel:'Viñeta',icon:Frame},{name:'Nitidez',panel:'Detalles',icon:Triangle},{name:'Desenfoque',panel:'Detalles',icon:Droplets}];

type LibraryScreenProps = {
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
 const { db, browser, active, setImportMenu, setBatchMenu, openSettings, openAnalogCamera, openPhoto, saveRecipe, setRecipes } = props;
 const { tab, setTab, section, album, selection, recipeFor, chooseTool, choosePhotoForTool, finishSelection, choosePhotosForRecipe } = browser;

  if(tab==='Fotos'&&section==='Recientes'&&!album&&!recipeFor&&!chooseTool){
   return <Roll actions={()=>setBatchMenu(true)} photos={db.photos} browser={browser} open={p=>openPhoto(p.id,'Filtros')} camera={openAnalogCamera} settings={openSettings} add={()=>setImportMenu(true)}/>;
  }
  return <Appear duration={dur.fast} style={s.screen}>
   {tab==='Fotos'?<PhotoLibrary db={db} browser={browser} copied={props.copied} openPhoto={openPhoto} openSettings={openSettings} createAlbum={props.createAlbum}
    importPhotos={()=>setImportMenu(true)} showActions={()=>setBatchMenu(true)} applyRecipe={props.applyRecipe} copyEdit={props.copyEdit} pasteEdit={props.pasteEdit} chooseGroups={props.chooseGroups}/>
   :<View style={{paddingHorizontal:17,paddingTop:7,paddingBottom:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Title size={36}>{t(tab)}</Title>{tab==='Presets'?<IconButton icon={Plus} label={t('Crear preset')} onPress={()=>{if(active)saveRecipe(active.edit,active.preview);else{showDialog(t('Crea un preset'),t('Abre una foto, ajusta tus tonos y guarda la edición como preset desde el menú del editor.'));}}}/>:<IconButton icon={SettingsIcon} label={t('Configuración')} onPress={openSettings}/>}</View>}
   {tab==='Fotos'?null:tab==='Presets'?<RecipeLibrary recipes={db.recipes} onChange={setRecipes} onApply={choosePhotosForRecipe}/>:<ScrollView contentContainerStyle={{padding:16,flexDirection:'row',flexWrap:'wrap',gap:10}}><Press accessibilityRole="button" onPress={()=>setMemories(true)} style={{width:'100%',padding:18,backgroundColor:C.surface,borderRadius:13,flexDirection:'row',alignItems:'center',gap:12}}><Images color={C.sand}/><Txt>{t('Recuerdos')}</Txt></Press>
   {memories&&<Memories photos={db.photos} close={()=>setMemories(false)} open={p=>openPhoto(p.id)}/>}
   {toolItems.map(({name,panel,icon:Icon})=><Press key={name} accessibilityRole="button" onPress={()=>{if(!panel){router.push(name==='Layout'?'/layout-grid':'/collage');return;}choosePhotoForTool(panel);}} style={{width:(width-42)/2,paddingVertical:26,borderRadius:13,borderColor:C.line,borderWidth:1,backgroundColor:C.surface,alignItems:'center',gap:10}}><Icon size={29} strokeWidth={1.5} color={C.sand}/><Txt>{t(name)}</Txt></Press>)}</ScrollView>}
   {!selection&&<LibraryNav active={tab} camera={openAnalogCamera} add={()=>setImportMenu(true)} onChange={v=>{setTab(v);finishSelection();}}/>}
  </Appear>;
}
