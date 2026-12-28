import {View,StyleSheet} from 'react-native';
import Animated,{SensorType,useAnimatedSensor,useAnimatedStyle} from 'react-native-reanimated';
import {Press} from '../components/ui/press';
import {Txt,Group,ToggleRow} from '../components/ui/ui';
import {C} from '../theme/theme';
import {useTranslation} from '../i18n/language-provider';
import type {Gear} from './film';

function Horizon(){
 const {sensor}=useAnimatedSensor(SensorType.GRAVITY,{interval:80});
 const style=useAnimatedStyle(()=>{
  const {x,y}=sensor.value;
  const tilt=Math.atan2(x,Math.abs(y));
  return {opacity:x*x+y*y<4?0:1,backgroundColor:Math.abs(tilt)<.035?'#98FFAE':'white',transform:[{rotate:tilt+'rad'}]};
 });
 return <Animated.View style={[styles.horizon,style]}/>;
}
export function Guides({grid,level}:Gear){
 return <View pointerEvents="none" style={styles.guides}>
  {grid&&<>
   <View style={[styles.column,{left:'33.33%'}]}/><View style={[styles.column,{right:'33.33%'}]}/>
   <View style={[styles.row,{top:'33.33%'}]}/><View style={[styles.row,{bottom:'33.33%'}]}/>
  </>}
  {level&&<Horizon/>}
 </View>;
}

type Controls={gear:Gear;change:(patch:Gear)=>void};
const choices=[
 {title:'Líneas de cuadrícula y nivel',grid:true,level:true},
 {title:'Solo líneas de cuadrícula',grid:true,level:false},
 {title:'Solo nivel',grid:false,level:true},
] as const;

export function CompositionGuide({gear,change}:Controls){
 const t=useTranslation();
 const grid=!!gear.grid,level=!!gear.level;
 const enabled=!gear.guideOff&&(grid||level);
 return <>
  <Txt size={17}>{t('Guía de composición')}</Txt>
  <Group>
   <ToggleRow title={t(enabled?'Activado':'Desactivado')} value={enabled} divider={false}
    onChange={on=>change({guideOff:!on,grid:grid||!level,level})}/>
  </Group>
  {enabled&&<Group>
   {choices.map(option=>{
    const checked=grid===option.grid&&level===option.level;
    return <Press key={option.title} accessibilityRole="radio" accessibilityLabel={t(option.title)} accessibilityState={{checked}}
     haptic="tick" style={styles.option} onPress={()=>change({grid:option.grid,level:option.level})}>
     <View style={[styles.radio,{borderColor:checked?C.amber:C.muted}]}>{checked&&<View style={styles.dot}/>}</View>
     <Txt style={{flex:1}}>{t(option.title)}</Txt>
    </Press>;
   })}
  </Group>}
 </>;
}

export function GallerySettings({gear,change}:Controls){
 const t=useTranslation();
 return <>
  <Txt color={C.muted}>{t('Guardar en la galería')}</Txt>
  <Group>
   <ToggleRow title={t('Foto revelada')} value={!!gear.keepDeveloped} onChange={keepDeveloped=>change({keepDeveloped})} divider={false}/>
  </Group>
 </>;
}

const styles=StyleSheet.create({
 option:{flexDirection:'row',alignItems:'center',gap:14,minHeight:52,paddingHorizontal:14,paddingVertical:10},
 radio:{width:21,height:21,borderWidth:2,borderRadius:11,alignItems:'center',justifyContent:'center'},
 dot:{width:11,height:11,borderRadius:6,backgroundColor:C.amber},
 guides:{position:'absolute',inset:0,alignItems:'center',justifyContent:'center'},
 column:{position:'absolute',width:1,height:'100%',backgroundColor:'#ffffff75'},
 row:{position:'absolute',height:1,width:'100%',backgroundColor:'#ffffff75'},
 horizon:{width:'35%',height:2},
});
