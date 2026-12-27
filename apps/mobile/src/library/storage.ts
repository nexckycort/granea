import {removeUnusedNegatives} from '../raw/raw-files';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {assetFile} from '../lib/asset-file';
import {Directory,File,Paths} from 'expo-file-system';
import {ImageManipulator,SaveFormat} from 'expo-image-manipulator';
import {Image} from 'react-native';
import {photoFiles} from './library-session';
import {readCaptureDate} from './photo-dates';
import {NewerLibraryError,blank,contentKey,decodeLibrary,encodeLibrary,orphanFiles,photoFolder,type DecodedLibrary,type Library} from './library-codec';
import {images} from '../lib/images';
import {freshEdit,uid,type Photo} from '../editor/model';
import {decodeCameraPreferences,defaultCameraPreferences,type CameraPreferences} from '../camera/analog-camera';
import {decodeReview,type ReviewState} from '../review/review-policy';
import {type Translate} from '../i18n/copy';
import {decodeLanguageChoice,languageChoice,type LanguageChoice} from '../i18n/language-choice';
import {isObject} from '../lib/validate';

export {blank,type Library} from './library-codec';

/** Library metadata before version 2 lived in one AsyncStorage row, which Android caps at about 2 MB. */
const legacyKey='granea.library.1';
/** Imports above this size risk running out of memory while decoding the preview on low-end phones. */
export const maxImportPixels=150_000_000;

const libraryDirectory=()=>{const dir=new Directory(Paths.document,'granea-library');dir.create({idempotent:true,intermediates:true});return dir;};
const libraryFile=(name:'library'|'backup'|'next',dir=libraryDirectory())=>new File(dir,name+'.json');
const documentRoot=()=>Paths.document.uri;
const root=()=>{const dir=new Directory(Paths.document,photoFolder);dir.create({idempotent:true,intermediates:true});return dir;};

export class LibraryLoadError extends Error{}
export type LoadResult={library:Library;dropped:number;recovered:boolean;firstRun?:boolean};

const preservedName=/^(corrupt|dropped)-.*\.json$/;
/**
 * Keeps an untouched copy of saved data that could not be fully decoded. Each content is written once,
 * and while any copy exists the orphan sweep is paused so the photos it references are kept. Throws when
 * the copy cannot be confirmed, which leaves the library read-only instead of losing the damaged records.
 */
function preserve(raw:string,reason:'corrupt'|'dropped'){
 const file=new File(libraryDirectory(),reason+'-'+contentKey(raw)+'.json');
 if(!file.exists)file.writeSync(raw);
 if(file.textSync()!==raw)throw new LibraryLoadError('No se pudo conservar la biblioteca');
}
const preservedFiles=()=>{
 const dir=libraryDirectory();
 return dir.exists?dir.list().filter(entry=>entry instanceof File&&preservedName.test(entry.name)):[];
};
export const hasPreservedData=()=>preservedFiles().length>0;
/** Deletes the recovery copies once the user has checked the library, which lets the orphan sweep run again. */
export function clearPreservedData(){for(const file of preservedFiles())file.delete();}

/** Returns undefined when the file is missing and null when its content cannot be decoded. */
async function readFile(file:File):Promise<DecodedLibrary|null|undefined>{
 if(!file.exists)return;
 let raw:string;
 try{raw=await file.text();}
 catch{throw new LibraryLoadError('No se pudo leer la biblioteca');}
 let decoded;
 try{decoded=decodeLibrary(raw,documentRoot());}
 catch(error){
  // A library from a newer build is valid data this build cannot read. Never replace it.
  if(error instanceof NewerLibraryError)throw new LibraryLoadError('No se pudo leer la biblioteca');
  preserve(raw,'corrupt');
  return null;
 }
 if(decoded.dropped)preserve(raw,'dropped');
 return decoded;
}

/**
 * Loads the library from its file, falling back to the previous good copy and then to the legacy
 * AsyncStorage row. Throws LibraryLoadError when saved data exists but none of it can be read, so the
 * caller never overwrites it. Unreadable files stay in place, so every launch reaches the same answer.
 */
export async function load():Promise<LoadResult>{
 const main=await readFile(libraryFile('library'));
 if(main)return {...main,recovered:false};
 const backup=await readFile(libraryFile('backup'));
 if(backup)return {...backup,recovered:true};
 if(main===null||backup===null)throw new LibraryLoadError('No se pudo leer la biblioteca');
 const legacy=await AsyncStorage.getItem(legacyKey);
 if(!legacy)return {library:blank,dropped:0,recovered:false,firstRun:true};
 let decoded;
 try{decoded=decodeLibrary(legacy,documentRoot());}
 catch{
  preserve(legacy,'corrupt');
  throw new LibraryLoadError('No se pudo leer la biblioteca');
 }
 if(decoded.dropped)preserve(legacy,'dropped');
 await store(decoded.library);
 // Records the decoder rejected only exist in the legacy row, so it is kept until nothing was dropped.
 if(!decoded.dropped)await AsyncStorage.removeItem(legacyKey);
 return {...decoded,recovered:false};
}

