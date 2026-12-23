import {useState,type ReactNode} from 'react';
import {StyleSheet,View,type GestureResponderEvent} from 'react-native';
import {Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {clamp} from './model';

export function PhotoLabel({text,side='left'}:{text:string;side?:'left'|'right'}){
 return <View pointerEvents="none" style={[styles.label,side==='left'?styles.left:styles.right]}><Txt size={11}>{text}</Txt></View>;
}

/** Shows the original on the left of a divider that follows the finger. */
export function SplitView({width,height,children}:{width:number;height:number;children:ReactNode}){
 const t=useTranslation();
 const [divider,setDivider]=useState(.5);
 const move=(event:GestureResponderEvent)=>setDivider(clamp(event.nativeEvent.locationX/width,.05,.95));
 return <>
  <View style={[styles.before,{width:width*divider,height}]}>{children}</View>
  <View style={[styles.line,{left:width*divider-.75}]}/>
  <PhotoLabel text={t('Antes')}/><PhotoLabel text={t('Después')} side="right"/>
  <View style={StyleSheet.absoluteFill} onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderMove={move} onResponderGrant={move}/>
 </>;
}

const styles=StyleSheet.create({
 before:{position:'absolute',left:0,top:0,overflow:'hidden'},
 line:{position:'absolute',top:0,bottom:0,width:1.5,backgroundColor:C.ink},
 label:{position:'absolute',top:10,backgroundColor:'#0009',padding:6,borderRadius:6},
 left:{left:10},
 right:{right:10},
});
