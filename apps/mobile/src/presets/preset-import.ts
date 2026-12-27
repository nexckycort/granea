import {File} from 'expo-file-system';
import {extractXmpPacket,parseLightroomPreset,parseXmpPreset} from './lightroom-file';
import {lightroomRecipe,type ImportReport} from './lightroom-preset';
import type {Recipe} from '../editor/model';
import {decodeRecipe} from './recipe-file';

export {mergeReports} from './lightroom-preset';

const textLimit=8*1024*1024;
const dngLimit=64*1024*1024;

export async function importPresetFile({uri,name:fileName}:{uri:string;name:string}):Promise<{recipe:Recipe;report?:ImportReport}>{
 const file=new File(uri);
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