/** Writes a complete copy before replacing the library, keeping the previous version as a backup. */
export async function store(value:Library,rotate=true){
 const dir=libraryDirectory();
 const next=libraryFile('next',dir);
 await next.write(encodeLibrary(value));
 const current=libraryFile('library',dir);
 if(rotate&&current.exists)current.copySync(libraryFile('backup',dir),{overwrite:true});
 next.moveSync(current,{overwrite:true});
}

/** Fingerprint of the library file on disk. */
export async function savedLibraryKey(){
 const file=libraryFile('library');
 return file.exists?contentKey(await file.text()):'';
}
/** Makes the current file its own backup, so a later recovery never returns to a library whose files are gone. */
export const sealBackup=()=>libraryFile('library').copySync(libraryFile('backup'),{overwrite:true});

/** `takenAt` is the capture date when the caller already knows it. Otherwise it is read from the file. */
export type ImportItem={uri:string;name?:string;width?:number;height?:number;takenAt?:number|null};
const getSize=(uri:string)=>new Promise<{width:number;height:number}>((resolve,reject)=>Image.getSize(uri,(width,height)=>resolve({width,height}),reject));

type Size={width:number;height:number};
/** The library and the renderer divide by these sizes, so a picker or decoder that reports none is rejected. */
function validSize({width,height}:Size):Size{
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0)throw new Error('No se pudo abrir la imagen.');
 if(width*height>maxImportPixels)throw new Error('La foto supera el tamaño máximo admitido (150 MP).');
 return {width,height};
}

/** For photos stored again as JPEG. At 100 the file grows by more than half without a visible gain. */
const originalQuality=.95;

async function renderJpeg(uri:string,destination:File,resize:{width:number}|{height:number}|undefined,compress:number){
 const context=ImageManipulator.manipulate(uri);
 try{
  if(resize)context.resize(resize);
  const rendered=await context.renderAsync();
  try{
   const {width,height}=rendered;
   const saved=await rendered.saveAsync({format:SaveFormat.JPEG,compress});
   await new File(saved.uri).move(destination,{overwrite:true});
   return {file:destination,width,height};
  }finally{rendered.release();}
 }finally{context.release();}
}

/** Library tiles are about a third of the screen wide, so their source only needs a short side of 480 px. */
const thumbSide=480;
function thumbResize(width:number,height:number){
 if(Math.min(width,height)<=thumbSide)return;
 return width<=height?{width:thumbSide}:{height:thumbSide};
}
const previewSide=1280;
function previewResize(width:number,height:number){
 if(Math.max(width,height)<=previewSide)return;
 return width>=height?{width:previewSide}:{height:previewSide};
}

/**
 * Rebuilds the preview and creates the grid thumbnail for photos imported before thumbnails existed.
 * Builds before 2026-12 rendered the preview while the original was still being copied, which left
 * previews of large photos truncated, so the preview is rendered again from the intact original.
 * New names make every view that cached the damaged files load the rebuilt ones.
 */
export async function refreshDerivedFiles(photo:Pick<Photo,'id'|'uri'|'preview'|'width'|'height'>){
 let preview=photo.preview;
 try{preview=(await renderJpeg(photo.uri,new File(root(),photo.id+'-preview-'+uid()+'.jpg'),previewResize(photo.width,photo.height),.86)).file.uri;}
 catch{}
 const thumb=await renderJpeg(preview,new File(root(),photo.id+'-thumb-'+uid()+'.jpg'),thumbResize(photo.width,photo.height),.82);
 return {preview,thumb:thumb.file.uri};
}

