import type {ReactNode} from 'react';
import {StyleSheet,View} from 'react-native';
import {Brand,Title,barHeight} from './ui';

/** The bar on top of every tab: same height, same left edge, and actions that stay in place when the tab changes. */
export function TabHeader({title,children}:{/** The app name takes the place of a missing title. */title?:string;children?:ReactNode}){
 return <View pointerEvents="box-none" style={styles.bar}>
  <View pointerEvents="none" style={styles.title}>{title===undefined?<Brand size={titleSize}/>:<Title size={titleSize}>{title}</Title>}</View>
  {children}
 </View>;
}

const titleSize=36;
const styles=StyleSheet.create({
 bar:{height:barHeight,flexDirection:'row',alignItems:'center',paddingLeft:17,paddingRight:6},
 title:{flex:1},
});
