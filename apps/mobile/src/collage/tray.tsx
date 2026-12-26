import {FlatList,View} from 'react-native';
import {Press} from '../components/ui/press';
import {Txt} from '../components/ui/ui';
import {PrintArt} from './board-view';
import type {Picture} from './layout';

export function Tray({photos,change,use}:{photos:Picture[];change?:(photos:Picture[])=>void;use?:(index:number)=>void}){
 function move(i:number,j:number){
  const next=photos.slice();
  next.splice(j,0,...next.splice(i,1));change?.(next);
 }
 return <FlatList horizontal style={{flexGrow:0}} data={photos} keyExtractor={(_,i)=>String(i)} renderItem={({item,index:i})=>
  <View style={{marginRight:10,gap:4}}>
   <Press accessibilityRole="button" faded={1} disabled={!use} onPress={()=>use?.(i)} style={{width:96,height:82}}>
    <PrintArt scale={1} item={{x:0,y:0,width:96,height:82,photo:item,frame:0,angle:0}}/>
    <View style={{alignSelf:'flex-start',padding:4,backgroundColor:'#000a'}}><Txt color="#fff">{i+1}</Txt></View>
   </Press>
   {change&&<View style={{flexDirection:'row'}}>
    {['←','×','→'].map((label,k)=><Press key={label} accessibilityRole="button" accessibilityLabel={['Mover a la izquierda','Eliminar','Mover a la derecha'][k]} disabled={k===0?!i:k===2&&i===photos.length-1} onPress={()=>k===1?change(photos.filter((_,j)=>j!==i)):move(i,i+k-1)} style={{padding:8}}><Txt>{label}</Txt></Press>)}
   </View>}
  </View>}/>;
}
