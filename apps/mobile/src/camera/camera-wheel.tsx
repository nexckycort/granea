import {finders} from './finder';
import {memo,useEffect,useMemo,useRef,useState} from 'react';
import {FlatList,Pressable,StyleSheet,Text,View} from 'react-native';
import {useTranslation} from '../i18n/language-provider';
import {assetFile} from '../lib/asset-file';
import {images} from '../lib/images';
import {wheelItem} from '../library/roll-order';
import {PhotoRender} from '../render/engine';
import {C} from '../theme/theme';
import {cameraEdit,type CameraLook,type cameras} from './analog-camera';

type Profile=typeof cameras[number];
type Sample=Awaited<ReturnType<typeof assetFile>>;
const size=70;
const step=92;

const Thumbnail=memo(function Thumbnail({sample,edit}:{sample:Sample;edit:ReturnType<typeof cameraEdit>}){
 return <PhotoRender uri={sample.uri} edit={edit} sourceW={sample.width??1080} sourceH={sample.height??1350} width={size} height={size}/>;
});

export function CameraWheel({items,look,select}:{items:Profile[];look:CameraLook;select:(item:Profile)=>void}){
 const t=useTranslation();
 const ref=useRef<FlatList<Profile>>(null);
 const [width,setWidth]=useState(0);
 const [sample,setSample]=useState<Sample>();
 const {seed,exposure,temperature,profile,film,flashTone,fish}=look;
 const edits=useMemo(()=>items.map(({id})=>cameraEdit({profile:id,seed,exposure,temperature,film,flashTone,fish,crop:'1:1'})),[items,seed,exposure,temperature,film,flashTone,fish]);
 useEffect(()=>{
  let active=true;
  assetFile(images.portrait).then(file=>{if(active)setSample(file);}).catch(()=>{});
  return ()=>{active=false;};
 },[]);
 const current=items.findIndex(item=>item.id===profile);
 return <View style={styles.wheel} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
  {width>0?<FlatList ref={ref} key={width} horizontal data={items} initialScrollIndex={Math.max(0,current)}
   initialNumToRender={5} windowSize={3} keyExtractor={item=>item.id}
   contentContainerStyle={{paddingHorizontal:(width-step)/2}}
   showsHorizontalScrollIndicator={false} snapToInterval={step} decelerationRate="fast" disableIntervalMomentum
   getItemLayout={(_,index)=>({length:step,offset:step*index,index})}
   onMomentumScrollEnd={e=>{
    const next=wheelItem(items,e.nativeEvent.contentOffset.x,step);
    if(next&&next.id!==profile)select(next);
   }}
   renderItem={({item,index})=>{
    const selected=index===current;
    return <Pressable style={styles.item} accessibilityRole="button" accessibilityState={{selected}}
     onPress={()=>{select(item);ref.current?.scrollToIndex({index,animated:true});}}>
     <View style={[styles.frame,selected&&{borderColor:finders[item.id].accent}]}>
      <View style={styles.photo}>{sample?<Thumbnail sample={sample} edit={edits[index]}/>:null}</View>
     </View>
     <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.name,selected&&{color:finders[item.id].accent}]}>{t(item.name)}</Text>
    </Pressable>;
   }}/> :null}
 </View>;
}

const styles=StyleSheet.create({
 wheel:{height:106},
 item:{width:step,alignItems:'center',gap:3},
 frame:{padding:2,borderRadius:11,borderWidth:2,borderColor:'transparent'},
 photo:{width:size,height:size,borderRadius:7,overflow:'hidden',backgroundColor:C.surface},
 name:{maxWidth:step-4,fontFamily:'InstrumentSerif_400Regular_Italic',fontSize:17,color:C.muted},
});
