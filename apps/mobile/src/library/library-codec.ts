import {optics} from '../camera/film';
import {decodeViewfinderLook} from '../camera/shot-layers';
import {isCaptureFormat,cameras,type CameraLook} from '../camera/analog-camera';
import {decodeEdit} from '../editor/edit-codec';
import {editLosses} from './edit-losses';
import {createListText} from './list-text';
import {storedCaptureDate} from './capture-date';
import {decodeStoredFace} from '../makeup/face';
import {shareableEdit} from '../makeup/person-edit';
import {defaults,freshEdit,type Album,type Edit,type Photo,type Recipe,type Settings,type Step} from '../editor/model';
import {rasterOf} from '../masks/mask-model';
import {decodeDepth,depthOf,mapDepth} from '../lens/depth';
import {bounded,finite,isObject,oneOf,text} from '../lib/validate';

export type Library={photos:Photo[];albums:Album[];recipes:Recipe[];settings:Settings;onboarded:boolean};
export const blank:Library={photos:[],albums:[],recipes:[],settings:defaults,onboarded:false};
export const libraryVersion=16;
export const maxHistory=80;
/** Every photo file lives below this folder of the app's document directory. */
export const photoFolder='granea-photos';

const lutPrefix='@lut:';
const formats:Settings['format'][]=['JPEG','PNG','HEIF'];
const sizes:Settings['size'][]=['Original','4K','Alta','Media','1080 px'];

/**
 * iOS can move the app container when the app is updated or restored, so stored paths are relative
 * to the document directory. Legacy absolute paths are rebased onto the current directory.
 */
export function storedPath(uri:string){
 const index=uri.indexOf('/'+photoFolder+'/');
 return index<0?uri:uri.slice(index+1);
}
export function resolvePath(path:string,documentRoot:string){
 const relative=storedPath(path);
 if(!relative.startsWith(photoFolder+'/'))return path;
 return documentRoot.replace(/\/?$/,'/')+relative;
}

export class NewerLibraryError extends Error{}

/** Short content fingerprint, used to store each LUT and each preserved file once. */
export function contentKey(value:string){
 let a=2166136261,b=5381;
 for(let index=0;index<value.length;index++){
  const code=value.charCodeAt(index);
  a=Math.imul(a^code,16777619);
  b=Math.imul(b,33)^code;
 }
 return (a>>>0).toString(36)+(b>>>0).toString(36)+value.length.toString(36);
}

/**
 * Applies `path` to every file an edit names and `lut` to every 3D table, which also receives the object that
 * holds the table. Collages and backups use it too, so a new kind of file is added here once.
 */
export function mapEdit(edit:Edit,path:(uri:string)=>string,lut:(data:string,owner:object)=>string):Edit{
 const layers=edit.layers?.map(layer=>layer.lut?{...layer,lut:{...layer.lut,data:lut(layer.lut.data,layer.lut)}}:layer);
 const source=edit.composition?.source;
 const masks=edit.masks?.map(mask=>'raster' in mask.area?{...mask,area:{...mask.area,raster:path(mask.area.raster)}}:mask);
 return {
  ...edit,
  ...(layers?{layers}:{}),
  ...(masks?{masks}:{}),
  ...(edit.composition&&source?{composition:{...edit.composition,source:{...source,uri:path(source.uri),preview:path(source.preview)}}}:{}),
 };
}

/** Whether `mapEdit` would change anything. Most edits name no file and no table, and are saved as they are. */
function namesFiles(edit:Edit){
 return Boolean(edit.composition?.source)||edit.layers?.some(layer=>layer.lut)===true||edit.masks?.some(mask=>'raster' in mask.area)===true;
}

/**
 * Fingerprints of the tables already saved once, by the object that holds each one. Every save would otherwise
 * read each table again from end to end. The entry goes away with its table and is ignored if the data changed.
 */
const lutKeys=new WeakMap<object,{data:string;key:string;hash:typeof contentKey}>();

