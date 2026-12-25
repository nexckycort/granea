import {StyleSheet,View} from 'react-native';
import {ChevronLeft,Dices,Grip,Lightbulb,RotateCcw,SunMedium,Timer} from 'lucide-react-native';
import {Press} from '../components/ui/press';
import {Chips,IconButton,Txt} from '../components/ui/ui';
import type {Translate} from '../i18n/copy';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import type {CameraLook} from './analog-camera';
import {lightLabels,noLight,openRuler,rulers,varyLight,visibleLight,withLightAmount,withLightKind,type OpenControl,type RulerControl} from './look-controls';
import type {LookPatch} from './look-draft';
import {Ruler} from './ruler';
import {lightKinds} from './viewfinder-look';

const icons={exposure:SunMedium,grain:Grip,light:Lightbulb};
const signed=(value:number)=>value>0?'+'+value:String(value);

/** The grain of the film stays until the ruler moves, and the pill says so. */
export function lookValue(control:RulerControl,look:CameraLook,t:Translate){
 switch(control){
  case 'exposure':return signed(Math.round(look.exposure));
  case 'grain':return look.grain===undefined?t('De la película'):String(Math.round(look.grain));
  case 'light':{const light=visibleLight(look.light);return light?t(lightLabels[light.kind])+' · '+Math.round(light.amount):t(noLight);}
 }
}
const changed=(control:RulerControl,look:CameraLook)=>
 control==='exposure'?look.exposure!==0:control==='grain'?look.grain!==undefined:visibleLight(look.light)!==undefined;

type Adjusting={look:CameraLook;/** Moves with the ruler. */adjust:(patch:LookPatch)=>void;/** Sets a value the ruler has to follow. */place:(patch:LookPatch)=>void};

/** The row next to the shutter. A ruler takes its place at the same height, so the viewfinder keeps its size. */
export function AdjustBar({open,setOpen,look,grain,timer,cycleTimer,adjust,place,locked}:Adjusting&{
 open:OpenControl;setOpen:(open:OpenControl)=>void;/** The grain of the film, where the ruler starts. */grain:number;timer:number;cycleTimer:()=>void;locked:boolean;
}){
 const t=useTranslation();
 if(open.kind==='ruler'){
  const {control,jumps}=open,{label,...scale}=rulers[control];
  const value=control==='exposure'?look.exposure:control==='grain'?look.grain??grain:look.light?.amount??0;
  const change=(next:number)=>adjust(control==='exposure'?{exposure:next}:control==='grain'?{grain:next}:{light:withLightAmount(look.light,next)});
  return <View style={styles.bar} pointerEvents={locked?'none':'auto'}>
   <IconButton icon={ChevronLeft} label={t('Volver a los ajustes')} onPress={()=>setOpen({kind:'menu'})}/>
   {/* The key also stops a ruler that is still gliding when the shutter is pressed. */}
   <Ruler key={control+jumps+locked} {...scale} label={t(label)} text={lookValue(control,look,t)} value={value} onChange={change}/>
   {control==='light'
    ?<IconButton icon={Dices} label={t('Variar la luz')} haptic="tap" onPress={()=>place({light:varyLight(look.light)})}/>
    :<IconButton icon={RotateCcw} label={t('Restablecer {name}',{name:t(label)})} haptic="tap" disabled={!changed(control,look)}
      onPress={()=>place(control==='exposure'?{exposure:0}:{grain:undefined})}/>}
  </View>;
 }
 const button=(control:RulerControl)=>{
  const {label}=rulers[control],Icon=icons[control];
  return <Press accessibilityRole="button" accessibilityLabel={t(label)} accessibilityValue={{text:lookValue(control,look,t)}} haptic="tick" scale={.92} dim={.65}
   style={styles.button} onPress={()=>setOpen(openRuler(control))}><Icon size={21} strokeWidth={1.65} color={changed(control,look)?C.amber:C.ink}/></Press>;
 };
 return <View style={[styles.bar,styles.row]} pointerEvents={locked?'none':'auto'}>
  {button('exposure')}
  <Press accessibilityRole="button" accessibilityLabel={t('Temporizador')} accessibilityValue={{text:timer+' s'}} haptic="tick" scale={.92} dim={.65}
   style={styles.button} onPress={cycleTimer}>
   <Timer size={21} strokeWidth={1.65} color={timer?C.amber:C.ink}/>
   {timer>0?<Txt size={12} color={C.amber}>{timer} s</Txt>:null}
  </Press>
  {button('grain')}
  {button('light')}
 </View>;
}

/** Floats over the photo, where the zoom usually is. */
export function LightKinds({look,place}:Omit<Adjusting,'adjust'>){
 const light=visibleLight(look.light);
 return <Chips items={[noLight,...lightKinds.map(kind=>lightLabels[kind])]} value={light?lightLabels[light.kind]:noLight}
  onChange={label=>place({light:withLightKind(look.light,lightKinds.find(kind=>lightLabels[kind]===label))})}/>;
}

export function ValuePill({control,look}:{control:RulerControl;look:CameraLook}){
 const t=useTranslation();
 return <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.pill}>
  <Txt size={13} weight="600" lines={1} color={C.amber} style={{fontVariant:['tabular-nums']}}>{t(rulers[control].label)+'  '+lookValue(control,look,t)}</Txt>
 </View>;
}

const styles=StyleSheet.create({
 bar:{height:48,width:'92%',flexDirection:'row',alignItems:'center'},
 row:{justifyContent:'space-evenly'},
 button:{minWidth:48,height:48,flexDirection:'row',gap:4,alignItems:'center',justifyContent:'center'},
 pill:{maxWidth:'100%',paddingHorizontal:14,paddingVertical:6,borderRadius:100,backgroundColor:'#101010C8'},
});
