import {useMemo} from 'react';
import {FlatList,StyleSheet,View,useWindowDimensions} from 'react-native';
import {ArrowLeft,CheckSquare,ClipboardPaste,Copy,Plus,SettingsIcon,X} from 'lucide-react-native';
import {AlbumList} from './album-list';
import {EmptyPhotos} from './empty-photos';
import {LibraryPhoto} from './library-photo';
import {SectionBar,SectionLinks,SelectAll} from './section-bar';
import {SelectionBar} from './selection-bar';
import {Brand,Button,IconButton,Txt} from '../components/ui/ui';
import {builtInRecipes,type Photo,type Recipe} from '../editor/model';
import type {Panel} from '../editor/editor';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import type {Library} from './storage';
import type {LibraryBrowser} from './use-library-browser';

type Props={
 db:Library;browser:LibraryBrowser;copied:boolean;
 openPhoto:(id:string,panel?:Panel)=>void;
 openSettings:()=>void;createAlbum:()=>void;importPhotos:()=>void;showActions:()=>void;
 applyRecipe:(recipe:Recipe,ids:string[])=>void;
 copyEdit:(id:string)=>void;pasteEdit:(ids:string[])=>void;chooseGroups:()=>void;
};

/** Albums, favorites, and the photo choice for a preset or a tool, printed on the same paper as the roll. */
export function PhotoLibrary({db,browser,copied,openPhoto,openSettings,createAlbum,importPhotos,showActions,applyRecipe,copyEdit,pasteEdit,chooseGroups}:Props){
 const t=useTranslation();
 const {width}=useWindowDimensions();
 const {section,setSection,album,setAlbum,selected,selectedIds,setSelected,selection,startSelection,recipeFor,chooseTool,selectionToggle,finishSelection}=browser;
 const showing=useMemo(()=>{
  if(album)return db.photos.filter(p=>p.albumId===album);
  if(section==='Favoritas')return db.photos.filter(p=>p.favorite);
  return db.photos;
 },[db.photos,album,section]);
 const showAlbums=section==='Álbumes'&&!album&&!selection;
 const copySource=selected.length===1?db.photos.find(p=>p.id===selected[0]):undefined;
 const canCopy=!recipeFor&&!!copySource&&copySource.history.length>1;
 const canPaste=!recipeFor&&copied&&selected.length>0;
 const edit=(p:Photo)=>{finishSelection();openPhoto(p.id,p.history.length<=1?'Filtros':undefined);};
 function press(p:Photo){
  if(chooseTool){openPhoto(p.id,chooseTool);finishSelection();}
  else if(selection)selectionToggle(p.id);
  else edit(p);
 }
 function title(){
  if(recipeFor)return t('Aplicar {recipe}',{recipe:builtInRecipes.includes(recipeFor)?t(recipeFor.name):recipeFor.name});
  if(chooseTool)return t('Elige una foto · {tool}',{tool:t(chooseTool)});
  if(album)return db.albums.find(a=>a.id===album)?.name??'';
  return t(section==='Recientes'?'Carrete':section);
 }
 const back=album&&!selection&&!chooseTool;
 return <>
  <View style={styles.header}>
   <Brand size={38}/>
   <View style={styles.row}>
    {chooseTool?<IconButton icon={X} label={t('Cancelar herramienta')} onPress={finishSelection}/>
     :selection||showAlbums?null:<IconButton icon={CheckSquare} label={t('Seleccionar fotos')} onPress={startSelection}/>}
    <IconButton icon={SettingsIcon} label={t('Configuración')} onPress={openSettings}/>
   </View>
  </View>
  <View style={styles.paper}>
   <SectionBar title={title()} leading={back?<IconButton icon={ArrowLeft} color={C.black} label={t('Volver a álbumes')} onPress={()=>setAlbum(null)}/>:undefined}>
    {selection?<SelectAll onPress={()=>setSelected(showing.map(p=>p.id))}/>:chooseTool||album?null:<>
     {showAlbums&&<IconButton icon={Plus} color={C.black} label={t('Crear álbum')} onPress={createAlbum}/>}
     <SectionLinks current={section} open={next=>{setSection(next);setAlbum(null);}}/>
    </>}
   </SectionBar>
   {showAlbums?<AlbumList db={db} width={width} open={setAlbum} create={createAlbum}/>
    :showing.length?<FlatList data={showing} keyExtractor={p=>p.id} numColumns={3} columnWrapperStyle={styles.columns}
     initialNumToRender={12} maxToRenderPerBatch={9} windowSize={5} showsVerticalScrollIndicator={false}
     renderItem={({item,index})=><LibraryPhoto photo={item} index={index} width={(width-24)/3} selecting={selection} checked={selectedIds.has(item.id)}
      press={()=>press(item)} select={chooseTool?undefined:()=>selectionToggle(item.id)}/>}/>
    :<EmptyPhotos kind={album?'album':section==='Favoritas'?'favorites':'library'} add={importPhotos}/>}
  </View>
  {selection&&<SelectionBar count={selected.length} cancel={finishSelection} actions={showActions}
   edit={()=>{const photo=db.photos.find(p=>p.id===selected[0]);if(photo)edit(photo);}}
   apply={recipeFor?()=>applyRecipe(recipeFor,selected):undefined}>
   {!recipeFor&&copied&&!selected.length&&<Txt size={12} color={C.muted} style={{textAlign:'center'}}>{t('Edición copiada. Selecciona las fotos donde quieres pegarla.')}</Txt>}
   {(canCopy||canPaste)&&<View style={[styles.row,{gap:9}]}>{canCopy&&<Button secondary icon={Copy} style={{flex:1}} onPress={()=>copyEdit(selected[0])}>{t('Copiar edición')}</Button>}{canPaste&&<Button secondary icon={ClipboardPaste} style={{flex:1}} onPress={()=>pasteEdit(selected)}>{t('Pegar edición')}</Button>}</View>}
   {canPaste&&<Button secondary onPress={chooseGroups}>{t('Pegar ajustes')}</Button>}
  </SelectionBar>}
 </>;
}

const styles=StyleSheet.create({
 header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingLeft:17,paddingRight:6,paddingTop:6,paddingBottom:8},
 row:{flexDirection:'row',alignItems:'center'},
 paper:{flex:1,backgroundColor:C.paper},
 columns:{paddingHorizontal:8,gap:4},
});
