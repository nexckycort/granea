import {depthOf,type PhotoDepth} from '../lens/depth';
import {loadPresetFavorites,savePresetFavorites} from '../library/storage';
import React,{memo,useEffect,useCallback,useMemo,useState} from 'react';
import {FlatList,ScrollView,StyleSheet,View} from 'react-native';
import {PhotoRender} from '../render/engine';
import {Dial} from '../editor/darkroom';
import {builtInRecipes,categories,freshEdit,presets,scaleRecipe,type Edit,type Photo,type Recipe} from '../editor/model';
import type {Face} from '../makeup/face';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {Heart,Plus} from 'lucide-react-native';
import {usePresetImport} from './use-preset-import';
import {Appear} from '../components/ui/appear';
import {haptic} from '../components/ui/haptics';
import {Indicator,useIndicator} from '../components/ui/indicator';
import {Press} from '../components/ui/press';
import {IconButton,Title,Txt} from '../components/ui/ui';

type Item={id:string;name:string;category:string;edit:Edit;recipe?:Recipe};
const stock:Item[]=presets.map(preset=>({...preset,edit:{...freshEdit(),filter:preset.id,intensity:100}}));
const keyFor=(item:Item)=>item.id;
const styles=StyleSheet.create({
 list:{flexGrow:0},
 tile:{alignItems:'center',gap:2,paddingBottom:5},
 frame:{padding:2,borderWidth:1.5,borderRadius:8,borderColor:'transparent'},
 selected:{borderColor:C.amber},
 heart:{position:'absolute',right:3,top:3,width:19,height:19,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:'#14110dcc'},
 image:{overflow:'hidden',borderRadius:5},
 name:{lineHeight:23,letterSpacing:0,paddingHorizontal:3},
});

const PresetThumbnail=memo(function PresetThumbnail({item,size,uri,fallback,face,depth,width,height,selected,onSelect,favorite,toggle}:{
 item:Item;size:number;uri:string;fallback:string;face?:Face|null;depth?:PhotoDepth;width:number;height:number;selected:boolean;favorite:boolean;toggle:(item:Item)=>void;onSelect:(item:Item)=>void;
}){
 const t=useTranslation();
 const name=item.recipe?item.name:t(item.name);
 return <Press accessibilityRole="button" accessibilityLabel={favorite?name+', '+t('Favoritos'):name}
  accessibilityHint={item.id==='Original'?undefined:t(favorite?'Quitar de favoritos':'Añadir a favoritos')}
  onLongPress={item.id==='Original'?undefined:()=>toggle(item)} accessibilityState={{selected}} onPress={()=>onSelect(item)} style={[styles.tile,{width:size+16}]}>
  <View style={[styles.frame,selected&&styles.selected]}>
   <View style={styles.image}>
    <PhotoRender uri={uri} fallback={fallback} face={face} depth={depth} edit={item.edit} sourceW={width} sourceH={height} width={size} height={size}/>
    {favorite&&<View pointerEvents="none" style={styles.heart}><Heart size={12} color={C.amber} fill={C.amber}/></View>}
   </View>
  </View>
  <Title size={19} color={selected?C.paper:C.muted} style={styles.name}>{name}</Title>
 </Press>;
});

