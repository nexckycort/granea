import {images} from '../lib/images';
import React,{lazy,Suspense,useState} from 'react';
import { ActivityIndicator, FlatList, Image, TextInput, View } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import {haptic} from '../components/ui/haptics';
import {Press} from '../components/ui/press';
import {Bookmark,Download,Ellipsis,Heart,QrCode,ScanQrCode,Upload} from 'lucide-react-native';
import {usePresetImport} from './use-preset-import';
import * as Sharing from 'expo-sharing';
import {File,Paths} from 'expo-file-system';
import {builtInRecipes,uid,type Recipe} from '../editor/model';
import {recipeAuthor} from './preset-qr';
import {portableRecipe} from './recipe-file';
import {C} from '../theme/theme';
import {Button,Chips,Control,IconButton,Segments,Sheet,Title,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';

const PresetQrShare=lazy(()=>import('./preset-qr-share').then(module=>({default:module.PresetQrShare})));
const PresetQrImport=lazy(()=>import('./preset-qr-import').then(module=>({default:module.PresetQrImport})));

const tabs=['Mis presets','Favoritos','Descubrir'];
const thumbnails=[images.coast,images.waves,images.city,images.mountain];

export function RecipeLibrary({recipes,onChange,onApply}:{recipes:Recipe[];onChange:(recipes:Recipe[])=>void;onApply:(recipe:Recipe)=>void}){
 const t=useTranslation();
 const [tab,setTab]=useState(recipes.length?'Mis presets':'Descubrir');
 const [category,setCategory]=useState('Todos');
 const [sheet,show]=useState<{kind:'closed'|'scan'}|{kind:'edit'|'share';recipe:Recipe}>({kind:'closed'});
 const draft='recipe' in sheet?sheet.recipe:undefined;
 const sharing=sheet.kind==='share',scanning=sheet.kind==='scan';
 const setDraft=(recipe?:Recipe)=>show(recipe?{kind:'edit',recipe}:{kind:'closed'});
 const setScanning=(scan:boolean)=>show({kind:scan?'scan':'closed'});
 const [author,setAuthor]=useState('');
 const [signature,setSignature]=useState('');
 const displayed=tab==='Descubrir'?builtInRecipes:tab==='Favoritos'?recipes.filter(recipe=>recipe.favorite):recipes;
 const categories=['Todos',...new Set(displayed.flatMap(recipe=>recipe.category?[recipe.category]:[]))];
 const items=displayed.filter(recipe=>category==='Todos'||recipe.category===category);
 const changes=(value:string)=>{setTab(value);setCategory('Todos');};
 const {busy,importRecipe}=usePresetImport(recipes,onChange,()=>changes('Mis presets'));
 const report=(error:unknown)=>showDialog(t('Archivo de preset'),t(error instanceof Error?error.message:String(error)));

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
 const close=()=>{show({kind:'closed'});};
 function shareQr(recipe:Recipe){setAuthor(recipeAuthor(recipe)||signature);show({kind:'share',recipe});}
 function sign(recipe:Recipe,value:string){
  setAuthor(value);
  // Editing the credit of someone else's preset must not become the default for the next one.
  if(!recipeAuthor(recipe))setSignature(value);
 }
 function credit(recipe:Recipe){
  const name=recipeAuthor(recipe);
  if(!name)return recipe.category??t(recipe.description);
  return [recipe.category,t('Por {author}',{author:name})].filter(Boolean).join(' · ');
 }
 const loading=<ActivityIndicator color={C.sand}/>;
 const own=draft&&recipes.some(recipe=>recipe.id===draft.id);
 return <View style={{flex:1,paddingHorizontal:16,gap:8}}>
  <Segments items={tabs.map(item=>t(item))} value={t(tab)} onChange={label=>changes(tabs.find(item=>t(item)===label)??tabs[0])}/>
  {categories.length>1&&<Chips items={categories} value={category} onChange={setCategory}/>}
  <View style={{flexDirection:'row',gap:8}}>
   <Button secondary icon={Download} style={{flex:1}} disabled={busy} onPress={()=>void importRecipe()}>{t('Importar preset')}</Button>
   <Button secondary icon={ScanQrCode} style={{flex:1}} onPress={()=>setScanning(true)}>{t('Escanear QR')}</Button>
  </View>
  <FlatList data={items} keyExtractor={item=>item.id} contentContainerStyle={{gap:8,paddingBottom:12}}
   ListEmptyComponent={<View style={{alignItems:'center',gap:12,paddingVertical:48,paddingHorizontal:24}}>
    {tab==='Favoritos'?<Heart color={C.faint} size={46} strokeWidth={1.2}/>:<Bookmark color={C.faint} size={46} strokeWidth={1.2}/>}
    <Title size={28}>{t('No hay presets en esta colección.')}</Title>
    <Txt color={C.muted} style={{textAlign:'center',lineHeight:22}}>{t(tab==='Favoritos'?'Marca un preset como favorito desde sus opciones.':'Guarda una edición como preset desde ⋯ en el editor.')}</Txt>
   </View>}
   renderItem={({item,index})=><Press accessibilityRole="button" accessibilityLabel={item.name} onPress={()=>onApply(item)} onLongPress={()=>{haptic('hold');setDraft(item);}}
    style={{flexDirection:'row',backgroundColor:C.surface,borderRadius:11,padding:7,gap:13,alignItems:'center'}}>
    <Image source={item.image?{uri:item.image}:thumbnails[index%thumbnails.length]} style={{width:64,height:64,borderRadius:7}}/>
    <View style={{flex:1,gap:4}}><Txt weight="600">{item.name}</Txt><Txt size={12} color={C.muted} lines={1}>{credit(item)}</Txt></View>
    {item.favorite&&<Heart color={C.sand} size={15} fill={C.sand}/>}
    <IconButton icon={Ellipsis} label={t('Opciones del preset')} onPress={()=>setDraft(item)}/>
   </Press>}/>
  <Sheet visible={!!draft} title={t(sharing?'Compartir con QR':'Opciones del preset')} onClose={close}>
   {draft&&sharing&&<Suspense fallback={loading}><PresetQrShare recipe={draft} author={author} onAuthor={value=>sign(draft,value)}/></Suspense>}
   {draft&&!sharing&&<View style={{gap:8}}>
    {own&&<>
     <TextInput cursorColor={C.amber} selectionColor={C.amber} accessibilityLabel={t('Nombre del preset')} value={draft.name} maxLength={80} onChangeText={name=>setDraft({...draft,name})} style={s.textInput}/>
     <TextInput cursorColor={C.amber} selectionColor={C.amber} accessibilityLabel={t('Categoría')} placeholder={t('Categoría')} placeholderTextColor={C.muted}
      value={draft.category??''} maxLength={40} onChangeText={category=>setDraft({...draft,category})} style={s.textInput}/>
     <Button secondary onPress={()=>setDraft({...draft,favorite:!draft.favorite})}>{t(draft.favorite?'Quitar de favoritos':'Añadir a favoritos')}</Button>
    </>}
    <Control name={t('Intensidad')} value={draft.strength??100} min={0} max={100} resetValue={100} onChange={strength=>setDraft({...draft,strength})}/>
    <Button onPress={()=>{onApply(draft);setDraft(undefined);}}>{t('Aplicar a fotos')}</Button>
    {own&&<Button disabled={!draft.name.trim()} secondary onPress={()=>{onChange(recipes.map(recipe=>recipe.id===draft.id?{...draft,name:draft.name.trim(),category:draft.category?.trim()||undefined}:recipe));setCategory('Todos');setDraft(undefined);}}>{t('Guardar cambios')}</Button>}
    <Button secondary onPress={()=>{onChange([{...draft,id:uid(),name:t('{name} copia',{name:draft.name})},...recipes]);changes('Mis presets');setDraft(undefined);}}>{t('Duplicar preset')}</Button>
    <Button secondary icon={QrCode} disabled={!draft.name.trim()} onPress={()=>shareQr(draft)}>{t('Compartir con QR')}</Button>
    <Button secondary icon={Upload} onPress={()=>void shareRecipe(draft)}>{t('Exportar preset JSON')}</Button>
    {own&&<Button secondary onPress={()=>showDialog(t('¿Eliminar preset?'),draft.name,[{text:t('Cancelar'),style:'cancel'},{text:t('Eliminar'),style:'destructive',onPress:()=>{onChange(recipes.filter(recipe=>recipe.id!==draft.id));setDraft(undefined);setCategory('Todos');}}])}>{t('Eliminar preset')}</Button>}
   </View>}
  </Sheet>
  <Sheet visible={scanning} title={t('Escanear QR')} onClose={()=>setScanning(false)}>
   {scanning&&<Suspense fallback={loading}><PresetQrImport onImport={recipe=>{onChange([recipe,...recipes]);changes('Mis presets');setScanning(false);}}/></Suspense>}
  </Sheet>
 </View>;
}
