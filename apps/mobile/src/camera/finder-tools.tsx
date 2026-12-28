import {StyleSheet,View} from 'react-native';
import {RefreshCw,Zap,ZapOff} from 'lucide-react-native';
import {Chips,IconButton} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';

const label=(zoom:number)=>Number(zoom.toFixed(2))+'×';

export function zoomSteps(min:number,max:number){
 const steps=[...new Set([min,1,1.5,2,3].filter(n=>n<=max&&n>=min))];
 return steps.length<2?[]:steps.map(label);
}

export function ZoomSteps({value,steps,change}:{value:number;steps:string[];change:(zoom:number)=>void}){
 return <Chips items={steps} value={label(value)} onChange={next=>change(parseFloat(next))}/>;
}

export function FlashButton({on,toggle,disabled}:{on:boolean;toggle:()=>void;disabled:boolean}){
 const t=useTranslation();
 return <View style={styles.round}><IconButton icon={on?Zap:ZapOff} label={t(on?'Desactivar flash':'Activar flash')} disabled={disabled} onPress={toggle}/></View>;
}

export function SwitchButton({onPress,disabled}:{onPress:()=>void;disabled:boolean}){
 const t=useTranslation();
 return <View style={styles.round}><IconButton icon={RefreshCw} label={t('Cambiar cámara')} disabled={disabled} onPress={onPress}/></View>;
}

const styles=StyleSheet.create({round:{borderRadius:22,backgroundColor:'#161417DE'}});
