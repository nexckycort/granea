import {reuseDesign} from './carousel';
import {AutomaticCard} from './automatic-card';
import {captionFace} from './caption-font';
import {reportError} from '../lib/report-error';
import {Canvas,Picture,createPicture,type SkTypeface,type SkImage} from '@shopify/react-native-skia';

import {useEffect,useMemo,useState} from 'react';
import {ScrollView,FlatList,StyleSheet,View,useWindowDimensions} from 'react-native';
import {Press} from '../components/ui/press';
import {Button,Header,Chips,Title,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {assetFile} from '../lib/asset-file';
import {useSharedImage} from '../lib/image-cache';
import {images} from '../lib/images';
import {C} from '../theme/theme';
import {Ratios} from './choices';
import {annual,grids,recap,type Ratio,dimensions,templateBoard,templates,type Board} from './composition';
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

import {BoardView} from './board-view';
import {fill,gridBoard} from './designs';

import type {Picture as Photo} from './layout';
import {Tray} from './tray';


function Example({board,width,photos}:{board:Board;width:number;photos:readonly (SkImage|null)[]}){
 const [w,h]=dimensions[board.ratio],scale=width/(w*board.pages),height=h*scale;
 const [face,setFace]=useState<SkTypeface>();
 const serif=board.design===annual||board.design===recap;
 useEffect(()=>{if(serif)void captionFace(true).then(setFace,error=>reportError('collage',error));},[serif]);
 const picture=useMemo(()=>createPicture(canvas=>{
  canvas.scale(scale,scale);
  const photo={uri:'',preview:'',zoom:1,horizontal:0,vertical:0};
  drawBoard(canvas,fill(board,board.items.map(()=>photo)),i=>photos[i%photos.length]??null,face);
 },{width,height}),[face,board,photos,scale,width,height]);
 return <Canvas pointerEvents="none" style={{width,height,backgroundColor:board.background?.color??C.paper}}><Picture picture={picture}/></Canvas>;
}
const categories=['Todas','Destacados','Cuadrículas','Collages','Carruseles','Fotomatón'] as const;
const homeCategories=['Todas','Recientes',...categories.slice(1)] as const;
type Props={disabled:boolean;begin:(board:Board)=>void;open?:(entry:SavedCollage)=>void;selection:Photo[];change?:(photos:Photo[])=>void;add?:()=>void;initial?:Ratio;applySize?:(ratio:Ratio)=>void;}&({projects:(id:string,reuse:boolean)=>void;back?:never}|{projects?:never;back:()=>void});
export function TemplatesScreen({disabled,begin,open,selection,change,add,initial,applySize,back,projects}:Props){
 const t=useTranslation();
 const [browse,show]=useState(!open);
 const [category,pick]=useState<typeof homeCategories[number]>(projects?'Todas':'Destacados');
 const [ratio,set]=useState<Ratio>(initial??'4:5');
 const space=Math.min(560,useWindowDimensions().width-32);
 const [a,b,c,d]=[useExample(0),useExample(1),useExample(2),useExample(3)];
 const photos=useMemo(()=>[a,b,c,d],[a,b,c,d]);
 const grid=category==='Cuadrículas',count=selection.length||4;
 const data=category==='Todas'?rows:grid?grids(count).map((_,i)=>[i]):category==='Destacados'?[[recap],[annual],[templates.indexOf('Diario de viaje')],[templates.indexOf('Entre escenas')],[2,4]]:category==='Fotomatón'?[[5]]:rows.filter(row=>single(row[0])===(category==='Collages'));
 return <View style={s.screen}>{!projects&&<Header title="Collages" back={()=>browse&&open?show(false):back()}/>}
 {!browse&&open?<ScrollView contentContainerStyle={ui.list}>
  <Title>Seleccionar fotos · {selection.length}</Title>
  {!!selection.length&&<Tray photos={selection} change={change}/>}
  <Button disabled={disabled} onPress={()=>add?.()}>Agregar fotos</Button>
  <Button secondary={!selection.length} disabled={disabled} onPress={()=>show(true)}>{selection.length?'Continuar':'Explorar plantillas'}</Button>
  <SavedCollages disabled={disabled} open={open} reuse={({project})=>{
   const {board,kind}=project;
   const source=kind==='layout'?{...board,layouts:[{design:board.design,gap:board.gap,margin:board.margin}]}:board;
   begin(reuseDesign(source,selection));
  }}/>
 </ScrollView>:<>
 <View style={{paddingHorizontal:16,gap:10}}>
  <Chips items={projects?homeCategories:categories} value={category} onChange={pick}/>
 </View>
 {category==='Recientes'&&projects?
  <SavedCollages disabled={disabled} open={entry=>projects(entry.id,false)} reuse={entry=>projects(entry.id,true)}
   empty={<Txt color={C.muted}>{t('Tus proyectos guardados aparecerán aquí.')}</Txt>}/>
 :<>
 <View style={{paddingHorizontal:16,gap:10}}>
  <Ratios value={ratio} pick={set}/>
  {applySize&&ratio!==initial&&<Button secondary onPress={()=>applySize(ratio)}>Aplicar tamaño a todas las páginas</Button>}
  {category==="Fotomatón"&&<Txt color={C.muted}>Elige la tira para tomar cuatro fotos o repetir una toma.</Txt>}
 </View>
 <FlatList key={category} data={data} keyExtractor={row=>String(row[0])} contentContainerStyle={ui.list} initialNumToRender={2} windowSize={3}
 ListHeaderComponent={selection.length>1&&selection.length<=1000&&['Todas','Destacados','Carruseles'].includes(category)?
  <AutomaticCard selection={selection} ratio={ratio} width={space} begin={begin} disabled={disabled}/>:undefined}
 renderItem={({item:row})=><View style={ui.row}>{row.map(i=>{
  const board=grid?gridBoard(count,ratio,i):templateBoard(i,ratio);
  const countPhotos=board.items.filter(p=>!p.text).length;
  const sample=i===annual&&!grid?{...board,pages:2,items:board.items.filter(p=>p.x<dimensions[ratio][0]*2)}:board;
  const width=board.pages>1?space:(space-12)/2;
  const name=grid?'Diseño '+(i+1):templates[i];
  return <Press key={i} accessibilityLabel={name} accessibilityRole="button" disabled={disabled} onPress={()=>begin(fill(board,selection))} style={[ui.card,{width}]}>
   <View pointerEvents="none" style={ui.cover}>
    {selection.length?<BoardView board={fill(sample,selection)} width={width/sample.pages} choose={()=>{}}/>:<Example board={sample} width={width} photos={photos}/>}
    {Array.from({length:sample.pages-1},(_,j)=><View key={j} style={[ui.cut,{left:width*(j+1)/sample.pages}]}/>)}
   </View>
   {!grid&&(i===recap||i===annual)&&<Txt color={C.amber}>Nueva</Txt>}
   <Title size={17}>{t(name)}</Title>
   {selection.length>0&&selection.length!==countPhotos&&<Txt size={12} color={C.muted}>
    {selection.length>countPhotos?t('En reserva: {count}',{count:selection.length-countPhotos}):t('Espacios libres: {count}',{count:countPhotos-selection.length})}
   </Txt>}
   {!grid&&i===recap&&<Txt>12 meses, 12 recuerdos.</Txt>}
   <Txt size={12} color={C.muted}>{t(countPhotos===1?'{count} foto':'{count} fotos',{count:countPhotos})} · {t(board.pages===1?'{count} página':'{count} páginas',{count:board.pages})}</Txt>
  </Press>;
 })}</View>}/>
 </>}
 </>}
 </View>;
}
const ui=StyleSheet.create({
 list:{padding:16,gap:18},row:{flexDirection:'row',justifyContent:'center',gap:12},
 cover:{borderRadius:15,overflow:'hidden'},
 card:{alignItems:'flex-start',gap:6},cut:{position:'absolute',top:0,bottom:0,width:1,backgroundColor:'#17151270'},
});
