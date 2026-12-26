import {StyleSheet} from 'react-native';
import {C} from '../theme/theme';
export const ui=StyleSheet.create({
 swipe:{height:80},
 addPage:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:C.raised,marginHorizontal:5},
 floating:{position:"absolute",alignSelf:"center",top:2,flexDirection:"row",backgroundColor:C.panel,borderRadius:24},
 stage:{flex:1,overflow:'hidden'},header:{flexDirection:'row',alignItems:'center',paddingHorizontal:8},
 panel:{paddingHorizontal:16,paddingBottom:14,paddingTop:10,borderTopWidth:1,borderColor:C.line,gap:5},
 row:{flexDirection:'row',alignItems:'center',gap:6},info:{flexDirection:'row',justifyContent:'center',alignItems:'center',minHeight:38,gap:10},
 action:{minHeight:43,justifyContent:'center',borderRadius:12,paddingHorizontal:13,backgroundColor:C.raised},
 export:{padding:12},busy:{position:"absolute",inset:0,backgroundColor:'#0009',justifyContent:'center'},
});
