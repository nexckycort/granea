import {AlphaType,ColorType} from '@shopify/react-native-skia';
import type {Photo} from '../editor/model';
import {fromPreview} from '../lens/depth';
import {withRenderedImage} from '../render/engine';
import {automatic,measure,type Sample} from './statistics';

export async function sample(photo:Photo,signal?:AbortSignal):Promise<Sample>{
 const {composition}=photo.edit;
 // Use bounded previews for both inputs, including double exposures.
 const edit={...photo.edit,composition:composition&&{...composition,source:{...composition.source,uri:composition.source.preview}}};
 return withRenderedImage({...fromPreview(photo),edit},256,image=>{
  const width=image.width(),height=image.height();
  const pixels=image.readPixels(0,0,{width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Premul});
  if(!(pixels instanceof Uint8Array))throw new Error('No se pudo analizar la foto.');
  return {pixels,width,height};
 },signal);
}
export async function autoEdit(photo:Photo,signal?:AbortSignal){
 return automatic(photo.edit,measure(await sample(photo,signal)));
}
