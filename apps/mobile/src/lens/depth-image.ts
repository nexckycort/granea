import {grayImage} from '../render/opaque-image';
import type {SkImage} from '@shopify/react-native-skia';
import type {DepthMap} from './depth';

/** The map as a picture for the shaders and as numbers for the focus. */
export type DepthTexture={image:SkImage;map:DepthMap;focus:number};

export function depthImage({width,height,data}:DepthMap){
 return grayImage(data,{width,height},'No se pudo leer la profundidad de la foto.');
}

export const makeDepthTexture=(map:DepthMap,focus:number):DepthTexture=>({image:depthImage(map),map,focus});
