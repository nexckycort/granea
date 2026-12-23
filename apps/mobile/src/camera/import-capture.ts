import {File} from 'expo-file-system';
import {defaultFraming} from '../composition/composition';
import {addStep,type Photo} from '../editor/model';
import type {Translate} from '../i18n/copy';
import {importOne,type ImportItem,type Library} from '../library/storage';
import {makeNegative,type CaptureOptions} from './analog-camera';
import type {Gear,Roll} from './film';

/** Deletes the files of imported photos that never reached the library. */
export function discardPhotos(photos:Photo[]){
 for(const photo of photos)for(const uri of [photo.uri,photo.preview,photo.thumb]){
  if(uri)try{new File(uri).delete();}catch{}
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
   photos.push(makeNegative({...imported,created:created??imported.created,albumId:roll?.id},look));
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
 const albums=roll&&!library.albums.some(album=>album.id===roll.id)
  ?[{id:roll.id,name:t('Rollo {count}',{count:roll.size})+' · '+date.toLocaleString()},...library.albums]:library.albums;
 return {...library,photos:[...photos,...library.photos],albums};
}