export async function importOne(item:ImportItem,t:Translate,parentId?:string):Promise<Photo>{
 const id=uid();const d=parentId?new Directory(root(),parentId+'-sources'):root();
 if(parentId)d.create({idempotent:true});
 const {track,finish}=photoFiles<File>();
 try{
  const ext=(item.name??item.uri).split('?')[0]?.match(/\.(jpe?g|png|webp|heic|heif)$/i)?.[1]?.toLowerCase()??'jpg';
  // Skia cannot decode HEIC on every device, so only formats it supports keep their original bytes.
  let original:File;
  // Checked before any decoding, which a photo above the limit could not survive on a small phone.
  let dim=item.width&&item.height?validSize({width:item.width,height:item.height}):undefined;
  const reencode=async(name:string)=>{
   if(!dim)validSize(await getSize(item.uri));
   const destination=track(new File(d,id+name+'.jpg'));
   const rendered=await renderJpeg(item.uri,destination,undefined,originalQuality);
   // Re-encoding applies the EXIF rotation, so the size the picker reported may be swapped.
   dim=validSize(rendered);
   return rendered.file;
  };
  if(/^(jpe?g|png|webp)$/.test(ext)){
   original=track(new File(d,id+'.'+ext));
   try{await new File(item.uri).copy(original);}
   catch{original=await reencode('');}
  }else original=await reencode('');
  dim??=validSize(await getSize(original.uri));
  let preview:File;
  try{preview=track((await renderJpeg(original.uri,new File(d,id+'-preview.jpg'),previewResize(dim.width,dim.height),.86)).file);}
  catch{
   // Some copies, such as bundled assets, fail bitmap decoding. Re-encode from the source instead.
   const normalized=await reencode('-normalized');
   try{original.delete();}catch{}
   original=normalized;
   preview=track((await renderJpeg(original.uri,new File(d,id+'-preview.jpg'),previewResize(dim.width,dim.height),.86)).file);
  }
  const thumb=parentId?undefined:track((await renderJpeg(preview.uri,new File(d,id+'-thumb.jpg'),thumbResize(dim.width,dim.height),.82)).file);
  // Read from the picked file, because re-encoding drops the metadata. An unreadable file is checked again later.
  const takenAt=item.takenAt===undefined?await readCaptureDate(item.uri).catch(()=>undefined):item.takenAt;
  const edit=freshEdit();
  finish(thumb?[original,preview,thumb]:[original,preview]);
  return {id,uri:original.uri,preview:preview.uri,...(thumb?{thumb:thumb.uri}:{}),name:item.name??t('Foto')+' '+id,width:dim.width,height:dim.height,created:Date.now(),...(takenAt===undefined?{}:{takenAt}),favorite:false,edit,history:[{name:'Original',edit,time:Date.now()}]};
 }catch(error){
  finish();
  throw error;
 }
}

export const demoAssets=[
 {asset:images.portrait,name:'Retrato'},
 {asset:images.coast,name:'Costa'},
 {asset:images.mountain,name:'Montaña'},
 {asset:images.city,name:'Ciudad'},
 {asset:images.flowers,name:'Flores'},
 {asset:images.waves,name:'Olas'},
 {asset:images.sunset,name:'Atardecer'},
 {asset:images.person,name:'Mar'},
 {asset:images.hills,name:'Colinas'},
 {asset:images.shadow,name:'Luz'}
];

/** Copies a photo preview so a saved recipe keeps its thumbnail after the photo is deleted. */
export async function recipeThumbnail(preview:string){
 const dir=new Directory(root(),'recipes');dir.create({idempotent:true});
 const file=new File(dir,uid()+'.jpg');
 await new File(preview).copy(file);
 return file.uri;
}

/**
 * Deletes files in the photo folder that the saved library no longer references, such as originals
 * from interrupted imports and replaced composition sources. Run it only after the library is stored.
 */
export function removeOrphanFiles(library:Library){
 const dir=new Directory(Paths.document,photoFolder);
 const preserved=hasPreservedData();
 if(!dir.exists||preserved)return 0;
 const files=new Map<string,File>();
 const collect=(folder:Directory)=>{
  for(const entry of folder.list()){
   if(entry instanceof Directory)collect(entry);
   else files.set(entry.uri,entry);
  }
 };
 collect(dir);
 let removed=removeUnusedNegatives({photos:library.photos,preserved});
 for(const orphan of orphanFiles(library,[...files.values()].map(file=>({path:file.uri,lastModified:file.lastModified})),Date.now())){
  try{files.get(orphan.path)?.delete();removed++;}catch{}
 }
 return removed;
}

const cameraKey='granea.analog-camera.1';
export async function loadCameraPreferences(){
 return parseCameraPreferences(await AsyncStorage.getItem(cameraKey));
}
function parseCameraPreferences(raw:string|null){
 if(!raw)return defaultCameraPreferences;
 try{return decodeCameraPreferences(JSON.parse(raw));}catch{return defaultCameraPreferences;}
}
export async function saveCameraPreferences(value:CameraPreferences){await AsyncStorage.setItem(cameraKey,JSON.stringify(value));}

/** Left out of backups, because each store counts its rating requests per device. */
const reviewKey='granea.review.1';
export async function loadReviewState(now:number){
 const raw=await AsyncStorage.getItem(reviewKey);
 try{return decodeReview(raw?JSON.parse(raw):undefined,now);}catch{return decodeReview(undefined,now);}
}
export const saveReviewState=(value:ReviewState)=>AsyncStorage.setItem(reviewKey,JSON.stringify(value));

