import {StyleSheet,View} from 'react-native';
import {showDialog} from '../components/ui/dialog';
import {Press} from '../components/ui/press';
import {Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C,R} from '../theme/theme';
import {developing,undeveloped} from './develop-queue';
import {useDeveloper,useDevelopQueue} from './develop-provider';

/** One quiet line about the photos already taken: how many are developing, those that failed, or a way to the last one. */
export function DevelopStatus({openLast}:{openLast?:()=>void}){
 const t=useTranslation();
 const developer=useDeveloper();
 const queue=useDevelopQueue();
 const waiting=developing(queue),failed=undeveloped(queue);
 if(waiting)return <View accessible accessibilityLabel={t('Fotos en revelado: {count}',{count:waiting})} style={styles.pill}>
  <Txt size={12} lines={1} color={C.muted} style={styles.count}>{t('Revelando {count}',{count:waiting})}</Txt>
 </View>;
 if(failed)return <Press accessibilityRole="button" haptic="tap" style={styles.touch}
  onPress={()=>showDialog(t('Fotos sin revelar'),t('Fotos que no se pudieron revelar: {count}. Los originales siguen guardados.',{count:failed}),[
   {text:t('Todavía no'),style:'cancel'},
   {text:t('Reintentar'),onPress:()=>developer.retry()},
  ])}>
  <View style={styles.pill}><Txt size={12} lines={1} color={C.danger} style={styles.count}>{t('Sin revelar: {count}',{count:failed})}</Txt></View>
 </Press>;
 if(!openLast)return null;
 return <Press accessibilityRole="button" accessibilityLabel={t('Abrir última foto')} haptic="tap" style={styles.touch} onPress={openLast}>
  <View style={styles.pill}><Txt size={12} lines={1} color={C.amber}>{t('Última foto')}</Txt></View>
 </Press>;
}

const styles=StyleSheet.create({
 touch:{minHeight:44,justifyContent:'center'},
 pill:{paddingHorizontal:11,paddingVertical:6,borderRadius:R.pill,backgroundColor:'#101010C8'},
 count:{fontVariant:['tabular-nums']},
});
