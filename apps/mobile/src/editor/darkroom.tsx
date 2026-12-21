import {wheelItem} from '../library/roll-order';
import {useRef,useState} from 'react';
import {FlatList,Pressable,StyleSheet,Text,View} from 'react-native';
import Slider from '@react-native-community/slider';
import {C} from '../theme/theme';
import {useTranslation} from '../i18n/language-provider';
import {Txt} from '../components/ui/ui';

export function StyleWheel<T extends {id:string;name:string;recipe?:unknown}>({items,current,select}:{items:T[];current:string;select:(item:T)=>void}){
 const t=useTranslation();
 const ref=useRef<FlatList<T>>(null);
 const [width,setWidth]=useState(0);
 const step=Math.round(width*.48);
 const index=items.findIndex(i=>i.id===current);
 return <View style={{height:62}} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
  {width>0?<FlatList ref={ref} key={width} horizontal data={items} extraData={current} initialScrollIndex={Math.max(0,index)}
   contentContainerStyle={{paddingHorizontal:(width-step)/2}} keyExtractor={i=>i.id}
   showsHorizontalScrollIndicator={false} snapToInterval={step} decelerationRate="fast" disableIntervalMomentum
   getItemLayout={(_,i)=>({length:step,offset:step*i,index:i})}
   onMomentumScrollEnd={e=>{
    const next=wheelItem(items,e.nativeEvent.contentOffset.x,step);
    if(next&&next.id!==current)select(next);
   }}
   renderItem={({item,index:i})=><Pressable style={{width:step,justifyContent:'center'}} accessibilityRole="button"
    accessibilityState={{selected:index===i}} onPress={()=>{select(item);ref.current?.scrollToIndex({index:i,animated:true});}}>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.38} style={[styles.name,{fontSize:index===i?48:31,color:index===i?C.paper:C.muted}]}>{item.recipe?item.name:t(item.name)}</Text>
   </Pressable>}/>:null}
 </View>;
}

export function Dial({value,onChange}:{value:number;onChange:(v:number)=>void}){
 const t=useTranslation();
 return <View style={{paddingHorizontal:6}}>
  <View style={{flexDirection:'row',justifyContent:'space-between'}}>
   <Txt size={11} color={C.muted}>{t('Intensidad')}</Txt><Txt size={12} color={C.amber}>{Math.round(value)}</Txt>
  </View>
  <View style={{height:42,justifyContent:'center'}}>
   <View pointerEvents="none" style={styles.scale}>{ticks}</View>
   <Slider accessibilityLabel={t('Intensidad')} minimumValue={0} maximumValue={100} value={value} step={1}
    style={{height:42}} thumbTintColor={C.amber} maximumTrackTintColor="transparent" minimumTrackTintColor="transparent" onValueChange={onChange}/>
  </View>
 </View>;
}
const ticks=Array.from({length:41},(_,i)=><View key={i} style={{height:i%5===0?19:9,width:1,backgroundColor:i%5===0?C.paper:C.faint}}/>);
const styles=StyleSheet.create({
 scale:{position:'absolute',left:14,right:14,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 name:{textAlign:'center',fontFamily:'InstrumentSerif_400Regular_Italic',letterSpacing:-1},
});
