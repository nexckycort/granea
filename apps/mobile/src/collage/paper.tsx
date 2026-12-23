import {Canvas,Image as SkImage} from '@shopify/react-native-skia';
import {Plus} from 'lucide-react-native';
import {StyleSheet,View} from 'react-native';
import {Press} from '../components/ui/press';
import {useTranslation} from '../i18n/language-provider';
import {useSharedImage} from '../lib/image-cache';
import {C} from '../theme/theme';
import {FrameTouch} from './frame-touch';
import {aperture,crop,pageHeight,visibleSlots,type Framing,type Picture,type Project,type Slot} from './layout';

function Print({photo,slot,scale}:{photo:Picture;slot:Slot;scale:number}){
 const image=useSharedImage(photo.preview);
 const box=aperture(slot);
 if(!image)return null;
 const dest=crop(box,image.width(),image.height(),photo);
 return <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
  <SkImage image={image} x={(dest.x-box.x)*scale} y={(dest.y-box.y)*scale}
   width={dest.width*scale} height={dest.height*scale} fit="fill"/>
 </Canvas>;
}

type Props={project:Project;page:number;width:number;onSlot?:(index:number)=>void;selected?:number;/** Lets the fingers frame the selected photo. */onFrame?:(framing:Framing)=>void};
export function Paper({project,page,width,onSlot,selected,onFrame}:Props){
 const t=useTranslation();
 const scale=width/1080;
 return <View style={[styles.paper,{width,height:pageHeight(project.format)*scale}]}>
  {visibleSlots(project,page).map(slot=>{
   const photo=project.photos[slot.index];
   if(!photo&&!onSlot)return null;
   const box=aperture(slot);
   return <View key={slot.index} style={[styles.slot,{left:slot.x*scale,top:slot.y*scale,width:slot.width*scale,height:slot.height*scale,transform:[{rotate:slot.angle+'deg'}]}]}><Press faded={1} disabled={!onSlot} accessibilityRole="button"
    accessible={!!onSlot} accessibilityLabel={photo?t('Encuadrar foto {count}',{count:slot.index+1}):t('Agregar foto')}
    onPress={()=>onSlot?.(slot.index)}
    style={[styles.print,slot.inset>0&&styles.shadow]}>
    <View pointerEvents="none" style={[styles.window,{left:box.x*scale,top:box.y*scale,width:box.width*scale,height:box.height*scale}]}>
     {photo?<Print photo={photo} slot={slot} scale={scale}/>:<View style={styles.plus}><Plus size={23} color={C.paper}/></View>}
    </View>
    {selected===slot.index?<View pointerEvents="none" style={styles.outline}/>:null}
   </Press>{photo&&onFrame&&selected===slot.index?<FrameTouch photo={photo} box={box} scale={scale} angle={slot.angle} most={2.5} onChange={onFrame}/>:null}</View>;
  })}
 </View>;
}
const styles=StyleSheet.create({
 paper:{backgroundColor:C.paper,overflow:'hidden'},
 slot:{position:'absolute'},
 print:{flex:1,backgroundColor:'#fff'},
 shadow:{boxShadow:'0px 3px 8px #00000024'},
 window:{position:'absolute',overflow:'hidden',backgroundColor:'#E2DED6',alignItems:'center',justifyContent:'center'},
 plus:{width:42,height:42,borderRadius:21,backgroundColor:C.faint,alignItems:'center',justifyContent:'center'},
 outline:{position:'absolute',inset:0,borderColor:C.amber,borderWidth:2},
});
