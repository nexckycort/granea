import {memo} from 'react';
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import {Check,X} from 'lucide-react-native';
import {C} from '../theme/theme';
import {categories,type Panel} from './editor-categories';
import {useTranslation} from '../i18n/language-provider';
import {haptic} from '../components/ui/haptics';
import {Indicator,useIndicator} from '../components/ui/indicator';
import {Press} from '../components/ui/press';
import {IconButton,Title} from '../components/ui/ui';

export const EditorNav=memo(function EditorNav({current,open,focused}:{focused?:boolean;current:string;open:(panel:Panel)=>void}){
 const t=useTranslation();
 const line=useIndicator(current||undefined,16);
 return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bar} contentContainerStyle={styles.tabs}>
  {(focused?categories.filter(c=>["Presets","Luz","Color"].includes(c.name)):categories).map(({name,panels})=>{
   const selected=current===name;
   return <Press key={name} accessibilityRole="tab" accessibilityState={{selected}}
    onLayout={line.measure(name)} style={styles.tab} onPress={()=>{if(!selected)haptic('tick');open(panels[0]);}}>
    <Text numberOfLines={1} style={[styles.label,selected&&styles.selected]}>{t(name==='Presets'?'Estilos':name)}</Text>
   </Press>;
  })}
  <Indicator style={line.style} bottom={5} height={2}/>
 </ScrollView>;
});

const styles=StyleSheet.create({
 bar:{flexGrow:0,flexShrink:0,borderTopWidth:1,borderColor:C.line},
 tabs:{flexGrow:1,paddingHorizontal:6},
 tab:{flexGrow:1,minWidth:78,paddingHorizontal:14,minHeight:58,alignItems:'center',justifyContent:'center'},
 label:{fontFamily:'InstrumentSerif_400Regular_Italic',fontSize:21,color:C.paper},
 selected:{color:C.amber},
});

export function PanelTitle({title,cancel,commit}:{title:string;cancel:()=>void;commit:()=>void}){
 const t=useTranslation();
 return <View style={{minHeight:60,flexDirection:'row',alignItems:'center',gap:4}}>
  <Title size={40} style={{flex:1}}>{title}</Title>
  <IconButton icon={X} label={t('Cancelar ajustes')} color={C.muted} onPress={cancel}/>
  <View style={{width:8}}/>
  <IconButton icon={Check} label={t('Aplicar ajustes')} onPress={commit}/>
 </View>;
}
