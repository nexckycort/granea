import type {ReactNode} from 'react';
import {StyleSheet,View} from 'react-native';
import {Pencil,X} from 'lucide-react-native';
import Animated from 'react-native-reanimated';
import {enterBar} from '../components/ui/motion';
import {Button,IconButton} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';

/** Replaces the tab bar while photos are selected. With a single photo, editing it is the main action. */
export function SelectionBar({count,cancel,actions,edit,apply,children}:{
 count:number;cancel:()=>void;actions:()=>void;edit:()=>void;apply?:()=>void;children?:ReactNode;
}){
 const t=useTranslation();
 const single=count===1&&!apply;
 // The background stays still where the tab bar was, and only the controls come up.
 return <View style={styles.bar}><Animated.View entering={enterBar} style={styles.content}>
  {children}
  <View style={styles.row}>
   <IconButton icon={X} label={t('Cancelar selección')} onPress={cancel}/>
   {apply
    ?<Button disabled={!count} style={styles.button} onPress={apply}>{t('Aplicar preset')}</Button>
    :<Button secondary={single} disabled={!count} style={styles.button} onPress={actions}>{t('Acciones ({count})',{count})}</Button>}
   {single&&<Button icon={Pencil} style={styles.button} onPress={edit}>{t('Editar')}</Button>}
  </View>
 </Animated.View></View>;
}

const styles=StyleSheet.create({
 bar:{backgroundColor:C.bg,borderTopWidth:StyleSheet.hairlineWidth,borderColor:C.line,overflow:'hidden'},
 content:{paddingHorizontal:12,paddingVertical:7,gap:9},
 row:{flexDirection:'row',alignItems:'center',gap:9},
 button:{flex:1},
});
