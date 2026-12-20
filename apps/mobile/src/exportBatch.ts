import {File} from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import {renderFile} from './engine';
import {checkExportSignal} from './exportPlan';
import type {Photo,Settings} from './model';

export async function exportBatch({photos,settings,share,signal,onProgress}:{
 photos:Photo[];settings:Settings;share:boolean;signal:AbortSignal;onProgress:(complete:number)=>void;
}){
 if(!photos.length)throw new Error('Select at least one photo to export.');
 if(share&&photos.length!==1)throw new Error('Save the batch to your photo library to export more than one photo.');
 if(share){
  if(!await Sharing.isAvailableAsync())throw new Error('Sharing is unavailable on this device.');
 }else{
  const permission=await MediaLibrary.requestPermissionsAsync(true,['photo']);
  if(!permission.granted)throw new Error('Allow Granea to save photos in your device settings.');
 }
 let complete=0;
 for(const photo of photos){
  checkExportSignal(signal);
  const uri=await renderFile(photo,photo.edit,settings,signal);
  try{
   checkExportSignal(signal);
   if(share)await Sharing.shareAsync(uri,{mimeType:settings.format==='PNG'?'image/png':'image/jpeg',dialogTitle:'Share photo'});
   else await MediaLibrary.Asset.create(uri);
   onProgress(++complete);
  }finally{
   // The system share target may open its URI asynchronously after the chooser closes.
   if(!share||signal.aborted){try{new File(uri).delete();}catch{}}
  }
 }
 return complete;
}
