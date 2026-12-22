import {View,StyleSheet,Pressable} from 'react-native';
import Animated,{SensorType,useAnimatedSensor,useAnimatedStyle} from 'react-native-reanimated';
import {Minus,Plus} from 'lucide-react-native';
import {Chips,Txt,Button} from '../components/ui/ui';
import {C} from '../theme/theme';
import {useTranslation} from '../i18n/language-provider';
import {stocks,flashes,drives,type Gear} from './film';
import {finders} from './finder';
import type {CameraId} from './analog-camera';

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
export function CameraBody({gear,change,id}:Controls&{id:CameraId}){
 const t=useTranslation();
 const {accent,code,radius}=finders[id];
 const index=stocks.indexOf(gear.film??'Original');
 const roll=gear.roll;
 const digital=id==='ccd'||id==='coast'||id==='tape';
 const instant=id==='instant'||id==='dawn';
 const shell=digital?styles.digital:instant?styles.instant:styles.leather;
 const dial=(step:number)=>{
  const Icon=step===1?Plus:Minus;
  return <Pressable accessibilityRole="button" accessibilityLabel={step===1?t('Película siguiente'):t('Película anterior')}
   style={({pressed})=>[styles.dial,digital&&styles.keys,pressed&&styles.pressed]}
   onPress={()=>change({film:stocks[(index+step+stocks.length)%stocks.length]})}>
   <View style={[styles.pointer,{transform:[{rotate:(index*40-100)+'deg'}]}]}>
    <View style={[styles.tick,{backgroundColor:accent}]}/>
   </View>
   <Icon size={17} color={accent}/>
  </Pressable>;
 };
 return <View style={[styles.body,shell,{borderRadius:radius/2}]}>
  {dial(-1)}
  <View style={[styles.plate,digital&&styles.lcd]}>
   <Txt color={accent} size={11} weight="700" style={{letterSpacing:1.4}}>{code} · {roll?roll.used+' / '+roll.size:'∞'}</Txt>
   <Txt lines={1} size={15} color={digital?accent:C.paper}>{t(stocks[index])}</Txt>
   {instant&&<View style={styles.stripe}>{['#EC7663','#FCC760','#7BB696','#82B7E1'].map(color=><View key={color} style={{width:14,height:3,backgroundColor:color}}/>)}</View>}
  </View>
  {dial(1)}
 </View>;
}
export function GearSettings({gear,change}:Controls){
 const t=useTranslation();
 const {roll}=gear;
 return <>
  <Txt color={C.muted}>{t('Película')}</Txt>
  <Chips items={stocks} value={gear.film??stocks[0]} onChange={film=>change({film})}/>
  <Txt color={C.muted}>{t('Simulación de flash')}</Txt>
  <Chips items={flashes} value={gear.flashTone??flashes[0]} onChange={flashTone=>change({flashTone})}/>
  <Txt color={C.muted}>{t('Modo de disparo')}</Txt>
  <Chips items={drives} value={gear.drive??drives[0]} onChange={drive=>change({drive})}/>
  <Txt color={C.muted}>{t('Capacidad del rollo')}</Txt>
  <Chips items={['∞','24','36']} value={String(gear.roll?.size??'∞')} onChange={n=>{
   if(String(gear.roll?.size)===n)return;
   change({roll:n==='∞'?undefined:{size:n==='24'?24:36,id:'roll-'+Date.now(),used:0,deferred:gear.roll?.deferred}});
  }}/>
  {roll&&<>
   <Button secondary onPress={()=>change({roll:{...roll,id:'roll-'+Date.now(),used:0}})}>{t('Cargar otro rollo')}</Button>
   <Button secondary onPress={()=>change({roll:{...roll,deferred:!roll.deferred}})}>{roll.deferred?t('Revelar cada foto al disparar'):t('Revelar al terminar el rollo')}</Button>
   {roll.deferred&&<Txt size={13} color={C.muted}>{t('Las fotos se guardan sin mostrarse y llegan a la biblioteca cuando revelas el rollo.')}</Txt>}
  </>}
  <Txt color={C.muted}>{t('Guardar en la galería')}</Txt>
  <Button secondary onPress={()=>change({keepOriginal:!gear.keepOriginal})}>{gear.keepOriginal?t('No guardar la original en la galería'):t('Guardar la original en la galería')}</Button>
  <Button secondary onPress={()=>change({keepDeveloped:!gear.keepDeveloped})}>{gear.keepDeveloped?t('No guardar la revelada en la galería'):t('Guardar la revelada en la galería')}</Button>
  <Button secondary onPress={()=>change({fish:!gear.fish})}>{gear.fish?t('Quitar ojo de pez'):t('Ojo de pez')}</Button>
  <Button secondary onPress={()=>change({grid:!gear.grid})}>{gear.grid?t('Ocultar cuadrícula'):t('Mostrar cuadrícula')}</Button>
  <Button secondary onPress={()=>change({level:!gear.level})}>{gear.level?t('Ocultar nivel'):t('Mostrar nivel')}</Button>
 </>;
}

const styles=StyleSheet.create({
 guides:{position:'absolute',inset:0,alignItems:'center',justifyContent:'center'},
 column:{position:'absolute',width:1,height:'100%',backgroundColor:'#ffffff75'},
 row:{position:'absolute',height:1,width:'100%',backgroundColor:'#ffffff75'},
 horizon:{width:'35%',height:2},
 body:{width:'92%',padding:6,borderWidth:1,flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginVertical:5},
 leather:{backgroundColor:'#332922',borderColor:C.sandDark,borderTopWidth:4,borderBottomWidth:3},
 digital:{backgroundColor:'#41454B',borderColor:'#81878C'},
 instant:{backgroundColor:C.paper,borderColor:C.sandDark},
 stripe:{flexDirection:'row'},
 plate:{flex:1,marginHorizontal:12,backgroundColor:C.panel,alignItems:'center',gap:2,paddingVertical:4,borderRadius:5},
 lcd:{backgroundColor:'#0C1919',borderWidth:2,borderColor:'#282B2C'},
 pressed:{opacity:.72,transform:[{scale:.93}]},
 pointer:{position:'absolute',height:36,width:3},
 tick:{width:3,height:6,borderRadius:2},
 keys:{borderStyle:'solid',borderRadius:8,borderWidth:1},
 dial:{width:44,height:44,borderRadius:22,borderWidth:3,borderStyle:'dotted',borderColor:C.faint,backgroundColor:C.black,alignItems:'center',justifyContent:'center'},
});
