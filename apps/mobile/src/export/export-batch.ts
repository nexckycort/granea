import {temporaryOutput} from './temporary-output';
import {File} from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import {renderFile} from '../render/engine';
import {checkExportSignal,type ExportSettings} from './export-plan';
import type {Photo} from '../editor/model';

export async function exportBatch({photos,settings,share,shareTitle,signal,onProgress,prepare,onSaved}:{
 photos:Photo[];settings:ExportSettings;share:boolean;shareTitle:string;signal:AbortSignal;onProgress:(complete:number)=>void;
 /** Completes a photo before it is rendered, for example with its face landmarks. */
 prepare?:(photo:Photo)=>Promise<Photo>;
 /** Called once the gallery holds the copy, even when the batch stops right after. */
 onSaved?:(photo:Photo)=>void;
}){
 if(!photos.length)throw new Error('Selecciona al menos una foto para exportar.');
 if(share&&photos.length!==1)throw new Error('Guarda el lote en tu galería para exportar más de una foto.');
 if(share){
  if(!await Sharing.isAvailableAsync())throw new Error('Compartir no está disponible en este dispositivo.');
 }else{
  const permission=await MediaLibrary.requestPermissionsAsync(true,['photo']);
  if(!permission.granted)throw new Error('Permite que Granea guarde fotos en los ajustes del dispositivo.');
 }
 let complete=0;
 for(const photo of photos){
  checkExportSignal(signal);
  const ready=prepare?await prepare(photo):photo;
  checkExportSignal(signal);
  const uri=await renderFile(ready,photo.edit,{...settings,signature:settings.signature??photo.cameraLook?.signature},signal);
  const output=temporaryOutput(()=>new File(uri).delete());
  try{
   checkExportSignal(signal);
   if(share){output.handOff();await Sharing.shareAsync(uri,{mimeType:settings.format==='PNG'?'image/png':'image/jpeg',dialogTitle:shareTitle});}
   else{await MediaLibrary.Asset.create(uri);onSaved?.(photo);}
   checkExportSignal(signal);
   onProgress(++complete);
  }finally{
   // The system share target may open its URI asynchronously after the chooser closes.
   output.release();
  }
 }
 return complete;
}
