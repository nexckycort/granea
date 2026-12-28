import type {File} from 'expo-file-system';
import {checkExportSignal} from '../export/export-plan';

/** Only hand the temporary PNG to the gallery or library if the user still wants it. */
export async function writeCutout(file:Pick<File,'write'|'delete'|'uri'|'exists'>,encoded:Uint8Array,signal?:AbortSignal){
 try{
  await file.write(encoded);
  checkExportSignal(signal);
  return file.uri;
 }catch(error){
  if(file.exists)file.delete();
  throw error;
 }
}
