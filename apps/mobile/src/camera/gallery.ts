import { showDialog } from '../components/ui/dialog';
import * as MediaLibrary from 'expo-media-library';
import {exportBatch} from '../export/export-batch';
import {photoExportPlan} from '../export/export-plan';
import type {Photo,Settings} from '../editor/model';
import type {Translate} from '../i18n/copy';
import type {Gear} from './film';

/** Photos too large for a full-size render are saved at 4K instead of failing after the shot. */
function outputSize(photo:Photo,size:Settings['size']):Settings['size']{
 try{photoExportPlan(photo.width,photo.height,photo.edit,size);return size;}
 catch{return '4K';}
}

/**
 * Copies captures that are already in the library to the system gallery. A failure is reported here and
 * never thrown, because the capture itself succeeded.
 */
export async function saveToGallery(photos:Photo[],{keepOriginal,keepDeveloped}:Gear,settings:Settings,t:Translate){
 if(!photos.length||!keepOriginal&&!keepDeveloped)return;
 let failure:string|undefined;
 const fail=(error:unknown)=>{failure??=t(error instanceof Error?error.message:String(error));};
 const attempt=async(save:()=>Promise<unknown>)=>{try{await save();}catch(error){fail(error);}};
 try{
  const permission=await MediaLibrary.requestPermissionsAsync(true,['photo']);
  if(!permission.granted)throw new Error('Permite que Granea guarde fotos en los ajustes del dispositivo.');
  const {signal}=new AbortController();
  for(const photo of photos){
   if(keepOriginal)await attempt(()=>MediaLibrary.Asset.create(photo.uri));
   if(keepDeveloped)await attempt(()=>exportBatch({
    photos:[photo],settings:{...settings,size:outputSize(photo,settings.size)},share:false,shareTitle:'',signal,onProgress:()=>{},
   }));
  }
 }catch(error){fail(error);}
 if(failure)showDialog(t('Guardar en la galería'),t('Las fotos siguen en Granea, pero falta alguna copia en la galería. {error}',{error:failure}));
}