/** Converts photos and recipes, in the order they are written, for one save. */
function libraryWriter(hash:typeof contentKey){
 const luts:Record<string,string>={};
 const references=new Map<string,string>();
 let tables=0;
 const lut=(data:string,owner:object)=>{
  const existing=references.get(data);
  if(existing!==undefined)return existing;
  const known=lutKeys.get(owner);
  const reusable=known?.data===data&&known.hash===hash;
  let key=reusable?known.key:hash(data);
  if(!reusable)lutKeys.set(owner,{data,key,hash});
  while(luts[key]!==undefined&&luts[key]!==data)key+='_';
  luts[key]=data;
  const reference=lutPrefix+key;
  references.set(data,reference);
  return reference;
 };
 // The last step of a history is usually the edit of its photo, so each object is converted once.
 const converted=new Map<Edit,Edit>();
 const edit=(value:Edit)=>{
  if(!namesFiles(value))return value;
  if(value.layers?.some(layer=>layer.lut))tables++;
  let stored=converted.get(value);
  if(!stored)converted.set(value,stored=mapEdit(value,storedPath,lut));
  return stored;
 };
 const steps=(history:Step[])=>{
  let stored:Step[]|undefined;
  for(let index=0;index<history.length;index++){
   const step=history[index]!,value=edit(step.edit);
   if(value===step.edit&&!stored)continue;
   stored??=history.slice(0,index);
   stored.push(value===step.edit?step:{...step,edit:value});
  }
  return stored??history;
 };
 return {
  luts,
  /** How many edits with a 3D table have been converted so far. */
  tables:()=>tables,
  photo:(photo:Photo)=>({
   ...photo,uri:storedPath(photo.uri),preview:storedPath(photo.preview),...(photo.thumb?{thumb:storedPath(photo.thumb)}:{}),edit:edit(photo.edit),
   depth:photo.depth&&mapDepth(photo.depth,storedPath),
   history:steps(photo.history),
  }),
  recipe:(recipe:Recipe)=>({
   ...recipe,edit:edit(recipe.edit),...(recipe.image?{image:storedPath(recipe.image)}:{}),
  }),
 };
}

/**
 * The library as it is written: relative paths, and each 3D LUT stored once, however many edits use it. Edits
 * and history that name no file are the objects of `library` themselves, so nothing here may be modified.
 */
export function storedLibrary(library:Library,hash=contentKey){
 const writer=libraryWriter(hash);
 const photos=library.photos.map(writer.photo),recipes=library.recipes.map(writer.recipe);
 return {version:libraryVersion,...library,photos,recipes,luts:writer.luts};
}

/**
 * Serializes the library as `storedLibrary` describes it, and keeps the text of its photos for the next save. A photo
 * and its edits must never be modified in place, or the change would not be saved. Photos with a 3D table are
 * written every time, because the name of a table depends on the rest of the library.
 */
export function createLibraryEncoder(limit?:number){
 const listText=createListText<Photo>(limit);
 return (library:Library)=>{
  const writer=libraryWriter(contentKey);
  const photos=listText(library.photos,photo=>{
   const before=writer.tables(),value=writer.photo(photo);
   return {value,reusable:writer.tables()===before};
  });
  const recipes=library.recipes.map(writer.recipe);
  const pieces:string[]=[];
  for(const [key,value] of Object.entries({version:libraryVersion,...library,recipes,luts:writer.luts})){
   if(value===undefined)continue;
   const [first,...rest]=key==='photos'?photos:[JSON.stringify(value)];
   pieces.push((pieces.length?'':'{')+JSON.stringify(key)+':'+first);
   for(const piece of rest)pieces.push(piece);
  }
  // A single join, because every copy of the text of a large library takes time.
  pieces.push(pieces.pop()!+'}');
  return pieces.join(',');
 };
}
export const encodeLibrary=createLibraryEncoder();

function inlineLuts(value:unknown,luts:Record<string,unknown>){
 if(!isObject(value)||!Array.isArray(value.layers))return value;
 return {...value,layers:value.layers.map((layer:unknown)=>{
  if(!isObject(layer)||!isObject(layer.lut)||typeof layer.lut.data!=='string'||!layer.lut.data.startsWith(lutPrefix))return layer;
  return {...layer,lut:{...layer.lut,data:luts[layer.lut.data.slice(lutPrefix.length)]}};
 })};
}

function cameraLook(value:unknown):CameraLook|undefined{
 if(!isObject(value))return;
 const profile=cameras.find(camera=>camera.id===value.profile)?.id;
 if(!profile)return;
 return {profile,...optics(value),...decodeViewfinderLook(value),...(isCaptureFormat(value.crop)?{crop:value.crop}:{}),...(value.signature===true?{signature:true}:{}),seed:bounded(value.seed,0,2**32,0),exposure:bounded(value.exposure,-100,100,0),temperature:bounded(value.temperature,-100,100,0)};
}

