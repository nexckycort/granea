import {Heart} from 'lucide-react-native';
import {StyleSheet,View} from 'react-native';
import {C} from '../../theme/theme';

/** Heart over the corner of a thumbnail. Its touchable announces the favorite, so the badge stays silent. */
export function FavoriteBadge(){
 return <View pointerEvents="none" style={styles.heart}><Heart size={12} color={C.amber} fill={C.amber}/></View>;
}

const styles=StyleSheet.create({
 heart:{position:'absolute',right:3,top:3,width:19,height:19,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:'#14110dcc'},
});
