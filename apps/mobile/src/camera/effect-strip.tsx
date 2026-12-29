import {LinearGradient} from 'expo-linear-gradient';
import {ScrollView,StyleSheet,View,useWindowDimensions} from 'react-native';
import {Ban,Check,RotateCcw,SlidersHorizontal,Sparkles,X} from 'lucide-react-native';
import {Press} from '../components/ui/press';
import {Chips,Control,IconButton,Title,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {effectNames,initialEffect,shapes,type CameraEffect} from './camera-effect';
import {EffectArt} from './effect-art';
import {lightLabels} from './look-controls';
import {lightKinds} from './viewfinder-look';

const yellow='#FFDA48';
export function EffectButton({open,toggle}:{open:boolean;toggle:()=>void}){
 const t=useTranslation();
 return <Press accessibilityRole="button" accessibilityState={{expanded:open}} accessibilityLabel={t('Efectos')} onPress={toggle} style={[styles.toggle,open&&styles.selected]}>
  <Sparkles size={23} color={open?yellow:C.ink}/>
 </Press>;
}

type Change=(effect:CameraEffect)=>void;
export function EffectStrip({effect,select,edit,close}:{effect:CameraEffect;select:Change;edit:Change;close:()=>void}){
 const {width}=useWindowDimensions();
 const offset=Math.max(0,(effectNames.indexOf(effect.name)+.5)*80+9-width/2);
 const t=useTranslation();
 return <View>
  <LinearGradient pointerEvents="none" colors={['#0000','#000B']} style={{position:'absolute',inset:0,top:-45}}/>
  <Press accessibilityRole="button" accessibilityLabel={t('Cerrar')} onPress={close} style={styles.handle}><View style={styles.line}/></Press>
  <ScrollView contentOffset={{x:offset,y:0}} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
   {effectNames.map(name=>{
    const active=effect.name===name;
    const editing=active&&name!=='Ninguno';
    return <Press key={name} accessibilityRole="button" accessibilityLabel={editing?t('Editar {name}',{name:t(name)}):t(name)}
     accessibilityState={{selected:active}} haptic="tick" style={styles.item} onPress={()=>editing?edit(effect):select(initialEffect(name))}>
     <View style={[styles.circle,active&&styles.selected]}>
      {name==='Ninguno'?<Ban size={25} color={C.ink}/>:<EffectArt name={name}/>}
      {editing&&<View style={styles.badge}><SlidersHorizontal size={24} color={C.paper}/></View>}
     </View>
     <Txt size={12} lines={1} color={active?yellow:C.paper}>{t(name)}</Txt>
    </Press>;
   })}
  </ScrollView>
 </View>;
}

const kinds=lightKinds.map(kind=>lightLabels[kind]);
export function EffectEditor({effect,update,cancel,save}:{effect:CameraEffect;update:Change;cancel:()=>void;save:()=>void}){
 const {height}=useWindowDimensions();
 const t=useTranslation();
 const {name}=effect;
 const reset=initialEffect(name);
 const slider=(key:'amount'|'size'|'angle'|'count'|'position',label:string,min=0,max=100)=>
  <Control name={t(label)} min={min} max={max} value={effect[key]} resetValue={reset[key]}
   format={v=>key==='position'?String(v+1):String(Math.round(v))+(key==='angle'?'°':'')} onChange={v=>update({...effect,[key]:v})}/>;
 return <View style={styles.panel}>
  <View style={styles.line}/>
  <View style={styles.header}>
   <IconButton icon={X} label={t('Cancelar')} onPress={cancel}/>
   <Title size={25}>{t(name)}</Title>
   <IconButton icon={Check} color={yellow} label={t('Aplicar')} onPress={save}/>
  </View>
  <ScrollView style={{maxHeight:Math.max(72,height*.68-205)}} showsVerticalScrollIndicator={false}>
  {name==='Luces'&&<View style={styles.choices}><Txt size={13}>{t('Tipo')}</Txt><Chips items={kinds} value={lightLabels[effect.kind]} onChange={v=>update({...effect,kind:lightKinds[kinds.indexOf(v)]??effect.kind})}/></View>}
  {name==='Kira'&&<View style={styles.choices}><Txt size={13}>{t('Forma')}</Txt><Chips items={shapes} value={effect.shape} onChange={shape=>update({...effect,shape})}/></View>}
  {slider('amount',name==='Grano'||name==='Polvo'||name==='Kira'?'Cantidad':'Intensidad')}
  {name==='Destellos'&&slider('count','Cantidad')}
  {name==='Luces'?slider('position','Posición',0,3):name==='Prisma'?slider('angle','Dirección',-180,180):
   slider('size',name==='Resplandor'?'Radio':name==='Ojo de pez'?'Distorsión':'Tamaño',1)}
  </ScrollView>
  <Press accessibilityRole="button" onPress={()=>update(reset)} style={styles.reset}><RotateCcw size={17} color={C.ink}/><Txt>{t('Restablecer')}</Txt></Press>
 </View>;
}

const styles=StyleSheet.create({
 toggle:{position:'absolute',right:12,width:44,height:44,borderRadius:22,backgroundColor:'#151313D9',alignItems:'center',justifyContent:'center'},
 handle:{height:20,justifyContent:'center'},
 line:{alignSelf:'center',width:32,height:4,borderRadius:2,backgroundColor:'#fff7'},
 row:{paddingHorizontal:9,paddingBottom:9},
 item:{alignItems:'center',width:80,gap:4},
 circle:{width:60,height:60,borderRadius:30,borderWidth:1,borderColor:'#ffffff55',backgroundColor:'#181412DD',alignItems:'center',justifyContent:'center',overflow:'hidden'},
 selected:{borderColor:yellow,borderWidth:2},
 badge:{...StyleSheet.absoluteFill,backgroundColor:'#0005',alignItems:'center',justifyContent:'center'},
 panel:{paddingTop:8,paddingHorizontal:22,backgroundColor:'#211B19ED',borderTopLeftRadius:25,borderTopRightRadius:25},
 header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginHorizontal:-11},
 choices:{flexDirection:'row',gap:15,alignItems:'center',height:50},
 reset:{flexDirection:'row',alignSelf:'center',alignItems:'center',gap:8,minHeight:42},
});
