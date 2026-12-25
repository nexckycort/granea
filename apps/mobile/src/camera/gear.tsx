import {View,StyleSheet} from 'react-native';
import {Press} from '../components/ui/press';
import Animated,{SensorType,useAnimatedSensor,useAnimatedStyle} from 'react-native-reanimated';
import {Minus,Plus} from 'lucide-react-native';
import {Chips,Txt,Button,Group,ToggleRow} from '../components/ui/ui';
import {C} from '../theme/theme';
import {useTranslation} from '../i18n/language-provider';
import {filmName,flashes,drives,loadedFilm,loadFilm,stocks,type Gear} from './film';
import {FilmControls} from '../film/film-controls';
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
 const {accent,code}=finders[id];
 const index=stocks.indexOf(gear.film??'Original');
 const roll=gear.roll;
 const digital=id==='ccd'||id==='coast'||id==='tape';
 const instant=id==='instant'||id==='dawn';
 const shell=digital?styles.digital:instant?styles.instant:styles.leather;
 const dial=(step:number)=>{
  const Icon=step===1?Plus:Minus;
  return <Press accessibilityRole="button" accessibilityLabel={step===1?t('Película siguiente'):t('Película anterior')}
   haptic="tick" scale={.93} dim={.72} style={styles.dial}
   onPress={()=>change(loadFilm(stocks[(index+step+stocks.length)%stocks.length]))}>
   <View style={[styles.pointer,{transform:[{rotate:(index*360/stocks.length-100)+'deg'}]}]}>
    <View style={[styles.tick,{backgroundColor:accent}]}/>
   </View>
   <Icon size={17} color={accent}/>
  </Press>;
 };
 return <View style={[styles.body,shell]}>
  {dial(-1)}
  <View style={[styles.plate,digital&&styles.lcd]}>
   <Txt color={accent} size={11} weight="700" style={{letterSpacing:1.4}}>{code} · {roll?roll.used+' / '+roll.size:'∞'}</Txt>
   <Txt lines={1} size={15} color={digital?accent:C.paper}>{filmName(gear,t)}</Txt>
   {instant&&<View style={styles.stripe}>{['#EC7663','#FCC760','#7BB696','#82B7E1'].map(color=><View key={color} style={{width:14,height:3,backgroundColor:color}}/>)}</View>}
  </View>
  {dial(1)}
 </View>;
}
export function GearSettings({gear,change}:Controls){
 const t=useTranslation();
 const {roll}=gear;
 const loaded=loadedFilm(gear);
 return <>
  <Txt color={C.muted}>{t('Película')}</Txt>
  <Chips items={stocks} value={gear.film??stocks[0]} onChange={film=>change(loadFilm(film))}/>
  {loaded&&<FilmControls {...loaded} onChange={change}/>}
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
   <Group><ToggleRow title={t('Revelar al terminar el rollo')} value={!!roll.deferred} onChange={deferred=>change({roll:{...roll,deferred}})} divider={false}/></Group>
   {roll.deferred&&<Txt size={13} color={C.muted}>{t('Las fotos se guardan sin mostrarse y llegan a la biblioteca cuando revelas el rollo.')}</Txt>}
  </>}
  <Txt color={C.muted}>{t('Guardar en la galería')}</Txt>
  <Group>
   <ToggleRow title={t('Foto original')} value={!!gear.keepOriginal} onChange={keepOriginal=>change({keepOriginal})}/>
   <ToggleRow title={t('Foto revelada')} value={!!gear.keepDeveloped} onChange={keepDeveloped=>change({keepDeveloped})} divider={false}/>
  </Group>
  <Txt color={C.muted}>{t('Visor')}</Txt>
  <Group>
   <ToggleRow title={t('Cuadrícula')} value={!!gear.grid} onChange={grid=>change({grid})}/>
   <ToggleRow title={t('Nivel')} value={!!gear.level} onChange={level=>change({level})}/>
   <ToggleRow title={t('Ojo de pez')} value={!!gear.fish} onChange={fish=>change({fish})} divider={false}/>
  </Group>
 </>;
}

const styles=StyleSheet.create({
 guides:{position:'absolute',inset:0,alignItems:'center',justifyContent:'center'},
 column:{position:'absolute',width:1,height:'100%',backgroundColor:'#ffffff75'},
 row:{position:'absolute',height:1,width:'100%',backgroundColor:'#ffffff75'},
 horizon:{width:'35%',height:2},
 // The camera changes its colors and never its outline, so nothing jumps while the wheel turns.
 body:{width:'92%',height:64,paddingHorizontal:8,borderWidth:2,borderRadius:18,flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginVertical:5},
 leather:{backgroundColor:'#332922',borderColor:C.sandDark},
 digital:{backgroundColor:'#41454B',borderColor:'#81878C'},
 instant:{backgroundColor:C.paper,borderColor:C.sandDark},
 stripe:{position:'absolute',bottom:0,flexDirection:'row'},
 plate:{flex:1,marginHorizontal:12,backgroundColor:C.panel,alignItems:'center',justifyContent:'center',gap:1,height:46,borderWidth:2,borderColor:C.panel,borderRadius:10,overflow:'hidden'},
 lcd:{backgroundColor:'#0C1919',borderColor:'#282B2C'},
 pointer:{position:'absolute',height:36,width:3},
 tick:{width:3,height:6,borderRadius:2},
 dial:{width:44,height:44,borderRadius:22,borderWidth:3,borderStyle:'dotted',borderColor:C.faint,backgroundColor:C.black,alignItems:'center',justifyContent:'center'},
});
