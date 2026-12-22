import {File} from 'expo-file-system';
import {AlphaType,ColorType,Skia} from '@shopify/react-native-skia';
import type {Photo} from '../editor/model';
import {renderFile} from '../render/engine';
import {automatic,measure,type Sample} from './statistics';

export async function sample(photo:Photo,signal?:AbortSignal):Promise<Sample>{
 const {composition}=photo.edit;
 // Use bounded previews for both inputs, including double exposures.
 const edit={...photo.edit,composition:composition&&{...composition,source:{...composition.source,uri:composition.source.preview}}};
 const uri=await renderFile({...photo,uri:photo.preview},edit,
  {format:'PNG',size:'Original',quality:100,info:false,haptics:false,signature:false},signal,256);
 const file=new File(uri);
 try{
  const data=Skia.Data.fromBytes(await file.bytes());
  try{
   const image=Skia.Image.MakeImageFromEncoded(data);
   if(!image)throw new Error('No se pudo analizar la foto.');
   try{
    const width=image.width(),height=image.height();
    const pixels=image.readPixels(0,0,{width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Premul});
    if(!(pixels instanceof Uint8Array))throw new Error('No se pudo analizar la foto.');
    return {pixels,width,height};
   }finally{image.dispose();}
  }finally{data.dispose();}
 }finally{file.delete();}
}
export async function autoEdit(photo:Photo,signal?:AbortSignal){
 return automatic(photo.edit,measure(await sample(photo,signal)));
}
