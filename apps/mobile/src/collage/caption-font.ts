import {Skia,type SkTypeface} from '@shopify/react-native-skia';
import {File} from 'expo-file-system';

let face:SkTypeface|undefined;
export async function captionFace(){
 if(face)return face;
 const {assetFile}=await import('../lib/asset-file');
 const {Inter_400Regular}=await import('@expo-google-fonts/inter/400Regular');
 const file=await assetFile(Inter_400Regular);
 const data=Skia.Data.fromBytes(await new File(file.uri).bytes());
 try{
  face??=Skia.Typeface.MakeFreeTypeFaceFromData(data)??undefined;
  if(!face)throw new Error('No se pudo cargar la fuente del texto.');
  return face;
 }finally{data.dispose();}
}
