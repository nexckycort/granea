import {useResource} from '../lib/use-resource';
import {LayoutGrid,Heart} from 'lucide-react-native';
import {Chips,Sheet,Segments,Txt,s} from '../components/ui/ui';
import {matchesCamera} from './catalog-search';
import {finders} from './finder';
import {allDecades,decadeOf,decades} from './collections';
import {memo,useEffect,useMemo,useRef,useState} from 'react';
import {FlatList,StyleSheet,Text,TextInput,View} from 'react-native';
import {haptic} from '../components/ui/haptics';
import {FavoriteBadge} from '../components/ui/favorite-badge';
import {Press} from '../components/ui/press';
import {useTranslation} from '../i18n/language-provider';
import {assetFile} from '../lib/asset-file';
import {images} from '../lib/images';
import {wheelItem} from '../library/roll-order';
import {PhotoRender} from '../render/engine';
import {C} from '../theme/theme';
import {cameraEdit,type CameraLook,type cameras} from './analog-camera';

type Profile=typeof cameras[number];
type Sample=Awaited<ReturnType<typeof assetFile>>;
const size=46;
const step=92;

const Thumbnail=memo(function Thumbnail({sample,edit}:{sample:Sample;edit:ReturnType<typeof cameraEdit>}){
 return <PhotoRender uri={sample.uri} edit={edit} sourceW={sample.width??1080} sourceH={sample.height??1350} width={size} height={size}/>;
});

const loadSample=()=>assetFile(images.portrait);

