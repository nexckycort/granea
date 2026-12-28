import {temporaryOutput} from './temporary-output';
import {File} from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {addToGallery} from '../lib/gallery';
import {requireGallery} from '../lib/permissions';
import {exportFile} from '../render/engine';
import {availableFormat,fileType} from './export-format';
import {heifSupported} from './photo-encoder';
import {checkExportSignal} from './export-plan';
import type {Photo,Settings} from '../editor/model';
import type {GalleryBatch} from '../library/storage';

export async function exportBatch({photos,settings:chosen,share,shareTitle,signal,onProgress,prepare,onSaved}:{
 photos:Photo[];settings:Settings;share:boolean;shareTitle:string;signal:AbortSignal;onProgress:(complete:number)=>void;
 /** Completes a photo before it is rendered, for example with its face landmarks. */
 prepare?:(photo:Photo)=>Promise<Photo>;
 /** Called once the gallery holds the copy, even when the batch stops right after. */
 onSaved?:(photo:Photo,hdr:boolean)=>void;
}){
 if(!photos.length)throw new Error('Selecciona al menos una foto para exportar.');
 if(share&&photos.length!==1)throw new Error('Guarda el lote en tu galería para exportar más de una foto.');
 if(share){
  if(!await Sharing.isAvailableAsync())throw new Error('Compartir no está disponible en este dispositivo.');
 }else{
  await requireGallery();
 }
 const settings={...chosen,format:availableFormat(chosen.format,heifSupported())};
 const galleryBatch:GalleryBatch={};
 let complete=0;
 for(const photo of photos){
  checkExportSignal(signal);
  const ready=prepare?await prepare(photo):photo;
  checkExportSignal(signal);
  const {uri,hdr}=await exportFile(ready,photo.edit,{...settings,signature:settings.signature??photo.cameraLook?.signature},signal);
  const output=temporaryOutput(()=>new File(uri).delete());
  try{
   checkExportSignal(signal);
   if(share){
    const {mimeType,UTI}=fileType(settings.format);
    output.handOff();
    await Sharing.shareAsync(uri,{mimeType,UTI,dialogTitle:shareTitle});
   }
   else{await addToGallery(uri,galleryBatch);onSaved?.(photo,hdr);}
   checkExportSignal(signal);
   onProgress(++complete);
  }finally{
   // The system share target may open its URI asynchronously after the chooser closes.
   output.release();
  }
 }
 return complete;
}
