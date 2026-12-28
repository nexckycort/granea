import {depthOf} from '../lens/depth';
import {memo,useCallback,useMemo,useState} from 'react';
import { FlatList, ScrollView, StyleSheet, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import {Press} from '../components/ui/press';
import { showDialog } from '../components/ui/dialog';
import {Button,Segments,Sheet,Title,Txt} from '../components/ui/ui';
import {Dial} from '../editor/darkroom';
import {clamp,cropSize,type Edit,type Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {sameFilm} from '../frames/film-geometry';
import {PhotoRender} from '../render/engine';
import {C} from '../theme/theme';
import {cameras,type CameraId} from './analog-camera';
import {isFilmId} from '../film/stocks';
import {FilmControls} from '../film/film-controls';
import {filmName,stocks,type Stock} from './film';
import {redevelopAlbum,redevelop,startingLook,undevelopedEdit,type Development} from './redevelop';

const views=['Revelado','Dividido','Original'] as const;
const tabs=['Cámara','Película'] as const;
const tileWidth=88;
const size=72;

type Item<T extends string>={id:T;name:string;edit:Edit};
type TileProps={photo:Photo;edit:Edit;name:string;selected:boolean;onPress:()=>void};

const Thumbnail=memo(function Thumbnail({photo,edit}:{photo:Photo;edit:Edit}){
 return <PhotoRender uri={photo.thumb??photo.preview} fallback={photo.preview} face={photo.face} depth={depthOf(photo)} edit={edit} sourceW={photo.width} sourceH={photo.height} width={size} height={size}/>;
});

function Tile({photo,edit,name,selected,onPress}:TileProps){
 return <Press accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected}} onPress={onPress} style={styles.tile}>
  <View style={[styles.frame,selected&&styles.selected]}><View style={styles.image}><Thumbnail photo={photo} edit={edit}/></View></View>
  <Title size={17} color={selected?C.paper:C.muted} style={styles.name}>{name}</Title>
 </Press>;
}

function Strip<T extends string>({photo,items,value,onChange}:{photo:Photo;items:Item<T>[];value:T;onChange:(id:T)=>void}){
 const t=useTranslation();
 return <FlatList horizontal data={items} extraData={value} keyExtractor={item=>item.id} style={styles.strip}
  initialScrollIndex={Math.max(0,items.findIndex(item=>item.id===value))}
  getItemLayout={(_,index)=>({length:tileWidth,offset:tileWidth*index,index})}
  initialNumToRender={5} maxToRenderPerBatch={3} windowSize={3} showsHorizontalScrollIndicator={false}
  renderItem={({item})=><Tile photo={photo} edit={item.edit} name={t(item.name)} selected={item.id===value} onPress={()=>onChange(item.id)}/>}/>;
}

function Preview({photo,edit,view}:{photo:Photo;edit:Edit;view:typeof views[number]}){
 const t=useTranslation();
 const window=useWindowDimensions();
 const [divider,setDivider]=useState(.5);
 const before=useMemo(()=>sameFilm(undevelopedEdit(photo.edit),edit),[photo.edit,edit]);
 const {w,h}=cropSize(photo.width,photo.height,edit);
 const width=Math.max(1,Math.min(window.width-40,window.height*.34*w/h));
 const height=width*h/w;
 const render=(value:Edit)=><PhotoRender uri={photo.preview} face={photo.face} depth={depthOf(photo)} edit={value} sourceW={photo.width} sourceH={photo.height} width={width} height={height}/>;
 const drag=(event:GestureResponderEvent)=>setDivider(clamp(event.nativeEvent.locationX/width,.05,.95));
 return <View style={[styles.preview,{width,height}]}>
  {render(view==='Original'?before:edit)}
  {view==='Dividido'&&<>
   <View style={[styles.before,{width:width*divider}]}>{render(before)}</View>
   <View style={[styles.divider,{left:width*divider}]}/>
   <View pointerEvents="none" style={[styles.badge,{left:8}]}><Txt size={11}>{t('Antes')}</Txt></View>
   <View pointerEvents="none" style={[styles.badge,{right:8}]}><Txt size={11}>{t('Después')}</Txt></View>
   <View accessible accessibilityLabel={t('Desliza sobre la foto para comparar.')} style={StyleSheet.absoluteFill}
    onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderTerminationRequest={()=>false}
    onResponderGrant={event=>{drag(event);return true;}} onResponderMove={drag}/>
  </>}
 </View>;
}

type Album={name:string;photos:Photo[];apply:(results:Map<Photo,Edit>)=>void};

