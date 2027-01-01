import {useCaptureSource} from '../camera/capture-preview';
import {CaptureGrid} from '../camera/capture-grid';
import {router,useIsFocused} from 'expo-router';
import {Camera,Download,LayoutGrid,Pencil,Share2,Trash2} from 'lucide-react-native';
import {memo,useCallback,useMemo,useState} from 'react';
import {FlatList,StyleSheet,View,useWindowDimensions} from 'react-native';
import {isCapture} from '../camera/captured-photos';
import {EmptyState} from '../components/ui/empty-state';
import {useRemovePhotos} from '../library/use-remove-photos';
import {Press} from '../components/ui/press';
import {Header,IconButton,Txt,s} from '../components/ui/ui';
import {useEditing} from '../editor/editing-provider';
import {cropSize,type Photo} from '../editor/model';
import {ExportPreview,ExportResultDialog} from '../export/export-result';
import {usePhotoExport} from '../export/use-photo-export';
import {useTranslation} from '../i18n/language-provider';
import {depthOf} from '../lens/depth';
import {useCatalog} from '../library/catalog-provider';
import {photoKey} from '../library/photo-cells';
import {PhotoRender} from '../render/engine';
import {C} from '../theme/theme';

const Page=memo(function Page({photo,width,height,density,selected}:{density:number;selected:boolean;photo:Photo;width:number;height:number}){
 const {w,h}=cropSize(photo.width,photo.height,photo.edit);
 const scale=Math.min(width/w,height/h);
 const source=useCaptureSource(photo,scale*density,selected);
 const preview=source===photo.preview?undefined:photo.preview;
 return <View style={[styles.page,{width,height}]}>
  <PhotoRender uri={source} placeholder={preview} fallback={preview} face={photo.face} depth={depthOf(photo)} edit={photo.edit}
   sourceW={photo.width} sourceH={photo.height} width={w*scale} height={h*scale}/>
 </View>;
});

export default function Captures(){
 const t=useTranslation();
 const {db}=useCatalog();
 const confirmRemoval=useRemovePhotos();
 const {openPhoto}=useEditing();
 const {exportPhotos,exportBusy,exportJob,result,close}=usePhotoExport();
 // Keep the pages in place while the camera finishes developing other shots.
 const [ids]=useState(()=>db.photos.filter(isCapture).map(photoKey));
 const photos=useMemo(()=>{
  const byId=new Map(db.photos.map(photo=>[photo.id,photo]));
  return ids.flatMap(id=>byId.get(id)??[]);
 },[db.photos,ids]);
 const [index,setIndex]=useState(0);
 const current=Math.min(index,photos.length-1);
 const photo=photos[current];
 const {width,scale:density}=useWindowDimensions();
 const focused=useIsFocused();
 const [height,setHeight]=useState(0);
 const render=useCallback(({item,index:i}:{item:Photo;index:number})=><Page photo={item} density={density} selected={focused&&i===current} width={width} height={height}/>,[width,height,density,focused,current]);
 const layout=useCallback((_:unknown,i:number)=>({length:width,offset:i*width,index:i}),[width]);
 const [grid,setGrid]=useState(false);
 const back=useCallback(()=>setGrid(false),[]);
 const pick=useCallback((selected:Photo)=>{
  setIndex(photos.indexOf(selected));
  setGrid(false);
 },[photos]);
 if(grid&&photo)return <CaptureGrid photos={photos} back={back} press={pick}/>;
 const actions=[
  {icon:Pencil,label:t('Editar'),run:()=>openPhoto(photo.id)},
  {icon:Share2,label:t('Compartir…'),run:()=>void exportPhotos([photo],true)},
  {icon:Download,label:t('Guardar'),run:()=>void exportPhotos([photo])},
  {icon:Trash2,label:t('Eliminar'),run:()=>confirmRemoval([photo.id])},
 ];
 return <View style={s.screen}>
  <Header title={photo?`${current+1} / ${photos.length}`:t('Fotos tomadas')} back={()=>router.back()}
   right={photo&&<IconButton icon={LayoutGrid} label={t('Fotos tomadas')} onPress={()=>setGrid(true)}/>}/>
  {photo?<>
   <View style={styles.viewer} onLayout={event=>setHeight(event.nativeEvent.layout.height)}>
    {height>0&&<FlatList key={`${width}-${photos.length}`} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
     data={photos} keyExtractor={photoKey} renderItem={render} getItemLayout={layout}
     initialScrollIndex={current} initialNumToRender={2} windowSize={3} maxToRenderPerBatch={2}
     onMomentumScrollEnd={event=>setIndex(Math.max(0,Math.round(event.nativeEvent.contentOffset.x/width)))}/>}
   </View>
   <View style={styles.actions}>
    {actions.map(({icon:Icon,label,run})=><Press key={label} accessibilityRole="button" accessibilityLabel={label}
     disabled={exportBusy} style={styles.action} onPress={run}>
     <Icon size={23} color={C.paper}/><Txt size={13}>{label}</Txt>
    </Press>)}
   </View>
   {(exportBusy||result)&&<ExportResultDialog result={result} preview={<ExportPreview photo={photo}/>}
    close={result?close:()=>exportJob.current?.abort()}/>}
  </>:<EmptyState icon={Camera} title={t('Todavía no hay capturas')} text={t('Aquí aparecerán las fotos que tomes con Granea.')}/>}
 </View>;
}

const styles=StyleSheet.create({
 viewer:{flex:1,backgroundColor:C.black},
 page:{alignItems:'center',justifyContent:'center'},
 actions:{flexDirection:'row',paddingVertical:8},
 action:{flex:1,alignItems:'center',gap:6,paddingVertical:10},
});
