import {Thumbnail} from './thumbnail';
import {PhotoTile} from './photo-tile';
import {LibraryNav} from './library-nav';
import {coverFrame} from './roll-order';
import {FlatList,Image,Pressable,StyleSheet,Text,useWindowDimensions,View} from 'react-native';
import {ArrowUpRight,Check,CheckSquare,SettingsIcon} from 'lucide-react-native';
import Svg,{Defs,LinearGradient,Rect,Stop} from 'react-native-svg';
import {PhotoRender} from '../render/engine';
import {images} from '../lib/images';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {Button,IconButton,Txt} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import type {LibraryBrowser} from './use-library-browser';

type Props={
 actions:()=>void;
 menu:(photo:Photo)=>void;photos:Photo[];browser:LibraryBrowser;open:(photo:Photo)=>void;
 camera:()=>void;settings:()=>void;add:()=>void;
};

export function Roll({actions,menu,photos,browser,open,camera,settings,add}:Props){
 const t=useTranslation();
 const {width,height}=useWindowDimensions();
 const h=Math.min(530,Math.round(height*.49));
 const w=(width-24)/3;
 const lead=coverFrame(photos);
 const batch=()=>browser.startSelection();
 const header=<>
  <View style={{height:h}}>
   <Pressable accessibilityRole="button" accessibilityLabel={lead?t('Continuar'):t('Importar')} onPress={()=>lead?open(lead):add()} style={StyleSheet.absoluteFill}>
    {lead?<PhotoRender uri={lead.preview} placeholder={lead.thumb} edit={lead.edit} width={width} height={h} sourceW={lead.width} sourceH={lead.height}/>:<Image source={images.cover} style={[StyleSheet.absoluteFill,{width,height:h}]}/>}
    <Svg width={width} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
     <Defs><LinearGradient id="veil" x1="0" y1="0" x2="0%" y2="100%">
      <Stop offset="0" stopColor={C.black} stopOpacity=".62"/><Stop offset="36%" stopColor={C.black} stopOpacity=".02"/>
      <Stop offset="58%" stopColor={C.black} stopOpacity=".02"/><Stop offset="1" stopColor={C.black} stopOpacity=".82"/>
     </LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#veil)"/>
    </Svg>
    <View style={{position:'absolute',left:18,right:18,bottom:15}}>
     <Txt size={10} color={C.amber} weight="600" style={{letterSpacing:2}}>{(lead?(lead.history.length>1?t('Última edición'):t('Última foto')):t('Fotos')).toUpperCase()}</Txt>
     <View style={styles.row}><Text adjustsFontSizeToFit numberOfLines={1} style={styles.title}>{lead?t('Continuar'):t('Importar')}</Text><ArrowUpRight size={30} color={C.paper}/></View>
    </View>
   </Pressable>
   <View pointerEvents="box-none" style={[styles.row,{paddingLeft:17,paddingRight:6,paddingTop:6}]}>
    <Text pointerEvents="none" style={styles.brand}>granea.</Text>
    {lead?<IconButton icon={CheckSquare} label={t('Seleccionar fotos')} onPress={batch}/>:null}
    <IconButton icon={SettingsIcon} label={t('Configuración')} onPress={settings}/>
   </View>
  </View>
  <View style={[styles.row,{paddingHorizontal:14,paddingVertical:7}]}>
   <Text style={styles.roll}>{t('Carrete')}</Text>
   {browser.selection?<Pressable style={styles.link} onPress={()=>browser.setSelected(photos.map(p=>p.id))}><Txt color={C.black}>{t('Seleccionar todo')}</Txt></Pressable>:['Álbumes' ,'Favoritas','Lote'].map(label=><Pressable accessibilityRole="button" key={label} style={styles.link} onPress={()=>label==='Lote'?batch():browser.setSection(label)}>
    <Txt color={C.black} size={12} weight="600">{t(label)}</Txt>
   </Pressable>)}
  </View>
 </>;
 return <View style={{flex:1,backgroundColor:C.paper}}>
  <FlatList data={photos} keyExtractor={p=>p.id} numColumns={3} ListHeaderComponent={header}
   columnWrapperStyle={{paddingHorizontal:8,gap:4}} initialNumToRender={9} maxToRenderPerBatch={6} windowSize={5}
   renderItem={({item:p,index})=><PhotoTile name={p.name} checked={browser.selected.includes(p.id)} tap={()=>{browser.selectionToggle(p.id);}} edit={()=>{browser.finishSelection();open(p);}} menu={()=>menu(p)}>
    {p.history.length>1?<PhotoRender uri={p.thumb??p.preview} fallback={p.preview} face={p.face} edit={p.edit} width={w} height={w*1.18} sourceW={p.width} sourceH={p.height}/>:<Thumbnail photo={p} style={{width:w,height:w*1.18}}/>}
    {browser.selection&&<View pointerEvents="none" style={[styles.marker,browser.selected.includes(p.id)&&{backgroundColor:C.amber}]}>
     {browser.selected.includes(p.id)&&<Check size={16} color={C.black}/>}
    </View>}
    <Txt size={10} color={C.black} style={{paddingVertical:5,fontVariant:['tabular-nums']}}>{String(index+1).padStart(2,'0')}{p.favorite?'  ♥':''}</Txt>
   </PhotoTile>}/>
  {browser.selection?<View style={{backgroundColor:C.bg,minHeight:65,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:10}}>
   <Button secondary style={{flex:1}} onPress={browser.finishSelection}>{t('Cancelar')}</Button>
   <Button disabled={!browser.selected.length} style={{flex:1}} onPress={actions}>{t('Acciones ({count})',{count:browser.selected.length})}</Button>
  </View>:<LibraryNav active="Fotos" onChange={browser.setTab} camera={camera} add={add}/>}
 </View>;
}
const styles=StyleSheet.create({
 marker:{position:"absolute",top:7,right:7,width:24,height:24,borderRadius:12,borderColor:C.paper,borderWidth:1,backgroundColor:"#0005",alignItems:"center",justifyContent:"center"},
 row:{flexDirection:'row',alignItems:'center'},
 link:{minHeight:44,paddingHorizontal:6,justifyContent:'center'},
 title:{fontFamily:'InstrumentSerif_400Regular_Italic',color:C.paper,fontSize:54,flexShrink:1,letterSpacing:-1.6},
 brand:{fontFamily:'InstrumentSerif_400Regular_Italic',color:C.paper,fontSize:60,letterSpacing:-2,flex:1},
 roll:{fontFamily:'InstrumentSerif_400Regular',color:C.black,fontSize:35,letterSpacing:-1,flex:1},
});
