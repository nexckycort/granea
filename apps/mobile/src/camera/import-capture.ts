import {File} from 'expo-file-system';
import {defaultFraming} from '../composition/composition';
import {addStep,type Photo} from '../editor/model';
import type {Translate} from '../i18n/copy';
import {importOne,type ImportItem,type Library} from '../library/storage';
import {cameraSeed,makeNegative,type CaptureOptions} from './analog-camera';
import {reportError} from '../lib/report-error';
import type {Gear,Roll} from './film';

/** Deletes the files of imported photos that never reached the library. */
export function discardPhotos(photos:Photo[]){
 for(const photo of photos)for(const uri of [photo.uri,photo.preview,photo.thumb]){
  if(uri)try{new File(uri).delete();}catch{}
 }
}

/** The viewfinder moved the light with the scene, so the photo gets it in the same place. A shot is never lost over it. */
async function withLight(photo:Photo,look:CaptureOptions,drive:Gear['drive']):Promise<CaptureOptions>{
 // Half frames share one picture, where a place in either half means nothing.
 if(!look.light||look.light.amount<=0||look.light.x!==undefined||drive==='Medio fotograma ×2')return look;
 try{
  const {placeLight}=await import('./capture-light');
  return {...look,light:await placeLight(photo,{...look,seed:look.seed??cameraSeed(photo.id)},look.light)};
 }catch(error){
  reportError('capture-light',error);
  return look;
 }
}

/**
 * Imports the frames of one shutter press. Either every frame is imported or no files are left behind.
 * `created` is when the shutter was pressed. Leave it out for photos picked from the gallery, which bring their own date.
 */
export async function importCapture(assets:ImportItem[],look:CaptureOptions,{roll,drive}:Gear,t:Translate,created?:number){
 const photos:Photo[]=[];
 try{
  for(const asset of assets){
   const imported=await importOne(created===undefined?asset:{...asset,takenAt:created},t);
   const photo={...imported,created:created??imported.created,albumId:roll?.id};
   photos.push(makeNegative(photo,await withLight(photo,look,drive)));
  }
 }catch(error){
  discardPhotos(photos);
  throw error;
 }
 const [first,second]=photos;
 if((drive==='Movimiento ×2'||drive==='Medio fotograma ×2')&&photos.length===2&&first&&second){
  const {uri,preview,width,height}=second;
  photos[0]=addStep(first,{...first.edit,composition:{
   kind:drive==='Movimiento ×2'?'wiggle':'half-frame',source:{uri,preview,width,height},first:defaultFraming,second:defaultFraming,blend:'Normal',opacity:50,swapped:false,
  }},t(drive));
 }
 return photos;
}

/** Adds captured photos, creating the album of their roll the first time. */
export function addCapture(library:Library,photos:Photo[],roll:Roll|undefined,t:Translate,date=new Date()):Library{
 const albums=captureAlbums(library,roll,t,date);
 return {...library,photos:[...photos,...library.photos],albums};
}
function captureAlbums(library:Library,roll:Roll|undefined,t:Translate,date:Date){
 return roll&&!library.albums.some(album=>album.id===roll.id)
  ?[{id:roll.id,name:t('Rollo {count}',{count:roll.size})+' · '+date.toLocaleString()},...library.albums]:library.albums;
}

/**
 * Adds a press that developed in the background. Anything newer stays above it, such as photos imported in the
 * meantime or the shots that came after one the user had to retry.
 */
export function placeCapture(library:Library,photos:Photo[],roll:Roll|undefined,t:Translate,created:number):Library{
 const older=library.photos.findIndex(photo=>photo.created<=created);
 const at=older<0?library.photos.length:older;
 const albums=captureAlbums(library,roll,t,new Date(created));
 return {...library,albums,photos:[...library.photos.slice(0,at),...photos,...library.photos.slice(at)]};
}
