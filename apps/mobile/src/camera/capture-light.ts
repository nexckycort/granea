import {FilterMode,MipmapMode,Skia,TileMode} from '@shopify/react-native-skia';
import {File} from 'expo-file-system';
import {cropSize,type Photo} from '../editor/model';
import {lightPlacement} from '../layers/layer-lights';
import {offscreen} from '../render/offscreen';
import {cameraEdit,type CameraLook} from './analog-camera';
import {followedPlace,lightGrid,lightGridSource} from './find-light';
import {frameView} from './frame-view';
import {readLight} from './light-reader';
import type {CameraLight} from './viewfinder-look';

/**
 * Puts a light where the viewfinder had it, found again in the captured photo. Without a clear light it keeps the place
 * of its variant. Throws when the photo cannot be read.
 */
export async function placeLight(photo:Photo,look:CameraLook,light:CameraLight):Promise<CameraLight>{
 const uri=photo.thumb??photo.preview;
 // On Android, Skia never settles this promise when the file is missing.
 if(!new File(uri).exists)throw new Error('No se pudo leer la luz de la foto.');
 const data=await Skia.Data.fromURI(uri);
 const image=Skia.Image.MakeImageFromEncoded(data);
 data.dispose();
 const effect=Skia.RuntimeEffect.Make(lightGridSource);
 const target=offscreen(lightGrid,lightGrid);
 const width=image?.width()??0,height=image?.height()??0;
 const shader=image?.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Nearest,MipmapMode.None);
 try{
  if(!shader||!effect||!target)throw new Error('No se pudo leer la luz de la foto.');
  const {w,h}=cropSize(width,height,cameraEdit(look));
  const {turn}=frameView(width,height,0,false,w/h);
  const found=readLight(target.canvas,effect,shader,width,height,turn,new Uint8Array(lightGrid*lightGrid*4));
  if(!found)throw new Error('No se pudo leer la luz de la foto.');
  if(found.clarity===0)return light;
  const {x,y}=followedPlace(lightPlacement(light.kind,light.variant),found);
  return {...light,x:Math.round(x*1000)/1000,y:Math.round(y*1000)/1000};
 }finally{shader?.dispose();effect?.dispose();image?.dispose();}
}
