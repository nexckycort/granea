import {useEffect,useState} from 'react';
import {ScrollView,StyleSheet,View,useWindowDimensions} from 'react-native';
import {Press} from '../components/ui/press';
import {router} from 'expo-router';
import {Button,Header,Sheet,Title,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {assetFile} from '../lib/asset-file';
import {images} from '../lib/images';
import {C} from '../theme/theme';
import {BoardView,PrintArt} from './board-view';
import {dimensions,grids,ratios,reframe,styles,template,templates,type Board,type Ratio} from './composition';
import type {Picture} from './layout';

export function Ratios({value,pick}:{value?:Ratio;pick:(ratio:Ratio)=>void}){
 const t=useTranslation();
 return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={ui.row}>
  {ratios.slice(0,value?5:4).map((r,i)=>{
   const [w,h]=dimensions[r],size=value?52:92,k=size/Math.max(w,h);
   return <Press key={r} accessibilityRole="button" accessibilityState={{selected:r===value}} onPress={()=>pick(r)} style={[ui.center,{minWidth:value?54:72}]}>
    <View style={[ui.shape,{width:w*k,height:h*k,borderColor:r===value?C.amber:C.muted}]}/>
    <Txt size={13} color={r===value?C.amber:C.paper}>{r}</Txt>
    {!value&&<Txt size={12} color={C.muted}>{t(['Retrato','Retrato','Historia','Cuadrado'][i])}</Txt>}
   </Press>;
  })}
 </ScrollView>;
}
export function Designs({board,pick}:{board:Board;pick:(index:number)=>void}){
 const t=useTranslation();
 return <ScrollView horizontal contentContainerStyle={ui.row}>
  {grids(board.items.length).map((boxes,i)=><Press key={i} accessibilityRole="button" accessibilityLabel={t('Diseño')+' '+(i+1)} onPress={()=>pick(i)} style={{width:60,height:62}}>
   {boxes.map((b,j)=><View key={j} style={{position:'absolute',left:b.x*60,top:b.y*62,width:b.width*60,height:b.height*62,borderWidth:1.2,borderColor:C.bg,backgroundColor:i===board.design?C.amber:C.muted,borderRadius:3}}/>)}
  </Press>)}
 </ScrollView>;
}
export function Frames({selected,pick,close}:{selected:number;pick:(id:number)=>void;close:()=>void}){
 const t=useTranslation();
 return <Sheet visible title={t('Marco')} onClose={close}><ScrollView contentContainerStyle={ui.wrap}>
  {styles.map((label,i)=>{
   const item=reframe({x:0,y:0,width:100,height:115,angle:0,frame:0},i);
   const scale=49/Math.max(item.width,item.height);
   return <Press key={label} accessibilityRole="button" onPress={()=>pick(i)} style={[ui.frame,{borderColor:selected===i?C.amber:C.line}]}>
    <View style={{width:item.width*scale,height:item.height*scale}}><PrintArt item={item} scale={scale}/></View>
    <Txt size={10}>{t(label)}</Txt>
   </Press>;
  })}
 </ScrollView></Sheet>;
}
export function Templates({begin}:{begin:(board:Board)=>void}){
 const t=useTranslation();
 const [selected,set]=useState<number>();
 const [examples,setExamples]=useState<Picture[]>([]);
 const size=Math.min(200,(useWindowDimensions().width-52)/2);
 useEffect(()=>{
  let active=true;
  Promise.all([images.coast,images.flowers,images.mountain,images.portrait].map(assetFile)).then(files=>{
   if(active)setExamples(files.map(({uri})=>({uri,preview:uri,zoom:1,horizontal:0,vertical:0})));
  }).catch(()=>{});
  return ()=>{active=false;};
 },[]);
 function make(design:number,ratio:Ratio):Board{return {design,ratio,pages:1,items:template(design,ratio),gap:0,margin:0};}
 return <View style={s.screen}><Header title={t('Collages')} back={()=>router.back()}/>
  <ScrollView contentContainerStyle={{padding:16,gap:18}}>
   <View style={ui.wrap}>{templates.map((label,i)=>{
    const board=make(i,'4:5');
    board.items=board.items.map((item,j)=>({...item,photo:examples[(i+j)%4]}));
    return <Press key={label} accessibilityRole="button" onPress={()=>set(i)} style={ui.center}>
     <BoardView board={board} width={size}/><Title size={21}>{t(label)}</Title>
    </Press>;
   })}</View>
   <Button secondary onPress={()=>router.push('/booth')}>{t('Fotomatón')}</Button>
  </ScrollView>
  {selected!==undefined&&<Sheet visible title={t('Tamaño del lienzo')} onClose={()=>set(undefined)}>
   <Ratios pick={ratio=>begin(make(selected,ratio))}/>
  </Sheet>}
 </View>;
}
const ui=StyleSheet.create({
 center:{alignItems:'center',gap:6},row:{flexDirection:'row',alignItems:'flex-end',gap:12,paddingVertical:7},
 shape:{borderRadius:4,borderWidth:1.5,backgroundColor:C.raised},
 wrap:{flexDirection:'row',flexWrap:'wrap',gap:10,justifyContent:'center'},
 frame:{width:'22%',minHeight:92,alignItems:'center',justifyContent:'center',gap:6,borderRadius:12,borderWidth:1,backgroundColor:C.raised},
});
