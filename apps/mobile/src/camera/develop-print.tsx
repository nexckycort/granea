import {useEffect,useMemo,useState} from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Modal } from '../components/ui/dialog';
import {Press} from '../components/ui/press';
import Animated,{Easing,SlideInDown,interpolate,useAnimatedStyle,useReducedMotion,useSharedValue,withTiming} from 'react-native-reanimated';
import {clamp,type Photo} from '../editor/model';
import {PhotoRender} from '../render/engine';
import {Txt} from '../components/ui/ui';
import {C} from '../theme/theme';
import {useTranslation} from '../i18n/language-provider';

const ejectTime=900;
const developTime=7000;

/**
 * Instant film clears from an opaque chemical layer to a faint gray image, and color arrives last.
 * Both renders stay still and only opacity changes, so the photo shaders run once each.
 */
export function DevelopPrint({photo,done}:{photo:Photo;done:()=>void}){
 const t=useTranslation();
 const reduced=useReducedMotion();
 const [developed,setDeveloped]=useState(reduced);
 const progress=useSharedValue(reduced?1:0);
 const {width,height}=useWindowDimensions();
 const {edit}=photo;
 const [w,h]=edit.crop.split(':').map(Number);
 const ratio=w/h||1;
 const size=Math.min(width*.83,height*.65*ratio,480);
 const latent=useMemo(()=>({...edit,saturation:-100,contrast:clamp(edit.contrast-35,-100,100),exposure:clamp(edit.exposure+10,-100,100),fade:clamp(edit.fade+35,0,100)}),[edit]);
 useEffect(()=>{
  if(reduced)return;
  progress.set(withTiming(1,{duration:developTime,easing:Easing.linear}));
  const timer=setTimeout(()=>setDeveloped(true),developTime);
  return()=>clearTimeout(timer);
 },[progress,reduced]);
 const color=useAnimatedStyle(()=>({opacity:interpolate(progress.get(),[.4,1],[0,1],'clamp')}));
 const chemicals=useAnimatedStyle(()=>({opacity:interpolate(progress.get(),[.14,.45,.85],[1,.5,0],'clamp')}));
 const image={uri:photo.preview,sourceW:photo.width,sourceH:photo.height,width:size,height:size/ratio};
 return <Modal transparent onRequestClose={done}>
  <Press scale={1} dim={1} accessibilityRole="button" accessibilityLabel={t('Abrir foto revelada')} style={styles.back} onPress={done}>
   <View style={styles.tilt}>
    <Animated.View style={styles.paper} entering={reduced?undefined:SlideInDown.duration(ejectTime).easing(Easing.linear)}>
     <View style={{width:size,height:size/ratio}}>
      {developed?null:<PhotoRender {...image} edit={latent}/>}
      <Animated.View style={[StyleSheet.absoluteFill,color]}><PhotoRender {...image} edit={edit}/></Animated.View>
      {developed?null:<Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,styles.chemicals,chemicals]}/>}
     </View>
    </Animated.View>
   </View>
   <Txt>{developed?t('Abrir foto revelada'):t('Revelando… toca para abrirla ya')}</Txt>
  </Press>
 </Modal>;
}
const styles=StyleSheet.create({
 back:{flex:1,backgroundColor:'#10100ff5',alignItems:'center',justifyContent:'center',gap:26},
 tilt:{transform:[{rotate:'-3deg'}]},
 paper:{padding:7,paddingBottom:24,backgroundColor:C.paper},
 chemicals:{backgroundColor:'#5F706C'},
});