export function CameraWheel({variant,items,look,select,favorites,toggleFavorite}:{variant:'strip'|'catalog';favorites:Profile['id'][];toggleFavorite:(id:Profile['id'])=>void;items:Profile[];look:CameraLook;select:(item:Profile)=>void}){
 const t=useTranslation();
 const ref=useRef<FlatList<Profile>>(null);
 const [open,setOpen]=useState(false);
 const [query,setQuery]=useState('');
 const [mode,setMode]=useState('Todas');
 const [decade,setDecade]=useState<typeof decades[number]|typeof allDecades>(allDecades);
 const [width,setWidth]=useState(0);
 const hold=(id:Profile['id'])=>{toggleFavorite(id);haptic('hold');};
 const label=(item:Profile,favorite:boolean)=>favorite?t(item.name)+', '+t('Favoritas'):t(item.name);
 const hint=(favorite:boolean)=>t(favorite?'Quitar de favoritas':'Añadir a favoritas');
 const resource=useResource(loadSample);
 const sample=resource.kind==='ready'?resource.value:undefined;
 const {seed,exposure,temperature,profile,film,push,halation,flashTone,fish}=look;
 const edits=useMemo(()=>items.map(({id})=>cameraEdit({profile:id,seed,exposure,temperature,film,push,halation,flashTone,fish,crop:'1:1'})),[items,seed,exposure,temperature,film,push,halation,flashTone,fish]);
 const current=items.findIndex(item=>item.id===profile);
 // The wheel clicks once for each camera it passes, but only while a finger moves it.
 const turning=useRef(false),passed=useRef(profile);
 useEffect(()=>{
  if(width&&current>=0&&!turning.current)ref.current?.scrollToIndex({index:current,animated:true});
 },[width,current]);
 function settle(offset:number){
  const next=wheelItem(items,offset,step);
  if(next&&next.id!==profile)select(next);
 }
 const results=open?items.flatMap((item,index)=>{
  const favorite=favorites.includes(item.id);
  if(mode==='Favoritas'&&!favorite||decade!==allDecades&&decadeOf[item.id]!==decade)return [];
  return matchesCamera(query,item.name,t(item.name),item.format,t(item.format),finders[item.id].code,t(item.tip),t(decadeOf[item.id]))
   ?[{item,index,favorite}]:[];
 }):[];
 if(variant==='strip')return <View style={styles.wheel} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
  {width>0?<FlatList ref={ref} key={width} horizontal data={items} initialScrollIndex={Math.max(0,current)}
   initialNumToRender={5} windowSize={3} keyExtractor={item=>item.id}
   contentContainerStyle={{paddingHorizontal:(width-step)/2}}
   showsHorizontalScrollIndicator={false} snapToInterval={step} decelerationRate="fast" disableIntervalMomentum
   getItemLayout={(_,index)=>({length:step,offset:step*index,index})}
   scrollEventThrottle={16}
   onScrollBeginDrag={()=>{turning.current=true;passed.current=profile;}}
   onScroll={e=>{
    const next=wheelItem(items,e.nativeEvent.contentOffset.x,step);
    if(!turning.current||!next||next.id===passed.current)return;
    passed.current=next.id;haptic('tick');
   }}
   onScrollEndDrag={e=>{if(Math.abs(e.nativeEvent.velocity?.x??0)<.05)settle(e.nativeEvent.contentOffset.x);}}
   onMomentumScrollEnd={e=>{turning.current=false;settle(e.nativeEvent.contentOffset.x);}}
   renderItem={({item,index})=>{
    const selected=index===current,favorite=favorites.includes(item.id);
    return <Press style={styles.item} accessibilityRole="button" accessibilityState={{selected}}
     accessibilityLabel={label(item,favorite)} accessibilityHint={hint(favorite)} onLongPress={()=>hold(item.id)}
     onPress={()=>{select(item);}}>
     <View style={[styles.frame,selected&&{borderColor:finders[item.id].accent}]}>
      <View style={styles.photo}>{sample?<Thumbnail sample={sample} edit={edits[index]}/>:null}{favorite&&<FavoriteBadge/>}</View>
     </View>
     <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.name,selected&&{color:finders[item.id].accent}]}>{t(item.name)}</Text>
    </Press>;
   }}/> :null}
 </View>;
 return <>
 <View style={styles.actions}>
 <Press accessibilityRole="button" accessibilityState={{selected:favorites.includes(profile)}} accessibilityLabel={t('Cambiar cámara favorita')} onPress={()=>{toggleFavorite(profile);haptic('tap');}} style={styles.browse}>
  <Heart size={16} color={favorites.includes(profile)?C.amber:C.sand} fill={favorites.includes(profile)?C.amber:'none'}/><Txt size={14} color={favorites.includes(profile)?C.amber:C.sand}>{t('Favorita')}</Txt>
 </Press>
 <Press accessibilityRole="button" onPress={()=>{setMode('Todas');setDecade(allDecades);setQuery('');setOpen(true);}} style={styles.browse}>
  <LayoutGrid size={16} color={C.sand}/><Txt size={14} color={C.sand}>{t('Explorar cámaras')}</Txt>
 </Press>
 </View>
 <Sheet visible={open} title={t('Explorar cámaras')} onClose={()=>setOpen(false)}>
  <TextInput cursorColor={C.amber} selectionColor={C.amber} style={s.textInput} accessibilityLabel={t('Buscar cámara')} placeholder={t('Nombre, formato o escena')} placeholderTextColor={C.muted}
   autoCorrect={false} value={query} onChangeText={setQuery} returnKeyType="search"/>
  <Segments items={['Todas','Favoritas']} value={mode} onChange={setMode} underline/>
  <View style={styles.decades}><Chips items={[allDecades,...decades]} value={decade} onChange={setDecade}/></View>
  <FlatList data={results} numColumns={2} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
   initialNumToRender={3} windowSize={3} keyExtractor={row=>row.item.id}
   ListEmptyComponent={<Txt style={{padding:16}}>{mode==='Favoritas'&&!favorites.length?t('Marca una cámara con el corazón para verla aquí.'):t('No se encontraron cámaras.')}</Txt>}
   renderItem={({item:{item,index,favorite}})=><Press accessibilityRole="button" accessibilityState={{selected:index===current}}
    accessibilityLabel={label(item,favorite)} accessibilityHint={hint(favorite)} onLongPress={()=>hold(item.id)} style={[styles.card,index===current&&{borderColor:finders[item.id].accent}]}
    onPress={()=>{select(item);setOpen(false);}}>
    <View style={styles.photo}>{sample?<Thumbnail sample={sample} edit={edits[index]}/>:null}{favorite&&<FavoriteBadge/>}</View>
    <Txt weight="600" style={{textAlign:'center'}}>{t(item.name)}</Txt>
    <Txt size={12} color={C.muted}>{t(item.format)}</Txt>
    <Txt size={12} color={C.muted}>{t(decadeOf[item.id])}</Txt>
   </Press>}/>
 </Sheet>
 </>;
}

const styles=StyleSheet.create({
 // The keyboard leaves little height, and only the list may give some up.
 decades:{flexShrink:0},
 actions:{flexDirection:'row',justifyContent:'center',gap:26},
 browse:{flexDirection:'row',alignItems:'center',gap:7,minHeight:44},
 card:{width:'48%',margin:'1%',padding:9,gap:5,alignItems:'center',borderRadius:14,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},
 wheel:{height:78},
 item:{width:step,alignItems:'center',gap:3},
 frame:{padding:2,borderRadius:11,borderWidth:2,borderColor:'transparent'},
 photo:{width:size,height:size,borderRadius:7,overflow:'hidden',backgroundColor:C.surface},
 name:{maxWidth:step-4,fontFamily:'InstrumentSerif_400Regular_Italic',fontSize:17,color:C.muted},
});
