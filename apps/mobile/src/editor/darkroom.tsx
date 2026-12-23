import {StyleSheet,View} from 'react-native';
import Slider from '@react-native-community/slider';
import {C} from '../theme/theme';
import {useTranslation} from '../i18n/language-provider';
import {Txt} from '../components/ui/ui';

export function Dial({value,onChange,disabled=false}:{value:number;disabled?:boolean;onChange:(v:number)=>void}){
 const t=useTranslation();
 return <View style={{paddingHorizontal:6,opacity:disabled?.35:1}}>
  <View style={{flexDirection:'row',justifyContent:'space-between'}}>
   <Txt size={11} color={C.muted}>{t('Intensidad')}</Txt><Txt size={12} color={C.amber}>{Math.round(value)}</Txt>
  </View>
  <View style={{height:42,justifyContent:'center'}}>
   <View pointerEvents="none" style={styles.scale}>{ticks}</View>
   <Slider disabled={disabled} accessibilityLabel={t('Intensidad')} minimumValue={0} maximumValue={100} value={value} step={1}
    style={{height:42}} thumbTintColor={C.amber} maximumTrackTintColor="transparent" minimumTrackTintColor="transparent" onValueChange={onChange}/>
  </View>
 </View>;
}
const ticks=Array.from({length:41},(_,i)=><View key={i} style={{height:i%5===0?19:9,width:1,backgroundColor:i%5===0?C.paper:C.faint}}/>);
const styles=StyleSheet.create({
 scale:{position:'absolute',left:14,right:14,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
});
