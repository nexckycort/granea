import {Skia,type SkTypeface} from '@shopify/react-native-skia';
import {File} from 'expo-file-system';

// The twelve captions mount together. Share the in-flight font read as well as the face.
const faces=new Map<boolean,Promise<SkTypeface>>();
export function captionFace(serif=false){
 const existing=faces.get(serif);
 if(existing)return existing;
 const pending=loadFace(serif).catch(error=>{faces.delete(serif);throw error;});
 faces.set(serif,pending);
 return pending;
}
async function loadFace(serif:boolean){
 const {assetFile}=await import('../lib/asset-file');
 const asset=serif?(await import('@expo-google-fonts/instrument-serif/400Regular')).InstrumentSerif_400Regular
  :(await import('@expo-google-fonts/inter/400Regular')).Inter_400Regular;
 const file=await assetFile(asset);
 const data=Skia.Data.fromBytes(await new File(file.uri).bytes());
 try{
  const face=Skia.Typeface.MakeFreeTypeFaceFromData(data);
  if(!face)throw new Error('No se pudo cargar la fuente del texto.');
  return face;
 }finally{data.dispose();}
}
