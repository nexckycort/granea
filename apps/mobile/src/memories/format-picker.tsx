import {StyleSheet,View} from 'react-native';
import {Press} from '../components/ui/press';
import {Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {pageColumns,pageHeight,templates,type Template} from './groups';

const ratios:Record<Template,string>={'Hoja de contactos':'4:5','Historia':'9:16'};
const side=30;

/** Each page format next to a small drawing of its real shape. */
export function FormatPicker({value,onChange}:{value:Template;onChange:(value:Template)=>void}){
 const t=useTranslation();
 return <View style={styles.row}>{templates.map(template=>{
  const active=template===value;
  return <Press key={template} accessibilityRole="button" accessibilityState={{selected:active}} accessibilityLabel={t(template)}
   haptic="tick" onPress={()=>onChange(template)} style={[styles.card,active&&styles.active]}>
   <View style={[styles.page,{width:side*1080/pageHeight(template),borderColor:active?C.amber:C.faint}]}>
    {Array.from({length:3},(_,row)=><View key={row} style={styles.cells}>
     {Array.from({length:pageColumns(template)},(_,column)=><View key={column} style={[styles.cell,{backgroundColor:active?C.amber:C.faint}]}/>)}
    </View>)}
   </View>
   <View style={styles.label}>
    <Txt lines={1} size={13} weight={active?'600':'400'} color={active?C.ink:C.muted}>{t(template)}</Txt>
    <Txt size={11} color={C.muted}>{ratios[template]}</Txt>
   </View>
  </Press>;
 })}</View>;
}

const styles=StyleSheet.create({
 row:{flexDirection:'row',gap:8},
 card:{flex:1,flexDirection:'row',alignItems:'center',gap:10,padding:8,borderRadius:12,borderWidth:1,borderColor:C.surface,backgroundColor:C.surface},
 active:{borderColor:C.amber},
 page:{height:side,padding:2,gap:1.5,borderWidth:1,borderRadius:3},
 cells:{flex:1,flexDirection:'row',gap:1.5},
 cell:{flex:1,borderRadius:1},
 label:{flex:1,gap:1},
});
