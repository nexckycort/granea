import {depthOf,type PhotoDepth} from '../lens/depth';
import {loadPresetFavorites,savePresetFavorites} from '../library/storage';
import React,{memo,useEffect,useCallback,useMemo,useState} from 'react';
import {FlatList,ScrollView,StyleSheet,View} from 'react-native';
import {PhotoRender} from '../render/engine';
import {Dial} from '../editor/darkroom';
import {categories,type Edit,type Photo,type Recipe} from '../editor/model';
import type {Face} from '../makeup/face';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {Plus} from 'lucide-react-native';
import {usePresetImport} from './use-preset-import';
import {galleryItems,isFavoriteItem,visibleItems,type PresetItem as Item} from './preset-lists';
import {useLatest} from '../lib/use-latest';
import {Appear} from '../components/ui/appear';
import {haptic} from '../components/ui/haptics';
import {Indicator,useIndicator} from '../components/ui/indicator';
import {FavoriteBadge} from '../components/ui/favorite-badge';
import {Press} from '../components/ui/press';
import {IconButton,Title,Txt} from '../components/ui/ui';

const keyFor=(item:Item)=>item.id;
const styles=StyleSheet.create({
 list:{flexGrow:0},
 tile:{alignItems:'center',gap:2,paddingBottom:5},
 frame:{padding:2,borderWidth:1.5,borderRadius:8,borderColor:'transparent'},
 selected:{borderColor:C.amber},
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
    {favorite&&<FavoriteBadge/>}
   </View>
  </View>
  <Title size={19} color={selected?C.paper:C.muted} style={styles.name}>{name}</Title>
 </Press>;
});

const CategoryTabs=memo(function CategoryTabs({category,own,onChange}:{category:string;/** How many presets the user has. */own:number;onChange:(category:string)=>void}){
 const t=useTranslation();
 const line=useIndicator(category,9);
 return <ScrollView horizontal key={own} showsHorizontalScrollIndicator={false} style={{flex:1}}>
  {['Todos','Favoritos',...(own?['Mis presets']:[]),...categories.slice(1),'Granea'].map(label=>
   <Press accessibilityRole="tab" accessibilityState={{selected:category===label}} key={label} onLayout={line.measure(label)} style={{minHeight:44,justifyContent:'center',paddingHorizontal:9}} onPress={()=>{haptic('tick');onChange(label);}}>
    <Txt weight="600" size={11} color={label===category?C.amber:C.muted} style={{letterSpacing:1}}>{t(label).toUpperCase()}</Txt>
   </Press>)}
  <Indicator style={line.style} bottom={6}/>
 </ScrollView>;
});

/** The row of samples. It takes nothing that changes while the intensity is dragged, so the drag leaves it alone. */
const PresetStrip=memo(function PresetStrip({category,own,items,ids,current,size,uri,fallback,face,depth,width,height,onSelect,toggle}:{
 category:string;own:number;items:Item[];ids:string[]|undefined;current:string;size:number;uri:string;fallback:string;face?:Face|null;depth?:PhotoDepth;width:number;height:number;
 onSelect:(item:Item)=>void;toggle:(item:Item)=>void;
}){
 const t=useTranslation();
 const renderItem=useCallback(({item}:{item:Item})=><PresetThumbnail item={item} size={size} uri={uri} fallback={fallback} face={face} depth={depth} width={width} height={height}
  selected={item.id===current} onSelect={onSelect} favorite={isFavoriteItem(item,ids)} toggle={toggle}/>,[size,uri,fallback,face,depth,width,height,current,onSelect,ids,toggle]);
 const layout=useCallback((_:unknown,index:number)=>({length:size+16,offset:index*(size+16),index}),[size]);
 return <Appear key={category}><FlatList key={category+':'+own} horizontal data={items} keyExtractor={keyFor} style={styles.list}
  ListEmptyComponent={<View style={{height:100,width:280,justifyContent:'center',padding:12}}><Txt color={C.muted}>{t('Mantén pulsado un preset para añadirlo a favoritos.')}</Txt></View>}
  initialScrollIndex={items.length?Math.max(0,items.findIndex(item=>item.id===current)):undefined}
  initialNumToRender={6} maxToRenderPerBatch={4} windowSize={3} showsHorizontalScrollIndicator={false}
  getItemLayout={layout} renderItem={renderItem}/></Appear>;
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
 // Read when a preset is held, so marking a favorite gives the other samples the same callback and they are not drawn again.
 const latest=useLatest({ids,recipes,onRecipes});
 const toggle=useCallback((item:Item)=>{
  const now=latest.current;
  if(item.recipe&&now.recipes.includes(item.recipe)){
   now.onRecipes(now.recipes.map(r=>r===item.recipe?{...r,favorite:!r.favorite}:r));
  }else{
   if(!now.ids)return;
   const next=now.ids.includes(item.id)?now.ids.filter(id=>id!==item.id):[...now.ids,item.id];
   setIds(next);
   savePresetFavorites(next).catch(error=>console.warn(error));
  }
  haptic('hold');
 },[latest]);
 type Choice={id:string;recipe:Recipe;strength:number};
 const [choice,choose]=useState<{kind:'filter'}|{kind:'recipe';value:Choice}>({kind:'filter'});
 const selection=choice.kind==='recipe'?choice.value:undefined;
 const setSelection=useCallback((value?:Choice)=>choose(value?{kind:'recipe',value}:{kind:'filter'}),[]);
 const available=useMemo(()=>galleryItems(recipes),[recipes]);
 // Only the list of favorites depends on them, so marking one elsewhere keeps the same list.
 const listed=category==='Favoritos'?ids:undefined;
 const visible=useMemo(()=>visibleItems(available,category,listed),[available,category,listed]);
 const select=useCallback((item:Item)=>{
  haptic('tick');
  if(item.recipe){setSelection({id:item.id,recipe:item.recipe,strength:item.recipe.strength??100});onRecipe(item.recipe);}
  else{setSelection(undefined);onFilter(item.id);}
 },[onFilter,onRecipe,setSelection]);
 const current=selection?.id??edit.filter;
 const uri=photo.thumb??photo.preview,depth=depthOf(photo);
 return <>
  <View style={{flexDirection:'row',alignItems:'center'}}>
   <CategoryTabs category={category} own={recipes.length} onChange={setCategory}/>
   <IconButton icon={Plus} label={t('Importar preset')} disabled={busy} onPress={()=>void importRecipe()} color={C.amber}/>
  </View>
  <View style={{minHeight:size+37}}>{ready&&<PresetStrip category={category} own={recipes.length} items={visible} ids={ids} current={current} size={size}
   uri={uri} fallback={photo.preview} face={photo.face} depth={depth} width={photo.width} height={photo.height} onSelect={select} toggle={toggle}/>}</View>
  <Dial disabled={current==='Original'} value={selection?.strength??edit.intensity} onChange={strength=>{
   if(selection){setSelection({...selection,strength});onRecipe({...selection.recipe,strength});}
   else onIntensity(strength);
  }}/>
 </>;
}