export function PresetGallery({ready,size,photo,edit,recipes,onRecipes,onFilter,onRecipe,onIntensity}:{
 /** False while the editor is still arriving. Rendering the samples then would drop frames of its transition. */
 ready:boolean;size:number;photo:Photo;edit:Edit;recipes:Recipe[];onRecipes:(recipes:Recipe[])=>void;onFilter:(id:string)=>void;onRecipe:(recipe:Recipe)=>void;onIntensity:(value:number)=>void;
}){
 const t=useTranslation();
 const [category,setCategory]=useState('Todos');
 const {busy,importRecipe}=usePresetImport(recipes,onRecipes,()=>setCategory('Mis presets'));
 const [ids,setIds]=useState<string[]>();
 useEffect(()=>{
  let live=true;
  loadPresetFavorites().then(value=>{if(live)setIds(value);}).catch(error=>console.warn(error));
  return ()=>{live=false;};
 },[]);
 const favorite=useCallback((item:Item)=>!!item.recipe?.favorite||!!ids?.includes(item.id),[ids]);
 const toggle=useCallback((item:Item)=>{
  if(item.recipe&&recipes.includes(item.recipe)){
   onRecipes(recipes.map(r=>r===item.recipe?{...r,favorite:!r.favorite}:r));
  }else{
   if(!ids)return;
   const next=ids.includes(item.id)?ids.filter(id=>id!==item.id):[...ids,item.id];
   setIds(next);
   savePresetFavorites(next).catch(error=>console.warn(error));
  }
  haptic('hold');
 },[ids,recipes,onRecipes]);
 type Choice={id:string;recipe:Recipe;strength:number};
 const [choice,choose]=useState<{kind:'filter'}|{kind:'recipe';value:Choice}>({kind:'filter'});
 const selection=choice.kind==='recipe'?choice.value:undefined;
 const setSelection=useCallback((value?:Choice)=>choose(value?{kind:'recipe',value}:{kind:'filter'}),[]);
 const available=useMemo(()=>[...stock,...[...recipes.map(recipe=>({recipe,category:'Mis presets'})),...builtInRecipes.map(recipe=>({recipe,category:'Granea'}))].map(({recipe,category})=>({
  id:'recipe:'+recipe.id,name:recipe.name,category,recipe,edit:scaleRecipe(recipe.edit,recipe.strength??100),
 }))],[recipes]);
 const visible=useMemo(()=>available.filter(item=>category==='Favoritos'?favorite(item):category==='Todos'||item.category===category||item.id==='Original'),[available,category,favorite]);
 const select=useCallback((item:Item)=>{
  haptic('tick');
  if(item.recipe){setSelection({id:item.id,recipe:item.recipe,strength:item.recipe.strength??100});onRecipe(item.recipe);}
  else{setSelection(undefined);onFilter(item.id);}
 },[onFilter,onRecipe,setSelection]);
 const current=selection?.id??edit.filter;
 const uri=photo.thumb??photo.preview,depth=depthOf(photo);
 const renderItem=useCallback(({item}:{item:Item})=><PresetThumbnail item={item} size={size} uri={uri} fallback={photo.preview} face={photo.face} depth={depth} width={photo.width} height={photo.height}
  selected={item.id===current} onSelect={select} favorite={favorite(item)} toggle={toggle}/>,[size,uri,photo.preview,photo.face,depth,photo.width,photo.height,current,select,favorite,toggle]);
 const layout=(_:unknown,index:number)=>({length:size+16,offset:index*(size+16),index});
 const line=useIndicator(category,9);
 return <>
  <View style={{flexDirection:'row',alignItems:'center'}}>
   <ScrollView horizontal key={recipes.length} showsHorizontalScrollIndicator={false} style={{flex:1}}>
    {['Todos','Favoritos',...(recipes.length?['Mis presets']:[]),...categories.slice(1),'Granea'].map(label=>
     <Press accessibilityRole="tab" accessibilityState={{selected:category===label}} key={label} onLayout={line.measure(label)} style={{minHeight:44,justifyContent:'center',paddingHorizontal:9}} onPress={()=>{haptic('tick');setCategory(label);}}>
      <Txt weight="600" size={11} color={label===category?C.amber:C.muted} style={{letterSpacing:1}}>{t(label).toUpperCase()}</Txt>
     </Press>)}
    <Indicator style={line.style} bottom={6}/>
   </ScrollView>
   <IconButton icon={Plus} label={t('Importar preset')} disabled={busy} onPress={()=>void importRecipe()} color={C.amber}/>
  </View>
  <View style={{minHeight:size+37}}>{ready&&<Appear key={category}><FlatList key={category+':'+recipes.length} horizontal data={visible} keyExtractor={keyFor} style={styles.list}
   ListEmptyComponent={<View style={{height:100,width:280,justifyContent:'center',padding:12}}><Txt color={C.muted}>{t('Mantén pulsado un preset para añadirlo a favoritos.')}</Txt></View>}
   initialScrollIndex={visible.length?Math.max(0,visible.findIndex(item=>item.id===current)):undefined}
   initialNumToRender={6} maxToRenderPerBatch={4} windowSize={3} showsHorizontalScrollIndicator={false}
   getItemLayout={layout} renderItem={renderItem}/></Appear>}</View>
  <Dial disabled={current==='Original'} value={selection?.strength??edit.intensity} onChange={strength=>{
   if(selection){setSelection({...selection,strength});onRecipe({...selection.recipe,strength});}
   else onIntensity(strength);
  }}/>
 </>;
}
