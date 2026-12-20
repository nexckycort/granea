import {validateStamp} from './photoStamp';
import {validateComposition} from './composition';
import {validateLayers} from './layers';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Asset} from 'expo-asset';
import {Directory,File,Paths} from 'expo-file-system';
import {ImageManipulator,SaveFormat} from 'expo-image-manipulator';
import {Image} from 'react-native';
import {Album,Edit,Photo,Recipe,Settings,defaults,freshEdit,uid} from './model';
import { type Translate } from './localization/copy';
export type Library={photos:Photo[];albums:Album[];recipes:Recipe[];settings:Settings;onboarded:boolean};
const key='granea.library.1';
export const blank:Library={photos:[],albums:[],recipes:[],settings:defaults,onboarded:false};
export async function load():Promise<Library>{
 const raw=await AsyncStorage.getItem(key);
 if(!raw)return blank;
 const data:Partial<Library>=JSON.parse(raw);
 const restore=(edit:Edit):Edit=>({
  ...edit,
  layers:edit.layers===undefined?undefined:validateLayers(edit.layers),
  composition:validateComposition(edit.composition),
  stamp:validateStamp(edit.stamp),
 });
 return {...blank,...data,photos:data.photos?.map(photo=>({...photo,edit:restore(photo.edit),history:photo.history.map(step=>({...step,edit:restore(step.edit)}))}))??[],recipes:data.recipes?.map(recipe=>({...recipe,edit:restore(recipe.edit)}))??[],settings:{...defaults,...data.settings}};
}
export async function store(value:Library){await AsyncStorage.setItem(key,JSON.stringify(value));}
export type ImportItem={uri:string;name?:string;width?:number;height?:number};
const getSize=(uri:string)=>new Promise<{width:number;height:number}>((resolve,reject)=>Image.getSize(uri,(width,height)=>resolve({width,height}),reject));
const root=()=>{const dir=new Directory(Paths.document,'granea-photos');dir.create({idempotent:true,intermediates:true});return dir;};
export async function importOne(item:ImportItem,t:Translate,parentId?:string):Promise<Photo>{
 const id=uid();const d=parentId?new Directory(root(),parentId+"-sources"):root();
 if(parentId)d.create({idempotent:true});
 const ext=(item.name??item.uri).split('?')[0].match(/\.(jpe?g|png|webp|heic|heif)$/i)?.[1]??'jpg';
 let original=new File(d,id+'.'+ext);
 try{new File(item.uri).copy(original);}
 catch{
  const normalized=await ImageManipulator.manipulate(item.uri).renderAsync();
  const saved=await normalized.saveAsync({format:SaveFormat.JPEG,compress:1});
  original=new File(d,id+'.jpg');
  new File(saved.uri).copy(original);
 }
 const dim=item.width&&item.height?{width:item.width,height:item.height}:await getSize(original.uri);
 const makePreview=async(srcUri:string)=>{
  const context=ImageManipulator.manipulate(srcUri);
  if(Math.max(dim.width,dim.height)>1280)context.resize(dim.width>=dim.height?{width:1280}:{height:1280});
  const rendered=await context.renderAsync();
  const saved=await rendered.saveAsync({format:SaveFormat.JPEG,compress:.86});
  const preview=new File(d,id+'-preview.jpg');new File(saved.uri).copy(preview);
  return preview;
 };
 let preview;
 try{preview=await makePreview(original.uri);}
 catch{
  // Some copies (e.g. bundled assets) can fail bitmap decoding; re-encode from the source instead.
  const converted=await ImageManipulator.manipulate(item.uri).renderAsync();
  const local=await converted.saveAsync({format:SaveFormat.JPEG,compress:1});
  const jpg=new File(d,id+'-normalized.jpg');new File(local.uri).copy(jpg);
  try{original.delete();}catch{}
  original=jpg;
  preview=await makePreview(original.uri);
 }
 // Normalizing non-JPEG/PNG/WebP sources avoids unsupported HEIC decoding in Skia.
 if(!/^(jpe?g|png|webp)$/i.test(ext)){
  const converted=await ImageManipulator.manipulate(original.uri).renderAsync();
  const local=await converted.saveAsync({format:SaveFormat.JPEG,compress:1});
  const jpg=new File(d,id+'-normalized.jpg');new File(local.uri).copy(jpg);
  original.delete();original=jpg;
 }
 const edit=freshEdit();return {id,uri:original.uri,preview:preview.uri,name:item.name??t('Foto')+' '+id,width:dim.width,height:dim.height,created:Date.now(),favorite:false,edit,history:[{name:'Original',edit,time:Date.now()}]};
}
export const demoAssets=[
 {asset:require('../assets/portrait.jpg'),name:'Retrato'},
 {asset:require('../assets/coast.jpg'),name:'Costa'},
 {asset:require('../assets/mountain.jpg'),name:'Montaña'},
 {asset:require('../assets/city.jpg'),name:'Ciudad'},
 {asset:require('../assets/flowers.jpg'),name:'Flores'},
 {asset:require('../assets/waves.jpg'),name:'Olas'},
 {asset:require('../assets/sunset.jpg'),name:'Atardecer'},
 {asset:require('../assets/person.jpg'),name:'Mar'},
 {asset:require('../assets/hills.jpg'),name:'Colinas'},
 {asset:require('../assets/shadow.jpg'),name:'Luz'}
];
export async function demoItems(t:Translate){return Promise.all(demoAssets.map(async a=>{const asset=Asset.fromModule(a.asset);await asset.downloadAsync();return {uri:asset.localUri??asset.uri,name:t(a.name)+'.jpg',width:asset.width??undefined,height:asset.height??undefined};}));}
export function deletePhoto(p:Photo){
 try{const sources=new Directory(root(),p.id+"-sources");if(sources.exists)sources.delete();}catch{}
 for(const uri of [p.uri,p.preview]){try{const f=new File(uri);if(f.exists)f.delete();}catch{}}}