/** Develops a photo again with any camera and film. Nothing changes until `apply` receives the new edit. */
export function Darkroom({photo,close,apply,album}:{photo:Photo;album?:Album;close:()=>void;apply:(edit:Edit)=>void}){
 const t=useTranslation();
 const look=useMemo(()=>startingLook(photo),[photo]);
 const [camera,setCamera]=useState<CameraId>(look.profile);
 const [film,setFilm]=useState<Stock>(look.film??'Original');
 const [development,setDevelopment]=useState<Development>({push:look.push,halation:look.halation});
 const [strength,setStrength]=useState(100);
 const [grid,setGrid]=useState(false);
 const {width}=useWindowDimensions();
 const [view,setView]=useState<typeof views[number]>('Revelado');
 const [tab,setTab]=useState<typeof tabs[number]>('Cámara');
 const edit=useMemo(()=>redevelop(photo.edit,look,camera,film,strength,development),[photo.edit,look,camera,film,strength,development]);
 // Thumbnails show full strength and normal development without captions, so moving a control redraws only the preview.
 const sample=useCallback((profile:CameraId,stock:Stock)=>({...redevelop(photo.edit,look,profile,stock,100,{}),stamp:undefined}),[photo.edit,look]);
 const cameraItems=useMemo(()=>cameras.map(({id,name})=>({id,name,edit:sample(id,film)})),[sample,film]);
 const filmItems=useMemo(()=>stocks.map(id=>({id,name:id,edit:sample(camera,id)})),[sample,camera]);
 function confirmAlbum(target:Album){
  const profile=cameras.find(item=>item.id===camera)??cameras[0];
  showDialog(t('¿Revelar todo el álbum?'),
   t('Se reemplazarán el color y los efectos de {count} fotos de «{album}» con {camera} · {film} al {strength} %. Se conservarán los originales y el encuadre de cada foto.',
    {count:target.photos.length,album:target.name,camera:t(profile.name),film:filmName({film,...development},t),strength}),[
    {text:t('Cancelar'),style:'cancel'},
    {text:t('Revelar álbum'),onPress:()=>{
     target.apply(redevelopAlbum(target.photos,camera,film,strength,development));
     close();
    }},
   ]);
 }
 const columns=clamp(Math.floor((width-40)/tileWidth),2,5);
 if(grid)return <Sheet visible title={t('Comparar cámaras')} onClose={()=>setGrid(false)}>
  <FlatList key={columns} numColumns={columns} columnWrapperStyle={styles.columns}
   data={cameraItems} extraData={camera} keyExtractor={item=>item.id} initialNumToRender={2} maxToRenderPerBatch={1} windowSize={3}
   renderItem={({item})=><Tile photo={photo} edit={item.edit} name={t(item.name)} selected={item.id===camera}
    onPress={()=>{setCamera(item.id);setView('Revelado');setGrid(false);}}/>}/>
 </Sheet>;
 return <Sheet visible title={t('Cuarto oscuro')} onClose={close}>
  <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
   <Preview photo={photo} edit={edit} view={view}/>
   <Segments items={views} value={view} onChange={setView}/>
   <Segments items={tabs} value={tab} onChange={setTab} underline/>
   {tab==='Cámara'
    ?<Strip key="cameras" photo={photo} items={cameraItems} value={camera} onChange={setCamera}/>
    :<Strip key="films" photo={photo} items={filmItems} value={film} onChange={next=>{if(next===film)return;setFilm(next);setDevelopment({});}}/>}
   {tab==='Película'&&isFilmId(film)&&<FilmControls {...development} film={film} onChange={patch=>setDevelopment(value=>({...value,...patch}))}/>}
   {tab==='Cámara'&&<Button secondary onPress={()=>setGrid(true)}>{t('Comparar cámaras')}</Button>}
   <Dial value={strength} onChange={setStrength}/>
   <Txt size={12} color={C.muted}>{t('El revelado reemplaza el color y los efectos actuales. Tu foto original se conserva.')}</Txt>
   {album&&album.photos.length>1&&<Button secondary onPress={()=>confirmAlbum(album)}>
    {t('Revelar álbum · {count} fotos',{count:album.photos.length})}
   </Button>}
  </ScrollView>
  <Button style={styles.apply} onPress={()=>{apply(edit);close();}}>{t('Aplicar revelado')}</Button>
 </Sheet>;
}

const styles=StyleSheet.create({
 columns:{justifyContent:'space-evenly',paddingBottom:8},
 content:{gap:10},
 preview:{alignSelf:'center',overflow:'hidden',borderRadius:8,backgroundColor:C.surface},
 before:{position:'absolute',left:0,top:0,bottom:0,overflow:'hidden'},
 divider:{position:'absolute',top:0,bottom:0,width:1,backgroundColor:C.ink},
 badge:{position:'absolute',top:8,padding:5,borderRadius:6,backgroundColor:'#0009'},
 strip:{flexGrow:0},
 tile:{width:tileWidth,alignItems:'center',gap:2},
 frame:{padding:2,borderWidth:1.5,borderRadius:9,borderColor:'transparent'},
 selected:{borderColor:C.amber},
 image:{width:size,height:size,overflow:'hidden',borderRadius:6},
 name:{letterSpacing:0,paddingHorizontal:3},
 apply:{marginTop:12},
});
