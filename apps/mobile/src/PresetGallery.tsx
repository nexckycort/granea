import React,{useCallback,useMemo,useState} from 'react';
import {Pressable,ScrollView,View} from 'react-native';
import {Dial,StyleWheel} from './Darkroom';
import {builtInRecipes,categories,presets,type Edit,type Recipe} from './model';
import {useTranslation} from './localization/LanguageProvider';
import {C} from './theme';
import {Plus} from 'lucide-react-native';
import {usePresetImport} from './usePresetImport';
import {IconButton,Txt} from './ui';

type Item={id:string;name:string;category:string;recipe?:Recipe};
const stock:Item[]=presets;

export function PresetGallery({edit,recipes,onRecipes,onFilter,onRecipe,onIntensity}:{
 edit:Edit;recipes:Recipe[];onRecipes:(recipes:Recipe[])=>void;onFilter:(id:string)=>void;onRecipe:(recipe:Recipe)=>void;onIntensity:(value:number)=>void;
}){
 const t=useTranslation();
 const [category,setCategory]=useState('Todos');
 const {busy,importRecipe}=usePresetImport(recipes,onRecipes,()=>setCategory('Mis presets'));
 const favorites=recipes.some(recipe=>recipe.favorite);
 const [selection,setSelection]=useState<{id:string;recipe:Recipe;strength:number}>();
 const available=useMemo(()=>[...stock,...[...recipes.map(recipe=>({recipe,category:'Mis presets'})),...builtInRecipes.map(recipe=>({recipe,category:'Granea'}))].map(({recipe,category})=>({
  id:'recipe:'+recipe.id,name:recipe.name,category,recipe,
 }))],[recipes]);
 const visible=useMemo(()=>available.filter(item=>category==='Todos'||(category==='Favoritos'&&item.recipe?.favorite)||item.category===category||item.id==='Original'),[available,category]);
 const select=useCallback((item:Item)=>{
  if(item.recipe){setSelection({id:item.id,recipe:item.recipe,strength:item.recipe.strength??100});onRecipe(item.recipe);}
  else{setSelection(undefined);onFilter(item.id);}
 },[onFilter,onRecipe]);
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
  <StyleWheel key={category+':'+recipes.length} items={visible} current={selection?.id??edit.filter} select={select}/>
  <Dial value={selection?.strength??edit.intensity} onChange={strength=>{
   if(selection){setSelection({...selection,strength});onRecipe({...selection.recipe,strength});}
   else onIntensity(strength);
  }}/>
 </>;
}
