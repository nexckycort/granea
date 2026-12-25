import { showDialog } from '../components/ui/dialog';
import {addToGallery} from '../lib/gallery';
import {failureActions,requireGallery} from '../lib/permissions';
import {exportBatch} from '../export/export-batch';
import {photoExportPlan} from '../export/export-plan';
import type {Photo,Settings} from '../editor/model';
import type {Translate} from '../i18n/copy';
import type {Gear} from './film';
import {reportError} from '../lib/report-error';

/** Photos too large for a full-size render are saved at 4K instead of failing after the shot. */
function outputSize(photo:Photo,size:Settings['size']):Settings['size']{
 try{photoExportPlan(photo.width,photo.height,photo.edit,size);return size;}
 catch{return '4K';}
}

/** Copies that reached the gallery, by photo id. */
export type Copies={original:string[];developed:string[]};

/**
 * Copies captures that are already in the library to the system gallery, except those in `done`, which `note` keeps up
 * to date. Returns the first failure and never throws, because the capture itself succeeded.
 */
export async function copyToGallery(photos:Photo[],{keepOriginal,keepDeveloped}:Gear,settings:Settings,done:Copies={original:[],developed:[]},note?:(done:Copies)=>Promise<void>){
 if(!photos.length||!keepOriginal&&!keepDeveloped)return;
 let failure:Error|undefined;
 let copies=done;
 const fail=(error:unknown)=>{reportError('camera-gallery',error);failure??=error instanceof Error?error:new Error(String(error));};
 async function attempt(kind:keyof Copies,{id}:Photo,save:()=>Promise<unknown>){
  if(copies[kind].includes(id))return;
  try{
   await save();
   copies={...copies,[kind]:[...copies[kind],id]};
   await note?.(copies);
  }catch(error){fail(error);}
 }
 try{
  await requireGallery();
  const {signal}=new AbortController();
  for(const photo of photos){
   if(keepOriginal)await attempt('original',photo,()=>addToGallery(photo.uri));
   if(keepDeveloped)await attempt('developed',photo,()=>exportBatch({
    photos:[photo],settings:{...settings,size:outputSize(photo,settings.size)},share:false,shareTitle:'',signal,onProgress:()=>{},
   }));
  }
 }catch(error){fail(error);}
 return failure;
}

export function showGalleryFailure(failure:Error,t:Translate){
 showDialog(t('Guardar en la galería'),t('Las fotos siguen en Granea, pero falta alguna copia en la galería. {error}',{error:t(failure.message)}),failureActions(failure,t));
}

export async function saveToGallery(photos:Photo[],gear:Gear,settings:Settings,t:Translate){
 const failure=await copyToGallery(photos,gear,settings);
 if(failure)showGalleryFailure(failure,t);
}
