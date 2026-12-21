import {coverFrame} from './roll-order';
import {FlatList,Image,Pressable,StyleSheet,Text,useWindowDimensions,View} from 'react-native';
import {ArrowUpRight,Bookmark,Camera,CheckSquare,ImageIcon,Plus,SettingsIcon,SlidersHorizontal} from 'lucide-react-native';
import Svg,{Defs,LinearGradient,Rect,Stop} from 'react-native-svg';
import {PhotoRender} from '../render/engine';
import {images} from '../lib/images';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {IconButton,TabBar,Txt} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import type {LibraryBrowser} from './use-library-browser';

type Props={
 photos:Photo[];browser:LibraryBrowser;open:(photo:Photo)=>void;
 camera:()=>void;settings:()=>void;add:()=>void;demo:()=>void;
};

export function Roll({photos,browser,open,camera,settings,add,demo}:Props){
 const t=useTranslation();
 const {width,height}=useWindowDimensions();
 const h=Math.min(530,Math.round(height*.49));
 const w=(width-24)/3;
 const lead=coverFrame(photos);
 const batch=()=>browser.setSelection(true);
 const header=<>
  <View style={{height:h}}>
   <Pressable accessibilityRole="button" accessibilityLabel={lead?t('Continuar'):t('Importar')} onPress={()=>lead?open(lead):add()} style={StyleSheet.absoluteFill}>
    {lead?<PhotoRender uri={lead.preview} edit={lead.edit} width={width} height={h} sourceW={lead.width} sourceH={lead.height}/>:<Image source={images.cover} style={[StyleSheet.absoluteFill,{width,height:h}]}/>}
    <Svg width={width} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
     <Defs><LinearGradient id="veil" x1="0" y1="0" x2="0%" y2="100%">
      <Stop offset="0" stopColor={C.black} stopOpacity=".62"/><Stop offset=".36" stopColor={C.black} stopOpacity=".02"/>
      <Stop offset=".58" stopColor={C.black} stopOpacity=".02"/><Stop offset="1" stopColor={C.black} stopOpacity=".82"/>
     </LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#veil)"/>
    </Svg>
    <View style={{position:'absolute',left:18,right:80,bottom:15}}>
     <Txt size={10} color={C.amber} weight="600" style={{letterSpacing:2}}>{(lead?(lead.history.length>1?t('Última edición'):t('Última foto')):t('Fotos')).toUpperCase()}</Txt>
     <View style={styles.row}><Text adjustsFontSizeToFit numberOfLines={1} style={styles.title}>{lead?t('Continuar'):t('Importar')}</Text><ArrowUpRight size={30} color={C.paper}/></View>
    </View>
   </Pressable>
   <View pointerEvents="box-none" style={[styles.row,{paddingLeft:17,paddingRight:6,paddingTop:6}]}>
    <Text pointerEvents="none" style={styles.brand}>granea.</Text>
    {lead?<IconButton icon={CheckSquare} label={t('Seleccionar fotos')} onPress={batch}/>:null}
    <IconButton icon={SettingsIcon} label={t('Configuración')} onPress={settings}/>
   </View>
   <View style={styles.camera}><IconButton icon={Camera} label={t('Cámara')} onPress={camera}/></View>
  </View>
  <View style={[styles.row,{paddingHorizontal:14,paddingVertical:7}]}>
   <Text style={styles.roll}>{t('Carrete')}</Text>
   {['Álbumes','Favoritas','Lote'].map(label=><Pressable accessibilityRole="button" key={label} style={styles.link} onPress={()=>label==='Lote'?batch():browser.setSection(label)}>
    <Txt color={C.black} size={12} weight="600">{t(label)}</Txt>
   </Pressable>)}
  </View>
 </>;
 return <View style={{flex:1,backgroundColor:C.paper}}>
  <FlatList data={photos} keyExtractor={p=>p.id} numColumns={3} ListHeaderComponent={header}
   ListEmptyComponent={<Pressable onPress={demo} accessibilityRole="button" style={{padding:22}}><Txt color={C.black}>{t('Explorar con fotos de ejemplo')} ↗</Txt></Pressable>}
   columnWrapperStyle={{paddingHorizontal:8,gap:4}} initialNumToRender={9} maxToRenderPerBatch={6} windowSize={5}
   renderItem={({item:p,index})=><Pressable accessibilityRole="button" accessibilityLabel={p.name} onPress={()=>open(p)} onLongPress={()=>{batch();browser.selectionToggle(p.id);}}>
    {p.history.length>1?<PhotoRender uri={p.thumb??p.preview} edit={p.edit} width={w} height={w*1.18} sourceW={p.width} sourceH={p.height}/>:<Image source={{uri:p.thumb??p.preview}} style={{width:w,height:w*1.18}}/>}
    <Txt size={10} color={C.black} style={{paddingVertical:5,fontVariant:['tabular-nums']}}>{String(index+1).padStart(2,'0')}{p.favorite?'  ♥':''}</Txt>
   </Pressable>}/>
  <View style={[styles.row,{backgroundColor:C.bg,paddingRight:13}]}>
   <View style={{flex:1}}><TabBar active="Fotos" items={[{name:'Fotos',icon:ImageIcon},{name:'Presets',icon:Bookmark},{name:'Herramientas',icon:SlidersHorizontal}]} onChange={v=>{if(v==='Presets'||v==='Herramientas')browser.setTab(v);}}/></View>
   <View style={{backgroundColor:C.amber,borderRadius:25}}><IconButton icon={Plus} color={C.black} label={t('Importar')} onPress={add}/></View>
  </View>
 </View>;
}
const styles=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center'},
 link:{minHeight:44,paddingHorizontal:6,justifyContent:'center'},
 title:{fontFamily:'InstrumentSerif_400Regular_Italic',color:C.paper,fontSize:54,flexShrink:1,letterSpacing:-1.6},
 brand:{fontFamily:'InstrumentSerif_400Regular_Italic',color:C.paper,fontSize:60,letterSpacing:-2,flex:1},
 roll:{fontFamily:'InstrumentSerif_400Regular',color:C.black,fontSize:35,letterSpacing:-1,flex:1},
 camera:{position:'absolute',bottom:24,right:17,borderRadius:26,padding:3,backgroundColor:C.bg,borderWidth:1,borderColor:C.muted},
});
