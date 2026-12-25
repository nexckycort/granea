import {StyleSheet,View} from 'react-native';
import type {Edit,Photo} from '../editor/model';
import {frameMapper} from '../masks/mask-geometry';
import {uniforms} from '../render/shader';
import {C} from '../theme/theme';

const side=46;
/** Marks the touched place that is in focus. It moves with the crop, and hides when the crop leaves it out. */
export function FocusRing({photo,edit,width,height}:{photo:Photo;edit:Edit;width:number;height:number}){
 const focus=edit.lens?.focus;
 if(!focus)return null;
 const [u,v]=frameMapper(uniforms(edit,width,height,photo.width,photo.height))(focus.x,focus.y);
 if(u<0||u>1||v<0||v>1)return null;
 return <View pointerEvents="none" style={[styles.ring,{left:u*width-side/2,top:v*height-side/2}]}/>;
}
const styles=StyleSheet.create({ring:{position:'absolute',width:side,height:side,borderRadius:8,borderWidth:1.5,borderColor:C.amber}});
