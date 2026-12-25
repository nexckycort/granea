import {ImageFormat,Skia} from '@shopify/react-native-skia';

function encoding<T>(work:()=>T){
 try{return work();}
 catch(cause){throw new Error('No se pudo codificar la foto.',{cause});}
}

/** Encodes RGBA rows from top to bottom. Android and iOS get the method from the patch of React Native Skia. */
export function createRowEncoder(width:number,height:number,format:'JPEG'|'PNG',quality:number){
 const encoder=encoding(()=>Skia.Image.MakeRowEncoder(width,height,format==='PNG'?ImageFormat.PNG:ImageFormat.JPEG,quality));
 return {
  encodeRows:(rgba:Uint8Array,count:number)=>encoding(()=>encoder.encodeRows(rgba,count)),
  finish:()=>encoding(()=>encoder.finish()),
  dispose:()=>encoder.dispose(),
 };
}
