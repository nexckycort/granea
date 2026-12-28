import {router} from 'expo-router';
import {Image,StyleSheet,Text,View} from 'react-native';
import {ArrowUpRight,CheckSquare,SettingsIcon} from 'lucide-react-native';
import Svg,{Defs,LinearGradient,Rect,Stop} from 'react-native-svg';
import {depthOf} from '../lens/depth';
import {PhotoRender} from '../render/engine';
import {images} from '../lib/images';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {Press} from '../components/ui/press';
import {TabHeader} from '../components/ui/tab-header';
import {IconButton,Txt} from '../components/ui/ui';
import {SectionBar,SectionLinks,SelectAll} from './section-bar';
import type {Photo} from '../editor/model';

type Props={
 /** The photo on the cover, or none while the library is empty. */
 lead:Photo|undefined;
 width:number;height:number;selecting:boolean;banner:boolean;
 /** Opens the cover photo, or the import when there is none. */
 resume:()=>void;
 startSelection:()=>void;selectAll:()=>void;settings:()=>void;setSection:(section:string)=>void;
};

/** Cover, banner and title above the photos of the roll. */
export function RollHeader({lead,width,height:h,selecting,banner,resume,startSelection,selectAll,settings,setSection}:Props){
 const t=useTranslation();
 return <>
  <View style={{height:h}}>
   <Press scale={1} dim={.9} accessibilityRole="button" accessibilityLabel={lead?t('Continuar'):t('Importar')} onPress={resume} style={StyleSheet.absoluteFill}>
    {lead?<PhotoRender uri={lead.preview} placeholder={lead.thumb} edit={lead.edit} face={lead.face} depth={depthOf(lead)} width={width} height={h} sourceW={lead.width} sourceH={lead.height}/>:<Image source={images.cover} style={[StyleSheet.absoluteFill,{width,height:h}]}/>}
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
    {lead&&!selecting?<IconButton icon={CheckSquare} label={t('Seleccionar fotos')} onPress={startSelection}/>:null}
    <IconButton icon={SettingsIcon} label={t('Configuración')} onPress={settings}/>
   </TabHeader>
  </View>
  {banner&&!selecting&&<Press accessibilityRole="button" onPress={()=>router.push({pathname:'/collage',params:{recap:'1'}})} style={{margin:14,borderRadius:18,backgroundColor:C.raised,padding:16,flexDirection:'row',alignItems:'center'}}>
   <View style={{flex:1,gap:5}}><Txt color={C.amber} size={10} weight="600">NUEVA PLANTILLA</Txt><Text style={[styles.title,{fontSize:24}]}>Crea tu collage del 2026</Text><Txt size={13}>Usar plantilla ↗</Txt></View>
   {[images.coast,images.flowers].map((source,i)=><View key={i} style={{padding:4,paddingBottom:13,backgroundColor:'#fffefa',marginLeft:-10,transform:[{rotate:i?'9deg':'-8deg'}]}}><Image source={source} style={{width:50,height:54}}/></View>)}
  </Press>}
  <SectionBar title={t('Carrete')}>
   {selecting?<SelectAll onPress={selectAll}/>:<SectionLinks current="Recientes" open={setSection}/>}
  </SectionBar>
 </>;
}

const styles=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center'},
 title:{fontFamily:'InstrumentSerif_400Regular_Italic',color:C.paper,fontSize:54,flexShrink:1,letterSpacing:-1.6},
});
