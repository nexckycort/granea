import {Skia} from '@shopify/react-native-skia';
import type {File} from 'expo-file-system';

export async function decodeFile(file:File,error:string){
 const data=Skia.Data.fromBytes(await file.bytes());
 try{
  const image=Skia.Image.MakeImageFromEncoded(data);
  if(!image)throw new Error(error);
  return image;
 }finally{data.dispose();}
}
