import type {ReactNode} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {Press} from '../components/ui/press';
import {Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';

const sections=['Recientes','Álbumes','Favoritas'];

/** Title of a light library page. `children` takes the place of the links to the other sections. */
export function SectionBar({title,leading,children}:{title:string;leading?:ReactNode;children:ReactNode}){
 return <View style={[styles.row,{paddingLeft:leading?4:14}]}>
  {leading}
  <Text accessibilityRole="header" adjustsFontSizeToFit minimumFontScale={.6} numberOfLines={1} style={styles.title}>{title}</Text>
  {children}
 </View>;
}
export function SectionLinks({current,open}:{current:string;open:(section:string)=>void}){
 const t=useTranslation();
 return sections.filter(section=>section!==current).map(section=><Press key={section} accessibilityRole="button" haptic="tick" style={styles.link} onPress={()=>open(section)}>
  <Txt color={C.black} size={12} weight="600">{t(section)}</Txt>
 </Press>);
}
export function SelectAll({onPress}:{onPress:()=>void}){
 const t=useTranslation();
 return <Press accessibilityRole="button" haptic="tap" style={styles.link} onPress={onPress}><Txt color={C.black}>{t('Seleccionar todo')}</Txt></Press>;
}

const styles=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center',minHeight:58,paddingRight:8,paddingVertical:7},
 link:{minHeight:44,paddingHorizontal:9,justifyContent:'center'},
 title:{fontFamily:'InstrumentSerif_400Regular',color:C.black,fontSize:35,letterSpacing:-1,flex:1},
});