/** Names and size of the bundled photos, in both languages. Versions before 11 stored them like any other photo. */
const sampleNames=new Set(['Retrato','Costa','Montaña','Ciudad','Flores','Olas','Atardecer','Mar','Colinas','Luz',
 'Portrait','Coast','Mountain','City','Flowers','Waves','Sunset','Sea','Hills','Light'].map(name=>name+'.jpg'));
function legacySample({name,width,height}:Record<string,unknown>){
 return typeof name==='string'&&sampleNames.has(name)&&width===1080&&height===1350;
}

/** `current` tells that the text already has the format this build writes. */
export type DecodedLibrary={library:Library;dropped:number;current:boolean};

/** Validates every persisted record. Invalid records are dropped one by one instead of failing the whole library. */
export function decodeLibrary(raw:string,documentRoot:string):DecodedLibrary{
 const data:unknown=JSON.parse(raw);
 if(!isObject(data))throw new Error('El archivo de la biblioteca está dañado.');
 if(finite(data.version)&&data.version>libraryVersion)throw new NewerLibraryError('The library was written by a newer version of Granea.');
 const {version}=data;
 const marksSamples=finite(version)&&version>=14;
 if(!Array.isArray(data.photos)||(version!==undefined&&(!finite(version)||!Number.isInteger(version)||version<1)))throw new Error('El archivo de la biblioteca está dañado.');
 const luts=isObject(data.luts)?data.luts:{};
 let dropped=0;
 const path=(uri:string)=>resolvePath(uri,documentRoot);
 const edit=(value:unknown)=>{
  const decoded=decodeEdit(inlineLuts(value,luts));
  if(decoded)dropped+=editLosses(value,decoded);
  return decoded&&namesFiles(decoded)?mapEdit(decoded,path,data=>data):decoded;
 };
 const list=<T,>(value:unknown,decode:(item:unknown)=>T|undefined)=>{
  if(!Array.isArray(value)){
   if(value!==undefined&&version===libraryVersion)dropped++;
   return [];
  }
  const output:T[]=[];
  for(const item of value){
   const decoded=decode(item);
   if(decoded)output.push(decoded);else dropped++;
  }
  return output;
 };
 const ids=new Set<string>();
 const photos=list(data.photos,(value):Photo|undefined=>{
  if(!isObject(value)||typeof value.id!=='string'||!value.id||ids.has(value.id)||
   typeof value.uri!=='string'||!value.uri||typeof value.preview!=='string'||!value.preview||
   !finite(value.width)||value.width<=0||!finite(value.height)||value.height<=0)return;
  // A damaged edit must not cost the user the photo itself.
  const saved=edit(value.edit);
  if(!saved&&value.edit!==undefined)dropped++;
  ids.add(value.id);
  const steps:unknown[]=Array.isArray(value.history)?value.history:[];
  const decoded=steps.map((step):Step|undefined=>{
   const stepEdit=isObject(step)?edit(step.edit):undefined;
   return isObject(step)&&stepEdit?{name:text(step.name,120,'Edición'),edit:stepEdit,time:bounded(step.time,0,Number.MAX_SAFE_INTEGER,0)}:undefined;
  });
  const history=decoded.filter(step=>step!==undefined);
  dropped+=steps.length-history.length;
  if(value.history!==undefined&&!Array.isArray(value.history))dropped++;
  const current=saved??history.at(-1)?.edit??freshEdit();
  // Undo needs both ends of the history, so a damaged one gets back whichever end it lost.
  if(!decoded[0])history.unshift({name:'Original',edit:freshEdit(),time:0});
  const last=history.at(-1)!;
  if(!decoded.at(-1)&&JSON.stringify(last.edit)!==JSON.stringify(current))history.push({name:'Edición',edit:current,time:last.time});
  const look=cameraLook(value.cameraLook);
  const face=decodeStoredFace(value.face);
  const takenAt=storedCaptureDate(value.takenAt);
  const uri=path(value.uri),measured=decodeDepth(value.depth);
  // Only a map of these pixels is kept. A lost one is measured again.
  const depth=depthOf({uri,depth:measured&&mapDepth(measured,path)});
  return {
   id:value.id,uri,preview:path(value.preview),name:text(value.name,200,'Foto'),
   width:value.width,height:value.height,created:bounded(value.created,0,Number.MAX_SAFE_INTEGER,0),
   favorite:value.favorite===true,edit:current,
   history:[history[0]!,...history.slice(1).slice(-(maxHistory-1))],
   ...((marksSamples?value.sample===true:legacySample(value))?{sample:true as const}:{}),
   ...(typeof value.thumb==='string'&&value.thumb?{thumb:path(value.thumb)}:{}),
   ...(typeof value.albumId==='string'?{albumId:value.albumId}:{}),
   ...(look?{cameraLook:look}:{}),
   ...(face!==undefined?{face}:{}),
   ...(takenAt!==undefined?{takenAt}:{}),
   ...(depth?{depth}:{}),
  };
 });
 const albumIds=new Set<string>();
 const albums=list(data.albums,(value):Album|undefined=>{
  if(!isObject(value)||typeof value.id!=='string'||!value.id||albumIds.has(value.id)||typeof value.name!=='string')return;
  albumIds.add(value.id);
  return {id:value.id,name:value.name.slice(0,120)};
 });
 const recipeIds=new Set<string>();
 const recipes=list(data.recipes,(value):Recipe|undefined=>{
  if(!isObject(value)||typeof value.id!=='string'||!value.id||recipeIds.has(value.id)||typeof value.name!=='string')return;
  const recipeEdit=edit(value.edit);
  if(!recipeEdit)return;
  recipeIds.add(value.id);
  return {
   id:value.id,name:value.name.slice(0,80),description:text(value.description,160),edit:shareableEdit(recipeEdit),
   ...(typeof value.image==='string'&&value.image?{image:path(value.image)}:{}),
   ...(typeof value.category==='string'?{category:value.category.slice(0,40)}:{}),
   ...(value.favorite===true?{favorite:true}:{}),
   ...(finite(value.strength)?{strength:bounded(value.strength,0,100,100)}:{}),
  };
 });
 const settings=isObject(data.settings)?data.settings:{};
 return {dropped,current:version===libraryVersion,library:{
  photos:photos.map(photo=>photo.albumId&&!albumIds.has(photo.albumId)?{...photo,albumId:undefined}:photo),
  albums,recipes,onboarded:data.onboarded===true||photos.length>0,
  settings:{
   ...(typeof settings.signature==='boolean'?{signature:settings.signature}:{}),
   ...(settings.keepHdr===true?{keepHdr:true}:{}),
   format:oneOf(formats,settings.format,defaults.format),
   quality:Math.round(bounded(settings.quality,1,100,defaults.quality)),
   size:oneOf(sizes,settings.size,defaults.size),
   info:typeof settings.info==='boolean'?settings.info:defaults.info,
   haptics:typeof settings.haptics==='boolean'?settings.haptics:defaults.haptics,
  },
 }};
}

