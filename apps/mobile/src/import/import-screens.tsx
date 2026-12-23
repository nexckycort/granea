import {images} from '../lib/images';
import { Image, ImageBackground, StyleSheet, View } from 'react-native';
import { ArrowRight } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { C } from '../theme/theme';
import { useTranslation } from '../i18n/language-provider';
import type { PendingItem } from './imports-provider';
import { Appear } from '../components/ui/appear';
import { Press } from '../components/ui/press';
import { ProgressBar } from '../components/ui/progress';
import { Brand, Button, Title, Txt, s } from '../components/ui/ui';

export function WelcomeScreen(props: { onStart: () => void; onOpenLibrary: () => void }) {
 const t = useTranslation();
return <View style={{flex:1,backgroundColor:C.bg}}><ImageBackground source={images.cover} resizeMode="cover" style={{flex:1}}><LinearGradient colors={['#11111025','#11111010','#11111099','#111110']} locations={[0,.45,.72,1]} style={StyleSheet.absoluteFill}/><Appear rise={14} duration={600} style={{flex:1,padding:25,justifyContent:'space-between'}}><View style={{marginTop:80,alignItems:'center',gap:8}}><Brand size={65}/><Txt size={17} color={C.sand}>{t('Editor de fotos.')}</Txt></View><View style={{gap:18,paddingBottom:19}}><Txt size={16} style={{textAlign:'center',lineHeight:24}}>{t('Edición profesional.')}{"\n"}{t('Filtros con carácter.')}{"\n"}{t('Totalmente gratis.')}</Txt><Button icon={ArrowRight} onPress={props.onStart}>{t('Comenzar')}</Button><Press accessibilityRole="button" onPress={props.onOpenLibrary} style={{alignItems:'center',justifyContent:'center',minHeight:44}}><Txt color={C.sand}>{t('Ver biblioteca')}</Txt></Press><Txt size={11} color={C.muted} style={{textAlign:'center'}}>{t('De evuo.')}</Txt></View></Appear></ImageBackground></View>}
/** Photos drawn from the files being imported. */
export const shownPhotos=3;
/** Imports start on their own, so this screen only shows what is being copied and lets the user stop. */
export function ImportProgress({items,progress,onCancel}:{items:PendingItem[];progress:number;onCancel:()=>void}){
 const t=useTranslation();
 const total=items.length;
 return <View style={[s.screen,styles.progress]}>
  <View style={styles.stack}>{items.filter(item=>item.received!=='raw').slice(0,shownPhotos).reverse().map((item,index,shown)=>{
   const depth=shown.length-1-index;
   return <Image key={item.uri} source={{uri:item.uri}} resizeMode="cover" resizeMethod="resize" style={[styles.print,{transform:[{rotate:[-3,5,-9][depth]+'deg'},{translateX:[0,16,-16][depth]}]}]}/>;
  })}</View>
  <Title size={34}>{t('Importando fotos…')}</Title>
  <Txt color={C.muted} style={{fontVariant:['tabular-nums']}}>{t('{progress} de {total}',{progress,total})}</Txt>
  <ProgressBar label={t('Importando fotos…')} value={progress/Math.max(1,total)} style={{alignSelf:'stretch'}}/>
  <Button secondary style={{alignSelf:'stretch',marginTop:12}} onPress={onCancel}>{t('Cancelar')}</Button>
 </View>;
}

const styles=StyleSheet.create({
 progress:{padding:26,justifyContent:'center',alignItems:'center',gap:14},
 stack:{height:250,width:230,alignItems:'center',justifyContent:'center',marginBottom:12},
 print:{position:'absolute',width:160,height:210,borderRadius:8,borderWidth:4,borderColor:C.paper,backgroundColor:C.raised},
});
