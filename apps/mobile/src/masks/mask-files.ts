import {Skia} from '@shopify/react-native-skia';
import {File} from 'expo-file-system';
import {grayImage,opaqueImage,opaquePixels} from '../render/opaque-image';
import {saveMap,discardMap} from '../render/map-file';
import {maskFolder} from './mask-codec';
import type {Distances} from './mask-raster';

const failed='No se pudo preparar la máscara.';
export const dataImage=(bytes:Uint8Array,width:number,height:number)=>opaqueImage(bytes,{width,height},failed);

/**
 * Stores an area as a small PNG that history steps and versions share. Nothing deletes it while the app runs, because
 * undo may bring it back. The orphan sweep removes it once no saved edit names it.
 */
export async function saveArea({width,height,data}:Distances){
 return saveMap(grayImage(data,{width,height},failed),maskFolder,failed);
}
export {discardMap as discardArea};

export async function readArea(uri:string):Promise<Distances>{
 const file=new File(uri);
 if(!file.exists)throw new Error('Falta el archivo de una máscara. Elimínala o vuelve a detectarla.');
 const encoded=Skia.Data.fromBytes(await file.bytes());
 try{
  const image=Skia.Image.MakeImageFromEncoded(encoded);
  if(!image)throw new Error('Falta el archivo de una máscara. Elimínala o vuelve a detectarla.');
  try{
   const width=image.width(),height=image.height(),bytes=image.readPixels(0,0,opaquePixels(width,height));
   if(!(bytes instanceof Uint8Array))throw new Error('No se pudo preparar la máscara.');
   const data=new Uint8Array(width*height);
   for(let i=0;i<data.length;i++)data[i]=bytes[i*4];
   return {width,height,data};
  }finally{image.dispose();}
 }finally{encoded.dispose();}
}
