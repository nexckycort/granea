import {LinearGradient} from 'expo-linear-gradient';
import {useResource} from '../lib/use-resource';
import {LayoutDashboard,Search,Heart,Check} from 'lucide-react-native';
import {Modal} from '../components/ui/dialog';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Header,Title,Txt} from '../components/ui/ui';
import {matchesCamera} from './catalog-search';
import {finders} from './finder';
import {decadeOf} from './collections';
import {memo,useEffect,useMemo,useRef,useState} from 'react';
import {FlatList,ScrollView,StyleSheet,TextInput,View} from 'react-native';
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
const step=72,searchWidth=50,searchInset=6;
const groups=['Todas','Vintage','Cálidos','Fríos','B&N'] as const;
type Group=typeof groups[number];
function group(id:Profile['id']):Group{
 switch(id){
  case 'street':case 'silver':return 'B&N';
  case 'via-bahia':case 'via-cordillera':case 'via-salitre':
  case 'landscape':case 'coast':case 'tape':case 'wide':case 'C8':case 'C7':case 'G4':case 'G6':case 'L9':case 'tr-muelle':return 'Fríos';
  case 'via-panela':case 'G8':case 'portrait':case 'burn':case 'dawn':case 'tr-sol':case 'tr-brisa':case 'tr-palma':case 'field':return 'Cálidos';
  case 'via-recreo':case 'night':case 'archive':case 'ccd':case 'disposable':case 'instant':case 'slide':case 'square':case 'toy':return 'Vintage';
 }
}
const gold='#FFDD58';

const Thumbnail=memo(function Thumbnail({sample,edit,size}:{size:number;sample:Sample;edit:ReturnType<typeof cameraEdit>}){
 return <PhotoRender uri={sample.uri} edit={edit} sourceW={sample.width??1080} sourceH={sample.height??1350} width={size} height={size}/>;
});

const loadSample=()=>assetFile(images.portrait);

export function CameraWheel({items,look,select,favorites,toggleFavorite}:{favorites:Profile['id'][];toggleFavorite:(id:Profile['id'])=>void;items:Profile[];look:CameraLook;select:(item:Profile)=>void}){
 const t=useTranslation();
 const ref=useRef<FlatList<Profile>>(null);
 const [open,setOpen]=useState(false);
 const [query,setQuery]=useState('');
 const [mode,setMode]=useState('Todos');
 const [category,setCategory]=useState<Group>('Todas');
 const [grid,setGrid]=useState(0);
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
  if(mode==='Favoritos'&&!favorite||category!=='Todas'&&group(item.id)!==category)return [];
  return matchesCamera(query,item.name,t(item.name),item.format,t(item.format),finders[item.id].code,t(item.tip),t(decadeOf[item.id]))
   ?[{item,index,favorite}]:[];
 }):[];
 const side=Math.max(1,Math.floor((grid-16)/3));
 // The search button occupies only the left edge. Center on the screen, not the remaining strip.
 const leading=searchWidth+searchInset;
 const paddingLeft=Math.max(0,(width-step-leading)/2);
 const close=()=>setOpen(false);
 return <><LinearGradient pointerEvents="none" colors={['#0000','#000A']} style={{position:'absolute',inset:0,top:-42}}/><View style={styles.actions}>
 <Press accessibilityRole="button" accessibilityLabel={t('Explorar cámaras')} onPress={()=>{setMode('Todos');setCategory('Todas');setQuery('');setOpen(true);}} style={styles.search}>
  <LayoutDashboard size={23} color={C.ink}/>
 </Press>
 <View style={styles.wheel} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
  {width>0?<FlatList ref={ref} key={width} horizontal data={items} initialScrollIndex={Math.max(0,current)}
   initialNumToRender={5} windowSize={3} keyExtractor={item=>item.id}
   contentContainerStyle={{paddingLeft,paddingRight:Math.max(0,width-step-paddingLeft)}}
   showsHorizontalScrollIndicator={false} snapToInterval={step} decelerationRate="fast" disableIntervalMomentum
   getItemLayout={(_,index)=>({length:step,offset:step*index,index})}
   scrollEventThrottle={16}
   onScrollBeginDrag={()=>{turning.current=true;passed.current=profile;}}
   onScroll={e=>{
    const next=wheelItem(items,e.nativeEvent.contentOffset.x,step);
    if(!turning.current||!next||next.id===passed.current)return;
    passed.current=next.id;haptic('tick');
   }}
   onScrollEndDrag={e=>{if(Math.abs(e.nativeEvent.velocity?.x??0)<.05){turning.current=false;settle(e.nativeEvent.contentOffset.x);}}}
   onMomentumScrollEnd={e=>{turning.current=false;settle(e.nativeEvent.contentOffset.x);}}
   renderItem={({item,index})=>{
    const selected=index===current,favorite=favorites.includes(item.id);
    return <Press style={styles.item} accessibilityRole="button" accessibilityState={{selected}}
     accessibilityLabel={label(item,favorite)} accessibilityHint={hint(favorite)} onLongPress={()=>hold(item.id)}
     onPress={()=>{select(item);}}>
     <View style={[styles.frame,selected&&{borderColor:gold}]}>
      <View style={[styles.photo,!selected&&styles.small]}>{sample?<Thumbnail sample={sample} size={selected?64:52} edit={edits[index]}/>:null}{favorite&&<FavoriteBadge/>}</View>
     </View>
    </Press>;
   }}/> :null}
 </View>
 </View>
 <Title size={20} style={styles.caption}>{t(items[current]?.name??'')}</Title>
 <Modal visible={open} animationType="slide" onRequestClose={close}>
  <SafeAreaView style={styles.page}>
   <Header title={t('Filtros')} back={close}/>
   <View style={styles.input}>
    <Search size={19} color={C.paper}/>
    <TextInput cursorColor={gold} style={styles.field} accessibilityLabel={t('Buscar filtros')} placeholder={t('Buscar filtros')} placeholderTextColor={C.muted}
     autoCorrect={false} value={query} onChangeText={setQuery}/>
   </View>
   <View style={styles.tabs}>{['Todos','Favoritos'].map(tab=><Press key={tab} accessibilityRole="tab" accessibilityState={{selected:tab===mode}} onPress={()=>setMode(tab)} style={styles.tab}>
    {tab==='Favoritos'&&<Heart size={18} color={mode===tab?gold:C.muted}/>}
    <Title size={21} color={mode===tab?gold:C.muted}>{t(tab)}</Title>
    {mode===tab&&<View style={styles.line}/>}
   </Press>)}</View>
   <View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.groups} keyboardShouldPersistTaps="handled">
    {groups.map(key=><Press key={key} accessibilityRole="button" accessibilityState={{selected:key===category}} onPress={()=>setCategory(key)} style={[styles.chip,key===category&&styles.active]}>
     <Txt size={14} color={key===category?gold:C.ink}>{t(key)}</Txt>
    </Press>)}
   </ScrollView></View>
   <FlatList onLayout={e=>setGrid(e.nativeEvent.layout.width)} data={results} numColumns={3} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
    columnWrapperStyle={{gap:8}} initialNumToRender={4} windowSize={3} keyExtractor={row=>row.item.id}
    ListEmptyComponent={<Txt style={{padding:16}}>{mode==='Favoritos'&&!favorites.length?t('Marca una cámara con el corazón para verla aquí.'):t('No se encontraron cámaras.')}</Txt>}
    renderItem={({item:{item,index,favorite}})=><View style={{width:side,marginBottom:14}}>
     <Press accessibilityRole="button" accessibilityState={{selected:index===current}} accessibilityLabel={label(item,favorite)} accessibilityHint={hint(favorite)}
      onLongPress={()=>hold(item.id)} onPress={()=>{select(item);close();}}>
      <View style={[styles.card,{height:side},index===current&&styles.active]}>
       {sample&&grid>0?<Thumbnail sample={sample} size={Math.ceil(side)} edit={edits[index]}/>:null}
       {index===current&&<View style={styles.check}><Check size={16} color={gold}/></View>}
      </View>
      <Txt size={13} lines={2} color={index===current?gold:C.ink} style={{textAlign:'center',marginTop:4}}>{t(item.name)}</Txt>
     </Press>
     <Press accessibilityRole="button" accessibilityLabel={hint(favorite)+' · '+t(item.name)} accessibilityState={{selected:favorite}} onPress={()=>hold(item.id)} style={styles.heart}>
      <Heart size={18} color="white" fill={favorite?'white':'none'}/>
     </Press>
    </View>}/>
  </SafeAreaView>
 </Modal>
 </>;
}

