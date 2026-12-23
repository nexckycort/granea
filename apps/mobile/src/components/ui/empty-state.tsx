import type {ReactNode} from 'react';
import {ScrollView,StyleSheet,View} from 'react-native';
import type {LucideIcon} from 'lucide-react-native';
import {C} from '../../theme/theme';
import {Appear} from './appear';
import {Title,Txt} from './ui';

/** Fills an empty place with what belongs there and how to get it. `paper` is for the light library pages. */
export function EmptyState({icon:Icon,title,text,paper=false,children}:{icon:LucideIcon;title:string;text?:string;paper?:boolean;children?:ReactNode}){
 return <Appear rise={10} style={styles.fill}>
  <ScrollView bounces={false} contentContainerStyle={styles.content}>
   <Icon color={C.faint} size={44} strokeWidth={1.2}/>
   <Title size={30} color={paper?C.black:C.paper}>{title}</Title>
   {text?<Txt color={paper?C.olive:C.muted} style={styles.text}>{text}</Txt>:null}
   {children?<View style={styles.actions}>{children}</View>:null}
  </ScrollView>
 </Appear>;
}

const styles=StyleSheet.create({
 fill:{flex:1,alignSelf:'stretch'},
 content:{flexGrow:1,alignItems:'center',justifyContent:'center',paddingHorizontal:32,paddingVertical:8,gap:8},
 text:{textAlign:'center',lineHeight:21},
 actions:{alignSelf:'stretch',paddingTop:8,gap:8},
});