/** Files referenced by the library, relative to the document directory, for orphan cleanup. */
export function referencedFiles(library:Library){
 const files=new Set<string>();
 const add=(uri:string|undefined)=>{if(uri)files.add(storedPath(uri));};
 const edit=(value:Edit)=>{add(value.composition?.source.uri);add(value.composition?.source.preview);for(const {area} of value.masks??[])add(rasterOf(area));};
 for(const photo of library.photos){
  add(photo.uri);add(photo.preview);add(photo.thumb);add(depthOf(photo)?.map);edit(photo.edit);
  for(const step of photo.history)edit(step.edit);
 }
 for(const recipe of library.recipes){add(recipe.image);edit(recipe.edit);}
 return files;
}

const hour=60*60*1000;
/** The name also counts, because it starts with the time from `uid` and a copy on iOS keeps the date of its source. */
function recent({path,lastModified}:StoredFile,now:number){
 return (lastModified??now)>now-hour||Math.abs(now-parseInt(path.slice(path.lastIndexOf('/')+1).slice(0,8),36))<hour;
}

export type StoredFile={path:string;readonly lastModified:number|null};
/**
 * Picks photo files that the saved library no longer references. Recent files may belong to an import
 * in progress. Nothing is picked when the library is empty or when most files are not referenced, because
 * that points to a library that lost records rather than to deleted photos. Reading `lastModified` can be
 * a native call, so it is read only for the files that may go.
 */
export function orphanFiles(library:Library,files:StoredFile[],now:number){
 if(library.photos.length===0)return [];
 const referenced=referencedFiles(library);
 const unused=files.filter(file=>!referenced.has(storedPath(file.path)));
 return unused.length>files.length/2?[]:unused.filter(file=>!recent(file,now));
}
