import {depthOf} from '../lens/depth';
import type {Dispatch,ReactNode} from 'react';
import {FlatList,ScrollView,StyleSheet,View} from 'react-native';
import {Press} from '../components/ui/press';
import {Trash2,Undo2} from 'lucide-react-native';
import {Control,IconButton,Segments,Txt} from '../components/ui/ui';
import type {Photo,Settings} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {PhotoRender} from '../render/engine';
import {C} from '../theme/theme';
import type {Tool} from './cutout-canvas';
import type {Backdrop} from './cutout-engine';
import type {Target} from './cutout-model';
import type {Edge} from './cutout-shader';

const sides=['Conservar','Quitar'] as const;
export function MaskPanel({options,target,keep,note,method,onTarget,onKeep,children}:{children:ReactNode;options:readonly Target[];target:Target;keep:boolean;note:string;method:string;onTarget:(target:Target)=>void;onKeep:(keep:boolean)=>void}){
 return <>
  <Segments items={options} value={target} onChange={onTarget}/>
  {children}
  <Segments items={sides} value={keep?'Conservar':'Quitar'} onChange={side=>onKeep(side==='Conservar')}/>
  <Txt size={13} color={C.muted}>{note}</Txt>
  <Txt size={12} color={C.faint}>{method}</Txt>
 </>;
}

const kinds=['Punto','Pincel'] as const;
const signs=['Añadir','Quitar'] as const;
export function RefinePanel({tool,edge,canUndo,onTool,onEdge,onUndo,onClear}:{
 tool:Tool;edge:Edge;canUndo:boolean;onTool:Dispatch<Tool>;onEdge:Dispatch<Edge>;onUndo:()=>void;onClear:()=>void;
}){
 const t=useTranslation();
 return <>
  <View style={styles.row}>
   <View style={styles.grow}><Segments items={kinds} value={tool.kind==='point'?'Punto':'Pincel'} onChange={kind=>onTool({...tool,kind:kind==='Punto'?'point':'brush'})}/></View>
   <IconButton icon={Undo2} label={t('Deshacer')} disabled={!canUndo} onPress={onUndo}/>
   <IconButton icon={Trash2} label={t('Borrar correcciones')} disabled={!canUndo} onPress={onClear}/>
  </View>
  <Segments items={signs} value={tool.add?'Añadir':'Quitar'} onChange={sign=>onTool({...tool,add:sign==='Añadir'})}/>
  {tool.kind==='brush'
   ?<Control name={t('Tamaño del pincel')} min={1} max={20} value={Math.round(tool.size*100)} resetValue={6} format={String} onChange={value=>onTool({...tool,size:value/100})}/>
   :<Txt size={13} color={C.muted}>{t('Toca una zona para corregirla. Toca un punto para borrarlo.')}</Txt>}
  <Control name={t('Expandir o contraer')} min={-40} max={40} value={Math.round(edge.shift*10)} onChange={value=>onEdge({...edge,shift:value/10})}/>
  <Control name={t('Suavidad del borde')} min={0} max={60} value={Math.round(edge.soft*10)} resetValue={10} format={String} onChange={value=>onEdge({...edge,soft:value/10})}/>
 </>;
}

const backdrops=['Transparente','Color','Foto'] as const;
const colors=[
 {value:'#FFFFFF',name:'Blanco'},{value:C.paper,name:'Marfil'},{value:C.black,name:'Negro'},{value:C.sandDark,name:'Arena'},
 {value:C.amber,name:'Ámbar'},{value:C.danger,name:'Terracota'},{value:C.olive,name:'Oliva'},{value:'#7C9EB2',name:'Azul'},
];
const sizes=['Original','4K','1080 px'] as const;
export type OutputSize=Extract<Settings['size'],typeof sizes[number]>;
export function BackdropPanel({photos,backdrop,size,onBackdrop,onSize}:{
 photos:readonly Photo[];backdrop:Backdrop;size:OutputSize;onBackdrop:Dispatch<Backdrop>;onSize:Dispatch<OutputSize>;
}){
 const t=useTranslation();
 const kind=backdrop.kind==='none'?'Transparente':backdrop.kind==='color'?'Color':'Foto';
 function choose(next:typeof backdrops[number]){
  if(next===kind)return;
  if(next==='Transparente')onBackdrop({kind:'none'});
  else if(next==='Color')onBackdrop({kind:'color',color:colors[0].value});
  else if(photos[0])onBackdrop({kind:'photo',photo:photos[0]});
 }
 return <>
  <Segments items={photos.length?backdrops:backdrops.slice(0,2)} value={kind} onChange={choose}/>
  {backdrop.kind==='color'?<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatches}>
   {colors.map(({value,name})=><Press key={value} accessibilityRole="button" accessibilityLabel={t(name)} accessibilityState={{selected:backdrop.color===value}}
    onPress={()=>onBackdrop({kind:'color',color:value})} style={[styles.swatch,{backgroundColor:value},backdrop.color===value?styles.selected:null]}/>)}
  </ScrollView>:null}
  {backdrop.kind==='photo'?<FlatList horizontal data={photos} keyExtractor={item=>item.id} showsHorizontalScrollIndicator={false}
   initialNumToRender={6} windowSize={3} contentContainerStyle={styles.photos} style={styles.strip}
   renderItem={({item})=><Press accessibilityRole="button" accessibilityLabel={item.name} accessibilityState={{selected:backdrop.photo.id===item.id}}
    onPress={()=>onBackdrop({kind:'photo',photo:item})} style={[styles.photo,backdrop.photo.id===item.id?styles.selected:null]}>
    <PhotoRender uri={item.thumb??item.preview} fallback={item.preview} edit={item.edit} face={item.face} depth={depthOf(item)} width={60} height={60} sourceW={item.width} sourceH={item.height}/>
   </Press>}/>:null}
  <Segments items={sizes} value={size} onChange={onSize}/>
  {backdrop.kind==='none'?<Txt size={12} color={C.muted}>{t('Guardar PNG conserva la transparencia en tu galería. Las copias dentro de Granea no la conservan.')}</Txt>:null}
 </>;
}

const styles=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center',gap:4},
 grow:{flex:1},
 swatches:{gap:10,paddingVertical:2},
 swatch:{width:44,height:44,borderRadius:22,borderWidth:2,borderColor:C.line},
 selected:{borderColor:C.amber},
 strip:{flexGrow:0,height:64},
 photos:{gap:8},
 photo:{width:64,height:64,borderWidth:2,borderColor:'transparent',overflow:'hidden'},
});
