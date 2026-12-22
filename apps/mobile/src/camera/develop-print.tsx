import {useWindowDimensions,Modal,Pressable,StyleSheet} from 'react-native';
import Animated,{FadeIn,SlideInDown,useReducedMotion} from 'react-native-reanimated';
import type {Photo} from '../editor/model';
import {PhotoRender} from '../render/engine';
import {Txt} from '../components/ui/ui';
import {C} from '../theme/theme';
import {useTranslation} from '../i18n/language-provider';

export function DevelopPrint({photo,done}:{photo:Photo;done:()=>void}){
 const t=useTranslation();
 const reduced=useReducedMotion();
 const {width,height}=useWindowDimensions();
 const [w,h]=photo.edit.crop.split(':').map(Number);
 const ratio=w/h||1;
 const size=Math.min(width*.83,height*.65*ratio,480);
 return <Modal transparent onRequestClose={done}>
  <Pressable accessibilityRole="button" accessibilityLabel={t('Abrir foto revelada')} style={styles.back} onPress={done}>
   <Animated.View style={styles.paper} entering={reduced?undefined:SlideInDown.duration(520)}>
    <Animated.View entering={reduced?undefined:FadeIn.delay(300).duration(1850)}>
     <PhotoRender uri={photo.preview} edit={photo.edit} sourceW={photo.width} sourceH={photo.height} width={size} height={size/ratio}/>
    </Animated.View>
   </Animated.View>
   <Txt>{t('Abrir foto revelada')}</Txt>
  </Pressable>
 </Modal>;
}
const styles=StyleSheet.create({
 back:{flex:1,backgroundColor:'#10100ff5',alignItems:'center',justifyContent:'center',gap:26},
 paper:{padding:7,paddingBottom:24,backgroundColor:C.paper,transform:[{rotate:'-3deg'}]},
});
