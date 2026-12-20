import React,{useState} from 'react';
import {Alert,FlatList,Image,Pressable,TextInput,View} from 'react-native';
import {Download,Ellipsis,Heart,Upload} from 'lucide-react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import {File,Paths} from 'expo-file-system';
import {builtInRecipes,uid,type Recipe} from './model';
import {decodeRecipe,portableRecipe} from './recipeFile';
import {C} from './theme';
import {Button,Chips,Control,IconButton,Segments,Sheet,Txt,s} from './ui';

const thumbnails=[require('../assets/coast.jpg'),require('../assets/waves.jpg'),require('../assets/city.jpg'),require('../assets/mountain.jpg')];

export function RecipeLibrary({recipes,onChange,onApply}:{recipes:Recipe[];onChange:(recipes:Recipe[])=>void;onApply:(recipe:Recipe)=>void}){
 const [tab,setTab]=useState('My presets');
 const [category,setCategory]=useState('All');
 const [draft,setDraft]=useState<Recipe>();
 const [busy,setBusy]=useState(false);
 const displayed=tab==='Discover'?builtInRecipes:tab==='Favorites'?recipes.filter(recipe=>recipe.favorite):recipes;
 const categories=['All',...new Set(displayed.flatMap(recipe=>recipe.category?[recipe.category]:[]))];
 const items=displayed.filter(recipe=>category==='All'||recipe.category===category);
 const changes=(value:string)=>{setTab(value);setCategory('All');};
 const report=(error:unknown)=>Alert.alert('Preset file',error instanceof Error?error.message:String(error));

 async function importRecipe(){
  if(busy)return;
  setBusy(true);
  try{
   const result=await DocumentPicker.getDocumentAsync({type:['application/json','text/plain'],copyToCacheDirectory:true});
   if(result.canceled)return;
   const asset=result.assets[0];
   const file=new File(asset.uri);
   if(file.size>8*1024*1024)throw new Error('The preset file is too large.');
   onChange([decodeRecipe(await file.text()),...recipes]);
   changes('My presets');
  }catch(error){report(error);}
  finally{setBusy(false);}
 }
 async function shareRecipe(recipe:Recipe){
  try{
   if(!await Sharing.isAvailableAsync())throw new Error('Sharing is unavailable on this device.');
   const file=new File(Paths.cache,'granea-preset-'+uid()+'.json');
   file.create();
   file.write(portableRecipe(recipe));
   await Sharing.shareAsync(file.uri,{mimeType:'application/json',UTI:'public.json'});
  }catch(error){report(error);}
 }
 const own=draft&&recipes.some(recipe=>recipe.id===draft.id);
 return <View style={{flex:1,paddingHorizontal:16,gap:8}}>
  <Segments items={['My presets','Favorites','Discover']} value={tab} onChange={changes}/>
  {categories.length>1&&<Chips items={categories} value={category} onChange={setCategory}/>}
  <Button secondary icon={Download} disabled={busy} onPress={()=>void importRecipe()}>Import JSON preset</Button>
  <FlatList data={items} keyExtractor={item=>item.id} contentContainerStyle={{gap:8,paddingBottom:12}}
   ListEmptyComponent={<Txt color={C.muted}>No presets in this collection.</Txt>}
   renderItem={({item,index})=><Pressable onPress={()=>onApply(item)} onLongPress={()=>setDraft(item)}
    style={{flexDirection:'row',backgroundColor:C.surface,borderRadius:11,padding:7,gap:13,alignItems:'center'}}>
    <Image source={item.image?{uri:item.image}:thumbnails[index%thumbnails.length]} style={{width:64,height:64,borderRadius:7}}/>
    <View style={{flex:1,gap:4}}><Txt weight="600">{item.name}</Txt><Txt size={12} color={C.muted}>{item.category??item.description}</Txt></View>
    {item.favorite&&<Heart color={C.sand} size={15} fill={C.sand}/>}
    <IconButton icon={Ellipsis} label="Preset options" onPress={()=>setDraft(item)}/>
   </Pressable>}/>
  <Sheet visible={!!draft} title="Preset options" onClose={()=>setDraft(undefined)}>
   {draft&&<View style={{gap:8}}>
    {own&&<>
     <TextInput accessibilityLabel="Preset name" value={draft.name} maxLength={80} onChangeText={name=>setDraft({...draft,name})} style={s.textInput}/>
     <TextInput accessibilityLabel="Category" placeholder="Category" placeholderTextColor={C.muted}
      value={draft.category??''} maxLength={40} onChangeText={category=>setDraft({...draft,category})} style={s.textInput}/>
     <Button secondary onPress={()=>setDraft({...draft,favorite:!draft.favorite})}>{draft.favorite?'Remove from favorites':'Add to favorites'}</Button>
    </>}
    <Control name="Strength" value={draft.strength??100} min={0} max={100} onChange={strength=>setDraft({...draft,strength})}/>
    <Button onPress={()=>{onApply(draft);setDraft(undefined);}}>Apply to photos</Button>
    {own&&<Button disabled={!draft.name.trim()} secondary onPress={()=>{onChange(recipes.map(recipe=>recipe.id===draft.id?{...draft,name:draft.name.trim(),category:draft.category?.trim()||undefined}:recipe));setCategory('All');setDraft(undefined);}}>Save changes</Button>}
    <Button secondary onPress={()=>{onChange([{...draft,id:uid(),name:draft.name+' copy'},...recipes]);changes('My presets');setDraft(undefined);}}>Duplicate preset</Button>
    <Button secondary icon={Upload} onPress={()=>void shareRecipe(draft)}>Export JSON preset</Button>
    {own&&<Button secondary onPress={()=>Alert.alert('Delete preset?',draft.name,[{text:'Cancel'},{text:'Delete',style:'destructive',onPress:()=>{onChange(recipes.filter(recipe=>recipe.id!==draft.id));setDraft(undefined);setCategory('All');}}])}>Delete preset</Button>}
   </View>}
  </Sheet>
 </View>;
}
