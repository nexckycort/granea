import {memo} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {Check,X} from 'lucide-react-native';
import {C} from '../theme/theme';
import {categories,type Panel} from './editor-categories';
import {useTranslation} from '../i18n/language-provider';
import {IconButton,Title} from '../components/ui/ui';

export const EditorNav=memo(function EditorNav({current,open,focused}:{focused?:boolean;current:string;open:(panel:Panel)=>void}){
 const t=useTranslation();
 return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bar} contentContainerStyle={styles.tabs}>
  {(focused?categories.filter(c=>["Presets","Luz","Color"].includes(c.name)):categories).map(({name,panels})=>{
   const selected=current===name;
   return <Pressable key={name} accessibilityRole="tab" accessibilityState={{selected}}
    style={styles.tab} onPress={()=>open(panels[0])}>
    <Text numberOfLines={1} style={[styles.label,selected&&styles.selected]}>{t(name==='Presets'?'Estilos':name)}</Text>
    {selected?<View style={styles.indicator}/>:null}
   </Pressable>;
  })}
 </ScrollView>;
});

const styles=StyleSheet.create({
 bar:{flexGrow:0,flexShrink:0,borderTopWidth:1,borderColor:C.line},
 tabs:{flexGrow:1,paddingHorizontal:6},
 tab:{flexGrow:1,minWidth:78,paddingHorizontal:14,minHeight:58,alignItems:'center',justifyContent:'center'},
 label:{fontFamily:'InstrumentSerif_400Regular_Italic',fontSize:21,color:C.paper},
 selected:{color:C.amber},
 indicator:{position:'absolute',bottom:5,width:25,height:2,backgroundColor:C.amber},
});

export function PanelTitle({title,cancel,commit}:{title:string;cancel:()=>void;commit:()=>void}){
 const t=useTranslation();
 return <View style={{minHeight:60,flexDirection:'row',alignItems:'center',gap:4}}>
  <Title size={40} style={{flex:1}}>{title}</Title>
  <IconButton icon={X} label={t('Cancelar ajustes')} color={C.muted} onPress={cancel}/>
  <IconButton icon={Check} label={t('Aplicar ajustes')} onPress={commit}/>
 </View>;
}
