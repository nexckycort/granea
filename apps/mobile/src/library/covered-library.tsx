import type {ReactNode} from 'react';
import Animated,{useAnimatedStyle} from 'react-native-reanimated';
import {libraryCovered} from '../editor/library-cover';

export function CoveredLibrary({children}:{children:ReactNode}){
 const hidden=useAnimatedStyle(()=>({opacity:libraryCovered.get()?0:1}));
 return <Animated.View style={[{flex:1},hidden]}>{children}</Animated.View>;
}
