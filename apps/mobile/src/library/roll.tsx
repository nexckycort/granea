import {useFlag,useNexo} from '@nexckycort/nexo/react';
import {recapBannerFlag,recapBannerDefault} from './recap-banner';
import {router} from 'expo-router';
import {depthOf} from '../lens/depth';
import {LibraryPhoto} from './library-photo';
import {SectionBar,SectionLinks,SelectAll} from './section-bar';
import {coverFrame} from './roll-order';
import {useEffect,useLayoutEffect,useRef} from 'react';
import Animated,{useAnimatedStyle,useSharedValue,withDelay,withTiming} from 'react-native-reanimated';
import {AppState,FlatList,Image,StyleSheet,Text,useWindowDimensions,View} from 'react-native';
import {ArrowUpRight,CheckSquare,SettingsIcon} from 'lucide-react-native';
import Svg,{Defs,LinearGradient,Rect,Stop} from 'react-native-svg';
import {PhotoRender} from '../render/engine';
import {images} from '../lib/images';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {dur} from '../components/ui/motion';
import {Press} from '../components/ui/press';
import {TabHeader} from '../components/ui/tab-header';
import {IconButton,Txt} from '../components/ui/ui';
import {SelectionBar} from './selection-bar';
import type {Origin} from '../editor/flight';
import type {Photo} from '../editor/model';
import type {Panel} from '../editor/editor-categories';
import type {LibraryBrowser} from './use-library-browser';

type Props={
 actions:()=>void;
 /** Whether the roll is in front. Behind another view it stays mounted, without being drawn. */
 shown:boolean;
 photos:Photo[];browser:LibraryBrowser;open:(id:string,panel?:Panel,from?:Origin)=>void;
 settings:()=>void;add:()=>void;
};

export function Roll({shown,actions,photos,browser,open:openPhoto,settings,add}:Props){
 const t=useTranslation();
 const {width,height}=useWindowDimensions();
 const h=Math.min(530,Math.round(height*.49));
 const w=(width-24)/3;
 const lead=coverFrame(photos);
 const selecting=shown&&browser.selection;
 const nexo=useNexo();
 const banner=useFlag(recapBannerFlag,recapBannerDefault);
 useEffect(()=>{
  const listener=AppState.addEventListener('change',state=>{
   if(state==='active')void nexo.refresh();
  });
  return ()=>listener.remove();
 },[nexo]);
 const list=useRef<FlatList<Photo>>(null);
 // New photos go to the top, so the roll returns there to show them.
 const newest=photos[0]?.id,amount=useRef(photos.length);
 useLayoutEffect(()=>{
  const added=photos.length>amount.current;
  amount.current=photos.length;
  if(added)list.current?.scrollToOffset({offset:0,animated:false});
 },[newest,photos.length]);
 const drawn=useSharedValue(shown?1:0);
 useLayoutEffect(()=>{drawn.set(shown?1:withDelay(dur.base,withTiming(0,{duration:0})));},[shown,drawn]);
 const visible=useAnimatedStyle(()=>({opacity:drawn.get()}));
 // The styles panel opens by itself only on a photo without edits.
 const open=(photo:Photo,from?:Origin)=>openPhoto(photo.id,photo.history.length>1?undefined:'Filtros',from);
 const batch=()=>browser.startSelection();
 const header=<>
  <View style={{height:h}}>
   <Press scale={1} dim={.9} accessibilityRole="button" accessibilityLabel={lead?t('Continuar'):t('Importar')} onPress={()=>lead?open(lead):add()} style={StyleSheet.absoluteFill}>
    {lead?<PhotoRender uri={lead.preview} placeholder={lead.thumb} edit={lead.edit} depth={depthOf(lead)} width={width} height={h} sourceW={lead.width} sourceH={lead.height}/>:<Image source={images.cover} style={[StyleSheet.absoluteFill,{width,height:h}]}/>}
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
   </Press>
   <TabHeader>
    {lead&&!selecting?<IconButton icon={CheckSquare} label={t('Seleccionar fotos')} onPress={batch}/>:null}
    <IconButton icon={SettingsIcon} label={t('Configuración')} onPress={settings}/>
   </TabHeader>
  </View>
  {banner&&!selecting&&<Press accessibilityRole="button" onPress={()=>router.push({pathname:'/collage',params:{recap:'1'}})} style={{margin:14,borderRadius:18,backgroundColor:C.raised,padding:16,flexDirection:'row',alignItems:'center'}}>
   <View style={{flex:1,gap:5}}><Txt color={C.amber} size={10} weight="600">NUEVA PLANTILLA</Txt><Text style={[styles.title,{fontSize:24}]}>Crea tu collage del 2026</Text><Txt size={13}>Usar plantilla ↗</Txt></View>
   {[images.coast,images.flowers].map((source,i)=><View key={i} style={{padding:4,paddingBottom:13,backgroundColor:'#fffefa',marginLeft:-10,transform:[{rotate:i?'9deg':'-8deg'}]}}><Image source={source} style={{width:50,height:54}}/></View>)}
  </Press>}
  <SectionBar title={t('Carrete')}>
   {selecting?<SelectAll onPress={()=>browser.setSelected(photos.map(p=>p.id))}/>:<SectionLinks current="Recientes" open={browser.setSection}/>}
  </SectionBar>
 </>;
 function edit(photo:Photo){browser.finishSelection();open(photo);}
 return <Animated.View style={[styles.roll,visible]} pointerEvents={shown?'auto':'none'}
  importantForAccessibility={shown?'auto':'no-hide-descendants'} accessibilityElementsHidden={!shown}>
  <FlatList ref={list} data={photos} keyExtractor={p=>p.id} numColumns={3} ListHeaderComponent={header}
   columnWrapperStyle={{paddingHorizontal:8,gap:4}} initialNumToRender={9} maxToRenderPerBatch={6} windowSize={5}
   renderItem={({item,index})=><LibraryPhoto photo={item} index={index} width={w} selecting={selecting} checked={selecting&&browser.selectedIds.has(item.id)}
    press={from=>selecting?browser.selectionToggle(item.id):open(item,from)} select={()=>browser.selectionToggle(item.id)}/>}/>
  {selecting&&<SelectionBar count={browser.selected.length} cancel={browser.finishSelection} actions={actions}
   edit={()=>{const photo=photos.find(p=>browser.selectedIds.has(p.id));if(photo)edit(photo);}}/>}
 </Animated.View>;
}
const styles=StyleSheet.create({
 roll:{flex:1,backgroundColor:C.paper},
 row:{flexDirection:'row',alignItems:'center'},
 title:{fontFamily:'InstrumentSerif_400Regular_Italic',color:C.paper,fontSize:54,flexShrink:1,letterSpacing:-1.6},
});
