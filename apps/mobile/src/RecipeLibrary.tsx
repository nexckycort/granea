import {images} from './images';
import React,{useEffect,useRef,useState} from 'react';
import {Alert,FlatList,Image,Pressable,TextInput,View} from 'react-native';
import {Download,Ellipsis,Heart,Upload} from 'lucide-react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import {File,Paths} from 'expo-file-system';
import {builtInRecipes,uid,type Recipe} from './model';
import {portableRecipe} from './recipeFile';
import type {ImportReport} from './lightroomPreset';
import {C} from './theme';
import {Button,Chips,Control,IconButton,Segments,Sheet,Txt,s} from './ui';
import {useTranslation} from './localization/LanguageProvider';

const tabs=['Mis presets','Favoritos','Descubrir'];
const thumbnails=[images.coast,images.waves,images.city,images.mountain];

export function RecipeLibrary({recipes,onChange,onApply}:{recipes:Recipe[];onChange:(recipes:Recipe[])=>void;onApply:(recipe:Recipe)=>void}){
 const t=useTranslation();
 const [tab,setTab]=useState('Mis presets');
 const [category,setCategory]=useState('Todos');
 const [draft,setDraft]=useState<Recipe>();
 const [busy,setBusy]=useState(false);
 const latest=useRef(recipes);
 useEffect(()=>{latest.current=recipes;},[recipes]);
 const displayed=tab==='Descubrir'?builtInRecipes:tab==='Favoritos'?recipes.filter(recipe=>recipe.favorite):recipes;
 const categories=['Todos',...new Set(displayed.flatMap(recipe=>recipe.category?[recipe.category]:[]))];
 const items=displayed.filter(recipe=>category==='Todos'||recipe.category===category);
 const changes=(value:string)=>{setTab(value);setCategory('Todos');};
 const report=(error:unknown)=>Alert.alert(t('Archivo de preset'),t(error instanceof Error?error.message:String(error)));

 async function importRecipe(){
  if(busy)return;
  setBusy(true);
  try{
   // Android hides .xmp, .lrtemplate and .dng files behind narrower MIME filters.
   const result=await DocumentPicker.getDocumentAsync({type:'*/*',multiple:true,copyToCacheDirectory:true});
   if(result.canceled)return;
   const {importPresetFile,mergeReports}=await import('./presetImport');
   const imported:Recipe[]=[],reports:ImportReport[]=[],failures:string[]=[];
   for(const asset of result.assets){
    try{
     const {recipe,report}=await importPresetFile(asset);
     imported.push(recipe);
     if(report)reports.push(report);
    }catch(error){failures.push(asset.name+': '+t(error instanceof Error?error.message:String(error)));}
   }
   // Importing awaits file reads, so merge into the newest list rather than the one captured at the start.
   if(imported.length){onChange([...imported,...latest.current]);changes('Mis presets');}
   const {approximated,unsupported}=mergeReports(reports);
   if(!failures.length&&!approximated.length&&!unsupported.length)return;
   Alert.alert(t('Presets importados'),[
    imported.length===1?t('1 preset importado.'):t('{count} presets importados.',{count:imported.length}),
    approximated.length?t('Aproximados: {items}',{items:approximated.map(item=>t(item)).join(', ')}):'',
    unsupported.length?t('No compatibles: {items}',{items:unsupported.map(item=>t(item)).join(', ')}):'',
    ...failures.slice(0,5),
    failures.length>5?t('Y {count} archivos más con errores.',{count:failures.length-5}):'',
   ].filter(Boolean).join('\n\n'));
  }catch(error){report(error);}
  finally{setBusy(false);}
 }
 async function shareRecipe(recipe:Recipe){
  try{
   if(!await Sharing.isAvailableAsync())throw new Error('Compartir no está disponible en este dispositivo.');
   const file=new File(Paths.cache,'granea-preset-'+uid()+'.json');
   file.create();
   await file.write(portableRecipe(recipe));
   // Share targets may read the file after the sheet closes. clearStaleCache removes it a day later.
   await Sharing.shareAsync(file.uri,{mimeType:'application/json',UTI:'public.json'});
  }catch(error){report(error);}
 }
 const own=draft&&recipes.some(recipe=>recipe.id===draft.id);
 return <View style={{flex:1,paddingHorizontal:16,gap:8}}>
  <Segments items={tabs.map(item=>t(item))} value={t(tab)} onChange={label=>changes(tabs.find(item=>t(item)===label)??tabs[0])}/>
  {categories.length>1&&<Chips items={categories} value={category} onChange={setCategory}/>}
  <Button secondary icon={Download} disabled={busy} onPress={()=>void importRecipe()}>{t('Importar preset')}</Button>
  <FlatList data={items} keyExtractor={item=>item.id} contentContainerStyle={{gap:8,paddingBottom:12}}
   ListEmptyComponent={<Txt color={C.muted}>{t('No hay presets en esta colección.')}</Txt>}
   renderItem={({item,index})=><Pressable onPress={()=>onApply(item)} onLongPress={()=>setDraft(item)}
    style={{flexDirection:'row',backgroundColor:C.surface,borderRadius:11,padding:7,gap:13,alignItems:'center'}}>
    <Image source={item.image?{uri:item.image}:thumbnails[index%thumbnails.length]} style={{width:64,height:64,borderRadius:7}}/>
    <View style={{flex:1,gap:4}}><Txt weight="600">{item.name}</Txt><Txt size={12} color={C.muted}>{item.category??t(item.description)}</Txt></View>
    {item.favorite&&<Heart color={C.sand} size={15} fill={C.sand}/>}
    <IconButton icon={Ellipsis} label={t('Opciones del preset')} onPress={()=>setDraft(item)}/>
   </Pressable>}/>
  <Sheet visible={!!draft} title={t('Opciones del preset')} onClose={()=>setDraft(undefined)}>
   {draft&&<View style={{gap:8}}>
    {own&&<>
     <TextInput accessibilityLabel={t('Nombre del preset')} value={draft.name} maxLength={80} onChangeText={name=>setDraft({...draft,name})} style={s.textInput}/>
     <TextInput accessibilityLabel={t('Categoría')} placeholder={t('Categoría')} placeholderTextColor={C.muted}
      value={draft.category??''} maxLength={40} onChangeText={category=>setDraft({...draft,category})} style={s.textInput}/>
     <Button secondary onPress={()=>setDraft({...draft,favorite:!draft.favorite})}>{t(draft.favorite?'Quitar de favoritos':'Añadir a favoritos')}</Button>
    </>}
    <Control name={t('Intensidad')} value={draft.strength??100} min={0} max={100} onChange={strength=>setDraft({...draft,strength})}/>
    <Button onPress={()=>{onApply(draft);setDraft(undefined);}}>{t('Aplicar a fotos')}</Button>
    {own&&<Button disabled={!draft.name.trim()} secondary onPress={()=>{onChange(recipes.map(recipe=>recipe.id===draft.id?{...draft,name:draft.name.trim(),category:draft.category?.trim()||undefined}:recipe));setCategory('Todos');setDraft(undefined);}}>{t('Guardar cambios')}</Button>}
    <Button secondary onPress={()=>{onChange([{...draft,id:uid(),name:t('{name} copia',{name:draft.name})},...recipes]);changes('Mis presets');setDraft(undefined);}}>{t('Duplicar preset')}</Button>
    <Button secondary icon={Upload} onPress={()=>void shareRecipe(draft)}>{t('Exportar preset JSON')}</Button>
    {own&&<Button secondary onPress={()=>Alert.alert(t('¿Eliminar preset?'),draft.name,[{text:t('Cancelar')},{text:t('Eliminar'),style:'destructive',onPress:()=>{onChange(recipes.filter(recipe=>recipe.id!==draft.id));setDraft(undefined);setCategory('Todos');}}])}>{t('Eliminar preset')}</Button>}
   </View>}
  </Sheet>
 </View>;
}
