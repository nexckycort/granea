import {AlphaType,ColorType,ImageFormat,Skia} from '@shopify/react-native-skia';
import {Directory,File,Paths} from 'expo-file-system';
import {uid} from '../editor/model';
import {photoFolder} from '../library/library-codec';
import {maskFolder} from './mask-codec';
import type {Distances} from './mask-raster';

const pixels=(width:number,height:number)=>({width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Opaque});

/** Pixels must be opaque: they hold numbers, which premultiplication would change. */
export function dataImage(bytes:Uint8Array,width:number,height:number){
 const data=Skia.Data.fromBytes(bytes);
 try{
  const image=Skia.Image.MakeImage(pixels(width,height),data,width*4);
  if(!image)throw new Error('No se pudo preparar la máscara.');
  return image;
 }finally{data.dispose();}
}

/**
 * Stores an area as a small PNG that history steps and versions share. Nothing deletes it while the app runs, because
 * undo may bring it back. The orphan sweep removes it once no saved edit names it.
 */
export async function saveArea({width,height,data}:Distances){
 const bytes=new Uint8Array(data.length*4);
 for(let i=0,p=0;i<data.length;i++,p+=4){
  bytes[p]=bytes[p+1]=bytes[p+2]=data[i];
  bytes[p+3]=255;
 }
 const image=dataImage(bytes,width,height);
 let encoded;
 try{encoded=image.encodeToBytes(ImageFormat.PNG,100);}finally{image.dispose();}
 if(!encoded?.length)throw new Error('No se pudo preparar la máscara.');
 const folder=new Directory(Paths.document,photoFolder,maskFolder);
 folder.create({idempotent:true,intermediates:true});
 const file=new File(folder,uid()+'.png');
 try{await file.write(encoded);}
 catch(error){discardArea(file.uri);throw error;}
 return file.uri;
}

/** Only for a file that no edit has named yet. */
export function discardArea(uri:string){
 try{const file=new File(uri);if(file.exists)file.delete();}catch{}
}

export async function readArea(uri:string):Promise<Distances>{
 const file=new File(uri);
 if(!file.exists)throw new Error('Falta el archivo de una máscara. Elimínala o vuelve a detectarla.');
 const encoded=Skia.Data.fromBytes(await file.bytes());
 try{
  const image=Skia.Image.MakeImageFromEncoded(encoded);
  if(!image)throw new Error('Falta el archivo de una máscara. Elimínala o vuelve a detectarla.');
  try{
   const width=image.width(),height=image.height(),bytes=image.readPixels(0,0,pixels(width,height));
   if(!(bytes instanceof Uint8Array))throw new Error('No se pudo preparar la máscara.');
   const data=new Uint8Array(width*height);
   for(let i=0;i<data.length;i++)data[i]=bytes[i*4];
   return {width,height,data};
  }finally{image.dispose();}
 }finally{encoded.dispose();}
}
