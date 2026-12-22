import {memo} from 'react';
import {StyleSheet,View} from 'react-native';
import {Txt} from '../components/ui/ui';
import type {CameraId} from './analog-camera';
import {finders} from './finder';

const corners=['0deg','90deg','180deg','270deg'] as const;

export const FinderGuide=memo(function FinderGuide({id}:{id:CameraId}){
 const {guide,code,accent}=finders[id];
 const line={backgroundColor:accent};
 return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.layer}>
  <View style={styles.badge}>
   <View style={[styles.dot,line]}/>
   <Txt size={11} color={accent} weight="700" style={{letterSpacing:1.4}}>{code}</Txt>
  </View>
  <View style={styles.center}>
   {guide==='brackets'?corners.map((rotation,index)=>
    <View key={rotation} style={[styles.corner,{borderColor:accent,left:index===0||index===3?0:60,top:index<2?0:36,transform:[{rotate:rotation}]}]}/>
   ):guide==='cross'||guide==='horizon'?<>
    <View style={[styles.horizontal,line,{width:guide==='cross'?24:72}]}/>
    <View style={[styles.vertical,line,{height:guide==='cross'?24:10}]}/>
   </>:<View style={[styles.ring,{borderColor:accent,width:guide==='range'?70:44,borderRadius:guide==='circle'?22:3}]}>
    {guide==='range'?<View style={[styles.split,line]}/>:null}
   </View>}
  </View>
 </View>;
});

const styles=StyleSheet.create({
 layer:{position:'absolute',inset:0,alignItems:'center',justifyContent:'center'},
 badge:{position:'absolute',top:14,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:10,paddingVertical:5,borderRadius:5,backgroundColor:'#101010B8'},
 dot:{width:5,height:5,borderRadius:3},
 center:{width:72,height:48,alignItems:'center',justifyContent:'center',opacity:.78},
 ring:{height:44,borderWidth:1,justifyContent:'center'},
 split:{height:1,width:'100%'},
 corner:{position:'absolute',width:12,height:12,borderTopWidth:1.5,borderLeftWidth:1.5},
 horizontal:{position:'absolute',height:1},
 vertical:{position:'absolute',width:1},
});
