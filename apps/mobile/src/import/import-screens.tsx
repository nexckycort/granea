import {images} from '../lib/images';
import { Image, ImageBackground, Pressable, StyleSheet, View } from 'react-native';
import { ArrowRight, Check, ImageIcon } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { C } from '../theme/theme';
import { useTranslation } from '../i18n/language-provider';
import { type ImportItem } from '../library/storage';
import { Brand, Button, Header, Txt, s } from '../components/ui/ui';

export function WelcomeScreen(props: { onStart: () => void; onOpenLibrary: () => void }) {
 const t = useTranslation();
return <View style={{flex:1,backgroundColor:C.bg}}><ImageBackground source={images.cover} resizeMode="cover" style={{flex:1}}><LinearGradient colors={['#11111025','#11111010','#11111099','#111110']} locations={[0,.45,.72,1]} style={StyleSheet.absoluteFill}/><View style={{flex:1,padding:25,justifyContent:'space-between'}}><View style={{marginTop:80,alignItems:'center',gap:8}}><Brand size={65}/><Txt size={17} color={C.sand}>{t('Editor de fotos.')}</Txt></View><View style={{gap:18,paddingBottom:19}}><Txt size={16} style={{textAlign:'center',lineHeight:24}}>{t('Edición profesional.')}{"\n"}{t('Filtros con carácter.')}{"\n"}{t('Totalmente gratis.')}</Txt><Button icon={ArrowRight} onPress={props.onStart}>{t('Comenzar')}</Button><Pressable onPress={props.onOpenLibrary} style={{alignItems:'center',padding:8}}><Txt color={C.sand}>{t('Ver biblioteca')}</Txt></Pressable><Txt size={11} color={C.muted} style={{textAlign:'center'}}>{t('De evuo.')}</Txt></View></View></ImageBackground></View>}
export function ImportScreen(props: {
   screen: 'importConfirm' | 'importing' | 'importDone';
   pending: ImportItem[];
   imported: number;
   progress: number;
   onBack: () => void;
   onImport: () => void;
   onCancel: () => void;
   onOpenLibrary: () => void;
   onImportMore: () => void;
 }) {
  const t = useTranslation();
  const {screen, pending, imported, progress} = props;
  if(screen==='importConfirm')return <View style={s.screen}><Header title={t(pending.length===1?'Importar {count} foto':'Importar {count} fotos',{count:pending.length})} back={props.onBack}/><View style={{flex:1,alignItems:'center',justifyContent:'center',gap:22,padding:25}}><View style={{height:265,width:230,alignItems:'center',justifyContent:'center'}}>{pending.slice(0,3).reverse().map((p,i)=><Image key={p.uri+i} source={{uri:p.uri}} style={{width:166,height:218,borderRadius:10,position:'absolute',transform:[{rotate:(i-1)*8+'deg'},{translateX:(i-1)*20}],borderWidth:1,borderColor:C.line}} resizeMode="cover"/>)}</View><Txt size={19} weight="600">{t(pending.length===1?'Vas a importar {count} foto':'Vas a importar {count} fotos',{count:pending.length})}</Txt><Txt color={C.muted} style={{textAlign:'center'}}>{t('Se guardarán de forma privada en tu biblioteca local.')}</Txt></View><View style={{padding:20}}><Button onPress={props.onImport}>{t('Importar')}</Button></View></View>;
  if(screen==='importing')return <View style={{flex:1,padding:25,justifyContent:'center',gap:25,alignItems:'center'}}><View style={{height:112,width:112,borderRadius:56,borderWidth:4,borderColor:C.line,borderTopColor:C.sand,alignItems:'center',justifyContent:'center'}}><ImageIcon size={36} color={C.sand} strokeWidth={1.5}/></View><Txt size={18} weight="600">{t('Importando fotos…')}</Txt><Txt color={C.muted}>{t('{progress} de {total}',{progress,total:pending.length})}</Txt><View style={{width:'80%',height:4,backgroundColor:C.line,borderRadius:8}}><View style={{width:((progress/Math.max(1,pending.length))*100)+'%',height:4,borderRadius:8,backgroundColor:C.sand}}/></View><Button secondary style={{width:'100%',marginTop:15}} onPress={props.onCancel}>{t('Cancelar')}</Button></View>;
  return <View style={{flex:1,padding:26,justifyContent:'center',alignItems:'center',gap:17}}><View style={{width:82,height:82,backgroundColor:C.olive,borderRadius:45,alignItems:'center',justifyContent:'center'}}><Check size={41} color={C.sand}/></View><Txt size={22} weight="600">{t(imported===1?'{count} foto importada':'{count} fotos importadas',{count:imported})}</Txt><Txt color={C.muted} style={{textAlign:'center'}}>{t('Ya puedes editarlas, organizarlas y usar tus presets.')}</Txt><Button style={{width:'100%',marginTop:20}} onPress={props.onOpenLibrary}>{t('Ver en la biblioteca')}</Button><Pressable onPress={props.onImportMore} style={{padding:12}}><Txt color={C.sand}>{t('Importar más')}</Txt></Pressable></View>
 }
