import React,{memo,useCallback,useMemo,useState} from 'react';
import {FlatList,Pressable,StyleSheet,View} from 'react-native';
import {PhotoRender} from './engine';
import {builtInRecipes,categories,freshEdit,presets,type Edit,type Photo,type Recipe} from './model';
import type {Face} from './face';
import {useTranslation} from './localization/LanguageProvider';
import {C} from './theme';
import {Chips,Control,Txt} from './ui';

const thumbWidth=65;
const thumbHeight=78;
const itemWidth=80;
const styles=StyleSheet.create({
 list:{flexGrow:0},
 tile:{width:itemWidth,alignItems:'center',gap:5,paddingVertical:10},
 thumb:{borderWidth:1.5,borderRadius:7,overflow:'hidden',padding:2},
});

type Item={id:string;name:string;category:string;edit:Edit;recipe?:Recipe};
const stock:Item[]=presets.map(preset=>({...preset,edit:{...freshEdit(),filter:preset.id,intensity:100}}));

const PresetThumbnail=memo(function PresetThumbnail({item,uri,face,width,height,selected,onSelect}:{
 item:Item;uri:string;face?:Face|null;width:number;height:number;selected:boolean;onSelect:(item:Item)=>void;
}){
 const t=useTranslation();
 return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={()=>onSelect(item)} style={styles.tile}>
  <View style={[styles.thumb,{borderColor:selected?C.sand:'transparent'}]}>
   <PhotoRender uri={uri} face={face} edit={item.edit} sourceW={width} sourceH={height} width={thumbWidth} height={thumbHeight}/>
  </View>
  <Txt size={11} lines={1} color={selected?C.ink:C.muted}>{item.recipe?item.name:t(item.name)}</Txt>
 </Pressable>;
});

export function PresetGallery({photo,edit,recipes,onFilter,onRecipe,onIntensity}:{
 photo:Photo;edit:Edit;recipes:Recipe[];onFilter:(id:string)=>void;onRecipe:(recipe:Recipe)=>void;onIntensity:(value:number)=>void;
}){
 const t=useTranslation();
 const [category,setCategory]=useState('Todos');
 const [selection,setSelection]=useState<{id:string;recipe:Recipe;strength:number}>();
 const available=useMemo(()=>[...stock,...[...recipes.map(recipe=>({recipe,category:'Mis presets'})),...builtInRecipes.map(recipe=>({recipe,category:'Granea'}))].map(({recipe,category})=>({
  id:'recipe:'+recipe.id,name:recipe.name,category,recipe,edit:recipe.edit,
 }))],[recipes]);
 const visible=useMemo(()=>available.filter(item=>category==='Todos'||item.category===category||item.id==='Original'),[available,category]);
 const select=useCallback((item:Item)=>{
  if(item.recipe){setSelection({id:item.id,recipe:item.recipe,strength:item.recipe.strength??100});onRecipe(item.recipe);}
  else{setSelection(undefined);onFilter(item.id);}
 },[onFilter,onRecipe]);
 return <>
  <Chips items={[...categories,...(recipes.length?['Mis presets']:[]),'Granea']} value={category} onChange={setCategory}/>
  <FlatList key={category} horizontal data={visible} keyExtractor={item=>item.id} style={styles.list}
   initialNumToRender={6} maxToRenderPerBatch={4} windowSize={3} showsHorizontalScrollIndicator={false}
   getItemLayout={(_,index)=>({length:itemWidth,offset:itemWidth*index,index})}
   renderItem={({item})=><PresetThumbnail item={item} uri={photo.thumb??photo.preview} face={photo.face} width={photo.width} height={photo.height}
    selected={item.id===(selection?.id??edit.filter)} onSelect={select}/>}/>
  <Control name={t('Intensidad')} value={selection?.strength??edit.intensity} onChange={strength=>{
   if(selection){setSelection({...selection,strength});onRecipe({...selection.recipe,strength});}
   else onIntensity(strength);
  }} min={0} max={100} format={value=>String(value)}/>
 </>;
}