const styles=StyleSheet.create({
 actions:{flexDirection:'row',alignItems:'center',paddingLeft:searchInset},
 wheel:{flex:1,height:74},
 search:{width:searchWidth,height:50,backgroundColor:'#121013ED',borderRadius:25,alignItems:'center',justifyContent:'center'},
 item:{width:step,alignItems:'center',justifyContent:'center'},
 frame:{width:72,height:72,alignItems:'center',justifyContent:'center',borderRadius:19,borderWidth:2.5,borderColor:'transparent'},
 photo:{width:64,height:64,borderRadius:15,overflow:'hidden',backgroundColor:C.surface},
 small:{width:52,height:52,borderRadius:12,opacity:.78},
 caption:{textAlign:'center',textShadowColor:'#000',textShadowRadius:4,marginBottom:6},
 page:{backgroundColor:'#090708',flex:1,paddingHorizontal:9},
 input:{marginHorizontal:6,flexDirection:'row',alignItems:'center',backgroundColor:C.raised,paddingHorizontal:14,borderRadius:24,gap:10},
 field:{height:44,flex:1,fontSize:19,color:C.ink,fontFamily:'InstrumentSerif_400Regular_Italic'},
 tabs:{flexDirection:'row',borderBottomWidth:1,borderColor:C.line},
 tab:{flex:1,flexDirection:'row',alignItems:'center',justifyContent:'center',height:48,gap:6},
 line:{position:'absolute',bottom:0,width:58,height:3,backgroundColor:gold,borderRadius:3},
 groups:{gap:8,paddingVertical:12,paddingHorizontal:5},
 chip:{height:34,paddingHorizontal:14,justifyContent:'center',borderRadius:20,backgroundColor:C.raised,borderWidth:1,borderColor:'transparent'},
 card:{borderRadius:16,borderWidth:1.5,borderColor:'transparent',overflow:'hidden',alignItems:'center',justifyContent:'center',backgroundColor:C.surface},
 active:{borderColor:gold},
 heart:{position:'absolute',top:0,right:0,width:42,height:42,alignItems:'center',justifyContent:'center'},
 check:{position:'absolute',bottom:6,left:6,borderRadius:14,padding:4,backgroundColor:'#111C'},
});
