import {Copy,Ellipsis,Palette,SunMedium,Timer} from 'lucide-react-native';
import {StyleSheet,View} from 'react-native';
import {Press} from '../components/ui/press';
import {Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {isScreenFormat} from './capture-format';

const entries=[
 ['Temporizador',Timer],['Formato',null],['Tonos de color',Palette],
 ['Exposición',SunMedium],['Disparo',Copy],['Opciones avanzadas',Ellipsis],
] as const;
export type CameraSection=typeof entries[number][0];

export function QuickSettings({format,count,timer,choose,close}:{format:string;count:number;timer:number;choose:(key:CameraSection)=>void;close:()=>void}){
 const t=useTranslation();
 const ratio=isScreenFormat(format)?t('Pantalla completa'):format;
 return <View style={styles.panel}>
  <Press accessibilityRole="button" accessibilityLabel={t('Cerrar')} onPress={close} style={styles.handle}><View style={styles.line}/></Press>
  {entries.map(([key,Icon])=>{
   const value=key==='Temporizador'?timer:key==='Disparo'&&count>1?count:0;
   const active=key==='Formato'||value>0;
   const color=active?'#FFDA48':C.ink;
   return <Press key={key} accessibilityRole="button" accessibilityLabel={t(key)} accessibilityValue={key==='Formato'?{text:ratio}:key==='Temporizador'?{text:timer+' s'}:key==='Disparo'?{text:String(count)}:undefined}
    haptic="tick" onPress={()=>choose(key)} style={styles.cell}>
    <View style={styles.icon}>
     {Icon?<Icon size={32} color={color} strokeWidth={1.5}/>:<Txt color={color} size={19}>{ratio}</Txt>}
     {value>0&&<View style={styles.count}><Txt color={color} size={13}>{value}</Txt></View>}
    </View>
    <Txt size={13} color={color} style={{textAlign:'center'}}>{t(key)}</Txt>
   </Press>;
  })}
 </View>;
}

const styles=StyleSheet.create({
 panel:{backgroundColor:'#231F1DF2',borderTopLeftRadius:24,borderTopRightRadius:24,flexDirection:'row',flexWrap:'wrap',justifyContent:'center',paddingBottom:8},
 handle:{width:'100%',height:26,alignItems:'center',justifyContent:'center'},
 line:{width:36,height:4,borderRadius:2,backgroundColor:'#fff7'},
 cell:{width:'33.333%',alignItems:'center',minHeight:78,paddingHorizontal:4},
 icon:{height:40,alignItems:'center',justifyContent:'center'},
 count:{minWidth:22,paddingHorizontal:2,position:'absolute',top:14,backgroundColor:'#231F1D',width:17,alignItems:'center',borderRadius:9},
});
