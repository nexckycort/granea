import {ScrollView,StyleSheet,View} from 'react-native';
import {Press} from '../components/ui/press';
import {WandSparkles} from 'lucide-react-native';
import {Button,Control,Segments} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {hairColors,hairNames,type Settings} from './model';

const brushes=['Añadir','Quitar'] as const;
export type HairBrush=typeof brushes[number];

/** Automatic selection, what the brush does to it, and the dye. */
export function HairPanel({settings,selected,brush,onBrush,onSelect,onChange}:{
 settings:Settings;
 /** True when there is dyed hair for the brush to refine. */
 selected:boolean;
 brush:HairBrush;onBrush:(brush:HairBrush)=>void;onSelect:()=>void;onChange:(change:Partial<Settings>)=>void;
}){
 const t=useTranslation();
 return <>
  <View style={styles.row}>
   <Button secondary icon={WandSparkles} style={styles.half} onPress={onSelect}>{t('Seleccionar cabello')}</Button>
   {selected?<View style={styles.half}><Segments items={brushes} value={brush} onChange={onBrush}/></View>:null}
  </View>
  <Control name={t('Alcance del tono')} min={0} max={100} resetValue={50} value={settings.reach} format={value=>Math.round(value)+' %'} onChange={reach=>onChange({reach})}/>
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colors}>
   {hairNames.map(name=><Press key={name} accessibilityRole="button" accessibilityLabel={t(name)} accessibilityState={{selected:settings.color===name}}
    onPress={()=>onChange({color:name})} style={[styles.color,{borderColor:settings.color===name?C.amber:'transparent'}]}>
    <View style={[styles.swatch,{backgroundColor:hairColors[name]}]}/>
   </Press>)}
  </ScrollView>
 </>;
}
const styles=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center',gap:8},
 half:{flex:1},
 colors:{gap:4,paddingVertical:4},
 color:{width:44,height:44,borderRadius:22,borderWidth:2,alignItems:'center',justifyContent:'center'},
 swatch:{width:32,height:32,borderRadius:16},
});