export async function starterLibrary(t:Translate,active:()=>boolean):Promise<Library>{
 const photos:Photo[]=[];
 for(const {asset,name} of demoAssets){
  if(!active())break;
  try{
   const file=await assetFile(asset);
   photos.push({...await importOne({uri:file.uri,name:t(name)+'.jpg',width:file.width??undefined,height:file.height??undefined},t),sample:true});
  }catch(error){
   console.warn('Granea: could not prepare sample photo',name,error);
  }
 }
 return {...blank,photos,onboarded:true};
}

const presetKey='granea.favoritePresets';
export async function loadPresetFavorites(){
 return parsePresetFavorites(await AsyncStorage.getItem(presetKey));
}
function parsePresetFavorites(raw:string|null){
 if(!raw)return [];
 const ids:unknown=JSON.parse(raw);
 return Array.isArray(ids)?ids.filter((id:unknown):id is string=>typeof id==='string'):[];
}
export function savePresetFavorites(ids:string[]){
 return AsyncStorage.setItem(presetKey,JSON.stringify(ids));
}

const languageKey='granea.language';
/** Never fails, because the app waits for the language to draw anything. */
export async function loadLanguageChoice(){
 const saved=await AsyncStorage.getItem(languageKey).catch(()=>null);
 languageChoice.set(decodeLanguageChoice(saved));
}
/** The language changes at once, even when it cannot be saved. */
export function saveLanguageChoice(value:LanguageChoice){
 languageChoice.set(value);
 return AsyncStorage.setItem(languageKey,value);
}

const galleryAlbumKey='granea.galleryAlbum';
const parseGalleryAlbum=(raw:string|null)=>raw==='true';
export type GalleryBatch={album?:{revision:number;on:boolean}};
let albumRevision=0;
export async function loadGalleryAlbum(batch?:GalleryBatch){
 const revision=albumRevision;
 if(batch?.album?.revision===revision)return batch.album.on;
 const on=parseGalleryAlbum(await AsyncStorage.getItem(galleryAlbumKey));
 if(batch)batch.album={revision,on};
 return on;
}
export async function saveGalleryAlbum(on:boolean){
 // Invalidate both prior reads and any that start while the write is pending.
 albumRevision++;
 try{await AsyncStorage.setItem(galleryAlbumKey,String(on));}
 finally{albumRevision++;}
}

/** The preferences kept outside the library, for a backup. Add new ones here and in `applyPreferences`. */
export async function readPreferences(){
 const values=new Map(await AsyncStorage.multiGet([cameraKey,languageKey,galleryAlbumKey,presetKey]));
 const camera=values.get(cameraKey),language=values.get(languageKey),album=values.get(galleryAlbumKey);
 return JSON.stringify({
  version:1,
  ...(camera?{camera:parseCameraPreferences(camera)}:{}),
  ...(language?{language:decodeLanguageChoice(language)}:{}),
  ...(album?{galleryAlbum:parseGalleryAlbum(album)}:{}),
  presetFavorites:parsePresetFavorites(values.get(presetKey)??null),
 });
}
/** Without `replace`, the choices already made on this device win. */
export async function applyPreferences(raw:string,replace:boolean){
 let saved:unknown;
 try{saved=JSON.parse(raw);}catch{return;}
 if(!isObject(saved))return;
 if(saved.camera!==undefined&&(replace||!await AsyncStorage.getItem(cameraKey)))await saveCameraPreferences(decodeCameraPreferences(saved.camera));
 if(saved.language!==undefined&&(replace||!await AsyncStorage.getItem(languageKey)))await saveLanguageChoice(decodeLanguageChoice(saved.language));
 if(typeof saved.galleryAlbum==='boolean'&&(replace||!await AsyncStorage.getItem(galleryAlbumKey)))await saveGalleryAlbum(saved.galleryAlbum);
 const ids:unknown[]=Array.isArray(saved.presetFavorites)?saved.presetFavorites:[];
 const favorites=ids.filter(id=>typeof id==='string').filter(id=>id.length<=200).slice(0,1000);
 await savePresetFavorites([...new Set(replace?favorites:[...await loadPresetFavorites(),...favorites])]);
}

const lastBackupKey='granea.lastBackup';
/** When this device last finished a backup, or null. It stays out of the backup itself. */
export async function loadLastBackup(){
 const time=Number(await AsyncStorage.getItem(lastBackupKey));
 return Number.isSafeInteger(time)&&time>0?time:null;
}
export const saveLastBackup=(time:number)=>AsyncStorage.setItem(lastBackupKey,String(time));
