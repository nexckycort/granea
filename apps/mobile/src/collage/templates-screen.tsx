import {Canvas,Picture,createPicture,type SkImage} from '@shopify/react-native-skia';
import {router} from 'expo-router';
import {memo,useEffect,useMemo,useState} from 'react';
import {FlatList,StyleSheet,View,useWindowDimensions} from 'react-native';
import {Press} from '../components/ui/press';
import {Button,Header,Sheet,Title,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {assetFile} from '../lib/asset-file';
import {useSharedImage} from '../lib/image-cache';
import {images} from '../lib/images';
import {C} from '../theme/theme';
import {Ratios} from './choices';
import {dimensions,templateBoard,templates,type Board} from './composition';
import {drawBoard} from './print';
import type {SavedCollage} from './project-files';
import {SavedCollages} from './saved-collages';

/** Two single pages share a row. A carousel takes the whole row, so its cuts stay visible. */
const single=(design:number)=>templateBoard(design,'3:4').pages===1;
const rows=templates.reduce<number[][]>((result,_,design)=>{
 const last=result.at(-1);
 if(last?.length===1&&single(last[0])&&single(design))last.push(design);
 else result.push([design]);
 return result;
},[]);

const examples=[images.coast,images.flowers,images.mountain,images.portrait];
function useExample(index:number){
 const [uri,setUri]=useState<string>();
 useEffect(()=>{
  let active=true;
  assetFile(examples[index]).then(file=>{if(active)setUri(file.uri);},()=>{});
  return ()=>{active=false;};
 },[index]);
 return useSharedImage(uri);
}

const TemplateCard=memo(function TemplateCard({design,width,photos,pick}:{design:number;width:number;photos:readonly (SkImage|null)[];pick:(design:number)=>void}){
 const t=useTranslation();
 const board=useMemo(()=>templateBoard(design,'3:4'),[design]);
 const [w,h]=dimensions[board.ratio],scale=width/(w*board.pages),height=h*scale;
 const picture=useMemo(()=>createPicture(canvas=>{
  canvas.scale(scale,scale);
  const photo={uri:'',preview:'',zoom:1,horizontal:0,vertical:0};
  const filled={...board,items:board.items.map(item=>({...item,photo}))};
  drawBoard(canvas,filled,index=>photos[(design+index)%photos.length]??null);
 },{width,height}),[board,design,photos,scale,width,height]);
 return <Press accessibilityRole="button" accessibilityLabel={t(templates[design])} accessibilityHint={board.pages>1?t('{count} páginas',{count:board.pages}):undefined} onPress={()=>pick(design)} style={ui.card}>
  <View style={{width,height,backgroundColor:C.paper}}>
   <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}><Picture picture={picture}/></Canvas>
   {Array.from({length:board.pages-1},(_,i)=><View key={i} style={[ui.cut,{left:width*(i+1)/board.pages}]}/>)}
  </View>
  <View style={{width}}><Title size={21} style={ui.name}>{t(templates[design])}</Title></View>
  {board.pages>1&&<Txt size={12} color={C.muted}>{t('{count} páginas',{count:board.pages})}</Txt>}
 </Press>;
});

export function TemplatesScreen({disabled,begin,open}:{disabled:boolean;begin:(board:Board)=>void;open:(entry:SavedCollage)=>void}){
 const t=useTranslation();
 const [selected,set]=useState<number>();
 const space=Math.min(560,useWindowDimensions().width-32);
 const [a,b,c,d]=[useExample(0),useExample(1),useExample(2),useExample(3)];
 const photos=useMemo(()=>[a,b,c,d],[a,b,c,d]);
 return <View style={s.screen}><Header title={t('Collages')} back={()=>router.back()}/>
  <FlatList data={rows} keyExtractor={row=>String(row[0])} contentContainerStyle={ui.list} initialNumToRender={3} windowSize={5}
   ListHeaderComponent={<SavedCollages kind="free" disabled={disabled} open={open}/>}
   ListFooterComponent={<Button secondary onPress={()=>router.push('/booth')}>{t('Fotomatón')}</Button>}
   renderItem={({item:row})=><View style={ui.row}>
    {row.map(design=><TemplateCard key={design} design={design} width={templateBoard(design,'3:4').pages>1?space:(space-12)/2} photos={photos} pick={set}/>)}
   </View>}/>
  {selected!==undefined&&<Sheet visible title={t('Tamaño del lienzo')} onClose={()=>set(undefined)}>
   <Ratios pick={ratio=>begin(templateBoard(selected,ratio))}/>
  </Sheet>}
 </View>;
}
const ui=StyleSheet.create({
 list:{padding:16,gap:18},
 row:{flexDirection:'row',justifyContent:'center',gap:12},
 card:{alignItems:'center',gap:6},
 name:{textAlign:'center'},
 cut:{position:'absolute',top:0,bottom:0,width:1,backgroundColor:'#17151270'},
});
