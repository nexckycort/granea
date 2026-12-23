import {LibraryPhoto} from './library-photo';
import {SectionBar,SectionLinks,SelectAll} from './section-bar';
import {LibraryNav} from './library-nav';
import {coverFrame} from './roll-order';
import {FlatList,Image,Pressable,StyleSheet,Text,useWindowDimensions,View} from 'react-native';
import {ArrowUpRight,CheckSquare,SettingsIcon} from 'lucide-react-native';
import Svg,{Defs,LinearGradient,Rect,Stop} from 'react-native-svg';
import {PhotoRender} from '../render/engine';
import {images} from '../lib/images';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {Appear} from '../components/ui/appear';
import {dur} from '../components/ui/motion';
import {IconButton,Txt} from '../components/ui/ui';
import {SelectionBar} from './selection-bar';
import type {Photo} from '../editor/model';
import type {LibraryBrowser} from './use-library-browser';

type Props={
 actions:()=>void;
 photos:Photo[];browser:LibraryBrowser;open:(photo:Photo)=>void;
 camera:()=>void;settings:()=>void;add:()=>void;
};

export function Roll({actions,photos,browser,open,camera,settings,add}:Props){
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
    {lead&&!browser.selection?<IconButton icon={CheckSquare} label={t('Seleccionar fotos')} onPress={batch}/>:null}
    <IconButton icon={SettingsIcon} label={t('Configuración')} onPress={settings}/>
   </View>
  </View>
  <SectionBar title={t('Carrete')}>
   {browser.selection?<SelectAll onPress={()=>browser.setSelected(photos.map(p=>p.id))}/>:<SectionLinks current="Recientes" open={browser.setSection}/>}
  </SectionBar>
 </>;
 function edit(photo:Photo){browser.finishSelection();open(photo);}
 return <Appear duration={dur.fast} style={{flex:1,backgroundColor:C.paper}}>
  <FlatList data={photos} keyExtractor={p=>p.id} numColumns={3} ListHeaderComponent={header}
   columnWrapperStyle={{paddingHorizontal:8,gap:4}} initialNumToRender={9} maxToRenderPerBatch={6} windowSize={5}
   renderItem={({item,index})=><LibraryPhoto photo={item} index={index} width={w} selecting={browser.selection} checked={browser.selectedIds.has(item.id)}
    press={()=>browser.selection?browser.selectionToggle(item.id):open(item)} select={()=>browser.selectionToggle(item.id)}/>}/>
  {browser.selection?<SelectionBar count={browser.selected.length} cancel={browser.finishSelection} actions={actions}
   edit={()=>{const photo=photos.find(p=>browser.selectedIds.has(p.id));if(photo)edit(photo);}}/>:<LibraryNav active="Fotos" onChange={browser.setTab} camera={camera} add={add}/>}
 </Appear>;
}
const styles=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center'},
 title:{fontFamily:'InstrumentSerif_400Regular_Italic',color:C.paper,fontSize:54,flexShrink:1,letterSpacing:-1.6},
 brand:{fontFamily:'InstrumentSerif_400Regular_Italic',color:C.paper,fontSize:60,letterSpacing:-2,flex:1},
});
