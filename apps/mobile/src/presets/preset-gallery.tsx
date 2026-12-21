import React,{memo,useCallback,useMemo,useState} from 'react';
import {FlatList,Pressable,ScrollView,StyleSheet,View} from 'react-native';
import {PhotoRender} from '../render/engine';
import {Dial} from '../editor/darkroom';
import {builtInRecipes,categories,freshEdit,presets,scaleRecipe,type Edit,type Photo,type Recipe} from '../editor/model';
import type {Face} from '../makeup/face';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {Plus} from 'lucide-react-native';
import {usePresetImport} from './use-preset-import';
import {IconButton,Title,Txt} from '../components/ui/ui';

type Item={id:string;name:string;category:string;edit:Edit;recipe?:Recipe};
const stock:Item[]=presets.map(preset=>({...preset,edit:{...freshEdit(),filter:preset.id,intensity:100}}));
const tileWidth=80;
const size=64;
const keyFor=(item:Item)=>item.id;
const layout=(_:unknown,index:number)=>({length:tileWidth,offset:index*tileWidth,index});
const styles=StyleSheet.create({
 list:{flexGrow:0},
 tile:{width:tileWidth,alignItems:'center',gap:2,paddingBottom:5},
 frame:{padding:2,borderWidth:1.5,borderRadius:8,borderColor:'transparent'},
 selected:{borderColor:C.amber},
 image:{overflow:'hidden',borderRadius:5},
 name:{lineHeight:23,letterSpacing:0,paddingHorizontal:3},
});

const PresetThumbnail=memo(function PresetThumbnail({item,uri,face,width,height,selected,onSelect}:{
 item:Item;uri:string;face?:Face|null;width:number;height:number;selected:boolean;onSelect:(item:Item)=>void;
}){
 const t=useTranslation();
 const name=item.recipe?item.name:t(item.name);
 return <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected}} onPress={()=>onSelect(item)} style={styles.tile}>
  <View style={[styles.frame,selected&&styles.selected]}>
   <View style={styles.image}>
    <PhotoRender uri={uri} face={face} edit={item.edit} sourceW={width} sourceH={height} width={size} height={size}/>
   </View>
  </View>
  <Title size={19} color={selected?C.paper:C.muted} style={styles.name}>{name}</Title>
 </Pressable>;
});

export function PresetGallery({photo,edit,recipes,onRecipes,onFilter,onRecipe,onIntensity}:{
 photo:Photo;edit:Edit;recipes:Recipe[];onRecipes:(recipes:Recipe[])=>void;onFilter:(id:string)=>void;onRecipe:(recipe:Recipe)=>void;onIntensity:(value:number)=>void;
}){
 const t=useTranslation();
 const [category,setCategory]=useState('Todos');
 const {busy,importRecipe}=usePresetImport(recipes,onRecipes,()=>setCategory('Mis presets'));
 const favorites=recipes.some(recipe=>recipe.favorite);
 const [selection,setSelection]=useState<{id:string;recipe:Recipe;strength:number}>();
 const available=useMemo(()=>[...stock,...[...recipes.map(recipe=>({recipe,category:'Mis presets'})),...builtInRecipes.map(recipe=>({recipe,category:'Granea'}))].map(({recipe,category})=>({
  id:'recipe:'+recipe.id,name:recipe.name,category,recipe,edit:scaleRecipe(recipe.edit,recipe.strength??100),
 }))],[recipes]);
 const visible=useMemo(()=>available.filter(item=>category==='Todos'||(category==='Favoritos'&&item.recipe?.favorite)||item.category===category||item.id==='Original'),[available,category]);
 const select=useCallback((item:Item)=>{
  if(item.recipe){setSelection({id:item.id,recipe:item.recipe,strength:item.recipe.strength??100});onRecipe(item.recipe);}
  else{setSelection(undefined);onFilter(item.id);}
 },[onFilter,onRecipe]);
 const current=selection?.id??edit.filter;
 const uri=photo.thumb??photo.preview;
 const renderItem=useCallback(({item}:{item:Item})=><PresetThumbnail item={item} uri={uri} face={photo.face} width={photo.width} height={photo.height}
  selected={item.id===current} onSelect={select}/>,[uri,photo.face,photo.width,photo.height,current,select]);
 return <>
  <View style={{flexDirection:'row',alignItems:'center'}}>
   <ScrollView horizontal key={recipes.length} showsHorizontalScrollIndicator={false} style={{flex:1}}>
    {['Todos',...(recipes.length?['Mis presets']:[]),...(favorites?['Favoritos']:[]),...categories.slice(1),'Granea'].map(label=>
     <Pressable accessibilityRole="tab" accessibilityState={{selected:category===label}} key={label} style={{minHeight:44,justifyContent:'center',paddingHorizontal:7}} onPress={()=>setCategory(label)}>
      <Txt weight="600" size={11} color={label===category?C.amber:C.muted} style={{letterSpacing:1}}>{t(label).toUpperCase()}</Txt>
     </Pressable>)}
   </ScrollView>
   <IconButton icon={Plus} label={t('Importar preset')} disabled={busy} onPress={()=>void importRecipe()} color={C.amber}/>
  </View>
  <FlatList key={category+':'+recipes.length} horizontal data={visible} keyExtractor={keyFor} style={styles.list}
   initialScrollIndex={Math.max(0,visible.findIndex(item=>item.id===current))}
   initialNumToRender={6} maxToRenderPerBatch={4} windowSize={3} showsHorizontalScrollIndicator={false}
   getItemLayout={layout} renderItem={renderItem}/>
  <Dial value={selection?.strength??edit.intensity} onChange={strength=>{
   if(selection){setSelection({...selection,strength});onRecipe({...selection.recipe,strength});}
   else onIntensity(strength);
  }}/>
 </>;
}
