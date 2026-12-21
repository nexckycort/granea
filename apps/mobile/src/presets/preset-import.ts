import {File} from 'expo-file-system';
import {extractXmpPacket,parseLightroomPreset,parseXmpPreset} from './lightroom-file';
import {lightroomRecipe,type ImportReport} from './lightroom-preset';
import type {Recipe} from '../editor/model';
import {decodeRecipe} from './recipe-file';

export {mergeReports} from './lightroom-preset';

const textLimit=8*1024*1024;
const dngLimit=64*1024*1024;

/** Reads a picked preset file and removes the picker's cache copy afterwards. */
export async function importPresetFile(asset:{uri:string;name:string}):Promise<{recipe:Recipe;report?:ImportReport}>{
 const file=new File(asset.uri);
 try{return await readPreset(file,asset.name);}
 finally{
  try{if(file.exists)file.delete();}catch{
   // The picker's cache copy is temporary; failing to delete it early is harmless.
  }
 }
}

async function readPreset(file:File,fileName:string):Promise<{recipe:Recipe;report?:ImportReport}>{
 const name=fileName.replace(/\.[^.]+$/,'');
 if(/\.dng$/i.test(fileName)){
  if(file.size>dngLimit)throw new Error('El archivo de preset es demasiado grande.');
  const packet=extractXmpPacket(await file.bytes());
  if(!packet)throw new Error('Este DNG no contiene un preset de Lightroom.');
  return lightroomRecipe(parseXmpPreset(packet),name);
 }
 if(file.size>textLimit)throw new Error('El archivo de preset es demasiado grande.');
 const text=await file.text();
 if(/\.json$/i.test(fileName)||text.trimStart().startsWith('{'))return {recipe:decodeRecipe(text)};
 return lightroomRecipe(parseLightroomPreset(text),name);
}
